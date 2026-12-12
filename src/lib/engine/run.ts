import "server-only";
import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ngxEquities, ngxDisclosures, classifyDisclosure } from "../data/ngx";
import { fredSeries, usdNgn, MACRO, SEED_FACTS, SEED_EVENTS } from "../data/macro";
import { dailyBars } from "../eodhd";
import { refreshNews } from "../news/ingest";
import { queueAlert, sendPendingAlerts } from "../alerts";
import { n } from "../num";
import {
  stockStats, marketIndex, buildLinks, scoreStock, seasonality, headlineTone, seriesReturns, label, ret, relVolume, filingStudy,
  type StockIn, type Stats, type Links,
} from "./compute";

type Db = Awaited<ReturnType<typeof getDb>>;
const lagosToday = () => new Date(Date.now() + 3600e3).toISOString().slice(0, 10);
const isWeekend = (d: string) => [0, 6].includes(new Date(`${d}T12:00:00Z`).getUTCDay());

async function logRun(db: Db, feed: string, ok: boolean, count: number, message: string) {
  await db.insert(schema.feedRuns).values({ feed, ok, count, message: message.slice(0, 500) });
}
async function step<T>(db: Db, feed: string, fn: () => Promise<{ count: number; message: string } & T>) {
  try { const r = await fn(); await logRun(db, feed, true, r.count, r.message); return r; }
  catch (e) { const m = e instanceof Error ? e.message : String(e); await logRun(db, feed, false, 0, m); return null; }
}

// ---------- 1. Prices for every NGX stock ----------
async function loadNgxPrices(db: Db) {
  const quotes = await ngxEquities();
  const day = quotes.find((q) => q.date)?.date ?? lagosToday();
  for (let i = 0; i < quotes.length; i += 200) {
    await db.insert(schema.companies).values(quotes.slice(i, i + 200).map((q) => ({
      ticker: q.symbol, exchange: "XNSA", name: q.name, sector: q.sector, isin: q.isin, currency: "NGN", source: "NGX daily list",
    }))).onConflictDoUpdate({ target: [schema.companies.ticker, schema.companies.exchange],
      set: { name: sql`excluded.name`, sector: sql`coalesce(excluded.sector, ${schema.companies.sector})`, isin: sql`coalesce(excluded.isin, ${schema.companies.isin})`, active: true, updatedAt: new Date() } });
  }
  const traded = quotes.some((q) => (q.trades ?? q.volume ?? 0) > 0);
  if (isWeekend(day) || !traded) return { count: 0, message: `No trading on ${day}; company list refreshed (${quotes.length}).` };
  const cos = await db.select({ id: schema.companies.id, t: schema.companies.ticker }).from(schema.companies).where(eq(schema.companies.exchange, "XNSA"));
  const id = new Map(cos.map((c) => [c.t, c.id]));
  const rows = quotes.filter((q) => id.has(q.symbol)).map((q) => ({
    companyId: id.get(q.symbol)!, day, open: q.open != null ? String(q.open) : null, high: q.high != null ? String(q.high) : null,
    low: q.low != null ? String(q.low) : null, close: String(q.close), volume: String(q.volume ?? 0), source: "NGX daily list",
  }));
  for (let i = 0; i < rows.length; i += 200) {
    await db.insert(schema.prices).values(rows.slice(i, i + 200)).onConflictDoUpdate({ target: [schema.prices.companyId, schema.prices.day],
      set: { close: sql`excluded.close`, volume: sql`excluded.volume`, open: sql`excluded.open`, high: sql`excluded.high`, low: sql`excluded.low`, source: sql`excluded.source` } });
  }
  // Also keep the previous close so day change works from the first run.
  return { count: rows.length, message: `${rows.length} NGX prices for ${day}.` };
}

