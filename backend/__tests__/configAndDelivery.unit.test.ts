import { describe, it, expect } from "vitest";
import { validateEnv, isOrderingEnabled, isUpiAvailable } from "../src/config/env";
import { computeDeliveryCharge, isPincodeServiceable } from "../src/modules/delivery/delivery.service";
import { generateOrderNumber } from "../src/modules/orders/orders.service";
import { allowedOwnerActions, planOwnerTransition } from "../src/modules/orders/orderLifecycle";
import { redactUrl } from "../src/utils/redact";
import { paiseToDecimalString, toPaise } from "../src/utils/money";

const DB = "postgresql://user:pass@localhost:5432/nail_db";

describe("Strict boolean environment parsing", () => {
  it.each([
    ["true", true],
    ["false", false],
    ["TRUE", true],
    [" False ", false],
  ])("parses %j as %s", (raw, expected) => {
    const cfg = validateEnv({ DATABASE_URL: DB, COD_ENABLED: raw, DELIVERY_ENABLED: raw });
    expect(cfg.COD_ENABLED).toBe(expected);
    expect(cfg.DELIVERY_ENABLED).toBe(expected);
  });

  it("defaults every feature flag to false (fail closed) when missing", () => {
    const cfg = validateEnv({ DATABASE_URL: DB });
    expect(cfg.COD_ENABLED).toBe(false);
    expect(cfg.UPI_ENABLED).toBe(false);
    expect(cfg.DELIVERY_ENABLED).toBe(false);
    expect(cfg.ORDER_MODE).toBe("DISABLED");
    expect(cfg.OWNER_SECRET_KEY).toBeUndefined();
    expect(cfg.MERCHANT_UPI_VPA).toBeUndefined();
    expect(cfg.DELIVERY_BILLING_METHOD).toBe("UNCONFIRMED");
    expect(isOrderingEnabled(cfg)).toBe(false);
  });

  it.each(["1", "0", "yes", "no", "on", ""])("rejects malformed value %j", (raw) => {
    expect(() => validateEnv({ DATABASE_URL: DB, COD_ENABLED: raw })).toThrow(/COD_ENABLED/);
  });
});

describe("Merchant credential configuration", () => {
  it("rejects UPI_ENABLED without a merchant VPA and name", () => {
    expect(() => validateEnv({ DATABASE_URL: DB, UPI_ENABLED: "true" })).toThrow(/MERCHANT_UPI_VPA/);
  });

  it("rejects malformed UPI IDs", () => {
    expect(() => validateEnv({ DATABASE_URL: DB, MERCHANT_UPI_VPA: "not a vpa" })).toThrow(/MERCHANT_UPI_VPA/);
  });

  it("treats UPI as unavailable unless enabled AND configured", () => {
    const cfg = validateEnv({ DATABASE_URL: DB, MERCHANT_UPI_VPA: "shop@okaxis", MERCHANT_UPI_NAME: "Shop" });
    expect(isUpiAvailable(cfg)).toBe(false);
  });

  it("rejects weak owner secrets", () => {
    expect(() => validateEnv({ DATABASE_URL: DB, OWNER_SECRET_KEY: "short" })).toThrow(/OWNER_SECRET_KEY/);
  });

  it("refuses LIVE mode with incomplete merchant configuration", () => {
    expect(() => validateEnv({ DATABASE_URL: DB, NODE_ENV: "production", ORDER_MODE: "LIVE" })).toThrow(/LIVE mode/);
  });

  it("accepts LIVE mode only with complete, approved configuration", () => {
    const cfg = validateEnv({
      DATABASE_URL: DB,
      NODE_ENV: "production",
      FRONTEND_ORIGIN: "https://shop.example",
      ORDER_MODE: "LIVE",
      OWNER_SECRET_KEY: "x".repeat(40),
      COD_ENABLED: "true",
      DELIVERY_ENABLED: "true",
      DELIVERY_BILLING_METHOD: "CEIL_KG",
      PACKAGING_WEIGHT_GRAMS: "120",
      DELIVERY_RULES_APPROVED: "true",
      RESERVATION_RULES_APPROVED: "true",
    });
    expect(isOrderingEnabled(cfg)).toBe(true);
  });
});

