import "server-only";
import { and, asc, gte, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { n } from "./num";

/**
 * MktLens Score: 0-100, built only from the daily prices we hold, so every number can be checked.
 * It describes how the price has behaved. It is not a forecast and not advice.
 */
export type Driver = { key: string; label: string; weight: number; score: number; why: string };
export type ScoreRow = {
  companyId: number; ticker: string; exchange: string; name: string; currency: string;
  score: number; label: "Bullish" | "Neutral" | "Bearish"; drivers: Driver[];
  last: number; lastDay: string; dayChg: number | null; m1: number | null; m3: number | null; bars: number; closes: number[];
};

export const BULL = 60, BEAR = 40;
export const labelFor = (s: number): ScoreRow["label"] => (s >= BULL ? "Bullish" : s <= BEAR ? "Bearish" : "Neutral");

const clamp = (v: number) => Math.max(0, Math.min(100, v));
const avg = (a: number[]) => a.reduce((s, v) => s + v, 0) / (a.length || 1);
const ret = (c: number[], days: number) => (c.length > days && c[c.length - 1 - days] > 0 ? (c.at(-1)! / c[c.length - 1 - days] - 1) * 100 : null);
const f = (v: number) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`;

export function scoreSeries(closes: number[], volumes: number[]): { score: number; drivers: Driver[] } | null {
  if (closes.length < 30) return null;
  const last = closes.at(-1)!;
  const ma20 = avg(closes.slice(-20)), ma50 = avg(closes.slice(-50));

  // Trend: price against its 50-day average, and the 20-day against the 50-day.
  const gap = (last / ma50 - 1) * 100, cross = (ma20 / ma50 - 1) * 100;
  const trend = clamp(50 + gap * 4 + cross * 6);

  // Momentum: 1-month and 3-month returns.
  const m1 = ret(closes, 21) ?? 0, m3 = ret(closes, 63) ?? m1;
  const momentum = clamp(50 + m1 * 2.5 + m3 * 1);

  // Buying pressure: share of the last 20 days' volume that traded on up days.
  let up = 0, all = 0;
  for (let i = closes.length - 20; i < closes.length; i++) {
    if (i < 1) continue;
    const v = volumes[i] || 0; all += v;
    if (closes[i] > closes[i - 1]) up += v; else if (closes[i] === closes[i - 1]) up += v / 2;
  }
  const pressureShare = all > 0 ? up / all : 0.5;
  const pressure = clamp(pressureShare * 100);

  // Distance from the 1-year high.
  const hi = Math.max(...closes.slice(-252));
  const fromHigh = (last / hi - 1) * 100;
  const range = clamp(100 + fromHigh * 2.5);

  const drivers: Driver[] = [
    { key: "trend", label: "Trend", weight: 0.35, score: trend,
      why: `Price is ${f(gap)} vs its 50-day average; 20-day average is ${f(cross)} vs the 50-day.` },
    { key: "momentum", label: "Momentum", weight: 0.3, score: momentum,
      why: `1-month return ${f(m1)}, 3-month return ${f(m3)}.` },
    { key: "pressure", label: "Buying pressure", weight: 0.2, score: pressure,
      why: `${Math.round(pressureShare * 100)}% of the last 20 days' traded volume came on up days.` },
    { key: "range", label: "Near 1-year high", weight: 0.15, score: range,
      why: fromHigh > -0.05 ? "Trading at its 1-year high." : `${f(fromHigh)} below its 1-year high.` },
  ];
  const score = Math.round(drivers.reduce((s, d) => s + d.score * d.weight, 0));
  return { score, drivers: drivers.map((d) => ({ ...d, score: Math.round(d.score) })) };
}

/** Score every company we hold prices for (or just the given ones). Two queries in total. */
export async function scoreCompanies(companyIds?: number[]): Promise<ScoreRow[]> {
  if (companyIds && !companyIds.length) return [];
  const db = await getDb();
  const since = new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10);
  const conds = [gte(schema.prices.day, since)];
  if (companyIds) conds.push(inArray(schema.prices.companyId, companyIds));
  const rows = await db.select({ c: schema.prices.companyId, day: schema.prices.day, close: schema.prices.close, vol: schema.prices.volume })
    .from(schema.prices).where(and(...conds)).orderBy(asc(schema.prices.companyId), asc(schema.prices.day));
  if (!rows.length) return [];
  const by = new Map<number, typeof rows>();
  for (const r of rows) (by.get(r.c) ?? by.set(r.c, []).get(r.c)!).push(r);
  const cos = await db.select().from(schema.companies).where(inArray(schema.companies.id, [...by.keys()]));
  const out: ScoreRow[] = [];
  for (const c of cos) {
    const p = by.get(c.id)!;
    const closes = p.map((r) => n(r.close)), vols = p.map((r) => n(r.vol));
    const s = scoreSeries(closes, vols); if (!s) continue;
    const prev = closes.at(-2);
    out.push({
      companyId: c.id, ticker: c.ticker, exchange: c.exchange, name: c.name, currency: c.currency, score: s.score, label: labelFor(s.score), drivers: s.drivers,
      last: closes.at(-1)!, lastDay: p.at(-1)!.day, dayChg: prev ? (closes.at(-1)! / prev - 1) * 100 : null,
      m1: ret(closes, 21), m3: ret(closes, 63), bars: closes.length, closes: closes.slice(-60),
    });
  }
  return out.sort((a, b) => b.score - a.score);
}

/** Latest close and day change for a set of companies (for the ticker tape). */
export async function lastMoves(companyIds: number[]) {
  if (!companyIds.length) return [];
  const db = await getDb();
  const cos = await db.select().from(schema.companies).where(inArray(schema.companies.id, companyIds));
  const since = new Date(Date.now() - 20 * 864e5).toISOString().slice(0, 10);
  const rows = await db.select({ companyId: schema.prices.companyId, day: schema.prices.day, close: schema.prices.close }).from(schema.prices)
    .where(and(inArray(schema.prices.companyId, companyIds), gte(schema.prices.day, since))).orderBy(asc(schema.prices.day));
  return cos.flatMap((c) => {
    const p = rows.filter((r) => r.companyId === c.id);
    if (!p.length) return [];
    const last = n(p.at(-1)!.close), prev = p.length > 1 ? n(p.at(-2)!.close) : null;
    return [{ ticker: c.ticker, exchange: c.exchange, day: p.at(-1)!.day, last, chg: prev ? (last / prev - 1) * 100 : null }];
  });
}
