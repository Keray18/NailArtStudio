import { Router } from "express";
import { requireOwnerAuth } from "../../middleware/ownerAuth.middleware";
import { validateRequest } from "../../middleware/validate.middleware";
import { applyOwnerOrderAction, getOwnerOrders, ownerActionSchema, ownerListSchema } from "./owner.controller";

export const ownerRouter = Router();

// Every owner route requires `Authorization: Bearer <OWNER_SECRET_KEY>`
ownerRouter.use(requireOwnerAuth);

ownerRouter.get("/orders", validateRequest(ownerListSchema), getOwnerOrders);
ownerRouter.post("/orders/:id/actions", validateRequest(ownerActionSchema), applyOwnerOrderAction);
