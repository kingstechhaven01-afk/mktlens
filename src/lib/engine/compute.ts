// Pure calculations for the nightly MktLens run. No database or network here, so it is easy to test.

export type Series = { days: string[]; close: number[]; vol: number[]; value: number[] };
export type StockIn = { id: number; ticker: string; name: string; sector: string | null; s: Series };

const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
export const ret = (c: number[], n: number) => (c.length > n && c[c.length - 1 - n] > 0 ? (c.at(-1)! / c[c.length - 1 - n] - 1) * 100 : null);
const sma = (c: number[], n: number) => (c.length >= n ? avg(c.slice(-n)) : null);

export type Stats = {
  id: number; ticker: string; name: string; sector: string | null; bars: number; lastDay: string; last: number; prev: number | null;
  d1: number | null; w1: number | null; m1: number | null; m3: number | null; m6: number | null; y1: number | null;
  sma20: number | null; sma50: number | null; sma200: number | null; hi52: number; lo52: number; atHigh: boolean; atLow: boolean;
  value20: number; value60: number; vol20: number; upVolShare: number | null; volatility: number | null;
};

export function stockStats(x: StockIn): Stats | null {
  const { close: c, vol: v, value: val, days } = x.s;
  if (!c.length) return null;
  const last = c.at(-1)!, prev = c.length > 1 ? c.at(-2)! : null;
  const y = c.slice(-252);
  const hi52 = Math.max(...y), lo52 = Math.min(...y);
  let up = 0, all = 0;
  for (let i = Math.max(1, c.length - 20); i < c.length; i++) { all += v[i] || 0; if (c[i] > c[i - 1]) up += v[i] || 0; else if (c[i] === c[i - 1]) up += (v[i] || 0) / 2; }
  const rets: number[] = [];
  for (let i = Math.max(1, c.length - 60); i < c.length; i++) if (c[i - 1] > 0) rets.push(c[i] / c[i - 1] - 1);
  const sd = rets.length > 10 ? Math.sqrt(avg(rets.map((r) => (r - avg(rets)) ** 2))) * Math.sqrt(252) * 100 : null;
  return {
    id: x.id, ticker: x.ticker, name: x.name, sector: x.sector, bars: c.length, lastDay: days.at(-1)!, last, prev,
    d1: prev ? (last / prev - 1) * 100 : null, w1: ret(c, 5), m1: ret(c, 21), m3: ret(c, 63), m6: ret(c, 126), y1: ret(c, 250),
    sma20: sma(c, 20), sma50: sma(c, 50), sma200: sma(c, 200), hi52, lo52, atHigh: c.length > 20 && last >= hi52, atLow: c.length > 20 && last <= lo52,
    value20: avg(val.slice(-20)) || 0, value60: avg(val.slice(-60)) || 0, vol20: avg(v.slice(-20)) || 0,
    upVolShare: all > 0 ? up / all : null, volatility: sd,
  };
}

/** Equal-weighted index of daily returns across all stocks (base 100). */
export function marketIndex(stocks: StockIn[]): { days: string[]; level: number[]; ret: Map<string, number> } {
  const sums = new Map<string, { s: number; n: number }>();
  for (const x of stocks) {
    const { days, close } = x.s;
    for (let i = 1; i < close.length; i++) {
      if (!(close[i - 1] > 0)) continue;
      const r = close[i] / close[i - 1] - 1;
      if (Math.abs(r) > 0.5) continue; // ignore bad ticks / corporate actions
      const e = sums.get(days[i]) ?? { s: 0, n: 0 }; e.s += r; e.n++; sums.set(days[i], e);
    }
  }
  const days = [...sums.keys()].filter((d) => sums.get(d)!.n >= 5).sort();
  const retMap = new Map<string, number>();
  const level: number[] = []; let L = 100;
  for (const d of days) { const e = sums.get(d)!; const r = e.s / e.n; retMap.set(d, r); L *= 1 + r; level.push(L); }
  return { days, level, ret: retMap };
}

function dailyReturns(s: Series): Map<string, number> {
  const m = new Map<string, number>();
  for (let i = 1; i < s.close.length; i++) if (s.close[i - 1] > 0) { const r = s.close[i] / s.close[i - 1] - 1; if (Math.abs(r) < 0.5) m.set(s.days[i], r); }
  return m;
}
export function seriesReturns(days: string[], vals: number[]): Map<string, number> {
  const m = new Map<string, number>();
  for (let i = 1; i < vals.length; i++) if (vals[i - 1] > 0) m.set(days[i], vals[i] / vals[i - 1] - 1);
  return m;
}

