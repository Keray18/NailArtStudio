import { prisma } from "../../lib/prisma";
import { env, Env, isDeliveryQuotable } from "../../config/env";
import { AppError } from "../../utils/appError";
import { paiseToRupees } from "../../utils/money";
import { DeliveryBillingMethod, DeliveryQuoteRequest, DeliveryQuoteResult } from "./delivery.types";

export interface WeighedLine {
  sku: string;
  weightGrams: number | null;
  quantity: number;
}

/**
 * Pure delivery-charge calculation (no I/O) so it can be unit tested against any configuration.
 * Rate: confirmed ₹60/kg. Billing increment and packaging allowance come from configuration.
 */
export function computeDeliveryCharge(
  lines: WeighedLine[],
  cfg: Pick<Env, "DELIVERY_RATE_PER_KG" | "PACKAGING_WEIGHT_GRAMS"> & { DELIVERY_BILLING_METHOD: DeliveryBillingMethod }
) {
  let totalItemWeightGrams = 0;
  for (const line of lines) {
    if (line.weightGrams === null || !Number.isInteger(line.weightGrams) || line.weightGrams <= 0) {
      throw new AppError(
        `Delivery charges cannot be calculated: product '${line.sku}' has no measured weight. Please contact the studio.`,
        422,
        "PRODUCT_WEIGHT_MISSING"
      );
    }
    totalItemWeightGrams += line.weightGrams * line.quantity;
  }

  const packagingWeightGrams = cfg.PACKAGING_WEIGHT_GRAMS ?? 0;
  const totalParcelWeightGrams = totalItemWeightGrams + packagingWeightGrams;
  const ratePaisePerKg = Math.round(cfg.DELIVERY_RATE_PER_KG * 100);

  let billableWeightGrams: number;
  let deliveryChargePaise: number;
  if (cfg.DELIVERY_BILLING_METHOD === "CEIL_KG") {
    // Every started kilogram is billed as a full kilogram
    const slabs = Math.ceil(totalParcelWeightGrams / 1000);
    billableWeightGrams = slabs * 1000;
    deliveryChargePaise = slabs * ratePaisePerKg;
  } else {
    // Proportional to exact grams, rounded half-up to the nearest paisa
    billableWeightGrams = totalParcelWeightGrams;
    deliveryChargePaise = Math.round((totalParcelWeightGrams * ratePaisePerKg) / 1000);
  }

  return {
    totalItemWeightGrams,
    packagingWeightGrams,
    totalParcelWeightGrams,
    billableWeightGrams,
    deliveryChargePaise,
  };
}

export function isPincodeServiceable(pincode: string, prefixesCsv: string | undefined) {
  if (!prefixesCsv) return { allowed: true, confirmed: false };
  const prefixes = prefixesCsv.split(",").map((p) => p.trim()).filter(Boolean);
  const matched = prefixes.some((p) => pincode.startsWith(p));
  return { allowed: matched, confirmed: matched };
}

export class DeliveryService {
  /**
   * Calculates authoritative parcel weight and delivery charges from database variant weights.
   * Throws (never substitutes a default charge) when a quote cannot be produced.
   */
  async calculateDeliveryQuote(request: DeliveryQuoteRequest): Promise<DeliveryQuoteResult> {
    if (!isDeliveryQuotable(env)) {
      throw new AppError(
        "Delivery charges cannot be calculated right now: delivery configuration has not been set up by the studio.",
        503,
        "DELIVERY_UNAVAILABLE"
      );
    }

    const destinationPincode = request.destinationPincode.trim();
    const serviceability = isPincodeServiceable(destinationPincode, env.DELIVERY_SERVICEABLE_PINCODE_PREFIXES);
    if (!serviceability.allowed) {
      throw new AppError(
        `We are not able to deliver to pincode ${destinationPincode} yet.`,
        422,
        "DESTINATION_NOT_SERVICEABLE"
      );
    }

    const variantIds = request.items.map((i) => i.variantId);
    const variants = await prisma.productVariant.findMany({
      where: { id: { in: variantIds } },
      select: {
        id: true,
        sku: true,
        weightGrams: true,
        isAvailable: true,
        isPublished: true,
        product: { select: { isPublished: true, isActive: true } },
      },
    });

    const lines: WeighedLine[] = request.items.map((item) => {
      const v = variants.find((x) => x.id === item.variantId);
      if (!v || !v.isPublished || !v.isAvailable || !v.product.isPublished || !v.product.isActive) {
        throw new AppError(
          "One or more items in your bag are no longer available.",
          404,
          "VARIANT_NOT_FOUND"
        );
      }
      return { sku: v.sku, weightGrams: v.weightGrams, quantity: item.quantity };
    });

    const billingMethod = env.DELIVERY_BILLING_METHOD as DeliveryBillingMethod;
    const calc = computeDeliveryCharge(lines, {
      DELIVERY_RATE_PER_KG: env.DELIVERY_RATE_PER_KG,
      PACKAGING_WEIGHT_GRAMS: env.PACKAGING_WEIGHT_GRAMS,
      DELIVERY_BILLING_METHOD: billingMethod,
    });

    return {
      destinationPincode,
      serviceabilityConfirmed: serviceability.confirmed,
      totalItemWeightGrams: calc.totalItemWeightGrams,
      packagingWeightGrams: calc.packagingWeightGrams,
      totalParcelWeightGrams: calc.totalParcelWeightGrams,
      billableWeightGrams: calc.billableWeightGrams,
      ratePerKg: env.DELIVERY_RATE_PER_KG,
      billingMethod,
      deliveryCharge: paiseToRupees(calc.deliveryChargePaise),
      deliveryChargePaise: calc.deliveryChargePaise,
      rulesApproved: env.DELIVERY_RULES_APPROVED,
      notice:
        "Delivery charges are calculated at ₹" +
        env.DELIVERY_RATE_PER_KG +
        "/kg on total parcel weight including packaging. Delivery timelines are confirmed by the studio after dispatch.",
    };
  }
}

export const deliveryService = new DeliveryService();
