import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { adminAuthService } from "./adminAuth.service";
import { sendSuccess } from "../../../utils/apiResponse";
import { env } from "../../../config/env";

export const loginSchema = {
  body: z.object({
    username: z.string().min(1, "Username is required").max(50),
    password: z.string().min(1, "Password is required").max(200),
  }),
};

export async function adminLogin(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { username, password } = req.body;
    const ip = req.ip || req.socket.remoteAddress || "unknown";

    const result = await adminAuthService.login(username, password, ip);

    const isProd = env.NODE_ENV === "production";
    const sameSiteMode: "none" | "lax" = isProd ? "none" : "lax";
    res.cookie("tnl_admin_session", result.sessionToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: sameSiteMode,
      path: "/",
      expires: result.expiresAt,
    });

    res.cookie("tnl_admin_csrf", result.csrfToken, {
      httpOnly: false,
      secure: isProd,
      sameSite: sameSiteMode,
      path: "/",
      expires: result.expiresAt,
    });

    sendSuccess(res, { admin: result.admin, csrfToken: result.csrfToken }, 200);
  } catch (err) {
    next(err);
  }
}

export async function adminLogout(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const token = req.cookies?.tnl_admin_session || req.headers.authorization?.replace(/^bearer\s+/i, "");
    await adminAuthService.logout(token);

    const isProd = env.NODE_ENV === "production";
    const sameSiteMode: "none" | "lax" = isProd ? "none" : "lax";
    res.clearCookie("tnl_admin_session", { path: "/", secure: isProd, sameSite: sameSiteMode });
    res.clearCookie("tnl_admin_csrf", { path: "/", secure: isProd, sameSite: sameSiteMode });

    sendSuccess(res, { message: "Logged out successfully." }, 200);
  } catch (err) {
    next(err);
  }
}

export async function adminGetSession(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    sendSuccess(res, { admin: req.admin }, 200);
  } catch (err) {
    next(err);
  }
}
