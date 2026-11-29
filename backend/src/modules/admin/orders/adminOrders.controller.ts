import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { ownerService } from "../../owner/owner.service";
import { prisma } from "../../../lib/prisma";
import { AppError } from "../../../utils/appError";
import { sendSuccess } from "../../../utils/apiResponse";
import { toOwnerOrderDTO } from "../../orders/orders.mapper";

const ORDER_INCLUDE = { items: true, customer: true } as const;

export const adminOrderActionSchema = {
  body: z.discriminatedUnion("action", [
    z.object({ action: z.literal("CONFIRM_PAYMENT"), notes: z.string().max(500).optional() }),
    z.object({ action: z.literal("ACCEPT_COD"), notes: z.string().max(500).optional() }),
    z.object({
      action: z.literal("MARK_SHIPPED"),
      courierPartner: z.string().min(1, "Courier partner is required").max(100),
      trackingNumber: z.string().min(1, "Tracking reference is required").max(100),
      notes: z.string().max(500).optional(),
    }),
    z.object({ action: z.literal("MARK_DELIVERED"), notes: z.string().max(500).optional() }),
    z.object({ action: z.literal("CONFIRM_COD_COLLECTED"), notes: z.string().max(500).optional() }),
    z.object({
      action: z.literal("UPDATE_TRACKING"),
      courierPartner: z.string().min(1).max(100),
      trackingNumber: z.string().min(1).max(100),
    }),
    z.object({ action: z.literal("CANCEL"), reason: z.string().min(3, "Cancellation reason is required").max(300) }),
  ]),
};

export async function listAdminOrders(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const limit = req.query.limit ? Math.min(200, Math.max(1, Number(req.query.limit))) : 100;
    const orders = await ownerService.listOrders(limit);
    sendSuccess(res, orders, 200);
  } catch (err) {
    next(err);
  }
}

export async function getAdminOrderById(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const order = await prisma.order.findUnique({
      where: { id },
      include: ORDER_INCLUDE,
    });
    if (!order) {
      throw new AppError("Order not found.", 404, "ORDER_NOT_FOUND");
    }
    sendSuccess(res, toOwnerOrderDTO(order), 200);
  } catch (err) {
    next(err);
  }
}

export async function applyAdminOrderAction(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const updated = await ownerService.applyAction(id, req.body);
    sendSuccess(res, updated, 200);
  } catch (err) {
    next(err);
  }
}
