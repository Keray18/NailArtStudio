import { ApiClientError } from "./apiClient";

let inMemoryCsrfToken: string | null = null;

export function setCsrfToken(token: string | null): void {
  inMemoryCsrfToken = token;
}

function getApiBaseUrl(): string {
  if (typeof window !== "undefined") {
    // In the browser: ALWAYS same-origin relative path /api/v1 through Next.js proxy
    return "/api/v1";
  }
  let base = (
    process.env.INTERNAL_BACKEND_URL ||
    process.env.BACKEND_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_BACKEND_URL ||
    "https://nail-art-studio-seven.vercel.app"
  ).trim().replace(/\/+$/, "");

  if (!base.endsWith("/api/v1")) {
    base = `${base}/api/v1`;
  }
  return base;
}

function getCsrfToken(): string | null {
  if (inMemoryCsrfToken) return inMemoryCsrfToken;
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/(?:^|;\s*)tnl_admin_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

async function adminFetch<T>(
  path: string,
  options: RequestInit & { params?: Record<string, string | number | boolean | undefined> } = {}
): Promise<T> {
  const { params, headers, ...customConfig } = options;
  const cleanPath = path.startsWith("/") ? path : `/${path}`;

  let url: URL;
  if (typeof window !== "undefined") {
    // In the browser: strictly enforce same-origin path through Next.js rewrite (/api/v1/:path*)
    const normalizedPath = cleanPath.startsWith("/api/v1") ? cleanPath : `/api/v1${cleanPath}`;
    url = new URL(normalizedPath, window.location.origin);
  } else {
    // Server-side
    const baseUrl = getApiBaseUrl();
    const normalizedPath = cleanPath.startsWith("/api/v1") ? cleanPath.replace(/^\/api\/v1/, "") : cleanPath;
    url = new URL(`${baseUrl}${normalizedPath}`);
  }

  if (params) {
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null) {
        url.searchParams.append(key, String(val));
      }
    });
  }

  const csrfToken = getCsrfToken();
  const reqHeaders: Record<string, string> = {
    Accept: "application/json",
    ...((headers as Record<string, string>) || {}),
  };

  if (!(customConfig.body instanceof FormData)) {
    reqHeaders["Content-Type"] = "application/json";
  }

  if (csrfToken) {
    reqHeaders["x-admin-csrf"] = csrfToken;
  }

  const res = await fetch(url.toString(), {
    ...customConfig,
    credentials: "include",
    headers: reqHeaders,
  });

  const isJson = res.headers.get("content-type")?.includes("application/json");
  const data = isJson ? await res.json() : null;

  if (!res.ok || (data && data.success === false)) {
    const errorData = data?.error || {
      code: "REQUEST_FAILED",
      message: `Request failed with status ${res.status}`,
    };
    throw new ApiClientError(errorData.message, res.status, errorData.code, errorData.details);
  }

  return (data?.data ?? data) as T;
}

export interface AdminAccountDTO {
  id: string;
  username: string;
  isActive: boolean;
  lastLoginAt: string | null;
}

export interface AdminOverviewDTO {
  metrics: {
    newOrdersCount: number;
    paymentsAwaitingVerificationCount: number;
    ordersAwaitingDispatchCount: number;
    activeProductsCount: number;
    lowStockVariantsCount: number;
    outOfStockVariantsCount: number;
    verifiedRevenue: number;
  };
  recentOrders: Array<{
    id: string;
    orderNumber: string;
    customerName: string;
    customerPhone: string;
    totalAmount: number;
    status: string;
    paymentStatus: string;
    createdAt: string;
  }>;
  stockAttentionVariants: Array<{
    variantId: string;
    sku: string;
    productTitle: string;
    variantTitle: string;
    quantity: number;
    reservedQuantity: number;
    availableToSell: number;
    lowStockThreshold: number;
  }>;
}

