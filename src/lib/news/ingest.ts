import "server-only";
import { XMLParser } from "fast-xml-parser";
import { eq } from "drizzle-orm";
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
      credibility: official ? "confirmed" : "unverified",
      credibilityNote: official ? `Official source: ${item.feed.name}.` : `Reported by ${item.feed.name}. Not yet matched to an official filing.`,
      themes: themes.join(","),
    }).onConflictDoNothing().returning({ id: schema.newsItems.id });
    if (!row) continue;
    added++;
    for (const { m, why } of hits) {
      await db.insert(schema.newsCompanies).values({ newsId: row.id, companyId: m.id, why }).onConflictDoNothing();
      tagged++;
      if (held.has(m.id) || watched.has(m.id)) {
        await queueAlert({
          companyId: m.id, kind: themes.includes("insider dealing") ? "insider" : themes.includes("dividend") ? "dividend" : "news",
          message: `${m.ticker}${held.has(m.id) ? " (you hold this)" : ""}: ${item.title} — ${item.feed.name}${official ? "" : " · unverified"}`,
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
