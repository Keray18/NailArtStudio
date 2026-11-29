"use client";

import React, { useEffect, useState, Suspense, useCallback } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, QrCode, Copy, Check, ArrowRight, Package, AlertCircle, PhoneCall, ExternalLink, FlaskConical, Clock, XCircle } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { BRAND_CONFIG } from "@/config/brand";
import { orderService, OrderDTO } from "@/services/orderService";
import { ORDER_STATUS_TEXT } from "@/lib/orderDisplay";
import { ApiClientError } from "@/services/apiClient";
import { formatINR } from "@/lib/money";


function OrderConfirmationContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const orderNumber = String(params?.orderNumber ?? "");
  const token = searchParams.get("token") || "";

  const [order, setOrder] = useState<OrderDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; retryable: boolean } | null>(null);
  const [utrInput, setUtrInput] = useState("");
  const [utrSubmitting, setUtrSubmitting] = useState(false);
  const [utrError, setUtrError] = useState<string | null>(null);
  const [copiedVpa, setCopiedVpa] = useState(false);

  const load = useCallback(() => {
    if (!orderNumber || !token) {
      setLoading(false);
      setError({ message: "This link is missing its order access key.", retryable: false });
      return;
    }
    setLoading(true);
    setError(null);
    orderService
      .getOrderByNumber(orderNumber, token)
      .then((data) => {
        setOrder(data);
        if (data.paymentReference) setUtrInput(data.paymentReference);
      })
      .catch((err: unknown) => {
        const e = err instanceof ApiClientError ? err : new ApiClientError("Unable to load order.");
        const retryable = e.statusCode >= 500 || ["NETWORK_ERROR", "TIMEOUT_ERROR"].includes(e.code);
        setError({
          message: retryable
            ? "We could not reach the store to load your order. Your order is safe; please try again in a moment."
            : "We could not find an order matching this link.",
          retryable,
        });
      })
      .finally(() => setLoading(false));
  }, [orderNumber, token]);

  useEffect(load, [load]);

  const handleCopyVpa = async (vpa: string) => {
    try {
      await navigator.clipboard.writeText(vpa);
      setCopiedVpa(true);
      setTimeout(() => setCopiedVpa(false), 2000);
    } catch {
      /* clipboard unavailable */
    }
  };

  const handleUtrSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const utr = utrInput.trim();
    if (!/^[A-Za-z0-9]{6,30}$/.test(utr)) {
      setUtrError("Enter the UTR / transaction reference exactly as shown in your UPI app (6–30 letters or digits).");
      return;
    }
    setUtrSubmitting(true);
    setUtrError(null);
    try {
      setOrder(await orderService.submitUtr(orderNumber, token, utr));
    } catch (err: unknown) {
      setUtrError(err instanceof ApiClientError ? err.message : "Failed to submit the reference. Please try again.");
    } finally {
      setUtrSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-3">
        <div className="w-8 h-8 border-2 border-rose border-t-transparent rounded-full animate-spin mx-auto" />
        <p className="text-sm text-espresso/70">Loading your order…</p>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center space-y-4" data-testid="order-load-error">
        <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6" />
        </div>
        <h1 className="font-serif text-2xl font-semibold text-espresso">{error?.retryable ? "Connection problem" : "Order Not Found"}</h1>
        <p className="text-sm text-espresso/70 leading-relaxed">{error?.message}</p>
        <div className="pt-2 flex gap-2 justify-center">
          {error?.retryable && <Button variant="outline" onClick={load}>Try again</Button>}
          <Link href="/shop"><Button variant="primary">Return to Store</Button></Link>
        </div>
      </div>
    );
  }

  const isPendingUpi = order.paymentMethod === "UPI_MANUAL" && order.status === "PENDING" && order.paymentStatus !== "PAID";
  const utrSubmitted = order.verificationStatus === "UTR_SUBMITTED";
  const closed = order.status === "CANCELLED" || order.status === "EXPIRED";

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-8" data-testid="order-confirmation">
      {order.isTestOrder && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 text-xs text-amber-900 flex items-start gap-2" data-testid="test-order-banner">
          <FlaskConical className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <p><strong>Test order.</strong> This order was placed in private test mode. Do not make a real payment.</p>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-blush p-6 sm:p-10 text-center shadow-card space-y-4">
        <div className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto ${closed ? "bg-red-50 text-red-600" : "bg-emerald-50 text-emerald-600"}`}>
          {closed ? <XCircle className="w-9 h-9" /> : <CheckCircle2 className="w-9 h-9" />}
        </div>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-espresso">
          {closed ? `Order ${ORDER_STATUS_TEXT[order.status].toLowerCase()}` : "Order received"}
        </h1>
        <p className="text-sm text-espresso/70 max-w-md mx-auto leading-relaxed">
          Thank you, <strong>{order.shippingAddress.fullName}</strong>.{" "}
          {order.status === "EXPIRED"
            ? "The payment window for this order closed and the items were released."
            : order.status === "CANCELLED"
            ? "This order has been cancelled."
            : "Keep this page bookmarked to check your order status."}
        </p>
        <div className="inline-flex flex-wrap items-center justify-center gap-2 bg-ivory-subtle px-4 py-2 rounded-lg border border-blush text-sm font-mono text-espresso font-semibold">
          <span>Order Number:</span>
          <span className="text-rose font-bold" data-testid="order-number">{order.orderNumber}</span>
        </div>
        <p className="text-xs text-espresso/70 flex items-center justify-center gap-1.5">
          <Clock className="w-3.5 h-3.5" />
          Status: <strong data-testid="order-status">{ORDER_STATUS_TEXT[order.status]}</strong>
          {order.paymentStatus === "PAID" && <span> · Payment received</span>}
        </p>
        {order.trackingNumber && (
          <p className="text-xs text-espresso/70">
            Courier: {order.courierPartner ?? "—"} · Tracking reference: <span className="font-mono">{order.trackingNumber}</span>
          </p>
        )}
      </div>

      {isPendingUpi && (
        <div className="bg-white rounded-2xl border border-blush p-6 sm:p-8 shadow-card space-y-6" data-testid="upi-section">
          <div className="flex items-center justify-between border-b border-blush/60 pb-3 gap-2">
            <div className="flex items-center gap-2">
              <QrCode className="w-5 h-5 text-rose" />
              <h2 className="font-serif text-xl font-semibold text-espresso">UPI payment</h2>
            </div>
            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-900">
              {utrSubmitted ? "Reference received · awaiting verification" : "Awaiting payment"}
            </span>
          </div>

          {order.paymentDetails ? (
            <div className="p-4 bg-ivory-subtle rounded-xl border border-blush/60 space-y-4" data-testid="upi-instructions">
              <p className="text-xs font-semibold text-espresso uppercase tracking-wider text-center">
                Scan QR or Pay exactly <span data-testid="upi-amount" className="text-rose text-sm font-bold">{formatINR(order.paymentDetails.amount)}</span>
              </p>

              {/* Verified UPI QR Display */}
              <div className="flex flex-col items-center justify-center p-3 bg-white rounded-xl border border-blush shadow-inner">
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(order.paymentDetails.upiUri)}`}
                  alt="UPI Payment QR Code"
                  className="w-48 h-48 object-contain rounded-lg p-1 bg-white"
                />
                <span className="text-[10.5px] text-espresso/60 mt-2 font-mono">
                  Scan with Google Pay, PhonePe, Paytm, BHIM or any UPI app
                </span>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between bg-white p-3 rounded-lg border border-blush gap-2 text-xs">
                <div className="min-w-0">
                  <span className="text-espresso/60 block text-[11px]">UPI ID</span>
                  <span className="font-mono font-bold text-sm text-espresso break-all" data-testid="upi-vpa">{order.paymentDetails.upiVpa}</span>
                  <span className="text-espresso/60 block text-[11px]">Payee: {order.paymentDetails.payeeName}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyVpa(order.paymentDetails!.upiVpa)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blush/50 hover:bg-blush text-espresso rounded font-semibold transition-colors self-start sm:self-center"
                >
                  {copiedVpa ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedVpa ? "Copied!" : "Copy UPI ID"}</span>
                </button>
              </div>
              <a
                href={order.paymentDetails.upiUri}
                data-testid="upi-link"
                className="inline-flex items-center gap-2 px-4 py-2 bg-espresso text-white rounded-lg text-xs font-semibold hover:bg-espresso-light transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open in a UPI app (on this phone)</span>
              </a>
              <p className="text-[11px] text-espresso/70 leading-relaxed">{order.paymentDetails.instructions}</p>
            </div>
          ) : (
            <p className="text-sm text-espresso/70" data-testid="upi-unavailable">
              UPI payment details are not available right now. Please wait for the studio to contact you before paying.
            </p>
          )}

          <form onSubmit={handleUtrSubmit} className="space-y-2">
            <label htmlFor="utr" className="block text-xs font-semibold uppercase tracking-wider text-espresso">
              {utrSubmitted ? "Update transaction reference (UTR)" : "After paying: transaction reference (UTR)"}
            </label>
            <div className="flex gap-2">
              <input
                id="utr"
                type="text"
                inputMode="text"
                autoComplete="off"
                maxLength={30}
                value={utrInput}
                onChange={(e) => setUtrInput(e.target.value.replace(/\s/g, ""))}
                className="flex-1 min-w-0 bg-ivory border border-blush rounded px-3 py-2 text-xs font-mono uppercase focus-ring"
              />
              <Button type="submit" variant="primary" size="sm" isLoading={utrSubmitting} data-testid="submit-utr">
                Submit
              </Button>
            </div>
            {utrSubmitted && (
              <p className="text-xs text-emerald-800" data-testid="utr-recorded">
                We recorded reference <strong className="font-mono">{order.paymentReference}</strong>. This is not yet a payment confirmation — the studio will verify it against its bank account.
              </p>
            )}
            {utrError && <p className="text-xs text-status-error font-medium" role="alert">{utrError}</p>}
          </form>
        </div>
      )}

      {order.paymentMethod === "COD" && !closed && (
        <div className="bg-white rounded-2xl border border-blush p-6 sm:p-8 shadow-card space-y-3">
          <div className="flex items-center gap-2 border-b border-blush/60 pb-3">
            <PhoneCall className="w-5 h-5 text-rose" />
            <h2 className="font-serif text-xl font-semibold text-espresso">Cash on Delivery</h2>
          </div>
          <p className="text-sm text-espresso/80 leading-relaxed">
            The studio will contact you on <strong>{order.shippingAddress.phone}</strong> to confirm your order before dispatch. Amount payable on delivery:{" "}
            <strong>{formatINR(order.totalAmount)}</strong>.
          </p>
        </div>
      )}

      <div className="bg-white rounded-xl border border-blush p-6 shadow-card space-y-6">
        <h2 className="font-serif text-xl font-semibold text-espresso border-b border-blush/60 pb-3 flex items-center gap-2">
          <Package className="w-5 h-5 text-rose" />
          <span>Order Details</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-espresso/80">
          <div>
            <p className="font-semibold uppercase tracking-wider text-espresso/50 mb-1">Contact</p>
            <p className="font-bold text-espresso text-sm">{order.shippingAddress.fullName}</p>
            <p>{order.shippingAddress.phone}</p>
          </div>
          <div>
            <p className="font-semibold uppercase tracking-wider text-espresso/50 mb-1">Delivery address</p>
            <p>{order.shippingAddress.addressLine1}</p>
            {order.shippingAddress.addressLine2 && <p>{order.shippingAddress.addressLine2}</p>}
            {order.shippingAddress.landmark && <p>Landmark: {order.shippingAddress.landmark}</p>}
            <p>
              {order.shippingAddress.city}, {order.shippingAddress.state} – {order.shippingAddress.postalCode}
            </p>
          </div>
        </div>

        {order.notes && (
          <div className="text-xs text-espresso/80">
            <p className="font-semibold uppercase tracking-wider text-espresso/50 mb-1">Your notes</p>
            <p data-testid="order-notes">{order.notes}</p>
          </div>
        )}

        <div className="border-t border-blush/60 pt-4 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-espresso/50 mb-2">Items Ordered</p>
          <div className="divide-y divide-blush/40">
            {order.items.map((item) => (
              <div key={item.id} className="py-2.5 flex justify-between items-center text-xs gap-3" data-testid="order-item">
                <div className="min-w-0">
                  <span className="font-semibold text-espresso" data-testid="order-item-name">{item.productName}</span>
                  <span className="text-espresso/60 block">
                    {item.variantTitle} • Qty: {item.quantity} • Unit: {formatINR(item.unitPrice)}
                  </span>
                </div>
                <span className="font-bold text-espresso">{formatINR(item.lineTotal)}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="border-t border-blush/60 pt-4 space-y-2 text-xs text-espresso/80">
          <div className="flex justify-between">
            <span>Merchandise Subtotal</span>
            <span className="font-semibold text-espresso" data-testid="order-subtotal">{formatINR(order.subtotal)}</span>
          </div>
          <div className="flex justify-between items-center">
            <div>
              <span>Delivery charges</span>
              <span className="block text-[10.5px] text-espresso/50">
                Parcel weight {order.totalWeightGrams} g (incl. {order.packagingWeightGrams} g packaging)
              </span>
            </div>
            <span className="font-semibold text-espresso" data-testid="order-delivery">{formatINR(order.deliveryCharge)}</span>
          </div>
          <div className="flex justify-between text-base font-bold text-espresso pt-2 border-t border-blush/40">
            <span>Total Amount</span>
            <span className="font-serif text-lg text-rose" data-testid="order-total">{formatINR(order.totalAmount)}</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Link href="/how-to-apply" className="block">
          <Button variant="outline" fullWidth size="md">Application &amp; Care Guide</Button>
        </Link>
        {BRAND_CONFIG.whatsappUrl ? (
          <a href={BRAND_CONFIG.whatsappUrl} target="_blank" rel="noopener noreferrer" className="block">
            <Button variant="secondary" fullWidth size="md">Message the studio on WhatsApp</Button>
          </a>
        ) : (
          <Link href="/contact" className="block">
            <Button variant="secondary" fullWidth size="md">Contact the studio</Button>
          </Link>
        )}
      </div>

      <div className="text-center pt-2">
        <Link href="/shop">
          <Button variant="primary" size="lg" className="gap-2">
            <span>Explore More Handcrafted Sets</span>
            <ArrowRight className="w-4 h-4" />
          </Button>
        </Link>
      </div>
    </div>
  );
}

export default function OrderConfirmationPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-espresso/50">Loading…</div>}>
      <OrderConfirmationContent />
    </Suspense>
  );
}