export interface AdminProductListItem {
  id: string;
  name: string;
  slug: string;
  sku: string;
  basePrice: number;
  compareAtPrice: number | null;
  isActive: boolean;
  isPublished: boolean;
  isArchived: boolean;
  isFeatured: boolean;
  category: { id: string; name: string };
  collection: { id: string; name: string } | null;
  primaryImage: string | null;
  variantCount: number;
  totalStock: number;
  totalReserved: number;
  totalAts: number;
  hasDiscount: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminProductDetailDTO {
  id: string;
  name: string;
  slug: string;
  sku: string;
  shortDescription: string | null;
  description: string;
  categoryId: string;
  collectionId: string | null;
  isActive: boolean;
  isPublished: boolean;
  isArchived: boolean;
  isFeatured: boolean;
  category: { id: string; name: string; slug: string };
  collection: { id: string; name: string; slug: string } | null;
  images: Array<{ id: string; url: string; altText: string | null; isPrimary: boolean; sortOrder: number }>;
  variants: Array<{
    id: string;
    title: string;
    sku: string;
    price: number;
    compareAtPrice: number | null;
    weightGrams: number;
    isAvailable: boolean;
    isPublished: boolean;
    isArchived: boolean;
    discountType: "PERCENTAGE" | "FIXED_PRICE" | null;
    discountValue: number | null;
    physicalStock: number;
    reservedStock: number;
    availableToSell: number;
    lowStockThreshold: number;
  }>;
}

export interface InventoryItemDTO {
  variantId: string;
  productId: string;
  productName: string;
  variantTitle: string;
  sku: string;
  physicalStock: number;
  reservedStock: number;
  availableToSell: number;
  lowStockThreshold: number;
  status: "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK";
  weightGrams: number;
  updatedAt: string;
}

export interface InventoryAdjustmentDTO {
  id: string;
  variantId: string;
  adminId: string;
  previousQuantity: number;
  newQuantity: number;
  reason: string;
  createdAt: string;
}

export interface VariantDiscountItemDTO {
  variantId: string;
  productId: string;
  productName: string;
  variantTitle: string;
  sku: string;
  pricing: {
    regularPrice: number;
    effectivePrice: number;
    compareAtPrice?: number | null;
    discountType: "PERCENTAGE" | "FIXED_PRICE" | null;
    discountValue: number | null;
    discountPercentage: number | null;
    hasDiscount: boolean;
  };
  isAvailable: boolean;
  isPublished: boolean;
}

export interface StoreSettingsDTO {
  id: string;
  merchantUpiVpa: string | null;
  merchantUpiName: string | null;
  paymentQrImageUrl: string | null;
  paymentQrPayload: string | null;
  paymentQrVersion: number;
  paymentQrUpdatedAt: string | null;
  supportEmail: string | null;
  supportPhone: string | null;
  supportWhatsapp: string | null;
  orderMode: string;
  minOrderMerchandiseSubtotal: number;
  deliveryRatePerKg: number;
  deliveryBillingMethod: string;
  packagingWeightGrams: number;
  deliveryRulesApproved: boolean;
  reservationMinutes: number;
  updatedAt: string;
}

export const adminService = {
  // Auth
  async login(username: string, password: string): Promise<{ admin: AdminAccountDTO; csrfToken: string }> {
    const res = await adminFetch<{ admin: AdminAccountDTO; csrfToken: string }>("/admin/auth/login", {
      method: "POST",
      body: JSON.stringify({ username, password }),
    });
    if (res?.csrfToken) {
      inMemoryCsrfToken = res.csrfToken;
    }
    return res;
  },

  async logout(): Promise<void> {
    try {
      await adminFetch<void>("/admin/auth/logout", {
        method: "POST",
      });
    } finally {
      inMemoryCsrfToken = null;
    }
  },

  async getSession(): Promise<{ admin: AdminAccountDTO }> {
    return adminFetch<{ admin: AdminAccountDTO }>("/admin/auth/session");
  },

  // Overview
  async getOverview(): Promise<AdminOverviewDTO> {
    return adminFetch<AdminOverviewDTO>("/admin/overview");
  },

  // Products
  async listProducts(params?: {
    search?: string;
    categoryId?: string;
    isPublished?: boolean;
    stockStatus?: string;
    page?: number;
    limit?: number;
  }): Promise<AdminProductListItem[]> {
    return adminFetch<AdminProductListItem[]>("/admin/products", { params });
  },

  async getProduct(id: string): Promise<AdminProductDetailDTO> {
    return adminFetch<AdminProductDetailDTO>(`/admin/products/${id}`);
  },

  async createProduct(payload: any): Promise<AdminProductDetailDTO> {
    return adminFetch<AdminProductDetailDTO>("/admin/products", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async updateProduct(id: string, payload: any): Promise<AdminProductDetailDTO> {
    return adminFetch<AdminProductDetailDTO>(`/admin/products/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  async toggleProductPublish(id: string, isPublished: boolean): Promise<{ id: string; isPublished: boolean }> {
    return adminFetch<{ id: string; isPublished: boolean }>(`/admin/products/${id}/publish`, {
      method: "PATCH",
      body: JSON.stringify({ isPublished }),
    });
  },

  async archiveProduct(id: string): Promise<{ id: string; isArchived: boolean }> {
    return adminFetch<{ id: string; isArchived: boolean }>(`/admin/products/${id}`, {
      method: "DELETE",
    });
  },

  // Inventory
  async listInventory(search?: string): Promise<InventoryItemDTO[]> {
    return adminFetch<InventoryItemDTO[]>("/admin/inventory", {
      params: search ? { search } : undefined,
    });
  },

  async adjustStock(variantId: string, quantity: number, reason: string): Promise<InventoryItemDTO> {
    return adminFetch<InventoryItemDTO>(`/admin/inventory/${variantId}`, {
      method: "PATCH",
      body: JSON.stringify({ quantity, reason }),
    });
  },

  async getInventoryHistory(variantId?: string): Promise<InventoryAdjustmentDTO[]> {
    return adminFetch<InventoryAdjustmentDTO[]>("/admin/inventory/history", {
      params: variantId ? { variantId } : undefined,
    });
  },

  // Discounts
  async listDiscounts(search?: string): Promise<VariantDiscountItemDTO[]> {
    return adminFetch<VariantDiscountItemDTO[]>("/admin/discounts", {
      params: search ? { search } : undefined,
    });
  },

  async updatePricing(
    variantId: string,
    payload: {
      regularPrice?: number;
      compareAtPrice?: number | null;
      discountType?: "PERCENTAGE" | "FIXED_PRICE" | null;
      discountValue?: number | null;
    }
  ): Promise<VariantDiscountItemDTO> {
    return adminFetch<VariantDiscountItemDTO>(`/admin/discounts/${variantId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  // Settings
  async getSettings(): Promise<StoreSettingsDTO> {
    return adminFetch<StoreSettingsDTO>("/admin/settings");
  },

  async updateSettings(payload: Partial<StoreSettingsDTO>): Promise<StoreSettingsDTO> {
    return adminFetch<StoreSettingsDTO>("/admin/settings", {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  async uploadPaymentQr(
    file: File,
    adminPasswordConfirm: string
  ): Promise<{ settings: StoreSettingsDTO; qrDetails: { vpa: string; payeeName: string; payload: string } }> {
    const formData = new FormData();
    formData.append("qrImage", file);
    formData.append("adminPasswordConfirm", adminPasswordConfirm);

    return adminFetch<{ settings: StoreSettingsDTO; qrDetails: { vpa: string; payeeName: string; payload: string } }>(
      "/admin/settings/payment-qr",
      {
        method: "POST",
        body: formData,
      }
    );
  },

  // Media
  async uploadMedia(file: File): Promise<{ url: string; filename: string; mimeType: string; size: number }> {
    const formData = new FormData();
    formData.append("file", file);

    return adminFetch<{ url: string; filename: string; mimeType: string; size: number }>("/admin/media/upload", {
      method: "POST",
      body: formData,
    });
  },

  // Orders
  async listOrders(params?: { status?: string; paymentStatus?: string; search?: string }): Promise<any[]> {
    return adminFetch<any[]>("/admin/orders", { params });
  },

  async getOrder(id: string): Promise<any> {
    return adminFetch<any>(`/admin/orders/${id}`);
  },

  async performOrderAction(id: string, action: string, payload?: any): Promise<any> {
    return adminFetch<any>(`/admin/orders/${id}/actions`, {
      method: "POST",
      body: JSON.stringify({ action, ...payload }),
    });
  },
};
