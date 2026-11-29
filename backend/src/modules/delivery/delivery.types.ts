export interface DeliveryQuoteItemInput {
  variantId: string;
  quantity: number;
}

export interface DeliveryQuoteRequest {
  items: DeliveryQuoteItemInput[];
  destinationPincode: string;
}

export type DeliveryBillingMethod = "CEIL_KG" | "PROPORTIONAL";

export interface DeliveryQuoteResult {
  destinationPincode: string;
  /** true only when the merchant configured a serviceable pincode list and this pincode matched it */
  serviceabilityConfirmed: boolean;
  totalItemWeightGrams: number;
  packagingWeightGrams: number;
  totalParcelWeightGrams: number;
  billableWeightGrams: number;
  ratePerKg: number;
  billingMethod: DeliveryBillingMethod;
  deliveryCharge: number;
  deliveryChargePaise: number;
  /** false while billing increment / packaging allowance are unapproved development settings */
  rulesApproved: boolean;
  notice: string;
}
