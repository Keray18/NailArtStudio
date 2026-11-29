"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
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
import { adminService } from "@/services/adminService";
import { catalogueService } from "@/services/catalogueService";

interface VariantFormItem {
  title: string;
  sku: string;
  price: number;
  compareAtPrice?: number;
  weightGrams: number;
  initialStock: number;
  discountType?: "PERCENTAGE" | "FIXED_PRICE" | null;
  discountValue?: number | null;
}

export default function NewProductPage() {
  const router = useRouter();

  const [categories, setCategories] = useState<any[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);

  // Form state
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [shortDescription, setShortDescription] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [isPublished, setIsPublished] = useState(false); // Safety default: unpublished!
  const [imageUrl, setImageUrl] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);

  // Variants state
  const [variants, setVariants] = useState<VariantFormItem[]>([
    {
      title: "Universal 24-pc Full Set",
      sku: "",
      price: 1299,
      weightGrams: 90,
      initialStock: 10,
    },
  ]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    catalogueService
      .getCategories()
      .then((cats) => {
        setCategories(cats);
        if (cats.length > 0) setCategoryId(cats[0].id);
        setLoadingCategories(false);
      })
      .catch(() => {
        setLoadingCategories(false);
      });
  }, []);

  const handleNameChange = (val: string) => {
    setName(val);
    if (!slug || slug === name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")) {
      setSlug(val.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""));
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingImage(true);
    setError(null);
    try {
      const res = await adminService.uploadMedia(file);
      setImageUrl(res.url);
    } catch (err: any) {
      setError(err?.message || "Failed to upload image file.");
    } finally {
      setUploadingImage(false);
    }
  };

  const addVariant = () => {
    setVariants((prev) => [
      ...prev,
      {
        title: `Custom Fit Size ${prev.length}`,
        sku: "",
        price: prev[0]?.price || 1299,
        weightGrams: prev[0]?.weightGrams || 80,
        initialStock: 10,
      },
    ]);
  };

  const removeVariant = (index: number) => {
    if (variants.length <= 1) return;
    setVariants((prev) => prev.filter((_, i) => i !== index));
  };

  const updateVariant = (index: number, field: keyof VariantFormItem, value: any) => {
    setVariants((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError("Product title is required.");
      return;
    }
    if (!categoryId) {
      setError("Please select a category.");
      return;
    }
    if (variants.length === 0) {
      setError("At least one variant is required.");
      return;
    }

    // Auto-generate SKUs if omitted
    const baseSlug = (slug || name).toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 6).toUpperCase();
    const validatedVariants = variants.map((v, i) => {
      const sku = v.sku.trim() || `TNL-${baseSlug}-${i + 1}`;
      return {
        title: v.title.trim(),
        sku,
        price: Number(v.price),
        compareAtPrice: v.compareAtPrice ? Number(v.compareAtPrice) : undefined,
        weightGrams: Number(v.weightGrams) || 50,
        initialStock: Number(v.initialStock) || 0,
        discountType: v.discountType || null,
        discountValue: v.discountValue ? Number(v.discountValue) : null,
      };
    });

    setSubmitting(true);

    try {
      const payload = {
        name: name.trim(),
        slug: slug.trim() || undefined,
        shortDescription: shortDescription.trim() || undefined,
        description: description.trim() || "Handcrafted premium nail set.",
        categoryId,
        isPublished,
        images: imageUrl ? [{ url: imageUrl, altText: name.trim(), isPrimary: true }] : [],
        variants: validatedVariants,
      };

      await adminService.createProduct(payload);
      router.push("/admin/products");
    } catch (err: any) {
      setError(err?.message || "Failed to create product listing.");
      setSubmitting(false);
    }
  };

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
            <h1 className="text-xl font-bold tracking-tight text-white font-serif">Create New Product</h1>
            <p className="text-xs text-neutral-400">Add a new nail style or accessory to your catalogue.</p>
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6 text-xs">
        {/* Core Product Information Card */}
        <div className="bg-neutral-900/90 border border-neutral-800 rounded-2xl p-5 shadow-sm space-y-4">
          <h2 className="text-sm font-semibold text-neutral-100 pb-2 border-b border-neutral-800">
            1. Basic Information
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-neutral-300 font-medium mb-1">
                Product Title <span className="text-amber-400">*</span>
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="e.g. Royal Opal Press-On Nails"
                className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-white placeholder-neutral-600 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-neutral-300 font-medium mb-1">URL Slug</label>
              <input
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="e.g. royal-opal-press-on-nails"
                className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-white font-mono placeholder-neutral-600 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-neutral-300 font-medium mb-1">
                Category <span className="text-amber-400">*</span>
              </label>
              {loadingCategories ? (
                <div className="text-neutral-500 py-2">Loading categories...</div>
              ) : (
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
              )}
            </div>

            <div>
              <label className="block text-neutral-300 font-medium mb-1">Short Tagline</label>
              <input
                type="text"
                value={shortDescription}
                onChange={(e) => setShortDescription(e.target.value)}
                placeholder="e.g. Shimmering iridescent almond shape finish."
                className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-white placeholder-neutral-600 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-neutral-300 font-medium mb-1">Product Description</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Handmade luxury reusable press-on set with salon-grade gel finish..."
              className="w-full px-3 py-2 bg-neutral-950 border border-neutral-800 rounded-lg text-white placeholder-neutral-600 focus:outline-none focus:border-amber-500"
            />
          </div>

          {/* Publishing Switch */}
          <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center justify-between">
            <div>
              <div className="font-semibold text-neutral-200">Publish Immediately</div>
              <div className="text-[11px] text-neutral-500">
                Leave unchecked to save as draft until ready for storefront launch.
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

        {/* Media Upload Card */}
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
              <label className="block text-neutral-400">
                Upload image file (PNG, JPEG, WEBP) or enter URL:
              </label>
              <div className="flex items-center gap-2">
                <label className="cursor-pointer px-3 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 text-neutral-200 font-medium inline-flex items-center gap-1.5 transition">
                  <UploadCloud className="w-3.5 h-3.5 text-amber-400" />
                  <span>{uploadingImage ? "Uploading..." : "Upload File"}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleImageUpload}
                    disabled={uploadingImage}
                    className="hidden"
                  />
                </label>
                <span className="text-neutral-500">or</span>
                <input
                  type="text"
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="https://... image URL"
                  className="flex-1 px-3 py-1.5 bg-neutral-950 border border-neutral-800 rounded-lg text-white font-mono placeholder-neutral-600 focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Variants Section */}
        <div className="bg-neutral-900/90 border border-neutral-800 rounded-2xl p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-neutral-800">
            <div>
              <h2 className="text-sm font-semibold text-neutral-100">3. Sizing & Variants</h2>
              <p className="text-[11px] text-neutral-400">
                Configure prices, package weights (for delivery charges) and initial stock.
              </p>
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
                key={idx}
                className="p-3.5 rounded-xl bg-neutral-950 border border-neutral-800 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center"
              >
                <div className="sm:col-span-3">
                  <label className="block text-[10px] text-neutral-400 uppercase font-mono mb-0.5">
                    Variant Name
                  </label>
                  <input
                    type="text"
                    required
                    value={v.title}
                    onChange={(e) => updateVariant(idx, "title", e.target.value)}
                    placeholder="e.g. Universal 24-pc"
                    className="w-full px-2.5 py-1.5 bg-neutral-900 border border-neutral-800 rounded-md text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[10px] text-neutral-400 uppercase font-mono mb-0.5">
                    SKU (Optional)
                  </label>
                  <input
                    type="text"
                    value={v.sku}
                    onChange={(e) => updateVariant(idx, "sku", e.target.value)}
                    placeholder="Auto"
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
                    Weight (grams)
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

                <div className="sm:col-span-2">
                  <label className="block text-[10px] text-neutral-400 uppercase font-mono mb-0.5">
                    Initial Stock
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={v.initialStock}
                    onChange={(e) => updateVariant(idx, "initialStock", e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-neutral-900 border border-neutral-800 rounded-md text-white focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div className="sm:col-span-1 text-right">
                  <button
                    type="button"
                    onClick={() => removeVariant(idx)}
                    disabled={variants.length <= 1}
                    className="p-1.5 text-neutral-500 hover:text-red-400 disabled:opacity-20"
                    title="Remove variant"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Action Button */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-neutral-800">
          <Link
            href="/admin/products"
            className="px-4 py-2 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 font-medium"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="px-6 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-neutral-950 font-semibold tracking-wide disabled:opacity-50"
          >
            {submitting ? "Saving Product..." : "Save Product"}
          </button>
        </div>
      </form>
    </div>
  );
}
