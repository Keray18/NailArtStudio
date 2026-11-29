import { prisma } from "../../../lib/prisma";
import { AppError } from "../../../utils/appError";
import { logger } from "../../../utils/logger";

export interface AdminProductListFilters {
  search?: string;
  categoryId?: string;
  isPublished?: boolean;
  stockStatus?: "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK";
  page?: number;
  limit?: number;
}

export interface AdminProductListItemDTO {
  id: string;
  name: string;
  slug: string;
  categoryName: string;
  categorySlug: string;
  primaryImageUrl: string | null;
  variantCount: number;
  minPrice: number;
  maxPrice: number;
  totalPhysicalStock: number;
  totalAvailableToSell: number;
  isPublished: boolean;
  isArchived: boolean;
  createdAt: string;
}

export interface CreateProductInput {
  name: string;
  slug?: string;
  shortDescription?: string;
  description: string;
  categoryId: string;
  collectionId?: string;
  isPublished?: boolean;
  images?: Array<{ url: string; altText?: string; isPrimary?: boolean }>;
  variants: Array<{
    title: string;
    sku: string;
    price: number;
    compareAtPrice?: number;
    weightGrams: number;
    initialStock: number;
    isAvailable?: boolean;
    discountType?: "PERCENTAGE" | "FIXED_PRICE" | null;
    discountValue?: number | null;
  }>;
}

export interface UpdateProductInput {
  name?: string;
  slug?: string;
  shortDescription?: string;
  description?: string;
  categoryId?: string;
  collectionId?: string;
  isPublished?: boolean;
  images?: Array<{ url: string; altText?: string; isPrimary?: boolean }>;
  variants?: Array<{
    id?: string;
    title: string;
    sku: string;
    price: number;
    compareAtPrice?: number;
    weightGrams: number;
    stock?: number;
    isAvailable?: boolean;
    discountType?: "PERCENTAGE" | "FIXED_PRICE" | null;
    discountValue?: number | null;
  }>;
}

