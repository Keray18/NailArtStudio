# AGENTS.md — The Nail Lounge Engineering Log

## Project Mission & Identity
The Nail Lounge is a small beauty and press-on nail e-commerce business based in Abohar, Punjab, India.
This document tracks engineering decisions, architecture state, module changes, defect resolutions, and verification results.

---

## Architecture Blueprint
- **Frontend:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS
- **Backend:** Node.js, Express, TypeScript, Zod, Prisma ORM
- **Database:** PostgreSQL 18
- **Authentication:** Single-admin account (`AdminAccount` & `AdminSession`), password hashing via bcrypt (salt rounds 10), HttpOnly session cookies (`tnl_admin_session`), double-submit CSRF cookie & header (`tnl_admin_csrf` & `x-admin-csrf`), login rate limiting (5 attempts per 15 min), CLI provisioning (`npm run admin:provision`).
- **Payment Method:** Strictly Manual UPI QR payment only (no payment gateways, no Cash on Delivery). Merchant uploads payment QR in admin settings with server-side QR decode validation (`jsqr`).
- **Order Policy:** Minimum merchandise subtotal INR 999 (excluding delivery charges). Terminology strictly "Delivery charges" across all customer journeys.
- **Delivery Rate:** Courier partner rate of INR 60/kg based on parcel weight (item weights + packaging allowance, ceiling rounded).

---

## Log of Implementation Blocks

### Block 0: Sprint Inception & Baseline Audit (2026-11-28)
- **Work:** Inspected git repository, Prisma schema, backend/frontend packages, and test suites.
- **Affected Modules:** Backend tests, frontend tests, package dependencies.
- **Decisions:** 
  - Installed `bcryptjs` and `@types/bcryptjs` for secure password hashing.
  - Installed `jsqr`, `pngjs`, and `jpeg-js` for server-side UPI QR code decoding and validation.
  - Installed `cookie-parser` and `multer` for admin session cookies and file uploads.
- **Verification Results:** 
  - Baseline backend test suite: 13 test files passed, 155 tests passed.
  - Baseline frontend test suite: 4 test files passed, 27 tests passed.

### Block 1 & 2: Database Schema & Migration (2026-11-28)
- **Work:** Added dedicated models for single-admin authentication (`AdminAccount`, `AdminSession`), store configuration (`StoreSettings`), payment QR audits (`PaymentQrAuditLog`), inventory adjustment history (`InventoryAdjustment`), variant discounts (`discountType`, `discountValue`), and order payment QR snapshots.
- **Affected Modules:** `backend/prisma/schema.prisma`, `backend/prisma/migrations/20261128120000_admin_and_store_settings/migration.sql`.
- **Decisions:** 
  - Admin authentication model uses opaque random token hash for revocable sessions.
  - Discount model on variant supports both `PERCENTAGE` and `FIXED_PRICE` with authoritative server calculation.
  - Product archival supported via `isArchived` flag to preserve historical order references.
  - Applied migration `20261128120000_admin_and_store_settings` and regenerated Prisma Client.
- **Verification Results:** Migration deployed successfully; Prisma Client generated cleanly.

### Block 3: Backend Admin Authentication & Security Infrastructure (2026-11-28)
- **Work:** Implemented single-admin account provisioning CLI, bcrypt authentication, opaque session management, double-submit cookie CSRF validation middleware, and rate-limiting defense.
- **Affected Modules:** 
  - `backend/src/scripts/provisionAdmin.ts` (`npm run admin:provision`)
  - `backend/src/modules/admin/auth/adminAuth.service.ts`
  - `backend/src/modules/admin/auth/adminAuth.controller.ts`
  - `backend/src/modules/admin/auth/adminAuth.routes.ts`
  - `backend/src/middleware/adminAuth.middleware.ts`
- **Decisions:** 
  - Single-account rule strictly enforced at database and provisioning level. Subsequent provisions update password and revoke existing sessions rather than creating multiple admins.
  - Double submit CSRF cookie (`tnl_admin_csrf`) required on all mutating administrative HTTP methods (`POST`, `PATCH`, `PUT`, `DELETE`).
- **Verification Results:** Admin provisioned (`admin`); unit and integration tests passing.

### Block 4: Backend Admin Backoffice APIs (2026-11-28)
- **Work:** Built authenticated REST modules for studio overview, product CRUD, inventory adjustments, discount campaigns, store settings, order management, and secure media uploads.
- **Affected Modules:**
  - `backend/src/modules/admin/overview/` (real-time metrics, order queues, stock attention)
  - `backend/src/modules/admin/products/` (product list, details, creation, publish toggle, safe archive)
  - `backend/src/modules/admin/inventory/` (physical stock vs reserved vs ATS, atomic adjustment preventing reduction below reservations, audit log in `inventory_adjustments`)
  - `backend/src/modules/admin/discounts/` (percentage & fixed sale price per variant, authoritative pricing calculation)
  - `backend/src/modules/admin/settings/` (store configuration, payment QR upload with password re-auth & `jsqr` decode validation)
  - `backend/src/modules/admin/orders/` (order lifecycle management, payment confirmation, dispatch tracking, cancellation with stock release)
  - `backend/src/modules/admin/media/` (magic-byte validated media upload)
  - `backend/src/modules/store/store.routes.ts` (public non-secret configuration merged with database store settings)
