import crypto from "crypto";
import { Request, Response, NextFunction } from "express";
import { env } from "../config/env";
import { AppError } from "../utils/appError";
import { logger } from "../utils/logger";

/**
 * Owner authentication: `Authorization: Bearer <OWNER_SECRET_KEY>`.
 * - No credential configured  -> every owner endpoint is unavailable (503). There is no default secret.
 * - Constant-time comparison of SHA-256 digests (length-independent).
 * - Per-IP lockout after OWNER_AUTH_MAX_FAILURES failed attempts within OWNER_AUTH_WINDOW_MS.
 * - HTTPS required in production (req.secure honours `trust proxy`).
 * The header value is never logged.
 */
const failures = new Map<string, { count: number; resetAt: number }>();

export function resetOwnerAuthFailures(): void {
  failures.clear();
}

function digest(value: string): Buffer {
  return crypto.createHash("sha256").update(value, "utf8").digest();
}

export function secretsMatch(provided: string, expected: string): boolean {
  return crypto.timingSafeEqual(digest(provided), digest(expected));
}

export function requireOwnerAuth(req: Request, res: Response, next: NextFunction): void {
  res.setHeader("Cache-Control", "no-store");

  const expected = env.OWNER_SECRET_KEY;
  if (!expected) {
    next(new AppError("Owner access is not configured on this server.", 503, "OWNER_ACCESS_NOT_CONFIGURED"));
    return;
  }

  if (env.NODE_ENV === "production" && !req.secure) {
    next(new AppError("Owner access requires HTTPS.", 403, "HTTPS_REQUIRED"));
    return;
  }

  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const now = Date.now();
  let entry = failures.get(ip);
  if (entry && now > entry.resetAt) {
    failures.delete(ip);
    entry = undefined;
  }
  if (entry && entry.count >= env.OWNER_AUTH_MAX_FAILURES) {
    res.setHeader("Retry-After", Math.ceil((entry.resetAt - now) / 1000).toString());
    next(new AppError("Too many failed owner sign-in attempts. Try again later.", 429, "RATE_LIMIT_EXCEEDED"));
    return;
  }

  const header = req.headers.authorization ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match || !secretsMatch(match[1].trim(), expected)) {
    const e = entry ?? { count: 0, resetAt: now + env.OWNER_AUTH_WINDOW_MS };
    e.count += 1;
    failures.set(ip, e);
    logger.warn("Rejected owner authentication attempt", { failuresInWindow: e.count }, req.id);
    next(new AppError("Invalid or missing owner credentials.", 401, "UNAUTHORIZED"));
    return;
  }

  next();
}
