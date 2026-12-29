const wholeRupeeFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

const decimalRupeeFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Formats an integer amount in whole paise to Indian Rupees (e.g. 26000 -> "₹260").
 * Always keeps money math in integer paise; formatting only happens at the UI edge.
 */
export function formatINR(paise: number): string {
  const safePaise = Number.isFinite(paise) ? Math.round(paise) : 0;
  if (safePaise % 100 === 0) {
    return wholeRupeeFormatter.format(safePaise / 100);
  }
  return decimalRupeeFormatter.format(safePaise / 100);
}

/**
 * Converts a user-entered rupee string (e.g. "260" or "260.50") into integer paise.
 * Returns null if invalid or negative.
 */
export function rupeesToPaise(input: string): number | null {
  const cleaned = input.trim().replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    return null;
  }
  const [rupeesPart, paisePart = ""] = cleaned.split(".");
  const rupees = Number(rupeesPart);
  const paise = Number(paisePart.padEnd(2, "0"));
  if (!Number.isSafeInteger(rupees) || !Number.isSafeInteger(paise)) {
    return null;
  }
  return rupees * 100 + paise;
}