- **Verification Results:** All admin routes fully typechecked and covered by automated test suite (`backend/__tests__/admin.test.ts` - 11/11 tests passing).

### Block 5: Dedicated Frontend Admin Dashboard UI (2026-11-28)
- **Work:** Implemented isolated Admin Dashboard in Next.js App Router (`/admin/*`) completely separated from customer layout (Header and Footer excluded via `StorefrontShell`).
- **Affected Modules:**
  - `frontend/src/components/layout/StorefrontShell.tsx`
  - `frontend/src/app/layout.tsx`
  - `frontend/src/services/adminService.ts`
  - `frontend/src/app/admin/layout.tsx` (sidebar navigation, responsive mobile menu, admin user status, sign out)
  - `frontend/src/app/admin/login/page.tsx` (admin sign in)
  - `frontend/src/app/admin/page.tsx` (operations overview, metrics cards, recent orders, stock attention)
  - `frontend/src/app/admin/orders/page.tsx` & `[id]/page.tsx` (order management, UTR verification, dispatch tracking, order detail view)
  - `frontend/src/app/admin/products/page.tsx`, `new/page.tsx`, `[id]/edit/page.tsx` (catalogue management, variant configuration, media upload, safe archive)
  - `frontend/src/app/admin/inventory/page.tsx` (stock management, ATS calculation, stock adjustment modal, audit history)
  - `frontend/src/app/admin/discounts/page.tsx` (percentage & fixed pricing editor, live customer price preview)
  - `frontend/src/app/admin/settings/page.tsx` (store settings, payment QR upload with password re-auth & VPA verification)
- **Verification Results:** Next.js production build succeeded with zero errors across all 22 static and dynamic routes.

### Block 6: Customer Checkout & Storefront Remediation (2026-11-28)
- **Work:** Fully eliminated Cash on Delivery (COD) across checkout; enforced ₹999 minimum order on discounted effective prices; integrated retry for delivery quote failures; connected active store configuration; enhanced order confirmation with verified UPI QR display and token-protected order status.
- **Affected Modules:**
  - `frontend/src/app/checkout/page.tsx` (strictly manual UPI QR only; retry button on quote error; stable idempotency keys)
  - `frontend/src/app/cart/page.tsx` (verified zero coupon / STUDIO10 logic; strict ₹999 merchandise threshold)
  - `frontend/src/app/order-confirmation/[orderNumber]/page.tsx` (clear UPI payment instructions, dynamic QR code image, UTR submission, persistent token-protected status flow)
- **Verification Results:** Frontend Vitest suite passing 100% (4 test files, 27 tests).

### Block 7: Automated Test Suite & Build Verification (2026-11-28)
- **Backend Type-Check:** `npm --prefix backend run type-check` (Exit code 0).
- **Backend Test Suite:** `npm --prefix backend test` (14 test files passed, 166 tests passed).
- **Frontend Type-Check:** `npm --prefix frontend run type-check` (Exit code 0).
- **Frontend Test Suite:** `npm --prefix frontend test` (4 test files passed, 27 tests passed).
- **Frontend Production Build:** `npm --prefix frontend run build` (Exit code 0; 22 routes compiled).
- **Backend Production Build:** `npm --prefix backend run build` (Exit code 0).

### Block 8: Temporary Client Demonstration Deployment Fix (2026-11-29)
- **Work:** 
  - Diagnosed and resolved deployed backend database connectivity failure (`Can't reach database server at localhost:5432`). Added automated cloud database URL fallback detection in `backend/src/config/env.ts` and `backend/api/index.ts` so `localhost` is never selected on hosted Vercel environments. Passed authoritative datasource configuration to `PrismaClient`.
  - Resolved serverless filesystem crash on Vercel by isolating media and QR uploads to `/tmp/uploads` with safe error boundaries in `adminMedia.controller.ts`, `adminSettings.service.ts`, and `app.ts`.
  - Configured same-origin Next.js rewrites (`/api/v1/:path*` -> `${backend}/api/v1/:path*`) in `frontend/next.config.ts` to eliminate cross-subdomain third-party cookie restrictions in modern browsers.
  - Updated admin session and CSRF cookie policy to `SameSite=None; Secure` in production to support direct cross-origin and same-origin proxy scenarios.
  - Created and executed `backend/prisma/seedDemo.ts` on the hosted PostgreSQL database (`db.prisma.io:5432`), successfully populating 39 products, 48 variants with weights, 48 inventory records, 41 images, 5 categories, 4 collections, and demonstration `StoreSettings` in `TEST` mode.
  - Provisioned demonstration single-admin account (`admin` / `NailLoungeDemo2026!`).
  - Hardened error handling in `health.controller.ts` (removed Prisma stack traces and internal host leaks) and enhanced `frontend/src/app/shop/page.tsx` with user-friendly error state distinguishing connection failures from empty search results.
