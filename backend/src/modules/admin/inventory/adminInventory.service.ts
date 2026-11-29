import { prisma } from "../../../lib/prisma";
import { AppError } from "../../../utils/appError";
import { logger } from "../../../utils/logger";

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
  weightGrams: number | null;
  updatedAt: string;
}

export class AdminInventoryService {
  async listInventory(search?: string): Promise<InventoryItemDTO[]> {
    const where: any = {
      variant: { isArchived: false },
    };

    if (search && search.trim()) {
      const q = search.trim();
      where.variant = {
        isArchived: false,
        OR: [
          { sku: { contains: q, mode: "insensitive" } },
          { title: { contains: q, mode: "insensitive" } },
          { product: { name: { contains: q, mode: "insensitive" } } },
        ],
      };
    }

    const inventories = await prisma.productInventory.findMany({
      where,
      include: {
        variant: {
          include: { product: true },
        },
      },
      orderBy: { updatedAt: "desc" },
    });

    return inventories.map((inv) => {
      const ats = Math.max(0, inv.quantity - inv.reservedQuantity);
      let status: "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK" = "IN_STOCK";
      if (inv.quantity === 0 || ats === 0) {
        status = "OUT_OF_STOCK";
      } else if (inv.quantity <= inv.lowStockThreshold) {
        status = "LOW_STOCK";
      }

      return {
        variantId: inv.variantId,
        productId: inv.variant.productId,
        productName: inv.variant.product.name,
        variantTitle: inv.variant.title,
        sku: inv.variant.sku,
        physicalStock: inv.quantity,
        reservedStock: inv.reservedQuantity,
        availableToSell: ats,
        lowStockThreshold: inv.lowStockThreshold,
        status,
        weightGrams: inv.variant.weightGrams,
        updatedAt: inv.updatedAt.toISOString(),
      };
    });
  }

  async adjustStock(
    variantId: string,
    adminId: string,
    newQuantity: number,
    reason: string
  ): Promise<InventoryItemDTO> {
    if (newQuantity < 0) {
      throw new AppError("Physical stock cannot be negative.", 400, "INVALID_STOCK");
    }

    if (!reason || !reason.trim()) {
      throw new AppError("Adjustment reason is required.", 400, "REASON_REQUIRED");
    }

    const updated = await prisma.$transaction(async (tx) => {
      const current = await tx.productInventory.findUnique({
        where: { variantId },
        include: { variant: { include: { product: true } } },
      });

      if (!current) {
        throw new AppError("Variant inventory record not found.", 404, "INVENTORY_NOT_FOUND");
      }

      // Physical stock cannot be reduced below valid existing reservations
      if (newQuantity < current.reservedQuantity) {
        throw new AppError(
          `Cannot reduce physical stock to ${newQuantity}. Currently ${current.reservedQuantity} unit(s) are reserved by active pending orders. Minimum allowable physical stock is ${current.reservedQuantity}.`,
          400,
          "STOCK_BELOW_RESERVED"
        );
      }

      const prevQty = current.quantity;

      // Update physical inventory
      const inv = await tx.productInventory.update({
        where: { variantId },
        data: {
          quantity: newQuantity,
          updatedAt: new Date(),
        },
        include: { variant: { include: { product: true } } },
      });

      // Update variant available flag
      await tx.productVariant.update({
        where: { id: variantId },
        data: { isAvailable: newQuantity > 0 },
      });

      // Record adjustment audit
      await tx.inventoryAdjustment.create({
        data: {
          variantId,
          adminId,
          previousQuantity: prevQty,
          newQuantity,
          reason: reason.trim(),
        },
      });

      logger.info("Admin adjusted stock", {
        variantId,
        sku: current.variant.sku,
        previousQuantity: prevQty,
        newQuantity,
        adminId,
      });

      return inv;
    });

    const ats = Math.max(0, updated.quantity - updated.reservedQuantity);
    let status: "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK" = "IN_STOCK";
    if (updated.quantity === 0 || ats === 0) {
      status = "OUT_OF_STOCK";
    } else if (updated.quantity <= updated.lowStockThreshold) {
      status = "LOW_STOCK";
    }

    return {
      variantId: updated.variantId,
      productId: updated.variant.productId,
      productName: updated.variant.product.name,
      variantTitle: updated.variant.title,
      sku: updated.variant.sku,
      physicalStock: updated.quantity,
      reservedStock: updated.reservedQuantity,
      availableToSell: ats,
      lowStockThreshold: updated.lowStockThreshold,
      status,
      weightGrams: updated.variant.weightGrams,
      updatedAt: updated.updatedAt.toISOString(),
    };
  }

  async listAdjustments(variantId?: string) {
    const where = variantId ? { variantId } : {};
    const adjustments = await prisma.inventoryAdjustment.findMany({
      where,
      take: 50,
      orderBy: { createdAt: "desc" },
      include: {
        admin: { select: { username: true } },
        variant: {
          include: { product: { select: { name: true } } },
        },
      },
    });

    return adjustments.map((a) => ({
      id: a.id,
      variantId: a.variantId,
      sku: a.variant.sku,
      productName: a.variant.product.name,
      variantTitle: a.variant.title,
      adminUsername: a.admin.username,
      previousQuantity: a.previousQuantity,
      newQuantity: a.newQuantity,
      change: a.newQuantity - a.previousQuantity,
      reason: a.reason,
      createdAt: a.createdAt.toISOString(),
    }));
  }
}

export const adminInventoryService = new AdminInventoryService();