// ---------- 2. Price history backfill (EODHD free plan: 20 calls a day) ----------
async function backfill(db: Db) {
  if (!process.env.EODHD_API_KEY) return { count: 0, message: "Skipped: no EODHD_API_KEY." };
  const max = Number(process.env.BACKFILL_PER_RUN ?? 15);
  const counts = await db.select({ id: schema.companies.id, t: schema.companies.ticker, ex: schema.companies.exchange, n: sql<number>`count(${schema.prices.id})::int` })
    .from(schema.companies).leftJoin(schema.prices, eq(schema.prices.companyId, schema.companies.id))
    .where(and(eq(schema.companies.exchange, "XNSA"), eq(schema.companies.active, true))).groupBy(schema.companies.id);
  // Most-traded first: they matter most.
  const value = await db.select({ c: schema.prices.companyId, v: sql<number>`avg(${schema.prices.close}::float * ${schema.prices.volume}::float)` })
    .from(schema.prices).groupBy(schema.prices.companyId);
  const vmap = new Map(value.map((r) => [r.c, Number(r.v) || 0]));
  const tried = new Set((await db.select({ v: schema.kv.value }).from(schema.kv).where(eq(schema.kv.key, "backfill_tried")))[0]?.v as string[] ?? []);
  const todo = counts.filter((c) => c.n < 120 && !tried.has(c.t)).sort((a, b) => (vmap.get(b.id) ?? 0) - (vmap.get(a.id) ?? 0)).slice(0, max);
  const from = new Date(Date.now() - 370 * 864e5).toISOString().slice(0, 10);
  let done = 0; const fail: string[] = [];
  for (const c of todo) {
    tried.add(c.t);
    try {
      const bars = await dailyBars(c.t, "XNSA", from);
      for (let i = 0; i < bars.length; i += 200) {
        await db.insert(schema.prices).values(bars.slice(i, i + 200).map((b) => ({
          companyId: c.id, day: b.date, open: String(b.open), high: String(b.high), low: String(b.low), close: String(b.close), volume: String(b.volume), source: "EODHD (aggregated)",
        }))).onConflictDoNothing();
      }
      if (bars.length) done++; else fail.push(c.t);
    } catch (e) {
      fail.push(c.t);
      if (/402|429|limit/i.test(String(e))) break;
    }
  }
  await db.insert(schema.kv).values({ key: "backfill_tried", value: [...tried] }).onConflictDoUpdate({ target: schema.kv.key, set: { value: [...tried], updatedAt: new Date() } });
  const left = counts.filter((c) => c.n < 120 && !tried.has(c.t)).length;
  return { count: done, message: `History loaded for ${done} stocks.${fail.length ? ` None for: ${fail.join(", ")}.` : ""} ${left} still to do.` };
}

// ---------- 3. Official disclosures ----------
async function loadDisclosures(db: Db) {
  const list = await ngxDisclosures(300);
  const cos = await db.select({ id: schema.companies.id, t: schema.companies.ticker, isin: schema.companies.isin }).from(schema.companies);
  const byT = new Map(cos.map((c) => [c.t, c.id])), byIsin = new Map(cos.filter((c) => c.isin).map((c) => [c.isin!, c.id]));
  const watched = new Set((await db.selectDistinct({ id: schema.watchlist.companyId }).from(schema.watchlist)).map((r) => r.id));
  let added = 0;
  for (const d of list) {
    const companyId = (d.symbol && byT.get(d.symbol)) || (d.isin && byIsin.get(d.isin)) || null;
    const { category, tone } = classifyDisclosure(d.type, d.title);
    const [row] = await db.insert(schema.disclosures).values({
      ngxId: d.id, symbol: d.symbol, companyId, companyName: d.company, type: d.type, category, tone, title: d.title, url: d.url, publishedAt: d.created,
    }).onConflictDoNothing().returning({ id: schema.disclosures.id });
    if (!row) continue;
    added++;
    if (category === "agm" || category === "board") {
      await db.insert(schema.events).values({ ref: `disc-${d.id}`, day: d.created.toISOString().slice(0, 10), title: `${d.symbol ?? d.company}: ${d.title}`, kind: category, importance: 1, companyId, sourceUrl: d.url }).onConflictDoNothing();
    }
    if (companyId && watched.has(companyId)) {
      await queueAlert({ companyId, kind: category === "insider" ? "insider" : "filing", message: `${d.symbol}: NGX filing · ${d.type} · ${d.title}`, sourceUrl: d.url });
    }
  }
  return { count: added, message: `${added} new NGX filings (checked ${list.length}).` };
}

