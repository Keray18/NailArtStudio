"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { useCart } from "@/hooks/useCart";
import { orderService, CheckoutPreviewDTO, CreateOrderPayload, PaymentMethod } from "@/services/orderService";
import { storeConfigService, StoreConfigDTO } from "@/services/storeConfigService";
import { describeDeliveryRule } from "@/services/deliveryService";
import { ApiClientError } from "@/services/apiClient";
import { browserCheckoutAttempts } from "@/lib/checkoutAttempt";
import { formatINR } from "@/lib/money";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { Lock, ArrowLeft, AlertCircle, QrCode, PhoneCall, FlaskConical, Loader2 } from "lucide-react";

interface FormData {
  fullName: string;
  phone: string;
  email: string;
  addressLine1: string;
  landmark: string;
  pincode: string;
  city: string;
  state: string;
  paymentMethod: PaymentMethod | null;
  notes: string;
}

type FormErrors = Partial<Record<keyof FormData, string>>;

const PAYMENT_LABELS: Record<PaymentMethod, { title: string; body: string; icon: React.ReactNode }> = {
  UPI_MANUAL: {
    title: "Manual UPI QR Payment",
    body: "Pay using any UPI app (Google Pay, PhonePe, Paytm, BHIM) by scanning our verified QR code. Submit your 12-digit UTR reference after payment. Your order is confirmed once payment is verified in our bank account.",
    icon: <QrCode className="w-4 h-4" />,
  },
  COD: {
    title: "Cash on Delivery (Unavailable)",
    body: "Cash on Delivery is currently disabled. We accept manual UPI QR payments.",
    icon: <PhoneCall className="w-4 h-4" />,
  },
};

