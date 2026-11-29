import { Router } from "express";
import { mediaUploadMiddleware, uploadMedia } from "./adminMedia.controller";
import { requireAdminAuth } from "../../../middleware/adminAuth.middleware";

export const adminMediaRouter = Router();

adminMediaRouter.use(requireAdminAuth);
adminMediaRouter.post("/upload", mediaUploadMiddleware, uploadMedia);
