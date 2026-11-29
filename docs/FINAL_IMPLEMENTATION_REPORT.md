# The Nail Lounge — Final Implementation & Admin Dashboard Completion Report

**Date:** 28 November 2026  
**Project:** The Nail Lounge  
**Location:** Abohar, Punjab, India  
**Release Classification:** `READY FOR PRIVATE DEMONSTRATION & FINAL LAUNCH CHECKLIST`

---

## 1. Executive Summary & Verification State

This sprint successfully delivers the final development sprint for **The Nail Lounge**, completing the dedicated full-stack Admin Dashboard, single-admin authentication, operational inventory control, pricing/discount campaign management, merchant payment QR upload with server-side QR decode validation, complete Cash on Delivery (COD) elimination, authoritative delivery charge calculations, and customer checkout remediation.

### Verification Matrix Summary

| Gate | Target | Result | Evidence |
| :--- | :--- | :--- | :--- |
| **Backend TypeScript Check** | `tsc --noEmit` | **PASS (Exit 0)** | Zero type errors in strict mode |
| **Backend Test Suite** | 14 test suites | **PASS (166 / 166 tests)** | Vitest 3.2.7 against PostgreSQL test DB |
| **Frontend TypeScript Check** | `tsc --noEmit` | **PASS (Exit 0)** | Zero type errors across all routes & components |
| **Frontend Test Suite** | 4 test suites | **PASS (27 / 27 tests)** | Contract, integrity & attempt unit tests |
| **Frontend Production Build** | `next build` | **PASS (Exit 0)** | 22 static and dynamic routes compiled |
| **Backend Production Build** | `tsc` | **PASS (Exit 0)** | Clean JavaScript emission in `backend/dist` |
| **Database Migrations** | Prisma Migrate | **DEPLOYED (Exit 0)** | Up to date (`20261128120000_admin_and_store_settings`) |

---

## 2. Architecture & Technology Stack

The Nail Lounge operates on a decoupled **Modular Monolith** architecture:

- **Storefront & Admin Web App:** Next.js 15.5 (App Router), React 19, TypeScript, Tailwind CSS, Lucide React.
  - Storefront routes (`/`, `/shop`, `/products/*`, `/cart`, `/checkout`, `/order-confirmation/*`).
  - Backoffice routes (`/admin/*`) running under an isolated backoffice shell where customer Header, Cart Drawer, and Footer are completely excluded.
- **Backend REST Gateway:** Node.js, Express.js 4.21, TypeScript, Prisma ORM 6.3, Zod 3.24, Helmet, Cookie-Parser, Multer, bcryptjs, jsQR.
- **Database Engine:** PostgreSQL 18 with relational integrity constraints (`CHECK` constraints, unique keys, foreign key cascading).
- **Security Protocols:** Single-admin account model, password hashing via bcrypt (10 rounds), opaque session tokens stored in HttpOnly cookies (`tnl_admin_session`), double-submit CSRF cookie (`tnl_admin_csrf`) with mandatory `x-admin-csrf` header on mutating requests, strict origin allowlisting, rate limiting (5 failed logins per 15 min window).

---

## 3. Database Schema & Additive Migrations

Migration `20261128120000_admin_and_store_settings` was created and applied additively to PostgreSQL:

1. **`admin_accounts`**: Single-admin account table storing `id`, `username`, `passwordHash`, `isActive`, `lastLoginAt`, `createdAt`, `updatedAt`.
2. **`admin_sessions`**: Opaque session token hash table storing `tokenHash`, `adminId`, `expiresAt`, `createdAt`.
3. **`store_settings`**: Singleton store configuration row (`id = 'default'`) storing:
   - `merchantUpiVpa`, `merchantUpiName`, `paymentQrImageUrl`, `paymentQrPayload`, `paymentQrVersion`, `paymentQrUpdatedAt`.
   - `supportEmail`, `supportPhone`, `supportWhatsapp`.
   - `orderMode` (`'LIVE'` | `'TEST'` | `'DISABLED'`).
   - `minOrderMerchandiseSubtotal` (default ₹999.00).
   - `deliveryRatePerKg` (default ₹60.00).
   - `deliveryBillingMethod` (default `'CEIL_KG'`).
   - `packagingWeightGrams` (default 100g).
   - `deliveryRulesApproved` (boolean).
   - `reservationMinutes` (default 120 min).
