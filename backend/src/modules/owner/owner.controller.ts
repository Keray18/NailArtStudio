import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { ownerService } from "./owner.service";
import { sendSuccess } from "../../utils/apiResponse";
import { RequestValidationSchema } from "../../middleware/validate.middleware";
import { OwnerAction } from "../orders/orderLifecycle";

const note = z.string().trim().min(1).max(300).optional();
const courierPartner = z.string().trim().min(2).max(100).optional();
const trackingNumber = z.string().trim().min(3).max(100).optional();

export const ownerActionBodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("CONFIRM_PAYMENT"), note }).strict(),
  z.object({ action: z.literal("ACCEPT_COD"), note }).strict(),
  z.object({ action: z.literal("MARK_SHIPPED"), courierPartner, trackingNumber }).strict(),
  z.object({ action: z.literal("MARK_DELIVERED") }).strict(),
  z.object({ action: z.literal("CONFIRM_COD_COLLECTED"), note }).strict(),
  z.object({ action: z.literal("UPDATE_TRACKING"), courierPartner, trackingNumber }).strict(),
  z
    .object({
      action: z.literal("CANCEL"),
      reason: z.string().trim().min(3, "A cancellation reason is required").max(300),
      restock: z.boolean().optional(),
    })
    .strict(),
]);

export const ownerActionSchema: RequestValidationSchema = {
  params: z.object({ id: z.string().uuid("Invalid order id") }).strict(),
  body: ownerActionBodySchema,
};

export const ownerListSchema: RequestValidationSchema = {
  query: z.object({ limit: z.coerce.number().int().min(1).max(500).optional() }).strict(),
};

export async function getOwnerOrders(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const limit = req.query.limit === undefined ? undefined : Number(req.query.limit);
    sendSuccess(res, await ownerService.listOrders(limit), 200);
  } catch (err) {
    next(err);
  }
}

export async function applyOwnerOrderAction(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const updated = await ownerService.applyAction(String(req.params.id), req.body as OwnerAction);
    sendSuccess(res, updated, 200);
  } catch (err) {
    next(err);
  }
}
