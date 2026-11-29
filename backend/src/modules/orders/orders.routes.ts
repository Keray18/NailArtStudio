import { Router } from "express";
import { createOrder, getOrder, previewCheckout, submitUtr } from "./orders.controller";
import { validateRequest } from "../../middleware/validate.middleware";
import { sensitiveRateLimiter } from "../../middleware/rateLimit.middleware";
import { checkoutPreviewSchema, createOrderSchema, getOrderSchema, submitUtrSchema } from "./orders.validator";

export const ordersRouter = Router();

ordersRouter.post("/preview", validateRequest(checkoutPreviewSchema), previewCheckout);
ordersRouter.post("/", sensitiveRateLimiter, validateRequest(createOrderSchema), createOrder);
ordersRouter.get("/:orderNumber", validateRequest(getOrderSchema), getOrder);
ordersRouter.patch("/:orderNumber/utr", sensitiveRateLimiter, validateRequest(submitUtrSchema), submitUtr);
