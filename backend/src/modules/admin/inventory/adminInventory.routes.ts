import { Router } from "express";
import { adjustStock, adjustStockSchema, listAdjustments, listInventory } from "./adminInventory.controller";
import { validateRequest } from "../../../middleware/validate.middleware";
import { requireAdminAuth } from "../../../middleware/adminAuth.middleware";

export const adminInventoryRouter = Router();

adminInventoryRouter.use(requireAdminAuth);

adminInventoryRouter.get("/", listInventory);
adminInventoryRouter.patch("/:variantId", validateRequest(adjustStockSchema), adjustStock);
adminInventoryRouter.get("/history", listAdjustments);
