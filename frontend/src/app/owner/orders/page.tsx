"use client";

import React, { useState, useEffect, useCallback } from "react";
import { orderService, OwnerOrderDTO, OwnerActionRequest, OwnerActionName } from "@/services/orderService";
import { ApiClientError } from "@/services/apiClient";
import { formatINR } from "@/lib/money";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Lock, RefreshCw, Phone, Mail, MapPin, FileText, LogOut, FlaskConical } from "lucide-react";

const ACTION_LABELS: Record<OwnerActionName, string> = {
  CONFIRM_PAYMENT: "Payment received in bank — confirm",
  ACCEPT_COD: "Accept COD order (deducts stock)",
  MARK_SHIPPED: "Mark dispatched",
  MARK_DELIVERED: "Mark delivered",
  CONFIRM_COD_COLLECTED: "Cash collected",
  UPDATE_TRACKING: "Save courier / tracking",
  CANCEL: "Cancel order",
};

interface Draft {
  courierPartner: string;
  trackingNumber: string;
  cancelReason: string;
  restock: boolean;
}

const emptyDraft: Draft = { courierPartner: "", trackingNumber: "", cancelReason: "", restock: false };

function badge(text: string, tone: "green" | "amber" | "red" | "blue" | "grey") {
  const tones = {
    green: "bg-emerald-100 text-emerald-800",
    amber: "bg-amber-100 text-amber-900",
    red: "bg-red-100 text-red-800",
    blue: "bg-blue-100 text-blue-900",
    grey: "bg-espresso/10 text-espresso",
  };
  return <span className={`text-[10px] uppercase tracking-wider font-bold px-2 py-0.5 rounded ${tones[tone]}`}>{text}</span>;
}

