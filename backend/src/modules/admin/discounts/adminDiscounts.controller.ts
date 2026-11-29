import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { adminDiscountsService } from "./adminDiscounts.service";
import { sendSuccess } from "../../../utils/apiResponse";

export const updatePricingSchema = {
  body: z.object({
    regularPrice: z.coerce.number().positive().optional(),
    compareAtPrice: z.coerce.number().positive().nullable().optional(),
    discountType: z.enum(["PERCENTAGE", "FIXED_PRICE"]).nullable().optional(),
    discountValue: z.coerce.number().positive().nullable().optional(),
  }),
};

export async function listDiscounts(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const search = req.query.search as string | undefined;
    const items = await adminDiscountsService.listVariantPricings(search);
    sendSuccess(res, items, 200);
  } catch (err) {
    next(err);
  }
}

export async function updatePricing(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const variantId = Array.isArray(req.params.variantId) ? req.params.variantId[0] : req.params.variantId;
    const updated = await adminDiscountsService.updatePricing(variantId, req.body);
    sendSuccess(res, updated, 200);
  } catch (err) {
    next(err);
  }
}
