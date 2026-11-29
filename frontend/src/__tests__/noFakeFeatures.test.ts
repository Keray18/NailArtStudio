import { describe, it, expect } from "vitest";
import fs from "fs";
import path from "path";

const SRC = path.resolve(__dirname, "..");

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === "__tests__" || e.name === "design-system" || e.name === "data" ? [] : walk(p);
    return /\.(tsx?|css)$/.test(e.name) ? [p] : [];
  });
}

const files = walk(SRC);
const read = (f: string) => fs.readFileSync(f, "utf8");

describe("Storefront contains no fake or misleading functionality", () => {
  it.each([
    ["STUDIO10 coupon", /STUDIO10|applyCoupon|couponCode/],
    ["placeholder phone number", /98765\s?43210|919876543210/],
    ["fictional UPI ID", /thenaillounge@ok/],
    ["legacy owner header", /x-owner-secret/i],
    ["hardcoded transit promises", /business days|Same Day \/ Next Day/i],
    ["customer-facing shipping charges", /shipping (charges|fee)/i],
    ["free shipping claims", /free shipping|complimentary shipping/i],
    ["unverified legal compliance claims", /Compliant with Indian Consumer Protection|Compliance with the Indian Digital Personal Data/i],
  ])("has no %s", (_label, pattern) => {
    const offenders = files.filter((f) => pattern.test(read(f))).map((f) => path.relative(SRC, f));
    expect(offenders).toEqual([]);
  });

  it("never persists the owner credential in browser storage", () => {
    const owner = read(path.join(SRC, "app/owner/orders/page.tsx"));
    expect(owner).not.toMatch(/(session|local)Storage\.setItem/);
  });

  it("never substitutes a hardcoded delivery charge at checkout", () => {
    const checkout = read(path.join(SRC, "app/checkout/page.tsx"));
    expect(checkout).not.toMatch(/deliveryQuote\s*\?\s*deliveryQuote\.deliveryCharge\s*:\s*60/);
    expect(checkout).not.toMatch(/fallback to standard calculation/i);
  });
});
