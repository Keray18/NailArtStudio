import jsQR from "jsqr";
import { PNG } from "pngjs";
import jpeg from "jpeg-js";
import { AppError } from "./appError";
import { logger } from "./logger";

export interface DecodedQrResult {
  rawPayload: string;
  isUpi: boolean;
  vpa?: string;
  payeeName?: string;
}

/**
 * Decodes a QR code from a raw image buffer (PNG or JPEG).
 * Validates that the payload conforms to UPI payment URI specifications (upi://pay?...).
 */
export function decodeQrImage(buffer: Buffer, mimeType: string): DecodedQrResult {
  let width: number;
  let height: number;
  let rgbaData: Uint8ClampedArray;

  try {
    if (mimeType.includes("png")) {
      const png = PNG.sync.read(buffer);
      width = png.width;
      height = png.height;
      rgbaData = new Uint8ClampedArray(png.data.buffer, png.data.byteOffset, png.data.byteLength);
    } else if (mimeType.includes("jpeg") || mimeType.includes("jpg")) {
      const jpg = jpeg.decode(buffer, { useTArray: true });
      width = jpg.width;
      height = jpg.height;
      rgbaData = new Uint8ClampedArray(jpg.data.buffer, jpg.data.byteOffset, jpg.data.byteLength);
    } else {
      // Attempt PNG first, then JPEG fallback
      try {
        const png = PNG.sync.read(buffer);
        width = png.width;
        height = png.height;
        rgbaData = new Uint8ClampedArray(png.data.buffer, png.data.byteOffset, png.data.byteLength);
      } catch {
        const jpg = jpeg.decode(buffer, { useTArray: true });
        width = jpg.width;
        height = jpg.height;
        rgbaData = new Uint8ClampedArray(jpg.data.buffer, jpg.data.byteOffset, jpg.data.byteLength);
      }
    }
  } catch (err: any) {
    logger.warn("Failed to decode image buffer for QR scanning", { error: err.message });
    throw new AppError("Invalid or unsupported image format. Please upload a clear PNG or JPEG image.", 400, "INVALID_IMAGE_FORMAT");
  }

  const qrCode = jsQR(rgbaData, width, height);
  if (!qrCode || !qrCode.data) {
    throw new AppError("No readable QR code found in the uploaded image. Please ensure the QR is clear and well-lit.", 400, "QR_NOT_FOUND");
  }

  const payload = qrCode.data.trim();
  const isUpi = payload.toLowerCase().startsWith("upi://pay");

  if (!isUpi) {
    throw new AppError("Uploaded QR code is not a valid UPI payment QR code (must start with upi://pay).", 400, "INVALID_UPI_QR");
  }

  // Parse UPI parameters: upi://pay?pa=merchant@upi&pn=The%20Nail%20Lounge&...
  let vpa: string | undefined;
  let payeeName: string | undefined;
  try {
    const url = new URL(payload.replace(/^upi:\/\/pay\?/i, "http://localhost/?"));
    vpa = url.searchParams.get("pa") || undefined;
    payeeName = url.searchParams.get("pn") || undefined;
    const fixedAmount = url.searchParams.get("am");
    if (fixedAmount && Number(fixedAmount) > 0) {
      throw new AppError(
        `Fixed-amount QR code detected (₹${fixedAmount}). The store requires a dynamic or general merchant QR that accepts variable order totals.`,
        400,
        "FIXED_AMOUNT_QR_REJECTED"
      );
    }
  } catch (err: any) {
    if (err instanceof AppError) throw err;
    // URL parsing issue on UPI URI, treat raw string
  }

  return {
    rawPayload: payload,
    isUpi: true,
    vpa,
    payeeName,
  };
}
