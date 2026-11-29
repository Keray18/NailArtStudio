import { describe, it, expect, beforeAll } from "vitest";
import request from "supertest";
import { createApp } from "../src/app";
import { prisma } from "../src/lib/prisma";
import bcrypt from "bcryptjs";

describe("Admin Authentication & Backoffice API", () => {
  const app = createApp();
  let adminSessionCookie: string;
  let adminCsrfCookie: string;
  let adminCsrfToken: string;
  let testVariantId: string;

  beforeAll(async () => {
    // Ensure test admin exists
    const passwordHash = await bcrypt.hash("NailLoungeAdmin2026!", 10);
    await prisma.adminAccount.upsert({
      where: { username: "admin" },
      update: { passwordHash, isActive: true },
      create: {
        username: "admin",
        passwordHash,
        isActive: true,
      },
    });

    // Ensure default store settings exist
    await prisma.storeSettings.upsert({
      where: { id: "default" },
      update: {},
      create: {
        id: "default",
        orderMode: "TEST",
        minOrderMerchandiseSubtotal: 999.0,
      },
    });

    // Find or create a test variant
    const variant = await prisma.productVariant.findFirst({
      where: { isArchived: false },
      include: { product: true },
    });
    if (variant) {
      testVariantId = variant.id;
    }
  });

  it("rejects login with invalid password", async () => {
    const res = await request(app)
      .post("/api/v1/admin/auth/login")
      .send({ username: "admin", password: "WrongPassword123!" });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it("authenticates admin and issues session + csrf cookies", async () => {
    const res = await request(app)
      .post("/api/v1/admin/auth/login")
      .send({ username: "admin", password: "NailLoungeAdmin2026!" });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.admin.username).toBe("admin");

    const cookies = res.headers["set-cookie"] as unknown as string[];
    expect(cookies).toBeDefined();

    const sessionCookieStr = cookies.find((c: string) => c.startsWith("tnl_admin_session="));
    const csrfCookieStr = cookies.find((c: string) => c.startsWith("tnl_admin_csrf="));

    expect(sessionCookieStr).toBeDefined();
    expect(csrfCookieStr).toBeDefined();

    adminSessionCookie = sessionCookieStr!.split(";")[0];
    adminCsrfCookie = csrfCookieStr!.split(";")[0];
    const rawCsrf = adminCsrfCookie.replace("tnl_admin_csrf=", "");
    adminCsrfToken = decodeURIComponent(rawCsrf);
  });

  it("returns current admin details from /auth/session and /auth/me", async () => {
    const res = await request(app)
      .get("/api/v1/admin/auth/session")
      .set("Cookie", [adminSessionCookie, adminCsrfCookie]);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.admin.username).toBe("admin");

    const meRes = await request(app)
      .get("/api/v1/admin/auth/me")
      .set("Cookie", [adminSessionCookie, adminCsrfCookie]);

    expect(meRes.status).toBe(200);
    expect(meRes.body.success).toBe(true);
    expect(meRes.body.data.admin.username).toBe("admin");
  });

  it("enforces CSRF check on mutating requests", async () => {
    // Attempt mutation without CSRF header
    const res = await request(app)
      .patch(`/api/v1/admin/inventory/${testVariantId}`)
      .set("Cookie", [adminSessionCookie, adminCsrfCookie])
      .send({
        quantity: 10,
        reason: "Test missing CSRF",
      });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("CSRF_ERROR");
  });

  it("fetches admin overview metrics", async () => {
    const res = await request(app)
      .get("/api/v1/admin/overview")
      .set("Cookie", [adminSessionCookie, adminCsrfCookie]);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.metrics).toBeDefined();
    expect(typeof res.body.data.metrics.activeProductsCount).toBe("number");
  });

  it("lists products in admin products endpoint", async () => {
    const res = await request(app)
      .get("/api/v1/admin/products")
      .set("Cookie", [adminSessionCookie, adminCsrfCookie]);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it("lists inventory items in admin inventory endpoint", async () => {
    const res = await request(app)
      .get("/api/v1/admin/inventory")
      .set("Cookie", [adminSessionCookie, adminCsrfCookie]);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it("adjusts inventory with CSRF header and logs audit trail", async () => {
    if (!testVariantId) return;

    const res = await request(app)
      .patch(`/api/v1/admin/inventory/${testVariantId}`)
      .set("Cookie", [adminSessionCookie, adminCsrfCookie])
      .set("x-admin-csrf", adminCsrfToken)
      .send({
        quantity: 50,
        reason: "Stock restock automated test",
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.physicalStock).toBe(50);

    // Verify audit log exists
    const audit = await prisma.inventoryAdjustment.findFirst({
      where: { variantId: testVariantId, reason: "Stock restock automated test" },
      orderBy: { createdAt: "desc" },
    });
    expect(audit).toBeDefined();
    expect(audit?.newQuantity).toBe(50);
  });

  it("updates variant discount and computes authoritative pricing", async () => {
    if (!testVariantId) return;

    const res = await request(app)
      .patch(`/api/v1/admin/discounts/${testVariantId}`)
      .set("Cookie", [adminSessionCookie, adminCsrfCookie])
      .set("x-admin-csrf", adminCsrfToken)
      .send({
        discountType: "PERCENTAGE",
        discountValue: 20,
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.pricing.hasDiscount).toBe(true);
    expect(res.body.data.pricing.discountPercentage).toBe(20);
  });

  it("updates store settings", async () => {
    const res = await request(app)
      .patch("/api/v1/admin/settings")
      .set("Cookie", [adminSessionCookie, adminCsrfCookie])
      .set("x-admin-csrf", adminCsrfToken)
      .send({
        minOrderMerchandiseSubtotal: 999,
        deliveryRatePerKg: 60,
        supportEmail: "support@thenaillounge.in",
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.supportEmail).toBe("support@thenaillounge.in");
  });

  it("logs out and clears session", async () => {
    const res = await request(app)
      .post("/api/v1/admin/auth/logout")
      .set("Cookie", [adminSessionCookie, adminCsrfCookie])
      .set("x-admin-csrf", adminCsrfToken);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    // Subsequent authenticated request fails
    const meRes = await request(app)
      .get("/api/v1/admin/auth/session")
      .set("Cookie", [adminSessionCookie, adminCsrfCookie]);

    expect(meRes.status).toBe(401);
  });
});
