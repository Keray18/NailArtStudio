import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { adminInventoryService } from "./adminInventory.service";
import { sendSuccess } from "../../../utils/apiResponse";

export const adjustStockSchema = {
  body: z.object({
    quantity: z.coerce.number().int().nonnegative("Quantity must be a non-negative integer"),
    reason: z.string().min(2, "Reason must be at least 2 characters").max(255),
  }),
};

export async function listInventory(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const search = req.query.search as string | undefined;
    const items = await adminInventoryService.listInventory(search);
    sendSuccess(res, items, 200);
  } catch (err) {
    next(err);
  }
}

export async function adjustStock(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const adminId = req.admin!.id;
    const variantId = Array.isArray(req.params.variantId) ? req.params.variantId[0] : req.params.variantId;
    const { quantity, reason } = req.body;
    const updated = await adminInventoryService.adjustStock(variantId, adminId, quantity, reason);
    sendSuccess(res, updated, 200);
  } catch (err) {
    next(err);
  }
}

export async function listAdjustments(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const variantId = req.query.variantId as string | undefined;
    const adjustments = await adminInventoryService.listAdjustments(variantId);
    sendSuccess(res, adjustments, 200);
  } catch (err) {
    next(err);
  }
}
