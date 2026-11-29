import { describe, it, expect, beforeAll, afterAll, afterEach, beforeEach } from "vitest";
import request from "supertest";
import { app } from "../src/app";
import { env } from "../src/config/env";
import { prisma } from "../src/lib/prisma";
import { resetOwnerAuthFailures } from "../src/middleware/ownerAuth.middleware";
import { expireStaleReservations } from "../src/modules/orders/reservations.service";
import { createTestCatalogue, purgeTestCatalogue, inventoryOf, placeOrder, TestCatalogue, OWNER_AUTH } from "./helpers/orderFixtures";

const SUITE = "OWNER";
let cat: TestCatalogue;
const envSnapshot = { ...env };

beforeAll(async () => {
  cat = await createTestCatalogue(SUITE);
});
afterAll(async () => {
  await purgeTestCatalogue(SUITE);
});
beforeEach(() => resetOwnerAuthFailures());
afterEach(() => {
  Object.assign(env, envSnapshot);
});

const v = (key: string) => cat.variants[key].id;

async function newOrder(paymentMethod: "UPI_MANUAL" | "COD" = "UPI_MANUAL", variantKey = "EXACT_MIN", quantity = 1) {
  const res = await placeOrder(app, cat, { items: [{ variantId: v(variantKey), quantity }], paymentMethod });
  expect(res.status).toBe(201);
  const row = await prisma.order.findUniqueOrThrow({ where: { orderNumber: res.body.data.orderNumber } });
  return { id: row.id, orderNumber: row.orderNumber, token: res.body.data.orderAccessToken as string };
}

function act(id: string, body: Record<string, unknown>) {
  return request(app).post(`/api/v1/owner/orders/${id}/actions`).set("Authorization", OWNER_AUTH).send(body);
}

