"use client";

import React, { useEffect, useState } from "react";
import {
  Settings,
  QrCode,
  ShieldCheck,
  Lock,
  UploadCloud,
  CheckCircle,
  AlertCircle,
  IndianRupee,
  Truck,
  Phone,
  Mail,
  RefreshCw,
  ExternalLink,
  Info,
} from "lucide-react";
import { adminService, StoreSettingsDTO } from "@/services/adminService";
import { formatINR } from "@/lib/money";

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<StoreSettingsDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Editable store settings
  const [orderMode, setOrderMode] = useState("TEST");
  const [minOrder, setMinOrder] = useState(999);
  const [deliveryRate, setDeliveryRate] = useState(60);
  const [supportEmail, setSupportEmail] = useState("");
  const [supportPhone, setSupportPhone] = useState("");
  const [supportWhatsapp, setSupportWhatsapp] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);

  // QR upload state
  const [qrFile, setQrFile] = useState<File | null>(null);
  const [qrPreviewUrl, setQrPreviewUrl] = useState<string | null>(null);
  const [adminPasswordConfirm, setAdminPasswordConfirm] = useState("");
  const [uploadingQr, setUploadingQr] = useState(false);
  const [qrError, setQrError] = useState<string | null>(null);
  const [qrSuccess, setQrSuccess] = useState<string | null>(null);

  const fetchSettings = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminService.getSettings();
      setSettings(data);
      setOrderMode(data.orderMode);
      setMinOrder(data.minOrderMerchandiseSubtotal);
      setDeliveryRate(data.deliveryRatePerKg);
      setSupportEmail(data.supportEmail || "");
      setSupportPhone(data.supportPhone || "");
      setSupportWhatsapp(data.supportWhatsapp || "");
    } catch (err: any) {
      setError(err?.message || "Failed to load store settings.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setError(null);
    setSuccess(null);

    try {
      const updated = await adminService.updateSettings({
        orderMode,
        minOrderMerchandiseSubtotal: Number(minOrder),
        deliveryRatePerKg: Number(deliveryRate),
        supportEmail: supportEmail.trim() || null,
        supportPhone: supportPhone.trim() || null,
        supportWhatsapp: supportWhatsapp.trim() || null,
      });
      setSettings(updated);
      setSuccess("Store settings updated successfully.");
    } catch (err: any) {
      setError(err?.message || "Failed to update store settings.");
    } finally {
      setSavingSettings(false);
    }
  };

  const handleQrFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!["image/png", "image/jpeg"].includes(file.type)) {
      setQrError("Only PNG and JPEG QR images are supported for decoding.");
      return;
    }

    setQrFile(file);
    setQrError(null);
    setQrPreviewUrl(URL.createObjectURL(file));
  };

  const handleUploadQr = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qrFile) {
      setQrError("Please select a QR code image to upload.");
      return;
    }
    if (!adminPasswordConfirm) {
      setQrError("Password confirmation is required for payment QR updates.");
      return;
    }

    setUploadingQr(true);
    setQrError(null);
    setQrSuccess(null);

    try {
      const res = await adminService.uploadPaymentQr(qrFile, adminPasswordConfirm);
      setSettings(res.settings);
      setQrSuccess(
        `QR verified & saved! Decoded VPA: ${res.qrDetails.vpa} (${res.qrDetails.payeeName}). Version ${res.settings.paymentQrVersion}.`
      );
      setQrFile(null);
      setQrPreviewUrl(null);
      setAdminPasswordConfirm("");
    } catch (err: any) {
      setQrError(err?.message || "QR verification and update failed.");
    } finally {
      setUploadingQr(false);
    }
  };

  if (loading) {
    return (
      <div className="py-16 text-center text-neutral-400">
        <div className="inline-block w-6 h-6 border-2 border-amber-500/30 border-t-amber-500 rounded-full animate-spin mb-3" />
        <div className="text-xs">Loading store settings...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      {/* Top Header */}
      <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white font-serif">
            Store Settings & Payment QR
          </h1>
          <p className="text-xs text-neutral-400 mt-0.5">
            Configure studio operating mode, delivery rates, contact info and verified merchant UPI QR code.
          </p>
        </div>
        <button
          onClick={fetchSettings}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs text-neutral-300 transition"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {/* Merchant Payment QR Code Section */}
      <div className="bg-neutral-900/90 border border-amber-500/30 rounded-2xl p-6 shadow-sm space-y-6">
        <div className="flex items-start justify-between pb-3 border-b border-neutral-800">
          <div>
            <div className="flex items-center gap-2">
              <QrCode className="w-5 h-5 text-amber-400" />
              <h2 className="text-sm font-semibold text-white">Merchant UPI Payment QR Code</h2>
            </div>
            <p className="text-xs text-neutral-400 mt-0.5">
              The authoritative payment QR code shown to customers during guest checkout.
            </p>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20 font-bold">
            v{settings?.paymentQrVersion || 1}
          </span>
        </div>

        {/* Current Active QR Display */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          <div className="md:col-span-4 flex flex-col items-center p-4 bg-neutral-950 rounded-xl border border-neutral-800">
            {settings?.paymentQrImageUrl ? (
              <img
                src={settings.paymentQrImageUrl}
                alt="Studio Payment QR"
                className="w-44 h-44 object-contain rounded-lg bg-white p-2"
              />
            ) : (
              <div className="w-44 h-44 rounded-lg bg-neutral-900 border border-dashed border-neutral-700 flex flex-col items-center justify-center text-neutral-500 p-4 text-center">
                <QrCode className="w-8 h-8 mb-2 text-neutral-600" />
                <span className="text-[11px]">No QR code uploaded yet</span>
              </div>
            )}
            <span className="text-[10px] text-neutral-500 mt-2 font-mono">
              Last updated: {settings?.paymentQrUpdatedAt ? new Date(settings.paymentQrUpdatedAt).toLocaleString("en-IN") : "Never"}
            </span>
          </div>

          <div className="md:col-span-8 space-y-3 text-xs">
            <div className="p-3.5 rounded-xl bg-neutral-950 border border-neutral-800 space-y-2">
              <div className="text-[11px] font-mono text-neutral-400 uppercase tracking-wider">
                Decoded UPI Credentials
              </div>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <div>
                  <span className="text-neutral-500 block text-[10px]">Merchant VPA:</span>
                  <span className="font-mono text-amber-300 font-semibold">
                    {settings?.merchantUpiVpa || "Not configured"}
                  </span>
                </div>
                <div>
                  <span className="text-neutral-500 block text-[10px]">Payee Name:</span>
                  <span className="font-semibold text-white">
                    {settings?.merchantUpiName || "The Nail Lounge"}
                  </span>
                </div>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-300 text-[11px] leading-relaxed flex items-start gap-2">
              <Info className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
              <span>
                <strong>Immutable Order Snapshot Guarantee:</strong> When you upload a new QR code, active and historical orders retain the exact QR code snapshot and payload from when the customer checked out.
              </span>
            </div>
          </div>
        </div>

        {/* Upload New QR Code Form */}
        <form onSubmit={handleUploadQr} className="pt-4 border-t border-neutral-800 space-y-4 text-xs">
          <h3 className="font-semibold text-neutral-200">Upload New Verified UPI QR Code</h3>

          {qrError && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
              {qrError}
            </div>
          )}

          {qrSuccess && (
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs">
              {qrSuccess}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-neutral-300 font-medium mb-1">
                Select QR Image File (PNG / JPEG)
              </label>
              <div className="flex items-center gap-2">
                <label className="cursor-pointer px-3 py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-neutral-200 font-medium inline-flex items-center gap-2 transition w-full justify-center">
                  <UploadCloud className="w-4 h-4 text-amber-400" />
                  <span>{qrFile ? qrFile.name : "Choose QR Image"}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg"
                    onChange={handleQrFileSelect}
                    className="hidden"
                  />
                </label>
              </div>
              <p className="text-[10px] text-neutral-500 mt-1">
                Image is decoded by server on upload to verify genuine upi://pay format without a fixed amount.
              </p>
            </div>

            <div>
              <label className="block text-neutral-300 font-medium mb-1">
                Confirm Admin Password <span className="text-amber-400">*</span>
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="password"
                  required
                  value={adminPasswordConfirm}
                  onChange={(e) => setAdminPasswordConfirm(e.target.value)}
                  placeholder="Re-enter admin password"
                  className="w-full pl-9 pr-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-amber-500"
                />
              </div>
              <p className="text-[10px] text-neutral-500 mt-1">
                Mandatory security verification before updating payment recipient.
              </p>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={uploadingQr || !qrFile || !adminPasswordConfirm}
              className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-neutral-950 font-semibold text-xs transition disabled:opacity-50"
            >
              {uploadingQr ? "Verifying & Saving..." : "Verify & Activate QR"}
            </button>
          </div>
        </form>
      </div>

      {/* General Store Settings Form */}
      <form onSubmit={handleSaveSettings} className="bg-neutral-900/90 border border-neutral-800 rounded-2xl p-6 shadow-sm space-y-6 text-xs">
        <h2 className="text-sm font-semibold text-white pb-3 border-b border-neutral-800">
          Store Operations & Delivery Rules
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-neutral-300 font-medium mb-1">Store Ordering Mode</label>
            <select
              value={orderMode}
              onChange={(e) => setOrderMode(e.target.value)}
              className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-amber-500"
            >
              <option value="LIVE">LIVE (Accept Real Orders)</option>
              <option value="TEST">TEST (Test Simulation Only)</option>
              <option value="DISABLED">DISABLED (Ordering Closed)</option>
            </select>
            <p className="text-[10px] text-neutral-500 mt-1">Controls storefront checkout gate.</p>
          </div>

          <div>
            <label className="block text-neutral-300 font-medium mb-1">
              Minimum Merchandise Order (₹)
            </label>
            <input
              type="number"
              min="1"
              required
              value={minOrder}
              onChange={(e) => setMinOrder(Number(e.target.value))}
              className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-white font-mono focus:outline-none focus:border-amber-500"
            />
            <p className="text-[10px] text-neutral-500 mt-1">₹999 required for Abohar studio operations.</p>
          </div>

          <div>
            <label className="block text-neutral-300 font-medium mb-1">
              Delivery Charge Rate (₹ / kg)
            </label>
            <input
              type="number"
              min="1"
              required
              value={deliveryRate}
              onChange={(e) => setDeliveryRate(Number(e.target.value))}
              className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-white font-mono focus:outline-none focus:border-amber-500"
            />
            <p className="text-[10px] text-neutral-500 mt-1">₹60/kg ceiling billed on total parcel weight.</p>
          </div>
        </div>

        {/* Studio Support Details */}
        <div className="pt-4 border-t border-neutral-800 space-y-3">
          <h3 className="font-semibold text-neutral-200">Customer Support & Studio Contact</h3>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-neutral-400 mb-1">Support Email</label>
              <input
                type="email"
                value={supportEmail}
                onChange={(e) => setSupportEmail(e.target.value)}
                placeholder="support@thenaillounge.in"
                className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-neutral-400 mb-1">Support Phone</label>
              <input
                type="text"
                value={supportPhone}
                onChange={(e) => setSupportPhone(e.target.value)}
                placeholder="Studio phone number"
                className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-neutral-400 mb-1">Studio WhatsApp</label>
              <input
                type="text"
                value={supportWhatsapp}
                onChange={(e) => setSupportWhatsapp(e.target.value)}
                placeholder="WhatsApp contact number"
                className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>
        </div>

        <div className="flex justify-end pt-2 border-t border-neutral-800">
          <button
            type="submit"
            disabled={savingSettings}
            className="px-6 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-neutral-950 font-semibold text-xs transition"
          >
            {savingSettings ? "Saving Settings..." : "Save Store Settings"}
          </button>
        </div>
      </form>
    </div>
  );
}
