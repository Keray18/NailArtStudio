import { Router } from "express";
import {
  adminOrderActionSchema,
  applyAdminOrderAction,
  getAdminOrderById,
  listAdminOrders,
} from "./adminOrders.controller";
import { validateRequest } from "../../../middleware/validate.middleware";
import { requireAdminAuth } from "../../../middleware/adminAuth.middleware";

export const adminOrdersRouter = Router();

adminOrdersRouter.use(requireAdminAuth);

adminOrdersRouter.get("/", listAdminOrders);
adminOrdersRouter.get("/:id", getAdminOrderById);
adminOrdersRouter.post("/:id/actions", validateRequest(adminOrderActionSchema), applyAdminOrderAction);
