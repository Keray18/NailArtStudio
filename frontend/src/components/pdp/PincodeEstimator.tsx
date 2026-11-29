import React from "react";
import { Truck } from "lucide-react";
import { BRAND_CONFIG } from "@/config/brand";

/**
 * Delivery information on the product page. It deliberately does not guess serviceability or
 * transit times from a pincode: the exact delivery charge is calculated by the server at checkout.
 */
export const PincodeEstimator: React.FC = () => (
  <div className="bg-ivory-subtle/50 p-4 rounded-lg border border-blush/60 text-xs text-espresso/80 space-y-1" data-testid="delivery-info">
    <div className="flex items-center gap-2 font-semibold uppercase tracking-wider text-espresso">
      <Truck className="w-4 h-4 text-rose" />
      <span>Delivery charges</span>
    </div>
    <p>
      ₹{BRAND_CONFIG.deliveryRatePerKg} per kg of total parcel weight, calculated at checkout from your pincode. Minimum merchandise order ₹
      {BRAND_CONFIG.minOrderMerchandiseSubtotal} (delivery charges not included).
    </p>
  </div>
);
