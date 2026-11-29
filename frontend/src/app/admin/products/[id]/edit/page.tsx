"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  Package,
  Plus,
  Trash2,
  UploadCloud,
  CheckCircle,
  AlertCircle,
  Image as ImageIcon,
} from "lucide-react";
import { adminService, AdminProductDetailDTO } from "@/services/adminService";
import { catalogueService } from "@/services/catalogueService";

export default function EditProductPage() {
  const params = useParams();
  const router = useRouter();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;

  const [categories, setCategories] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Form state
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [shortDescription, setShortDescription] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [isPublished, setIsPublished] = useState(false);
  const [imageUrl, setImageUrl] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);

  // Variants state
  const [variants, setVariants] = useState<any[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;

    Promise.all([catalogueService.getCategories(), adminService.getProduct(id)])
      .then(([cats, product]) => {
        setCategories(cats);
        setName(product.name);
        setSlug(product.slug);
        setShortDescription(product.shortDescription || "");
        setDescription(product.description || "");
        setCategoryId(product.categoryId);
        setIsPublished(product.isPublished);
        if (product.images && product.images.length > 0) {
          setImageUrl(product.images[0].url);
        }
        setVariants(
          product.variants.map((v) => ({
            id: v.id,
            title: v.title,
            sku: v.sku,
            price: v.price,
            compareAtPrice: v.compareAtPrice,
            weightGrams: v.weightGrams,
            stock: v.physicalStock,
            discountType: v.discountType,
            discountValue: v.discountValue,
          }))
        );
        setLoading(false);
      })
      .catch((err) => {
        setError(err?.message || "Failed to load product details.");
        setLoading(false);
      });
  }, [id]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingImage(true);
    setError(null);
    try {
      const res = await adminService.uploadMedia(file);
      setImageUrl(res.url);
    } catch (err: any) {
      setError(err?.message || "Failed to upload image.");
    } finally {
      setUploadingImage(false);
    }
  };

  const addVariant = () => {
    setVariants((prev) => [
      ...prev,
      {
        title: `Custom Fit Size ${prev.length}`,
        sku: `TNL-VAR-${Date.now().toString().slice(-4)}`,
        price: prev[0]?.price || 1299,
        weightGrams: prev[0]?.weightGrams || 80,
        stock: 10,
      },
    ]);
  };

  const updateVariant = (index: number, field: string, value: any) => {
    setVariants((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return;
    setError(null);
    setSuccess(null);

    setSubmitting(true);

    try {
      const payload = {
        name: name.trim(),
        slug: slug.trim(),
        shortDescription: shortDescription.trim() || undefined,
        description: description.trim(),
        categoryId,
        isPublished,
        images: imageUrl ? [{ url: imageUrl, altText: name.trim(), isPrimary: true }] : [],
        variants: variants.map((v) => ({
          id: v.id,
          title: v.title,
          sku: v.sku,
          price: Number(v.price),
          compareAtPrice: v.compareAtPrice ? Number(v.compareAtPrice) : undefined,
          weightGrams: Number(v.weightGrams) || 50,
          stock: v.stock !== undefined ? Number(v.stock) : undefined,
          discountType: v.discountType || null,
          discountValue: v.discountValue ? Number(v.discountValue) : null,
        })),
      };

      await adminService.updateProduct(id, payload);
      setSuccess("Product updated successfully.");
    } catch (err: any) {
      setError(err?.message || "Failed to update product.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="py-16 text-center text-neutral-400">
        <div className="inline-block w-6 h-6 border-2 border-amber-500/30 border-t-amber-500 rounded-full animate-spin mb-3" />
        <div className="text-xs">Loading product editor...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      {/* Top Header */}
      <div className="flex items-center justify-between pb-3 border-b border-neutral-800">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/products"
            className="p-1.5 rounded-lg bg-neutral-900 hover:bg-neutral-800 text-neutral-400 hover:text-white transition"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white font-serif">Edit Product</h1>
            <p className="text-xs text-neutral-400">Update catalogue metadata, variants and images.</p>
          </div>
        </div>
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

      <form onSubmit={handleSubmit} className="space-y-6 text-xs">
        {/* Core Product Info */}
        <div className="bg-neutral-900/90 border border-neutral-800 rounded-2xl p-5 shadow-sm space-y-4">
          <h2 className="text-sm font-semibold text-neutral-100 pb-2 border-b border-neutral-800">
            1. Basic Information
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-neutral-300 font-medium mb-1">Product Title</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-neutral-300 font-medium mb-1">URL Slug</label>
              <input
                type="text"
                required
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-white font-mono focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-neutral-300 font-medium mb-1">Category</label>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-amber-500"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-neutral-300 font-medium mb-1">Short Tagline</label>
              <input
                type="text"
                value={shortDescription}
                onChange={(e) => setShortDescription(e.target.value)}
                className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-neutral-300 font-medium mb-1">Product Description</label>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-white focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center justify-between">
            <div>
              <div className="font-semibold text-neutral-200">Publish Listing</div>
              <div className="text-[11px] text-neutral-500">
                Visible to customers in storefront and search.
              </div>
            </div>
            <input
              type="checkbox"
              checked={isPublished}
              onChange={(e) => setIsPublished(e.target.checked)}
              className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
            />
          </div>
        </div>

        {/* Media */}
        <div className="bg-neutral-900/90 border border-neutral-800 rounded-2xl p-5 shadow-sm space-y-4">
          <h2 className="text-sm font-semibold text-neutral-100 pb-2 border-b border-neutral-800">
            2. Primary Product Image
          </h2>

          <div className="flex flex-col sm:flex-row items-center gap-4">
            <div className="w-24 h-24 rounded-xl bg-neutral-950 border border-neutral-800 overflow-hidden flex items-center justify-center shrink-0">
              {imageUrl ? (
                <img src={imageUrl} alt="Preview" className="w-full h-full object-cover" />
              ) : (
                <ImageIcon className="w-8 h-8 text-neutral-700" />
              )}
            </div>

            <div className="flex-1 w-full space-y-2">
              <div className="flex items-center gap-2">
                <label className="cursor-pointer px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-neutral-200 font-medium inline-flex items-center gap-1.5 transition">
                  <UploadCloud className="w-3.5 h-3.5 text-amber-400" />
                  <span>{uploadingImage ? "Uploading..." : "Upload New File"}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleImageUpload}
                    disabled={uploadingImage}
                    className="hidden"
                  />
                </label>
                <input
                  type="text"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://... image URL"
                  className="flex-1 px-3 py-1.5 bg-neutral-950 border border-neutral-800 rounded-lg text-white font-mono focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Variants */}
        <div className="bg-neutral-900/90 border border-neutral-800 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-neutral-800">
            <div>
              <h2 className="text-sm font-semibold text-neutral-100">3. Sizing & Variants</h2>
              <p className="text-[11px] text-neutral-400">Variant titles, SKUs, weights and base pricing.</p>
            </div>
            <button
              type="button"
              onClick={addVariant}
              className="flex items-center gap-1 px-3 py-1 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-amber-400 font-medium transition"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Variant</span>
            </button>
          </div>

          <div className="space-y-3">
            {variants.map((v, idx) => (
              <div
                key={v.id || idx}
                className="p-3.5 rounded-xl bg-neutral-950 border border-neutral-800 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center"
              >
                <div className="sm:col-span-4">
                  <label className="block text-[10px] text-neutral-400 uppercase font-mono mb-0.5">
                    Variant Title
                  </label>
                  <input
                    type="text"
                    required
                    value={v.title}
                    onChange={(e) => updateVariant(idx, "title", e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-neutral-900 border border-neutral-800 rounded-md text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-[10px] text-neutral-400 uppercase font-mono mb-0.5">SKU</label>
                  <input
                    type="text"
                    required
                    value={v.sku}
                    onChange={(e) => updateVariant(idx, "sku", e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-neutral-900 border border-neutral-800 rounded-md text-white font-mono focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[10px] text-neutral-400 uppercase font-mono mb-0.5">
                    Price (₹)
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={v.price}
                    onChange={(e) => updateVariant(idx, "price", e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-neutral-900 border border-neutral-800 rounded-md text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[10px] text-neutral-400 uppercase font-mono mb-0.5">
                    Weight (g)
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={v.weightGrams}
                    onChange={(e) => updateVariant(idx, "weightGrams", e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-neutral-900 border border-neutral-800 rounded-md text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="sm:col-span-1 text-right">
                  <span className="text-[10px] font-mono text-neutral-500">
                    Stock: {v.stock !== undefined ? v.stock : "N/A"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Submit */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-neutral-800">
          <Link
            href="/admin/products"
            className="px-4 py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 font-medium"
          >
            Back
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-neutral-950 font-semibold tracking-wide disabled:opacity-50"
          >
            {submitting ? "Updating..." : "Save Changes"}
          </button>
        </div>
      </form>
    </div>
  );
}
