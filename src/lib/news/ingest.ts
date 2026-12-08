import "server-only";
import { XMLParser } from "fast-xml-parser";
import { and, eq, gte, ne } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { FEEDS, THEMES, type Feed } from "./feeds";
import { buildMatchers } from "./match";
import { queueAlert } from "../alerts";

type RawItem = { title: string; url: string; summary: string; publishedAt: Date | null; feed: Feed };

const strip = (h: string) => h.replace(/<[^>]*>/g, " ").replace(/&#8217;|&rsquo;/g, "’").replace(/&#8216;|&lsquo;/g, "‘")
  .replace(/&#8220;|&#8221;|&quot;/g, "\"").replace(/&amp;/g, "&").replace(/&#\d+;/g, " ").replace(/\s+/g, " ").trim();

async function readFeed(feed: Feed): Promise<RawItem[]> {
  const res = await fetch(feed.url, { headers: { "User-Agent": "MktLens/0.1 (personal research)" }, cache: "no-store" })
    .catch((e) => { throw new Error(`${feed.name}: ${e instanceof Error ? e.message : "unreachable"}`); });
  if (!res.ok) throw new Error(`${feed.name}: HTTP ${res.status}`);
  const xml = new XMLParser({ ignoreAttributes: true }).parse(await res.text());
  const items = [xml?.rss?.channel?.item ?? []].flat();
  return items.map((it: Record<string, unknown>) => ({
    title: strip(String(it.title ?? "")),
    url: String(it.link ?? it.guid ?? ""),
    summary: strip(String(it.description ?? "")).slice(0, 600),
    publishedAt: it.pubDate ? new Date(String(it.pubDate)) : null,
    feed,
  })).filter((i) => i.title && i.url.startsWith("http"));
}

async function readMarketaux(): Promise<RawItem[]> {
  const key = process.env.MARKETAUX_API_KEY;
  if (!key) return [];
  // Free plan: 25 requests/day, 3 articles each. One call per refresh.
  const res = await fetch(`https://api.marketaux.com/v1/news/all?countries=ng&language=en&filter_entities=true&api_token=${key}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`Marketaux: HTTP ${res.status}`);
  const j = (await res.json()) as { data?: { title: string; url: string; description?: string; published_at?: string; source?: string }[] };
  return (j.data ?? []).map((a) => ({
    title: a.title, url: a.url, summary: a.description ?? "", publishedAt: a.published_at ? new Date(a.published_at) : null,
    feed: { name: a.source ?? "Marketaux", url: "", kind: "media" as const },
  }));
}

export async function refreshNews() {
  const db = await getDb();
  const companies = await db.select({ id: schema.companies.id, ticker: schema.companies.ticker, name: schema.companies.name }).from(schema.companies);
  const matchers = buildMatchers(companies);
  const held = new Set((await db.selectDistinct({ id: schema.transactions.companyId }).from(schema.transactions)).map((r) => r.id));
  const watched = new Set((await db.selectDistinct({ id: schema.watchlist.companyId }).from(schema.watchlist)).map((r) => r.id));

  const errors: string[] = [];
  const batches = await Promise.all([...FEEDS.map((f) => readFeed(f).catch((e) => { errors.push(String(e.message ?? e)); return []; })),
    readMarketaux().catch((e) => { errors.push(String(e.message ?? e)); return []; })]);
  let added = 0, tagged = 0;
  for (const item of batches.flat()) {
    const text = `${item.title}. ${item.summary}`;
    const themes = Object.entries(THEMES).filter(([, re]) => re.test(text)).map(([t]) => t);
    const hits = matchers.map((m) => ({ m, why: m.test(text) })).filter((h) => h.why);
    if (!themes.length && !hits.length) continue; // not market news
    const official = item.feed.kind === "official";
    const [row] = await db.insert(schema.newsItems).values({
      url: item.url, title: item.title, summary: item.summary, sourceName: item.feed.name, sourceKind: item.feed.kind,
      publishedAt: item.publishedAt && !isNaN(item.publishedAt.getTime()) ? item.publishedAt : null,
      credibility: official ? "official" : "developing",
      credibilityNote: official ? `Official source: ${item.feed.name}.` : `Only ${item.feed.name} so far. Not yet confirmed by a second outlet or an official filing.`,
      themes: themes.join(","),
    }).onConflictDoNothing().returning({ id: schema.newsItems.id });
    if (!row) continue;
    added++;
    if (!official) await crossCheck(row.id, item);
    for (const { m, why } of hits) {
      await db.insert(schema.newsCompanies).values({ newsId: row.id, companyId: m.id, why }).onConflictDoNothing();
      tagged++;
      if (held.has(m.id) || watched.has(m.id)) {
        await queueAlert({
          companyId: m.id, kind: themes.includes("insider dealing") ? "insider" : themes.includes("dividend") ? "dividend" : "news",
          message: `${m.ticker}${held.has(m.id) ? " (you hold this)" : ""}: ${item.title} — ${item.feed.name}${official ? "" : " · one source so far, be careful"}`,
          sourceUrl: item.url,
        });
      }
    }
  }
  return { added, tagged, errors };
}

export async function companyNews(companyId: number, limit = 20) {
  const db = await getDb();
  return db.select({ n: schema.newsItems, why: schema.newsCompanies.why }).from(schema.newsCompanies)
    .innerJoin(schema.newsItems, eq(schema.newsCompanies.newsId, schema.newsItems.id))
    .where(eq(schema.newsCompanies.companyId, companyId)).limit(limit);
}

const STOP = new Set(["the","a","an","of","to","in","on","for","and","as","at","by","with","from","is","its","it","after","over","new","says","plc"]);
const tokens = (t: string) => new Set(t.toLowerCase().replace(/[^a-z0-9₦ ]/g, " ").split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)));
function similarity(a: string, b: string) {
  const A = tokens(a), B = tokens(b);
  const inter = [...A].filter((w) => B.has(w)).length;
  return inter / Math.max(1, Math.min(A.size, B.size));
}

/** "Confirmed" = a different outlet reported a very similar headline within 48 hours. */
async function crossCheck(newsId: number, item: RawItem) {
  const db = await getDb();
  const since = new Date((item.publishedAt?.getTime() ?? Date.now()) - 48 * 3600e3);
  const others = await db.select().from(schema.newsItems)
    .where(and(gte(schema.newsItems.fetchedAt, since), ne(schema.newsItems.sourceName, item.feed.name), ne(schema.newsItems.id, newsId)));
  const match = others.find((o) => similarity(o.title, item.title) >= 0.6);
  if (!match) return;
  const note = (src: string) => `Also reported by ${src}. Two outlets agree; still check the official filing before acting.`;
  await db.update(schema.newsItems).set({ credibility: "confirmed", credibilityNote: note(match.sourceName) }).where(eq(schema.newsItems.id, newsId));
  if (match.credibility === "developing") {
    await db.update(schema.newsItems).set({ credibility: "confirmed", credibilityNote: note(item.feed.name) }).where(eq(schema.newsItems.id, match.id));
  }
}
