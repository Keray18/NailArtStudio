import fs from "fs";
import path from "path";
import { prisma } from "../../../lib/prisma";
import { AppError } from "../../../utils/appError";
import { logger } from "../../../utils/logger";
import { decodeQrImage } from "../../../utils/qrDecoder";
import { adminAuthService } from "../auth/adminAuth.service";

export interface StoreSettingsDTO {
  id: string;
  merchantUpiVpa: string | null;
  merchantUpiName: string | null;
  paymentQrImageUrl: string | null;
  paymentQrPayload: string | null;
  paymentQrVersion: number;
  paymentQrUpdatedAt: string | null;
  supportEmail: string | null;
  supportPhone: string | null;
  supportWhatsapp: string | null;
  orderMode: string;
  minOrderMerchandiseSubtotal: number;
  deliveryRatePerKg: number;
  deliveryBillingMethod: string;
  packagingWeightGrams: number;
  deliveryRulesApproved: boolean;
  reservationMinutes: number;
  updatedAt: string;
}

export class AdminSettingsService {
  async getSettings(): Promise<StoreSettingsDTO> {
    let settings = await prisma.storeSettings.findUnique({
      where: { id: "default" },
    });

    if (!settings) {
      settings = await prisma.storeSettings.create({
        data: {
          id: "default",
          merchantUpiVpa: process.env.MERCHANT_UPI_VPA || null,
          merchantUpiName: process.env.MERCHANT_UPI_NAME || "The Nail Lounge",
          orderMode: (process.env.ORDER_MODE as any) || "DISABLED",
          minOrderMerchandiseSubtotal: 999.00,
          deliveryRatePerKg: 60.00,
          deliveryBillingMethod: process.env.DELIVERY_BILLING_METHOD || "CEIL_KG",
          packagingWeightGrams: 100,
        },
      });
    }

    return {
      id: settings.id,
      merchantUpiVpa: settings.merchantUpiVpa,
      merchantUpiName: settings.merchantUpiName,
      paymentQrImageUrl: settings.paymentQrImageUrl,
      paymentQrPayload: settings.paymentQrPayload,
      paymentQrVersion: settings.paymentQrVersion,
      paymentQrUpdatedAt: settings.paymentQrUpdatedAt ? settings.paymentQrUpdatedAt.toISOString() : null,
      supportEmail: settings.supportEmail,
      supportPhone: settings.supportPhone,
      supportWhatsapp: settings.supportWhatsapp,
      orderMode: settings.orderMode,
      minOrderMerchandiseSubtotal: Number(settings.minOrderMerchandiseSubtotal),
      deliveryRatePerKg: Number(settings.deliveryRatePerKg),
      deliveryBillingMethod: settings.deliveryBillingMethod,
      packagingWeightGrams: settings.packagingWeightGrams,
      deliveryRulesApproved: settings.deliveryRulesApproved,
      reservationMinutes: settings.reservationMinutes,
      updatedAt: settings.updatedAt.toISOString(),
    };
  }

