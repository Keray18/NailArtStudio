import { expect, Page, APIRequestContext } from "@playwright/test";
import fs from "fs";
import path from "path";

export const API = "http://localhost:4100/api/v1";
export const PRODUCT_SLUG = "glazed-rose-chrome-almond"; // development fixture (PRIVATE_TEST mode only)
export const VARIANT_SKU = "FIX-PRS-001-UNI24"; // ₹899, 40 g (unmeasured dev weight)
export const OWNER_SECRET = fs.readFileSync(path.resolve(__dirname, "../.owner-secret"), "utf8").trim();

export function evidence(name: string): string {
  return path.resolve(__dirname, "../evidence", `${name}.png`);
}

export function randomPhone(): string {
  return `9${Math.floor(100000000 + Math.random() * 899999999)}`;
}

export async function availableToSell(request: APIRequestContext, sku = VARIANT_SKU): Promise<number> {
  const res = await request.get(`${API}/products/${PRODUCT_SLUG}`);
  expect(res.ok()).toBeTruthy();
  const body = await res.json();
  return body.data.variants.find((v: { sku: string }) => v.sku === sku).availableToSell;
}

export async function productName(request: APIRequestContext): Promise<string> {
  const res = await request.get(`${API}/products/${PRODUCT_SLUG}`);
  return (await res.json()).data.name;
}

export async function ownerOrders(request: APIRequestContext) {
  const res = await request.get(`${API}/owner/orders?limit=500`, { headers: { Authorization: `Bearer ${OWNER_SECRET}` } });
  expect(res.status()).toBe(200);
  return (await res.json()).data as Array<Record<string, any>>;
}

/** Shop All -> product -> variant -> add to bag (one unit). */
export async function addFixtureToBag(page: Page) {
  await page.goto("/shop");
  await expect(page.locator(`a[href="/products/${PRODUCT_SLUG}"]`).first()).toBeVisible();
  await page.locator(`a[href="/products/${PRODUCT_SLUG}"]`).first().click();
  await page.waitForURL(`**/products/${PRODUCT_SLUG}`);
  await page.getByRole("button", { name: /Multi-Size 24-Piece Set/ }).first().click();
  await page.locator('button:has-text("Add to Bag"):visible').first().click();
}

export async function fillCheckout(page: Page, opts: { phone: string; notes: string }) {
  await page.locator('input[name="fullName"]').fill("E2E Test Customer");
  await page.locator('input[name="phone"]').fill(opts.phone);
  await page.locator('input[name="email"]').fill("e2e.customer@example.test");
  await page.locator('input[name="addressLine1"]').fill("Test House 7, Test Street");
  await page.locator('input[name="landmark"]').fill("Near Test Park");
  await page.locator('input[name="pincode"]').fill("152116");
  await page.locator('input[name="city"]').fill("Abohar");
  await page.locator('input[name="state"]').fill("Punjab");
  await page.locator('input[name="notes"]').fill(opts.notes);
}
