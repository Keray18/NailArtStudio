"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Layers,
  Search,
  Filter,
  RefreshCw,
  AlertTriangle,
  History,
  Sliders,
  CheckCircle,
  XCircle,
  ArrowRight,
} from "lucide-react";
import { adminService, InventoryItemDTO, InventoryAdjustmentDTO } from "@/services/adminService";

export default function AdminInventoryPage() {
  const [items, setItems] = useState<InventoryItemDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterMode, setFilterMode] = useState<"ALL" | "LOW_STOCK" | "OUT_OF_STOCK">("ALL");

  // Adjustment modal state
  const [adjustingItem, setAdjustingItem] = useState<InventoryItemDTO | null>(null);
  const [newPhysicalStock, setNewPhysicalStock] = useState<number>(0);
  const [adjustmentReason, setAdjustmentReason] = useState("");
  const [adjustLoading, setAdjustLoading] = useState(false);
  const [adjustError, setAdjustError] = useState<string | null>(null);
  const [adjustSuccess, setAdjustSuccess] = useState<string | null>(null);

  // History modal state
  const [historyVariant, setHistoryVariant] = useState<InventoryItemDTO | null>(null);
  const [historyItems, setHistoryItems] = useState<InventoryAdjustmentDTO[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const fetchInventory = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminService.listInventory();
      setItems(data);
    } catch (err: any) {
      setError(err?.message || "Failed to load inventory.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInventory();
  }, []);

  const openAdjustModal = (item: InventoryItemDTO) => {
    setAdjustingItem(item);
    setNewPhysicalStock(item.physicalStock);
    setAdjustmentReason("");
    setAdjustError(null);
    setAdjustSuccess(null);
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustingItem) return;

    if (!adjustmentReason.trim()) {
      setAdjustError("An adjustment reason is mandatory for audit logging.");
      return;
    }

    if (newPhysicalStock < adjustingItem.reservedStock) {
      setAdjustError(
        `Physical stock cannot be set below active pending reservations (${adjustingItem.reservedStock} units).`
      );
      return;
    }

    setAdjustLoading(true);
    setAdjustError(null);

    try {
      const updated = await adminService.adjustStock(
        adjustingItem.variantId,
        newPhysicalStock,
        adjustmentReason.trim()
      );
      setItems((prev) =>
        prev.map((i) => (i.variantId === updated.variantId ? updated : i))
      );
      setAdjustSuccess(`Stock for ${adjustingItem.sku} adjusted to ${updated.physicalStock} units.`);
      setTimeout(() => {
        setAdjustingItem(null);
      }, 1000);
    } catch (err: any) {
      setAdjustError(err?.message || "Failed to adjust inventory.");
    } finally {
      setAdjustLoading(false);
    }
  };

  const openHistoryModal = async (item: InventoryItemDTO) => {
    setHistoryVariant(item);
    setHistoryLoading(true);
    try {
      const adjustments = await adminService.getInventoryHistory(item.variantId);
      setHistoryItems(adjustments);
    } catch {
      setHistoryItems([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  const filteredItems = items.filter((item) => {
    if (filterMode === "OUT_OF_STOCK" && item.availableToSell > 0) return false;
    if (filterMode === "LOW_STOCK" && item.status !== "LOW_STOCK") return false;

    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase();
      return (
        item.productName.toLowerCase().includes(q) ||
        item.variantTitle.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-neutral-800/80">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white font-serif">Inventory & Physical Stock</h1>
          <p className="text-xs text-neutral-400 mt-0.5">
            Physical on-hand inventory, active order reservations, and available-to-sell (ATS) quantities.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchInventory}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-xs text-neutral-300 transition"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-neutral-900/60 p-3 rounded-xl border border-neutral-800">
        <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
          {[
            { id: "ALL", label: "All Items" },
            { id: "LOW_STOCK", label: "Low Stock" },
            { id: "OUT_OF_STOCK", label: "Out of Stock" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilterMode(tab.id as any)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition ${
                filterMode === tab.id
                  ? "bg-amber-500/20 text-amber-300 border border-amber-500/30 font-semibold"
                  : "text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800/50"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by SKU, product name..."
            className="w-full pl-9 pr-3 py-1.5 bg-neutral-950/80 border border-neutral-800 rounded-lg text-xs text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-amber-500/60"
          />
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-300">
          {error}
        </div>
      )}

      {/* Inventory Table */}
      <div className="bg-neutral-900/90 border border-neutral-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-neutral-950/70 border-b border-neutral-800 text-[11px] uppercase tracking-wider text-neutral-400 font-mono">
              <tr>
                <th className="px-4 py-3">Variant / Product</th>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">Physical Stock</th>
                <th className="px-4 py-3">Reserved</th>
                <th className="px-4 py-3">Available To Sell</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800/80">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-neutral-500">
                    <div className="inline-block w-5 h-5 border-2 border-amber-500/30 border-t-amber-500 rounded-full animate-spin mb-2" />
                    <div>Loading stock inventory...</div>
                  </td>
                </tr>
              ) : filteredItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-neutral-500">
                    No inventory records match the filter.
                  </td>
                </tr>
              ) : (
                filteredItems.map((item) => (
                  <tr key={item.variantId} className="hover:bg-neutral-800/30 transition">
                    {/* Title */}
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

                    {/* Physical */}
                    <td className="px-4 py-3.5">
                      <span className="font-mono text-sm font-semibold text-white">
                        {item.physicalStock}
                      </span>
                    </td>

                    {/* Reserved */}
                    <td className="px-4 py-3.5">
                      <span
                        className={`font-mono text-xs font-medium ${
                          item.reservedStock > 0 ? "text-amber-400 font-bold" : "text-neutral-500"
                        }`}
                      >
                        {item.reservedStock}
                      </span>
                    </td>

                    {/* Available To Sell */}
                    <td className="px-4 py-3.5">
                      <span
                        className={`font-mono text-sm font-bold ${
                          item.availableToSell === 0
                            ? "text-red-400"
                            : item.availableToSell <= item.lowStockThreshold
                            ? "text-amber-400"
                            : "text-emerald-400"
                        }`}
                      >
                        {item.availableToSell}
                      </span>
                    </td>

                    {/* Status Badge */}
                    <td className="px-4 py-3.5">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase font-mono ${
                          item.status === "OUT_OF_STOCK"
                            ? "bg-red-500/10 text-red-400 border border-red-500/20"
                            : item.status === "LOW_STOCK"
                            ? "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                            : "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                        }`}
                      >
                        {item.status.replace(/_/g, " ")}
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-3.5 text-right space-x-1.5">
                      <button
                        onClick={() => openHistoryModal(item)}
                        className="p-1.5 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white inline-block transition"
                        title="Audit History"
                      >
                        <History className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => openAdjustModal(item)}
                        className="px-2.5 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-medium inline-flex items-center gap-1 transition"
                      >
                        <Sliders className="w-3 h-3" />
                        <span>Adjust</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Adjust Stock Modal */}
      {adjustingItem && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
              <h3 className="font-semibold text-sm text-white">Adjust Physical Inventory</h3>
              <button onClick={() => setAdjustingItem(null)} className="text-neutral-400 hover:text-white">
                ✕
              </button>
            </div>

            <div className="p-3 rounded-lg bg-neutral-950 border border-neutral-800 text-xs space-y-1">
              <div className="font-medium text-white">{adjustingItem.productName}</div>
              <div className="text-neutral-400 font-mono text-[11px]">
                {adjustingItem.variantTitle} • SKU: {adjustingItem.sku}
              </div>
              <div className="flex justify-between pt-2 border-t border-neutral-800 text-[11px]">
                <span>Current Physical: <strong>{adjustingItem.physicalStock}</strong></span>
                <span>Active Reserved: <strong className="text-amber-400">{adjustingItem.reservedStock}</strong></span>
                <span>Current ATS: <strong className="text-emerald-400">{adjustingItem.availableToSell}</strong></span>
              </div>
            </div>

            {adjustError && (
              <div className="p-2.5 rounded bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
                {adjustError}
              </div>
            )}

            {adjustSuccess && (
              <div className="p-2.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs">
                {adjustSuccess}
              </div>
            )}

            <form onSubmit={handleAdjustSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block text-neutral-300 font-medium mb-1">
                  New Physical On-Hand Stock <span className="text-amber-400">*</span>
                </label>
                <input
                  type="number"
                  min={adjustingItem.reservedStock}
                  required
                  value={newPhysicalStock}
                  onChange={(e) => setNewPhysicalStock(Number(e.target.value))}
                  className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-white font-mono text-sm focus:outline-none focus:border-amber-500"
                />
                <p className="text-[10px] text-neutral-500 mt-1">
                  Cannot be lower than {adjustingItem.reservedStock} units (held by active orders).
                </p>
              </div>

              <div>
                <label className="block text-neutral-300 font-medium mb-1">
                  Reason for Adjustment <span className="text-amber-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={adjustmentReason}
                  onChange={(e) => setAdjustmentReason(e.target.value)}
                  placeholder="e.g. Received new studio batch, physical count audit, damaged return."
                  className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-white placeholder-neutral-600 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div className="p-2.5 rounded-lg bg-neutral-950/80 border border-neutral-800 flex items-center justify-between text-xs">
                <span className="text-neutral-400">Projected Available to Sell (ATS):</span>
                <span className="font-mono font-bold text-emerald-400 text-sm">
                  {Math.max(0, newPhysicalStock - adjustingItem.reservedStock)} units
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-800">
                <button
                  type="button"
                  onClick={() => setAdjustingItem(null)}
                  className="px-3 py-1.5 rounded-lg bg-neutral-800 text-neutral-300 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adjustLoading}
                  className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-neutral-950 font-semibold"
                >
                  {adjustLoading ? "Saving..." : "Save Adjustment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* History Modal */}
      {historyVariant && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
              <div>
                <h3 className="font-semibold text-sm text-white">Stock Adjustment History</h3>
                <p className="text-[11px] text-neutral-400 font-mono mt-0.5">
                  {historyVariant.sku} • {historyVariant.productName}
                </p>
              </div>
              <button onClick={() => setHistoryVariant(null)} className="text-neutral-400 hover:text-white">
                ✕
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto space-y-2 text-xs">
              {historyLoading ? (
                <div className="py-8 text-center text-neutral-500">Loading audit history...</div>
              ) : historyItems.length === 0 ? (
                <div className="py-8 text-center text-neutral-500">No adjustments logged yet.</div>
              ) : (
                historyItems.map((log) => (
                  <div key={log.id} className="p-3 rounded-lg bg-neutral-950 border border-neutral-800 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-white">{log.reason}</span>
                      <span className="font-mono text-[10px] text-neutral-500">
                        {new Date(log.createdAt).toLocaleString("en-IN")}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-neutral-400">
                      <span>Previous: <strong className="text-neutral-200">{log.previousQuantity}</strong></span>
                      <ArrowRight className="w-3 h-3 text-neutral-600" />
                      <span>New: <strong className="text-amber-400">{log.newQuantity}</strong></span>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="pt-2 border-t border-neutral-800 text-right">
              <button
                onClick={() => setHistoryVariant(null)}
                className="px-3 py-1.5 rounded-lg bg-neutral-800 text-xs text-neutral-300 hover:text-white"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
