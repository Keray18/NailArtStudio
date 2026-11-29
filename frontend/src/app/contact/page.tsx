import React from "react";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { BRAND_CONFIG, hasMerchantContact } from "@/config/brand";
import { MessageCircle, Mail, MapPin, Info } from "lucide-react";
import { PrototypeNoticeBanner } from "@/components/layout/PrototypeNoticeBanner";

export const metadata = { title: "Contact" };

export default function ContactPage() {
  const contactAvailable = hasMerchantContact();

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-10">
      <PrototypeNoticeBanner className="-mx-4 sm:-mx-6 lg:-mx-8 -mt-6 mb-6" />

      <Breadcrumbs items={[{ label: "Customer Care" }, { label: "Contact Us" }]} />

      <div className="text-center space-y-3 max-w-2xl mx-auto">
        <span className="text-xs font-semibold uppercase tracking-widest text-rose">We&apos;re Here to Help</span>
        <h1 className="font-serif text-3xl sm:text-5xl font-semibold text-espresso">Contact Our Studio</h1>
        <p className="text-xs sm:text-sm text-espresso/70 leading-relaxed">
          Questions about sizing, custom sets or an existing order? Reach the studio directly. Please include your order number if you have one.
        </p>
      </div>

      <div className="bg-white p-6 rounded-2xl border border-blush shadow-card space-y-5 text-sm text-espresso/80" data-testid="contact-channels">
        {BRAND_CONFIG.whatsappUrl && (
          <div className="flex items-start gap-3">
            <MessageCircle className="w-4 h-4 text-rose flex-shrink-0 mt-1" />
            <div>
              <p className="font-semibold text-espresso">WhatsApp</p>
              <a href={BRAND_CONFIG.whatsappUrl} target="_blank" rel="noopener noreferrer" className="text-rose hover:underline">
                {BRAND_CONFIG.whatsappNumber}
              </a>
            </div>
          </div>
        )}

        {BRAND_CONFIG.supportEmail && (
          <div className="flex items-start gap-3">
            <Mail className="w-4 h-4 text-rose flex-shrink-0 mt-1" />
            <div>
              <p className="font-semibold text-espresso">Email</p>
              <a href={`mailto:${BRAND_CONFIG.supportEmail}`} className="text-rose hover:underline">
                {BRAND_CONFIG.supportEmail}
              </a>
            </div>
          </div>
        )}

        {!contactAvailable && (
          <div className="flex items-start gap-3" data-testid="contact-unavailable">
            <Info className="w-4 h-4 text-espresso/60 flex-shrink-0 mt-1" />
            <p>
              Customer contact channels have not been published yet. They will appear here before the store opens for orders.
            </p>
          </div>
        )}

        <div className="flex items-start gap-3 border-t border-blush/50 pt-4">
          <MapPin className="w-4 h-4 text-rose flex-shrink-0 mt-1" />
          <div>
            <p className="font-semibold text-espresso">Studio</p>
            <p>{BRAND_CONFIG.name}</p>
            <p>{BRAND_CONFIG.location}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
