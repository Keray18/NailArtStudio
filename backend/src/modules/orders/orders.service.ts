import crypto from "crypto";
import { OrderStatus, PaymentMethod, PaymentStatus, Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { env, isCodAvailable, isUpiAvailable } from "../../config/env";
import { AppError } from "../../utils/appError";
import { toPaise, paiseToDecimalString, paiseToRupees } from "../../utils/money";
import { calculateVariantPricing } from "../../utils/pricing";
import { deliveryService } from "../delivery/delivery.service";
import { applyInventoryOp } from "./orderLifecycle";
import { OrderWithRelations, toOrderDTO } from "./orders.mapper";
import { CheckoutPreviewDTO, CreateOrderRequest, CreatedOrderDTO, OrderDTO } from "./orders.types";

const ORDER_INCLUDE = { items: true, customer: true } as const;

// Crockford base32 without I, L, O, U: unambiguous when read over the phone
const ORDER_REF_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const MAX_ORDER_NUMBER_ATTEMPTS = 5;

/**
 * Customer-facing order reference: TNL-YYMMDD-XXXXXXXX (8 random base32 chars ≈ 1.1e12 per day).
 * Not an authorization credential: order access always requires the separate orderAccessToken.
 */
export function generateOrderNumber(now = new Date()): string {
  const d = now.toISOString().slice(2, 10).replace(/-/g, "");
  let suffix = "";
  for (let i = 0; i < 8; i++) suffix += ORDER_REF_ALPHABET[crypto.randomInt(ORDER_REF_ALPHABET.length)];
  return `TNL-${d}-${suffix}`;
}

/** SHA-256 over the canonical (order-independent) checkout payload bound to an idempotency key. */
export function checkoutFingerprint(req: CreateOrderRequest): string {
  const canonical = {
    customer: req.customer,
    shippingAddress: {
      addressLine1: req.shippingAddress.addressLine1,
      addressLine2: req.shippingAddress.addressLine2 ?? null,
      landmark: req.shippingAddress.landmark ?? null,
      city: req.shippingAddress.city,
      state: req.shippingAddress.state,
      postalCode: req.shippingAddress.postalCode,
    },
    paymentMethod: req.paymentMethod,
    items: [...req.items].sort((a, b) => a.variantId.localeCompare(b.variantId)),
    notes: req.notes ?? null,
  };
  return crypto.createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}

function isUniqueViolationOn(err: unknown, field: string): boolean {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== "P2002") return false;
  const target = err.meta?.target;
  return Array.isArray(target) ? target.some((t) => String(t).includes(field)) : String(target ?? "").includes(field);
}

export class OrdersService {
  private async findByIdempotencyKey(key: string) {
    return prisma.order.findUnique({ where: { idempotencyKey: key }, include: ORDER_INCLUDE });
  }

  private replay(existing: OrderWithRelations, fingerprint: string): CreatedOrderDTO {
    if (existing.idempotencyFingerprint !== fingerprint) {
      throw new AppError(
        "This checkout attempt was already used for a different order. Please refresh the checkout page and try again.",
        409,
        "IDEMPOTENCY_KEY_REUSED"
      );
    }
    return { ...toOrderDTO(existing), orderAccessToken: existing.orderAccessToken };
  }

  /** Resolves variants with authoritative database prices. Shared by checkout preview and order creation. */
  private async priceItems(items: { variantId: string; quantity: number }[]) {
    const variants = await prisma.productVariant.findMany({
      where: { id: { in: items.map((i) => i.variantId) } },
      include: { product: true },
    });

    let subtotalPaise = 0;
    const lines = items.map((item) => {
      const v = variants.find((x) => x.id === item.variantId);
      if (!v) {
        throw new AppError("One or more items in your bag are no longer available.", 404, "VARIANT_NOT_FOUND");
      }
      if (!v.isPublished || !v.isAvailable || !v.product.isPublished || !v.product.isActive || v.isArchived || v.product.isArchived) {
        throw new AppError(`'${v.product.name} - ${v.title}' is currently not available for purchase.`, 400, "PRODUCT_UNAVAILABLE");
      }
      if (env.ORDER_MODE === "LIVE" && (/^FIX-/i.test(v.sku) || /^FIX-/i.test(v.product.sku))) {
        throw new AppError("This item is not available for purchase.", 400, "PRODUCT_UNAVAILABLE");
      }
      const pricing = calculateVariantPricing(v.price, v.discountType, v.discountValue, v.compareAtPrice);
      const unitPricePaise = toPaise(pricing.effectivePrice);
      const lineTotalPaise = unitPricePaise * item.quantity;
      subtotalPaise += lineTotalPaise;
      return { variant: v, quantity: item.quantity, unitPricePaise, lineTotalPaise };
    });
    const minPaise = Math.round(env.MIN_ORDER_MERCHANDISE_SUBTOTAL * 100);
    return { lines, subtotalPaise, minPaise };
  }

