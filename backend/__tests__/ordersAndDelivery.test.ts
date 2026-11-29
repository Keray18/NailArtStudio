import { describe, it, expect, beforeAll, afterAll, afterEach } from "vitest";
import request from "supertest";
import { app } from "../src/app";
import { env } from "../src/config/env";
import { prisma } from "../src/lib/prisma";
import {
  createTestCatalogue,
  purgeTestCatalogue,
  inventoryOf,
  placeOrder,
  expectedTotalsFor,
  orderBody,
  newIdempotencyKey,
  TestCatalogue,
  TEST_ADDRESS,
} from "./helpers/orderFixtures";

const SUITE = "ORDERS";
let cat: TestCatalogue;
const envSnapshot = { ...env };

beforeAll(async () => {
  await prisma.storeSettings.deleteMany().catch(() => {});
  cat = await createTestCatalogue(SUITE);
});

afterAll(async () => {
  await purgeTestCatalogue(SUITE);
});

afterEach(() => {
  Object.assign(env, envSnapshot);
});

const v = (key: string) => cat.variants[key].id;

describe("Delivery Quotation API (POST /api/v1/delivery/quote)", () => {
  it("calculates ₹60/kg on total parcel weight including the configured 100 g packaging allowance (whole-kg billing)", async () => {
    const res = await request(app)
      .post("/api/v1/delivery/quote")
      .send({ items: [{ variantId: v("EXACT_MIN"), quantity: 1 }], destinationPincode: "152116" });

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      totalItemWeightGrams: 300,
      packagingWeightGrams: 100,
      totalParcelWeightGrams: 400,
      billableWeightGrams: 1000,
      ratePerKg: 60,
      billingMethod: "CEIL_KG",
      deliveryCharge: 60,
      deliveryChargePaise: 6000,
      rulesApproved: false,
      serviceabilityConfirmed: false,
    });
    // No invented transit promises
    expect(JSON.stringify(res.body.data)).not.toMatch(/business days|estimatedTransit/i);
  });

  it("bills every started kilogram under CEIL_KG (1050 g -> 2 kg -> ₹120)", async () => {
    const res = await request(app)
      .post("/api/v1/delivery/quote")
      .send({ items: [{ variantId: v("HEAVY"), quantity: 1 }], destinationPincode: "152116" });
    expect(res.body.data.totalParcelWeightGrams).toBe(1050);
    expect(res.body.data.billableWeightGrams).toBe(2000);
    expect(res.body.data.deliveryCharge).toBe(120);
  });

  it("calculates proportionally to exact grams under PROPORTIONAL (400 g -> ₹24.00, 1050 g -> ₹63.00)", async () => {
    env.DELIVERY_BILLING_METHOD = "PROPORTIONAL";
    const a = await request(app)
      .post("/api/v1/delivery/quote")
      .send({ items: [{ variantId: v("EXACT_MIN"), quantity: 1 }], destinationPincode: "152116" });
    expect(a.body.data.deliveryChargePaise).toBe(2400);
    expect(a.body.data.billableWeightGrams).toBe(400);
    const b = await request(app)
      .post("/api/v1/delivery/quote")
      .send({ items: [{ variantId: v("HEAVY"), quantity: 1 }], destinationPincode: "152116" });
    expect(b.body.data.deliveryCharge).toBe(63);
  });

  it("applies the configured packaging allowance (0 g packaging -> 300 g -> ₹18.00 proportional)", async () => {
    env.DELIVERY_BILLING_METHOD = "PROPORTIONAL";
    env.PACKAGING_WEIGHT_GRAMS = 0;
    const res = await request(app)
      .post("/api/v1/delivery/quote")
      .send({ items: [{ variantId: v("EXACT_MIN"), quantity: 1 }], destinationPincode: "152116" });
    expect(res.body.data.totalParcelWeightGrams).toBe(300);
    expect(res.body.data.deliveryChargePaise).toBe(1800);
  });

  it("refuses to quote a variant with no measured weight (no silent default)", async () => {
    const res = await request(app)
      .post("/api/v1/delivery/quote")
      .send({ items: [{ variantId: v("NO_WEIGHT"), quantity: 1 }], destinationPincode: "152116" });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe("PRODUCT_WEIGHT_MISSING");
  });

  it("returns 503 when delivery is disabled or the billing method is unconfirmed", async () => {
    env.DELIVERY_ENABLED = false;
    const a = await request(app)
      .post("/api/v1/delivery/quote")
      .send({ items: [{ variantId: v("EXACT_MIN"), quantity: 1 }], destinationPincode: "152116" });
    expect(a.status).toBe(503);
    expect(a.body.error.code).toBe("DELIVERY_UNAVAILABLE");

    env.DELIVERY_ENABLED = true;
    env.DELIVERY_BILLING_METHOD = "UNCONFIRMED";
    const b = await request(app)
      .post("/api/v1/delivery/quote")
      .send({ items: [{ variantId: v("EXACT_MIN"), quantity: 1 }], destinationPincode: "152116" });
    expect(b.status).toBe(503);
  });

  it("rejects destinations outside a configured serviceable pincode list", async () => {
    env.DELIVERY_SERVICEABLE_PINCODE_PREFIXES = "15,16";
    const ok = await request(app)
      .post("/api/v1/delivery/quote")
      .send({ items: [{ variantId: v("EXACT_MIN"), quantity: 1 }], destinationPincode: "152116" });
    expect(ok.status).toBe(200);
    expect(ok.body.data.serviceabilityConfirmed).toBe(true);

    const bad = await request(app)
      .post("/api/v1/delivery/quote")
      .send({ items: [{ variantId: v("EXACT_MIN"), quantity: 1 }], destinationPincode: "400001" });
    expect(bad.status).toBe(422);
    expect(bad.body.error.code).toBe("DESTINATION_NOT_SERVICEABLE");
  });

  it("rejects invalid 5-digit or non-numeric destination pincodes", async () => {
    const res = await request(app)
      .post("/api/v1/delivery/quote")
      .send({ items: [{ variantId: v("EXACT_MIN"), quantity: 1 }], destinationPincode: "1234A" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_FAILED");
  });
});

