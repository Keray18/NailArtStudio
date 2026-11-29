import { test, expect } from "@playwright/test";
import { API, OWNER_SECRET, addFixtureToBag, availableToSell, evidence, fillCheckout, ownerOrders, productName, randomPhone } from "./helpers";

test.describe.configure({ mode: "serial" });

test("UPI purchase journey + owner fulfilment (desktop)", async ({ page, request }) => {
  const phone = randomPhone();
  const name = await productName(request);
  const atsBefore = await availableToSell(request);

  // 1-4. Browse Shop All, open a product, select a variant, add to bag
  await addFixtureToBag(page);
  await page.screenshot({ path: evidence("01-product-added"), fullPage: false });

  // 5. Checkout blocked below ₹999 (one unit = ₹899)
  await page.goto("/cart");
  await expect(page.getByRole("button", { name: /Minimum Order ₹999 Required/ })).toBeDisabled();
  await page.screenshot({ path: evidence("02-cart-below-minimum"), fullPage: true });

  // Direct navigation to /checkout cannot bypass the minimum (server-side preview)
  await page.goto("/checkout");
  await expect(page.getByTestId("checkout-minimum-not-met")).toBeVisible();
  await expect(page.getByTestId("checkout-minimum-not-met")).toContainText("₹999");
  await page.screenshot({ path: evidence("03-direct-checkout-blocked"), fullPage: true });

  // 6. Add sufficient products (2 × ₹899 = ₹1,798)
  await page.goto("/cart");
  await page.getByRole("button", { name: "Increase quantity" }).first().click();
  await expect(page.getByRole("link", { name: /Proceed to Guest Checkout/ })).toBeVisible();

  // 7-9. Checkout with test details and an authoritative delivery quote
  await page.getByRole("link", { name: /Proceed to Guest Checkout/ }).click();
  await page.waitForURL("**/checkout");
  await expect(page.getByTestId("test-mode-banner")).toBeVisible();
  await expect(page.getByTestId("place-order")).toBeDisabled(); // no pincode -> no quote -> cannot submit
  await fillCheckout(page, { phone, notes: "E2E note: please call before delivery" });
  await expect(page.getByTestId("summary-subtotal")).toHaveText("₹1,798");
  await expect(page.getByTestId("summary-delivery")).toHaveText("₹60"); // 2×40 g + 100 g = 180 g -> 1 kg
  await expect(page.getByTestId("summary-total")).toHaveText("₹1,858");
  await page.getByTestId("payment-UPI_MANUAL").click();
  await page.screenshot({ path: evidence("04-checkout-quoted"), fullPage: true });

  // 10. Submit
  await expect(page.getByTestId("place-order")).toBeEnabled();
  await page.getByTestId("place-order").click();
  await page.waitForURL(/\/order-confirmation\/TNL-/);
  const confirmationUrl = page.url();

  // 12-14. Confirmation: item names, totals, approved TEST payment instructions
  await expect(page.getByTestId("order-confirmation")).toBeVisible();
  await expect(page.getByTestId("test-order-banner")).toBeVisible();
  await expect(page.getByTestId("order-item-name").first()).toHaveText(name);
  await expect(page.getByTestId("order-subtotal")).toHaveText("₹1,798");
  await expect(page.getByTestId("order-delivery")).toHaveText("₹60");
  await expect(page.getByTestId("order-total")).toHaveText("₹1,858");
  await expect(page.getByTestId("order-notes")).toHaveText("E2E note: please call before delivery");
  await expect(page.getByTestId("order-status")).toHaveText("Awaiting confirmation");
  await expect(page.getByTestId("upi-vpa")).toHaveText("test.merchant@testupi");
  await expect(page.getByTestId("upi-amount")).toHaveText("₹1,858");
  await expect(page.getByTestId("upi-link")).toHaveAttribute("href", /^upi:\/\/pay\?pa=test\.merchant%40testupi.*am=1858\.00/);
  const orderNumber = (await page.getByTestId("order-number").textContent())!.trim();
  await page.screenshot({ path: evidence("05-confirmation-upi"), fullPage: true });

  // 11. Order persisted; stock reserved (ATS down by 2)
  expect(await availableToSell(request)).toBe(atsBefore - 2);
  let row = (await ownerOrders(request)).find((o) => o.orderNumber === orderNumber)!;
  expect(row).toBeTruthy();
  expect(row.status).toBe("PENDING");
  expect(row.inventoryState).toBe("RESERVED");
  expect(row.customer.phone).toBe(phone);
  expect(row.shippingAddress.landmark).toBe("Near Test Park");

  // Customer submits a UTR: recorded as an unverified claim, not paid
  await page.locator("#utr").fill("E2E123456789");
  await page.getByTestId("submit-utr").click();
  await expect(page.getByTestId("utr-recorded")).toContainText("E2E123456789");
  await expect(page.getByTestId("order-status")).toHaveText("Awaiting confirmation");

  // 15-16. Owner dashboard: wrong key rejected, correct key accepted
  await page.goto("/owner/orders");
  await page.locator('input[name="ownerKey"]').fill("definitely-wrong-key");
  await page.getByTestId("owner-signin").click();
  await expect(page.getByTestId("owner-error")).toContainText("Incorrect owner key");
  await page.locator('input[name="ownerKey"]').fill(OWNER_SECRET);
  await page.getByTestId("owner-signin").click();
  await expect(page.getByTestId("owner-dashboard")).toBeVisible();

  // 17. Locate the created order
  const card = page.locator(`[data-testid="owner-order"][data-order-number="${orderNumber}"]`);
  await expect(card).toBeVisible();
  await expect(card.getByTestId("owner-utr")).toHaveText("E2E123456789");
  await expect(card.getByTestId("owner-item-name").first()).toHaveText(name);
  await expect(card.getByTestId("owner-order-status")).toContainText("PENDING");
  await expect(card.getByTestId("action-MARK_SHIPPED")).toHaveCount(0); // not allowed before payment
  await card.screenshot({ path: evidence("06-owner-order-pending") });

  // 18. Valid owner transitions
  await card.getByTestId("action-CONFIRM_PAYMENT").click();
  await expect(card.getByTestId("owner-order-status")).toContainText("CONFIRMED");
  await expect(card.getByTestId("action-CONFIRM_PAYMENT")).toHaveCount(0);
  await card.locator(`input[name^="courier-"]`).fill("E2E Test Courier");
  await card.locator(`input[name^="tracking-"]`).fill("E2E-TRACK-001");
  await card.getByTestId("action-MARK_SHIPPED").click();
  await expect(card.getByTestId("owner-order-status")).toContainText("SHIPPED");
  await card.getByTestId("action-MARK_DELIVERED").click();
  await expect(card.getByTestId("owner-order-status")).toContainText("DELIVERED");
  await expect(card.getByTestId("action-CANCEL")).toHaveCount(0);
  await card.screenshot({ path: evidence("07-owner-order-delivered") });

  // 19. Inventory consistency: stock deducted exactly once (reserved -> deducted)
  expect(await availableToSell(request)).toBe(atsBefore - 2);
  row = (await ownerOrders(request)).find((o) => o.orderNumber === orderNumber)!;
  expect(row).toMatchObject({ status: "DELIVERED", paymentStatus: "PAID", inventoryState: "ALLOCATED", trackingNumber: "E2E-TRACK-001" });

  // 20. Refresh the customer page: order persisted with its latest state
  await page.goto(confirmationUrl);
  await expect(page.getByTestId("order-status")).toHaveText("Delivered");
  await expect(page.getByText("E2E-TRACK-001")).toBeVisible();
  await expect(page.getByTestId("upi-section")).toHaveCount(0);
  await page.screenshot({ path: evidence("08-confirmation-after-fulfilment"), fullPage: true });

  // Owner credential is not persisted in the browser
  const stored = await page.evaluate(() => JSON.stringify({ ...sessionStorage, ...localStorage }));
  expect(stored).not.toContain(OWNER_SECRET);
});

