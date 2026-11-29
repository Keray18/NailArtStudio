import { Router } from "express";
import { adminAuthRouter } from "./auth/adminAuth.routes";
import { adminOverviewRouter } from "./overview/adminOverview.routes";
import { adminProductsRouter } from "./products/adminProducts.routes";
import { adminInventoryRouter } from "./inventory/adminInventory.routes";
import { adminDiscountsRouter } from "./discounts/adminDiscounts.routes";
import { adminSettingsRouter } from "./settings/adminSettings.routes";
import { adminOrdersRouter } from "./orders/adminOrders.routes";
import { adminMediaRouter } from "./media/adminMedia.routes";

export const adminRouter = Router();

adminRouter.use("/auth", adminAuthRouter);
adminRouter.use("/overview", adminOverviewRouter);
adminRouter.use("/products", adminProductsRouter);
adminRouter.use("/inventory", adminInventoryRouter);
adminRouter.use("/discounts", adminDiscountsRouter);
adminRouter.use("/settings", adminSettingsRouter);
adminRouter.use("/orders", adminOrdersRouter);
adminRouter.use("/media", adminMediaRouter);