describe("Minimum Order Enforcement (₹999 merchandise subtotal, server-side)", () => {
  it("rejects ₹998.99", async () => {
    const res = await placeOrder(app, cat, { items: [{ variantId: v("BELOW_MIN"), quantity: 1 }] });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("MINIMUM_ORDER_NOT_MET");
  });

  it("accepts exactly ₹999.00", async () => {
    const res = await placeOrder(app, cat, { items: [{ variantId: v("EXACT_MIN"), quantity: 1 }] });
    expect(res.status).toBe(201);
    expect(res.body.data.subtotal).toBe(999);
  });

  it("accepts ₹999.01", async () => {
    const res = await placeOrder(app, cat, { items: [{ variantId: v("ABOVE_MIN"), quantity: 1 }] });
    expect(res.status).toBe(201);
    expect(res.body.data.subtotal).toBe(999.01);
  });

  it("does not let delivery charges satisfy the minimum (₹998.99 + ₹60 delivery is still rejected)", async () => {
    const res = await placeOrder(app, cat, {
      items: [{ variantId: v("BELOW_MIN"), quantity: 1 }],
      expectedTotals: { subtotal: 998.99, deliveryCharge: 60, totalAmount: 1058.99 },
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("MINIMUM_ORDER_NOT_MET");
  });

  it("does not let invalid or unpublished variants count toward the minimum", async () => {
    const unpublished = await placeOrder(app, cat, {
      items: [{ variantId: v("UNPUBLISHED"), quantity: 1 }],
      expectedTotals: { subtotal: 1300, deliveryCharge: 60, totalAmount: 1360 },
    });
    expect(unpublished.status).toBe(400);
    expect(unpublished.body.error.code).toBe("PRODUCT_UNAVAILABLE");

    const missing = await placeOrder(app, cat, {
      items: [{ variantId: "00000000-0000-4000-8000-000000000000", quantity: 1 }],
      expectedTotals: { subtotal: 1000, deliveryCharge: 60, totalAmount: 1060 },
    });
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe("VARIANT_NOT_FOUND");
  });

  it("recalculates prices server-side and rejects stale checkout totals", async () => {
    const items = [{ variantId: v("HALF"), quantity: 2 }];
    const totals = await expectedTotalsFor(app, cat, items);
    await prisma.productVariant.update({ where: { id: v("HALF") }, data: { price: "520.00" } });
    try {
      const before = await inventoryOf(v("HALF"));
      const res = await request(app).post("/api/v1/orders").send(orderBody({ items, expectedTotals: totals }));
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe("CHECKOUT_TOTALS_CHANGED");
      expect(await inventoryOf(v("HALF"))).toEqual(before);
    } finally {
      await prisma.productVariant.update({ where: { id: v("HALF") }, data: { price: "499.50" } });
    }
  });

  it("rejects direct API requests that omit the reviewed totals or include unknown fields", async () => {
    const res = await request(app)
      .post("/api/v1/orders")
      .send({
        ...orderBody({ items: [{ variantId: v("EXACT_MIN"), quantity: 1 }], expectedTotals: { subtotal: 999, deliveryCharge: 60, totalAmount: 1059 } }),
        subtotal: 1,
      });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_FAILED");
  });
});

describe("Authoritative checkout preview (POST /api/v1/orders/preview)", () => {
  it("returns database prices, the minimum-order verdict and the delivery quote used by order creation", async () => {
    const res = await request(app)
      .post("/api/v1/orders/preview")
      .send({ items: [{ variantId: v("HALF"), quantity: 2 }], destinationPincode: "152116" });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ subtotal: 999, minimumMet: true, amountNeededForMinimum: 0, deliveryCharge: 60, totalAmount: 1059 });
    expect(res.body.data.lines[0]).toMatchObject({ unitPrice: 499.5, lineTotal: 999, productName: `Test Product ${SUITE}` });
  });

  it("reports the amount still needed below the minimum and omits delivery without a pincode", async () => {
    const res = await request(app).post("/api/v1/orders/preview").send({ items: [{ variantId: v("BELOW_MIN"), quantity: 1 }] });
    expect(res.body.data).toMatchObject({ subtotal: 998.99, minimumMet: false, amountNeededForMinimum: 0.01, delivery: null, totalAmount: null });
  });
});

