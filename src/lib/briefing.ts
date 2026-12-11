import type { Board } from "./board";
import { sectorLabel } from "./sectors";

const p = (v: number | null | undefined) => (v == null ? "n/a" : `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`);

/** The day's need-to-know, written from the numbers (no AI). */
export function briefing(b: Board, extra: { filings: { category: string; c: number }[]; events: { day: string; title: string }[]; mpr?: number | null; inflation?: number | null }) {
  const lines: { tag: string; text: string }[] = [];
  const today = b.rows.filter((r) => r.day === b.asOf);
  const idx = b.market.level;
  const d1 = idx.length > 1 ? (idx.at(-1)! / idx.at(-2)! - 1) * 100 : null;
  lines.push({ tag: "Market", text: `NGX stocks ${d1 == null ? "traded" : d1 >= 0 ? "rose" : "fell"} ${d1 == null ? "" : p(d1)} on average on ${b.asOf}: ${b.breadth.adv} up, ${b.breadth.dec} down, ${b.breadth.unch} unchanged. Over a month the average stock is ${p(b.market1m)}.` });
  if (b.breadth.above50 != null) lines.push({ tag: "Breadth", text: `${b.breadth.above50}% of stocks are above their 50-day average${b.breadth.above200 != null ? ` and ${b.breadth.above200}% above their 200-day` : ""}. ${b.breadth.highs} at a 1-year high, ${b.breadth.lows} at a 1-year low.` });
  lines.push({ tag: "Regime", text: `Market mood reads ${b.regime.label.toLowerCase()}${b.regime.score != null ? ` (${b.regime.score}/100)` : ""}.` });
  const sec = b.sectors.filter((s) => s.m1 != null && s.count >= 3);
  if (sec.length >= 2) lines.push({ tag: "Sectors", text: `Leading this month: ${sectorLabel(sec[0].sector)} ${p(sec[0].m1)}. Lagging: ${sectorLabel(sec.at(-1)!.sector)} ${p(sec.at(-1)!.m1)}.` });
  const movers = today.filter((r) => r.d1 != null && r.v20 > 0).sort((a, b) => b.d1! - a.d1!);
  if (movers.length) {
    const up = movers.slice(0, 3).filter((r) => r.d1! > 0), dn = movers.slice(-3).reverse().filter((r) => r.d1! < 0);
    lines.push({ tag: "Movers", text: `${up.length ? `Up most: ${up.map((r) => `${r.t} ${p(r.d1)}`).join(", ")}.` : ""} ${dn.length ? `Down most: ${dn.map((r) => `${r.t} ${p(r.d1)}`).join(", ")}.` : ""}`.trim() });
  }
  if (b.shifts.length) lines.push({ tag: "Scores", text: `Score changes: ${b.shifts.slice(0, 6).map((s) => `${s.t} now ${s.to.toLowerCase()}`).join(", ")}.` });
  const mm = b.macroMoves;
  const macro = [mm.brent != null ? `Brent ${p(mm.brent)}` : "", mm.usdngn != null ? `dollar vs naira ${p(mm.usdngn)} (${mm.usdngn > 0 ? "naira weaker" : "naira stronger"})` : ""].filter(Boolean);
  if (macro.length) lines.push({ tag: "Macro", text: `Over the last month: ${macro.join(", ")}.${extra.mpr != null ? ` CBN rate ${extra.mpr}%` : ""}${extra.inflation != null ? `, inflation ${extra.inflation}%` : ""}.` });
  const f = extra.filings.reduce((a, r) => a + r.c, 0);
  if (f) lines.push({ tag: "Filings", text: `${f} NGX company filings in the last day: ${extra.filings.map((r) => `${r.c} ${r.category}`).join(", ")}.` });
  if (extra.events.length) lines.push({ tag: "Ahead", text: extra.events.slice(0, 3).map((e) => `${e.day}: ${e.title}`).join(" · ") });
  return lines;
}
