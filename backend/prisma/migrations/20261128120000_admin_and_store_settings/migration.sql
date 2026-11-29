-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "paymentQrPayloadSnapshot" TEXT,
ADD COLUMN     "paymentQrUrlSnapshot" VARCHAR(500),
ADD COLUMN     "paymentQrVersion" INTEGER;

-- AlterTable
ALTER TABLE "product_variants" ADD COLUMN     "discountType" VARCHAR(20),
ADD COLUMN     "discountValue" DECIMAL(10,2),
ADD COLUMN     "isArchived" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "isArchived" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "admin_accounts" (
    "id" UUID NOT NULL,
    "username" VARCHAR(50) NOT NULL,
    "passwordHash" VARCHAR(255) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastLoginAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "admin_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_sessions" (
    "id" UUID NOT NULL,
    "adminId" UUID NOT NULL,
    "tokenHash" VARCHAR(64) NOT NULL,
    "expiresAt" TIMESTAMPTZ(6) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "store_settings" (
    "id" VARCHAR(20) NOT NULL DEFAULT 'default',
    "merchantUpiVpa" VARCHAR(100),
    "merchantUpiName" VARCHAR(150),
    "paymentQrImageUrl" VARCHAR(500),
    "paymentQrPayload" TEXT,
    "paymentQrVersion" INTEGER NOT NULL DEFAULT 1,
    "paymentQrUpdatedAt" TIMESTAMPTZ(6),
    "supportEmail" VARCHAR(255),
    "supportPhone" VARCHAR(50),
    "supportWhatsapp" VARCHAR(50),
    "orderMode" VARCHAR(20) NOT NULL DEFAULT 'DISABLED',
    "minOrderMerchandiseSubtotal" DECIMAL(10,2) NOT NULL DEFAULT 999.00,
    "deliveryRatePerKg" DECIMAL(10,2) NOT NULL DEFAULT 60.00,
    "deliveryBillingMethod" VARCHAR(20) NOT NULL DEFAULT 'CEIL_KG',
    "packagingWeightGrams" INTEGER NOT NULL DEFAULT 100,
    "deliveryRulesApproved" BOOLEAN NOT NULL DEFAULT false,
    "reservationMinutes" INTEGER NOT NULL DEFAULT 120,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "store_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_qr_audit_logs" (
    "id" UUID NOT NULL,
    "adminId" UUID NOT NULL,
    "previousPayload" TEXT,
    "newPayload" TEXT NOT NULL,
    "previousImageUrl" VARCHAR(500),
    "newImageUrl" VARCHAR(500) NOT NULL,
    "version" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_qr_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inventory_adjustments" (
    "id" UUID NOT NULL,
    "variantId" UUID NOT NULL,
    "adminId" UUID NOT NULL,
    "previousQuantity" INTEGER NOT NULL,
    "newQuantity" INTEGER NOT NULL,
    "reason" VARCHAR(255) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inventory_adjustments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "admin_accounts_username_key" ON "admin_accounts"("username");

-- CreateIndex
CREATE UNIQUE INDEX "admin_sessions_tokenHash_key" ON "admin_sessions"("tokenHash");

-- CreateIndex
CREATE INDEX "admin_sessions_tokenHash_idx" ON "admin_sessions"("tokenHash");

-- CreateIndex
CREATE INDEX "admin_sessions_adminId_idx" ON "admin_sessions"("adminId");

-- CreateIndex
CREATE INDEX "admin_sessions_expiresAt_idx" ON "admin_sessions"("expiresAt");

-- CreateIndex
CREATE INDEX "payment_qr_audit_logs_adminId_idx" ON "payment_qr_audit_logs"("adminId");

-- CreateIndex
CREATE INDEX "payment_qr_audit_logs_createdAt_idx" ON "payment_qr_audit_logs"("createdAt");

-- CreateIndex
CREATE INDEX "inventory_adjustments_variantId_idx" ON "inventory_adjustments"("variantId");

-- CreateIndex
CREATE INDEX "inventory_adjustments_adminId_idx" ON "inventory_adjustments"("adminId");

-- CreateIndex
CREATE INDEX "inventory_adjustments_createdAt_idx" ON "inventory_adjustments"("createdAt");

-- AddForeignKey
ALTER TABLE "admin_sessions" ADD CONSTRAINT "admin_sessions_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "admin_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_qr_audit_logs" ADD CONSTRAINT "payment_qr_audit_logs_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "admin_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_adjustments" ADD CONSTRAINT "inventory_adjustments_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "product_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventory_adjustments" ADD CONSTRAINT "inventory_adjustments_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "admin_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