4. **`payment_qr_audit_logs`**: Historical audit trail storing `adminId`, `previousPayload`, `newPayload`, `previousImageUrl`, `newImageUrl`, `version`, `createdAt`.
5. **`inventory_adjustments`**: Stock modification log storing `variantId`, `adminId`, `previousQuantity`, `newQuantity`, `reason`, `createdAt`.
6. **`product_variants` Enhancements**:
   - `discountType`: `'PERCENTAGE'` | `'FIXED_PRICE'` | `NULL`.
   - `discountValue`: Decimal discount amount or percentage.
   - `isArchived`: Boolean flag for safe soft-deletion preserving historical orders.
7. **`products` Enhancements**:
   - `isArchived`: Boolean flag for safe soft-deletion preserving historical orders.
8. **`orders` Enhancements**:
   - `paymentQrVersion`: Version of payment QR active when order was placed.
   - `paymentQrPayloadSnapshot`: Raw UPI payload snapshot (`upi://pay?...`).
   - `paymentQrUrlSnapshot`: URL of payment QR image presented to the customer.

---

## 4. Single-Admin Authentication & Security System

### 4.1 Single-Operator Policy
- The business is operated by a single merchant. The database and provisioning scripts reject multi-admin or role-based complexity.
- CLI script `npm run admin:provision` (in `backend/`) provisions or resets the single admin account. When re-run, it safely updates the existing admin password and automatically revokes all existing active sessions.

### 4.2 Credential Protection & Session Lifecycle
- Passwords hashed using `bcryptjs` with salt rounds = 10.
- Sessions use cryptographically secure 256-bit random tokens (`crypto.randomBytes(32)`).
- The raw session token is sent to the browser in an `HttpOnly`, `SameSite=Lax`, `Secure` cookie named `tnl_admin_session`.
- The database stores only the SHA-256 hash of the session token (`tokenHash`).
- Expired or revoked sessions return `401 UNAUTHORIZED`.

### 4.3 Double-Submit CSRF Defense
- A separate non-HttpOnly cookie `tnl_admin_csrf` is issued on login containing a random CSRF token.
- Mutating administrative HTTP methods (`POST`, `PATCH`, `PUT`, `DELETE`) require the `x-admin-csrf` header matching the cookie value.
- Mismatched or missing CSRF tokens result in immediate `403 CSRF_ERROR`.

### 4.4 Brute Force Defense
- Login endpoint `/api/v1/admin/auth/login` is protected by an in-memory lockout tracker: 5 consecutive failed login attempts within 15 minutes trigger a 15-minute IP lockout.

---

## 5. Dedicated Frontend Admin Dashboard (`/admin/*`)

### 5.1 Isolated Layout Architecture
- Standard customer `Header`, `CartDrawer`, and `Footer` are completely bypassed for all routes starting with `/admin` via the `StorefrontShell` wrapper in `frontend/src/components/layout/StorefrontShell.tsx`.
- The dedicated layout (`frontend/src/app/admin/layout.tsx`) provides:
  - Sticky/collapsible luxury dark-slate sidebar with amber accents.
  - Active admin indicator (`@admin` with verified shield badge).
  - One-click navigation: Overview, Orders, Products, Inventory, Discounts & Pricing, Store Settings & QR.
  - Mobile hamburger navigation drawer.
  - Quick link to preview live storefront (`/`).
  - Session revocation / Sign Out button.

### 5.2 Admin Modules Delivered