export default function OwnerOrdersPage() {
  // The owner secret lives only in this component's memory: never in storage, URLs or logs.
  const [secretInput, setSecretInput] = useState("");
  const [secret, setSecret] = useState<string | null>(null);
  const [orders, setOrders] = useState<OwnerOrderDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rowError, setRowError] = useState<Record<string, string>>({});
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});

  // Remove any owner credential persisted by earlier versions of this page
  useEffect(() => {
    try {
      sessionStorage.removeItem("tnl_owner_key");
      localStorage.removeItem("tnl_owner_key");
    } catch {
      /* ignore */
    }
  }, []);

  const loadOrders = useCallback(async (key: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await orderService.getOwnerOrders(key);
      setOrders(data);
      setSecret(key);
    } catch (err: unknown) {
      const e = err instanceof ApiClientError ? err : new ApiClientError("Failed to load orders.");
      setError(
        e.statusCode === 401
          ? "Incorrect owner key."
          : e.statusCode === 429
          ? "Too many failed attempts. Wait 15 minutes and try again."
          : e.statusCode === 503 && e.code === "OWNER_ACCESS_NOT_CONFIGURED"
          ? "Owner access has not been configured on the server."
          : `Could not load orders: ${e.message}`
      );
      if (e.statusCode === 401 || e.statusCode === 429) setSecret(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const key = secretInput.trim();
    setSecretInput("");
    if (key) void loadOrders(key);
  };

  const draftOf = (id: string) => drafts[id] ?? emptyDraft;
  const setDraft = (id: string, patch: Partial<Draft>) => setDrafts((p) => ({ ...p, [id]: { ...draftOf(id), ...patch } }));

  const runAction = async (o: OwnerOrderDTO, name: OwnerActionName) => {
    if (!secret) return;
    const d = draftOf(o.id);
    let action: OwnerActionRequest;
    switch (name) {
      case "MARK_SHIPPED":
      case "UPDATE_TRACKING":
        action = {
          action: name,
          ...(d.courierPartner.trim() ? { courierPartner: d.courierPartner.trim() } : {}),
          ...(d.trackingNumber.trim() ? { trackingNumber: d.trackingNumber.trim() } : {}),
        };
        break;
      case "CANCEL":
        if (d.cancelReason.trim().length < 3) {
          setRowError((p) => ({ ...p, [o.id]: "Enter a cancellation reason (at least 3 characters)." }));
          return;
        }
        action = {
          action: "CANCEL",
          reason: d.cancelReason.trim(),
          ...(o.inventoryState === "ALLOCATED" ? { restock: d.restock } : {}),
        };
        break;
      default:
        action = { action: name } as OwnerActionRequest;
    }

    setBusyId(o.id);
    setRowError((p) => ({ ...p, [o.id]: "" }));
    try {
      const updated = await orderService.applyOwnerAction(o.id, secret, action);
      setOrders((prev) => prev.map((x) => (x.id === o.id ? updated : x)));
      setDrafts((p) => ({ ...p, [o.id]: emptyDraft }));
    } catch (err: unknown) {
      const e = err instanceof ApiClientError ? err : new ApiClientError("Action failed.");
      setRowError((p) => ({ ...p, [o.id]: e.message }));
      if (e.statusCode === 401) setSecret(null);
      if (e.statusCode === 409) void loadOrders(secret);
    } finally {
      setBusyId(null);
    }
  };

  if (!secret) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 space-y-6">
        <div className="bg-white p-8 rounded-2xl border border-blush shadow-card space-y-5 text-center">
          <div className="w-12 h-12 rounded-full bg-espresso/10 text-espresso flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-serif text-2xl font-semibold text-espresso">Studio Owner Access</h1>
            <p className="text-xs text-espresso/60 mt-1">You will need to sign in again after closing or reloading this page.</p>
          </div>
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 text-left" role="alert" data-testid="owner-error">
              {error}
            </div>
          )}
          <form onSubmit={handleLogin} className="space-y-4 text-left">
            <Input
              label="Owner key"
              name="ownerKey"
              type="password"
              autoComplete="current-password"
              value={secretInput}
              onChange={(e) => setSecretInput(e.target.value)}
            />
            <Button type="submit" variant="primary" fullWidth isLoading={loading} data-testid="owner-signin">
              Sign in
            </Button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6" data-testid="owner-dashboard">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-blush/60">
        <div>
          <h1 className="font-serif text-3xl font-semibold text-espresso">Studio Orders</h1>
          <p className="text-xs text-espresso/60 mt-1">Verify UPI payments against your bank account, accept COD orders and manage dispatch.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => loadOrders(secret)} isLoading={loading} className="gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </Button>
          <Button variant="ghost" size="sm" onClick={() => { setSecret(null); setOrders([]); }} className="gap-1.5">
            <LogOut className="w-3.5 h-3.5" /> Sign out
          </Button>
        </div>
      </div>

      {error && <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700" role="alert">{error}</div>}

      {orders.length === 0 ? (
        <p className="text-sm text-espresso/60 text-center py-16">No orders yet.</p>
      ) : (
        <div className="space-y-4">
          {orders.map((o) => {
            const d = draftOf(o.id);
            const can = (a: OwnerActionName) => o.allowedActions.includes(a);
            const busy = busyId === o.id;
            return (
              <div key={o.id} className="bg-white rounded-xl border border-blush shadow-card p-4 sm:p-6 space-y-4" data-testid="owner-order" data-order-number={o.orderNumber}>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blush/40 pb-3">
                  <div>
                    <p className="font-mono font-bold text-espresso">{o.orderNumber}</p>
                    <p className="text-[11px] text-espresso/60">{new Date(o.createdAt).toLocaleString("en-IN")}</p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 items-center">
                    {o.isTestOrder && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-amber-200 text-amber-950">
                        <FlaskConical className="w-3 h-3" /> Test
                      </span>
                    )}
                    <span data-testid="owner-order-status">
                      {badge(`Order: ${o.status}`, o.status === "DELIVERED" ? "green" : o.status === "CANCELLED" || o.status === "EXPIRED" ? "red" : o.status === "PENDING" ? "amber" : "blue")}
                    </span>
                    {badge(`${o.paymentMethod === "UPI_MANUAL" ? "UPI" : "COD"}: ${o.paymentStatus}`, o.paymentStatus === "PAID" ? "green" : "amber")}
                    {badge(`Stock: ${o.inventoryState}`, "grey")}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-espresso/80">
                  <div className="space-y-1">
                    <p className="font-bold text-espresso text-sm">{o.customer.fullName}</p>
                    <p className="flex items-center gap-1.5"><Phone className="w-3.5 h-3.5" /><a href={`tel:${o.customer.phone}`} className="underline font-mono">{o.customer.phone}</a></p>
                    {o.customer.email && <p className="flex items-center gap-1.5 break-all"><Mail className="w-3.5 h-3.5 flex-shrink-0" />{o.customer.email}</p>}
                  </div>
                  <div className="space-y-0.5">
                    <p className="flex items-start gap-1.5"><MapPin className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
                      <span>
                        {o.shippingAddress.addressLine1}
                        {o.shippingAddress.addressLine2 && <>, {o.shippingAddress.addressLine2}</>}
                        {o.shippingAddress.landmark && <><br />Landmark: {o.shippingAddress.landmark}</>}
                        <br />{o.shippingAddress.city}, {o.shippingAddress.state} – {o.shippingAddress.postalCode}
                      </span>
                    </p>
                    {o.notes && <p className="flex items-start gap-1.5 pt-1"><FileText className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" /><span>Customer note: {o.notes}</span></p>}
                  </div>
                  <div className="space-y-1">
                    {o.paymentMethod === "UPI_MANUAL" && (
                      <p>
                        Customer-submitted UTR:{" "}
                        {o.paymentReference ? <strong className="font-mono" data-testid="owner-utr">{o.paymentReference}</strong> : <em>none yet</em>}
                        <span className="block text-[10px] text-espresso/50">A UTR is only a claim. Confirm only after you see the money in your bank.</span>
                      </p>
                    )}
                    {(o.courierPartner || o.trackingNumber) && (
                      <p>Courier: {o.courierPartner ?? "—"} · Tracking: <span className="font-mono">{o.trackingNumber ?? "—"}</span></p>
                    )}
                    {o.cancellationReason && <p>Reason: {o.cancellationReason}</p>}
                    {o.status === "PENDING" && o.expiresAt && <p>Reservation expires: {new Date(o.expiresAt).toLocaleString("en-IN")}</p>}
                  </div>
                </div>

                <div className="border-t border-blush/40 pt-3 text-xs">
                  {o.items.map((it) => (
                    <div key={it.id} className="flex justify-between py-0.5 gap-2">
                      <span><span className="font-medium text-espresso" data-testid="owner-item-name">{it.productName}</span> — {it.variantTitle} <span className="text-espresso/50">({it.sku}, {it.weightGrams} g)</span> × {it.quantity}</span>
                      <span>{formatINR(it.lineTotal)}</span>
                    </div>
                  ))}
                  <div className="flex flex-wrap justify-end gap-x-4 pt-2 text-espresso/80">
                    <span>Subtotal {formatINR(o.subtotal)}</span>
                    <span>Delivery charges {formatINR(o.deliveryCharge)} ({o.totalWeightGrams} g)</span>
                    <strong className="text-espresso">Total {formatINR(o.totalAmount)}</strong>
                  </div>
                </div>

                {o.allowedActions.length > 0 && (
                  <div className="border-t border-blush/40 pt-3 space-y-3">
                    {(can("MARK_SHIPPED") || can("UPDATE_TRACKING")) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <Input label="Courier name" name={`courier-${o.id}`} value={d.courierPartner} onChange={(e) => setDraft(o.id, { courierPartner: e.target.value })} />
                        <Input label="Tracking reference (if available)" name={`tracking-${o.id}`} value={d.trackingNumber} onChange={(e) => setDraft(o.id, { trackingNumber: e.target.value })} />
                      </div>
                    )}
                    {can("CANCEL") && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-end">
                        <Input label="Cancellation reason" name={`cancel-${o.id}`} value={d.cancelReason} onChange={(e) => setDraft(o.id, { cancelReason: e.target.value })} />
                        {o.inventoryState === "ALLOCATED" && (
                          <label className="flex items-center gap-2 text-xs text-espresso pb-2">
                            <input type="checkbox" checked={d.restock} onChange={(e) => setDraft(o.id, { restock: e.target.checked })} />
                            Goods are back on the shelf and resaleable (return to stock)
                          </label>
                        )}
                      </div>
                    )}
                    <div className="flex flex-wrap gap-2">
                      {o.allowedActions.map((a) => (
                        <Button
                          key={a}
                          size="sm"
                          variant={a === "CANCEL" ? "outline" : "primary"}
                          disabled={busy || (a === "UPDATE_TRACKING" && !d.courierPartner.trim() && !d.trackingNumber.trim())}
                          isLoading={busy}
                          onClick={() => runAction(o, a)}
                          data-testid={`action-${a}`}
                        >
                          {ACTION_LABELS[a]}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}
                {rowError[o.id] && <p className="text-xs text-status-error" role="alert">{rowError[o.id]}</p>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
