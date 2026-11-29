import { Request, Response, NextFunction } from "express";
import { adminAuthService } from "../modules/admin/auth/adminAuth.service";
import { AdminProfileDTO } from "../modules/admin/auth/adminAuth.types";
import { AppError } from "../utils/appError";

declare global {
  namespace Express {
    interface Request {
      admin?: AdminProfileDTO;
      adminSessionToken?: string;
    }
  }
}

const COOKIE_SESSION_NAME = "tnl_admin_session";
const COOKIE_CSRF_NAME = "tnl_admin_csrf";
const CSRF_HEADER_NAME = "x-admin-csrf";

/**
 * Middleware that strictly protects administrative routes.
 * Accepts session token from HttpOnly cookie or Authorization Bearer header.
 * Enforces CSRF protection on mutating methods when authenticated via cookie.
 */
export async function requireAdminAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    let token: string | undefined = req.cookies?.[COOKIE_SESSION_NAME];
    let isCookieAuth = Boolean(token);

    if (!token && req.headers.authorization) {
      const parts = req.headers.authorization.split(" ");
      if (parts.length === 2 && parts[0].toLowerCase() === "bearer") {
        token = parts[1];
        isCookieAuth = false;
      }
    }

    if (!token) {
      throw new AppError("Authentication required.", 401, "UNAUTHORIZED");
    }

    // CSRF verification for cookie-authenticated mutating requests
    const mutatingMethods = ["POST", "PATCH", "PUT", "DELETE"];
    if (isCookieAuth && mutatingMethods.includes(req.method.toUpperCase())) {
      const csrfCookie = req.cookies?.[COOKIE_CSRF_NAME];
      const csrfHeader = req.headers[CSRF_HEADER_NAME] as string | undefined;

      if (!csrfCookie || !csrfHeader || csrfCookie !== csrfHeader) {
        throw new AppError("CSRF validation failed. Missing or mismatched CSRF token.", 403, "CSRF_ERROR");
      }
    }

    const { admin, sessionToken } = await adminAuthService.validateSession(token);
    req.admin = admin;
    req.adminSessionToken = sessionToken;
    next();
  } catch (err) {
    next(err);
  }
}
