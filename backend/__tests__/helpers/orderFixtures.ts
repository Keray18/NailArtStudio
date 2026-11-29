import crypto from "crypto";
import request from "supertest";
import type { Application } from "express";
import { prisma } from "../../src/lib/prisma";

/**
 * Deterministic, isolated test catalogue for order/inventory tests.
 * Every record uses the SKU/slug prefix TEST-ORD-<suite>- and is removed in cleanup.
 * Never depends on whichever development fixture the database happens to return first.
 */
export const TEST_PREFIX = "TEST-ORD-";

export interface VariantSpec {
  key: string;
  price: string; // exact decimal string
  weightGrams: number | null;
  stock: number;
  isPublished?: boolean;
}

export const STANDARD_VARIANTS: VariantSpec[] = [
  { key: "HALF", price: "499.50", weightGrams: 150, stock: 20 },
  { key: "EXACT_MIN", price: "999.00", weightGrams: 300, stock: 20 },
  { key: "BELOW_MIN", price: "998.99", weightGrams: 50, stock: 20 },
  { key: "ABOVE_MIN", price: "999.01", weightGrams: 50, stock: 20 },
  { key: "HEAVY", price: "1200.00", weightGrams: 950, stock: 20 },
  { key: "LAST_UNIT", price: "1500.00", weightGrams: 200, stock: 1 },
  { key: "NO_WEIGHT", price: "1100.00", weightGrams: null, stock: 10 },
  { key: "UNPUBLISHED", price: "1300.00", weightGrams: 100, stock: 10, isPublished: false },
];

export interface TestCatalogue {
  suite: string;
  categoryId: string;
  productId: string;
  variants: Record<string, { id: string; sku: string; price: string; stock: number }>;
}

export async function purgeTestCatalogue(suite: string): Promise<void> {
  const like = `${TEST_PREFIX}${suite}-`;
  const variants = await prisma.productVariant.findMany({ where: { sku: { startsWith: like } }, select: { id: true } });
  const variantIds = variants.map((v) => v.id);
  if (variantIds.length > 0) {
    const orders = await prisma.order.findMany({
      where: { items: { some: { variantId: { in: variantIds } } } },
      select: { id: true, customerId: true },
    });
    await prisma.order.deleteMany({ where: { id: { in: orders.map((o) => o.id) } } });
    await prisma.customer.deleteMany({
      where: { id: { in: orders.map((o) => o.customerId) }, orders: { none: {} } },
    });
  }
  await prisma.product.deleteMany({ where: { sku: { startsWith: like } } });
  await prisma.category.deleteMany({ where: { slug: `test-ord-${suite.toLowerCase()}` } });
}

export async function createTestCatalogue(suite: string, specs: VariantSpec[] = STANDARD_VARIANTS): Promise<TestCatalogue> {
  await purgeTestCatalogue(suite);
  const category = await prisma.category.create({
    data: { name: `Test Orders ${suite}`, slug: `test-ord-${suite.toLowerCase()}`, isActive: true },
  });
  const product = await prisma.product.create({
    data: {
      sku: `${TEST_PREFIX}${suite}-P`,
      name: `Test Product ${suite}`,
      slug: `test-ord-${suite.toLowerCase()}-product`,
      description: "Automated test product. Not real inventory.",
      categoryId: category.id,
      basePrice: "499.50",
      isActive: true,
      isPublished: true,
    },
  });
  const variants: TestCatalogue["variants"] = {};
  for (const [i, s] of specs.entries()) {
    const sku = `${TEST_PREFIX}${suite}-${s.key}`;
    const v = await prisma.productVariant.create({
      data: {
        productId: product.id,
        sku,
        title: `Variant ${s.key}`,
        price: s.price,
        weightGrams: s.weightGrams,
        isAvailable: true,
        isPublished: s.isPublished ?? true,
        sortOrder: i,
        inventory: { create: { quantity: s.stock, reservedQuantity: 0 } },
      },
    });
    variants[s.key] = { id: v.id, sku, price: s.price, stock: s.stock };
  }
  return { suite, categoryId: category.id, productId: product.id, variants };
}

export async function inventoryOf(variantId: string): Promise<{ quantity: number; reserved: number }> {
  const inv = await prisma.productInventory.findUniqueOrThrow({ where: { variantId } });
  return { quantity: inv.quantity, reserved: inv.reservedQuantity };
}

export function newIdempotencyKey(): string {
  return `test_${crypto.randomUUID()}`;
}

export const TEST_CUSTOMER = { fullName: "Test Customer", phone: "9800000001", email: "test.customer@example.test" };
export const TEST_ADDRESS = { addressLine1: "Test House 1, Test Street", city: "Abohar", state: "Punjab", postalCode: "152116" };

export interface PlaceOrderOptions {
  items: { variantId: string; quantity: number }[];
  paymentMethod?: "UPI_MANUAL" | "COD";
  idempotencyKey?: string;
  notes?: string;
  phone?: string;
  /** Override expected totals (to simulate stale checkout data) */
  expectedTotals?: { subtotal: number; deliveryCharge: number; totalAmount: number };
}

/** Computes the expected totals exactly like the checkout page does: quote API + catalogue prices. */
export async function expectedTotalsFor(
  app: Application,
  cat: TestCatalogue,
  items: { variantId: string; quantity: number }[],
  pincode = TEST_ADDRESS.postalCode
) {
  const quote = await request(app).post("/api/v1/delivery/quote").send({ items, destinationPincode: pincode });
  if (quote.status !== 200) throw new Error(`quote failed: ${quote.status} ${JSON.stringify(quote.body)}`);
  let subtotalPaise = 0;
  for (const i of items) {
    const v = Object.values(cat.variants).find((x) => x.id === i.variantId)!;
    subtotalPaise += Math.round(Number(v.price) * 100) * i.quantity;
  }
  const deliveryPaise = quote.body.data.deliveryChargePaise as number;
  return {
    subtotal: subtotalPaise / 100,
    deliveryCharge: deliveryPaise / 100,
    totalAmount: (subtotalPaise + deliveryPaise) / 100,
  };
}

export function orderBody(opts: PlaceOrderOptions & { expectedTotals: { subtotal: number; deliveryCharge: number; totalAmount: number } }) {
  return {
    customer: { ...TEST_CUSTOMER, ...(opts.phone ? { phone: opts.phone } : {}) },
    shippingAddress: TEST_ADDRESS,
    paymentMethod: opts.paymentMethod ?? "UPI_MANUAL",
    items: opts.items,
    idempotencyKey: opts.idempotencyKey ?? newIdempotencyKey(),
    expectedTotals: opts.expectedTotals,
    ...(opts.notes ? { notes: opts.notes } : {}),
  };
}

export async function placeOrder(app: Application, cat: TestCatalogue, opts: PlaceOrderOptions) {
  const expectedTotals = opts.expectedTotals ?? (await expectedTotalsFor(app, cat, opts.items));
  return request(app).post("/api/v1/orders").send(orderBody({ ...opts, expectedTotals }));
}

export const OWNER_AUTH = `Bearer ${process.env.OWNER_SECRET_KEY}`;
