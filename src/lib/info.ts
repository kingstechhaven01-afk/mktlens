import "server-only";
import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";

export async function latestFilings(opts: { companyId?: number; category?: string; limit?: number; sinceDays?: number } = {}) {
  const db = await getDb();
  const conds = [];
  if (opts.companyId) conds.push(eq(schema.disclosures.companyId, opts.companyId));
  if (opts.category) conds.push(eq(schema.disclosures.category, opts.category));
  if (opts.sinceDays) conds.push(gte(schema.disclosures.publishedAt, new Date(Date.now() - opts.sinceDays * 864e5)));
  return db.select().from(schema.disclosures).where(conds.length ? and(...conds) : undefined).orderBy(desc(schema.disclosures.publishedAt)).limit(opts.limit ?? 50);
}

export async function upcomingEvents(days = 45, companyId?: number) {
  const db = await getDb();
  const from = new Date(Date.now() - 864e5).toISOString().slice(0, 10), to = new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
  const conds = [gte(schema.events.day, from), sql`${schema.events.day} <= ${to}`];
  if (companyId) conds.push(eq(schema.events.companyId, companyId));
  return db.select({ e: schema.events, t: schema.companies.ticker }).from(schema.events).leftJoin(schema.companies, eq(schema.events.companyId, schema.companies.id))
    .where(and(...conds)).orderBy(asc(schema.events.day)).limit(100);
}

export async function facts() {
  const db = await getDb();
  const rows = await db.select().from(schema.macroFacts).orderBy(desc(schema.macroFacts.asOf));
  const latest = new Map<string, (typeof rows)[number]>();
  for (const r of rows) if (!latest.has(r.key)) latest.set(r.key, r);
  return { latest, all: rows };
}

export async function macroSeries(keys: string[], sinceDays = 400) {
  const db = await getDb();
  const since = new Date(Date.now() - sinceDays * 864e5).toISOString().slice(0, 10);
  const rows = await db.select().from(schema.macroSeries).where(and(inArray(schema.macroSeries.key, keys), gte(schema.macroSeries.day, since))).orderBy(asc(schema.macroSeries.day));
  const out: Record<string, { day: string; value: number; source: string }[]> = {};
  for (const r of rows) (out[r.key] ??= []).push({ day: r.day, value: r.value, source: r.source });
  return out;
}

export async function feedStatus() {
  const db = await getDb();
  const rows = await db.select().from(schema.feedRuns).orderBy(desc(schema.feedRuns.ranAt)).limit(200);
  const last = new Map<string, (typeof rows)[number]>(), lastOk = new Map<string, Date>();
  for (const r of rows) { if (!last.has(r.feed)) last.set(r.feed, r); if (r.ok && !lastOk.has(r.feed)) lastOk.set(r.feed, r.ranAt); }
  return [...last.values()].map((r) => ({ ...r, lastOk: lastOk.get(r.feed) ?? null }));
}

export async function filingCounts(days = 1) {
  const db = await getDb();
  return db.select({ category: schema.disclosures.category, c: sql<number>`count(*)::int` }).from(schema.disclosures)
    .where(gte(schema.disclosures.publishedAt, new Date(Date.now() - days * 864e5))).groupBy(schema.disclosures.category);
}