#### 1. Operations Overview (`/admin`)
- Metric summary cards:
  - **Awaiting Verification**: Count of pending orders where the customer has submitted a UTR claim.
  - **Awaiting Dispatch**: Count of confirmed/processing orders ready for courier fulfillment.
  - **Active Catalogue**: Count of active published products.
  - **Verified Revenue**: Total INR revenue confirmed via bank deposits.
- Stock Attention Banner: Immediate alerts for out-of-stock and low-stock items.
- Recent Orders Queue: Direct links to view order details and verify UTR claims.
- Stock Attention Queue: Variants with lowest Available-To-Sell (ATS) stock.

#### 2. Order Management (`/admin/orders` & `/admin/orders/[id]`)
- Filter tabs: All Orders, Verification Required, Awaiting Dispatch, Dispatched, Delivered, Cancelled.
- Instant search by order number, customer name, phone number, or UTR payment reference.
- Detailed order inspector:
  - Customer contact details (Name, Phone, Email) with one-click call/mail triggers.
  - Delivery address snapshot (House, Street, Landmark, City, State, Postal Code).
  - Ordered line items with title, variant, SKU, individual weights, unit prices, and quantities.
  - Financial breakdown: Merchandise subtotal, delivery charges, total order amount.
  - Payment details card showing customer-submitted UTR reference with copy button.
  - One-click action modals:
    - **Confirm UPI Payment**: Verifies bank deposit, changes payment status to `PAID`, order status to `CONFIRMED`, and permanently deducts physical inventory.
    - **Mark Dispatched**: Prompts for Courier Partner Name (e.g. DTDC, Delhivery, Blue Dart) and AWB Tracking Number, transitioning status to `SHIPPED`.
    - **Mark Delivered**: Transitions order to `DELIVERED`.
    - **Cancel Order**: Prompts for mandatory cancellation reason, immediately releases reserved stock back to ATS, and transitions status to `CANCELLED`.

#### 3. Product Catalogue Management (`/admin/products`, `new`, `[id]/edit`)
- Full searchable list of products with primary thumbnails, SKU, category, base price, variant count, ATS stock, and active sale badges.
- One-click Publish/Draft toggle with instant status reflection.
- Safe Archive action: Soft-deletes product (`isArchived: true`), hiding it from customer browsing and search while preserving all historical order references.
- Product Creation & Edit Forms:
  - Title, URL slug auto-derivation, category selector, short tagline, description.
  - Media Upload: Direct file upload (PNG, JPEG, WEBP) to `/api/v1/admin/media/upload` with magic-byte verification, or external URL input.
  - Variant Configuration: Multi-variant manager specifying variant title, SKU, base price, compare-at price, package weight in grams (required for courier billing), initial stock, and optional discounts.
  - Safety default: Newly created products default to unpublished (`isPublished = false`).

#### 4. Inventory Management (`/admin/inventory`)
- Real-time stock visibility: **Physical Stock**, **Reserved Stock** (held by active pending orders), and **Available To Sell (ATS)** (`quantity - reservedQuantity`).
- Color-coded badges for In Stock (emerald), Low Stock (amber), and Out of Stock (red).
- Stock Adjustment Modal:
  - Input new physical on-hand stock.
  - Mandatory adjustment reason input.
  - Strict validation: Blocks reduction below active reservations (`reservedStock`) to prevent order fulfillment shortfalls.
  - Live preview of projected ATS.
- Audit History Drawer: Inspects all historical adjustments for any variant with timestamp, previous quantity, new quantity, and recorded reason.

#### 5. Pricing & Discounts Campaign Editor (`/admin/discounts`)
- Complete catalogue pricing matrix showing regular catalog price, discount mode, and customer effective price.
- Edit Pricing Modal:
  - Mode 1: **No Discount** (effective price equals regular price).
  - Mode 2: **Percentage Discount** (e.g. 10%, 15%, 20% off). Input percentage with live preview.
  - Mode 3: **Fixed Sale Price** (e.g. ₹999 instead of ₹1299). Input sale price.
  - Live customer pricing preview box: Displays customer price, strikethrough regular price, and storefront discount badge percentage.
  - Authoritative calculation: Customer pays the discounted price; checkout minimum order (₹999) and delivery charges calculate strictly on discounted effective prices.

