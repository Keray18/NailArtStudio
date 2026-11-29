"use client";

import React, { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import {
  ShoppingBag,
  Search,
  Filter,
  CheckCircle,
  Truck,
  XCircle,
  Clock,
  Phone,
  Mail,
  MapPin,
  ExternalLink,
  Copy,
  AlertTriangle,
  RefreshCw,
  Eye,
} from "lucide-react";
import { adminService } from "@/services/adminService";
import { formatINR } from "@/lib/money";

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedStatusTab, setSelectedStatusTab] = useState<string>("ALL");
  const [actionModalOrder, setActionModalOrder] = useState<any | null>(null);
  const [actionType, setActionType] = useState<string | null>(null);
  const [courierPartner, setCourierPartner] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fetchOrders = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminService.listOrders();
      setOrders(data);
    } catch (err: any) {
      setError(err?.message || "Failed to load orders.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      // Tab filter
      if (selectedStatusTab === "VERIFY_PAYMENT") {
        if (order.paymentStatus !== "PENDING_VERIFICATION") return false;
      } else if (selectedStatusTab === "AWAITING_DISPATCH") {
        if (!["CONFIRMED", "PROCESSING"].includes(order.status)) return false;
      } else if (selectedStatusTab === "SHIPPED") {
        if (order.status !== "SHIPPED") return false;
      } else if (selectedStatusTab === "DELIVERED") {
        if (order.status !== "DELIVERED") return false;
      } else if (selectedStatusTab === "CANCELLED") {
        if (order.status !== "CANCELLED") return false;
      }

      // Search filter
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchesNumber = order.orderNumber?.toLowerCase().includes(q);
        const matchesName = order.customer?.fullName?.toLowerCase().includes(q);
        const matchesPhone = order.customer?.phone?.includes(q);
        const matchesRef = order.paymentReference?.toLowerCase().includes(q);
        return matchesNumber || matchesName || matchesPhone || matchesRef;
      }

      return true;
    });
  }, [orders, selectedStatusTab, searchTerm]);

  const executeAction = async () => {
    if (!actionModalOrder || !actionType) return;
    setActionLoading(true);
    setActionError(null);

    try {
      const payload: any = {};
      if (actionType === "MARK_SHIPPED" || actionType === "UPDATE_TRACKING") {
        if (!courierPartner.trim() || !trackingNumber.trim()) {
          setActionError("Courier partner and tracking number are required.");
          setActionLoading(false);
          return;
        }
        payload.courierPartner = courierPartner.trim();
        payload.trackingNumber = trackingNumber.trim();
      } else if (actionType === "CANCEL") {
        if (!cancelReason.trim()) {
          setActionError("A cancellation reason is required.");
          setActionLoading(false);
          return;
        }
        payload.cancellationReason = cancelReason.trim();
      }

      await adminService.performOrderAction(actionModalOrder.id, actionType, payload);
      setActionModalOrder(null);
      setActionType(null);
      setCourierPartner("");
      setTrackingNumber("");
      setCancelReason("");
      await fetchOrders();
    } catch (err: any) {
      setActionError(err?.message || "Action failed.");
    } finally {
      setActionLoading(false);
    }
  };

  const getStatusBadge = (order: any) => {
    if (order.status === "CANCELLED") {
      return (
        <span className="px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase bg-red-500/10 text-red-400 border border-red-500/20">
          Cancelled
        </span>
      );
    }
    if (order.paymentStatus === "PENDING_VERIFICATION") {
      return (
        <span className="px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase bg-amber-500/15 text-amber-300 border border-amber-500/30">
          Verify UTR ({order.paymentReference || "Claimed"})
        </span>
      );
    }
    if (order.status === "DELIVERED") {
      return (
        <span className="px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
          Delivered
        </span>
      );
    }
    if (order.status === "SHIPPED") {
      return (
        <span className="px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase bg-blue-500/10 text-blue-400 border border-blue-500/20">
          Dispatched ({order.courierPartner || "Shipped"})
        </span>
      );
    }
    if (order.paymentStatus === "PAID") {
      return (
        <span className="px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
          Payment Confirmed
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase bg-neutral-800 text-neutral-300">
        {order.status}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-neutral-800/80">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white font-serif">Order Lifecycle Management</h1>
          <p className="text-xs text-neutral-400 mt-0.5">
            Verify manual UPI payments, manage dispatch status, and process deliveries.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchOrders}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs text-neutral-300 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Tabs and Search Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-neutral-900/60 p-3 rounded-xl border border-neutral-800">
        {/* Filter Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto pb-1 md:pb-0">
          {[
            { id: "ALL", label: "All Orders" },
            { id: "VERIFY_PAYMENT", label: "Verification Required" },
            { id: "AWAITING_DISPATCH", label: "Awaiting Dispatch" },
            { id: "SHIPPED", label: "Dispatched" },
            { id: "DELIVERED", label: "Delivered" },
            { id: "CANCELLED", label: "Cancelled" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSelectedStatusTab(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition ${
                selectedStatusTab === tab.id
                  ? "bg-amber-500/20 text-amber-300 border border-amber-500/30 font-semibold"
                  : "text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800/50"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="relative w-full md:w-72">
          <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by order #, phone, UTR..."
            className="w-full pl-9 pr-3 py-1.5 bg-neutral-950/80 border border-neutral-800 rounded-lg text-xs text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-amber-500/60 focus:ring-1 focus:ring-amber-500/60"
          />
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-300 flex items-center justify-between">
          <span>{error}</span>
          <button onClick={fetchOrders} className="underline hover:text-white">
            Retry
          </button>
        </div>
      )}

      {/* Orders List */}
      <div className="bg-neutral-900/90 border border-neutral-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-neutral-950/70 border-b border-neutral-800 text-[11px] uppercase tracking-wider text-neutral-400 font-mono">
              <tr>
                <th className="px-4 py-3">Order Ref</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Payment & UTR</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800/80">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-neutral-500">
                    <div className="inline-block w-5 h-5 border-2 border-amber-500/30 border-t-amber-500 rounded-full animate-spin mb-2" />
                    <div>Loading order registry...</div>
                  </td>
                </tr>
              ) : filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-neutral-500">
                    No orders match your filter criteria.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-neutral-800/30 transition">
                    {/* Order Ref & Date */}
                    <td className="px-4 py-3.5">
                      <Link
                        href={`/admin/orders/${order.id}`}
                        className="font-mono font-semibold text-amber-400 hover:underline block"
                      >
                        {order.orderNumber}
                      </Link>
                      <span className="text-[10px] text-neutral-500 block mt-0.5">
                        {new Date(order.createdAt).toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </td>

                    {/* Customer Info */}
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-neutral-200">{order.customer?.fullName || "Guest Customer"}</div>
                      <div className="text-[11px] text-neutral-400 flex items-center gap-1 mt-0.5">
                        <Phone className="w-3 h-3 text-neutral-500" />
                        <span>{order.customer?.phone}</span>
                      </div>
                    </td>

                    {/* Payment & UTR */}
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-neutral-300 text-[11px]">
                          {order.paymentMethod}
                        </span>
                      </div>
                      {order.paymentReference ? (
                        <div className="mt-1 flex items-center gap-1 text-[11px] font-mono bg-neutral-950 px-2 py-0.5 rounded border border-neutral-800 w-fit">
                          <span className="text-amber-400 font-semibold">{order.paymentReference}</span>
                          <button
                            onClick={() => handleCopy(order.paymentReference, order.id)}
                            className="text-neutral-500 hover:text-white"
                            title="Copy UTR"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                          {copiedId === order.id && (
                            <span className="text-[9px] text-emerald-400">Copied!</span>
                          )}
                        </div>
                      ) : (
                        <span className="text-[10px] text-neutral-500 mt-0.5 block">No UTR submitted</span>
                      )}
                    </td>

                    {/* Status Badge */}
                    <td className="px-4 py-3.5">{getStatusBadge(order)}</td>

                    {/* Amount */}
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-neutral-100">{formatINR(order.totalAmount)}</div>
                      <div className="text-[10px] text-neutral-500">
                        {order.items?.length || 0} items • {order.totalWeightGrams || 0}g
                      </div>
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-3.5 text-right space-x-1.5">
                      <Link
                        href={`/admin/orders/${order.id}`}
                        className="px-2.5 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-300 text-xs font-medium inline-flex items-center gap-1 transition"
                      >
                        <Eye className="w-3 h-3" />
                        <span>Details</span>
                      </Link>

                      {order.allowedActions?.includes("CONFIRM_PAYMENT") && (
                        <button
                          onClick={() => {
                            setActionModalOrder(order);
                            setActionType("CONFIRM_PAYMENT");
                          }}
                          className="px-2.5 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-xs font-medium transition"
                        >
                          Confirm Paid
                        </button>
                      )}

                      {order.allowedActions?.includes("MARK_SHIPPED") && (
                        <button
                          onClick={() => {
                            setActionModalOrder(order);
                            setActionType("MARK_SHIPPED");
                          }}
                          className="px-2.5 py-1 rounded bg-blue-500/20 hover:bg-blue-500/30 border border-blue-500/40 text-blue-300 text-xs font-medium transition"
                        >
                          Dispatch
                        </button>
                      )}

                      {order.allowedActions?.includes("MARK_DELIVERED") && (
                        <button
                          onClick={() => {
                            setActionModalOrder(order);
                            setActionType("MARK_DELIVERED");
                          }}
                          className="px-2.5 py-1 rounded bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-xs font-medium transition"
                        >
                          Mark Delivered
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Action Modal */}
      {actionModalOrder && actionType && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
              <h3 className="font-semibold text-sm text-neutral-100">
                {actionType === "CONFIRM_PAYMENT" && "Confirm UPI Payment Received"}
                {actionType === "MARK_SHIPPED" && "Mark Order as Dispatched"}
                {actionType === "MARK_DELIVERED" && "Confirm Order Delivered"}
                {actionType === "CANCEL" && "Cancel Order & Release Stock"}
              </h3>
              <button
                onClick={() => setActionModalOrder(null)}
                className="text-neutral-400 hover:text-white"
              >
                ✕
              </button>
            </div>

            <div className="text-xs text-neutral-300 space-y-2">
              <div className="p-3 rounded-lg bg-neutral-950 border border-neutral-800 space-y-1">
                <div>
                  Order: <strong className="font-mono text-amber-400">{actionModalOrder.orderNumber}</strong>
                </div>
                <div>
                  Customer: <strong>{actionModalOrder.customer?.fullName}</strong> ({actionModalOrder.customer?.phone})
                </div>
                <div>
                  Total: <strong>{formatINR(actionModalOrder.totalAmount)}</strong>
                </div>
                {actionModalOrder.paymentReference && (
                  <div>
                    Customer UTR: <strong className="font-mono text-amber-300">{actionModalOrder.paymentReference}</strong>
                  </div>
                )}
              </div>

              {actionError && (
                <div className="p-2.5 rounded bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
                  {actionError}
                </div>
              )}

              {actionType === "CONFIRM_PAYMENT" && (
                <p className="text-neutral-400 text-xs">
                  Please verify that ₹{actionModalOrder.totalAmount} has been credited to your studio bank account before confirming.
                  Confirming payment transitions status to <strong>CONFIRMED</strong> and permanently deducts physical inventory.
                </p>
              )}

              {actionType === "MARK_SHIPPED" && (
                <div className="space-y-3 pt-2">
                  <div>
                    <label className="block text-xs font-medium text-neutral-300 mb-1">
                      Courier Partner Name
                    </label>
                    <input
                      type="text"
                      value={courierPartner}
                      onChange={(e) => setCourierPartner(e.target.value)}
                      placeholder="e.g. Delhivery, DTDC, Blue Dart, Speed Post"
                      className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-xs text-neutral-100 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-neutral-300 mb-1">
                      Tracking / AWB Number
                    </label>
                    <input
                      type="text"
                      value={trackingNumber}
                      onChange={(e) => setTrackingNumber(e.target.value)}
                      placeholder="e.g. DEL123456789IN"
                      className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-xs text-neutral-100 focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>
              )}

              {actionType === "MARK_DELIVERED" && (
                <p className="text-neutral-400 text-xs">
                  Confirming this order as delivered marks the order fulfillment complete.
                </p>
              )}

              {actionType === "CANCEL" && (
                <div className="space-y-2 pt-2">
                  <label className="block text-xs font-medium text-neutral-300">
                    Reason for Cancellation (required)
                  </label>
                  <textarea
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="e.g. Customer requested cancellation, payment not received within window."
                    rows={3}
                    className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-xs text-neutral-100 focus:outline-none focus:border-amber-500"
                  />
                  <p className="text-[11px] text-amber-400">
                    Cancelling an unpaid order will immediately release any reserved stock back to ATS.
                  </p>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-800">
              <button
                onClick={() => setActionModalOrder(null)}
                className="px-3 py-1.5 rounded-lg bg-neutral-800 text-xs text-neutral-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                onClick={executeAction}
                disabled={actionLoading}
                className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-neutral-950 text-xs font-semibold tracking-wide"
              >
                {actionLoading ? "Processing..." : "Confirm Action"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
