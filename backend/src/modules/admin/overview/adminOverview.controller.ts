import { Request, Response, NextFunction } from "express";
import { adminOverviewService } from "./adminOverview.service";
import { sendSuccess } from "../../../utils/apiResponse";

export async function getAdminOverview(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await adminOverviewService.getOverview();
    sendSuccess(res, data, 200);
  } catch (err) {
    next(err);
  }
}
