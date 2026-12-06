const SYMBOLS: Record<string, string> = { NGN: "₦", GHS: "GH₵", KES: "KSh", ZAR: "R", USD: "$", GBP: "£", EUR: "€" };

/** Format minor units (e.g. kobo) for display. */
export function formatMoney(minor: number, currency: string) {
  const major = minor / 100;
  const symbol = SYMBOLS[currency] ?? `${currency} `;
  return `${symbol}${major.toLocaleString("en-US", { minimumFractionDigits: major % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
}

/** Parse a major-unit string from a form ("15000" or "15,000.50") into minor units. */
export function parseMoney(input: string) {
  const n = Number(String(input).replace(/,/g, ""));
  if (!Number.isFinite(n) || n < 0) throw new Error("Invalid amount");
  return Math.round(n * 100);
}

export const INTERVAL_LABEL = { MONTHLY: "month", QUARTERLY: "quarter", YEARLY: "year" } as const;

export function addInterval(date: Date, interval: keyof typeof INTERVAL_LABEL) {
  const d = new Date(date);
  const months = interval === "MONTHLY" ? 1 : interval === "QUARTERLY" ? 3 : 12;
  const day = d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth() + months);
  // Clamp (e.g. Jan 31 + 1 month → Feb 28, not Mar 3)
  if (d.getUTCDate() < day) d.setUTCDate(0);
  return d;
}
