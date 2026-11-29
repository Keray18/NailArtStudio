import { Router } from "express";
import { getAdminOverview } from "./adminOverview.controller";
import { requireAdminAuth } from "../../../middleware/adminAuth.middleware";

export const adminOverviewRouter = Router();

adminOverviewRouter.get("/", requireAdminAuth, getAdminOverview);
