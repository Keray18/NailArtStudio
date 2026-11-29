/** Formats rupees for display: whole amounts without decimals, otherwise exactly two places. */
export function formatINR(amount: number): string {
  const paise = Math.round(amount * 100);
  const rupees = paise / 100;
  const hasFraction = paise % 100 !== 0;
  return `₹${rupees.toLocaleString("en-IN", {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}