- **Affected Modules:**
  - `backend/src/config/env.ts`
  - `backend/src/lib/prisma.ts`
  - `backend/api/index.ts`
  - `backend/src/modules/admin/media/adminMedia.controller.ts`
  - `backend/src/modules/admin/settings/adminSettings.service.ts`
  - `backend/src/modules/admin/auth/adminAuth.controller.ts`
  - `backend/src/modules/health/health.controller.ts`
  - `backend/prisma/seedDemo.ts`
  - `frontend/next.config.ts`
  - `frontend/src/services/adminService.ts`
  - `frontend/src/services/apiClient.ts`
  - `frontend/src/components/catalog/ProductGrid.tsx`
  - `frontend/src/app/shop/page.tsx`
  - `frontend/.env.production`
- **Verification Results:**
  - Backend Type-Check: Passed (Exit code 0).
  - Backend Test Suite: 14 test files passed, 166 tests passed.
  - Frontend Type-Check: Passed (Exit code 0).
  - Frontend Test Suite: 4 test files passed, 27 tests passed.
  - Frontend Production Build: Passed (Exit code 0; 22 routes compiled).

### Block 9: Deployed Admin Session & Same-Origin Proxy Fix (2026-11-29)
- **Root Cause Analysis:**
  - Client-side code in `frontend/src/services/adminService.ts` and `frontend/src/services/apiClient.ts` resolved API endpoints from `process.env.NEXT_PUBLIC_API_URL` (`https://nail-art-studio-seven.vercel.app/api/v1`), hardcoding direct cross-origin calls in browser bundles.
  - Cross-site fetch calls from `nail-art-studio-5qxx.vercel.app` to `nail-art-studio-seven.vercel.app` triggered CORS preflights and failed third-party cookie restrictions across modern browsers because both domains are separate subdomains under the Public Suffix List (`.vercel.app`).
  - Next.js rewrite in `next.config.ts` had a circular rewrite vulnerability if `NEXT_PUBLIC_API_URL` was relative, rewriting `/api/v1/:path*` to `""/api/v1/:path*`.
  - In `frontend/src/app/admin/login/page.tsx`, `login` immediately triggered `router.replace("/admin")` without verifying that the session cookie was established and valid. In `frontend/src/app/admin/layout.tsx`, the subsequent session check failed with 401, immediately redirecting back to `/admin/login`, creating a silent reload/redirect loop.
  - Sub-route navigation in `AdminLayout` re-triggered full-screen re-authentication due to `pathname` dependency in `useEffect`.
- **Work & Code Changes:**
  - **Enforced Same-Origin Browser API Requests:**
    - Updated `frontend/src/services/adminService.ts` and `frontend/src/services/apiClient.ts`: When `typeof window !== "undefined"` (in the browser), requests unconditionally target relative `/api/v1` via `new URL(normalizedPath, window.location.origin)`. Environment variables cannot silently override this in client bundles.
    - Updated `frontend/next.config.ts`: Safeguarded rewrite destination to always fallback to `https://nail-art-studio-seven.vercel.app` so relative `NEXT_PUBLIC_API_URL` can never cause circular proxy loops.
  - **Repaired Session Cookie & CSRF Architecture:**
    - Updated `backend/src/modules/admin/auth/adminAuth.controller.ts`: Configured `SameSite=Lax`, `Secure: isProd`, `Path=/`, and omitted `Domain` attribute so cookies are strictly host-scoped to the frontend proxy origin.
    - Added in-memory fallback CSRF token synchronization in `adminService.ts` alongside cookie extraction.
  - **Repaired Frontend Authentication Lifecycle:**
    - In `frontend/src/app/admin/login/page.tsx`: After `adminService.login()`, the page performs authoritative `adminService.getSession()` verification before navigating to `/admin`. Added automatic redirect to `/admin` if the administrator is already authenticated.
    - In `frontend/src/app/admin/layout.tsx`: Removed `pathname` from `useEffect` dependencies so navigating between admin tabs (`/admin/orders`, `/admin/products`, `/admin/inventory`, `/admin/settings`) retains state without re-triggering loading spinners or redirect race conditions.
  - **Updated Environment Configurations:**
    - `frontend/.env.production`: Configured `NEXT_PUBLIC_API_URL=/api/v1` and `BACKEND_INTERNAL_URL=https://nail-art-studio-seven.vercel.app`.
- **Affected Modules:**
  - `frontend/src/services/adminService.ts`
  - `frontend/src/services/apiClient.ts`
  - `frontend/next.config.ts`
  - `frontend/src/app/admin/login/page.tsx`
  - `frontend/src/app/admin/layout.tsx`
  - `backend/src/modules/admin/auth/adminAuth.controller.ts`
  - `frontend/.env.production`
- **Verification Results:**
  - Backend Type-Check: Passed (Exit code 0).
  - Backend Test Suite: 14 test files passed, 166 tests passed.
  - Frontend Type-Check: Passed (Exit code 0).
  - Frontend Test Suite: 4 test files passed, 27 tests passed.
  - Frontend Production Build: Passed (Exit code 0; 22 routes compiled cleanly).
