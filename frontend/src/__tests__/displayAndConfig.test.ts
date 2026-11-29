import { describe, it, expect } from "vitest";
import { formatINR } from "@/lib/money";
import { whatsappLink, BRAND_CONFIG } from "@/config/brand";
import { describeDeliveryRule } from "@/services/deliveryService";

describe("Money display", () => {
  it("shows whole rupees without decimals and fractional amounts with two places", () => {
    expect(formatINR(1059)).toBe("₹1,059");
    expect(formatINR(998.99)).toBe("₹998.99");
    expect(formatINR(24.5)).toBe("₹24.50");
  });
});

describe("Merchant contact configuration", () => {
  it("has no hardcoded placeholder contact details", () => {
    expect(BRAND_CONFIG.supportEmail).toBeNull();
    expect(BRAND_CONFIG.whatsappNumber).toBeNull();
    expect(BRAND_CONFIG.whatsappUrl).toBeNull();
    expect(JSON.stringify(BRAND_CONFIG)).not.toMatch(/98765|support@thenaillounge/);
  });

  it("builds WhatsApp links only from valid numbers", () => {
    expect(whatsappLink("+91 98xxx")).toBeNull();
    expect(whatsappLink("+91 90000 00000")).toBe("https://wa.me/919000000000");
    expect(whatsappLink(null)).toBeNull();
  });
});

describe("Delivery wording", () => {
  it("uses per-kg parcel wording and never shipping terminology", () => {
    expect(describeDeliveryRule(60, "CEIL_KG")).toMatch(/₹60 per kg/);
    expect(describeDeliveryRule(60, "PROPORTIONAL")).not.toMatch(/ship/i);
  });
});
