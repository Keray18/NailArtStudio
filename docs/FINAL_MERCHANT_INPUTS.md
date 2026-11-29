# The Nail Lounge — What the Studio Owner Needs to Provide

**Updated:** 28 November 2026 (supersedes the 15 November version)

The website is built and tested with **test data only**. It will not take real orders until the items below are supplied. Nothing here can be guessed by the developers, and the system is designed to stay switched off until each item is set.

| # | What we need from you | Why | Where it goes (developer) |
|---|---|---|---|
| 1 | **Your real products.** For each one: name, category, price, optional MRP, stock count, photos, and the **weight of each size/variant in grams** (weighed, not estimated) | Weights drive delivery charges. The 36 demo products are fictional and must be retired before going live (the server refuses to go live while they are published). | `npm run catalogue:import` (dry run first, then `--commit`) |
| 2 | **Courier billing rule.** At ₹60/kg, is a 400 g parcel charged ₹60 (every started kg is charged in full) or ₹24 (exact weight)? | Decides every delivery charge | `DELIVERY_BILLING_METHOD=CEIL_KG` or `PROPORTIONAL` |
| 3 | **Packaging weight.** Weigh a typical packed box with bubble wrap and filler, minus the products | Added to every parcel | `PACKAGING_WEIGHT_GRAMS` |
| 4 | **Where you deliver.** All of India, or only certain areas? | We will not promise delivery to areas you don't serve | `DELIVERY_SERVICEABLE_PINCODE_PREFIXES` (optional) |
| 5 | **UPI payments: yes/no.** If yes, your **business UPI ID** and the **exact payee name** registered with the bank | Shown to customers to pay into. A wrong UPI ID sends customer money to the wrong person. | `UPI_ENABLED`, `MERCHANT_UPI_VPA`, `MERCHANT_UPI_NAME` |
| 6 | **Cash on Delivery: yes/no.** If yes, confirm your courier collects cash and how they pay it to you | COD stays off until confirmed | `COD_ENABLED` |
| 7 | **How long to hold stock for an unpaid order.** Default suggestion: 2 h for UPI, 24 h for COD orders you haven't accepted | Unpaid orders release their stock after this time | `UPI_RESERVATION_MINUTES`, `COD_RESERVATION_MINUTES`, then `RESERVATION_RULES_APPROVED=true` |
| 8 | **Customer contact details:** WhatsApp number, support email, Instagram handle (optional) | Currently hidden; the Contact page says details are not yet published | Frontend `NEXT_PUBLIC_WHATSAPP_NUMBER`, `NEXT_PUBLIC_SUPPORT_EMAIL`, `NEXT_PUBLIC_INSTAGRAM_HANDLE` |
| 9 | **Owner password.** A long passphrase (at least 32 characters) used to open the order dashboard | Protects customer addresses and payment actions | `OWNER_SECRET_KEY` (server only; never in the website code) |
| 10 | **Policy review:** returns and damage handling, privacy, terms, and whether prices include GST | The policy pages now state only confirmed facts; your actual commitments need your approval (ideally with legal/tax advice) | `frontend/src/app/policies/[slug]/page.tsx` |
| 11 | **Refunds.** The system cannot record refunds. Confirm you will refund paid cancellations manually through your bank | Paid orders cannot be cancelled in the dashboard | Process decision |
| 12 | **Hosting and domain** (HTTPS) | Owner access is refused over plain HTTP in production | Deployment |

Once items 2–3 are confirmed, the developer also sets `DELIVERY_ENABLED=true` and `DELIVERY_RULES_APPROVED=true`. When everything above is in place, `ORDER_MODE=LIVE` can be set. The server refuses to start in LIVE mode if any of this configuration is missing or if demo products are still published.

## How you will use the order dashboard (`/owner/orders`)

- **UPI order:** the customer pays and enters their transaction reference (UTR). Check your **bank account** for the money. Only then press **"Payment received in bank — confirm"**. A UTR on its own is not proof of payment.
- **COD order:** call the customer if needed, then press **"Accept COD order"**. Stock is deducted at this point.
- **Dispatch:** enter the courier name and tracking reference (if you have one), then press **Mark dispatched**, and later **Mark delivered**. For COD, press **Cash collected** once the courier has paid you.
- **Cancel:** enter a reason. For an accepted COD order you must say whether the goods are back on the shelf (stock returned) or not. Paid orders cannot be cancelled here: refund the customer through your bank first.
- **Unpaid orders** with no UTR are released automatically after the hold time.