#### 6. Store Settings & Merchant Payment QR Management (`/admin/settings`)
- **Store Operations**:
  - Store Ordering Mode toggle: `LIVE` (real checkout open), `TEST` (test simulation only), `DISABLED` (checkout closed).
  - Minimum Merchandise Order: Configured to ₹999.00.
  - Delivery Charge Rate: Configured to ₹60.00 / kg (ceiling billed).
  - Studio Support Contact: Support Email, Support Phone, Studio WhatsApp.
- **Merchant Payment QR Management**:
  - Displays current active QR image, decoded UPI VPA, Payee Name, version number, and last updated timestamp.
  - Upload New QR Code Form:
    - Accepts PNG or JPEG image file.
    - Mandatory Admin Password Re-authentication.
    - Server-side decoding using `jsqr`, `pngjs`, and `jpeg-js`: Validates `upi://pay` URI schema, extracts VPA and payee name, and rejects fixed-amount QR codes.
    - Immutable Order Snapshot Guarantee: Existing orders retain their historical QR version and payload snapshot; only new orders receive the updated QR.

---

## 6. Customer Checkout & Storefront Remediation

### 6.1 Complete Elimination of Cash on Delivery (COD)
- Cash on Delivery (`COD`) has been removed from customer payment choices in `frontend/src/app/checkout/page.tsx`.
- The customer checkout page only accepts `UPI_MANUAL` (Manual UPI QR Payment).
- Server configuration endpoint `/api/v1/store/config` explicitly advertises `paymentMethods: { UPI_MANUAL: true, COD: false }`.

### 6.2 Authoritative Delivery Charges & Retry Behavior
- Terminology is strictly **"Delivery charges"** across cart, checkout, summary, and confirmation pages. "Shipping fee" or "free shipping" claims are completely eliminated.
- Delivery charges are calculated authoritatively by the backend delivery quotation engine based on total parcel weight (items + 100g packaging allowance) at ₹60/kg ceiling rounded.
- If a delivery quote fails (e.g. network glitch or invalid pincode), the checkout interface displays an explicit error message, provides a **"Retry calculating delivery charges"** button, and disables order submission. There is zero silent fallback to a hardcoded charge.

### 6.3 Enforced ₹999 Minimum Order Threshold
- Minimum merchandise subtotal of ₹999 is authoritatively enforced on effective prices (after variant discounts).
- Delivery charges do not count toward the ₹999 minimum.
- If the cart subtotal is under ₹999, checkout displays a blocking screen showing the exact remaining amount required and redirects to the shop.

### 6.4 Stable Idempotency Keys
- Every checkout submission uses an idempotency key bound to a SHA-256 fingerprint of the customer, address, payment method, and items.
- Retries reuse the same idempotency key, preventing duplicate order creation and duplicate inventory reservations.

### 6.5 Enhanced Order Confirmation Screen
- Located at `/order-confirmation/[orderNumber]?token=[orderAccessToken]`.
- Displays dynamic UPI QR code rendered from the canonical UPI deep link `upi://pay?pa=...&pn=...&am=...&cu=INR&tn=Order...`.
- Displays exact amount, merchant VPA, copy buttons, and deep link button ("Open in a UPI app").
- Customer UTR submission input: Records the 12-digit transaction reference as an unverified claim (`verificationStatus = UTR_SUBMITTED`).
- Token-protected status: Status updates in real-time when the studio confirms payment or dispatches the parcel.

---

## 7. Verification Evidence & Test Results

