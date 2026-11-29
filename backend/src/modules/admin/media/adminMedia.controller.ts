import { Request, Response, NextFunction } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { AppError } from "../../../utils/appError";
import { sendSuccess } from "../../../utils/apiResponse";

const mediaDir = process.env.VERCEL
  ? path.join("/tmp", "uploads", "media")
  : path.resolve(process.cwd(), "uploads", "media");

try {
  fs.mkdirSync(mediaDir, { recursive: true });
} catch {
  // Gracefully ignore filesystem errors in read-only environments
}

const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
});

export const mediaUploadMiddleware = upload.single("file");

function validateImageMagicBytes(buffer: Buffer): "png" | "jpeg" | "webp" | null {
  if (buffer.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return "png";
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "jpeg";
  }

  // WEBP: 'RIFF'....'WEBP'
  const riff = buffer.toString("ascii", 0, 4);
  const webp = buffer.toString("ascii", 8, 12);
  if (riff === "RIFF" && webp === "WEBP") {
    return "webp";
  }

  return null;
}

export async function uploadMedia(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.file || !req.file.buffer) {
      throw new AppError("No file provided for upload.", 400, "FILE_REQUIRED");
    }

    const detectedType = validateImageMagicBytes(req.file.buffer);
    if (!detectedType) {
      throw new AppError(
        "Invalid file content. Only real PNG, JPEG, and WebP images are allowed.",
        400,
        "INVALID_IMAGE_TYPE"
      );
    }

    const uniqueId = crypto.randomBytes(16).toString("hex");
    const filename = `img_${uniqueId}.${detectedType === "jpeg" ? "jpg" : detectedType}`;
    const targetPath = path.join(mediaDir, filename);

    fs.writeFileSync(targetPath, req.file.buffer);

    const publicUrl = `/uploads/media/${filename}`;

    sendSuccess(
      res,
      {
        url: publicUrl,
        filename,
        originalName: req.file.originalname,
        sizeBytes: req.file.size,
        mimeType: req.file.mimetype,
      },
      201
    );
  } catch (err) {
    next(err);
  }
}
