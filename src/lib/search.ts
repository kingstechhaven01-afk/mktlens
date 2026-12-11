import "server-only";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getBoard, type Row } from "./board";
import { latestNews } from "./news/query";
import { DRIVERS, SECTOR_LABEL, sectorLabel } from "./sectors";

const FACT_WORDS: Record<string, string[]> = {
  mpr: ["mpr", "interest", "rate", "monetary", "cbn"], inflation: ["inflation", "cpi", "prices"], crr: ["crr", "cash reserve"],
  corridor: ["corridor"], core_inflation: ["core inflation"], food_inflation: ["food inflation", "food"],
};

/** One search across stocks, sectors, policy topics, NGX filings, news, official facts and the calendar. */
export async function searchAll(raw: string, opts: { quick?: boolean } = {}) {
  const q = raw.trim().slice(0, 80);
  const lim = opts.quick ? 4 : 30;
  if (q.length < 1) return null;
  const db = await getDb();
  const like = `%${q}%`, lower = q.toLowerCase();
  const [cos, board, filings, news, facts, events] = await Promise.all([
    db.select().from(schema.companies).where(and(eq(schema.companies.exchange, "XNSA"), or(ilike(schema.companies.ticker, like), ilike(schema.companies.name, like))))
      .orderBy(sql`case when upper(${schema.companies.ticker}) = upper(${q}) then 0 when ${schema.companies.ticker} ilike ${q + "%"} then 1 else 2 end`, schema.companies.ticker).limit(opts.quick ? 6 : 60),
    getBoard(),
    q.length < 2 ? [] : db.select().from(schema.disclosures).where(or(ilike(schema.disclosures.title, like), ilike(schema.disclosures.companyName, like), ilike(schema.disclosures.symbol, like), ilike(schema.disclosures.type, like)))
      .orderBy(desc(schema.disclosures.publishedAt)).limit(lim),
    q.length < 3 ? [] : latestNews({ q, limit: lim }),
    opts.quick ? [] : db.select().from(schema.macroFacts).orderBy(desc(schema.macroFacts.asOf)),
    opts.quick || q.length < 3 ? [] : db.select({ e: schema.events, t: schema.companies.ticker }).from(schema.events).leftJoin(schema.companies, eq(schema.events.companyId, schema.companies.id))
      .where(or(ilike(schema.events.title, like), ilike(schema.companies.ticker, like))).orderBy(desc(schema.events.day)).limit(20),
  ]);
  const rows = new Map((board?.rows ?? []).map((r) => [r.id, r]));
  const stocks = cos.map((c) => ({ id: c.id, ticker: c.ticker, name: c.name, sector: c.sector, row: rows.get(c.id) ?? null }));
  const sectors = q.length < 2 ? [] : Object.entries(SECTOR_LABEL).filter(([k, l]) => k.toLowerCase().includes(lower) || l.toLowerCase().includes(lower)).map(([k]) => k)
    .filter((k, i, a) => a.findIndex((x) => sectorLabel(x) === sectorLabel(k)) === i)
    .map((k) => ({ key: k, label: sectorLabel(k), stats: board?.sectors.find((s) => s.sector.toUpperCase() === k) ?? null }));
  const topics = q.length < 2 ? [] : DRIVERS.filter((d) => d.key === lower || d.label.toLowerCase().includes(lower) || d.re.test(q)).map((d) => {
    const hit = (board?.rows ?? []).filter((r) => d.sectors.includes((r.sec ?? "").toUpperCase())).sort((a, b) => b.v20 - a.v20).slice(0, 6);
    return { key: d.key, label: d.label, why: d.why, sectors: d.sectors.map(sectorLabel), stocks: hit.map((r) => ({ t: r.t, d1: r.d1 })) };
  });
  const factHits = [];
  const seen = new Set<string>();
  if (q.length >= 3) for (const f of facts) if (!seen.has(f.key)) { seen.add(f.key); if (f.key.includes(lower) || (FACT_WORDS[f.key] ?? []).some((w) => lower.includes(w) || w.includes(lower))) factHits.push(f); }
  return { q, stocks, sectors, topics, filings, news, facts: factHits, events };
}
export type SearchResult = NonNullable<Awaited<ReturnType<typeof searchAll>>>;
export type { Row };
