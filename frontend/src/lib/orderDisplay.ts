import type { OrderStatus } from "@/services/orderService";

/** Customer-facing wording for each canonical order status. */
export const ORDER_STATUS_TEXT: Record<OrderStatus, string> = {
  PENDING: "Awaiting confirmation",
  CONFIRMED: "Confirmed by the studio",
  PROCESSING: "Being prepared",
  SHIPPED: "Dispatched",
  DELIVERED: "Delivered",
  CANCELLED: "Cancelled",
  REFUNDED: "Refunded",
  EXPIRED: "Expired",
};
