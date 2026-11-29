import { describe, it, expect, vi, afterEach } from "vitest";
import fs from "fs";
import path from "path";
import { CREATE_ORDER_REQUEST_KEYS, ORDER_DTO_KEYS, OWNER_ACTION_NAMES, orderService } from "@/services/orderService";
import { ORDER_STATUS_TEXT } from "@/lib/orderDisplay";

const contract = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../../contracts/order-contract.json"), "utf8"));
const sorted = (a: ReadonlyArray<string>) => [...a].sort();

describe("Frontend order contract matches contracts/order-contract.json", () => {
  it("OrderDTO keys (status, items[].productName, notes, paymentDetails)", () => {
    expect(sorted(ORDER_DTO_KEYS)).toEqual(sorted(contract.OrderDTO));
    expect(ORDER_DTO_KEYS).toContain("status");
    expect((ORDER_DTO_KEYS as ReadonlyArray<string>).includes("orderStatus")).toBe(false);
  });

  it("create-order request keys (notes, not customerNotes)", () => {
    expect(sorted(CREATE_ORDER_REQUEST_KEYS)).toEqual(sorted(contract.CreateOrderRequest));
  });

  it("owner action names", () => {
    expect([...OWNER_ACTION_NAMES]).toEqual(contract.OwnerActions);
  });

  it("every canonical order status has customer-facing wording", () => {
    expect(sorted(Object.keys(ORDER_STATUS_TEXT))).toEqual(sorted(contract.OrderStatuses));
    expect(ORDER_STATUS_TEXT.SHIPPED).toBe("Dispatched");
  });
});

describe("orderService request formats", () => {
  afterEach(() => vi.restoreAllMocks());

  function mockFetch(data: unknown) {
    return vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ success: true, statusCode: 200, data, timestamp: "" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      })
    );
  }

  it("sends owner actions to /owner/orders/:id/actions with a Bearer token and the action body", async () => {
    const spy = mockFetch({});
    await orderService.applyOwnerAction("11111111-1111-4111-8111-111111111111", "owner-secret", {
      action: "MARK_SHIPPED",
      courierPartner: "Courier",
      trackingNumber: "TRK1",
    });
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/api\/v1\/owner\/orders\/11111111-1111-4111-8111-111111111111\/actions$/);
    expect(init.method).toBe("POST");
    const headers = init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer owner-secret");
    expect(headers["x-owner-secret"]).toBeUndefined();
    expect(JSON.parse(String(init.body))).toEqual({ action: "MARK_SHIPPED", courierPartner: "Courier", trackingNumber: "TRK1" });
  });

  it("never puts the owner secret in the URL", async () => {
    const spy = mockFetch([]);
    await orderService.getOwnerOrders("owner-secret");
    const [url] = spy.mock.calls[0] as [string];
    expect(url).not.toContain("owner-secret");
  });

  it("sends notes, landmark, idempotencyKey and expectedTotals when creating an order", async () => {
    const spy = mockFetch({});
    await orderService.createGuestOrder({
      customer: { fullName: "A B", phone: "9800000001", email: "a@b.test" },
      shippingAddress: { addressLine1: "House 1", landmark: "Near park", city: "Abohar", state: "Punjab", postalCode: "152116" },
      paymentMethod: "UPI_MANUAL",
      items: [{ variantId: "v", quantity: 1 }],
      idempotencyKey: "chk_0123456789abcdef",
      expectedTotals: { subtotal: 999, deliveryCharge: 60, totalAmount: 1059 },
      notes: "Call first",
    });
    const body = JSON.parse(String((spy.mock.calls[0] as [string, RequestInit])[1].body));
    expect(body.notes).toBe("Call first");
    expect(body.customerNotes).toBeUndefined();
    expect(body.shippingAddress.landmark).toBe("Near park");
    expect(body.expectedTotals.totalAmount).toBe(1059);
    expect(body.idempotencyKey).toBe("chk_0123456789abcdef");
  });
});
