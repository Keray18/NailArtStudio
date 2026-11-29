import { OrderStatus, PaymentMethod, PaymentStatus, Prisma } from "@prisma/client";
import { AppError } from "../../utils/appError";

/**
 * ORDER LIFECYCLE (single source of truth)
 *
 * Fulfilment status (Order.status) and payment status (Order.paymentStatus) are tracked separately.
 * Inventory state (Order.inventoryState) records what this order has done to stock, so each stock
 * mutation happens exactly once:
 *
 *   RESERVED  -- order placed, units held in reservedQuantity
 *   ALLOCATED -- units deducted from physical quantity (payment confirmed / COD accepted)
 *   RELEASED  -- reservation freed without deduction (cancelled or expired before allocation)
 *   RESTOCKED -- allocated units returned to sellable stock (owner confirmed goods are resaleable)
 *
 * Owner actions:
 *   CONFIRM_PAYMENT        UPI, PENDING + PENDING_VERIFICATION + RESERVED  -> CONFIRMED + PAID, ALLOCATED
 *   ACCEPT_COD             COD, PENDING + PENDING + RESERVED               -> CONFIRMED, ALLOCATED
 *   MARK_SHIPPED           CONFIRMED|PROCESSING (ALLOCATED)                 -> SHIPPED
 *   MARK_DELIVERED         SHIPPED                                          -> DELIVERED
 *   CONFIRM_COD_COLLECTED  COD, SHIPPED|DELIVERED, payment PENDING          -> payment PAID (no stock change)
 *   UPDATE_TRACKING        CONFIRMED|PROCESSING|SHIPPED|DELIVERED           -> courier/tracking fields only
 *   CANCEL                 PENDING + RESERVED (unpaid)                      -> CANCELLED, RELEASED
 *                          CONFIRMED|PROCESSING, unpaid COD, ALLOCATED      -> CANCELLED, RESTOCKED if restock=true
 *                                                                              (else stock stays deducted)
 *                          any PAID order                                   -> refused (refunds not implemented)
 *                          SHIPPED / DELIVERED / CANCELLED / EXPIRED        -> refused
 *
 * System transition:
 *   EXPIRE                 PENDING + RESERVED, unpaid, no UTR claim, past expiresAt -> EXPIRED, RELEASED
 */

export const INVENTORY_STATES = ["RESERVED", "ALLOCATED", "RELEASED", "RESTOCKED"] as const;
export type InventoryState = (typeof INVENTORY_STATES)[number];

export const OWNER_ACTIONS = [
  "CONFIRM_PAYMENT",
  "ACCEPT_COD",
  "MARK_SHIPPED",
  "MARK_DELIVERED",
  "CONFIRM_COD_COLLECTED",
  "UPDATE_TRACKING",
  "CANCEL",
] as const;
export type OwnerActionName = (typeof OWNER_ACTIONS)[number];

export type OwnerAction =
  | { action: "CONFIRM_PAYMENT"; note?: string }
  | { action: "ACCEPT_COD"; note?: string }
  | { action: "MARK_SHIPPED"; courierPartner?: string; trackingNumber?: string }
  | { action: "MARK_DELIVERED" }
  | { action: "CONFIRM_COD_COLLECTED"; note?: string }
  | { action: "UPDATE_TRACKING"; courierPartner?: string; trackingNumber?: string }
  | { action: "CANCEL"; reason: string; restock?: boolean };

export type InventoryOp = "RESERVE" | "ALLOCATE" | "RELEASE" | "RESTOCK";

export interface LifecycleSnapshot {
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  inventoryState: string;
  verificationStatus: string;
}

export interface TransitionPlan {
  data: Prisma.OrderUpdateManyMutationInput;
  inventoryOp: InventoryOp | null;
}

const FULFILMENT_READY: OrderStatus[] = [OrderStatus.CONFIRMED, OrderStatus.PROCESSING];

function conflict(message: string, code = "INVALID_ORDER_TRANSITION"): AppError {
  return new AppError(message, 409, code);
}

function appendNote(existing: string | null | undefined, note: string | undefined): string | undefined {
  if (!note) return undefined;
  const line = `[${new Date().toISOString()}] ${note}`;
  return existing ? `${existing}\n${line}` : line;
}

/**
 * Computes the state change for an owner action, or throws 409 when the transition is not allowed.
 * Pure: performs no I/O.
 */
