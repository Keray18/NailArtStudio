import { Customer, Order, OrderItem, OrderStatus, PaymentMethod, PaymentStatus, Prisma } from "@prisma/client";
import { z } from "zod";
import { env, isUpiAvailable } from "../../config/env";
import { toPaise, paiseToRupees } from "../../utils/money";
import { allowedOwnerActions } from "./orderLifecycle";
import { OrderAddressDTO, OrderDTO, OwnerOrderDTO, UpiPaymentDetailsDTO } from "./orders.types";

export type OrderWithRelations = Order & { items: OrderItem[]; customer: Customer };

const addressSnapshotSchema = z
  .object({
    fullName: z.string().default(""),
    phone: z.string().default(""),
    addressLine1: z.string().default(""),
    addressLine2: z.string().nullish(),
    landmark: z.string().nullish(),
    city: z.string().default(""),
    state: z.string().default(""),
    postalCode: z.string().default(""),
  })
  .passthrough();

function money(v: Prisma.Decimal): number {
  return paiseToRupees(toPaise(v));
}

function parseAddress(snapshot: Prisma.JsonValue): OrderAddressDTO {
  const parsed = addressSnapshotSchema.safeParse(snapshot ?? {});
  const a = parsed.success ? parsed.data : addressSnapshotSchema.parse({});
  return {
    fullName: a.fullName,
    phone: a.phone,
    addressLine1: a.addressLine1,
    addressLine2: a.addressLine2 ?? null,
    landmark: a.landmark ?? null,
    city: a.city,
    state: a.state,
    postalCode: a.postalCode,
  };
}

export function buildUpiPaymentDetails(order: Order): UpiPaymentDetailsDTO | null {
  if (
    order.paymentMethod !== PaymentMethod.UPI_MANUAL ||
    order.paymentStatus === PaymentStatus.PAID ||
    order.status !== OrderStatus.PENDING ||
    !isUpiAvailable(env)
  ) {
    return null;
  }
  const vpa = env.MERCHANT_UPI_VPA!;
  const payeeName = env.MERCHANT_UPI_NAME!;
  const amount = money(order.totalAmount);
  const transactionNote = `Order ${order.orderNumber}`;
  const params = new URLSearchParams({
    pa: vpa,
    pn: payeeName,
    am: amount.toFixed(2),
    cu: "INR",
    tn: transactionNote,
  });
  return {
    upiVpa: vpa,
    payeeName,
    amount,
    currency: "INR",
    transactionNote,
    upiUri: `upi://pay?${params.toString().replace(/\+/g, "%20")}`,
    instructions:
      `Pay exactly ₹${amount.toFixed(2)} to ${vpa} (${payeeName}) using any UPI app, then enter the 12-digit UTR / transaction reference below. ` +
      "Your order is confirmed only after the studio verifies the payment in its bank account.",
  };
}

export function toOrderDTO(order: OrderWithRelations): OrderDTO {
  return {
    orderNumber: order.orderNumber,
    status: order.status,
    paymentMethod: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    verificationStatus: order.verificationStatus,
    paymentReference: order.paymentReference,
    subtotal: money(order.subtotal),
    deliveryCharge: money(order.deliveryCharge),
    totalAmount: money(order.totalAmount),
    totalWeightGrams: order.totalWeightGrams,
    packagingWeightGrams: order.packagingWeightGrams,
    currency: "INR",
    notes: order.notes,
    courierPartner: order.courierPartner,
    trackingNumber: order.trackingNumber,
    isTestOrder: order.isTestOrder,
    createdAt: order.createdAt.toISOString(),
    expiresAt: order.expiresAt ? order.expiresAt.toISOString() : null,
    items: order.items.map((i) => ({
      id: i.id,
      productName: i.productName,
      variantTitle: i.variantTitle,
      sku: i.sku,
      unitPrice: money(i.unitPrice),
      weightGrams: i.weightGrams,
      quantity: i.quantity,
      lineTotal: money(i.lineTotal),
    })),
    shippingAddress: parseAddress(order.shippingAddressSnapshot),
    paymentDetails: buildUpiPaymentDetails(order),
  };
}

export function toOwnerOrderDTO(order: OrderWithRelations): OwnerOrderDTO {
  return {
    ...toOrderDTO(order),
    // Owner view never needs the customer-facing UPI deep link
    paymentDetails: null,
    id: order.id,
    customer: {
      fullName: order.customer.fullName,
      phone: order.customer.phone,
      email: order.customer.email,
    },
    inventoryState: order.inventoryState,
    paymentNotes: order.paymentNotes,
    cancellationReason: order.cancellationReason,
    allowedActions: allowedOwnerActions(order),
    updatedAt: order.updatedAt.toISOString(),
  };
}