export class AdminProductsService {
  private slugify(text: string): string {
    return text
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, "")
      .replace(/[\s_-]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  async listProducts(filters: AdminProductListFilters = {}): Promise<{
    items: AdminProductListItemDTO[];
    total: number;
    page: number;
    totalPages: number;
  }> {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(100, Math.max(1, filters.limit || 20));
    const skip = (page - 1) * limit;

    const where: any = {
      isArchived: false,
    };

    if (filters.search) {
      const q = filters.search.trim();
      where.OR = [
        { name: { contains: q, mode: "insensitive" } },
        { slug: { contains: q, mode: "insensitive" } },
        { variants: { some: { sku: { contains: q, mode: "insensitive" } } } },
      ];
    }

    if (filters.categoryId) {
      where.categoryId = filters.categoryId;
    }

    if (filters.isPublished !== undefined) {
      where.isPublished = filters.isPublished;
    }

    const [products, total] = await Promise.all([
      prisma.product.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          category: true,
          images: { orderBy: { sortOrder: "asc" } },
          variants: {
            where: { isArchived: false },
            include: { inventory: true },
          },
        },
      }),
      prisma.product.count({ where }),
    ]);

    const items: AdminProductListItemDTO[] = products.map((p) => {
      let minP = Number(p.basePrice);
      let maxP = Number(p.basePrice);
      let totalStock = 0;
      let totalAts = 0;

      if (p.variants.length > 0) {
        const prices = p.variants.map((v) => Number(v.price));
        minP = Math.min(...prices);
        maxP = Math.max(...prices);

        for (const v of p.variants) {
          const qty = v.inventory?.quantity || 0;
          const reserved = v.inventory?.reservedQuantity || 0;
          totalStock += qty;
          totalAts += Math.max(0, qty - reserved);
        }
      }

      const primaryImg = p.images.find((i) => i.isPrimary) || p.images[0];

      return {
        id: p.id,
        name: p.name,
        slug: p.slug,
        categoryName: p.category.name,
        categorySlug: p.category.slug,
        primaryImageUrl: primaryImg ? primaryImg.url : null,
        variantCount: p.variants.length,
        minPrice: minP,
        maxPrice: maxP,
        totalPhysicalStock: totalStock,
        totalAvailableToSell: totalAts,
        isPublished: p.isPublished,
        isArchived: p.isArchived,
        createdAt: p.createdAt.toISOString(),
      };
    });

    return {
      items,
      total,
      page,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  async getProductById(id: string) {
    const product = await prisma.product.findUnique({
      where: { id },
      include: {
        category: true,
        collectionItems: { include: { collection: true } },
        images: { orderBy: { sortOrder: "asc" } },
        variants: {
          where: { isArchived: false },
          include: { inventory: true },
          orderBy: { sortOrder: "asc" },
        },
      },
    });

    if (!product) {
      throw new AppError("Product not found.", 404, "PRODUCT_NOT_FOUND");
    }

    return {
      id: product.id,
      sku: product.sku,
      name: product.name,
      slug: product.slug,
      shortDescription: product.shortDescription,
      description: product.description,
      categoryId: product.categoryId,
      categoryName: product.category.name,
      collectionId: product.collectionItems[0]?.collectionId || null,
      basePrice: Number(product.basePrice),
      compareAtPrice: product.compareAtPrice ? Number(product.compareAtPrice) : null,
      weightGrams: product.weightGrams,
      isPublished: product.isPublished,
      isArchived: product.isArchived,
      images: product.images.map((img) => ({
        id: img.id,
        url: img.url,
        altText: img.altText,
        isPrimary: img.isPrimary,
        sortOrder: img.sortOrder,
      })),
      variants: product.variants.map((v) => ({
        id: v.id,
        sku: v.sku,
        title: v.title,
        price: Number(v.price),
        compareAtPrice: v.compareAtPrice ? Number(v.compareAtPrice) : null,
        weightGrams: v.weightGrams,
        isAvailable: v.isAvailable,
        isPublished: v.isPublished,
        discountType: v.discountType,
        discountValue: v.discountValue ? Number(v.discountValue) : null,
        quantity: v.inventory?.quantity || 0,
        reservedQuantity: v.inventory?.reservedQuantity || 0,
        availableToSell: Math.max(0, (v.inventory?.quantity || 0) - (v.inventory?.reservedQuantity || 0)),
      })),
    };
  }

  async createProduct(data: CreateProductInput) {
    const slug = this.slugify(data.slug || data.name);
    if (!slug) throw new AppError("Valid product name or slug is required.", 400, "INVALID_SLUG");

    if (!data.variants || data.variants.length === 0) {
      throw new AppError("At least one product variant must be provided.", 400, "MISSING_VARIANTS");
    }

    // Check slug uniqueness
    const existingSlug = await prisma.product.findUnique({ where: { slug } });
    if (existingSlug) {
      throw new AppError(`Product slug '${slug}' is already in use. Please provide a unique slug or name.`, 409, "SLUG_EXISTS");
    }

    // Verify category exists
    const category = await prisma.category.findUnique({ where: { id: data.categoryId } });
    if (!category) throw new AppError("Selected category does not exist.", 400, "CATEGORY_NOT_FOUND");

    // Validate variant SKUs
    const seenSkus = new Set<string>();
    for (const v of data.variants) {
      const sku = v.sku.trim();
      if (!sku) throw new AppError("All variants must have a non-empty SKU.", 400, "INVALID_SKU");
      if (seenSkus.has(sku)) throw new AppError(`Duplicate SKU '${sku}' in product payload.`, 400, "DUPLICATE_SKU");
      seenSkus.add(sku);

      if (v.price <= 0) throw new AppError(`Variant '${sku}' price must be greater than zero.`, 400, "INVALID_PRICE");
      if (v.weightGrams <= 0) throw new AppError(`Variant '${sku}' weight must be greater than zero.`, 400, "INVALID_WEIGHT");
      if (v.initialStock < 0) throw new AppError(`Variant '${sku}' initial stock cannot be negative.`, 400, "INVALID_STOCK");
    }

    // Check SKU collisions in DB
    const dbExistingSkus = await prisma.productVariant.findMany({
      where: { sku: { in: Array.from(seenSkus) } },
      select: { sku: true },
    });
    if (dbExistingSkus.length > 0) {
      throw new AppError(`SKU '${dbExistingSkus[0].sku}' is already registered in the catalogue.`, 409, "SKU_EXISTS");
    }

    const primaryVariant = data.variants[0];
    const baseSku = primaryVariant.sku;

    const created = await prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          name: data.name.trim(),
          slug,
          sku: baseSku,
          shortDescription: data.shortDescription?.trim(),
          description: data.description.trim(),
          categoryId: data.categoryId,
          basePrice: primaryVariant.price,
          compareAtPrice: primaryVariant.compareAtPrice,
          weightGrams: primaryVariant.weightGrams,
          isPublished: data.isPublished || false,
          isActive: true,
        },
      });

      // Link Collection if provided
      if (data.collectionId) {
        await tx.collectionProduct.create({
          data: {
            collectionId: data.collectionId,
            productId: product.id,
          },
        }).catch(() => {});
      }

      // Create Images
      if (data.images && data.images.length > 0) {
        for (let i = 0; i < data.images.length; i++) {
          const img = data.images[i];
          await tx.productImage.create({
            data: {
              productId: product.id,
              url: img.url.trim(),
              publicId: `${slug}_img_${i + 1}`,
              altText: img.altText || data.name,
              sortOrder: i,
              isPrimary: img.isPrimary !== undefined ? img.isPrimary : i === 0,
            },
          });
        }
      }

      // Create Variants & Inventories
      for (let i = 0; i < data.variants.length; i++) {
        const v = data.variants[i];
        const variant = await tx.productVariant.create({
          data: {
            productId: product.id,
            sku: v.sku.trim(),
            title: v.title.trim(),
            price: v.price,
            compareAtPrice: v.compareAtPrice,
            weightGrams: v.weightGrams,
            isAvailable: v.isAvailable !== false && v.initialStock > 0,
            isPublished: data.isPublished || false,
            discountType: v.discountType || null,
            discountValue: v.discountValue || null,
            sortOrder: i,
          },
        });

        await tx.productInventory.create({
          data: {
            variantId: variant.id,
            quantity: v.initialStock,
            reservedQuantity: 0,
            lowStockThreshold: 3,
          },
        });
      }

      return product;
    });

    logger.info("Admin created new product", { productId: created.id, name: created.name, slug: created.slug });
    return this.getProductById(created.id);
  }

  async updateProduct(id: string, data: UpdateProductInput) {
    const existing = await prisma.product.findUnique({
      where: { id },
      include: { variants: true },
    });
    if (!existing) throw new AppError("Product not found.", 404, "PRODUCT_NOT_FOUND");

    let slug = existing.slug;
    if (data.slug && data.slug !== existing.slug) {
      slug = this.slugify(data.slug);
      const conflict = await prisma.product.findFirst({
        where: { slug, id: { not: id } },
      });
      if (conflict) throw new AppError(`Slug '${slug}' is already taken by another product.`, 409, "SLUG_EXISTS");
    }

    await prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id },
        data: {
          name: data.name !== undefined ? data.name.trim() : undefined,
          slug,
          shortDescription: data.shortDescription !== undefined ? data.shortDescription.trim() : undefined,
          description: data.description !== undefined ? data.description.trim() : undefined,
          categoryId: data.categoryId,
          isPublished: data.isPublished !== undefined ? data.isPublished : undefined,
        },
      });

      // Update collection link if provided
      if (data.collectionId !== undefined) {
        await tx.collectionProduct.deleteMany({ where: { productId: id } });
        if (data.collectionId) {
          await tx.collectionProduct.create({
            data: { collectionId: data.collectionId, productId: id },
          }).catch(() => {});
        }
      }

      // Update images if provided
      if (data.images !== undefined) {
        await tx.productImage.deleteMany({ where: { productId: id } });
        for (let i = 0; i < data.images.length; i++) {
          const img = data.images[i];
          await tx.productImage.create({
            data: {
              productId: id,
              url: img.url.trim(),
              publicId: `${slug}_img_${i + 1}`,
              altText: img.altText || data.name || existing.name,
              sortOrder: i,
              isPrimary: img.isPrimary !== undefined ? img.isPrimary : i === 0,
            },
          });
        }
      }

      // Update / Upsert variants if provided
      if (data.variants && data.variants.length > 0) {
        for (const v of data.variants) {
          if (v.id) {
            // Existing variant update
            await tx.productVariant.update({
              where: { id: v.id },
              data: {
                title: v.title.trim(),
                price: v.price,
                compareAtPrice: v.compareAtPrice,
                weightGrams: v.weightGrams,
                isAvailable: v.isAvailable,
                discountType: v.discountType,
                discountValue: v.discountValue,
              },
            });

            if (v.stock !== undefined) {
              await tx.productInventory.upsert({
                where: { variantId: v.id },
                update: { quantity: v.stock },
                create: { variantId: v.id, quantity: v.stock, reservedQuantity: 0 },
              });
            }
          } else {
            // New variant
            const newV = await tx.productVariant.create({
              data: {
                productId: id,
                sku: v.sku.trim(),
                title: v.title.trim(),
                price: v.price,
                compareAtPrice: v.compareAtPrice,
                weightGrams: v.weightGrams,
                isAvailable: v.isAvailable !== false,
                isPublished: data.isPublished !== undefined ? data.isPublished : existing.isPublished,
                discountType: v.discountType,
                discountValue: v.discountValue,
              },
            });

            await tx.productInventory.create({
              data: {
                variantId: newV.id,
                quantity: v.stock || 0,
                reservedQuantity: 0,
              },
            });
          }
        }
      }
    });

    return this.getProductById(id);
  }

  async setPublishStatus(id: string, isPublished: boolean) {
    const product = await prisma.product.findUnique({
      where: { id },
      include: { variants: true },
    });
    if (!product) throw new AppError("Product not found.", 404, "PRODUCT_NOT_FOUND");

    if (isPublished) {
      if (!product.variants || product.variants.length === 0) {
        throw new AppError("Cannot publish a product with no variants.", 400, "CANNOT_PUBLISH_EMPTY");
      }
      for (const v of product.variants) {
        if (!v.weightGrams || v.weightGrams <= 0) {
          throw new AppError(`Cannot publish product: Variant '${v.sku}' has no parcel weight.`, 400, "WEIGHT_REQUIRED");
        }
      }
    }

    await prisma.$transaction([
      prisma.product.update({
        where: { id },
        data: { isPublished },
      }),
      prisma.productVariant.updateMany({
        where: { productId: id },
        data: { isPublished },
      }),
    ]);

    return { id, isPublished };
  }

  async archiveProduct(id: string) {
    const product = await prisma.product.findUnique({ where: { id } });
    if (!product) throw new AppError("Product not found.", 404, "PRODUCT_NOT_FOUND");

    // Safe soft-archive to preserve historical order records
    await prisma.$transaction([
      prisma.product.update({
        where: { id },
        data: { isArchived: true, isPublished: false, isActive: false },
      }),
      prisma.productVariant.updateMany({
        where: { productId: id },
        data: { isArchived: true, isPublished: false, isAvailable: false },
      }),
    ]);

    return { id, isArchived: true };
  }
}

export const adminProductsService = new AdminProductsService();
