import "server-only";

// Free daily macro series. Brent/WTI/Henry Hub gas from FRED (US Federal Reserve data, no key),
// USD/NGN from open.er-api.com (aggregated rate, not the CBN NFEM official rate).
export const MACRO = {
  brent: { label: "Brent crude", unit: "$/bbl", fred: "DCOILBRENTEU" },
  wti: { label: "WTI crude", unit: "$/bbl", fred: "DCOILWTICO" },
  natgas: { label: "Natural gas (Henry Hub)", unit: "$/MMBtu", fred: "DHHNGSP" },
  usdngn: { label: "US dollar in naira", unit: "₦ per $", fred: null },
} as const;
export type MacroKey = keyof typeof MACRO;

export async function fredSeries(id: string, sinceDays = 800): Promise<{ day: string; value: number }[]> {
  const since = new Date(Date.now() - sinceDays * 864e5).toISOString().slice(0, 10);
  const res = await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&cosd=${since}`, { cache: "no-store", headers: { "User-Agent": "MktLens/1.0" } });
  if (!res.ok) throw new Error(`FRED ${id} HTTP ${res.status}`);
  return (await res.text()).trim().split("\n").slice(1).map((l) => l.split(",")).map(([d, v]) => ({ day: d, value: Number(v) }))
    .filter((r) => /^\d{4}-\d{2}-\d{2}$/.test(r.day) && Number.isFinite(r.value) && r.value > 0);
}

export async function usdNgn(): Promise<{ day: string; value: number }> {
  const res = await fetch("https://open.er-api.com/v6/latest/USD", { cache: "no-store" });
  if (!res.ok) throw new Error(`FX HTTP ${res.status}`);
  const j = await res.json() as { rates?: Record<string, number>; time_last_update_unix?: number };
  const v = j.rates?.NGN;
  if (!v) throw new Error("FX: no NGN rate");
  return { day: new Date((j.time_last_update_unix ?? Date.now() / 1000) * 1000).toISOString().slice(0, 10), value: v };
}

/** Facts checked by hand from official sources. Shown with their source link; editable on the Data page. */
export const SEED_FACTS = [
  { key: "mpr", value: 23, asOf: "2026-11-24", sourceUrl: "https://www.channelstv.com/2026/11/24/cbn-retains-interest-rate-at-23-as-inflation-drops-to-14-06/", note: "Held at the 308th MPC meeting (23-24 Nov 2026)." },
  { key: "corridor", text: "+50 / -300 bps around MPR", asOf: "2026-11-24", sourceUrl: "https://www.channelstv.com/2026/11/24/cbn-retains-interest-rate-at-23-as-inflation-drops-to-14-06/" },
  { key: "crr", value: 45, asOf: "2026-11-24", sourceUrl: "https://www.channelstv.com/2026/11/24/cbn-retains-interest-rate-at-23-as-inflation-drops-to-14-06/", note: "Deposit money banks (merchant banks 16%)." },
  { key: "inflation", value: 14.63, asOf: "2026-09-30", sourceUrl: "https://www.channelstv.com/2026/11/24/cbn-retains-interest-rate-at-23-as-inflation-drops-to-14-06/", note: "September 2026 headline (NBS)." },
  { key: "inflation", value: 14.06, asOf: "2026-10-31", sourceUrl: "https://gazettengr.com/nigerias-inflation-rate-dropped-to-14-06-in-october-nbs/", note: "October 2026 headline (NBS)." },
  { key: "core_inflation", value: 10.78, asOf: "2026-10-31", sourceUrl: "https://www.channelstv.com/2026/11/24/cbn-retains-interest-rate-at-23-as-inflation-drops-to-14-06/" },
  { key: "food_inflation", value: 19.13, asOf: "2026-10-31", sourceUrl: "https://www.channelstv.com/2026/11/24/cbn-retains-interest-rate-at-23-as-inflation-drops-to-14-06/" },
] as const;

export const SEED_EVENTS = [
  { ref: "mpc-2027-02", day: "2027-02-23", title: "CBN MPC decision (meeting 22-23 Feb)", kind: "mpc", importance: 3, sourceUrl: "https://www.channelstv.com/2026/11/24/cbn-retains-interest-rate-at-23-as-inflation-drops-to-14-06/" },
  { ref: "mpc-2026-11", day: "2026-11-24", title: "CBN MPC decision: MPR held at 23%", kind: "mpc", importance: 3, sourceUrl: "https://www.channelstv.com/2026/11/24/cbn-retains-interest-rate-at-23-as-inflation-drops-to-14-06/" },
] as const;
