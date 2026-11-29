import { prisma } from "../../lib/prisma";
import { AppError } from "../../utils/appError";
import { logger } from "../../utils/logger";
import { applyInventoryOp, OwnerAction, planOwnerTransition } from "../orders/orderLifecycle";
import { toOwnerOrderDTO } from "../orders/orders.mapper";
import { OwnerOrderDTO } from "../orders/orders.types";

const ORDER_INCLUDE = { items: true, customer: true } as const;

export class OwnerService {
  async listOrders(limit = 100): Promise<OwnerOrderDTO[]> {
    const orders = await prisma.order.findMany({
      take: limit,
      orderBy: { createdAt: "desc" },
      include: ORDER_INCLUDE,
    });
    return orders.map(toOwnerOrderDTO);
  }

  /**
   * Applies one owner action atomically. The order row is claimed with a conditional UPDATE that matches
   * the exact lifecycle state the plan was computed from; a concurrent request (double click, second tab,
   * expiry sweeper) that already changed the order makes the claim match zero rows and we return 409
   * without touching inventory.
   */
  async applyAction(orderId: string, action: OwnerAction): Promise<OwnerOrderDTO> {
    const order = await prisma.order.findUnique({ where: { id: orderId }, include: ORDER_INCLUDE });
    if (!order) throw new AppError("Order not found.", 404, "ORDER_NOT_FOUND");

    const plan = planOwnerTransition(order, action);

    await prisma.$transaction(async (tx) => {
      const claimed = await tx.order.updateMany({
        where: {
          id: order.id,
          status: order.status,
          paymentStatus: order.paymentStatus,
          inventoryState: order.inventoryState,
        },
        data: plan.data,
      });
      if (claimed.count !== 1) {
        throw new AppError("This order was changed by another action. Refresh and try again.", 409, "ORDER_STATE_CHANGED");
      }
      if (plan.inventoryOp) await applyInventoryOp(tx, plan.inventoryOp, order.items);
    });

    logger.info("Owner order action applied", { orderNumber: order.orderNumber, action: action.action });
    const updated = await prisma.order.findUniqueOrThrow({ where: { id: order.id }, include: ORDER_INCLUDE });
    return toOwnerOrderDTO(updated);
  }
}

export const ownerService = new OwnerService();