  /**
   * Authoritative checkout preview: the exact figures order creation will use. The checkout page shows
   * these and sends them back as expectedTotals, so cart, checkout and backend never disagree.
   */
  async previewCheckout(items: { variantId: string; quantity: number }[], destinationPincode?: string): Promise<CheckoutPreviewDTO> {
    const { lines, subtotalPaise, minPaise } = await this.priceItems(items);
    const minimumMet = subtotalPaise >= minPaise;
    let delivery: CheckoutPreviewDTO["delivery"] = null;
    if (destinationPincode) {
      delivery = await deliveryService.calculateDeliveryQuote({ items, destinationPincode });
    }
    const deliveryPaise = delivery ? delivery.deliveryChargePaise : null;
    return {
      lines: lines.map((l) => ({
        variantId: l.variant.id,
        productName: l.variant.product.name,
        variantTitle: l.variant.title,
        sku: l.variant.sku,
        unitPrice: paiseToRupees(l.unitPricePaise),
        quantity: l.quantity,
        lineTotal: paiseToRupees(l.lineTotalPaise),
      })),
      subtotal: paiseToRupees(subtotalPaise),
      minOrderMerchandiseSubtotal: paiseToRupees(minPaise),
      minimumMet,
      amountNeededForMinimum: paiseToRupees(Math.max(0, minPaise - subtotalPaise)),
      delivery,
      deliveryCharge: deliveryPaise === null ? null : paiseToRupees(deliveryPaise),
      totalAmount: deliveryPaise === null ? null : paiseToRupees(subtotalPaise + deliveryPaise),
    };
  }