/** Pearson correlation over shared days (optionally shifting b forward by `lag` trading days). */
export function corr(a: Map<string, number>, b: Map<string, number>, lagDays?: string[], lag = 0): { r: number; n: number } {
  const xs: number[] = [], ys: number[] = [];
  if (lag && lagDays) {
    const idx = new Map(lagDays.map((d, i) => [d, i]));
    for (const [d, x] of a) { const i = idx.get(d); if (i == null) continue; const d2 = lagDays[i + lag]; const y = d2 ? b.get(d2) : undefined; if (y != null) { xs.push(x); ys.push(y); } }
  } else for (const [d, x] of a) { const y = b.get(d); if (y != null) { xs.push(x); ys.push(y); } }
  const n = xs.length;
  if (n < 30) return { r: 0, n };
  const mx = avg(xs), my = avg(ys);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { const dx = xs[i] - mx, dy = ys[i] - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy; }
  return { r: sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0, n };
}

export type Links = {
  peers: { id: number; r: number; n: number }[];        // move together (same day)
  followers: { id: number; r: number; n: number }[];    // tend to move the NEXT day after this stock
  leaders: { id: number; r: number; n: number }[];      // this stock tends to move the day after them
  macro: { key: string; r: number; n: number }[];       // link to market, oil, naira
};

export function buildLinks(stocks: StockIn[], tradingDays: string[], macroRets: Record<string, Map<string, number>>): Map<number, Links> {
  const R = new Map(stocks.map((s) => [s.id, dailyReturns(s.s)]));
  // Only stocks that actually trade (enough non-zero moves) give meaningful correlations.
  const active = stocks.filter((s) => { const r = R.get(s.id)!; let nz = 0; for (const v of r.values()) if (v !== 0) nz++; return nz >= 40; });
  const out = new Map<number, Links>();
  for (const s of stocks) out.set(s.id, { peers: [], followers: [], leaders: [], macro: [] });
  for (const a of active) {
    const ra = R.get(a.id)!;
    const L = out.get(a.id)!;
    for (const b of active) {
      if (a.id === b.id) continue;
      const rb = R.get(b.id)!;
      if (a.id < b.id) {
        const c = corr(ra, rb);
        if (c.r >= 0.25) { L.peers.push({ id: b.id, ...c }); out.get(b.id)!.peers.push({ id: a.id, ...c }); }
      }
      const f = corr(ra, rb, tradingDays, 1); // a today -> b tomorrow
      if (f.r >= 0.15) { L.followers.push({ id: b.id, ...f }); out.get(b.id)!.leaders.push({ id: a.id, ...f }); }
    }
  }
  for (const s of stocks) {
    const L = out.get(s.id)!;
    L.peers = L.peers.sort((x, y) => y.r - x.r).slice(0, 10);
    L.followers = L.followers.sort((x, y) => y.r - x.r).slice(0, 8);
    L.leaders = L.leaders.sort((x, y) => y.r - x.r).slice(0, 8);
    const ra = R.get(s.id)!;
    for (const [key, m] of Object.entries(macroRets)) { const c = corr(ra, m); if (c.n >= 30) L.macro.push({ key, ...c }); }
  }
  return out;
}

export type Driver = { key: string; label: string; weight: number; reading: number | null; pull: number; note: string };
export type ScoreOut = { score: number; coverage: number; drivers: Driver[]; read: string };

const W = { price: 0.2, momentum: 0.2, participation: 0.1, macro: 0.15, disclosures: 0.15, news: 0.1, seasonality: 0.05, fundamentals: 0.05 };
export const BULL = 60, BEAR = 40;
export const label = (s: number) => (s >= BULL ? "Bullish" : s <= BEAR ? "Bearish" : "Neutral");
const f1 = (v: number | null | undefined) => (v == null ? "n/a" : `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`);

export type ScoreCtx = {
  stats: Stats; market3m: number | null; links?: Links; macroMoves: Record<string, number | null>;
  sectorMacro: { key: string; sign: number }[];
  disclosures: { tone: string; category: string; ageDays: number }[];
  news: { tone: number; weight: number }[];
  seasonal: number | null; // avg forward 1-month return at this time of year, %
};

