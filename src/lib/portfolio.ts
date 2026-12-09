import "server-only";
import { desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { n } from "./num";

export type Holding = {
  companyId: number; ticker: string; exchange: string; name: string; sector: string | null; currency: string;
  shares: number; avgCost: number; invested: number; realised: number; dividends: number;
  lastClose: number | null; lastDay: string | null; marketValue: number | null;
  unrealised: number | null; unrealisedPct: number | null;
};

/** Average-cost method: sells reduce shares at the running average cost. */
export async function getHoldings(owner = "me"): Promise<Holding[]> {
  const db = await getDb();
  const txs = await db.select({
    t: schema.transactions, c: schema.companies,
  }).from(schema.transactions)
    .innerJoin(schema.companies, eq(schema.transactions.companyId, schema.companies.id))
    .where(eq(schema.transactions.owner, owner))
    .orderBy(schema.transactions.day, schema.transactions.id);

  const map = new Map<number, Holding>();
  for (const { t, c } of txs) {
    const h = map.get(c.id) ?? {
      companyId: c.id, ticker: c.ticker, exchange: c.exchange, name: c.name, sector: c.sector, currency: c.currency,
      shares: 0, avgCost: 0, invested: 0, realised: 0, dividends: 0,
      lastClose: null, lastDay: null, marketValue: null, unrealised: null, unrealisedPct: null,
    };
    const q = n(t.quantity), p = n(t.price), f = n(t.fees);
    if (t.kind === "buy") {
      const cost = q * p + f;
      h.avgCost = (h.avgCost * h.shares + cost) / (h.shares + q || 1);
      h.shares += q;
    } else if (t.kind === "sell") {
      const sold = Math.min(q, h.shares);
      h.realised += sold * p - f - sold * h.avgCost;
      h.shares -= sold;
    } else if (t.kind === "dividend") {
      h.dividends += p;
    }
    map.set(c.id, h);
  }

  const out = [...map.values()];
  // Latest close for every holding in one query.
  const latest = out.length ? await db.selectDistinctOn([schema.prices.companyId], { companyId: schema.prices.companyId, day: schema.prices.day, close: schema.prices.close })
    .from(schema.prices).where(inArray(schema.prices.companyId, out.map((h) => h.companyId)))
    .orderBy(schema.prices.companyId, desc(schema.prices.day)) : [];
  for (const h of out) {
    h.invested = h.shares * h.avgCost;
    const last = latest.find((l) => l.companyId === h.companyId);
    if (last) {
      h.lastClose = n(last.close);
      h.lastDay = last.day;
      h.marketValue = h.shares * h.lastClose;
      h.unrealised = h.marketValue - h.invested;
      h.unrealisedPct = h.invested ? (h.unrealised / h.invested) * 100 : null;
    }
  }
  return out.sort((a, b) => (b.marketValue ?? b.invested) - (a.marketValue ?? a.invested));
}

export async function companyCount() {
  const db = await getDb();
  const [r] = await db.select({ c: sql<number>`count(*)::int` }).from(schema.companies);
  return r?.c ?? 0;
}
