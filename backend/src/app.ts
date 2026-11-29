import express, { Application, Request, Response, NextFunction } from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import path from "path";
import fs from "fs";
import { env } from "./config/env";
import { requestIdMiddleware } from "./middleware/requestId.middleware";
import { globalRateLimiter } from "./middleware/rateLimit.middleware";
import { notFoundMiddleware } from "./middleware/notFound.middleware";
import { errorMiddleware } from "./middleware/error.middleware";
import { healthRouter } from "./modules/health/health.routes";
import { categoriesRouter } from "./modules/catalogue/categories/categories.routes";
import { collectionsRouter } from "./modules/catalogue/collections/collections.routes";
import { productsRouter } from "./modules/catalogue/products/products.routes";
import { searchRouter } from "./modules/catalogue/search/search.routes";
import { deliveryRouter } from "./modules/delivery/delivery.routes";
import { ordersRouter } from "./modules/orders/orders.routes";
import { ownerRouter } from "./modules/owner/owner.routes";
import { storeRouter } from "./modules/store/store.routes";
import { adminRouter } from "./modules/admin/admin.routes";
import { logger } from "./utils/logger";
import { AppError } from "./utils/appError";
import { redactUrl } from "./utils/redact";

export function createApp(): Application {
  const app = express();

  // 1. Trust proxy for reverse proxies / load balancers
  app.set("trust proxy", 1);

  // 2. Security Headers
  app.use(helmet());

  // 3. CORS Policy
  const allowedOrigins =
    env.NODE_ENV === "production"
      ? [env.FRONTEND_ORIGIN]
      : [env.FRONTEND_ORIGIN, "http://localhost:3000", "http://127.0.0.1:3000"];

  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow requests with no origin (e.g. mobile apps, curl, server-to-server)
        if (!origin) return callback(null, true);
        if (
          allowedOrigins.includes(origin) ||
          (origin.endsWith(".vercel.app") && (origin.includes("nail-art") || origin.includes("keray18")))
        ) {
          return callback(null, true);
        }
        // Requests from non-allowlisted origins are refused outright (also blocks simple cross-site POSTs)
        return callback(new AppError(`Origin ${origin} is not allowed`, 403, "CORS_ORIGIN_DENIED"));
      },
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "X-Request-Id", "X-Admin-CSRF", "x-admin-csrf", "X-Requested-With"],
      maxAge: 600,
    })
  );

  // 4. Cookie Parsing
  app.use(cookieParser());

  // 5. Request Correlation ID
  app.use(requestIdMiddleware);

  // 6. Body Parsing with bounded size limits
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true, limit: "2mb" }));

  // 7. Static file serving for uploads
  const uploadsDir = process.env.VERCEL
    ? path.join("/tmp", "uploads")
    : path.resolve(process.cwd(), "uploads");
  try {
    fs.mkdirSync(uploadsDir, { recursive: true });
  } catch {
    // Ignore in read-only environment
  }
  app.use("/uploads", express.static(uploadsDir));

  // 6. Request Logging Middleware
  app.use((req: Request, res: Response, next: NextFunction) => {
    const startTime = Date.now();
    res.on("finish", () => {
      const durationMs = Date.now() - startTime;
      const safeUrl = redactUrl(req.originalUrl);
      logger.info(`${req.method} ${safeUrl} ${res.statusCode} - ${durationMs}ms`, {
        method: req.method,
        url: safeUrl,
        statusCode: res.statusCode,
        durationMs,
      }, req.id);
    });
    next();
  });

  // 7. Global Rate Limiter
  app.use(globalRateLimiter);

  // 8. API Router (/api/v1)
  const apiV1Router = express.Router();
  apiV1Router.use("/", healthRouter);
  apiV1Router.use("/categories", categoriesRouter);
  apiV1Router.use("/collections", collectionsRouter);
  apiV1Router.use("/products", productsRouter);
  apiV1Router.use("/search", searchRouter);
  apiV1Router.use("/delivery", deliveryRouter);
  apiV1Router.use("/orders", ordersRouter);
  apiV1Router.use("/owner", ownerRouter);
  apiV1Router.use("/store", storeRouter);
  apiV1Router.use("/admin", adminRouter);

  app.use("/api/v1", apiV1Router);

  // Root health probe convenience alias
  app.get("/health", (_req, res) => {
    res.redirect("/api/v1/health");
  });

  // 9. Centralized 404 Handler
  app.use(notFoundMiddleware);

  // 10. Centralized Error Handler
  app.use(errorMiddleware);

  return app;
}

export const app = createApp();

