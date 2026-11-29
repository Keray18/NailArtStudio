import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { adminProductsService } from "./adminProducts.service";
import { sendSuccess } from "../../../utils/apiResponse";

export const createProductSchema = {
  body: z.object({
    name: z.string().min(2, "Product name must be at least 2 characters").max(255),
    slug: z.string().optional(),
    shortDescription: z.string().max(500).optional(),
    description: z.string().min(5, "Description must be at least 5 characters"),
    categoryId: z.string().uuid("Invalid category ID"),
    collectionId: z.string().uuid("Invalid collection ID").optional(),
    isPublished: z.boolean().optional(),
    images: z
      .array(
        z.object({
          url: z.string().min(1, "Image URL is required"),
          altText: z.string().optional(),
          isPrimary: z.boolean().optional(),
        })
      )
      .optional(),
    variants: z
      .array(
        z.object({
          title: z.string().min(1, "Variant title is required"),
          sku: z.string().min(2, "SKU must be at least 2 characters"),
          price: z.coerce.number().positive("Price must be greater than 0"),
          compareAtPrice: z.coerce.number().positive().optional(),
          weightGrams: z.coerce.number().int().positive("Weight must be greater than 0 grams"),
          initialStock: z.coerce.number().int().nonnegative("Stock cannot be negative"),
          isAvailable: z.boolean().optional(),
          discountType: z.enum(["PERCENTAGE", "FIXED_PRICE"]).nullable().optional(),
          discountValue: z.coerce.number().positive().nullable().optional(),
        })
      )
      .min(1, "At least one variant is required"),
  }),
};

export const updateProductSchema = {
  body: z.object({
    name: z.string().min(2).max(255).optional(),
    slug: z.string().optional(),
    shortDescription: z.string().max(500).optional(),
    description: z.string().min(5).optional(),
    categoryId: z.string().uuid().optional(),
    collectionId: z.string().uuid().optional().nullable(),
    isPublished: z.boolean().optional(),
    images: z
      .array(
        z.object({
          url: z.string().min(1),
          altText: z.string().optional(),
          isPrimary: z.boolean().optional(),
        })
      )
      .optional(),
    variants: z
      .array(
        z.object({
          id: z.string().uuid().optional(),
          title: z.string().min(1),
          sku: z.string().min(2),
          price: z.coerce.number().positive(),
          compareAtPrice: z.coerce.number().positive().optional(),
          weightGrams: z.coerce.number().int().positive(),
          stock: z.coerce.number().int().nonnegative().optional(),
          isAvailable: z.boolean().optional(),
          discountType: z.enum(["PERCENTAGE", "FIXED_PRICE"]).nullable().optional(),
          discountValue: z.coerce.number().positive().nullable().optional(),
        })
      )
      .optional(),
  }),
};

export async function listAdminProducts(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { search, categoryId, isPublished, stockStatus, page, limit } = req.query;
    const result = await adminProductsService.listProducts({
      search: search as string,
      categoryId: categoryId as string,
      isPublished: isPublished !== undefined ? isPublished === "true" : undefined,
      stockStatus: stockStatus as any,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
    sendSuccess(res, result.items, 200, {
      page: result.page,
      limit: 20,
      total: result.total,
      totalPages: result.totalPages,
    });
  } catch (err) {
    next(err);
  }
}

export async function getAdminProduct(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const product = await adminProductsService.getProductById(id);
    sendSuccess(res, product, 200);
  } catch (err) {
    next(err);
  }
}

export async function createAdminProduct(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const product = await adminProductsService.createProduct(req.body);
    sendSuccess(res, product, 201);
  } catch (err) {
    next(err);
  }
}

export async function updateAdminProduct(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const product = await adminProductsService.updateProduct(id, req.body);
    sendSuccess(res, product, 200);
  } catch (err) {
    next(err);
  }
}

export async function toggleProductPublish(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const { isPublished } = req.body;
    const result = await adminProductsService.setPublishStatus(id, Boolean(isPublished));
    sendSuccess(res, result, 200);
  } catch (err) {
    next(err);
  }
}

export async function archiveAdminProduct(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const result = await adminProductsService.archiveProduct(id);
    sendSuccess(res, result, 200);
  } catch (err) {
    next(err);
  }
}
