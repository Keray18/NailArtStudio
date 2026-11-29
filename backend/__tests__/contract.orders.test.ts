import { describe, it, expect, beforeAll, afterAll } from "vitest";
import fs from "fs";
import path from "path";
import request from "supertest";
import { app } from "../src/app";
import { prisma } from "../src/lib/prisma";
import { OWNER_ACTIONS } from "../src/modules/orders/orderLifecycle";
import { OrderStatus } from "@prisma/client";
import { createTestCatalogue, purgeTestCatalogue, placeOrder, TestCatalogue, OWNER_AUTH } from "./helpers/orderFixtures";

const contract = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../contracts/order-contract.json"), "utf8"));
const sorted = (a: string[]) => [...a].sort();

const SUITE = "CONTRACT";
let cat: TestCatalogue;
let created: Record<string, unknown>;

beforeAll(async () => {
  cat = await createTestCatalogue(SUITE);
  const res = await placeOrder(app, cat, {
    items: [{ variantId: cat.variants.EXACT_MIN.id, quantity: 1 }],
    notes: "Contract note",
  });
  expect(res.status).toBe(201);
  created = res.body.data;
});
afterAll(async () => {
  await purgeTestCatalogue(SUITE);
});

describe("Canonical order contract (contracts/order-contract.json)", () => {
  it("order creation returns exactly OrderDTO + orderAccessToken", () => {
    expect(sorted(Object.keys(created))).toEqual(sorted([...contract.OrderDTO, ...contract.CreatedOrderExtraKeys]));
    expect(sorted(Object.keys((created.items as object[])[0]))).toEqual(sorted(contract.OrderItemDTO));
    expect(sorted(Object.keys(created.shippingAddress as object))).toEqual(sorted(contract.OrderAddressDTO));
    expect(sorted(Object.keys(created.paymentDetails as object))).toEqual(sorted(contract.UpiPaymentDetailsDTO));
    expect(created.notes).toBe("Contract note");
  });

  it("customer order retrieval returns exactly OrderDTO (no token)", async () => {
    const res = await request(app).get(`/api/v1/orders/${created.orderNumber}`).query({ token: created.orderAccessToken as string });
    expect(sorted(Object.keys(res.body.data))).toEqual(sorted(contract.OrderDTO));
  });

  it("owner listing returns exactly OrderDTO + owner keys", async () => {
    const res = await request(app).get("/api/v1/owner/orders").set("Authorization", OWNER_AUTH);
    const row = res.body.data.find((o: { orderNumber: string }) => o.orderNumber === created.orderNumber);
    expect(sorted(Object.keys(row))).toEqual(sorted([...contract.OrderDTO, ...contract.OwnerOrderExtraKeys]));
    expect(row.status).toBe("PENDING");
    expect(row.items[0].productName).toBe(`Test Product ${SUITE}`);
    expect(row.notes).toBe("Contract note");
  });

  it("owner actions and order statuses match the contract", () => {
    expect([...OWNER_ACTIONS]).toEqual(contract.OwnerActions);
    expect(sorted(Object.values(OrderStatus))).toEqual(sorted(contract.OrderStatuses));
  });

  it("persists customer notes in the database", async () => {
    const row = await prisma.order.findUniqueOrThrow({ where: { orderNumber: created.orderNumber as string } });
    expect(row.notes).toBe("Contract note");
  });
});
