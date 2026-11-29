"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle,
  Clock,
  Truck,
  XCircle,
  Copy,
  ExternalLink,
  Phone,
  Mail,
  MapPin,
  RefreshCw,
  AlertCircle,
  ShieldAlert,
} from "lucide-react";
import { adminService } from "@/services/adminService";
import { formatINR } from "@/lib/money";

export default function AdminOrderDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;

  const [order, setOrder] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Modals / Inputs
  const [showDispatchModal, setShowDispatchModal] = useState(false);
  const [courierPartner, setCourierPartner] = useState("");
  const [trackingNumber, setTrackingNumber] = useState("");
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState("");

  const fetchOrder = async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const data = await adminService.getOrder(id);
      setOrder(data);
      if (data.courierPartner) setCourierPartner(data.courierPartner);
      if (data.trackingNumber) setTrackingNumber(data.trackingNumber);
    } catch (err: any) {
      setError(err?.message || "Failed to load order details.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrder();
  }, [id]);

  const handleAction = async (action: string, payload?: any) => {
    if (!id) return;
    setActionLoading(true);
    setActionError(null);
    setActionSuccess(null);

    try {
      await adminService.performOrderAction(id, action, payload);
      setActionSuccess(`Action ${action} completed successfully.`);
      setShowDispatchModal(false);
      setShowCancelModal(false);
      await fetchOrder();
    } catch (err: any) {
      setActionError(err?.message || "Failed to execute action.");
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="py-16 text-center text-neutral-400">
        <div className="inline-block w-6 h-6 border-2 border-amber-500/30 border-t-amber-500 rounded-full animate-spin mb-3" />
        <div className="text-xs">Loading order file...</div>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="p-6 rounded-2xl bg-neutral-900 border border-neutral-800 text-center space-y-4">
        <AlertCircle className="w-8 h-8 text-red-400 mx-auto" />
        <h2 className="text-sm font-semibold text-neutral-100">Order Not Found</h2>
        <p className="text-xs text-neutral-400">{error || "The requested order could not be located."}</p>
        <Link
          href="/admin/orders"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs text-neutral-200"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Return to Orders</span>
        </Link>
      </div>
    );
  }

  const allowedActions: string[] = order.allowedActions || [];

  return (
    <div className="space-y-6">
      {/* Back button & Title */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-neutral-800/80">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/orders"
            className="p-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-white transition"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-bold tracking-tight text-white font-mono">{order.orderNumber}</h1>
              {order.isTestOrder && (
                <span className="px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  Test Order
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-400 mt-0.5">
              Placed on {new Date(order.createdAt).toLocaleString("en-IN")}
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          {allowedActions.includes("CONFIRM_PAYMENT") && (
            <button
              onClick={() => handleAction("CONFIRM_PAYMENT")}
              disabled={actionLoading}
              className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-neutral-950 text-xs font-semibold tracking-wide transition shadow-sm"
            >
              Confirm UPI Payment
            </button>
          )}

          {allowedActions.includes("MARK_SHIPPED") && (
            <button
              onClick={() => setShowDispatchModal(true)}
              disabled={actionLoading}
              className="px-3 py-1.5 rounded-lg bg-blue-500 hover:bg-blue-400 text-white text-xs font-semibold tracking-wide transition"
            >
              Mark Dispatched
            </button>
          )}

          {allowedActions.includes("MARK_DELIVERED") && (
            <button
              onClick={() => handleAction("MARK_DELIVERED")}
              disabled={actionLoading}
              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold tracking-wide transition"
            >
              Mark Delivered
            </button>
          )}

          {allowedActions.includes("CANCEL") && (
            <button
              onClick={() => setShowCancelModal(true)}
              disabled={actionLoading}
              className="px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-red-500/20 border border-neutral-700 hover:border-red-500/40 text-neutral-300 hover:text-red-300 text-xs font-medium transition"
            >
              Cancel Order
            </button>
          )}
        </div>
      </div>

      {actionError && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
          {actionError}
        </div>
      )}

      {actionSuccess && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
          {actionSuccess}
        </div>
      )}

      {/* Main Order Details Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column (Items & Pricing) - 8 cols */}
        <div className="lg:col-span-8 space-y-6">
          {/* Order Items */}
          <div className="bg-neutral-900/90 border border-neutral-800 rounded-2xl p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-neutral-100 mb-4 pb-2 border-b border-neutral-800">
              Ordered Merchandise ({order.items?.length || 0})
            </h2>

            <div className="divide-y divide-neutral-800/80">
              {order.items?.map((item: any) => (
                <div key={item.id} className="py-3 flex items-start justify-between gap-4">
                  <div>
                    <div className="text-xs font-medium text-white">{item.productName}</div>
                    <div className="text-[11px] text-neutral-400 font-mono mt-0.5">
                      {item.variantTitle} • SKU: {item.sku}
                    </div>
                    <div className="text-[10px] text-neutral-500 mt-0.5">
                      Weight: {item.weightGrams}g each • Qty: {item.quantity}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-semibold text-neutral-200">
                      {formatINR(item.lineTotal)}
                    </div>
                    <div className="text-[10px] text-neutral-500">
                      {formatINR(item.unitPrice)} each
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Financial Summary */}
            <div className="mt-4 pt-4 border-t border-neutral-800 space-y-2 text-xs">
              <div className="flex justify-between text-neutral-400">
                <span>Merchandise Subtotal</span>
                <span>{formatINR(order.subtotal)}</span>
              </div>
              <div className="flex justify-between text-neutral-400">
                <span>Delivery Charges ({order.totalWeightGrams}g parcel)</span>
                <span>{formatINR(order.deliveryCharge)}</span>
              </div>
              <div className="flex justify-between text-sm font-bold text-white pt-2 border-t border-neutral-800">
                <span>Total Amount Due</span>
                <span className="text-amber-400">{formatINR(order.totalAmount)}</span>
              </div>
            </div>
          </div>

          {/* Payment Details & Verification */}
          <div className="bg-neutral-900/90 border border-neutral-800 rounded-2xl p-5 shadow-sm space-y-3">
            <h2 className="text-sm font-semibold text-neutral-100 pb-2 border-b border-neutral-800">
              Payment & Verification
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-[11px] text-neutral-500 uppercase tracking-wider block">Payment Method</span>
                <span className="font-semibold text-neutral-200">{order.paymentMethod} (Manual UPI QR)</span>
              </div>
              <div>
                <span className="text-[11px] text-neutral-500 uppercase tracking-wider block">Payment Status</span>
                <span className="font-semibold text-amber-400">{order.paymentStatus}</span>
              </div>
              <div>
                <span className="text-[11px] text-neutral-500 uppercase tracking-wider block">Customer UTR Reference</span>
                {order.paymentReference ? (
                  <span className="font-mono text-xs font-bold text-amber-300 bg-neutral-950 px-2 py-0.5 rounded border border-neutral-800 inline-block mt-0.5">
                    {order.paymentReference}
                  </span>
                ) : (
                  <span className="text-neutral-500">Pending customer submission</span>
                )}
              </div>
              <div>
                <span className="text-[11px] text-neutral-500 uppercase tracking-wider block">Inventory State</span>
                <span className="font-semibold text-neutral-300">{order.inventoryState}</span>
              </div>
            </div>

            {order.paymentNotes && (
              <div className="mt-3 p-3 rounded-lg bg-neutral-950 border border-neutral-800 text-xs text-neutral-400">
                <span className="font-semibold text-neutral-300 block mb-1">Payment Verification Notes:</span>
                {order.paymentNotes}
              </div>
            )}
          </div>
        </div>

        {/* Right Column (Customer, Shipping, Logistics) - 4 cols */}
        <div className="lg:col-span-4 space-y-6">
          {/* Customer Profile */}
          <div className="bg-neutral-900/90 border border-neutral-800 rounded-2xl p-5 shadow-sm space-y-3">
            <h2 className="text-sm font-semibold text-neutral-100 pb-2 border-b border-neutral-800">
              Customer Details
            </h2>
            <div className="text-xs space-y-2">
              <div className="font-medium text-white">{order.customer?.fullName}</div>
              <div className="flex items-center gap-2 text-neutral-300">
                <Phone className="w-3.5 h-3.5 text-neutral-500" />
                <a href={`tel:${order.customer?.phone}`} className="hover:text-amber-400">
                  {order.customer?.phone}
                </a>
              </div>
              {order.customer?.email && (
                <div className="flex items-center gap-2 text-neutral-300">
                  <Mail className="w-3.5 h-3.5 text-neutral-500" />
                  <a href={`mailto:${order.customer?.email}`} className="hover:text-amber-400">
                    {order.customer?.email}
                  </a>
                </div>
              )}
            </div>
          </div>

          {/* Shipping Address */}
          <div className="bg-neutral-900/90 border border-neutral-800 rounded-2xl p-5 shadow-sm space-y-3">
            <h2 className="text-sm font-semibold text-neutral-100 pb-2 border-b border-neutral-800">
              Delivery Address
            </h2>
            <div className="text-xs text-neutral-300 space-y-1">
              <div>{order.shippingAddress?.addressLine1}</div>
              {order.shippingAddress?.addressLine2 && <div>{order.shippingAddress?.addressLine2}</div>}
              {order.shippingAddress?.landmark && (
                <div className="text-neutral-400 text-[11px]">Landmark: {order.shippingAddress?.landmark}</div>
              )}
              <div className="font-semibold text-neutral-100 pt-1">
                {order.shippingAddress?.city}, {order.shippingAddress?.state} — {order.shippingAddress?.postalCode}
              </div>
            </div>
          </div>

          {/* Courier & Tracking Details */}
          <div className="bg-neutral-900/90 border border-neutral-800 rounded-2xl p-5 shadow-sm space-y-3">
            <h2 className="text-sm font-semibold text-neutral-100 pb-2 border-b border-neutral-800">
              Logistics & Courier
            </h2>
            <div className="text-xs text-neutral-300 space-y-2">
              <div>
                <span className="text-[11px] text-neutral-500 block">Courier Partner:</span>
                <span className="font-medium text-neutral-200">
                  {order.courierPartner || "Not assigned yet"}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-neutral-500 block">Tracking Number / AWB:</span>
                {order.trackingNumber ? (
                  <span className="font-mono text-amber-300 font-semibold">{order.trackingNumber}</span>
                ) : (
                  <span className="text-neutral-500">Not assigned yet</span>
                )}
              </div>
              {order.status === "CONFIRMED" && (
                <button
                  onClick={() => setShowDispatchModal(true)}
                  className="w-full mt-2 py-1.5 px-3 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-xs text-neutral-200 font-medium"
                >
                  Assign Tracking
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Dispatch Modal */}
      {showDispatchModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-sm font-semibold text-white">Order Dispatch / Tracking Information</h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-neutral-400 mb-1">Courier Partner Name</label>
                <input
                  type="text"
                  value={courierPartner}
                  onChange={(e) => setCourierPartner(e.target.value)}
                  placeholder="e.g. DTDC, Delhivery, Blue Dart"
                  className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-neutral-100 focus:outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block text-neutral-400 mb-1">Tracking / AWB Number</label>
                <input
                  type="text"
                  value={trackingNumber}
                  onChange={(e) => setTrackingNumber(e.target.value)}
                  placeholder="e.g. D12345678"
                  className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-neutral-100 focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-800">
              <button
                onClick={() => setShowDispatchModal(false)}
                className="px-3 py-1.5 rounded-lg bg-neutral-800 text-xs text-neutral-300"
              >
                Cancel
              </button>
              <button
                onClick={() => handleAction("MARK_SHIPPED", { courierPartner, trackingNumber })}
                disabled={actionLoading}
                className="px-4 py-1.5 rounded-lg bg-blue-500 hover:bg-blue-400 text-white text-xs font-semibold"
              >
                {actionLoading ? "Saving..." : "Confirm Dispatch"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Modal */}
      {showCancelModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-sm font-semibold text-white">Cancel Order & Release Inventory</h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-neutral-400 mb-1">Cancellation Reason (required)</label>
                <textarea
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="e.g. Customer cancelled, invalid payment reference."
                  rows={3}
                  className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-neutral-100 focus:outline-none focus:border-amber-500"
                />
              </div>
              <p className="text-[11px] text-amber-400">
                This will cancel the order and immediately return all reserved quantities back to available stock.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-800">
              <button
                onClick={() => setShowCancelModal(false)}
                className="px-3 py-1.5 rounded-lg bg-neutral-800 text-xs text-neutral-300"
              >
                Close
              </button>
              <button
                onClick={() => handleAction("CANCEL", { cancellationReason: cancelReason })}
                disabled={actionLoading}
                className="px-4 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold"
              >
                {actionLoading ? "Cancelling..." : "Confirm Cancellation"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
