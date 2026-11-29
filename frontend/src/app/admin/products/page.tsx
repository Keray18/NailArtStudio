"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Package,
  PlusCircle,
  Search,
  Filter,
  CheckCircle,
  XCircle,
  Edit,
  Trash2,
  RefreshCw,
  ExternalLink,
  Layers,
  Percent,
} from "lucide-react";
import { adminService, AdminProductListItem } from "@/services/adminService";
import { formatINR } from "@/lib/money";

export default function AdminProductsPage() {
  const [products, setProducts] = useState<AdminProductListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [archiveConfirmProduct, setArchiveConfirmProduct] = useState<AdminProductListItem | null>(null);

  const fetchProducts = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminService.listProducts();
      setProducts(data);
    } catch (err: any) {
      setError(err?.message || "Failed to load product catalogue.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, []);

  const handleTogglePublish = async (id: string, currentStatus: boolean) => {
    setActionLoadingId(id);
    try {
      await adminService.toggleProductPublish(id, !currentStatus);
      setProducts((prev) =>
        prev.map((p) => (p.id === id ? { ...p, isPublished: !currentStatus } : p))
      );
    } catch (err: any) {
      alert(err?.message || "Failed to toggle publishing status.");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleArchive = async () => {
    if (!archiveConfirmProduct) return;
    const id = archiveConfirmProduct.id;
    setActionLoadingId(id);
    try {
      await adminService.archiveProduct(id);
      setProducts((prev) => prev.filter((p) => p.id !== id));
      setArchiveConfirmProduct(null);
    } catch (err: any) {
      alert(err?.message || "Failed to archive product.");
    } finally {
      setActionLoadingId(null);
    }
  };

  const filteredProducts = products.filter((p) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      p.category?.name.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-neutral-800/80">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white font-serif">Product Catalogue</h1>
          <p className="text-xs text-neutral-400 mt-0.5">
            Manage your nail-art styles, press-on sets, variants and merchandising.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={fetchProducts}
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
            <span>Add New Product</span>
          </Link>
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
            placeholder="Search by name, SKU, category..."
            className="w-full pl-9 pr-3 py-1.5 bg-neutral-950/80 border border-neutral-800 rounded-lg text-xs text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-amber-500/60 focus:ring-1 focus:ring-amber-500/60"
          />
        </div>
        <div className="text-xs text-neutral-400">
          Total: <strong className="text-white">{filteredProducts.length}</strong> products
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-300">
          {error}
        </div>
      )}

      {/* Products Table */}
      <div className="bg-neutral-900/90 border border-neutral-800 rounded-2xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-neutral-950/70 border-b border-neutral-800 text-[11px] uppercase tracking-wider text-neutral-400 font-mono">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">Stock & ATS</th>
                <th className="px-4 py-3">Publishing</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-800/80">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-neutral-500">
                    <div className="inline-block w-5 h-5 border-2 border-amber-500/30 border-t-amber-500 rounded-full animate-spin mb-2" />
                    <div>Loading catalogue...</div>
                  </td>
                </tr>
              ) : filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-neutral-500">
                    No products found.
                  </td>
                </tr>
              ) : (
                filteredProducts.map((product) => (
                  <tr key={product.id} className="hover:bg-neutral-800/30 transition">
                    {/* Image & Title */}
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-neutral-950 border border-neutral-800 overflow-hidden shrink-0 flex items-center justify-center">
                          {product.primaryImage ? (
                            <img
                              src={product.primaryImage}
                              alt={product.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Package className="w-5 h-5 text-neutral-600" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <Link
                            href={`/admin/products/${product.id}/edit`}
                            className="font-medium text-white hover:text-amber-400 truncate block text-xs"
                          >
                            {product.name}
                          </Link>
                          <div className="text-[11px] text-neutral-500 font-mono mt-0.5">
                            SKU: {product.sku} • {product.variantCount} variant(s)
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Category */}
                    <td className="px-4 py-3.5">
                      <span className="text-neutral-300 font-medium">{product.category?.name}</span>
                    </td>

                    {/* Price */}
                    <td className="px-4 py-3.5">
                      <div className="font-semibold text-neutral-100">{formatINR(product.basePrice)}</div>
                      {product.hasDiscount && (
                        <span className="text-[10px] text-amber-400 font-medium inline-flex items-center gap-0.5 mt-0.5">
                          <Percent className="w-2.5 h-2.5" /> Sale Active
                        </span>
                      )}
                    </td>

                    {/* Stock */}
                    <td className="px-4 py-3.5">
                      <span
                        className={`font-mono text-xs font-bold px-2 py-0.5 rounded ${
                          product.totalAts === 0
                            ? "bg-red-500/10 text-red-400 border border-red-500/20"
                            : product.totalAts <= 5
                            ? "bg-amber-500/10 text-amber-400 border border-amber-500/20"
                            : "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                        }`}
                      >
                        {product.totalAts} ATS
                      </span>
                      <div className="text-[10px] text-neutral-500 mt-0.5">
                        Phys: {product.totalStock} • Res: {product.totalReserved}
                      </div>
                    </td>

                    {/* Publishing Switch */}
                    <td className="px-4 py-3.5">
                      <button
                        onClick={() => handleTogglePublish(product.id, product.isPublished)}
                        disabled={actionLoadingId === product.id}
                        className={`px-2.5 py-1 rounded text-[11px] font-medium transition ${
                          product.isPublished
                            ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25"
                            : "bg-neutral-800 text-neutral-400 border border-neutral-700 hover:text-white"
                        }`}
                      >
                        {actionLoadingId === product.id
                          ? "Updating..."
                          : product.isPublished
                          ? "Published"
                          : "Draft"}
                      </button>
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-3.5 text-right space-x-1.5">
                      <Link
                        href={`/products/${product.slug}`}
                        target="_blank"
                        className="p-1.5 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-white inline-block transition"
                        title="View on Storefront"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </Link>
                      <Link
                        href={`/admin/products/${product.id}/edit`}
                        className="p-1.5 rounded bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-white inline-block transition"
                        title="Edit Product"
                      >
                        <Edit className="w-3.5 h-3.5" />
                      </Link>
                      <button
                        onClick={() => setArchiveConfirmProduct(product)}
                        className="p-1.5 rounded bg-neutral-800 hover:bg-red-500/20 text-neutral-400 hover:text-red-400 inline-block transition"
                        title="Safe Archive"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Safe Archive Confirmation Modal */}
      {archiveConfirmProduct && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-neutral-900 border border-neutral-800 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl">
            <h3 className="text-sm font-semibold text-white">Safe Archive Product</h3>
            <p className="text-xs text-neutral-300">
              Are you sure you want to archive <strong>{archiveConfirmProduct.name}</strong>?
            </p>
            <p className="text-[11px] text-neutral-400 leading-relaxed">
              Safe archiving hides the product from the storefront catalogue and search, while safely preserving historical order records and transactions.
            </p>
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-neutral-800">
              <button
                onClick={() => setArchiveConfirmProduct(null)}
                className="px-3 py-1.5 rounded-lg bg-neutral-800 text-xs text-neutral-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                onClick={handleArchive}
                disabled={Boolean(actionLoadingId)}
                className="px-4 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold"
              >
                {actionLoadingId ? "Archiving..." : "Confirm Archive"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
