/**
 * Brand configuration.
 * Merchant contact details are NOT hardcoded: they come from build-time env vars and are `null`
 * until the merchant supplies real values. UI must render an honest "not available yet" state for null.
 *   NEXT_PUBLIC_SUPPORT_EMAIL     e.g. hello@example.in
 *   NEXT_PUBLIC_WHATSAPP_NUMBER   digits with country code, e.g. 919xxxxxxxxx
 *   NEXT_PUBLIC_INSTAGRAM_HANDLE  e.g. @handle
 */
function configured(value: string | undefined): string | null {
  return value && value.trim() ? value.trim() : null;
}

export function whatsappLink(number: string | null): string | null {
  if (!number) return null;
  const digits = number.replace(/\D/g, "");
  return /^\d{10,15}$/.test(digits) ? `https://wa.me/${digits}` : null;
}

const whatsappNumber = configured(process.env.NEXT_PUBLIC_WHATSAPP_NUMBER);

export const BRAND_CONFIG = {
  name: "The Nail Lounge",
  tagline: "Artistry at Your Fingertips",
  shortDescription: "Affordable, salon-grade handcrafted press-on nails, tools, and accessories.",
  location: "Abohar, Punjab, India",
  supportEmail: configured(process.env.NEXT_PUBLIC_SUPPORT_EMAIL),
  whatsappNumber,
  whatsappUrl: whatsappLink(whatsappNumber),
  instagramHandle: configured(process.env.NEXT_PUBLIC_INSTAGRAM_HANDLE),
  // Display defaults only. The backend (/api/v1/store/config, /orders/preview) is authoritative.
  minOrderMerchandiseSubtotal: 999,
  deliveryRatePerKg: 60,
  currencySymbol: "₹",
  currencyCode: "INR",
};

export const hasMerchantContact = (): boolean => !!(BRAND_CONFIG.supportEmail || BRAND_CONFIG.whatsappUrl);
