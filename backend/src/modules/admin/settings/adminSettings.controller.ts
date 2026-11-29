import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import multer from "multer";
import { adminSettingsService } from "./adminSettings.service";
import { sendSuccess } from "../../../utils/apiResponse";
import { AppError } from "../../../utils/appError";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
});

export const qrUploadMiddleware = upload.single("qrImage");

export const updateSettingsSchema = {
  body: z.object({
    supportEmail: z.string().email().optional(),
    supportPhone: z.string().optional(),
    supportWhatsapp: z.string().optional(),
    orderMode: z.enum(["DISABLED", "PRIVATE_TEST", "LIVE"]).optional(),
    deliveryBillingMethod: z.enum(["CEIL_KG", "PROPORTIONAL"]).optional(),
    packagingWeightGrams: z.coerce.number().int().nonnegative().optional(),
    reservationMinutes: z.coerce.number().int().positive().optional(),
    merchantUpiName: z.string().optional(),
  }),
};

export async function getStoreSettings(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const settings = await adminSettingsService.getSettings();
    sendSuccess(res, settings, 200);
  } catch (err) {
    next(err);
  }
}

export async function updateStoreSettings(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const settings = await adminSettingsService.updateSettings(req.body);
    sendSuccess(res, settings, 200);
  } catch (err) {
    next(err);
  }
}

export async function updatePaymentQr(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const adminId = req.admin!.id;
    const { password, merchantConfirmedVpa } = req.body;

    if (!password) {
      throw new AppError("Password is required for sensitive payment QR updates.", 400, "PASSWORD_REQUIRED");
    }

    if (!req.file || !req.file.buffer) {
      throw new AppError("Please upload a payment QR image file.", 400, "FILE_REQUIRED");
    }

    const result = await adminSettingsService.updatePaymentQr(
      adminId,
      password,
      req.file.buffer,
      req.file.mimetype,
      merchantConfirmedVpa
    );

    sendSuccess(res, result, 200);
  } catch (err) {
    next(err);
  }
}