export default function CheckoutPage() {
  const router = useRouter();
  const { items, clearCart } = useCart();
  const attempts = useRef(browserCheckoutAttempts());
  const submittingRef = useRef(false);
  const previewSeq = useRef(0);

  const [config, setConfig] = useState<StoreConfigDTO | null>(null);
  const [configError, setConfigError] = useState<string | null>(null);
  const [preview, setPreview] = useState<CheckoutPreviewDTO | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<{ code: string; message: string } | null>(null);
  const [formData, setFormData] = useState<FormData>({
    fullName: "",
    phone: "",
    email: "",
    addressLine1: "",
    landmark: "",
    pincode: "",
    city: "",
    state: "",
    paymentMethod: null,
    notes: "",
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const cartItems = useMemo(
    () => items.map((i) => ({ variantId: i.variant.id, quantity: i.quantity })),
    [items]
  );
  const validPincode = /^[1-9]\d{5}$/.test(formData.pincode) ? formData.pincode : undefined;

  // 1. Store configuration (which payment methods are genuinely available)
  const loadConfig = useCallback(() => {
    setConfigError(null);
    storeConfigService
      .get()
      .then((cfg) => {
        setConfig(cfg);
        setFormData((prev) => {
          if (prev.paymentMethod && cfg.paymentMethods[prev.paymentMethod]) return prev;
          const first = (["UPI_MANUAL", "COD"] as PaymentMethod[]).find((m) => cfg.paymentMethods[m]) ?? null;
          return { ...prev, paymentMethod: first };
        });
      })
      .catch(() => setConfigError("We could not reach the store right now. Please check your connection and try again."));
  }, []);

  useEffect(loadConfig, [loadConfig]);

  // 2. Authoritative preview: database prices, minimum-order verdict and delivery quote
  const refreshPreview = useCallback(() => {
    if (cartItems.length === 0) return;
    const seq = ++previewSeq.current;
    setPreviewLoading(true);
    orderService
      .previewCheckout(cartItems, validPincode)
      .then((p) => {
        if (seq !== previewSeq.current) return;
        setPreview(p);
        setPreviewError(null);
      })
      .catch((err: unknown) => {
        if (seq !== previewSeq.current) return;
        const e = err instanceof ApiClientError ? err : new ApiClientError("Unable to calculate totals.");
        setPreviewError({ code: e.code, message: e.message });
        // Keep merchandise figures if we had them, but never keep a stale delivery charge
        setPreview((prev) => (prev ? { ...prev, delivery: null, deliveryCharge: null, totalAmount: null } : prev));
      })
      .finally(() => {
        if (seq === previewSeq.current) setPreviewLoading(false);
      });
  }, [cartItems, validPincode]);

  useEffect(refreshPreview, [refreshPreview]);

  const validate = (): boolean => {
    const e: FormErrors = {};
    if (formData.fullName.trim().length < 2) e.fullName = "Full name is required";
    if (!/^[6-9]\d{9}$/.test(formData.phone)) e.phone = "Enter a valid 10-digit Indian mobile number";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) e.email = "Enter a valid email address";
    if (formData.addressLine1.trim().length < 3) e.addressLine1 = "House / building / street is required";
    if (!validPincode) e.pincode = "Enter a valid 6-digit pincode";
    if (formData.city.trim().length < 2) e.city = "City / town is required";
    if (formData.state.trim().length < 2) e.state = "State / union territory is required";
    if (!formData.paymentMethod) e.paymentMethod = "Choose a payment method";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const canSubmit =
    !!config?.orderingEnabled &&
    !!preview?.minimumMet &&
    preview.totalAmount !== null &&
    preview.deliveryCharge !== null &&
    !previewLoading &&
    !previewError &&
    !!formData.paymentMethod &&
    !isSubmitting;

  const handleSubmit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (submittingRef.current) return; // hard guard against double submission
    setServerError(null);

    if (!validate()) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    if (!canSubmit || !preview || preview.totalAmount === null || preview.deliveryCharge === null || !formData.paymentMethod) {
      setServerError("Delivery charges have not been calculated yet. Please check your pincode.");
      return;
    }

    const payload: Omit<CreateOrderPayload, "idempotencyKey"> = {
      customer: {
        fullName: formData.fullName.trim(),
        phone: formData.phone.trim(),
        email: formData.email.trim(),
      },
      shippingAddress: {
        addressLine1: formData.addressLine1.trim(),
        landmark: formData.landmark.trim() || undefined,
        city: formData.city.trim(),
        state: formData.state.trim(),
        postalCode: formData.pincode,
      },
      paymentMethod: formData.paymentMethod,
      items: cartItems,
      expectedTotals: {
        subtotal: preview.subtotal,
        deliveryCharge: preview.deliveryCharge,
        totalAmount: preview.totalAmount,
      },
      notes: formData.notes.trim() || undefined,
    };
    const idempotencyKey = attempts.current.keyFor(payload);

    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      const order = await orderService.createGuestOrder({ ...payload, idempotencyKey });
      attempts.current.complete();
      clearCart();
      router.replace(`/order-confirmation/${encodeURIComponent(order.orderNumber)}?token=${encodeURIComponent(order.orderAccessToken)}`);
      return; // keep the button disabled while navigating
    } catch (err: unknown) {
      const e = err instanceof ApiClientError ? err : new ApiClientError("Failed to place order.");
      if (e.code === "CHECKOUT_TOTALS_CHANGED") {
        setServerError(`${e.message} The summary has been updated.`);
        refreshPreview();
      } else if (["NETWORK_ERROR", "TIMEOUT_ERROR", "HTTP_ERROR"].includes(e.code) || e.statusCode >= 500) {
        setServerError(
          "We could not confirm your order because of a connection problem. It is safe to press “Place order” again — you will not be charged or ordered twice."
        );
      } else {
        setServerError(e.message);
        if (["INSUFFICIENT_STOCK", "PRODUCT_UNAVAILABLE", "VARIANT_NOT_FOUND"].includes(e.code)) refreshPreview();
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    submittingRef.current = false;
    setIsSubmitting(false);
  };

  if (items.length === 0) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center">
        <h1 className="font-serif text-2xl font-semibold text-espresso mb-2">Your Shopping Bag is Empty</h1>
        <p className="text-sm text-espresso/70 mb-6">Add handcrafted styles to your shopping bag before proceeding to checkout.</p>
        <Link href="/shop">
          <Button variant="primary">Browse Catalogue</Button>
        </Link>
      </div>
    );
  }

  // Unavailable items / unreachable store: nothing can be checked out until fixed
  const blockingPreviewError =
    previewError && ["VARIANT_NOT_FOUND", "PRODUCT_UNAVAILABLE"].includes(previewError.code) ? previewError : null;

  if (!preview && (previewLoading || !previewError) && !configError) {
    return (
      <div className="max-w-md mx-auto px-4 py-24 text-center text-sm text-espresso/70 flex items-center justify-center gap-2" data-testid="checkout-loading">
        <Loader2 className="w-4 h-4 animate-spin" /> Checking your bag…
      </div>
    );
  }

  if (configError || (!preview && previewError)) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center space-y-4" data-testid="checkout-unavailable">
        <AlertCircle className="w-8 h-8 text-status-error mx-auto" />
        <h1 className="font-serif text-2xl font-semibold text-espresso">Checkout unavailable</h1>
        <p className="text-sm text-espresso/70">{blockingPreviewError?.message ?? configError ?? previewError?.message}</p>
        <div className="flex gap-2 justify-center">
          <Button variant="outline" onClick={() => { loadConfig(); refreshPreview(); }}>Try again</Button>
          <Link href="/cart"><Button variant="primary">Return to bag</Button></Link>
        </div>
      </div>
    );
  }

  if (preview && !preview.minimumMet) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center space-y-4" data-testid="checkout-minimum-not-met">
        <div className="w-12 h-12 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6" />
        </div>
        <h1 className="font-serif text-2xl font-semibold text-espresso">Minimum Order Not Met</h1>
        <p className="text-sm text-espresso/70">
          The minimum merchandise order is <strong>{formatINR(preview.minOrderMerchandiseSubtotal)}</strong>. Your merchandise subtotal is{" "}
          <strong>{formatINR(preview.subtotal)}</strong>.
        </p>
        <p className="text-xs text-espresso/60">Delivery charges are calculated separately and do not count toward this minimum.</p>
        <div className="pt-2">
          <Link href="/shop">
            <Button variant="primary">Add {formatINR(preview.amountNeededForMinimum)} more to continue</Button>
          </Link>
        </div>
      </div>
    );
  }

  const enabledMethods = (["UPI_MANUAL", "COD"] as PaymentMethod[]).filter((m) => config?.paymentMethods[m]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      <div className="flex items-center justify-between pb-4 border-b border-blush/60">
        <Link href="/cart" className="inline-flex items-center gap-1.5 text-xs font-semibold text-espresso-muted hover:text-rose transition-colors">
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Return to Bag</span>
        </Link>
        <div className="flex items-center gap-1.5 text-xs font-semibold text-espresso">
          <Lock className="w-3.5 h-3.5 text-rose" />
          <span>Guest Checkout</span>
        </div>
      </div>

      {config?.isTestMode && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 text-xs text-amber-900 flex items-start gap-2" data-testid="test-mode-banner">
          <FlaskConical className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <p>
            <strong>Private test mode.</strong> Orders placed here are test orders: no goods will be shipped and no payment should be made.
          </p>
        </div>
      )}

      {config && !config.orderingEnabled && (
        <div className="bg-ivory-subtle border border-blush rounded-xl p-4 text-sm text-espresso" data-testid="ordering-closed">
          Online ordering is not open yet. You can still browse the catalogue.
        </div>
      )}

      {serverError && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-xs text-red-900 flex items-start gap-3" role="alert" data-testid="checkout-error">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <p className="leading-relaxed">{serverError}</p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-6">
          <form onSubmit={handleSubmit} className="space-y-6" noValidate>
            <div className="bg-white p-4 sm:p-6 rounded-xl border border-blush shadow-card space-y-4">
              <div className="flex items-center gap-2 border-b border-blush/40 pb-3">
                <span className="w-6 h-6 rounded-full bg-rose text-white text-xs font-bold flex items-center justify-center">1</span>
                <h2 className="font-serif text-lg font-semibold text-espresso">Contact Information (Guest)</h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="Full Name *"
                  name="fullName"
                  autoComplete="name"
                  value={formData.fullName}
                  error={errors.fullName}
                  onChange={(e) => setFormData((p) => ({ ...p, fullName: e.target.value }))}
                />
                <Input
                  label="Mobile Number *"
                  name="phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel-national"
                  placeholder="10-digit mobile number"
                  value={formData.phone}
                  error={errors.phone}
                  onChange={(e) => setFormData((p) => ({ ...p, phone: e.target.value.replace(/\D/g, "").slice(0, 10) }))}
                  helperText="Used by the studio to contact you about this order"
                />
                <div className="sm:col-span-2">
                  <Input
                    label="Email Address *"
                    name="email"
                    type="email"
                    autoComplete="email"
                    value={formData.email}
                    error={errors.email}
                    onChange={(e) => setFormData((p) => ({ ...p, email: e.target.value }))}
                  />
                </div>
              </div>
            </div>

            <div className="bg-white p-4 sm:p-6 rounded-xl border border-blush shadow-card space-y-4">
              <div className="flex items-center gap-2 border-b border-blush/40 pb-3">
                <span className="w-6 h-6 rounded-full bg-rose text-white text-xs font-bold flex items-center justify-center">2</span>
                <h2 className="font-serif text-lg font-semibold text-espresso">Delivery Address (India)</h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <Input
                    label="Flat / House No. / Building / Street *"
                    name="addressLine1"
                    autoComplete="address-line1"
                    value={formData.addressLine1}
                    error={errors.addressLine1}
                    onChange={(e) => setFormData((p) => ({ ...p, addressLine1: e.target.value }))}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    label="Landmark / Area (Optional)"
                    name="landmark"
                    value={formData.landmark}
                    onChange={(e) => setFormData((p) => ({ ...p, landmark: e.target.value }))}
                  />
                </div>
                <div className="space-y-1">
                  <Input
                    label="6-Digit Pincode *"
                    name="pincode"
                    inputMode="numeric"
                    autoComplete="postal-code"
                    value={formData.pincode}
                    error={errors.pincode || (validPincode && previewError ? previewError.message : undefined)}
                    onChange={(e) => setFormData((p) => ({ ...p, pincode: e.target.value.replace(/\D/g, "").slice(0, 6) }))}
                    helperText={
                      previewLoading && validPincode
                        ? "Calculating delivery charges…"
                        : preview?.delivery
                        ? `Delivery charges: ${formatINR(preview.delivery.deliveryCharge)}`
                        : "Delivery charges are calculated from your pincode"
                    }
                  />
                  {validPincode && previewError && (
                    <button
                      type="button"
                      onClick={refreshPreview}
                      className="text-xs text-rose font-semibold hover:underline flex items-center gap-1 mt-1"
                    >
                      <span>Retry calculating delivery charges</span>
                    </button>
                  )}
                </div>
                <Input
                  label="City / Town *"
                  name="city"
                  autoComplete="address-level2"
                  value={formData.city}
                  error={errors.city}
                  onChange={(e) => setFormData((p) => ({ ...p, city: e.target.value }))}
                />
                <div className="sm:col-span-2">
                  <Input
                    label="State / Union Territory *"
                    name="state"
                    autoComplete="address-level1"
                    value={formData.state}
                    error={errors.state}
                    onChange={(e) => setFormData((p) => ({ ...p, state: e.target.value }))}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    label="Order Notes (Optional)"
                    name="notes"
                    maxLength={500}
                    value={formData.notes}
                    onChange={(e) => setFormData((p) => ({ ...p, notes: e.target.value }))}
                  />
                </div>
              </div>
            </div>

            <div className="bg-white p-4 sm:p-6 rounded-xl border border-blush shadow-card space-y-4">
              <div className="flex items-center gap-2 border-b border-blush/40 pb-3">
                <span className="w-6 h-6 rounded-full bg-rose text-white text-xs font-bold flex items-center justify-center">3</span>
                <h2 className="font-serif text-lg font-semibold text-espresso">Payment Method</h2>
              </div>

              {enabledMethods.length === 0 ? (
                <p className="text-sm text-espresso/70" data-testid="no-payment-methods">
                  No payment method is available at the moment, so orders cannot be placed yet.
                </p>
              ) : (
                <div className="space-y-3" role="radiogroup" aria-label="Payment method">
                  {enabledMethods.map((m) => (
                    <button
                      key={m}
                      type="button"
                      role="radio"
                      aria-checked={formData.paymentMethod === m}
                      data-testid={`payment-${m}`}
                      onClick={() => setFormData((p) => ({ ...p, paymentMethod: m }))}
                      className={`w-full p-4 rounded-xl border text-left transition-all ${
                        formData.paymentMethod === m ? "border-rose bg-rose/5 ring-1 ring-rose" : "border-blush bg-white hover:border-blush-dark"
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-8 h-8 rounded-full bg-rose/10 text-rose flex items-center justify-center flex-shrink-0 mt-0.5">
                          {PAYMENT_LABELS[m].icon}
                        </div>
                        <div className="flex-1">
                          <span className="text-xs font-bold text-espresso block">{PAYMENT_LABELS[m].title}</span>
                          <p className="text-[11px] text-espresso/70 mt-1 leading-relaxed">{PAYMENT_LABELS[m].body}</p>
                        </div>
                      </div>
                    </button>
                  ))}
                  {errors.paymentMethod && <p className="text-xs text-status-error">{errors.paymentMethod}</p>}
                </div>
              )}

              <div className="pt-4">
                <Button type="submit" variant="primary" size="lg" fullWidth isLoading={isSubmitting} disabled={!canSubmit} data-testid="place-order">
                  {preview?.totalAmount !== null && preview?.totalAmount !== undefined
                    ? `Place Order • ${formatINR(preview.totalAmount)}`
                    : "Enter your pincode to see the total"}
                </Button>
              </div>
            </div>
          </form>
        </div>

        <div className="lg:col-span-5 bg-white p-4 sm:p-6 rounded-xl border border-blush shadow-card space-y-4 lg:sticky lg:top-28" data-testid="order-summary">
          <h2 className="font-serif text-lg font-semibold text-espresso border-b border-blush/60 pb-3 flex items-center justify-between">
            <span>Order Summary</span>
            <span className="text-xs font-normal text-espresso/60">
              {items.length} {items.length === 1 ? "Item" : "Items"}
            </span>
          </h2>

          <div className="divide-y divide-blush/40 max-h-72 overflow-y-auto pr-1">
            {items.map((item) => {
              const line = preview?.lines.find((l) => l.variantId === item.variant.id);
              return (
                <div key={item.id} className="py-2.5 flex items-center justify-between text-xs gap-3">
                  <div className="relative w-12 h-14 bg-ivory-subtle rounded overflow-hidden flex-shrink-0 border border-blush/40">
                    {item.product.images[0]?.url ? (
                      <Image src={item.product.images[0].url} alt={item.product.name} fill sizes="48px" className="object-cover" />
                    ) : null}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-espresso truncate">{line?.productName ?? item.product.name}</p>
                    <p className="text-[11px] text-espresso/50 truncate">{line?.variantTitle ?? item.variant.title}</p>
                    <p className="text-[11px] text-espresso/70">Qty: {item.quantity}</p>
                  </div>
                  <span className="font-bold text-espresso">{line ? formatINR(line.lineTotal) : "…"}</span>
                </div>
              );
            })}
          </div>

          <div className="space-y-2 text-xs text-espresso/80 border-t border-blush/60 pt-3">
            <div className="flex justify-between">
              <span>Merchandise Subtotal</span>
              <span className="font-semibold text-espresso" data-testid="summary-subtotal">{preview ? formatINR(preview.subtotal) : "…"}</span>
            </div>
            <div className="flex justify-between items-start">
              <div>
                <span>Delivery charges</span>
                {preview?.delivery && (
                  <span className="block text-[10px] text-espresso/50">
                    Parcel weight {preview.delivery.totalParcelWeightGrams} g (incl. {preview.delivery.packagingWeightGrams} g packaging) ·{" "}
                    {describeDeliveryRule(preview.delivery.ratePerKg, preview.delivery.billingMethod)}
                  </span>
                )}
              </div>
              <span className="font-semibold text-espresso" data-testid="summary-delivery">
                {preview?.deliveryCharge !== null && preview?.deliveryCharge !== undefined ? formatINR(preview.deliveryCharge) : "Enter pincode"}
              </span>
            </div>
            <div className="flex justify-between text-base font-bold text-espresso border-t border-blush/60 pt-3">
              <span>Total Amount</span>
              <span className="font-serif text-xl" data-testid="summary-total">
                {preview?.totalAmount !== null && preview?.totalAmount !== undefined ? formatINR(preview.totalAmount) : "—"}
              </span>
            </div>
          </div>
          <p className="text-[11px] text-espresso/60">
            Prices and delivery charges are confirmed by the store when you place the order.
          </p>
        </div>
      </div>
    </div>
  );
}
