import { Router } from "express";
import {
  archiveAdminProduct,
  createAdminProduct,
  createProductSchema,
  getAdminProduct,
  listAdminProducts,
  toggleProductPublish,
  updateAdminProduct,
  updateProductSchema,
} from "./adminProducts.controller";
import { validateRequest } from "../../../middleware/validate.middleware";
import { requireAdminAuth } from "../../../middleware/adminAuth.middleware";

export const adminProductsRouter = Router();

adminProductsRouter.use(requireAdminAuth);

adminProductsRouter.get("/", listAdminProducts);
adminProductsRouter.post("/", validateRequest(createProductSchema), createAdminProduct);
adminProductsRouter.get("/:id", getAdminProduct);
adminProductsRouter.patch("/:id", validateRequest(updateProductSchema), updateAdminProduct);
adminProductsRouter.post("/:id/publish", toggleProductPublish);
adminProductsRouter.delete("/:id", archiveAdminProduct);
