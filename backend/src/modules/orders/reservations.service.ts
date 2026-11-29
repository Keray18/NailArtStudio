import { OrderStatus, PaymentStatus, Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";
import { env } from "../../config/env";
import { logger } from "../../utils/logger";
import { applyInventoryOp } from "./orderLifecycle";

/**
 * An order is eligible for expiry when it is still PENDING with stock RESERVED, unpaid, past its
 * reservation deadline, and the customer has NOT submitted a UTR (those need merchant review).
 * Applies to both manual-UPI orders (not paid in time) and COD orders (not accepted by the owner in time).
 */
function eligibleWhere(now: Date): Prisma.OrderWhereInput {
  return {
    status: OrderStatus.PENDING,
    inventoryState: "RESERVED",
    paymentStatus: { not: PaymentStatus.PAID },
    verificationStatus: { not: "UTR_SUBMITTED" },
    expiresAt: { lt: now },
  };
}

/**
 * Releases expired reservations exactly once. Safe to run repeatedly and concurrently (including from
 * several backend processes): each order is claimed with a conditional UPDATE inside the same transaction
 * that releases its stock, so a racing payment confirmation or second sweeper simply finds nothing to claim.
 */
export async function expireStaleReservations(now: Date = new Date()): Promise<{ expired: string[] }> {
  const candidates = await prisma.order.findMany({
    where: eligibleWhere(now),
    select: { id: true },
    orderBy: { expiresAt: "asc" },
    take: 200,
  });

  const expired: string[] = [];
  for (const { id } of candidates) {
    const orderNumber = await prisma.$transaction(async (tx) => {
      const claimed = await tx.order.updateMany({
        where: { id, ...eligibleWhere(now) },
        data: {
          status: OrderStatus.EXPIRED,
          inventoryState: "RELEASED",
          cancellationReason: "Reservation expired before payment confirmation / order acceptance",
        },
      });
      if (claimed.count !== 1) return null;
      const items = await tx.orderItem.findMany({ where: { orderId: id }, select: { variantId: true, quantity: true } });
      await applyInventoryOp(tx, "RELEASE", items);
      const o = await tx.order.findUniqueOrThrow({ where: { id }, select: { orderNumber: true } });
      return o.orderNumber;
    });
    if (orderNumber) expired.push(orderNumber);
  }

  if (expired.length > 0) {
    logger.info(`Released stock for ${expired.length} expired order reservation(s)`, { orders: expired });
  }
  return { expired };
}

let sweeper: NodeJS.Timeout | null = null;

/** Runs once immediately (recovers reservations that expired while the backend was down), then periodically. */
export function startReservationSweeper(): void {
  if (sweeper) return;
  const run = () => {
    expireStaleReservations().catch((err) =>
      logger.error("Reservation expiry sweep failed", { error: err instanceof Error ? err.message : String(err) })
    );
  };
  run();
  sweeper = setInterval(run, env.RESERVATION_SWEEP_INTERVAL_SECONDS * 1000);
  sweeper.unref();
}

export function stopReservationSweeper(): void {
  if (sweeper) clearInterval(sweeper);
  sweeper = null;
}
