import { describe, it, expect } from "vitest";
import { CheckoutAttemptManager, KeyValueStore, canonicalJson } from "@/lib/checkoutAttempt";

function memoryStore(): KeyValueStore {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => {
      m.set(k, v);
    },
    removeItem: (k) => {
      m.delete(k);
    },
  };
}

const payload = { items: [{ variantId: "a", quantity: 2 }], customer: { phone: "9800000001" }, paymentMethod: "UPI_MANUAL" };

describe("Stable checkout idempotency key", () => {
  it("reuses the same key for retries of the same payload (double click, network failure)", () => {
    const mgr = new CheckoutAttemptManager(memoryStore());
    const k1 = mgr.keyFor(payload);
    expect(mgr.keyFor({ ...payload })).toBe(k1);
    expect(k1).toMatch(/^[A-Za-z0-9_-]{16,128}$/);
  });

  it("survives a page reload within the same tab (sessionStorage)", () => {
    const store = memoryStore();
    const k1 = new CheckoutAttemptManager(store).keyFor(payload);
    expect(new CheckoutAttemptManager(store).keyFor(payload)).toBe(k1);
  });

  it("starts a new attempt when the payload changes", () => {
    const mgr = new CheckoutAttemptManager(memoryStore());
    const k1 = mgr.keyFor(payload);
    expect(mgr.keyFor({ ...payload, items: [{ variantId: "a", quantity: 3 }] })).not.toBe(k1);
  });

  it("starts a new attempt after a successful order", () => {
    const mgr = new CheckoutAttemptManager(memoryStore());
    const k1 = mgr.keyFor(payload);
    mgr.complete();
    expect(mgr.keyFor(payload)).not.toBe(k1);
  });

  it("works without storage (private mode) using memory", () => {
    const broken: KeyValueStore = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
      removeItem: () => {
        throw new Error("denied");
      },
    };
    const mgr = new CheckoutAttemptManager(broken);
    expect(mgr.keyFor(payload)).toBe(mgr.keyFor(payload));
  });

  it("fingerprints are independent of key order", () => {
    expect(canonicalJson({ a: 1, b: { d: 2, c: 3 } })).toBe(canonicalJson({ b: { c: 3, d: 2 }, a: 1 }));
  });
});
