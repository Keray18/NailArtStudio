import { apiClient } from "./apiClient";

/**
 * CANONICAL ORDER CONTRACT — mirrors backend/src/modules/orders/orders.types.ts.
 * Key lists below are checked against contracts/order-contract.json by the frontend contract tests,
 * and the backend asserts its real responses against the same manifest.
 */

export type PaymentMethod = "UPI_MANUAL" | "COD";
export type OrderStatus = "PENDING" | "CONFIRMED" | "PROCESSING" | "SHIPPED" | "DELIVERED" | "CANCELLED" | "REFUNDED" | "EXPIRED";
export type PaymentStatus = "PENDING" | "PENDING_VERIFICATION" | "PAID" | "FAILED" | "REFUNDED";
export type OwnerActionName =
  | "CONFIRM_PAYMENT"
  | "ACCEPT_COD"
  | "MARK_SHIPPED"
  | "MARK_DELIVERED"
  | "CONFIRM_COD_COLLECTED"
  | "UPDATE_TRACKING"
  | "CANCEL";

export interface OrderTotals {
  subtotal: number;
  deliveryCharge: number;
  totalAmount: number;
}

export interface CreateOrderPayload {
  customer: { fullName: string; phone: string; email: string };
  shippingAddress: {
    addressLine1: string;
    addressLine2?: string;
    landmark?: string;
    city: string;
    state: string;
    postalCode: string;
  };
  paymentMethod: PaymentMethod;
  items: Array<{ variantId: string; quantity: number }>;
  idempotencyKey: string;
  expectedTotals: OrderTotals;
  notes?: string;
}

export interface OrderItemDTO {
  id: string;
  productName: string;
  variantTitle: string;
  sku: string;
  unitPrice: number;
  weightGrams: number;
  quantity: number;
  lineTotal: number;
}

export interface OrderAddressDTO {
  fullName: string;
  phone: string;
  addressLine1: string;
  addressLine2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  postalCode: string;
}

export interface UpiPaymentDetailsDTO {
  upiVpa: string;
  payeeName: string;
  amount: number;
  currency: "INR";
  transactionNote: string;
  upiUri: string;
  instructions: string;
}

export interface OrderDTO {
  orderNumber: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  verificationStatus: string;
  paymentReference: string | null;
  subtotal: number;
  deliveryCharge: number;
  totalAmount: number;
  totalWeightGrams: number;
  packagingWeightGrams: number;
  currency: "INR";
  notes: string | null;
  courierPartner: string | null;
  trackingNumber: string | null;
  isTestOrder: boolean;
  createdAt: string;
  expiresAt: string | null;
  items: OrderItemDTO[];
  shippingAddress: OrderAddressDTO;
  paymentDetails: UpiPaymentDetailsDTO | null;
}

export interface CreatedOrderDTO extends OrderDTO {
  orderAccessToken: string;
}

export interface OwnerOrderDTO extends OrderDTO {
  id: string;
  customer: { fullName: string; phone: string; email: string | null };
  inventoryState: string;
  paymentNotes: string | null;
  cancellationReason: string | null;
  allowedActions: OwnerActionName[];
  updatedAt: string;
}

export type OwnerActionRequest =
  | { action: "CONFIRM_PAYMENT"; note?: string }
  | { action: "ACCEPT_COD"; note?: string }
  | { action: "MARK_SHIPPED"; courierPartner?: string; trackingNumber?: string }
  | { action: "MARK_DELIVERED" }
  | { action: "CONFIRM_COD_COLLECTED"; note?: string }
  | { action: "UPDATE_TRACKING"; courierPartner?: string; trackingNumber?: string }
  | { action: "CANCEL"; reason: string; restock?: boolean };

export interface CheckoutPreviewDTO {
  lines: Array<{ variantId: string; productName: string; variantTitle: string; sku: string; unitPrice: number; quantity: number; lineTotal: number }>;
  subtotal: number;
  minOrderMerchandiseSubtotal: number;
  minimumMet: boolean;
  amountNeededForMinimum: number;
  delivery: {
    destinationPincode: string;
    serviceabilityConfirmed: boolean;
    totalItemWeightGrams: number;
    packagingWeightGrams: number;
    totalParcelWeightGrams: number;
    billableWeightGrams: number;
    ratePerKg: number;
    billingMethod: "CEIL_KG" | "PROPORTIONAL";
    deliveryCharge: number;
    deliveryChargePaise: number;
    rulesApproved: boolean;
    notice: string;
  } | null;
  deliveryCharge: number | null;
  totalAmount: number | null;
}

/** Keys of the request body this client sends (checked against the contract manifest). */
export const CREATE_ORDER_REQUEST_KEYS: ReadonlyArray<keyof CreateOrderPayload> = [
  "customer",
  "shippingAddress",
  "paymentMethod",
  "items",
  "idempotencyKey",
  "expectedTotals",
  "notes",
];

export const ORDER_DTO_KEYS: ReadonlyArray<keyof OrderDTO> = [
  "orderNumber", "status", "paymentMethod", "paymentStatus", "verificationStatus", "paymentReference",
  "subtotal", "deliveryCharge", "totalAmount", "totalWeightGrams", "packagingWeightGrams", "currency",
  "notes", "courierPartner", "trackingNumber", "isTestOrder", "createdAt", "expiresAt", "items",
  "shippingAddress", "paymentDetails",
];

export const OWNER_ACTION_NAMES: ReadonlyArray<OwnerActionName> = [
  "CONFIRM_PAYMENT", "ACCEPT_COD", "MARK_SHIPPED", "MARK_DELIVERED", "CONFIRM_COD_COLLECTED", "UPDATE_TRACKING", "CANCEL",
];

function ownerHeaders(ownerSecret: string): Record<string, string> {
  return { Authorization: `Bearer ${ownerSecret}` };
}

export const orderService = {
  previewCheckout(items: Array<{ variantId: string; quantity: number }>, destinationPincode?: string): Promise<CheckoutPreviewDTO> {
    return apiClient.post<CheckoutPreviewDTO>("/orders/preview", destinationPincode ? { items, destinationPincode } : { items });
  },

  createGuestOrder(payload: CreateOrderPayload): Promise<CreatedOrderDTO> {
    // Checkout submission must not be cut short by the default 8 s timeout while the server holds stock
    return apiClient.post<CreatedOrderDTO>("/orders", payload, { timeoutMs: 20000 });
  },

  getOrderByNumber(orderNumber: string, token: string): Promise<OrderDTO> {
    return apiClient.get<OrderDTO>(`/orders/${encodeURIComponent(orderNumber)}`, { params: { token }, cache: "no-store" });
  },

  submitUtr(orderNumber: string, token: string, utr: string): Promise<OrderDTO> {
    return apiClient.patch<OrderDTO>(`/orders/${encodeURIComponent(orderNumber)}/utr`, { utr }, { params: { token } });
  },

  getOwnerOrders(ownerSecret: string): Promise<OwnerOrderDTO[]> {
    return apiClient.get<OwnerOrderDTO[]>("/owner/orders", { headers: ownerHeaders(ownerSecret), cache: "no-store" });
  },

  applyOwnerAction(orderId: string, ownerSecret: string, action: OwnerActionRequest): Promise<OwnerOrderDTO> {
    return apiClient.post<OwnerOrderDTO>(`/owner/orders/${encodeURIComponent(orderId)}/actions`, action, {
      headers: ownerHeaders(ownerSecret),
    });
  },
};
