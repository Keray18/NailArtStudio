import { test, expect } from "@playwright/test";
import { availableToSell, addFixtureToBag, evidence, fillCheckout, ownerOrders, randomPhone, OWNER_SECRET } from "./helpers";

test("Essential COD purchase journey + owner COD fulfilment on a mobile viewport", async ({ page, request }) => {
  const phone = randomPhone();
  const atsBefore = await availableToSell(request);

  await addFixtureToBag(page);
  await page.goto("/cart");
  await expect(page.getByRole("button", { name: /Minimum Order ₹999 Required/ })).toBeDisabled();
  await page.getByRole("button", { name: "Increase quantity" }).first().click();
  await page.getByRole("link", { name: /Proceed to Guest Checkout/ }).click();
  await page.waitForURL("**/checkout");

  await fillCheckout(page, { phone, notes: "Mobile E2E" });
  await expect(page.getByTestId("summary-total")).toHaveText("₹1,858");
  await page.getByTestId("payment-COD").click();
  await page.screenshot({ path: evidence("11-mobile-checkout"), fullPage: true });

  // No horizontal page scroll at phone width
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);

  await page.getByTestId("place-order").click();
  await page.waitForURL(/\/order-confirmation\/TNL-/);
  await expect(page.getByText("Cash on Delivery", { exact: true })).toBeVisible();
  await expect(page.getByTestId("upi-section")).toHaveCount(0);
  await expect(page.getByTestId("order-total")).toHaveText("₹1,858");
  const orderNumber = (await page.getByTestId("order-number").textContent())!.trim();
  await page.screenshot({ path: evidence("12-mobile-confirmation-cod"), fullPage: true });
  expect(await availableToSell(request)).toBe(atsBefore - 2);

  // Owner on mobile: accept COD (stock deducted once), dispatch, deliver, record cash collection
  await page.goto("/owner/orders");
  await page.locator('input[name="ownerKey"]').fill(OWNER_SECRET);
  await page.getByTestId("owner-signin").click();
  const card = page.locator(`[data-testid="owner-order"][data-order-number="${orderNumber}"]`);
  await expect(card).toBeVisible();
  await expect(card.getByTestId("action-CONFIRM_PAYMENT")).toHaveCount(0);
  await card.getByTestId("action-ACCEPT_COD").click();
  await expect(card.getByTestId("owner-order-status")).toContainText("CONFIRMED");
  await card.locator(`input[name^="courier-"]`).fill("E2E Mobile Courier");
  await card.getByTestId("action-MARK_SHIPPED").click();
  await expect(card.getByTestId("owner-order-status")).toContainText("SHIPPED");
  await card.getByTestId("action-MARK_DELIVERED").click();
  await card.getByTestId("action-CONFIRM_COD_COLLECTED").click();
  await expect(card.getByTestId("action-CONFIRM_COD_COLLECTED")).toHaveCount(0);
  await card.screenshot({ path: evidence("13-mobile-owner-cod-complete") });

  const row = (await ownerOrders(request)).find((o) => o.orderNumber === orderNumber)!;
  expect(row).toMatchObject({ status: "DELIVERED", paymentStatus: "PAID", inventoryState: "ALLOCATED" });
  expect(await availableToSell(request)).toBe(atsBefore - 2);
});