describe("Owner authentication & authorization", () => {
  it("rejects missing credentials", async () => {
    const res = await request(app).get("/api/v1/owner/orders");
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
  });

  it("rejects invalid credentials and the legacy x-owner-secret header", async () => {
    const wrong = await request(app).get("/api/v1/owner/orders").set("Authorization", "Bearer wrong-secret");
    expect(wrong.status).toBe(401);
    const legacy = await request(app).get("/api/v1/owner/orders").set("x-owner-secret", process.env.OWNER_SECRET_KEY!);
    expect(legacy.status).toBe(401);
  });

  it("rejects unauthorized status updates without touching the order", async () => {
    const o = await newOrder();
    const res = await request(app).post(`/api/v1/owner/orders/${o.id}/actions`).send({ action: "CONFIRM_PAYMENT" });
    expect(res.status).toBe(401);
    const row = await prisma.order.findUniqueOrThrow({ where: { id: o.id } });
    expect(row.paymentStatus).toBe("PENDING_VERIFICATION");
  });

  it("lists orders with the canonical owner contract for valid credentials", async () => {
    const res = await request(app).get("/api/v1/owner/orders").set("Authorization", OWNER_AUTH);
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    const o = res.body.data[0];
    expect(o).toHaveProperty("status");
    expect(o).toHaveProperty("allowedActions");
    expect(o.items[0]).toHaveProperty("productName");
    expect(o.customer).toHaveProperty("phone");
    expect(o).not.toHaveProperty("orderAccessToken");
  });

  it("returns 503 (never a default secret) when no owner credential is configured", async () => {
    env.OWNER_SECRET_KEY = undefined;
    const res = await request(app).get("/api/v1/owner/orders").set("Authorization", "Bearer tnl_owner_secret_dev_2026");
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("OWNER_ACCESS_NOT_CONFIGURED");
  });

  it("allows the Authorization header in CORS preflight for the storefront origin only", async () => {
    const ok = await request(app)
      .options("/api/v1/owner/orders")
      .set("Origin", "http://localhost:3000")
      .set("Access-Control-Request-Method", "POST")
      .set("Access-Control-Request-Headers", "authorization,content-type");
    expect(ok.status).toBe(204);
    expect(ok.headers["access-control-allow-origin"]).toBe("http://localhost:3000");
    expect(ok.headers["access-control-allow-headers"].toLowerCase()).toContain("authorization");

    const evil = await request(app)
      .options("/api/v1/owner/orders")
      .set("Origin", "https://evil.example")
      .set("Access-Control-Request-Method", "GET")
      .set("Access-Control-Request-Headers", "authorization");
    expect(evil.status).toBe(403);
    expect(evil.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("validates action bodies strictly", async () => {
    const o = await newOrder();
    for (const body of [
      { action: "MARK_PAID" },
      { status: "PAID" },
      { action: "CONFIRM_PAYMENT", paymentStatus: "PAID" },
      { action: "CANCEL" }, // reason required
    ]) {
      const res = await act(o.id, body);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_FAILED");
    }
    const badId = await act("not-a-uuid", { action: "MARK_DELIVERED" });
    expect(badId.status).toBe(400);
  });
});

describe("Manual UPI lifecycle", () => {
  it("confirms payment once: stock moves from reserved to deducted exactly once", async () => {
    const before = await inventoryOf(v("EXACT_MIN"));
    const o = await newOrder("UPI_MANUAL");
    const res = await act(o.id, { action: "CONFIRM_PAYMENT", note: "Seen in bank statement" });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: "CONFIRMED", paymentStatus: "PAID", inventoryState: "ALLOCATED", verificationStatus: "VERIFIED_BY_OWNER" });
    expect(await inventoryOf(v("EXACT_MIN"))).toEqual({ quantity: before.quantity - 1, reserved: before.reserved });

    const again = await act(o.id, { action: "CONFIRM_PAYMENT" });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe("ALREADY_PAID");
    expect(await inventoryOf(v("EXACT_MIN"))).toEqual({ quantity: before.quantity - 1, reserved: before.reserved });
  });

  it("handles concurrent duplicate payment confirmations without double deduction", async () => {
    const before = await inventoryOf(v("HALF"));
    const o = await newOrder("UPI_MANUAL", "HALF", 2);
    const results = await Promise.all([1, 2, 3, 4].map(() => act(o.id, { action: "CONFIRM_PAYMENT" })));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(3);
    expect(await inventoryOf(v("HALF"))).toEqual({ quantity: before.quantity - 2, reserved: before.reserved });
  });

  it("dispatches with courier details and delivers; delivered orders cannot move backwards", async () => {
    const o = await newOrder("UPI_MANUAL");
    await act(o.id, { action: "CONFIRM_PAYMENT" });
    const shipped = await act(o.id, { action: "MARK_SHIPPED", courierPartner: "Test Courier", trackingNumber: "TRK-TEST-1" });
    expect(shipped.status).toBe(200);
    expect(shipped.body.data).toMatchObject({ status: "SHIPPED", courierPartner: "Test Courier", trackingNumber: "TRK-TEST-1" });
    const delivered = await act(o.id, { action: "MARK_DELIVERED" });
    expect(delivered.body.data.status).toBe("DELIVERED");
    const back = await act(o.id, { action: "MARK_SHIPPED" });
    expect(back.status).toBe(409);
    const cancel = await act(o.id, { action: "CANCEL", reason: "test" });
    expect(cancel.status).toBe(409);
  });

  it("refuses to cancel a paid order (refund handling not implemented)", async () => {
    const o = await newOrder("UPI_MANUAL");
    await act(o.id, { action: "CONFIRM_PAYMENT" });
    const res = await act(o.id, { action: "CANCEL", reason: "Customer request" });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("REFUND_HANDLING_REQUIRED");
  });

  it("cancels an unpaid order once, releasing its reservation exactly once", async () => {
    const before = await inventoryOf(v("EXACT_MIN"));
    const o = await newOrder("UPI_MANUAL");
    const res = await act(o.id, { action: "CANCEL", reason: "No payment received" });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: "CANCELLED", inventoryState: "RELEASED", cancellationReason: "No payment received" });
    expect(await inventoryOf(v("EXACT_MIN"))).toEqual(before);

    const again = await act(o.id, { action: "CANCEL", reason: "again" });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe("ALREADY_CANCELLED");
    expect(await inventoryOf(v("EXACT_MIN"))).toEqual(before);
  });

  it("refuses to mark a cancelled order paid or dispatch it", async () => {
    const o = await newOrder("UPI_MANUAL");
    await act(o.id, { action: "CANCEL", reason: "test" });
    const before = await inventoryOf(v("EXACT_MIN"));
    expect((await act(o.id, { action: "CONFIRM_PAYMENT" })).status).toBe(409);
    expect((await act(o.id, { action: "MARK_SHIPPED" })).status).toBe(409);
    expect(await inventoryOf(v("EXACT_MIN"))).toEqual(before);
  });
});

