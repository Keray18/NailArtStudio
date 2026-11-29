function isLocalhostDb(url?: string): boolean {
  if (!url) return true;
  return url.includes("localhost") || url.includes("127.0.0.1");
}

// Fallback database URL mapping for Vercel Serverless Function
const cloudDbUrl =
  process.env.POSTGRES_PRISMA_DATABASE_URL ||
  process.env.POSTGRES_PRISMA_URL ||
  process.env.POSTGRES_URL ||
  process.env.POSTGRES_DATABASE_URL ||
  process.env.STORAGE_URL;

if (cloudDbUrl && isLocalhostDb(process.env.DATABASE_URL)) {
  process.env.DATABASE_URL = cloudDbUrl;
} else if (!process.env.DATABASE_URL && process.env.DATABASE_URL_UNPOOLED) {
  process.env.DATABASE_URL = process.env.DATABASE_URL_UNPOOLED;
}

let app: any = null;
let initError: any = null;

try {
  const { createApp } = require("../src/app");
  app = createApp();
} catch (err: any) {
  initError = err;
  console.error("FATAL: Failed to initialize application in serverless handler:", err);
}

export default function handler(req: any, res: any) {
  if (initError) {
    const origin = req.headers?.origin || "*";
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization,X-Request-Id,X-Admin-CSRF,x-admin-csrf");
    if (req.method === "OPTIONS") {
      return res.status(204).end();
    }
    return res.status(500).json({
      success: false,
      error: "SERVER_INITIALIZATION_ERROR",
      message: initError.message || String(initError),
      details: initError.stack ? initError.stack.split("\n").slice(0, 5) : undefined,
    });
  }
  return app(req, res);
}