// ---------- 4. Macro ----------
async function loadMacro(db: Db) {
  let count = 0; const msgs: string[] = [];
  for (const [key, m] of Object.entries(MACRO)) {
    if (!m.fred) continue;
    try {
      const rows = await fredSeries(m.fred);
      for (let i = 0; i < rows.length; i += 300) {
        await db.insert(schema.macroSeries).values(rows.slice(i, i + 300).map((r) => ({ key, day: r.day, value: r.value, source: `FRED ${m.fred}` })))
          .onConflictDoUpdate({ target: [schema.macroSeries.key, schema.macroSeries.day], set: { value: sql`excluded.value` } });
      }
      count += rows.length;
    } catch (e) { msgs.push(String((e as Error).message)); }
  }
  try {
    const fx = await usdNgn();
    await db.insert(schema.macroSeries).values({ key: "usdngn", day: fx.day, value: fx.value, source: "open.er-api.com (aggregated)" })
      .onConflictDoUpdate({ target: [schema.macroSeries.key, schema.macroSeries.day], set: { value: fx.value } });
    count++;
  } catch (e) { msgs.push(String((e as Error).message)); }
  for (const f of SEED_FACTS) {
    await db.insert(schema.macroFacts).values({ key: f.key, value: "value" in f ? f.value : null, text: "text" in f ? f.text : null, asOf: f.asOf, sourceUrl: f.sourceUrl, note: "note" in f ? f.note : null }).onConflictDoNothing();
  }
  for (const e of SEED_EVENTS) await db.insert(schema.events).values({ ...e }).onConflictDoNothing();
  if (!count) throw new Error(msgs.join("; ") || "no macro data");
  return { count, message: `${count} macro readings.${msgs.length ? ` Problems: ${msgs.join("; ")}` : ""}` };
}

// ---------- 5. Compute everything the pages show ----------
const SECTOR_MACRO: Record<string, { key: string; sign: number }[]> = {
  "OIL AND GAS": [{ key: "brent", sign: 1 }, { key: "usdngn", sign: 0.5 }],
  "CONSUMER GOODS": [{ key: "usdngn", sign: -1 }],
  "INDUSTRIAL GOODS": [{ key: "usdngn", sign: -0.5 }],
  "HEALTHCARE": [{ key: "usdngn", sign: -0.5 }],
  "AGRICULTURE": [{ key: "usdngn", sign: 0.3 }],
};