  /**
   * Places a guest order. Returns { order, replayed } where replayed=true means an identical
   * earlier submission (same idempotency key + payload) is being returned instead of a new order.
   */
  async createGuestOrder(request: CreateOrderRequest): Promise<{ order: CreatedOrderDTO; replayed: boolean }> {
    if (env.ORDER_MODE === "DISABLED") {
      throw new AppError("Online ordering is not open yet. Please contact the studio.", 503, "ORDERING_DISABLED");
    }

    const fingerprint = checkoutFingerprint(request);

    // 1. Idempotent replay of an identical earlier submission
    const existing = await this.findByIdempotencyKey(request.idempotencyKey);
    if (existing) return { order: this.replay(existing, fingerprint), replayed: true };

    // 2. Payment method must be explicitly enabled and fully configured
    const methodAvailable = request.paymentMethod === "UPI_MANUAL" ? isUpiAvailable(env) : isCodAvailable(env);
    if (!methodAvailable) {
      throw new AppError(
        request.paymentMethod === "COD"
          ? "Cash on Delivery is not available."
          : "UPI payment is not available.",
        400,
        "PAYMENT_METHOD_UNAVAILABLE"
      );
    }

    // 3-4. Authoritative prices and minimum merchandise subtotal
    const { lines, subtotalPaise, minPaise } = await this.priceItems(request.items);
    if (subtotalPaise < minPaise) {
      throw new AppError(
        `Minimum merchandise order is ₹${paiseToDecimalString(minPaise)}. Your merchandise subtotal is ₹${paiseToDecimalString(subtotalPaise)}. Delivery charges do not count toward the minimum.`,
        400,
        "MINIMUM_ORDER_NOT_MET"
      );
    }

    // 5. Authoritative delivery quote (throws if it cannot be calculated; no fallback charge)
    const quote = await deliveryService.calculateDeliveryQuote({
      items: request.items,
      destinationPincode: request.shippingAddress.postalCode,
    });
    const deliveryPaise = quote.deliveryChargePaise;
    const totalPaise = subtotalPaise + deliveryPaise;

    // 6. Reject stale checkout totals (prices or delivery changed since the customer reviewed them)
    const expected = request.expectedTotals;
    const mismatch =
      Math.round(expected.subtotal * 100) !== subtotalPaise ||
      Math.round(expected.deliveryCharge * 100) !== deliveryPaise ||
      Math.round(expected.totalAmount * 100) !== totalPaise;
    if (mismatch) {
      throw new AppError(
        `Your order total has changed. Merchandise ₹${paiseToDecimalString(subtotalPaise)} + delivery charges ₹${paiseToDecimalString(deliveryPaise)} = ₹${paiseToDecimalString(totalPaise)}. Please review and confirm again.`,
        409,
        "CHECKOUT_TOTALS_CHANGED",
        [
          { field: "subtotal", message: String(paiseToRupees(subtotalPaise)) },
          { field: "deliveryCharge", message: String(paiseToRupees(deliveryPaise)) },
          { field: "totalAmount", message: String(paiseToRupees(totalPaise)) },
        ]
      );
    }

    const reservationMinutes =
      request.paymentMethod === "UPI_MANUAL" ? env.UPI_RESERVATION_MINUTES : env.COD_RESERVATION_MINUTES;
    const expiresAt = new Date(Date.now() + reservationMinutes * 60 * 1000);
    const orderAccessToken = crypto.randomUUID();
    const { customer, shippingAddress } = request;
    const addressSnapshot = {
      fullName: customer.fullName,
      phone: customer.phone,
      email: customer.email,
      addressLine1: shippingAddress.addressLine1,
      addressLine2: shippingAddress.addressLine2 ?? null,
      landmark: shippingAddress.landmark ?? null,
      city: shippingAddress.city,
      state: shippingAddress.state,
      postalCode: shippingAddress.postalCode,
      country: "India",
    };

    // 7. Atomic: reserve stock + persist order. Bounded retry on order-number collision.
    for (let attempt = 1; attempt <= MAX_ORDER_NUMBER_ATTEMPTS; attempt++) {
      const orderNumber = generateOrderNumber();
      try {
        const created = await prisma.$transaction(async (tx) => {
          await applyInventoryOp(tx, "RESERVE", request.items);

          let dbCustomer = await tx.customer.findFirst({ where: { phone: customer.phone } });
          dbCustomer = dbCustomer
            ? await tx.customer.update({
                where: { id: dbCustomer.id },
                data: { fullName: customer.fullName, email: customer.email },
              })
            : await tx.customer.create({
                data: { fullName: customer.fullName, phone: customer.phone, email: customer.email, isGuest: true },
              });

          await tx.address.create({
            data: {
              customerId: dbCustomer.id,
              fullName: customer.fullName,
              phone: customer.phone,
              addressLine1: shippingAddress.addressLine1,
              addressLine2: shippingAddress.addressLine2 ?? null,
              landmark: shippingAddress.landmark ?? null,
              city: shippingAddress.city,
              state: shippingAddress.state,
              postalCode: shippingAddress.postalCode,
              country: "India",
            },
          });

          const storeSettings = await tx.storeSettings.findUnique({ where: { id: "default" } }).catch(() => null);

          return tx.order.create({
            data: {
              orderNumber,
              orderAccessToken,
              idempotencyKey: request.idempotencyKey,
              idempotencyFingerprint: fingerprint,
              customerId: dbCustomer.id,
              status: OrderStatus.PENDING,
              paymentMethod: request.paymentMethod === "UPI_MANUAL" ? PaymentMethod.UPI_MANUAL : PaymentMethod.COD,
              paymentStatus:
                request.paymentMethod === "UPI_MANUAL" ? PaymentStatus.PENDING_VERIFICATION : PaymentStatus.PENDING,
              verificationStatus: "UNVERIFIED",
              inventoryState: "RESERVED",
              isTestOrder: env.ORDER_MODE !== "LIVE",
              subtotal: paiseToDecimalString(subtotalPaise),
              deliveryCharge: paiseToDecimalString(deliveryPaise),
              shippingFee: paiseToDecimalString(deliveryPaise), // legacy column kept in sync
              totalWeightGrams: quote.totalParcelWeightGrams,
              packagingWeightGrams: quote.packagingWeightGrams,
              totalAmount: paiseToDecimalString(totalPaise),
              shippingAddressSnapshot: addressSnapshot,
              notes: request.notes ?? null,
              expiresAt,
              paymentQrVersion: storeSettings?.paymentQrVersion ?? null,
              paymentQrPayloadSnapshot: storeSettings?.paymentQrPayload ?? null,
              paymentQrUrlSnapshot: storeSettings?.paymentQrImageUrl ?? null,
              items: {
                create: lines.map((l) => ({
                  variantId: l.variant.id,
                  productName: l.variant.product.name,
                  variantTitle: l.variant.title,
                  sku: l.variant.sku,
                  unitPrice: paiseToDecimalString(l.unitPricePaise),
                  weightGrams: l.variant.weightGrams!,
                  quantity: l.quantity,
                  lineTotal: paiseToDecimalString(l.lineTotalPaise),
                })),
              },
            },
            include: ORDER_INCLUDE,
          });
        });
        return { order: { ...toOrderDTO(created), orderAccessToken: created.orderAccessToken }, replayed: false };
      } catch (err) {
        // A concurrent identical submission may have won the race (we then fail on the unique key, or on
        // stock it already reserved). Its transaction holds the only reservation: return that order.
        const winner = await this.findByIdempotencyKey(request.idempotencyKey);
        if (winner) return { order: this.replay(winner, fingerprint), replayed: true };
        if (isUniqueViolationOn(err, "orderNumber") && attempt < MAX_ORDER_NUMBER_ATTEMPTS) continue;
        throw err;
      }
    }
    throw new AppError("Could not allocate an order reference. Please try again.", 503, "ORDER_NUMBER_UNAVAILABLE");
  }