export function scoreStock(c: ScoreCtx): ScoreOut {
  const s = c.stats;
  const D: Driver[] = [];
  const add = (key: keyof typeof W, labelText: string, reading: number | null, note: string) =>
    D.push({ key, label: labelText, weight: W[key], reading: reading == null ? null : Math.round(clamp(reading)), pull: 0, note });

  // 1. Price strength: trend vs averages and vs the market
  if (s.bars >= 50 && s.sma50) {
    const gap = (s.last / s.sma50 - 1) * 100;
    const long = s.sma200 ? (s.sma50 / s.sma200 - 1) * 100 : 0;
    const rel = s.m3 != null && c.market3m != null ? s.m3 - c.market3m : 0;
    add("price", "Price strength", 50 + gap * 3 + long * 2 + rel * 0.8,
      `Price ${f1(gap)} vs 50-day average${s.sma200 ? `, 50-day ${f1(long)} vs 200-day` : ""}; ${f1(rel)} vs the market over 3 months.`);
  } else add("price", "Price strength", null, "Needs 50 days of prices.");

  // 2. Momentum
  if (s.m1 != null) {
    const accel = s.m1 - (s.m3 ?? s.m1) / 3;
    add("momentum", "Momentum", 50 + s.m1 * 2 + (s.m3 ?? 0) * 0.8 + accel * 0.5, `1 week ${f1(s.w1)}, 1 month ${f1(s.m1)}, 3 months ${f1(s.m3)}.`);
  } else add("momentum", "Momentum", null, "Needs a month of prices.");

  // 3. Participation: are buyers showing up?
  if (s.upVolShare != null && s.value60 > 0) {
    const surge = s.value20 / s.value60;
    add("participation", "Buying interest", s.upVolShare * 100 * 0.8 + clamp((surge - 1) * 40 + 10, 0, 20),
      `${Math.round(s.upVolShare * 100)}% of 20-day volume on up days; trading value ${surge >= 1 ? "up" : "down"} ${Math.abs((surge - 1) * 100).toFixed(0)}% vs its 60-day pace.`);
  } else add("participation", "Buying interest", null, "Not enough trading volume.");

  // 4. Macro tailwind: how the stock has reacted to oil and the naira, times what they did this month
  {
    const parts: string[] = []; let pull = 0; let used = 0;
    const names: Record<string, string> = { brent: "oil", usdngn: "the dollar vs naira", market: "the market" };
    for (const key of ["brent", "usdngn"] as const) {
      const move = c.macroMoves[key];
      if (move == null) continue;
      const link = c.links?.macro.find((m) => m.key === key);
      let sign = 0, how = "";
      if (link && Math.abs(link.r) >= 0.1 && link.n >= 60) { sign = Math.sign(link.r) * Math.min(1, Math.abs(link.r) * 3); how = `has moved ${link.r > 0 ? "with" : "against"} ${names[key]} (r ${link.r.toFixed(2)})`; }
      else { const rule = c.sectorMacro.find((m) => m.key === key); if (rule) { sign = rule.sign * 0.5; how = `its sector usually ${rule.sign > 0 ? "gains" : "suffers"} when ${names[key]} rises`; } }
      if (!sign) continue;
      used++; pull += sign * move * 2;
      parts.push(`${names[key]} ${f1(move)} this month; ${how}`);
    }
    add("macro", "Macro tailwind", used ? 50 + pull * 2 : null, used ? parts.join(". ") + "." : "No clear link to oil or the naira yet.");
  }

  // 5. Official disclosures (NGX), last 90 days
  if (c.disclosures.length) {
    let v = 50;
    for (const d of c.disclosures) {
      const fade = d.ageDays < 30 ? 1 : 0.5;
      if (d.tone === "positive") v += 10 * fade; else if (d.tone === "negative") v -= 15 * fade;
      if (d.category === "dividend") v += 4 * fade;
    }
    const pos = c.disclosures.filter((d) => d.tone === "positive").length, neg = c.disclosures.filter((d) => d.tone === "negative").length;
    add("disclosures", "Official filings", v, `${c.disclosures.length} NGX filings in 90 days: ${pos} positive, ${neg} negative by keyword.`);
  } else add("disclosures", "Official filings", null, "No NGX filings in the last 90 days.");

  // 6. News flow, credibility-weighted
  if (c.news.length) {
    const w = c.news.reduce((a, n) => a + n.weight, 0);
    const t = c.news.reduce((a, n) => a + n.tone * n.weight, 0) / (w || 1);
    add("news", "News flow", 50 + t * 35, `${c.news.length} stories in 30 days, tone ${t > 0.15 ? "positive" : t < -0.15 ? "negative" : "mixed"} (confirmed and official stories count more).`);
  } else add("news", "News flow", null, "No stories linked in the last 30 days.");

  // 7. Seasonality
  add("seasonality", "Seasonality", c.seasonal == null ? null : 50 + c.seasonal * 5,
    c.seasonal == null ? "Needs at least 2 years of prices." : `Over past years it moved ${f1(c.seasonal)} on average in the next month.`);

  // 8. Fundamentals (no free NGX source yet)
  add("fundamentals", "Fundamentals", null, "Not live yet: needs a company accounts feed.");

  const live = D.filter((d) => d.reading != null);
  const wsum = live.reduce((a, d) => a + d.weight, 0);
  let score = wsum ? live.reduce((a, d) => a + d.reading! * d.weight, 0) / wsum : 50;
  // Results within 2 days: pull towards neutral, the market is still digesting them.
  if (c.disclosures.some((d) => d.category === "results" && d.ageDays <= 2)) score = 50 + (score - 50) * 0.5;
  for (const d of live) d.pull = Math.round(((d.reading! - 50) * d.weight / wsum) * 10) / 10;
  score = Math.round(score * 10) / 10;
  return { score, coverage: Math.round(wsum * 100), drivers: D, read: writeRead(s, score, live) };
}