export async function compute(db: Db) {
  const since = new Date(Date.now() - 800 * 864e5).toISOString().slice(0, 10);
  const cos = await db.select().from(schema.companies).where(and(eq(schema.companies.exchange, "XNSA"), eq(schema.companies.active, true)));
  const px = await db.select({ c: schema.prices.companyId, day: schema.prices.day, close: schema.prices.close, vol: schema.prices.volume })
    .from(schema.prices).where(and(gte(schema.prices.day, since), inArray(schema.prices.companyId, cos.length ? cos.map((c) => c.id) : [-1])))
    .orderBy(asc(schema.prices.companyId), asc(schema.prices.day));
  const byId = new Map<number, StockIn>();
  for (const c of cos) byId.set(c.id, { id: c.id, ticker: c.ticker, name: c.name, sector: c.sector, s: { days: [], close: [], vol: [], value: [] } });
  for (const r of px) { const x = byId.get(r.c); if (!x) continue; const cl = n(r.close), v = n(r.vol); x.s.days.push(r.day); x.s.close.push(cl); x.s.vol.push(v); x.s.value.push(cl * v); }
  const stocks = [...byId.values()].filter((x) => x.s.close.length > 0);
  const stats = new Map<number, Stats>();
  for (const x of stocks) { const s = stockStats(x); if (s) stats.set(x.id, s); }

  // Market
  const idx = marketIndex(stocks);
  const market = { days: idx.days.slice(-260), level: idx.level.slice(-260).map((v) => Math.round(v * 100) / 100) };
  const market3m = ret(idx.level, 63), market1m = ret(idx.level, 21);

  // Macro moves (1 month) and daily returns
  const macroRows = await db.select().from(schema.macroSeries).where(gte(schema.macroSeries.day, since)).orderBy(asc(schema.macroSeries.day));
  const macro: Record<string, { days: string[]; vals: number[] }> = {};
  for (const r of macroRows) { (macro[r.key] ??= { days: [], vals: [] }); macro[r.key].days.push(r.day); macro[r.key].vals.push(r.value); }
  const macroMoves: Record<string, number | null> = {};
  for (const [k, m] of Object.entries(macro)) {
    const cutoff = new Date(new Date(m.days.at(-1)!).getTime() - 30 * 864e5).toISOString().slice(0, 10);
    const j = m.days.findIndex((d) => d >= cutoff);
    macroMoves[k] = j >= 0 && m.vals[j] > 0 ? (m.vals.at(-1)! / m.vals[j] - 1) * 100 : null;
  }
  const macroRets: Record<string, Map<string, number>> = { market: idx.ret };
  for (const [k, m] of Object.entries(macro)) if (m.days.length > 40) macroRets[k] = seriesReturns(m.days, m.vals);

  // Connections
  const links = buildLinks(stocks, idx.days, macroRets);

  // Disclosures and news per company
  const d90 = new Date(Date.now() - 90 * 864e5);
  const discs = await db.select({ c: schema.disclosures.companyId, tone: schema.disclosures.tone, category: schema.disclosures.category, at: schema.disclosures.publishedAt })
    .from(schema.disclosures).where(gte(schema.disclosures.publishedAt, d90));
  const d30 = new Date(Date.now() - 30 * 864e5);
  const news = await db.select({ c: schema.newsCompanies.companyId, title: schema.newsItems.title, cred: schema.newsItems.credibility })
    .from(schema.newsCompanies).innerJoin(schema.newsItems, eq(schema.newsCompanies.newsId, schema.newsItems.id))
    .where(gte(schema.newsItems.fetchedAt, d30));
  const credW: Record<string, number> = { official: 2, confirmed: 1.5, developing: 0.7, unverified: 0.5, contradicted: 0 };

  const today = lagosToday();
  const scoreDay = [...stats.values()].reduce((m, s) => (s.lastDay > m ? s.lastDay : m), "0000-00-00");
  const scored: { id: number; score: number; label: string; coverage: number; drivers: unknown; read: string }[] = [];
  for (const [id, s] of stats) {
    if (s.bars < 22) continue;
    const x = byId.get(id)!;
    const out = scoreStock({
      stats: s, market3m, links: links.get(id), macroMoves, sectorMacro: SECTOR_MACRO[(x.sector ?? "").toUpperCase()] ?? [],
      disclosures: discs.filter((d) => d.c === id).map((d) => ({ tone: d.tone, category: d.category, ageDays: (Date.now() - d.at.getTime()) / 864e5 })),
      news: news.filter((r) => r.c === id).map((r) => ({ tone: headlineTone(r.title), weight: credW[r.cred] ?? 0.7 })),
      seasonal: seasonality(x.s, today),
    });
    scored.push({ id, score: out.score, label: label(out.score), coverage: out.coverage, drivers: out.drivers, read: out.read });
  }
  for (let i = 0; i < scored.length; i += 100) {
    await db.insert(schema.scores).values(scored.slice(i, i + 100).map((r) => ({ companyId: r.id, day: scoreDay, score: r.score, coverage: r.coverage, drivers: { list: r.drivers, read: r.read } })))
      .onConflictDoUpdate({ target: [schema.scores.companyId, schema.scores.day], set: { score: sql`excluded.score`, coverage: sql`excluded.coverage`, drivers: sql`excluded.drivers` } });
  }

  // Breadth
  const st = [...stats.values()].filter((s) => s.lastDay === scoreDay);
  const pct = (f: (s: Stats) => boolean, pool: Stats[]) => (pool.length ? Math.round((pool.filter(f).length / pool.length) * 1000) / 10 : null);
  const breadth = {
    adv: st.filter((s) => (s.d1 ?? 0) > 0).length, dec: st.filter((s) => (s.d1 ?? 0) < 0).length, unch: st.filter((s) => (s.d1 ?? 0) === 0).length,
    above20: pct((s) => s.last > s.sma20!, st.filter((s) => s.sma20)), above50: pct((s) => s.last > s.sma50!, st.filter((s) => s.sma50)),
    above200: pct((s) => s.last > s.sma200!, st.filter((s) => s.sma200)),
    highs: st.filter((s) => s.atHigh).length, lows: st.filter((s) => s.atLow).length, total: st.length,
  };

  // Sectors
  const sectors = new Map<string, Stats[]>();
  for (const s of stats.values()) { const k = s.sector ?? "OTHER"; (sectors.get(k) ?? sectors.set(k, []).get(k)!).push(s); }
  const mean = (a: (number | null)[]) => { const v = a.filter((x): x is number => x != null); return v.length ? Math.round((v.reduce((p, q) => p + q, 0) / v.length) * 100) / 100 : null; };
  const scoreOf = new Map(scored.map((r) => [r.id, r]));
  const sectorRows = [...sectors.entries()].map(([k, list]) => ({
    sector: k, count: list.length, d1: mean(list.map((s) => s.d1)), w1: mean(list.map((s) => s.w1)), m1: mean(list.map((s) => s.m1)), m3: mean(list.map((s) => s.m3)),
    value: Math.round(list.reduce((a, s) => a + s.value20, 0)), score: mean(list.map((s) => scoreOf.get(s.id)?.score ?? null)),
  })).sort((a, b) => (b.m1 ?? -99) - (a.m1 ?? -99));

  // Risk regime for NGX (0-100): breadth, advancers, market trend, naira
  const regimeParts = [
    { k: "Stocks above 50-day average", v: breadth.above50, w: 0.35 },
    { k: "Advancers vs decliners today", v: breadth.adv + breadth.dec ? (breadth.adv / (breadth.adv + breadth.dec)) * 100 : null, w: 0.2 },
    { k: "Market 1-month trend", v: market1m == null ? null : 50 + market1m * 5, w: 0.3 },
    { k: "Naira 1-month (stronger = better)", v: macroMoves.usdngn == null ? null : 50 - macroMoves.usdngn * 8, w: 0.15 },
  ].map((p) => ({ ...p, v: p.v == null ? null : Math.max(0, Math.min(100, Math.round(p.v))) }));
  const rl = regimeParts.filter((p) => p.v != null);
  const regimeScore = rl.length ? Math.round(rl.reduce((a, p) => a + p.v! * p.w, 0) / rl.reduce((a, p) => a + p.w, 0)) : null;
  const regime = { score: regimeScore, label: regimeScore == null ? "Unknown" : regimeScore >= 60 ? "Risk-on" : regimeScore <= 40 ? "Risk-off" : "Mixed", parts: regimeParts };

  // Per-stock board rows (for scanner, map, movers)
  const rows = [...stats.values()].map((s) => {
    const sc = scoreOf.get(s.id);
    return {
      id: s.id, t: s.ticker, n: s.name, sec: s.sector, last: s.last, day: s.lastDay, d1: s.d1, w1: s.w1, m1: s.m1, m3: s.m3, y1: s.y1,
      v20: Math.round(s.value20), hi: s.atHigh, lo: s.atLow, bars: s.bars, score: sc?.score ?? null, cov: sc?.coverage ?? null,
      dr: sc ? (sc.drivers as { key: string; reading: number | null }[]).map((d) => d.reading) : null,
      spark: byId.get(s.id)!.s.close.slice(-40), rv: relVolume(byId.get(s.id)!.s),
    };
  });

  const linkOut: Record<number, Links> = {};
  for (const [id, l] of links) if (l.peers.length || l.followers.length || l.leaders.length || l.macro.length) linkOut[id] = l;

  const prevScores = await db.select({ c: schema.scores.companyId, s: schema.scores.score, day: schema.scores.day })
    .from(schema.scores).where(sql`${schema.scores.day} < ${scoreDay}`).orderBy(desc(schema.scores.day)).limit(2000);
  const prevMap = new Map<number, number>(); for (const p of prevScores) if (!prevMap.has(p.c)) prevMap.set(p.c, p.s);
  const shifts = scored.filter((r) => prevMap.has(r.id) && label(prevMap.get(r.id)!) !== r.label)
    .map((r) => ({ id: r.id, t: byId.get(r.id)!.ticker, from: label(prevMap.get(r.id)!), to: r.label, score: r.score }));

  const board = { asOf: scoreDay, computedAt: new Date().toISOString(), breadth, sectors: sectorRows, regime, market, market1m, market3m, macroMoves, rows, shifts };
  const put = (key: string, value: unknown) => db.insert(schema.kv).values({ key, value }).onConflictDoUpdate({ target: schema.kv.key, set: { value, updatedAt: new Date() } });
  await put("board", board);
  await put("links", linkOut);

  // Filing study: how prices behaved around each kind of NGX filing over the last 2 years.
  const fl = await db.select({ c: schema.disclosures.companyId, category: schema.disclosures.category, tone: schema.disclosures.tone, at: schema.disclosures.publishedAt })
    .from(schema.disclosures).where(gte(schema.disclosures.publishedAt, new Date(since)));
  const study = filingStudy(new Map(stocks.map((x) => [x.id, x.s])), fl.filter((f) => f.c != null).map((f) => ({ c: f.c!, category: f.category, tone: f.tone, day: f.at.toISOString().slice(0, 10) })));
  await put("study", { computedAt: new Date().toISOString(), filings: fl.length, cells: study });
  try { (await import("next/cache")).revalidateTag("board", { expire: 0 }); } catch { /* outside Next (scripts) */ }
  return { count: scored.length, message: `Scored ${scored.length} stocks for ${scoreDay}; ${stats.size} with prices.` };
}

