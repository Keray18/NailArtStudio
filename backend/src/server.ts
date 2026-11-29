import { app } from "./app";
import { env } from "./config/env";
import { logger } from "./utils/logger";
import { disconnectPrisma } from "./lib/prisma";
import { prisma } from "./lib/prisma";
import { startReservationSweeper, stopReservationSweeper } from "./modules/orders/reservations.service";
import http from "http";

const PORT = env.PORT;

/**
 * LIVE mode refuses to start while fictional development fixtures (SKU prefix FIX-) are publicly purchasable.
 */
async function assertLiveCatalogueIsGenuine(): Promise<void> {
  if (env.ORDER_MODE !== "LIVE") return;
  const fixtures = await prisma.productVariant.count({
    where: { isPublished: true, OR: [{ sku: { startsWith: "FIX-" } }, { product: { sku: { startsWith: "FIX-" }, isPublished: true } }] },
  });
  if (fixtures > 0) {
    logger.error(`LIVE mode refused: ${fixtures} published development fixture variant(s) found. Retire fixtures via the catalogue import before going live.`);
    process.exit(1);
  }
}

let server: http.Server;

void (async () => {
  await assertLiveCatalogueIsGenuine();
  server = app.listen(PORT, () => {
    logger.info(`The Nail Lounge Backend API initialized successfully`, {
      port: PORT,
      environment: env.NODE_ENV,
      apiPrefix: "/api/v1",
      orderMode: env.ORDER_MODE,
    });
    if (env.ORDER_MODE !== "LIVE") {
      logger.warn(`ORDER_MODE=${env.ORDER_MODE}: this server is NOT accepting genuine customer orders.`);
    }
  });
  startReservationSweeper();
})();

let isShuttingDown = false;

async function handleShutdown(signal: string, exitCode = 0): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;

  logger.info(`Received ${signal}. Initiating graceful shutdown...`);

  // Force shutdown after timeout if pending connections do not drain
  const forceExitTimer = setTimeout(() => {
    logger.error("Graceful shutdown timeout exceeded (10s). Forcing process termination.");
    process.exit(1);
  }, 10000);
  forceExitTimer.unref();

  stopReservationSweeper();

  // 1. Stop accepting new HTTP requests
  if (!server) process.exit(exitCode);
  server.close(async (err) => {
    if (err) {
      logger.error("Error occurred while closing HTTP server", { error: String(err) });
    } else {
      logger.info("HTTP server closed. No longer accepting new connections.");
    }

    // 2. Disconnect database connections
    await disconnectPrisma();

    logger.info("Graceful shutdown sequence completed. Exiting process.");
    process.exit(exitCode);
  });
}

process.on("SIGINT", () => {
  void handleShutdown("SIGINT", 0);
});

process.on("SIGTERM", () => {
  void handleShutdown("SIGTERM", 0);
});

process.on("unhandledRejection", (reason: unknown) => {
  logger.error("Unhandled Promise Rejection detected", {
    reason: reason instanceof Error ? reason.stack : String(reason),
  });
  void handleShutdown("unhandledRejection", 1);
});

process.on("uncaughtException", (error: Error) => {
  logger.error("Uncaught Exception detected", {
    error: error.message,
    stack: error.stack,
  });
  void handleShutdown("uncaughtException", 1);
});