  async updateSettings(data: {
    supportEmail?: string;
    supportPhone?: string;
    supportWhatsapp?: string;
    orderMode?: "DISABLED" | "PRIVATE_TEST" | "LIVE";
    deliveryBillingMethod?: "CEIL_KG" | "PROPORTIONAL";
    packagingWeightGrams?: number;
    reservationMinutes?: number;
    merchantUpiName?: string;
  }): Promise<StoreSettingsDTO> {
    // Current settings
    const current = await this.getSettings();

    // If attempting to switch to LIVE mode, verify QR code is configured
    if (data.orderMode === "LIVE") {
      if (!current.paymentQrPayload || !current.paymentQrImageUrl) {
        throw new AppError(
          "Cannot enable LIVE order mode: A verified merchant payment QR code has not been uploaded.",
          400,
          "MISSING_PAYMENT_QR"
        );
      }
    }

    const updated = await prisma.storeSettings.update({
      where: { id: "default" },
      data: {
        supportEmail: data.supportEmail !== undefined ? data.supportEmail.trim() : undefined,
        supportPhone: data.supportPhone !== undefined ? data.supportPhone.trim() : undefined,
        supportWhatsapp: data.supportWhatsapp !== undefined ? data.supportWhatsapp.trim() : undefined,
        orderMode: data.orderMode,
        deliveryBillingMethod: data.deliveryBillingMethod,
        packagingWeightGrams: data.packagingWeightGrams,
        reservationMinutes: data.reservationMinutes,
        merchantUpiName: data.merchantUpiName !== undefined ? data.merchantUpiName.trim() : undefined,
      },
    });

    return {
      id: updated.id,
      merchantUpiVpa: updated.merchantUpiVpa,
      merchantUpiName: updated.merchantUpiName,
      paymentQrImageUrl: updated.paymentQrImageUrl,
      paymentQrPayload: updated.paymentQrPayload,
      paymentQrVersion: updated.paymentQrVersion,
      paymentQrUpdatedAt: updated.paymentQrUpdatedAt ? updated.paymentQrUpdatedAt.toISOString() : null,
      supportEmail: updated.supportEmail,
      supportPhone: updated.supportPhone,
      supportWhatsapp: updated.supportWhatsapp,
      orderMode: updated.orderMode,
      minOrderMerchandiseSubtotal: Number(updated.minOrderMerchandiseSubtotal),
      deliveryRatePerKg: Number(updated.deliveryRatePerKg),
      deliveryBillingMethod: updated.deliveryBillingMethod,
      packagingWeightGrams: updated.packagingWeightGrams,
      deliveryRulesApproved: updated.deliveryRulesApproved,
      reservationMinutes: updated.reservationMinutes,
      updatedAt: updated.updatedAt.toISOString(),
    };
  }

  async updatePaymentQr(
    adminId: string,
    passwordConfirm: string,
    imageBuffer: Buffer,
    mimeType: string,
    merchantConfirmedVpa?: string
  ): Promise<{ settings: StoreSettingsDTO; decodedVpa?: string; decodedPayee?: string }> {
    // 1. Password Re-authentication Check
    const isPasswordValid = await adminAuthService.verifyPassword(adminId, passwordConfirm);
    if (!isPasswordValid) {
      throw new AppError("Password verification failed. Incorrect administrator password.", 401, "INVALID_PASSWORD_REAUTH");
    }

    // 2. Decode & Inspect QR code payload
    const decoded = decodeQrImage(imageBuffer, mimeType);
    if (!decoded.isUpi || !decoded.rawPayload) {
      throw new AppError("The uploaded image does not contain a valid UPI payment QR code.", 400, "INVALID_UPI_QR");
    }

    // 3. Save QR image to persistent uploads
    const qrDir = process.env.VERCEL
      ? path.join("/tmp", "uploads", "qr")
      : path.resolve(process.cwd(), "uploads", "qr");
    try {
      fs.mkdirSync(qrDir, { recursive: true });
    } catch {
      // Gracefully ignore filesystem errors in read-only environments
    }

    const current = await this.getSettings();
    const newVersion = current.paymentQrVersion + 1;
    const filename = `merchant_qr_v${newVersion}_${Date.now()}.png`;
    const filePath = path.join(qrDir, filename);
    fs.writeFileSync(filePath, imageBuffer);

    const relativeUrl = `/uploads/qr/${filename}`;

    const effectiveVpa = merchantConfirmedVpa?.trim() || decoded.vpa || current.merchantUpiVpa;
    const effectiveName = decoded.payeeName || current.merchantUpiName;

    // 4. Update StoreSettings & write audit log transactionally
    await prisma.$transaction(async (tx) => {
      await tx.storeSettings.update({
        where: { id: "default" },
        data: {
          paymentQrImageUrl: relativeUrl,
          paymentQrPayload: decoded.rawPayload,
          paymentQrVersion: newVersion,
          paymentQrUpdatedAt: new Date(),
          merchantUpiVpa: effectiveVpa,
          merchantUpiName: effectiveName,
        },
      });

      await tx.paymentQrAuditLog.create({
        data: {
          adminId,
          previousPayload: current.paymentQrPayload,
          newPayload: decoded.rawPayload,
          previousImageUrl: current.paymentQrImageUrl,
          newImageUrl: relativeUrl,
          version: newVersion,
        },
      });
    });

    logger.info("Admin updated merchant payment QR code", {
      adminId,
      newVersion,
      vpa: effectiveVpa,
      payee: effectiveName,
    });

    const refreshed = await this.getSettings();
    return {
      settings: refreshed,
      decodedVpa: decoded.vpa,
      decodedPayee: decoded.payeeName,
    };
  }
}

export const adminSettingsService = new AdminSettingsService();
