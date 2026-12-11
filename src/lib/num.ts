export const n = (v: string | number | null | undefined) => (v == null || v === "" ? 0 : Number(v));

export function money(v: number, currency = "NGN") {
  const sym = currency === "NGN" ? "₦" : currency === "USD" ? "$" : "";
  return `${v < 0 ? "-" : ""}${sym}${Math.abs(v).toLocaleString("en-NG", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`;
}

export function pct(v: number | null) {
  if (v == null || !Number.isFinite(v)) return "—";
  return `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`;
}

/** ISO date (YYYY-MM-DD) for `days` ago. */
export const isoDaysAgo = (days: number) => new Date(Date.now() - days * 864e5).toISOString().slice(0, 10);
/** How many days old a YYYY-MM-DD date is. */
export const ageDays = (day: string) => (Date.now() - new Date(day).getTime()) / 864e5;
/** Milliseconds since a date. */
export const msSince = (d: Date | string) => Date.now() - (typeof d === "string" ? Date.parse(d) : d.getTime());
/** A Date `days` days ago. */
export const daysAgo = (days: number) => new Date(Date.now() - days * 864e5);
