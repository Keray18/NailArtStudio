-- Order lifecycle & inventory integrity (Nov 28 2026 remediation)

-- AlterEnum: terminal status for unpaid orders whose reservation window lapsed
ALTER TYPE "OrderStatus" ADD VALUE 'EXPIRED';

-- Variant weight must be measured explicitly (no silent 40 g default for new variants)
ALTER TABLE "product_variants" ALTER COLUMN "weightGrams" DROP DEFAULT;
ALTER TABLE "product_variants" ADD CONSTRAINT "product_variants_weight_positive"
  CHECK ("weightGrams" IS NULL OR "weightGrams" > 0);

-- Inventory can never go negative
ALTER TABLE "product_inventories" ADD CONSTRAINT "product_inventories_quantity_nonnegative"
  CHECK ("quantity" >= 0);
ALTER TABLE "product_inventories" ADD CONSTRAINT "product_inventories_reserved_nonnegative"
  CHECK ("reservedQuantity" >= 0);

-- Order lifecycle columns
ALTER TABLE "orders"
  ADD COLUMN "inventoryState" VARCHAR(20) NOT NULL DEFAULT 'RESERVED',
  ADD COLUMN "idempotencyFingerprint" VARCHAR(64),
  ADD COLUMN "isTestOrder" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "cancellationReason" VARCHAR(300);

-- Backfill inventory state for pre-existing orders from their legacy status
UPDATE "orders" SET "inventoryState" = 'ALLOCATED' WHERE "paymentStatus" = 'PAID';
UPDATE "orders" SET "inventoryState" = 'RELEASED'
  WHERE "status" = 'CANCELLED' AND "paymentStatus" <> 'PAID';
-- Orders containing development fixture SKUs can only have come from testing
UPDATE "orders" SET "isTestOrder" = true
  WHERE "id" IN (SELECT "orderId" FROM "order_items" WHERE "sku" LIKE 'FIX-%');

ALTER TABLE "orders" ADD CONSTRAINT "orders_inventory_state_valid"
  CHECK ("inventoryState" IN ('RESERVED', 'ALLOCATED', 'RELEASED', 'RESTOCKED'));

CREATE INDEX "orders_status_inventoryState_expiresAt_idx" ON "orders"("status", "inventoryState", "expiresAt");