export function planOwnerTransition(
  o: LifecycleSnapshot & { paymentNotes?: string | null },
  a: OwnerAction
): TransitionPlan {
  switch (a.action) {
    case "CONFIRM_PAYMENT": {
      if (o.paymentMethod !== PaymentMethod.UPI_MANUAL) throw conflict("Only manual UPI orders can have payment confirmed this way.");
      if (o.paymentStatus === PaymentStatus.PAID) throw conflict("Payment has already been confirmed for this order.", "ALREADY_PAID");
      if (o.status !== OrderStatus.PENDING || o.paymentStatus !== PaymentStatus.PENDING_VERIFICATION || o.inventoryState !== "RESERVED") {
        throw conflict(`Payment cannot be confirmed for an order in status ${o.status}.`);
      }
      return {
        data: {
          status: OrderStatus.CONFIRMED,
          paymentStatus: PaymentStatus.PAID,
          verificationStatus: "VERIFIED_BY_OWNER",
          inventoryState: "ALLOCATED",
          expiresAt: null,
          ...(a.note ? { paymentNotes: appendNote(o.paymentNotes, `Owner: ${a.note}`) } : {}),
        },
        inventoryOp: "ALLOCATE",
      };
    }
    case "ACCEPT_COD": {
      if (o.paymentMethod !== PaymentMethod.COD) throw conflict("Only Cash on Delivery orders can be accepted this way.");
      if (o.status !== OrderStatus.PENDING || o.inventoryState !== "RESERVED") {
        throw conflict(`COD order cannot be accepted in status ${o.status}.`);
      }
      return {
        data: {
          status: OrderStatus.CONFIRMED,
          inventoryState: "ALLOCATED",
          expiresAt: null,
          ...(a.note ? { paymentNotes: appendNote(o.paymentNotes, `Owner: ${a.note}`) } : {}),
        },
        inventoryOp: "ALLOCATE",
      };
    }
    case "MARK_SHIPPED": {
      if (!FULFILMENT_READY.includes(o.status) || o.inventoryState !== "ALLOCATED") {
        throw conflict(`Order in status ${o.status} cannot be dispatched.`);
      }
      return {
        data: {
          status: OrderStatus.SHIPPED,
          ...(a.courierPartner ? { courierPartner: a.courierPartner } : {}),
          ...(a.trackingNumber ? { trackingNumber: a.trackingNumber } : {}),
        },
        inventoryOp: null,
      };
    }
    case "MARK_DELIVERED": {
      if (o.status !== OrderStatus.SHIPPED) throw conflict(`Order in status ${o.status} cannot be marked delivered.`);
      return { data: { status: OrderStatus.DELIVERED }, inventoryOp: null };
    }
    case "CONFIRM_COD_COLLECTED": {
      if (o.paymentMethod !== PaymentMethod.COD) throw conflict("Only COD orders can have cash collection confirmed.");
      if (o.paymentStatus === PaymentStatus.PAID) throw conflict("Cash collection has already been confirmed.", "ALREADY_PAID");
      if (o.status !== OrderStatus.SHIPPED && o.status !== OrderStatus.DELIVERED) {
        throw conflict("Cash can only be confirmed as collected after the order has been dispatched.");
      }
      return {
        data: {
          paymentStatus: PaymentStatus.PAID,
          verificationStatus: "COD_COLLECTED",
          ...(a.note ? { paymentNotes: appendNote(o.paymentNotes, `Owner: ${a.note}`) } : {}),
        },
        inventoryOp: null,
      };
    }
    case "UPDATE_TRACKING": {
      const allowed: OrderStatus[] = [...FULFILMENT_READY, OrderStatus.SHIPPED, OrderStatus.DELIVERED];
      if (!allowed.includes(o.status)) throw conflict(`Tracking cannot be updated for an order in status ${o.status}.`);
      if (!a.courierPartner && !a.trackingNumber) throw new AppError("Provide a courier name or tracking reference.", 400, "VALIDATION_FAILED");
      return {
        data: {
          ...(a.courierPartner ? { courierPartner: a.courierPartner } : {}),
          ...(a.trackingNumber ? { trackingNumber: a.trackingNumber } : {}),
        },
        inventoryOp: null,
      };
    }
    case "CANCEL": {
      if (o.status === OrderStatus.CANCELLED) throw conflict("Order is already cancelled.", "ALREADY_CANCELLED");
      if (o.paymentStatus === PaymentStatus.PAID) {
        throw conflict(
          "Paid orders cannot be cancelled here: refund handling is not implemented. Refund the customer outside the system first and record it manually.",
          "REFUND_HANDLING_REQUIRED"
        );
      }
      if (o.status === OrderStatus.PENDING && o.inventoryState === "RESERVED") {
        return {
          data: { status: OrderStatus.CANCELLED, inventoryState: "RELEASED", cancellationReason: a.reason, expiresAt: null },
          inventoryOp: "RELEASE",
        };
      }
      if (FULFILMENT_READY.includes(o.status) && o.inventoryState === "ALLOCATED") {
        if (a.restock === undefined) {
          throw new AppError(
            "This order's stock was already deducted. Specify restock=true if the goods are confirmed back on the shelf and resaleable, or restock=false otherwise.",
            400,
            "RESTOCK_DECISION_REQUIRED"
          );
        }
        return {
          data: {
            status: OrderStatus.CANCELLED,
            cancellationReason: a.reason,
            ...(a.restock ? { inventoryState: "RESTOCKED" } : {}),
          },
          inventoryOp: a.restock ? "RESTOCK" : null,
        };
      }
      throw conflict(`Order in status ${o.status} cannot be cancelled.`);
    }
  }
}

