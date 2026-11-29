import { Prisma } from "@prisma/client";

/**
 * Exact monetary arithmetic. All calculations are done in integer paise (1 INR = 100 paise)
 * and only converted to rupees at the API / persistence boundary.
 */
export function toPaise(value: Prisma.Decimal | number | string): number {
  const paise = new Prisma.Decimal(value).mul(100);
  if (!paise.isInteger()) {
    throw new Error(`Monetary value ${String(value)} has more than 2 decimal places`);
  }
  return paise.toNumber();
}

/** Integer paise -> decimal string with exactly two places ("1234.50"), safe for Prisma Decimal columns. */
export function paiseToDecimalString(paise: number): string {
  if (!Number.isInteger(paise)) throw new Error(`paise must be an integer (received ${paise})`);
  const sign = paise < 0 ? "-" : "";
  const abs = Math.abs(paise);
  return `${sign}${Math.trunc(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/** Integer paise -> rupees as a JSON number (two decimal places at most). */
export function paiseToRupees(paise: number): number {
  return Number(paiseToDecimalString(paise));
}