test("API outage and recovery at checkout; lost response retried without a duplicate order", async ({ page, request }) => {
  const phone = randomPhone();
  await addFixtureToBag(page);
  await page.goto("/cart");
  await page.getByRole("button", { name: "Increase quantity" }).first().click();

  // Backend unreachable while loading checkout
  await page.route("**/api/v1/orders/preview", (route) => route.abort("connectionrefused"));
  await page.goto("/checkout");
  await expect(page.getByTestId("checkout-unavailable")).toBeVisible();
  await page.screenshot({ path: evidence("09-checkout-api-outage"), fullPage: true });

  // Recovery
  await page.unroute("**/api/v1/orders/preview");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByTestId("order-summary")).toBeVisible();
  await fillCheckout(page, { phone, notes: "E2E retry test" });
  await expect(page.getByTestId("summary-total")).toHaveText("₹1,858");
  await page.getByTestId("payment-COD").click();

  // The server processes the order but the response is lost on the way back
  let intercepted = 0;
  await page.route(`${API}/orders`, async (route) => {
    if (route.request().method() === "POST" && intercepted === 0) {
      intercepted++;
      await route.fetch(); // reaches the server and creates the order
      await route.abort("failed"); // ...but the browser never sees the response
      return;
    }
    await route.continue();
  });
  await page.getByTestId("place-order").click();
  await expect(page.getByTestId("checkout-error")).toContainText("safe to press");
  await page.screenshot({ path: evidence("10-lost-response-message"), fullPage: true });

  // Customer retries: same idempotency key -> the original order is returned
  await page.getByTestId("place-order").click();
  await page.waitForURL(/\/order-confirmation\/TNL-/);
  const orderNumber = (await page.getByTestId("order-number").textContent())!.trim();

  const mine = (await ownerOrders(request)).filter((o) => o.customer.phone === phone);
  expect(mine).toHaveLength(1);
  expect(mine[0].orderNumber).toBe(orderNumber);
  expect(mine[0].paymentMethod).toBe("COD");
  expect(mine[0].paymentStatus).toBe("PENDING");

  // Clean up: cancel the test order so its reservation is released
  const res = await request.post(`${API}/owner/orders/${mine[0].id}/actions`, {
    headers: { Authorization: `Bearer ${OWNER_SECRET}` },
    data: { action: "CANCEL", reason: "E2E cleanup" },
  });
  expect(res.status()).toBe(200);
});

test("Owner API from the browser origin: CORS preflight allows Authorization; unauthorized requests rejected", async ({ page }) => {
  await page.goto("/");
  const result = await page.evaluate(async (api) => {
    const noAuth = await fetch(`${api}/owner/orders`);
    const bad = await fetch(`${api}/owner/orders`, { headers: { Authorization: "Bearer nope" } });
    return { noAuth: noAuth.status, bad: bad.status };
  }, API);
  expect(result).toEqual({ noAuth: 401, bad: 401 });
});
