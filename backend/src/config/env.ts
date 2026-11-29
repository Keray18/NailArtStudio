import { z } from "zod";
import dotenv from "dotenv";
import path from "path";

// Load .env from current working directory or backend root
dotenv.config({ path: path.resolve(process.cwd(), ".env") });

function isLocalhostDb(url?: string): boolean {
  if (!url) return true;
  return url.includes("localhost") || url.includes("127.0.0.1");
}

// Support Vercel Postgres / Neon default environment variable names
const cloudDbUrl =
  process.env.POSTGRES_PRISMA_DATABASE_URL ||
  process.env.POSTGRES_PRISMA_URL ||
  process.env.POSTGRES_URL ||
  process.env.POSTGRES_DATABASE_URL ||
  process.env.STORAGE_URL;

if ((process.env.VERCEL === "1" || process.env.NODE_ENV === "production") && cloudDbUrl && isLocalhostDb(process.env.DATABASE_URL)) {
  process.env.DATABASE_URL = cloudDbUrl;
} else if (!process.env.DATABASE_URL && cloudDbUrl) {
  process.env.DATABASE_URL = cloudDbUrl;
} else if (!process.env.DATABASE_URL && process.env.DATABASE_URL_UNPOOLED) {
  process.env.DATABASE_URL = process.env.DATABASE_URL_UNPOOLED;
}

/**
 * Strict boolean parser for environment flags.
 * Only the literal strings "true" and "false" are accepted (case-insensitive, trimmed).
 * Anything else ("1", "yes", "on", "") is rejected instead of being silently coerced.
 * `z.coerce.boolean()` must never be used: it turns the string "false" into `true`.
 */
export function strictBoolean(defaultValue: boolean) {
  return z
    .string()
    .optional()
    .transform((raw, ctx) => {
      if (raw === undefined) return defaultValue;
      const v = raw.trim().toLowerCase();
      if (v === "true") return true;
      if (v === "false") return false;
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `must be exactly "true" or "false" (received "${raw}")`,
      });
      return z.NEVER;
    });
}

const optionalString = z
  .string()
  .optional()
  .transform((v) => (v === undefined || v.trim() === "" ? undefined : v.trim()));

const UPI_VPA_PATTERN = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$/;

/**
 * ORDER_MODE controls whether customer orders can be placed at all.
 * - DISABLED (default): order creation is refused. Fails closed when unconfigured.
 * - PRIVATE_TEST: orders allowed and flagged as test orders; development fixtures may be purchased.
 * - LIVE: real orders; requires complete, approved merchant configuration and no fixture products.
 */
