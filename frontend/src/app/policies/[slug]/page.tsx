import React from "react";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { BRAND_CONFIG } from "@/config/brand";
import { PrototypeNoticeBanner } from "@/components/layout/PrototypeNoticeBanner";

const POLICIES: Record<
  string,
  { title: string; subtitle: string; content: React.ReactNode }
> = {
  shipping: {
    title: "Shipping & Delivery Policy",
    subtitle: "Delivery charges, minimum order and dispatch",
    content: (
      <div className="space-y-4 text-xs sm:text-sm text-espresso/80 leading-relaxed">
        <p>
          All orders placed on {BRAND_CONFIG.name} are handcrafted, packaged, and dispatched from our primary studio in <strong>{BRAND_CONFIG.location}</strong>.
        </p>

        <h3 className="font-serif text-lg font-semibold text-espresso pt-2">
          1. Dispatch &amp; Delivery Times
        </h3>
        <p>
          The studio confirms dispatch and expected delivery timing for each order once the order has been accepted. We do not promise fixed transit times for every pincode because they depend on the courier and destination.
        </p>

        <h3 className="font-serif text-lg font-semibold text-espresso pt-2">
          2. Delivery Charges &amp; Minimum Order Policy
        </h3>
        <p>
          The Nail Lounge requires a minimum merchandise subtotal of <strong>₹{BRAND_CONFIG.minOrderMerchandiseSubtotal}</strong> per order (excluding delivery charges).
        </p>
        <p>
          Delivery charges are based on our delivery partner&apos;s rate of <strong>₹{BRAND_CONFIG.deliveryRatePerKg} per kg</strong> of total parcel weight (products plus packaging). The exact delivery charge is shown at checkout before you place your order, and does not count toward the ₹{BRAND_CONFIG.minOrderMerchandiseSubtotal} merchandise minimum.
        </p>
      </div>
    ),
  },
  returns: {
    title: "Hygiene & Returns Policy",
    subtitle: "Hygiene standards and how to report damaged or missing items",
    content: (
      <div className="space-y-4 text-xs sm:text-sm text-espresso/80 leading-relaxed">
        <h3 className="font-serif text-lg font-semibold text-espresso">
          1. Personal Hygiene Notice
        </h3>
        <p>
          For hygiene reasons, press-on nails, nail adhesives, prep wipes and personal beauty accessories <strong>cannot be returned or exchanged once opened or tried on</strong>, because they come into direct contact with skin and nails.
        </p>

        <h3 className="font-serif text-lg font-semibold text-espresso pt-2">
          2. Damaged or Missing Items
        </h3>
        <p>
          If your parcel arrives damaged or with items missing, please record an unboxing photo or video and contact the studio (see the Contact page) within <strong>48 hours of delivery</strong>, quoting your order number. The studio will review your report and tell you how it will be resolved.
        </p>
      </div>
    ),
  },
  privacy: {
    title: "Privacy Policy",
    subtitle: "How we collect and use your personal information",
    content: (
      <div className="space-y-4 text-xs sm:text-sm text-espresso/80 leading-relaxed">
        <p>
          {BRAND_CONFIG.name} is committed to safeguarding the privacy and personal data of our customers. This policy details how your information is collected, used, and protected.
        </p>

        <h3 className="font-serif text-lg font-semibold text-espresso pt-2">
          1. Information We Collect
        </h3>
        <p>
          We collect personal information necessary to fulfill your orders: Full Name, WhatsApp/Phone Number, Delivery Address, Postal Pincode, and Email Address. We do not store sensitive payment card details or netbanking passwords on our servers.
        </p>

        <h3 className="font-serif text-lg font-semibold text-espresso pt-2">
          2. Use of Information
        </h3>
        <p>
          Your information is used strictly to:
        </p>
        <ul className="list-disc list-inside space-y-1">
          <li>Prepare and deliver your order to your address.</li>
          <li>Contact you about your order, payment verification and delivery.</li>
          <li>Provide customer care and sizing support upon your request.</li>
        </ul>

        <h3 className="font-serif text-lg font-semibold text-espresso pt-2">
          3. Zero Sale of Personal Data
        </h3>
        <p>
          We do not sell, rent, or trade your contact details to third parties.
        </p>
      </div>
    ),
  },
  terms: {
    title: "Terms and Conditions of Sale",
    subtitle: "Contractual terms governing purchases from The Nail Lounge",
    content: (
      <div className="space-y-4 text-xs sm:text-sm text-espresso/80 leading-relaxed">
        <p>
          By accessing and placing an order on {BRAND_CONFIG.name}, you agree to be bound by these Terms of Sale.
        </p>

        <h3 className="font-serif text-lg font-semibold text-espresso pt-2">
          1. Product Descriptions &amp; Handcrafting Variations
        </h3>
        <p>
          Because many of our press-on sets feature hand-painted art, 3D chrome powders, and hand-placed rhinestones, minor variations in stone placement and marble swirl patterns may occur. These variations are characteristics of artisanal beauty and are not manufacturing defects.
        </p>

        <h3 className="font-serif text-lg font-semibold text-espresso pt-2">
          2. Pricing &amp; Typographical Errors
        </h3>
        <p>
          Prices are listed in Indian Rupees (INR). In the event a product is listed at an incorrect price due to typographical error, {BRAND_CONFIG.name} reserves the right to cancel or refund the order prior to dispatch.
        </p>

        <h3 className="font-serif text-lg font-semibold text-espresso pt-2">
          3. Governing Law &amp; Jurisdiction
        </h3>
        <p>
          These terms are governed by the laws of India. Any legal dispute or claim arising from storefront transactions shall be subject to the exclusive jurisdiction of the competent courts in Abohar / Fazilka District, Punjab.
        </p>
      </div>
    ),
  },
};

export default async function PolicyPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const policy = POLICIES[slug];

  if (!policy) {
    notFound();
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-8">
      <PrototypeNoticeBanner className="-mx-4 sm:-mx-6 lg:-mx-8 -mt-6 mb-6" />

      <Breadcrumbs
        items={[
          { label: "Policies" },
          { label: policy.title },
        ]}
      />

      <div className="space-y-2 border-b border-blush/60 pb-6">
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-espresso">
          {policy.title}
        </h1>
        <p className="text-xs sm:text-sm text-espresso/70">
          {policy.subtitle}
        </p>
      </div>

      <div className="bg-white p-6 sm:p-10 rounded-2xl border border-blush shadow-card">
        {policy.content}
      </div>
    </div>
  );
}

