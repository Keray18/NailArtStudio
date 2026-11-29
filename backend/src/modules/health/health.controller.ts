import { Request, Response } from "express";
import { checkDatabaseHealth } from "../../lib/prisma";
import { sendSuccess, sendError } from "../../utils/apiResponse";

export class HealthController {
  /**
   * GET /api/v1/health
   * Liveness probe: verifies Express server is running and responding to HTTP requests.
   * Does not connect to DB or external systems.
   */
  public getLiveness(_req: Request, res: Response): Response {
    return sendSuccess(res, {
      status: "pass",
      service: "the-nail-lounge-backend",
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * GET /api/v1/ready
   * Readiness probe: checks bounded database connectivity.
   * Returns 200 if connected, 503 Service Unavailable if database is unreachable.
   */
  public async getReadiness(_req: Request, res: Response): Promise<Response> {
    const dbHealth = await checkDatabaseHealth(3000);

    if (!dbHealth.isConnected) {
      const isProd = process.env.NODE_ENV === "production" || process.env.VERCEL === "1";
      const message = isProd
        ? "Database service is temporarily unavailable."
        : dbHealth.error
          ? dbHealth.error.replace(/postgresql:\/\/[^@]+@[^\s/]+/gi, "postgresql://[REDACTED]")
          : "Database ping failed or timed out";

      return sendError(
        res,
        503,
        "SERVICE_UNAVAILABLE",
        "Database connectivity check failed.",
        [
          {
            field: "database",
            message,
          },
        ]
      );
    }

    return sendSuccess(res, {
      status: "ready",
      service: "the-nail-lounge-backend",
      database: {
        status: "connected",
        latencyMs: dbHealth.latencyMs,
      },
      timestamp: new Date().toISOString(),
    });
  }
}

export const healthController = new HealthController();