/** The whole nightly run. Each step is logged separately; one failing step doesn't stop the rest. */
export async function runAll(opts: { skipBackfill?: boolean } = {}) {
  const db = await getDb();
  const results: Record<string, unknown> = {};
  results.prices = await step(db, "NGX prices", () => loadNgxPrices(db));
  if (!opts.skipBackfill) results.backfill = await step(db, "Price history (EODHD)", () => backfill(db));
  results.disclosures = await step(db, "NGX disclosures", () => loadDisclosures(db));
  results.macro = await step(db, "Macro (oil, naira)", () => loadMacro(db));
  results.news = await step(db, "News", async () => { const r = await refreshNews(); if (r.errors.length && !r.added) throw new Error(r.errors.join("; ")); return { count: r.added, message: `${r.added} stories, ${r.tagged} company links.${r.errors.length ? ` Problems: ${r.errors.join("; ")}` : ""}` }; });
  results.compute = await step(db, "Scores & board", () => compute(db));
  await queueMoveAlerts(db);
  results.telegram = await step(db, "Telegram alerts", async () => { const t = await sendPendingAlerts(); return { count: t.sent, message: t.note || `${t.sent} sent.` }; });
  return results;
}

async function queueMoveAlerts(db: Db) {
  const [b] = await db.select().from(schema.kv).where(eq(schema.kv.key, "board"));
  if (!b) return;
  const board = b.value as { rows: { id: number; t: string; d1: number | null; last: number; day: string }[]; shifts: { id: number; t: string; from: string; to: string; score: number }[] };
  const watched = new Set((await db.selectDistinct({ id: schema.watchlist.companyId }).from(schema.watchlist)).map((r) => r.id));
  const pctAlert = Number(process.env.PRICE_ALERT_PCT ?? 5);
  for (const r of board.rows) if (watched.has(r.id) && r.d1 != null && Math.abs(r.d1) >= pctAlert)
    await queueAlert({ companyId: r.id, kind: "price_move", message: `${r.t} ${r.d1 >= 0 ? "+" : ""}${r.d1.toFixed(1)}% on ${r.day}, closed ₦${r.last}` });
  for (const s of board.shifts) if (watched.has(s.id))
    await queueAlert({ companyId: s.id, kind: "score", message: `${s.t} MktLens Score turned ${s.to} (${s.score.toFixed(0)}), was ${s.from}` });
}
