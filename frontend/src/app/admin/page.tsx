"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ShoppingBag,
  Clock,
  Truck,
  Package,
  AlertTriangle,
  XCircle,
  IndianRupee,
  ArrowUpRight,
  RefreshCw,
  PlusCircle,
  Layers,
  Settings,
  ShieldAlert,
} from "lucide-react";
import { adminService, AdminOverviewDTO } from "@/services/adminService";
import { formatINR } from "@/lib/money";

export default function AdminOverviewPage() {
  const [data, setData] = useState<AdminOverviewDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchOverview = async () => {
    setLoading(true);
    setError(null);
    try {
      const overview = await adminService.getOverview();
      setData(overview);
    } catch (err: any) {
      setError(err?.message || "Failed to load dashboard overview.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview();
  }, []);

  const getStatusBadge = (status: string, paymentStatus: string) => {
    if (paymentStatus === "PENDING_VERIFICATION") {
      return (
        <span className="px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase bg-amber-500/10 text-amber-400 border border-amber-500/20">
          Verify UTR
        </span>
      );
    }
    if (paymentStatus === "PAID") {
      return (
        <span className="px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
          Paid
        </span>
      );
    }
    if (status === "CANCELLED") {
      return (
        <span className="px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase bg-red-500/10 text-red-400 border border-red-500/20">
          Cancelled
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase bg-neutral-800 text-neutral-300">
        {status}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-neutral-800/80">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white font-serif">Studio Operations Overview</h1>
          <p className="text-xs text-neutral-400 mt-0.5">
            Real-time business performance, order queue and inventory alerts.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchOverview}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs text-neutral-300 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
          <Link
            href="/admin/products/new"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-neutral-950 text-xs font-semibold tracking-wide transition shadow-sm"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>New Product</span>
          </Link>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 flex items-center justify-between text-xs text-red-300">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-4 h-4 text-red-400" />
            <span>{error}</span>
          </div>
          <button onClick={fetchOverview} className="underline hover:text-white">
            Retry
          </button>
        </div>
      )}

      {/* Metrics Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Awaiting UTR Verification */}
        <Link
          href="/admin/orders?status=AWAITING_VERIFICATION"
          className="p-4 rounded-xl bg-neutral-900/90 border border-amber-500/30 hover:border-amber-500/50 transition group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-amber-400 uppercase tracking-wider">Awaiting Verification</span>
            <div className="w-7 h-7 rounded-lg bg-amber-500/10 flex items-center justify-center text-amber-400">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-white tracking-tight">
              {loading ? "..." : data?.metrics.paymentsAwaitingVerificationCount ?? 0}
            </span>
            <span className="text-[11px] text-amber-400/80">orders</span>
          </div>
          <div className="mt-1 flex items-center text-[11px] text-neutral-400 group-hover:text-amber-300 transition">
            <span>Verify customer UTR payments</span>
            <ArrowUpRight className="w-3 h-3 ml-0.5" />
          </div>
        </Link>

        {/* Awaiting Dispatch */}
        <Link
          href="/admin/orders?status=CONFIRMED"
          className="p-4 rounded-xl bg-neutral-900/90 border border-neutral-800 hover:border-neutral-700 transition group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-neutral-400 uppercase tracking-wider">Awaiting Dispatch</span>
            <div className="w-7 h-7 rounded-lg bg-blue-500/10 flex items-center justify-center text-blue-400">
              <Truck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-white tracking-tight">
              {loading ? "..." : data?.metrics.ordersAwaitingDispatchCount ?? 0}
            </span>
            <span className="text-[11px] text-neutral-400">orders</span>
          </div>
          <div className="mt-1 flex items-center text-[11px] text-neutral-400 group-hover:text-neutral-200 transition">
            <span>Ready for courier label</span>
            <ArrowUpRight className="w-3 h-3 ml-0.5" />
          </div>
        </Link>

        {/* Active Products */}
        <Link
          href="/admin/products"
          className="p-4 rounded-xl bg-neutral-900/90 border border-neutral-800 hover:border-neutral-700 transition group"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-neutral-400 uppercase tracking-wider">Active Catalogue</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-400">
              <Package className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-white tracking-tight">
              {loading ? "..." : data?.metrics.activeProductsCount ?? 0}
            </span>
            <span className="text-[11px] text-neutral-400">products</span>
          </div>
          <div className="mt-1 flex items-center text-[11px] text-neutral-400 group-hover:text-neutral-200 transition">
            <span>Manage listings & variants</span>
            <ArrowUpRight className="w-3 h-3 ml-0.5" />
          </div>
        </Link>

        {/* Verified Revenue */}
        <div className="p-4 rounded-xl bg-neutral-900/90 border border-neutral-800">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-neutral-400 uppercase tracking-wider">Verified Revenue</span>
            <div className="w-7 h-7 rounded-lg bg-amber-500/10 flex items-center justify-center text-amber-400">
              <IndianRupee className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-1">
            <span className="text-2xl font-bold text-white tracking-tight">
              {loading ? "..." : formatINR(data?.metrics.verifiedRevenue ?? 0)}
            </span>
          </div>
          <div className="mt-1 text-[11px] text-neutral-400">Confirmed bank deposits</div>
        </div>
      </div>

      {/* Stock Alerts Notice */}
      {data && (data.metrics.lowStockVariantsCount > 0 || data.metrics.outOfStockVariantsCount > 0) && (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/20 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 text-amber-300">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              <strong>Inventory Attention:</strong> {data.metrics.outOfStockVariantsCount} out of stock,{" "}
              {data.metrics.lowStockVariantsCount} low stock variant(s).
            </span>
          </div>
          <Link
            href="/admin/inventory"
            className="inline-flex items-center gap-1 font-semibold text-amber-400 hover:text-amber-300 underline underline-offset-4"
          >
            <span>Restock Inventory</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      {/* Two Column Layout: Recent Orders + Stock Attention */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Orders Queue (7 cols) */}
        <div className="lg:col-span-7 bg-neutral-900/90 border border-neutral-800 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between pb-3.5 border-b border-neutral-800">
            <div>
              <h2 className="text-sm font-semibold text-neutral-100">Recent Customer Orders</h2>
              <p className="text-[11px] text-neutral-400">Latest checkout submissions & status</p>
            </div>
            <Link
              href="/admin/orders"
              className="text-xs text-amber-400 hover:text-amber-300 font-medium inline-flex items-center gap-1"
            >
              <span>View All</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="mt-3 divide-y divide-neutral-800/80 overflow-x-auto">
            {!data || data.recentOrders.length === 0 ? (
              <div className="py-8 text-center text-xs text-neutral-500">No orders recorded yet.</div>
            ) : (
              data.recentOrders.map((order) => (
                <div key={order.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/admin/orders/${order.id}`}
                        className="text-xs font-mono font-medium text-amber-400 hover:underline"
                      >
                        {order.orderNumber}
                      </Link>
                      {getStatusBadge(order.status, order.paymentStatus)}
                    </div>
                    <div className="text-xs text-neutral-300 truncate mt-0.5">
                      {order.customerName} • <span className="text-neutral-500">{order.customerPhone}</span>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-semibold text-white">{formatINR(order.totalAmount)}</div>
                    <div className="text-[10px] text-neutral-500">
                      {new Date(order.createdAt).toLocaleDateString("en-IN", {
                        day: "numeric",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Stock Attention Queue (5 cols) */}
        <div className="lg:col-span-5 bg-neutral-900/90 border border-neutral-800 rounded-2xl p-5 shadow-sm">
          <div className="flex items-center justify-between pb-3.5 border-b border-neutral-800">
            <div>
              <h2 className="text-sm font-semibold text-neutral-100">Stock Attention List</h2>
              <p className="text-[11px] text-neutral-400">Variants requiring immediate restocking</p>
            </div>
            <Link
              href="/admin/inventory"
              className="text-xs text-amber-400 hover:text-amber-300 font-medium inline-flex items-center gap-1"
            >
              <span>Manage</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="mt-3 divide-y divide-neutral-800/80">
            {!data || data.stockAttentionVariants.length === 0 ? (
              <div className="py-8 text-center text-xs text-emerald-400">All inventory levels healthy.</div>
            ) : (
              data.stockAttentionVariants.slice(0, 6).map((variant) => (
                <div key={variant.variantId} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-neutral-200 truncate">{variant.productTitle}</div>
                    <div className="text-[10px] text-neutral-500 font-mono">
                      {variant.variantTitle} • SKU: {variant.sku}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`text-xs font-mono font-bold px-2 py-0.5 rounded ${
                        variant.availableToSell === 0
                          ? "bg-red-500/10 text-red-400 border border-red-500/20"
                          : "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                      }`}
                    >
                      {variant.availableToSell} ATS
                    </span>
                    <div className="text-[10px] text-neutral-500 mt-0.5">Phys: {variant.quantity}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
