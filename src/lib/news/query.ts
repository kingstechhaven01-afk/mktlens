import "server-only";
import { desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { NewsRow } from "@/components/NewsList";

export async function latestNews(opts: { companyIds?: number[]; theme?: string; q?: string; limit?: number } = {}): Promise<NewsRow[]> {
  const db = await getDb();
  let ids: number[] | undefined;
  if (opts.companyIds) {
    if (!opts.companyIds.length) return [];
    ids = (await db.selectDistinct({ id: schema.newsCompanies.newsId }).from(schema.newsCompanies)
      .where(inArray(schema.newsCompanies.companyId, opts.companyIds))).map((r) => r.id);
    if (!ids.length) return [];
  }
  const conds = [];
  if (ids) conds.push(inArray(schema.newsItems.id, ids));
  if (opts.q) conds.push(sql`(${schema.newsItems.title} ilike ${"%" + opts.q + "%"} or ${schema.newsItems.summary} ilike ${"%" + opts.q + "%"})`);
  if (opts.theme) conds.push(sql`${schema.newsItems.themes} ilike ${"%" + opts.theme + "%"}`);
  const rows = await db.select().from(schema.newsItems)
    .where(conds.length ? sql.join(conds, sql` and `) : undefined)
    .orderBy(desc(sql`coalesce(${schema.newsItems.publishedAt}, ${schema.newsItems.fetchedAt})`)).limit(opts.limit ?? 50);
  if (!rows.length) return [];
  const links = await db.select({ newsId: schema.newsCompanies.newsId, ticker: schema.companies.ticker, why: schema.newsCompanies.why })
    .from(schema.newsCompanies).innerJoin(schema.companies, eq(schema.newsCompanies.companyId, schema.companies.id))
    .where(inArray(schema.newsCompanies.newsId, rows.map((r) => r.id)));
  return rows.map((r) => ({ ...r, companies: links.filter((l) => l.newsId === r.id) }));
}

export async function recentAlerts(limit = 10) {
  const db = await getDb();
  return db.select().from(schema.alerts).orderBy(desc(schema.alerts.createdAt)).limit(limit);
}

/** When each data feed was last updated, so stale data is obvious. */
export async function dataFreshness() {
  const db = await getDb();
  const [p] = await db.select({ d: sql<string | null>`max(${schema.prices.day})::text` }).from(schema.prices);
  const [n] = await db.select({ d: sql<Date | null>`max(${schema.newsItems.fetchedAt})` }).from(schema.newsItems);
  const [c] = await db.select({ d: sql<Date | null>`max(${schema.companies.updatedAt})` }).from(schema.companies);
  const [a] = await db.select({ d: sql<Date | null>`max(${schema.alerts.sentAt})` }).from(schema.alerts);
  return { lastPriceDay: p?.d ?? null, lastNews: n?.d ? new Date(n.d) : null, companyList: c?.d ? new Date(c.d) : null, lastTelegram: a?.d ? new Date(a.d) : null };
}
