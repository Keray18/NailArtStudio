"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Percent,
  Search,
  Filter,
  RefreshCw,
  Edit,
  Tag,
  CheckCircle,
  AlertCircle,
  IndianRupee,
  HelpCircle,
} from "lucide-react";
import { adminService, VariantDiscountItemDTO } from "@/services/adminService";
import { formatINR } from "@/lib/money";

export default function AdminDiscountsPage() {
  const [items, setItems] = useState<VariantDiscountItemDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");

  // Edit modal
  const [editingItem, setEditingItem] = useState<VariantDiscountItemDTO | null>(null);
  const [regularPrice, setRegularPrice] = useState<number>(0);
  const [discountType, setDiscountType] = useState<"NONE" | "PERCENTAGE" | "FIXED_PRICE">("NONE");
  const [discountValue, setDiscountValue] = useState<number>(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const fetchDiscounts = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminService.listDiscounts();
      setItems(data);
    } catch (err: any) {
      setError(err?.message || "Failed to load pricing and discount data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDiscounts();
  }, []);

  const openEditModal = (item: VariantDiscountItemDTO) => {
    setEditingItem(item);
    setRegularPrice(item.pricing.regularPrice);
    setDiscountType(item.pricing.discountType || "NONE");
    setDiscountValue(item.pricing.discountValue || 0);
    setSaveError(null);
  };

  // Live preview calculation
  const previewEffectivePrice = React.useMemo(() => {
    if (discountType === "NONE" || !discountValue || discountValue <= 0) {
      return regularPrice;
    }
    if (discountType === "PERCENTAGE") {
      const pct = Math.min(99.99, Math.max(0.01, discountValue));
      return Math.round(regularPrice * (1 - pct / 100));
    }
    if (discountType === "FIXED_PRICE") {
      return Math.min(regularPrice - 1, Math.max(1, discountValue));
    }
    return regularPrice;
  }, [regularPrice, discountType, discountValue]);

  const previewDiscountPercent = React.useMemo(() => {
    if (discountType === "NONE" || previewEffectivePrice >= regularPrice) return 0;
    return Math.round(((regularPrice - previewEffectivePrice) / regularPrice) * 100);
  }, [regularPrice, previewEffectivePrice, discountType]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;

    if (discountType === "FIXED_PRICE" && discountValue >= regularPrice) {
      setSaveError(`Fixed sale price (₹${discountValue}) must be less than regular price (₹${regularPrice}).`);
      return;
    }

    if (discountType === "PERCENTAGE" && (discountValue <= 0 || discountValue >= 100)) {
      setSaveError("Percentage discount must be between 1% and 99%.");
      return;
    }

    setSaving(true);
    setSaveError(null);

    try {
      const payload = {
        regularPrice,
        discountType: discountType === "NONE" ? null : discountType,
        discountValue: discountType === "NONE" ? null : discountValue,
      };

      const updated = await adminService.updatePricing(editingItem.variantId, payload);
      setItems((prev) =>
        prev.map((i) => (i.variantId === updated.variantId ? updated : i))
      );
      setEditingItem(null);
    } catch (err: any) {
      setSaveError(err?.message || "Failed to update pricing.");
    } finally {
      setSaving(false);
    }
  };

  const filteredItems = items.filter((item) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return (
      item.productName.toLowerCase().includes(q) ||
      item.variantTitle.toLowerCase().includes(q) ||
      item.sku.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-neutral-800/80">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white font-serif">Pricing & Discounts</h1>
          <p className="text-xs text-neutral-400 mt-0.5">
            Configure percentage discounts or fixed sale prices per variant. Authoritatively calculated server-side.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchDiscounts}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs text-neutral-300 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Filter / Search Bar */}
      <div className="flex items-center justify-between gap-4 bg-neutral-900/60 p-3 rounded-xl border border-neutral-800">
        <div className="relative w-full sm:w-80">
          <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by SKU, product name..."
            className="w-full pl-9 pr-3 py-1.5 bg-neutral-950/80 border border-neutral-800 rounded-lg text-xs text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-amber-500/60"
          />
        </div>
        <div className="text-xs text-neutral-400">
          Active Sales: <strong className="text-amber-400">{items.filter((i) => i.pricing.hasDiscount).length}</strong> / {items.length} variants
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-300">
          {error}
        </div>
      )}

      {/* Pricing Table */}
      <div className="bg-neutral-900/90 border border-neutral-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-neutral-950/70 border-b border-neutral-800 text-[11px] uppercase tracking-wider text-neutral-400 font-mono">
              <tr>
                <th className="px-4 py-3">Variant / Product</th>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">Regular Price</th>
                <th className="px-4 py-3">Discount Mode</th>
                <th className="px-4 py-3">Customer Effective Price</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800/80">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-neutral-500">
                    <div className="inline-block w-5 h-5 border-2 border-amber-500/30 border-t-amber-500 rounded-full animate-spin mb-2" />
                    <div>Loading pricing matrix...</div>
                  </td>
                </tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-neutral-500">
                    No variants match the search filter.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => (
                  <tr key={item.variantId} className="hover:bg-neutral-800/30 transition">
                    {/* Product & Variant */}
                    <td className="px-4 py-3.5">
                      <div className="font-medium text-white">{item.productName}</div>
                      <div className="text-[11px] text-neutral-400 font-mono mt-0.5">
                        {item.variantTitle}
                      </div>
                    </td>

                    {/* SKU */}
                    <td className="px-4 py-3.5">
                      <span className="font-mono text-neutral-300 text-[11px]">{item.sku}</span>
                    </td>

                    {/* Regular Price */}
                    <td className="px-4 py-3.5">
                      <span className="font-semibold text-neutral-300">
                        {formatINR(item.pricing.regularPrice)}
                      </span>
                    </td>

                    {/* Discount Mode */}
                    <td className="px-4 py-3.5">
                      {item.pricing.hasDiscount ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase bg-amber-500/15 text-amber-300 border border-amber-500/30 inline-flex items-center gap-1">
                          <Percent className="w-2.5 h-2.5" />
                          {item.pricing.discountType === "PERCENTAGE"
                            ? `${item.pricing.discountValue}% OFF`
                            : `SALE ₹${item.pricing.discountValue}`}
                        </span>
                      ) : (
                        <span className="text-[11px] text-neutral-500">Regular (No Discount)</span>
                      )}
                    </td>

                    {/* Customer Price */}
                    <td className="px-4 py-3.5">
                      <div className="flex items-baseline gap-2">
                        <span className="font-bold text-sm text-emerald-400">
                          {formatINR(item.pricing.effectivePrice)}
                        </span>
                        {item.pricing.hasDiscount && (
                          <span className="text-[11px] text-neutral-500 line-through">
                            {formatINR(item.pricing.regularPrice)}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-3.5 text-right">
                      <button
                        onClick={() => openEditModal(item)}
                        className="px-2.5 py-1 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-medium inline-flex items-center gap-1 transition"
                      >
                        <Edit className="w-3 h-3" />
                        <span>Edit Pricing</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Pricing & Discount Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
              <h3 className="font-semibold text-sm text-white">Edit Variant Pricing & Discount</h3>
              <button onClick={() => setEditingItem(null)} className="text-neutral-400 hover:text-white">
                ✕
              </button>
            </div>

            <div className="p-3 rounded-lg bg-neutral-950 border border-neutral-800 text-xs space-y-0.5">
              <div className="font-medium text-white">{editingItem.productName}</div>
              <div className="text-neutral-400 font-mono text-[11px]">
                {editingItem.variantTitle} • SKU: {editingItem.sku}
              </div>
            </div>

            {saveError && (
              <div className="p-2.5 rounded bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
                {saveError}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4 text-xs">
              <div>
                <label className="block text-neutral-300 font-medium mb-1">
                  Regular Catalog Price (₹)
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={regularPrice}
                  onChange={(e) => setRegularPrice(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-white font-mono focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="block text-neutral-300 font-medium mb-1">
                  Discount Campaign Mode
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "NONE", label: "No Discount" },
                    { id: "PERCENTAGE", label: "Percentage %" },
                    { id: "FIXED_PRICE", label: "Sale Price ₹" },
                  ].map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setDiscountType(mode.id as any)}
                      className={`py-2 px-2 rounded-lg font-medium text-center border transition ${
                        discountType === mode.id
                          ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                          : "bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-white"
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>

              {discountType === "PERCENTAGE" && (
                <div>
                  <label className="block text-neutral-300 font-medium mb-1">
                    Discount Percentage (%)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="99"
                    required
                    value={discountValue}
                    onChange={(e) => setDiscountValue(Number(e.target.value))}
                    placeholder="e.g. 15 for 15% off"
                    className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-white font-mono focus:outline-none focus:border-amber-500"
                  />
                </div>
              )}

              {discountType === "FIXED_PRICE" && (
                <div>
                  <label className="block text-neutral-300 font-medium mb-1">
                    Fixed Customer Sale Price (₹)
                  </label>
                  <input
                    type="number"
                    min="1"
                    max={regularPrice - 1}
                    required
                    value={discountValue}
                    onChange={(e) => setDiscountValue(Number(e.target.value))}
                    placeholder={`Must be less than ₹${regularPrice}`}
                    className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-white font-mono focus:outline-none focus:border-amber-500"
                  />
                </div>
              )}

              {/* Live Preview Box */}
              <div className="p-3.5 rounded-xl bg-neutral-950 border border-neutral-800 space-y-1.5">
                <div className="text-[11px] text-neutral-400 uppercase tracking-wider font-mono">
                  Live Customer Pricing Preview
                </div>
                <div className="flex items-baseline justify-between pt-1">
                  <span className="text-neutral-400">Customer Pays:</span>
                  <div className="text-right">
                    <span className="text-lg font-bold text-emerald-400">
                      {formatINR(previewEffectivePrice)}
                    </span>
                    {previewEffectivePrice < regularPrice && (
                      <span className="text-xs text-neutral-500 line-through ml-2">
                        {formatINR(regularPrice)}
                      </span>
                    )}
                  </div>
                </div>
                {previewDiscountPercent > 0 && (
                  <div className="flex justify-between text-[11px] text-amber-400 pt-1 border-t border-neutral-900">
                    <span>Storefront Badge:</span>
                    <span className="font-semibold">{previewDiscountPercent}% OFF</span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-800">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-3 py-1.5 rounded-lg bg-neutral-800 text-neutral-300 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-neutral-950 font-semibold"
                >
                  {saving ? "Saving..." : "Save Pricing"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
