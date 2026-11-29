import { prisma } from "../../../lib/prisma";
import { AppError } from "../../../utils/appError";
import { calculateVariantPricing, ComputedPricing } from "../../../utils/pricing";

export interface VariantDiscountItemDTO {
  variantId: string;
  productId: string;
  productName: string;
  variantTitle: string;
  sku: string;
  pricing: ComputedPricing;
  isAvailable: boolean;
  isPublished: boolean;
}

export interface UpdatePricingInput {
  regularPrice?: number;
  compareAtPrice?: number | null;
  discountType?: "PERCENTAGE" | "FIXED_PRICE" | null;
  discountValue?: number | null;
}

export class AdminDiscountsService {
  async listVariantPricings(search?: string): Promise<VariantDiscountItemDTO[]> {
    const where: any = {
      isArchived: false,
    };

    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [
        { sku: { contains: q, mode: "insensitive" } },
        { title: { contains: q, mode: "insensitive" } },
        { product: { name: { contains: q, mode: "insensitive" } } },
      ];
    }

    const variants = await prisma.productVariant.findMany({
      where,
      include: { product: true },
      orderBy: { updatedAt: "desc" },
    });

    return variants.map((v) => {
      const pricing = calculateVariantPricing(v.price, v.discountType, v.discountValue, v.compareAtPrice);
      return {
        variantId: v.id,
        productId: v.productId,
        productName: v.product.name,
        variantTitle: v.title,
        sku: v.sku,
        pricing,
        isAvailable: v.isAvailable,
        isPublished: v.isPublished,
      };
    });
  }

  async updatePricing(variantId: string, input: UpdatePricingInput): Promise<VariantDiscountItemDTO> {
    const variant = await prisma.productVariant.findUnique({
      where: { id: variantId },
      include: { product: true },
    });

    if (!variant) {
      throw new AppError("Variant not found.", 404, "VARIANT_NOT_FOUND");
    }

    const regularPrice = input.regularPrice !== undefined ? input.regularPrice : Number(variant.price);
    if (regularPrice <= 0) {
      throw new AppError("Regular price must be greater than zero.", 400, "INVALID_PRICE");
    }

    let discountType = input.discountType !== undefined ? input.discountType : (variant.discountType as any);
    let discountValue = input.discountValue !== undefined ? input.discountValue : variant.discountValue ? Number(variant.discountValue) : null;

    if (discountType === null || discountValue === null || discountValue === 0) {
      discountType = null;
      discountValue = null;
    }

    if (discountType === "PERCENTAGE") {
      if (!discountValue || discountValue <= 0 || discountValue >= 100) {
        throw new AppError("Percentage discount must be greater than 0% and less than 100%.", 400, "INVALID_DISCOUNT_PERCENTAGE");
      }
    } else if (discountType === "FIXED_PRICE") {
      if (!discountValue || discountValue <= 0) {
        throw new AppError("Fixed sale price must be greater than zero.", 400, "INVALID_SALE_PRICE");
      }
      if (discountValue >= regularPrice) {
        throw new AppError(`Fixed sale price (₹${discountValue}) must be less than regular price (₹${regularPrice}).`, 400, "SALE_PRICE_NOT_LOWER");
      }
    }

    const pricing = calculateVariantPricing(regularPrice, discountType, discountValue, input.compareAtPrice);

    const updated = await prisma.productVariant.update({
      where: { id: variantId },
      data: {
        price: regularPrice,
        compareAtPrice: pricing.compareAtPrice !== undefined ? pricing.compareAtPrice : variant.compareAtPrice,
        discountType,
        discountValue,
      },
      include: { product: true },
    });

    return {
      variantId: updated.id,
      productId: updated.productId,
      productName: updated.product.name,
      variantTitle: updated.title,
      sku: updated.sku,
      pricing,
      isAvailable: updated.isAvailable,
      isPublished: updated.isPublished,
    };
  }
}

export const adminDiscountsService = new AdminDiscountsService();