describe("Cash on Delivery lifecycle", () => {
  it("accepts, dispatches, delivers and records cash collection with a single stock deduction", async () => {
    const before = await inventoryOf(v("EXACT_MIN"));
    const o = await newOrder("COD");
    const created = await prisma.order.findUniqueOrThrow({ where: { id: o.id } });
    expect(created.paymentStatus).toBe("PENDING");

    expect((await act(o.id, { action: "CONFIRM_PAYMENT" })).status).toBe(409); // UPI-only action
    const accepted = await act(o.id, { action: "ACCEPT_COD" });
    expect(accepted.body.data).toMatchObject({ status: "CONFIRMED", paymentStatus: "PENDING", inventoryState: "ALLOCATED" });
    expect(await inventoryOf(v("EXACT_MIN"))).toEqual({ quantity: before.quantity - 1, reserved: before.reserved });

    expect((await act(o.id, { action: "CONFIRM_COD_COLLECTED" })).status).toBe(409); // not dispatched yet
    await act(o.id, { action: "MARK_SHIPPED", courierPartner: "Test Courier" });
    await act(o.id, { action: "MARK_DELIVERED" });
    const collected = await act(o.id, { action: "CONFIRM_COD_COLLECTED" });
    expect(collected.body.data).toMatchObject({ status: "DELIVERED", paymentStatus: "PAID" });
    expect((await act(o.id, { action: "CONFIRM_COD_COLLECTED" })).status).toBe(409);
    expect(await inventoryOf(v("EXACT_MIN"))).toEqual({ quantity: before.quantity - 1, reserved: before.reserved });
  });

  it("requires an explicit restock decision when cancelling an accepted COD order", async () => {
    const before = await inventoryOf(v("EXACT_MIN"));
    const o = await newOrder("COD");
    await act(o.id, { action: "ACCEPT_COD" });
    const noDecision = await act(o.id, { action: "CANCEL", reason: "Customer unreachable" });
    expect(noDecision.status).toBe(400);
    expect(noDecision.body.error.code).toBe("RESTOCK_DECISION_REQUIRED");

    const res = await act(o.id, { action: "CANCEL", reason: "Customer unreachable", restock: true });
    expect(res.body.data).toMatchObject({ status: "CANCELLED", inventoryState: "RESTOCKED" });
    expect(await inventoryOf(v("EXACT_MIN"))).toEqual(before);
  });

  it("keeps stock deducted when goods are not confirmed resaleable (restock=false)", async () => {
    const before = await inventoryOf(v("EXACT_MIN"));
    const o = await newOrder("COD");
    await act(o.id, { action: "ACCEPT_COD" });
    const res = await act(o.id, { action: "CANCEL", reason: "Packed item damaged", restock: false });
    expect(res.body.data).toMatchObject({ status: "CANCELLED", inventoryState: "ALLOCATED" });
    expect(await inventoryOf(v("EXACT_MIN"))).toEqual({ quantity: before.quantity - 1, reserved: before.reserved });
  });
});

