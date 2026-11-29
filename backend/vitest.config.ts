import { defineConfig } from "vitest/config";
import dotenv from "dotenv";
import path from "path";

/**
 * Tests ALWAYS run against an isolated database. TEST_DATABASE_URL wins; otherwise the database name
 * from DATABASE_URL is replaced with `the_nail_lounge_test`. The global setup refuses to run against
 * any database whose name does not end in `_test`, so the merchant/dev database can never be touched.
 */
dotenv.config({ path: path.resolve(__dirname, ".env") });

function resolveTestDatabaseUrl(): string {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;
  const base = process.env.DATABASE_URL ?? "postgresql://postgres:postgres@localhost:5432/the_nail_lounge";
  const u = new URL(base);
  u.pathname = "/the_nail_lounge_test";
  return u.toString();
}

// Explicit TEST-ONLY merchant configuration. None of these values are real merchant data.
const TEST_ENV: Record<string, string> = {
  NODE_ENV: "test",
  DATABASE_URL: resolveTestDatabaseUrl(),
  ORDER_MODE: "PRIVATE_TEST",
  DELIVERY_ENABLED: "true",
  DELIVERY_RATE_PER_KG: "60",
  DELIVERY_BILLING_METHOD: "CEIL_KG",
  PACKAGING_WEIGHT_GRAMS: "100",
  DELIVERY_RULES_APPROVED: "false",
  UPI_ENABLED: "true",
  MERCHANT_UPI_VPA: "test.merchant@testupi",
  MERCHANT_UPI_NAME: "TEST MERCHANT - NOT REAL",
  COD_ENABLED: "true",
  OWNER_SECRET_KEY: "test-owner-secret-key-for-automated-tests-only-0001",
  OWNER_AUTH_MAX_FAILURES: "10",
  LOG_LEVEL: "error",
};
// Applied to the main process too, so globalSetup (migrations/seed) targets the same test database.
Object.assign(process.env, TEST_ENV);

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["src/**/*.test.ts", "__tests__/**/*.test.ts"],
    globalSetup: ["./__tests__/setup/globalSetup.ts"],
    env: TEST_ENV,
    fileParallelism: false,
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html"],
    },
  },
});
