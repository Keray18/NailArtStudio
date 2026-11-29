import { apiClient } from "./apiClient";

/** Public storefront configuration served by GET /api/v1/store/config (no secrets). */
export interface StoreConfigDTO {
  orderMode: "DISABLED" | "PRIVATE_TEST" | "LIVE";
  orderingEnabled: boolean;
  isTestMode: boolean;
  minOrderMerchandiseSubtotal: number;
  paymentMethods: { UPI_MANUAL: boolean; COD: boolean };
  delivery: {
    available: boolean;
    ratePerKg: number;
    billingMethod: "CEIL_KG" | "PROPORTIONAL" | "UNCONFIRMED";
    packagingWeightGrams: number | null;
    rulesApproved: boolean;
  };
}

export const storeConfigService = {
  get(): Promise<StoreConfigDTO> {
    return apiClient.get<StoreConfigDTO>("/store/config", { cache: "no-store" });
  },
};