describe("Order placement, stock reservation, idempotency & access control", () => {
  let orderNumber: string;
  let token: string;
  const idempotencyKey = newIdempotencyKey();

  it("places a guest order, reserves stock and returns the canonical contract", async () => {
    const before = await inventoryOf(v("HALF"));
    const res = await placeOrder(app, cat, {
      items: [{ variantId: v("HALF"), quantity: 2 }],
      idempotencyKey,
      notes: "Please call before delivery",
    });

    expect(res.status).toBe(201);
    const o = res.body.data;
    expect(o.orderNumber).toMatch(/^TNL-\d{6}-[0-9A-HJKMNP-TV-Z]{8}$/);
    expect(o.orderAccessToken).toMatch(/^[0-9a-f-]{36}$/);
    expect(o.status).toBe("PENDING");
    expect(o.paymentStatus).toBe("PENDING_VERIFICATION");
    expect(o.subtotal).toBe(999);
    expect(o.deliveryCharge).toBe(60); // 300 g + 100 g packaging -> 1 kg
    expect(o.totalAmount).toBe(1059);
    expect(o.notes).toBe("Please call before delivery");
    expect(o.isTestOrder).toBe(true);
    expect(o.items[0]).toMatchObject({ productName: `Test Product ${SUITE}`, variantTitle: "Variant HALF", quantity: 2, unitPrice: 499.5, lineTotal: 999 });
    expect(o.paymentDetails).toMatchObject({ upiVpa: "test.merchant@testupi", amount: 1059, currency: "INR" });
    expect(o.paymentDetails.upiUri).toMatch(/^upi:\/\/pay\?pa=test.merchant%40testupi&pn=TEST%20MERCHANT/);
    expect(o.paymentDetails.upiUri).toContain("am=1059.00");

    const after = await inventoryOf(v("HALF"));
    expect(after.quantity).toBe(before.quantity);
    expect(after.reserved).toBe(before.reserved + 2);

    orderNumber = o.orderNumber;
    token = o.orderAccessToken;
  });

  it("is idempotent: the same key + payload returns the same order without a second reservation", async () => {
    const before = await inventoryOf(v("HALF"));
    const res = await placeOrder(app, cat, {
      items: [{ variantId: v("HALF"), quantity: 2 }],
      idempotencyKey,
      notes: "Please call before delivery",
    });
    expect(res.status).toBe(200);
    expect(res.body.data.orderNumber).toBe(orderNumber);
    expect(await inventoryOf(v("HALF"))).toEqual(before);
    expect(await prisma.order.count({ where: { idempotencyKey } })).toBe(1);
  });

  it("rejects reuse of an idempotency key with a different payload", async () => {
    const res = await placeOrder(app, cat, { items: [{ variantId: v("HALF"), quantity: 3 }], idempotencyKey });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("IDEMPOTENCY_KEY_REUSED");
  });

  it("creates exactly one order and one reservation for simultaneous duplicate submissions", async () => {
    const key = newIdempotencyKey();
    const items = [{ variantId: v("EXACT_MIN"), quantity: 1 }];
    const totals = await expectedTotalsFor(app, cat, items);
    const before = await inventoryOf(v("EXACT_MIN"));
    const body = orderBody({ items, idempotencyKey: key, expectedTotals: totals });

    const results = await Promise.all(Array.from({ length: 5 }, () => request(app).post("/api/v1/orders").send(body)));
    const numbers = new Set(results.map((r) => r.body.data?.orderNumber));
    expect(results.every((r) => r.status === 201 || r.status === 200)).toBe(true);
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(numbers.size).toBe(1);
    expect(await prisma.order.count({ where: { idempotencyKey: key } })).toBe(1);
    expect((await inventoryOf(v("EXACT_MIN"))).reserved).toBe(before.reserved + 1);
  });

  it("sells the final available unit exactly once under concurrent purchases", async () => {
    const items = [{ variantId: v("LAST_UNIT"), quantity: 1 }];
    const totals = await expectedTotalsFor(app, cat, items);
    const results = await Promise.all(
      ["9800000011", "9800000012", "9800000013"].map((phone) =>
        request(app).post("/api/v1/orders").send(orderBody({ items, phone, expectedTotals: totals }))
      )
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    const losers = results.filter((r) => r.status !== 201);
    expect(losers).toHaveLength(2);
    for (const l of losers) expect(l.body.error.code).toBe("INSUFFICIENT_STOCK");
    expect(await inventoryOf(v("LAST_UNIT"))).toEqual({ quantity: 1, reserved: 1 });
  });

  it("rejects orders exceeding available stock", async () => {
    const res = await placeOrder(app, cat, {
      items: [{ variantId: v("LAST_UNIT"), quantity: 1 }],
      expectedTotals: { subtotal: 1500, deliveryCharge: 60, totalAmount: 1560 },
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("INSUFFICIENT_STOCK");
  });

  it("retrieves the persisted order only with its access token (no token leak in the response)", async () => {
    const res = await request(app).get(`/api/v1/orders/${orderNumber}`).query({ token });
    expect(res.status).toBe(200);
    expect(res.body.data.orderNumber).toBe(orderNumber);
    expect(res.body.data.orderAccessToken).toBeUndefined();
    expect(res.headers["cache-control"]).toBe("no-store");
  });

  it("rejects order access with a wrong or malformed token (protects customer PII)", async () => {
    const wrong = await request(app).get(`/api/v1/orders/${orderNumber}`).query({ token: "00000000-0000-4000-8000-000000000000" });
    expect(wrong.status).toBe(404);
    const malformed = await request(app).get(`/api/v1/orders/${orderNumber}`).query({ token: "abc" });
    expect(malformed.status).toBe(400);
    const none = await request(app).get(`/api/v1/orders/${orderNumber}`);
    expect(none.status).toBe(400);
  });

  it("records a customer UTR as an unverified claim without marking the payment PAID", async () => {
    const res = await request(app).patch(`/api/v1/orders/${orderNumber}/utr`).query({ token }).send({ utr: "429381920194" });
    expect(res.status).toBe(200);
    expect(res.body.data.verificationStatus).toBe("UTR_SUBMITTED");
    expect(res.body.data.paymentReference).toBe("429381920194");
    expect(res.body.data.paymentStatus).toBe("PENDING_VERIFICATION");
    expect(res.body.data.status).toBe("PENDING");
  });

  it("rejects UTR submission with someone else's token", async () => {
    const res = await request(app)
      .patch(`/api/v1/orders/${orderNumber}/utr`)
      .query({ token: "00000000-0000-4000-8000-000000000000" })
      .send({ utr: "429381920194" });
    expect(res.status).toBe(404);
  });
});

describe("Payment-method and ordering configuration", () => {
  it("refuses COD when COD_ENABLED=false", async () => {
    env.COD_ENABLED = false;
    const res = await placeOrder(app, cat, { items: [{ variantId: v("EXACT_MIN"), quantity: 1 }], paymentMethod: "COD" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("PAYMENT_METHOD_UNAVAILABLE");
  });

  it("refuses manual UPI when UPI is disabled", async () => {
    env.UPI_ENABLED = false;
    const res = await placeOrder(app, cat, { items: [{ variantId: v("EXACT_MIN"), quantity: 1 }], paymentMethod: "UPI_MANUAL" });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("PAYMENT_METHOD_UNAVAILABLE");
  });

  it("returns no UPI payment instructions when merchant UPI credentials are absent", async () => {
    const created = await placeOrder(app, cat, { items: [{ variantId: v("EXACT_MIN"), quantity: 1 }] });
    expect(created.status).toBe(201);
    env.UPI_ENABLED = false;
    env.MERCHANT_UPI_VPA = undefined;
    const res = await request(app)
      .get(`/api/v1/orders/${created.body.data.orderNumber}`)
      .query({ token: created.body.data.orderAccessToken });
    expect(res.body.data.paymentDetails).toBeNull();
  });

  it("refuses all orders when ORDER_MODE=DISABLED", async () => {
    env.ORDER_MODE = "DISABLED";
    const res = await placeOrder(app, cat, { items: [{ variantId: v("EXACT_MIN"), quantity: 1 }] });
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("ORDERING_DISABLED");
  });

  it("blocks the order (no fallback charge) when a delivery quote cannot be calculated", async () => {
    const totals = await expectedTotalsFor(app, cat, [{ variantId: v("EXACT_MIN"), quantity: 1 }]);
    env.DELIVERY_ENABLED = false;
    const before = await inventoryOf(v("EXACT_MIN"));
    const res = await request(app)
      .post("/api/v1/orders")
      .send(orderBody({ items: [{ variantId: v("EXACT_MIN"), quantity: 1 }], expectedTotals: totals }));
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("DELIVERY_UNAVAILABLE");
    expect(await inventoryOf(v("EXACT_MIN"))).toEqual(before);
  });

  it("recalculates delivery charges server-side (client-claimed ₹0 delivery is refused)", async () => {
    const res = await placeOrder(app, cat, {
      items: [{ variantId: v("EXACT_MIN"), quantity: 1 }],
      expectedTotals: { subtotal: 999, deliveryCharge: 0, totalAmount: 999 },
    });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("CHECKOUT_TOTALS_CHANGED");
  });

  it("exposes only enabled payment methods through the public store config", async () => {
    env.COD_ENABLED = false;
    env.ORDER_MODE = "PRIVATE_TEST";
    const res = await request(app).get("/api/v1/store/config");
    expect(res.status).toBe(200);
    expect(res.body.data.paymentMethods).toEqual({ UPI_MANUAL: true, COD: false });
    expect(res.body.data.orderMode).toBe("PRIVATE_TEST");
    expect(res.body.data.isTestMode).toBe(true);
    expect(JSON.stringify(res.body.data)).not.toContain(process.env.OWNER_SECRET_KEY!);
  });

  it("uses an unapproved packaging setting only as an explicit test configuration", async () => {
    const res = await request(app).get("/api/v1/store/config");
    expect(res.body.data.delivery.rulesApproved).toBe(false);
    expect(TEST_ADDRESS.postalCode).toBe("152116");
  });
});