describe("Reservation expiry", () => {
  async function backdate(id: string) {
    await prisma.order.update({ where: { id }, data: { expiresAt: new Date(Date.now() - 60_000) } });
  }

  it("expires an unpaid UPI order once and releases its reservation exactly once", async () => {
    const before = await inventoryOf(v("HEAVY"));
    const o = await newOrder("UPI_MANUAL", "HEAVY", 3);
    expect((await inventoryOf(v("HEAVY"))).reserved).toBe(before.reserved + 3);
    await backdate(o.id);

    const first = await expireStaleReservations();
    expect(first.expired).toContain(o.orderNumber);
    const second = await expireStaleReservations();
    expect(second.expired).not.toContain(o.orderNumber);

    const row = await prisma.order.findUniqueOrThrow({ where: { id: o.id } });
    expect(row.status).toBe("EXPIRED");
    expect(row.inventoryState).toBe("RELEASED");
    expect(await inventoryOf(v("HEAVY"))).toEqual(before);

    // Customer can no longer submit a UTR; owner can no longer confirm
    const utr = await request(app).patch(`/api/v1/orders/${o.orderNumber}/utr`).query({ token: o.token }).send({ utr: "123456789012" });
    expect(utr.status).toBe(409);
    expect(utr.body.error.code).toBe("ORDER_EXPIRED");
    expect((await act(o.id, { action: "CONFIRM_PAYMENT" })).status).toBe(409);
  });

  it("never silently expires an order with a submitted UTR awaiting merchant review", async () => {
    const o = await newOrder("UPI_MANUAL");
    await request(app).patch(`/api/v1/orders/${o.orderNumber}/utr`).query({ token: o.token }).send({ utr: "998877665544" });
    await backdate(o.id);
    const res = await expireStaleReservations();
    expect(res.expired).not.toContain(o.orderNumber);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: o.id } })).status).toBe("PENDING");
  });

  it("does not expire paid orders, and expires COD orders not accepted in time", async () => {
    const paid = await newOrder("UPI_MANUAL");
    await act(paid.id, { action: "CONFIRM_PAYMENT" });
    await backdate(paid.id);
    const cod = await newOrder("COD");
    await backdate(cod.id);
    const res = await expireStaleReservations();
    expect(res.expired).not.toContain(paid.orderNumber);
    expect(res.expired).toContain(cod.orderNumber);
  });

  it("resolves a payment-confirmation vs expiry race with exactly one winner and consistent stock", async () => {
    for (let i = 0; i < 5; i++) {
      const before = await inventoryOf(v("HALF"));
      const o = await newOrder("UPI_MANUAL", "HALF", 2);
      await backdate(o.id);
      const [expiry, confirm] = await Promise.all([expireStaleReservations(), act(o.id, { action: "CONFIRM_PAYMENT" })]);
      const row = await prisma.order.findUniqueOrThrow({ where: { id: o.id } });
      const inv = await inventoryOf(v("HALF"));
      if (row.status === "EXPIRED") {
        expect(expiry.expired).toContain(o.orderNumber);
        expect(confirm.status).toBe(409);
        expect(inv).toEqual(before);
      } else {
        expect(row.status).toBe("CONFIRMED");
        expect(confirm.status).toBe(200);
        expect(expiry.expired).not.toContain(o.orderNumber);
        expect(inv).toEqual({ quantity: before.quantity - 2, reserved: before.reserved });
      }
    }
  });
});

describe("Inventory invariants", () => {
  it("never leaves negative physical or reserved stock for any test variant", async () => {
    const rows = await prisma.productInventory.findMany({ where: { variant: { productId: cat.productId } } });
    for (const r of rows) {
      expect(r.quantity).toBeGreaterThanOrEqual(0);
      expect(r.reservedQuantity).toBeGreaterThanOrEqual(0);
      expect(r.reservedQuantity).toBeLessThanOrEqual(r.quantity);
    }
  });

  it("is protected by database CHECK constraints", async () => {
    await expect(
      prisma.productInventory.update({ where: { variantId: v("HALF") }, data: { reservedQuantity: -1 } })
    ).rejects.toThrow();
  });
});

describe("Owner sign-in lockout", () => {
  it("locks out an IP after repeated failed attempts, even for the correct secret", async () => {
    for (let i = 0; i < env.OWNER_AUTH_MAX_FAILURES; i++) {
      await request(app).get("/api/v1/owner/orders").set("Authorization", `Bearer wrong-${i}`);
    }
    const locked = await request(app).get("/api/v1/owner/orders").set("Authorization", OWNER_AUTH);
    expect(locked.status).toBe(429);
    resetOwnerAuthFailures();
    const ok = await request(app).get("/api/v1/owner/orders").set("Authorization", OWNER_AUTH);
    expect(ok.status).toBe(200);
  });
});
