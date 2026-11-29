import { Router } from "express";
import { adminGetSession, adminLogin, adminLogout, loginSchema } from "./adminAuth.controller";
import { validateRequest } from "../../../middleware/validate.middleware";
import { requireAdminAuth } from "../../../middleware/adminAuth.middleware";

export const adminAuthRouter = Router();

adminAuthRouter.post("/login", validateRequest(loginSchema), adminLogin);
adminAuthRouter.post("/logout", adminLogout);
adminAuthRouter.get("/session", requireAdminAuth, adminGetSession);
adminAuthRouter.get("/me", requireAdminAuth, adminGetSession);