describe("Delivery charge calculation (pure)", () => {
  const base = { DELIVERY_RATE_PER_KG: 60, PACKAGING_WEIGHT_GRAMS: 100 };

  it("CEIL_KG bills started kilograms", () => {
    expect(computeDeliveryCharge([{ sku: "A", weightGrams: 900, quantity: 1 }], { ...base, DELIVERY_BILLING_METHOD: "CEIL_KG" }).deliveryChargePaise).toBe(6000);
    expect(computeDeliveryCharge([{ sku: "A", weightGrams: 901, quantity: 1 }], { ...base, DELIVERY_BILLING_METHOD: "CEIL_KG" }).deliveryChargePaise).toBe(12000);
  });

  it("PROPORTIONAL uses exact grams with half-up paise rounding and no invented minimum", () => {
    expect(computeDeliveryCharge([{ sku: "A", weightGrams: 50, quantity: 1 }], { ...base, PACKAGING_WEIGHT_GRAMS: 0, DELIVERY_BILLING_METHOD: "PROPORTIONAL" }).deliveryChargePaise).toBe(300);
    expect(computeDeliveryCharge([{ sku: "A", weightGrams: 1, quantity: 1 }], { ...base, PACKAGING_WEIGHT_GRAMS: 0, DELIVERY_BILLING_METHOD: "PROPORTIONAL" }).deliveryChargePaise).toBe(6);
  });

  it("refuses missing or non-positive weights", () => {
    for (const w of [null, 0, -5]) {
      expect(() => computeDeliveryCharge([{ sku: "A", weightGrams: w, quantity: 1 }], { ...base, DELIVERY_BILLING_METHOD: "CEIL_KG" })).toThrow(/measured weight/);
    }
  });

  it("serviceability is unrestricted (and unconfirmed) unless a prefix list is configured", () => {
    expect(isPincodeServiceable("400001", undefined)).toEqual({ allowed: true, confirmed: false });
    expect(isPincodeServiceable("152116", "15")).toEqual({ allowed: true, confirmed: true });
    expect(isPincodeServiceable("400001", "15")).toEqual({ allowed: false, confirmed: false });
  });
});

describe("Exact money helpers", () => {
  it("converts without floating-point drift", () => {
    expect(toPaise("998.99")).toBe(99899);
    expect(toPaise("0.1")).toBe(10);
    expect(paiseToDecimalString(99899 + 6000)).toBe("1058.99");
    expect(paiseToDecimalString(5)).toBe("0.05");
  });
});

describe("Order references & log redaction", () => {
  it("generates collision-resistant references", () => {
    const refs = new Set(Array.from({ length: 5000 }, () => generateOrderNumber(new Date("2026-11-28T00:00:00Z"))));
    expect(refs.size).toBe(5000);
    for (const r of refs) expect(r).toMatch(/^TNL-261128-[0-9A-HJKMNP-TV-Z]{8}$/);
  });

  it("redacts order access tokens from logged URLs", () => {
    expect(redactUrl("/api/v1/orders/TNL-1?token=abc-123&x=1")).toBe("/api/v1/orders/TNL-1?token=[REDACTED]&x=1");
  });
});

describe("Lifecycle allowlist (pure)", () => {
  const base = { paymentMethod: "UPI_MANUAL", verificationStatus: "UNVERIFIED" } as const;
  it("offers only valid actions per state", () => {
    expect(allowedOwnerActions({ ...base, status: "PENDING", paymentStatus: "PENDING_VERIFICATION", inventoryState: "RESERVED" })).toEqual(["CONFIRM_PAYMENT", "CANCEL"]);
    expect(allowedOwnerActions({ ...base, status: "CONFIRMED", paymentStatus: "PAID", inventoryState: "ALLOCATED" })).toEqual(["MARK_SHIPPED", "UPDATE_TRACKING"]);
    expect(allowedOwnerActions({ ...base, status: "CANCELLED", paymentStatus: "PENDING_VERIFICATION", inventoryState: "RELEASED" })).toEqual([]);
    expect(allowedOwnerActions({ ...base, status: "EXPIRED", paymentStatus: "PENDING_VERIFICATION", inventoryState: "RELEASED" })).toEqual([]);
  });

  it("refuses cancelled -> paid", () => {
    expect(() =>
      planOwnerTransition({ ...base, status: "CANCELLED", paymentStatus: "PENDING_VERIFICATION", inventoryState: "RELEASED" }, { action: "CONFIRM_PAYMENT" })
    ).toThrow();
  });
});
