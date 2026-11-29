import { Router } from "express";
import { listDiscounts, updatePricing, updatePricingSchema } from "./adminDiscounts.controller";
import { validateRequest } from "../../../middleware/validate.middleware";
import { requireAdminAuth } from "../../../middleware/adminAuth.middleware";

export const adminDiscountsRouter = Router();

adminDiscountsRouter.use(requireAdminAuth);

adminDiscountsRouter.get("/", listDiscounts);
adminDiscountsRouter.patch("/:variantId", validateRequest(updatePricingSchema), updatePricing);
