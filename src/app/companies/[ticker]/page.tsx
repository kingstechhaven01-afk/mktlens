import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getHoldings } from "@/lib/portfolio";
import { money, pct, n } from "@/lib/num";
import { Sparkline } from "@/components/Sparkline";
import { NewsList } from "@/components/NewsList";
import { latestNews } from "@/lib/news/query";

export default async function Company({ params }: PageProps<"/companies/[ticker]">) {
  await connection();
  const { ticker } = await params;
  const db = await getDb();
  const [c] = await db.select().from(schema.companies).where(eq(schema.companies.ticker, ticker.toUpperCase())).limit(1);
  if (!c) notFound();
  const prices = await db.select().from(schema.prices).where(eq(schema.prices.companyId, c.id)).orderBy(asc(schema.prices.day));
  const closes = prices.map((p) => n(p.close));
  const first = prices[0], last = prices.at(-1);
  const hi = closes.length ? Math.max(...closes) : null, lo = closes.length ? Math.min(...closes) : null;
  const mine = (await getHoldings()).find((h) => h.companyId === c.id);
  const avgVol = prices.length ? prices.slice(-20).reduce((s, p) => s + n(p.volume), 0) / Math.min(20, prices.length) : null;
  return (
    <div className="space-y-4">
      <div><Link href="/companies" className="text-sm text-muted">← Companies</Link>
        <h1 className="text-2xl font-semibold">{c.ticker} <span className="text-muted font-normal">{c.name}</span></h1></div>
      <div className="card">
        {last ? (<>
          <div className="flex flex-wrap gap-6 mb-3">
            <div><div className="text-xs text-muted">Last close ({last.day})</div><div className="num text-xl">{money(n(last.close), c.currency)}</div></div>
            <div><div className="text-xs text-muted">Change since {first?.day}</div><div className="num text-xl">{pct(first ? ((n(last.close) - n(first.close)) / n(first.close)) * 100 : null)}</div></div>
            <div><div className="text-xs text-muted">Range in period</div><div className="num">{money(lo ?? 0)} – {money(hi ?? 0)}</div></div>
            <div><div className="text-xs text-muted">Avg volume (20 days)</div><div className="num">{avgVol ? Math.round(avgVol).toLocaleString() : "—"}</div></div>
          </div>
          <Sparkline values={closes} />
          <p className="text-xs text-muted mt-2">Source: {last.source}. Check important figures against the official NGX daily price list.</p>
        </>) : <p className="text-sm text-muted">No prices yet. Add it to your watchlist or portfolio, then press “Update prices”.</p>}
      </div>
      {mine && (
        <div className="card text-sm">You hold <span className="num">{mine.shares.toLocaleString()}</span> shares at an average of <span className="num">{money(mine.avgCost)}</span>
          {mine.unrealised != null && <> — unrealised <span className={mine.unrealised >= 0 ? "text-up" : "text-down"}>{money(mine.unrealised)} ({pct(mine.unrealisedPct)})</span></>}.</div>
      )}
      <div className="card"><h2 className="font-medium mb-1">News linked to {c.ticker}</h2><NewsList items={await latestNews({ companyIds: [c.id], limit: 15 })} /></div>
      <div className="card text-sm text-muted">Coming next: company connections map, NGX filings, financial ratios (P/E, P/B, ROE) with plain-language explanations.</div>
      <Link href={`/assistant?q=${encodeURIComponent(`Explain ${c.name} (${c.ticker}) to me simply: what it does and what I should check before investing.`)}`} className="btn inline-block">Ask MktLens about {c.ticker}</Link>
    </div>
  );
}