  private async findAuthorized(orderNumber: string, token: string): Promise<OrderWithRelations> {
    const order = await prisma.order.findUnique({ where: { orderNumber }, include: ORDER_INCLUDE });
    const tokenOk =
      !!order &&
      order.orderAccessToken.length === token.length &&
      crypto.timingSafeEqual(Buffer.from(order.orderAccessToken), Buffer.from(token));
    if (!order || !tokenOk) {
      throw new AppError("Order reference not found or invalid security token.", 404, "ORDER_NOT_FOUND");
    }
    return order;
  }

  async getOrderByNumberAndToken(orderNumber: string, token: string): Promise<OrderDTO> {
    return toOrderDTO(await this.findAuthorized(orderNumber, token));
  }

  /**
   * Records the customer's claimed UPI UTR. This is an unverified claim: payment stays
   * PENDING_VERIFICATION until the owner confirms receipt. Guarded against racing with expiry
   * and owner actions via a conditional update.
   */
  async submitCustomerUtr(orderNumber: string, token: string, utr: string): Promise<OrderDTO> {
    const order = await this.findAuthorized(orderNumber, token);

    if (order.paymentMethod !== PaymentMethod.UPI_MANUAL) {
      throw new AppError("This order does not use UPI payment.", 400, "PAYMENT_METHOD_MISMATCH");
    }
    if (order.status === OrderStatus.EXPIRED) {
      throw new AppError(
        "This order's payment window has closed and the items were released. If you already paid, please contact the studio with your UTR.",
        409,
        "ORDER_EXPIRED"
      );
    }
    if (order.paymentStatus === PaymentStatus.PAID || order.status !== OrderStatus.PENDING) {
      return toOrderDTO(order);
    }

    const cleanUtr = utr.trim().toUpperCase();
    const result = await prisma.order.updateMany({
      where: {
        id: order.id,
        status: OrderStatus.PENDING,
        paymentStatus: PaymentStatus.PENDING_VERIFICATION,
      },
      data: {
        paymentReference: cleanUtr,
        verificationStatus: "UTR_SUBMITTED",
        paymentNotes: `${order.paymentNotes ? order.paymentNotes + "\n" : ""}[${new Date().toISOString()}] Customer submitted UTR ${cleanUtr} (unverified)`,
      },
    });
    if (result.count !== 1) {
      throw new AppError("This order changed while submitting. Please refresh the page.", 409, "ORDER_STATE_CHANGED");
    }
    return this.getOrderByNumberAndToken(orderNumber, token);
  }
}

export const ordersService = new OrdersService();
