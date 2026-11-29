import { prisma } from "../../../lib/prisma";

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

export class AdminOverviewService {
  async getOverview(): Promise<AdminOverviewDTO> {
    const [
      newOrdersCount,
      paymentsAwaitingVerificationCount,
      ordersAwaitingDispatchCount,
      activeProductsCount,
      inventories,
      paidOrders,
      recentOrdersRaw,
    ] = await Promise.all([
      prisma.order.count({ where: { status: "PENDING" } }),
      prisma.order.count({ where: { paymentStatus: "PENDING_VERIFICATION" } }),
      prisma.order.count({ where: { status: { in: ["CONFIRMED", "PROCESSING"] } } }),
      prisma.product.count({ where: { isActive: true, isPublished: true, isArchived: false } }),
      prisma.productInventory.findMany({
        include: {
          variant: {
            include: { product: true },
          },
        },
      }),
      prisma.order.aggregate({
        _sum: { totalAmount: true },
        where: { paymentStatus: "PAID", isTestOrder: false },
      }),
      prisma.order.findMany({
        take: 10,
        orderBy: { createdAt: "desc" },
        include: { customer: true },
      }),
    ]);

    let lowStockCount = 0;
    let outOfStockCount = 0;
    const attentionList: AdminOverviewDTO["stockAttentionVariants"] = [];

    for (const inv of inventories) {
      if (inv.variant.isArchived) continue;
      const ats = inv.quantity - inv.reservedQuantity;
      if (inv.quantity === 0 || ats <= 0) {
        outOfStockCount++;
        attentionList.push({
          variantId: inv.variantId,
          sku: inv.variant.sku,
          productTitle: inv.variant.product.name,
          variantTitle: inv.variant.title,
          quantity: inv.quantity,
          reservedQuantity: inv.reservedQuantity,
          availableToSell: ats,
          lowStockThreshold: inv.lowStockThreshold,
        });
      } else if (inv.quantity <= inv.lowStockThreshold) {
        lowStockCount++;
        attentionList.push({
          variantId: inv.variantId,
          sku: inv.variant.sku,
          productTitle: inv.variant.product.name,
          variantTitle: inv.variant.title,
          quantity: inv.quantity,
          reservedQuantity: inv.reservedQuantity,
          availableToSell: ats,
          lowStockThreshold: inv.lowStockThreshold,
        });
      }
    }

    const verifiedRevenue = paidOrders._sum.totalAmount ? Number(paidOrders._sum.totalAmount) : 0;

    const recentOrders = recentOrdersRaw.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      customerName: o.customer.fullName,
      customerPhone: o.customer.phone,
      totalAmount: Number(o.totalAmount),
      status: o.status,
      paymentStatus: o.paymentStatus,
      createdAt: o.createdAt.toISOString(),
    }));

    return {
      metrics: {
        newOrdersCount,
        paymentsAwaitingVerificationCount,
        ordersAwaitingDispatchCount,
        activeProductsCount,
        lowStockVariantsCount: lowStockCount,
        outOfStockVariantsCount: outOfStockCount,
        verifiedRevenue,
      },
      recentOrders,
      stockAttentionVariants: attentionList.slice(0, 15),
    };
  }
}

export const adminOverviewService = new AdminOverviewService();