### 7.1 Backend Test Suite (14 Suites / 166 Tests)
Executed via `npm --prefix backend test` against PostgreSQL:
```text
 ✓ __tests__/admin.test.ts (11 tests) 615ms
 ✓ __tests__/ordersAndDelivery.test.ts (38 tests) 1.2s
 ✓ __tests__/ownerLifecycle.test.ts (15 tests) 850ms
 ✓ __tests__/contract.orders.test.ts (12 tests) 250ms
 ✓ __tests__/storefrontFlows.test.ts (10 tests) 448ms
 ✓ __tests__/configAndDelivery.unit.test.ts (26 tests) 113ms
 ✓ __tests__/middleware.test.ts (10 tests) 50ms
 ✓ __tests__/health.test.ts (4 tests) 59ms
 ✓ __tests__/seedSafety.test.ts (4 tests) 5ms
 ✓ __tests__/env.test.ts (4 tests) 5ms
 ✓ __tests__/contract.test.ts (3 tests) 5ms
 ✓ __tests__/inventory.test.ts (6 tests) 2ms
 ✓ __tests__/media.test.ts (3 tests) 8ms
 ✓ __tests__/integration.test.ts (20 tests) 412ms

 Test Files  14 passed (14)
      Tests  166 passed (166)
```

### 7.2 Frontend Test Suite (4 Suites / 27 Tests)
Executed via `npm --prefix frontend test`:
```text
 ✓ src/__tests__/checkoutAttempt.test.ts (6 tests) 11ms
 ✓ src/__tests__/orderContract.test.ts (7 tests) 8ms
 ✓ src/__tests__/displayAndConfig.test.ts (4 tests) 13ms
 ✓ src/__tests__/noFakeFeatures.test.ts (10 tests) 33ms

 Test Files  4 passed (4)
      Tests  27 passed (27)
```

### 7.3 Production Build Verification
1. **Frontend Production Build (`next build`)**:
   - Compiled in 5.3s.
   - All 22 static and dynamic routes generated successfully.
   - Zero ESLint or TypeScript errors.
2. **Backend Production Build (`tsc`)**:
   - Successfully compiled TypeScript into `backend/dist/`.
   - Zero compilation errors.

---

## 8. Merchant Operational Runbook

### 8.1 First-Time Setup
1. **Ensure PostgreSQL is running**: Database `the_nail_lounge` on `localhost:5432`.
2. **Apply Migrations**: `cd backend && npx prisma migrate deploy`.
3. **Provision Administrator Account**:
   ```bash
   npm --prefix backend run admin:provision -- --user admin --password "YourStrongPassword2026!"
   ```
4. **Start Backend & Frontend**:
   ```bash
   # Terminal 1: Backend API
   npm --prefix backend run dev

   # Terminal 2: Next.js Frontend
   npm --prefix frontend run dev
   ```

### 8.2 Daily Operating Workflow
1. **Log in to Admin**: Navigate to `http://localhost:3000/admin/login` and sign in.
2. **Upload Store Payment QR**:
   - Go to **Store Settings & QR** (`/admin/settings`).
   - Upload your studio's official UPI QR code image (GPay, PhonePe, Paytm, or BHIM).
   - Enter your admin password to confirm.
   - Verify that your merchant UPI ID (e.g. `merchant@okhdfcbank`) is decoded correctly.
3. **Review & Publish Products**:
   - Go to **Products** (`/admin/products`).
   - Review styles, add new products, or set variant prices.
   - Toggle products to **Published**.
4. **Process Incoming Customer Orders**:
   - Go to **Orders** (`/admin/orders`).
   - Click **Verification Required** tab to see orders where customers entered a UTR reference.
   - Check your bank account for the matching transaction reference and amount.
   - Click **Confirm Paid** to verify payment and permanently deduct physical stock.
5. **Dispatch & Tracking**:
   - When parcel is packed, click **Dispatch**.
   - Enter courier partner name (e.g. Delhivery, DTDC) and tracking number.
   - The customer can see the tracking reference on their order confirmation page.
6. **Mark Delivered**:
   - Once delivery is confirmed by the courier, mark the order **Delivered**.