/** Actions currently permitted for an order (drives the owner dashboard buttons). */
export function allowedOwnerActions(o: LifecycleSnapshot): OwnerActionName[] {
  const probes: OwnerAction[] = [
    { action: "CONFIRM_PAYMENT" },
    { action: "ACCEPT_COD" },
    { action: "MARK_SHIPPED" },
    { action: "MARK_DELIVERED" },
    { action: "CONFIRM_COD_COLLECTED" },
    { action: "UPDATE_TRACKING", courierPartner: "probe" },
    { action: "CANCEL", reason: "probe", restock: false },
  ];
  return probes
    .filter((p) => {
      try {
        planOwnerTransition(o, p);
        return true;
      } catch {
        return false;
      }
    })
    .map((p) => p.action);
}

/** Aggregates order lines per variant so each inventory row is touched once per operation. */
export function aggregateQuantities(items: { variantId: string; quantity: number }[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const i of items) map.set(i.variantId, (map.get(i.variantId) ?? 0) + i.quantity);
  return map;
}

/**
 * Applies an inventory operation with guarded, row-locking UPDATEs. Each statement only succeeds
 * when the resulting quantities stay valid; otherwise the whole transaction is aborted.
 * Database CHECK constraints (quantity >= 0, reservedQuantity >= 0) are the final backstop.
 */
export async function applyInventoryOp(
  tx: Prisma.TransactionClient,
  op: InventoryOp,
  items: { variantId: string; quantity: number }[]
): Promise<void> {
  for (const [variantId, qty] of aggregateQuantities(items)) {
    let affected: number;
    switch (op) {
      case "RESERVE":
        affected = await tx.$executeRaw`
          UPDATE "product_inventories"
             SET "reservedQuantity" = "reservedQuantity" + ${qty}, "updatedAt" = NOW()
           WHERE "variantId" = ${variantId}::uuid AND "quantity" - "reservedQuantity" >= ${qty}`;
        if (affected !== 1) {
          throw new AppError(
            "Sorry, one or more items just sold out or do not have enough stock for this quantity.",
            409,
            "INSUFFICIENT_STOCK"
          );
        }
        continue;
      case "ALLOCATE":
        affected = await tx.$executeRaw`
          UPDATE "product_inventories"
             SET "quantity" = "quantity" - ${qty}, "reservedQuantity" = "reservedQuantity" - ${qty}, "updatedAt" = NOW()
           WHERE "variantId" = ${variantId}::uuid AND "reservedQuantity" >= ${qty} AND "quantity" >= ${qty}`;
        break;
      case "RELEASE":
        affected = await tx.$executeRaw`
          UPDATE "product_inventories"
             SET "reservedQuantity" = "reservedQuantity" - ${qty}, "updatedAt" = NOW()
           WHERE "variantId" = ${variantId}::uuid AND "reservedQuantity" >= ${qty}`;
        break;
      case "RESTOCK":
        affected = await tx.$executeRaw`
          UPDATE "product_inventories"
             SET "quantity" = "quantity" + ${qty}, "updatedAt" = NOW()
           WHERE "variantId" = ${variantId}::uuid`;
        break;
    }
    if (affected !== 1) {
      throw new AppError(
        `Inventory record for variant ${variantId} is inconsistent with this order (${op}). No changes were made.`,
        409,
        "INVENTORY_INCONSISTENT"
      );
    }
  }
}
