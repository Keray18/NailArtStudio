#!/usr/bin/env bash
# Private-test backend configuration for browser E2E. NOT merchant configuration.
set -euo pipefail
HERE="$(cd "$(dirname "$0")/.." && pwd)"
cd "$HERE/../backend"
if [ ! -f "$HERE/.owner-secret" ]; then
  node -e "process.stdout.write(require('crypto').randomBytes(32).toString('base64url'))" > "$HERE/.owner-secret"
fi
export DATABASE_URL="$(node -e "require('dotenv').config();const u=new URL(process.env.DATABASE_URL);u.pathname='/the_nail_lounge_test';console.log(u.toString())")"
export NODE_ENV=development PORT=4100 FRONTEND_ORIGIN=http://localhost:3100
export RATE_LIMIT_MAX_REQUESTS=100000 LOG_LEVEL=info
export ORDER_MODE=PRIVATE_TEST
export DELIVERY_ENABLED=true DELIVERY_RATE_PER_KG=60 DELIVERY_BILLING_METHOD=CEIL_KG PACKAGING_WEIGHT_GRAMS=100 DELIVERY_RULES_APPROVED=false
export UPI_ENABLED=true MERCHANT_UPI_VPA=test.merchant@testupi MERCHANT_UPI_NAME="TEST MERCHANT - NOT REAL"
export COD_ENABLED=true
export OWNER_SECRET_KEY="$(cat "$HERE/.owner-secret")"
exec npx tsx src/server.ts
