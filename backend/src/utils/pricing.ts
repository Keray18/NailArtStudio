import { Decimal } from "@prisma/client/runtime/library";

export interface ComputedPricing {
  regularPrice: number;
  effectivePrice: number;
  compareAtPrice?: number | null;
  discountType: "PERCENTAGE" | "FIXED_PRICE" | null;
  discountValue: number | null;
  discountPercentage: number | null;
  hasDiscount: boolean;
}

/**
 * Authoritative pricing calculation shared between server catalogue, cart, checkout and orders.
 */
export function calculateVariantPricing(
  regularPriceRaw: number | Decimal | string,
  discountType?: string | null,
  discountValueRaw?: number | Decimal | string | null,
  compareAtPriceRaw?: number | Decimal | string | null
): ComputedPricing {
  const regularPrice = Math.round(Number(regularPriceRaw) * 100) / 100;
  const compareAtPrice = compareAtPriceRaw ? Math.round(Number(compareAtPriceRaw) * 100) / 100 : null;
  const discountValue = discountValueRaw ? Math.round(Number(discountValueRaw) * 100) / 100 : null;

  if (!discountType || !discountValue || discountValue <= 0) {
    return {
      regularPrice,
      effectivePrice: regularPrice,
      compareAtPrice,
      discountType: null,
      discountValue: null,
      discountPercentage: null,
      hasDiscount: false,
    };
  }

  if (discountType === "PERCENTAGE") {
    const pct = Math.min(99.99, Math.max(0.01, discountValue));
    const effective = Math.round(regularPrice * (1 - pct / 100) * 100) / 100;
    return {
      regularPrice,
      effectivePrice: Math.max(1, effective),
      compareAtPrice: regularPrice,
      discountType: "PERCENTAGE",
      discountValue: pct,
      discountPercentage: Math.round(pct),
      hasDiscount: true,
    };
  }

  if (discountType === "FIXED_PRICE") {
    const salePrice = Math.min(regularPrice - 0.01, Math.max(1, discountValue));
    const pct = Math.round(((regularPrice - salePrice) / regularPrice) * 100);
    return {
      regularPrice,
      effectivePrice: salePrice,
      compareAtPrice: regularPrice,
      discountType: "FIXED_PRICE",
      discountValue: salePrice,
      discountPercentage: pct > 0 ? pct : null,
      hasDiscount: true,
    };
  }

  return {
    regularPrice,
    effectivePrice: regularPrice,
    compareAtPrice,
    discountType: null,
    discountValue: null,
    discountPercentage: null,
    hasDiscount: false,
  };
}
