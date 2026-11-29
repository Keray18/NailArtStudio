import { execSync } from "child_process";
import path from "path";

/**
 * Prepares the isolated test database: applies migrations and seeds the development fixture catalogue
 * (idempotent upsert). Refuses to run against anything that is not a local `*_test` database.
 */
export default async function setup(): Promise<void> {
  const url = process.env.DATABASE_URL ?? "";
  const parsed = new URL(url);
  const dbName = parsed.pathname.replace(/^\//, "");
  const isLocal = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
  if (!dbName.endsWith("_test") || !isLocal) {
    throw new Error(`[TEST SAFETY] Refusing to run tests against non-test database '${parsed.hostname}/${dbName}'.`);
  }
  const cwd = path.resolve(__dirname, "../..");
  const env = { ...process.env, NODE_ENV: "test" };
  execSync("npx prisma migrate deploy --schema prisma/schema.prisma", { cwd, env, stdio: "pipe" });
  execSync("npx tsx prisma/seed.ts", { cwd, env, stdio: "pipe" });
}
