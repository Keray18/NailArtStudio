import { Router } from "express";
import { env, isDeliveryQuotable, isOrderingEnabled, isUpiAvailable } from "../../config/env";
import { sendSuccess } from "../../utils/apiResponse";
import { prisma } from "../../lib/prisma";

/**
 * Public, non-secret storefront configuration. The frontend uses this to decide which payment
 * methods to offer and whether checkout is open, so it never advertises something the server refuses.
 */
export async function getPublicStoreConfig() {
  const dbSettings = await prisma.storeSettings.findUnique({ where: { id: "default" } }).catch(() => null);
  const orderMode = dbSettings?.orderMode ?? env.ORDER_MODE;

  return {
    orderMode,
    orderingEnabled: orderMode !== "DISABLED" && isOrderingEnabled(env),
    isTestMode: orderMode !== "LIVE",
    minOrderMerchandiseSubtotal: dbSettings?.minOrderMerchandiseSubtotal
      ? Number(dbSettings.minOrderMerchandiseSubtotal)
      : env.MIN_ORDER_MERCHANDISE_SUBTOTAL,
    paymentMethods: {
      UPI_MANUAL: isUpiAvailable(env) || Boolean(dbSettings?.merchantUpiVpa),
      COD: false, // Strictly manual UPI QR only; NO payment gateways; NO Cash on Delivery
    },
    merchantUpi: {
      vpa: dbSettings?.merchantUpiVpa || env.MERCHANT_UPI_VPA || null,
      name: dbSettings?.merchantUpiName || env.MERCHANT_UPI_NAME || null,
      qrImageUrl: dbSettings?.paymentQrImageUrl || null,
      qrVersion: dbSettings?.paymentQrVersion || 1,
    },
    delivery: {
      available: isDeliveryQuotable(env),
      ratePerKg: dbSettings?.deliveryRatePerKg ? Number(dbSettings.deliveryRatePerKg) : env.DELIVERY_RATE_PER_KG,
      billingMethod: dbSettings?.deliveryBillingMethod || env.DELIVERY_BILLING_METHOD,
      packagingWeightGrams: dbSettings?.packagingWeightGrams ?? env.PACKAGING_WEIGHT_GRAMS ?? null,
      rulesApproved: dbSettings?.deliveryRulesApproved ?? env.DELIVERY_RULES_APPROVED,
    },
    support: {
      email: dbSettings?.supportEmail || null,
      phone: dbSettings?.supportPhone || null,
      whatsapp: dbSettings?.supportWhatsapp || null,
    },
  };
}

export const storeRouter = Router();

storeRouter.get("/config", async (_req, res, next) => {
  try {
    res.setHeader("Cache-Control", "no-store");
    const config = await getPublicStoreConfig();
    sendSuccess(res, config, 200);
  } catch (err) {
    next(err);
  }
});
