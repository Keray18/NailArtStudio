import crypto from "crypto";
import bcrypt from "bcryptjs";
import { prisma } from "../../../lib/prisma";
import { AppError } from "../../../utils/appError";
import { logger } from "../../../utils/logger";
import { AdminLoginResult, AdminProfileDTO } from "./adminAuth.types";

interface FailedAttemptTracker {
  count: number;
  resetAt: number;
}

const failedAttempts = new Map<string, FailedAttemptTracker>();
const MAX_FAILURES = 5;
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes
const SESSION_DURATION_DAYS = 7;

export class AdminAuthService {
  private hashToken(token: string): string {
    return crypto.createHash("sha256").update(token).digest("hex");
  }

  private checkRateLimit(ip: string): void {
    const now = Date.now();
    const entry = failedAttempts.get(ip);
    if (!entry) return;

    if (now > entry.resetAt) {
      failedAttempts.delete(ip);
      return;
    }

    if (entry.count >= MAX_FAILURES) {
      const waitSec = Math.ceil((entry.resetAt - now) / 1000);
      throw new AppError(
        `Too many failed login attempts. Please wait ${waitSec} seconds before trying again.`,
        429,
        "AUTH_RATE_LIMITED"
      );
    }
  }

  private recordFailure(ip: string): void {
    const now = Date.now();
    const entry = failedAttempts.get(ip) || { count: 0, resetAt: now + LOCKOUT_MS };
    if (now > entry.resetAt) {
      entry.count = 1;
      entry.resetAt = now + LOCKOUT_MS;
    } else {
      entry.count += 1;
    }
    failedAttempts.set(ip, entry);
  }

  private clearFailure(ip: string): void {
    failedAttempts.delete(ip);
  }

  public toDTO(admin: { id: string; username: string; isActive: boolean; lastLoginAt: Date | null; createdAt: Date }): AdminProfileDTO {
    return {
      id: admin.id,
      username: admin.username,
      isActive: admin.isActive,
      lastLoginAt: admin.lastLoginAt ? admin.lastLoginAt.toISOString() : null,
      createdAt: admin.createdAt.toISOString(),
    };
  }

  async login(usernameInput: string, passwordInput: string, clientIp: string): Promise<AdminLoginResult> {
    this.checkRateLimit(clientIp);

    const username = usernameInput.trim();
    if (!username || !passwordInput) {
      this.recordFailure(clientIp);
      throw new AppError("Invalid credentials provided.", 401, "INVALID_CREDENTIALS");
    }

    // Check if any admin account has been provisioned
    const adminCount = await prisma.adminAccount.count();
    if (adminCount === 0) {
      throw new AppError(
        "No administrator account has been provisioned on this server. Run 'npm run admin:provision'.",
        503,
        "ADMIN_NOT_PROVISIONED"
      );
    }

    const admin = await prisma.adminAccount.findUnique({
      where: { username },
    });

    if (!admin || !admin.isActive) {
      this.recordFailure(clientIp);
      throw new AppError("Invalid credentials provided.", 401, "INVALID_CREDENTIALS");
    }

    const isMatch = await bcrypt.compare(passwordInput, admin.passwordHash);
    if (!isMatch) {
      this.recordFailure(clientIp);
      throw new AppError("Invalid credentials provided.", 401, "INVALID_CREDENTIALS");
    }

    // Login successful
    this.clearFailure(clientIp);

    // Update lastLoginAt
    const now = new Date();
    await prisma.adminAccount.update({
      where: { id: admin.id },
      data: { lastLoginAt: now },
    });

    // Create opaque session token
    const sessionToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = this.hashToken(sessionToken);
    const expiresAt = new Date(Date.now() + SESSION_DURATION_DAYS * 24 * 60 * 60 * 1000);

    await prisma.adminSession.create({
      data: {
        adminId: admin.id,
        tokenHash,
        expiresAt,
      },
    });

    // Generate CSRF token
    const csrfToken = crypto.randomBytes(16).toString("hex");

    logger.info("Admin successfully authenticated", { adminId: admin.id, username: admin.username });

    return {
      admin: this.toDTO({ ...admin, lastLoginAt: now }),
      sessionToken,
      csrfToken,
      expiresAt,
    };
  }

  async validateSession(rawToken: string): Promise<{ admin: AdminProfileDTO; sessionToken: string }> {
    if (!rawToken || typeof rawToken !== "string") {
      throw new AppError("Authentication required.", 401, "UNAUTHORIZED");
    }

    const tokenHash = this.hashToken(rawToken.trim());
    const session = await prisma.adminSession.findUnique({
      where: { tokenHash },
      include: { admin: true },
    });

    if (!session) {
      throw new AppError("Invalid session. Please log in again.", 401, "UNAUTHORIZED");
    }

    if (session.expiresAt < new Date()) {
      // Clean up expired session
      await prisma.adminSession.delete({ where: { id: session.id } }).catch(() => {});
      throw new AppError("Session expired. Please log in again.", 401, "SESSION_EXPIRED");
    }

    if (!session.admin.isActive) {
      throw new AppError("Administrator account is inactive.", 403, "ACCOUNT_INACTIVE");
    }

    return {
      admin: this.toDTO(session.admin),
      sessionToken: rawToken,
    };
  }

  async logout(rawToken?: string): Promise<void> {
    if (!rawToken) return;
    const tokenHash = this.hashToken(rawToken.trim());
    await prisma.adminSession.deleteMany({
      where: { tokenHash },
    });
  }

  async verifyPassword(adminId: string, passwordInput: string): Promise<boolean> {
    const admin = await prisma.adminAccount.findUnique({ where: { id: adminId } });
    if (!admin) return false;
    return bcrypt.compare(passwordInput, admin.passwordHash);
  }

  async revokeAllSessions(adminId: string): Promise<number> {
    const deleted = await prisma.adminSession.deleteMany({
      where: { adminId },
    });
    return deleted.count;
  }
}

export const adminAuthService = new AdminAuthService();