export const ORDER_MODES = ["DISABLED", "PRIVATE_TEST", "LIVE"] as const;
export type OrderMode = (typeof ORDER_MODES)[number];

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(4000),
    FRONTEND_ORIGIN: z.string().default("http://localhost:3000"),
    DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
    RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().positive().default(100),
    LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),

    // --- Ordering ---
    ORDER_MODE: z.enum(ORDER_MODES).default("DISABLED"),
    MIN_ORDER_MERCHANDISE_SUBTOTAL: z.coerce.number().positive().default(999),

    // --- Delivery (₹60/kg is confirmed; billing increment & packaging are NOT yet approved) ---
    DELIVERY_ENABLED: strictBoolean(false),
    DELIVERY_RATE_PER_KG: z.coerce.number().positive().default(60),
    DELIVERY_BILLING_METHOD: z.enum(["CEIL_KG", "PROPORTIONAL", "UNCONFIRMED"]).default("UNCONFIRMED"),
    PACKAGING_WEIGHT_GRAMS: z.coerce.number().int().nonnegative().optional(),
    // Comma-separated pincode prefixes the merchant has confirmed as serviceable. Empty = not restricted
    // (no serviceability promise is made to the customer either way).
    DELIVERY_SERVICEABLE_PINCODE_PREFIXES: optionalString,
    // Must be "true" before LIVE mode: merchant has approved billing increment + packaging allowance.
    DELIVERY_RULES_APPROVED: strictBoolean(false),

    // --- Payments ---
    UPI_ENABLED: strictBoolean(false),
    MERCHANT_UPI_VPA: optionalString,
    MERCHANT_UPI_NAME: optionalString,
    COD_ENABLED: strictBoolean(false),

    // --- Reservations (unapproved test defaults; merchant must confirm before LIVE) ---
    UPI_RESERVATION_MINUTES: z.coerce.number().int().positive().default(120),
    COD_RESERVATION_MINUTES: z.coerce.number().int().positive().default(1440),
    RESERVATION_SWEEP_INTERVAL_SECONDS: z.coerce.number().int().positive().default(60),
    RESERVATION_RULES_APPROVED: strictBoolean(false),

    // --- Owner access ---
    // No default. When missing, every owner endpoint is unavailable (503).
    OWNER_SECRET_KEY: optionalString,
    OWNER_AUTH_MAX_FAILURES: z.coerce.number().int().positive().default(10),
    OWNER_AUTH_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  })
  .superRefine((cfg, ctx) => {
    if (cfg.OWNER_SECRET_KEY !== undefined && cfg.OWNER_SECRET_KEY.length < 32) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["OWNER_SECRET_KEY"],
        message: "must be at least 32 characters (use a long random passphrase)",
      });
    }

    if (cfg.MERCHANT_UPI_VPA !== undefined && !UPI_VPA_PATTERN.test(cfg.MERCHANT_UPI_VPA)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["MERCHANT_UPI_VPA"],
        message: "is not a valid UPI ID (expected name@bank)",
      });
    }

    if (cfg.UPI_ENABLED && (!cfg.MERCHANT_UPI_VPA || !cfg.MERCHANT_UPI_NAME)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["UPI_ENABLED"],
        message: "UPI_ENABLED=true requires MERCHANT_UPI_VPA and MERCHANT_UPI_NAME",
      });
    }

    if (cfg.DELIVERY_SERVICEABLE_PINCODE_PREFIXES !== undefined) {
      const bad = cfg.DELIVERY_SERVICEABLE_PINCODE_PREFIXES.split(",")
        .map((p) => p.trim())
        .filter((p) => !/^\d{1,6}$/.test(p));
      if (bad.length > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["DELIVERY_SERVICEABLE_PINCODE_PREFIXES"],
          message: `contains invalid prefixes: ${bad.join(", ")}`,
        });
      }
    }

    if (cfg.ORDER_MODE === "LIVE") {
      const problems: string[] = [];
      if (cfg.NODE_ENV !== "production") problems.push("NODE_ENV must be production");
      if (!cfg.OWNER_SECRET_KEY) problems.push("OWNER_SECRET_KEY is required");
      if (!cfg.UPI_ENABLED && !cfg.COD_ENABLED) problems.push("at least one payment method must be enabled");
      if (!cfg.DELIVERY_ENABLED) problems.push("DELIVERY_ENABLED must be true");
      if (cfg.DELIVERY_BILLING_METHOD === "UNCONFIRMED") problems.push("DELIVERY_BILLING_METHOD must be confirmed");
      if (cfg.PACKAGING_WEIGHT_GRAMS === undefined) problems.push("PACKAGING_WEIGHT_GRAMS is required");
      if (!cfg.DELIVERY_RULES_APPROVED) problems.push("DELIVERY_RULES_APPROVED must be true");
      if (!cfg.RESERVATION_RULES_APPROVED) problems.push("RESERVATION_RULES_APPROVED must be true");
      if (cfg.FRONTEND_ORIGIN.startsWith("http://")) problems.push("FRONTEND_ORIGIN must use https");
      for (const p of problems) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["ORDER_MODE"], message: `LIVE mode: ${p}` });
      }
    }
  });

export type Env = z.infer<typeof envSchema>;

export function validateEnv(customEnv?: Record<string, string | undefined>): Env {
  const target = customEnv ? { ...customEnv } : { ...process.env };

  const effectiveNodeEnv = target.NODE_ENV ?? process.env.NODE_ENV;
  const isHosted = process.env.VERCEL === "1" || effectiveNodeEnv === "production";
  if (isHosted && cloudDbUrl && isLocalhostDb(target.DATABASE_URL)) {
    target.DATABASE_URL = cloudDbUrl;
  }
  // If in test mode and DATABASE_URL is missing, provide test fallback (local tests only)
  if (!process.env.VERCEL && effectiveNodeEnv === "test" && !target.DATABASE_URL) {
    target.DATABASE_URL = "postgresql://postgres:postgres@localhost:5432/the_nail_lounge_test?schema=public";
  }

  const result = envSchema.safeParse(target);
  if (!result.success) {
    const formatted = result.error.errors
      .map((err) => `  - ${err.path.join(".")}: ${err.message}`)
      .join("\n");
    throw new Error(`[Configuration Error] Invalid environment variables:\n${formatted}`);
  }
  return result.data;
}

let cachedEnv: Env | null = null;

export function getEnv(): Env {
  if (!cachedEnv) {
    cachedEnv = validateEnv();
  }
  return cachedEnv;
}

export const env = getEnv();

/** Derived merchant policy flags (single source of truth for availability). */
export function isUpiAvailable(cfg: Env = env): boolean {
  return cfg.UPI_ENABLED && !!cfg.MERCHANT_UPI_VPA && !!cfg.MERCHANT_UPI_NAME;
}

export function isCodAvailable(cfg: Env = env): boolean {
  return cfg.COD_ENABLED;
}

export function isDeliveryQuotable(cfg: Env = env): boolean {
  return (
    cfg.DELIVERY_ENABLED &&
    cfg.DELIVERY_BILLING_METHOD !== "UNCONFIRMED" &&
    cfg.PACKAGING_WEIGHT_GRAMS !== undefined
  );
}

export function isOrderingEnabled(cfg: Env = env): boolean {
  return cfg.ORDER_MODE !== "DISABLED" && isDeliveryQuotable(cfg) && (isUpiAvailable(cfg) || isCodAvailable(cfg));
}
