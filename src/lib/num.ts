export const n = (v: string | number | null | undefined) => (v == null || v === "" ? 0 : Number(v));

export function money(v: number, currency = "NGN") {
  const sym = currency === "NGN" ? "₦" : currency === "USD" ? "$" : "";
  return `${v < 0 ? "-" : ""}${sym}${Math.abs(v).toLocaleString("en-NG", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`;
}

export function pct(v: number | null) {
  if (v == null || !Number.isFinite(v)) return "—";
  return `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`;
}
