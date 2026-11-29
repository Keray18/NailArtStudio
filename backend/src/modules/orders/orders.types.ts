import type { DeliveryQuoteResult } from "../delivery/delivery.types";

/**
 * CANONICAL ORDER CONTRACT (backend <-> frontend).
 * frontend/src/services/orderService.ts mirrors these types exactly; contract tests guard both sides.
 */

export type PaymentMethodInput = "UPI_MANUAL" | "COD";

export interface CreateOrderRequest {
  customer: { fullName: string; phone: string; email: string };
  shippingAddress: {
    addressLine1: string;
    addressLine2?: string;
    landmark?: string;
    city: string;
    state: string;
    postalCode: string;
  };
  paymentMethod: PaymentMethodInput;
  items: { variantId: string; quantity: number }[];
  /** Stable key for one logical checkout attempt (client generated, reused on retries). */
  idempotencyKey: string;
  /** Totals the customer saw; the order is refused if the server's authoritative totals differ. */
  expectedTotals: { subtotal: number; deliveryCharge: number; totalAmount: number };
  notes?: string;
}

export interface CheckoutPreviewDTO {
  lines: { variantId: string; productName: string; variantTitle: string; sku: string; unitPrice: number; quantity: number; lineTotal: number }[];
  subtotal: number;
  minOrderMerchandiseSubtotal: number;
  minimumMet: boolean;
  amountNeededForMinimum: number;
  delivery: DeliveryQuoteResult | null;
  deliveryCharge: number | null;
  totalAmount: number | null;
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
  status: string;
  paymentMethod: string;
  paymentStatus: string;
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
  /** Present only for unpaid manual-UPI orders when real merchant UPI credentials are configured. */
  paymentDetails: UpiPaymentDetailsDTO | null;
}

export interface CreatedOrderDTO extends OrderDTO {
  /** Secret capability for viewing this order. Returned only by order creation. */
  orderAccessToken: string;
}

export interface OwnerOrderDTO extends OrderDTO {
  id: string;
  customer: { fullName: string; phone: string; email: string | null };
  inventoryState: string;
  paymentNotes: string | null;
  cancellationReason: string | null;
  allowedActions: string[];
  updatedAt: string;
}
