import { Router } from "express";
import {
  getStoreSettings,
  qrUploadMiddleware,
  updatePaymentQr,
  updateSettingsSchema,
  updateStoreSettings,
} from "./adminSettings.controller";
import { validateRequest } from "../../../middleware/validate.middleware";
import { requireAdminAuth } from "../../../middleware/adminAuth.middleware";

export const adminSettingsRouter = Router();

adminSettingsRouter.use(requireAdminAuth);

adminSettingsRouter.get("/", getStoreSettings);
adminSettingsRouter.patch("/", validateRequest(updateSettingsSchema), updateStoreSettings);
adminSettingsRouter.post("/payment-qr", qrUploadMiddleware, updatePaymentQr);