function writeRead(s: Stats, score: number, live: Driver[]): string {
  if (!live.length) return `${s.ticker} has too little data to score yet.`;
  const sorted = [...live].sort((a, b) => b.pull - a.pull);
  const best = sorted[0], worst = sorted.at(-1)!;
  const lab = label(score).toLowerCase();
  let t = `${s.ticker} reads ${lab} at ${score.toFixed(0)}.`;
  if (best.pull > 1) t += ` The biggest support is ${best.label.toLowerCase()}: ${best.note}`;
  if (worst.pull < -1) t += ` Weighing on it: ${worst.label.toLowerCase()}: ${worst.note}`;
  if (s.atHigh) t += " It is trading at its 1-year high.";
  if (s.atLow) t += " It is trading at its 1-year low.";
  return t;
}

/** Average return over the next ~21 trading days from this calendar date in previous years. */
export function seasonality(s: Series, today: string): number | null {
  if (s.days.length < 400) return null;
  const md = today.slice(5);
  const rs: number[] = [];
  for (let y = 1; y <= 10; y++) {
    const year = Number(today.slice(0, 4)) - y;
    const i = s.days.findIndex((d) => d >= `${year}-${md}`);
    if (i < 0 || i + 21 >= s.days.length || s.days[i].slice(0, 4) !== String(year)) continue;
    rs.push((s.close[i + 21] / s.close[i] - 1) * 100);
  }
  return rs.length >= 2 ? avg(rs) : null;
}

/** Plain keyword tone for a headline: +1 good, -1 bad, 0 neutral. */
export function headlineTone(t: string): number {
  const x = t.toLowerCase();
  const neg = /(loss|losses|plunge|slump|drop|fall|falls|fell|decline|down|cut|weak|probe|fraud|suspend|sanction|fine|crisis|default|debt|strike|shutdown|downgrade|warning|lawsuit|court)/.test(x);
  const pos = /(profit|growth|grow|rise|rises|rose|surge|gain|gains|record|dividend|bonus|expand|expansion|upgrade|approval|approves|wins|award|beat|strong|rally|jumps?)/.test(x);
  return pos && !neg ? 1 : neg && !pos ? -1 : 0;
}

/** Relative volume: last day's volume against the average of the 20 days before it. */
export function relVolume(s: Series): number | null {
  const v = s.vol; if (v.length < 21) return null;
  const prev = v.slice(-21, -1), avg = prev.reduce((a, b) => a + b, 0) / prev.length;
  return avg > 0 ? Math.round((v.at(-1)! / avg) * 10) / 10 : null;
}

export type StudyCell = { n: number; pre: number | null; d1: number | null; d5: number | null; d20: number | null; up5: number | null };
/** What a stock usually did around an NGX filing: 5 days before, then 1, 5 and 20 trading days after, by category and tone. */
export function filingStudy(series: Map<number, Series>, filings: { c: number; category: string; tone: string; day: string }[]) {
  const acc = new Map<string, { pre: number[]; d1: number[]; d5: number[]; d20: number[] }>();
  for (const f of filings) {
    const s = series.get(f.c); if (!s || s.days.length < 30) continue;
    const i = s.days.findIndex((d) => d >= f.day); // first trading day on/after the filing
    if (i < 6) continue;
    const base = s.close[i - 1]; if (!(base > 0)) continue;
    const r = (j: number) => (j < s.close.length ? (s.close[j] / base - 1) * 100 : null);
    const pre = s.close[i - 6] > 0 ? (base / s.close[i - 6] - 1) * 100 : null;
    for (const k of [`${f.category}|${f.tone}`, `${f.category}|all`]) {
      const a = acc.get(k) ?? acc.set(k, { pre: [], d1: [], d5: [], d20: [] }).get(k)!;
      if (pre != null) a.pre.push(pre);
      const x1 = r(i), x5 = r(i + 4), x20 = r(i + 19);
      if (x1 != null) a.d1.push(x1); if (x5 != null) a.d5.push(x5); if (x20 != null) a.d20.push(x20);
    }
  }
  const avg = (v: number[]) => (v.length >= 3 ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 : null);
  const out: Record<string, StudyCell> = {};
  for (const [k, a] of acc) out[k] = { n: a.d1.length, pre: avg(a.pre), d1: avg(a.d1), d5: avg(a.d5), d20: avg(a.d20), up5: a.d5.length >= 3 ? Math.round((a.d5.filter((x) => x > 0).length / a.d5.length) * 100) : null };
  return out;
}
