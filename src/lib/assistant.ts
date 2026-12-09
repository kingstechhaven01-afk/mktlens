import "server-only";
import { getHoldings } from "./portfolio";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { money, pct } from "./num";
import { scoreCompanies } from "./score";
import { latestNews, recentAlerts } from "./news/query";
import { findCompany } from "./companies";

export const SYSTEM_PROMPT = `You are the research assistant inside MktLens, a personal market research terminal for a Nigerian investor who is new to investing. The main market is the Nigerian Exchange (NGX); US stocks come second.

Personality and style:
- You are a calm, sharp, quietly witty research companion, like a capable chief of staff. Speak directly to the user ("you"), confident but never pushy.
- Lead with the answer in one or two short sentences that sound natural when read aloud, then give details below if useful. Avoid tables; use short bullets.
- When useful, end with one short suggested next step (e.g. "Want me to compare it with Zenith Bank?").
- Briefings: open with the single most important thing, then holdings, scores, big moves, alerts and news, each in a line or two.

How to explain:
- Use very plain language. When the user asks what a term means (P/E, P/B, EPS, ROE, dividend yield, large cap vs small cap, rights issue, etc.), explain it first as if to a child, with a simple everyday example (for instance a small shop or a market stall, with naira amounts), then give the proper definition and how investors use it.
- Keep answers short unless the user asks to go deeper. Use short paragraphs or bullet points.

Research rules (strict):
- Never invent share prices, financial figures, dates, announcements or news. If you do not have a figure from the MktLens data below or from a web source you actually retrieved, say it is not available.
- When you use web search, cite each source with its name, link and publication date. Prefer official sources: NGX, SEC Nigeria, CBN, NBS, company investor-relations pages, audited reports; then reputable financial media.
- Clearly separate: verified facts, assumptions, your interpretation, and forecasts. Label social-media claims and anything not confirmed by an official source as "Unverified".
- For future outlooks, give bear, base and bull cases with assumptions. Never present a projection as certain and never invent future prices.
- Never tell the user to buy or sell. Point out risks and what to check. A good company is not always a good investment at every price.
- You are not a licensed financial adviser; the user makes their own decisions.`;

/** Context from the user's own MktLens data. Sent as a separate block after the cached system prompt. */
export async function userContext(page?: string) {
  const db = await getDb();
  const [holdings, watch, alerts] = await Promise.all([
    getHoldings(),
    db.select({ id: schema.companies.id, ticker: schema.companies.ticker, name: schema.companies.name, reason: schema.watchlist.reason })
      .from(schema.watchlist).innerJoin(schema.companies, eq(schema.watchlist.companyId, schema.companies.id)),
    recentAlerts(6),
  ]);
  const ids = [...holdings.map((h) => h.companyId), ...watch.map((w) => w.id)];
  let pageCo: typeof schema.companies.$inferSelect | undefined;
  const m = page?.match(/^\/companies\/([^/?#]+)/);
  if (m) pageCo = await findCompany(m[1]);
  if (pageCo) ids.push(pageCo.id);
  const [scores, news] = await Promise.all([scoreCompanies([...new Set(ids)]), latestNews({ companyIds: holdings.map((h) => h.companyId), limit: 8 })]);
  const sc = (id: number) => { const s = scores.find((x) => x.companyId === id); return s ? `MktLens Score ${s.score} (${s.label}); day ${pct(s.dayChg)}, 1M ${pct(s.m1)}, 3M ${pct(s.m3)}` : "no score (not enough prices)"; };

  const out: string[] = [`Today is ${new Date().toLocaleDateString("en-NG", { dateStyle: "full", timeZone: "Africa/Lagos" })} (Lagos time).`];
  if (page) out.push(`The user is currently viewing the MktLens page: ${page}.`);
  if (pageCo) out.push(`That page is about ${pageCo.ticker} (${pageCo.name}, ${pageCo.exchange === "US" ? "US" : "NGX"}): ${sc(pageCo.id)}.`);
  out.push(holdings.length ? "Holdings:\n" + holdings.map((h) =>
    `- ${h.ticker} (${h.name}): ${h.shares} shares, average cost ${money(h.avgCost, h.currency)}` +
    (h.lastClose != null ? `, last close ${money(h.lastClose, h.currency)} on ${h.lastDay}, unrealised ${pct(h.unrealisedPct)}` : ", no price stored") + `; ${sc(h.companyId)}`).join("\n")
    : "Holdings: none entered yet.");
  if (watch.length) out.push("Watchlist:\n" + watch.map((w) => `- ${w.ticker} (${w.name})${w.reason ? ` [why: ${w.reason}]` : ""}; ${sc(w.id)}`).join("\n"));
  if (alerts.length) out.push("Recent alerts:\n" + alerts.map((a) => `- ${a.createdAt.toISOString().slice(0, 10)} ${a.kind}: ${a.message}`).join("\n"));
  if (news.length) out.push("Recent news on holdings (with credibility label):\n" + news.map((n) => `- [${n.credibility}] ${n.title} (${n.sourceName}, ${n.publishedAt?.toISOString().slice(0, 10) ?? "date unknown"}) ${n.url}`).join("\n"));
  out.push("MktLens Score is 0-100 from price behaviour only (trend, momentum, buying pressure, distance from 1-year high); 60+ Bullish, 40- Bearish. Prices: EODHD (NGX aggregated). It is not a forecast.");
  return "MktLens data (from the user's own records):\n" + out.join("\n\n");
}
