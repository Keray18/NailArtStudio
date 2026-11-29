/**
 * Delivery charges are quoted by the backend checkout preview (POST /api/v1/orders/preview),
 * see orderService.previewCheckout. This module only formats the customer-facing explanation.
 */
export function describeDeliveryRule(ratePerKg: number, billingMethod: string): string {
  if (billingMethod === "CEIL_KG") return `₹${ratePerKg} per kg of parcel weight (each started kg is charged)`;
  if (billingMethod === "PROPORTIONAL") return `₹${ratePerKg} per kg of parcel weight`;
  return `₹${ratePerKg} per kg of parcel weight`;
}
