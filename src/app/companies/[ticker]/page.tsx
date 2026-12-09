import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { and, asc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getHoldings } from "@/lib/portfolio";
import { money, pct, n, ageDays } from "@/lib/num";
import { NewsList } from "@/components/NewsList";
import { latestNews } from "@/lib/news/query";
import { findCompany, exchangeName } from "@/lib/companies";
import { scoreSeries, labelFor } from "@/lib/score";
import { ScoreBadge, ScoreMeter, DriverBars } from "@/components/Score";
import { PriceChart } from "@/components/PriceChart";
import { ActionForm } from "@/components/ActionForm";
import { loadPricesFor, addWatch } from "../../actions";
import { SecPanel } from "./SecPanel";

export default async function Company({ params }: PageProps<"/companies/[ticker]">) {
  await connection();
  const { ticker } = await params;
  const c = await findCompany(ticker);
  if (!c) notFound();
  const db = await getDb();
  const [prices, holdings, watched] = await Promise.all([
    db.select().from(schema.prices).where(eq(schema.prices.companyId, c.id)).orderBy(asc(schema.prices.day)),
    getHoldings(),
    db.select().from(schema.watchlist).where(and(eq(schema.watchlist.owner, "me"), eq(schema.watchlist.companyId, c.id))).limit(1),
  ]);
  const closes = prices.map((p) => n(p.close));
  const last = prices.at(-1), prev = prices.at(-2);
  const yr = closes.slice(-252);
  const ret = (d: number) => (closes.length > d ? (closes.at(-1)! / closes[closes.length - 1 - d] - 1) * 100 : null);
  const avgVol = prices.length ? prices.slice(-20).reduce((s, p) => s + n(p.volume), 0) / Math.min(20, prices.length) : null;
  const s = scoreSeries(closes, prices.map((p) => n(p.volume)));
  const mine = holdings.find((h) => h.companyId === c.id);
  const cur = c.currency;
  const watchTicker = c.exchange === "US" ? `${c.ticker}.US` : c.ticker;
  const stale = last ? ageDays(last.day) > 4 : false;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/companies" className="text-xs text-muted">← Companies</Link>
          <h1 className="text-2xl font-semibold flex flex-wrap items-center gap-2">{c.ticker}
            <span className="chip text-muted">{exchangeName(c.exchange)}</span>{c.kind && <span className="chip text-muted">{c.kind}</span>}
            {s && <ScoreBadge score={s.score} label={labelFor(s.score)} />}
          </h1>
          <p className="text-muted">{c.name}</p>
        </div>
        <div className="flex flex-wrap gap-2 items-start">
          <ActionForm action={loadPricesFor} submit={prices.length ? "Refresh prices" : "Load prices"} ghost>
            <input type="hidden" name="companyId" value={c.id} />
          </ActionForm>
          {!watched.length && (
            <ActionForm action={addWatch} submit="☆ Add to watchlist" ghost>
              <input type="hidden" name="ticker" value={watchTicker} />
            </ActionForm>
          )}
          <Link href={`/assistant?q=${encodeURIComponent(`Explain ${c.name} (${c.ticker}, ${exchangeName(c.exchange)}) to me simply: what it does, how it makes money, recent news, and what I should check before investing.`)}`} className="btn">✦ Ask about {c.ticker}</Link>
        </div>
      </div>

      {last ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            ["Last close", money(n(last.close), cur), last.day, null],
            ["Day change", pct(prev ? (n(last.close) / n(prev.close) - 1) * 100 : null), prev ? `from ${money(n(prev.close), cur)}` : "", prev ? n(last.close) - n(prev.close) : null],
            ["1 month", pct(ret(21)), "", ret(21)],
            ["3 months", pct(ret(63)), "", ret(63)],
            ["1-year range", `${money(Math.min(...yr), cur)} – ${money(Math.max(...yr), cur)}`, `${yr.length} trading days`, null],
            ["Avg volume (20d)", avgVol ? Math.round(avgVol).toLocaleString() : "—", "shares a day", null],
          ].map(([k, v, sub, sign]) => (
            <div key={k as string} className="card">
              <div className="text-[0.65rem] uppercase tracking-wider text-muted">{k}</div>
              <div className={`num mt-1 ${k === "1-year range" ? "text-sm" : "text-lg"} ${sign == null ? "" : (sign as number) >= 0 ? "text-up" : "text-down"}`}>{v}</div>
              {sub && <div className="text-[0.65rem] text-muted num">{sub}</div>}
            </div>
          ))}
        </div>
      ) : null}

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="card lg:col-span-2">
          <div className="panel-h"><h2>Price chart</h2><span className="text-xs text-muted">{last ? `Source: ${last.source}` : ""}</span></div>
          {prices.length ? <PriceChart bars={prices.map((p) => ({ day: p.day, close: n(p.close), volume: n(p.volume) }))} currency={cur} />
            : <p className="text-sm text-muted">No prices loaded yet. Press “Load prices” above (uses 1 of today’s 20 free price loads).</p>}
          {stale && <p className="text-xs text-warn mt-2">Latest price is from {last!.day}. Press “Refresh prices” for newer data.</p>}
          {c.exchange === "XNSA" && last && <p className="text-xs text-muted mt-1">NGX prices from EODHD are aggregated. Check important figures against the official NGX daily price list.</p>}
        </div>
        <div className="card">
          <div className="panel-h"><h2>MktLens Score</h2></div>
          {s ? (
            <div className="space-y-4">
              <div className="flex items-center gap-3"><ScoreBadge score={s.score} label={labelFor(s.score)} big /></div>
              <ScoreMeter score={s.score} />
              <DriverBars drivers={s.drivers} />
              <p className="text-[0.65rem] text-muted">Built only from this page&apos;s prices. Describes the past, not a forecast or advice.</p>
            </div>
          ) : <p className="text-sm text-muted">Needs at least 30 days of prices{prices.length ? ` (has ${prices.length})` : ""}.</p>}
        </div>
      </div>

      {mine && (
        <div className="card text-sm">
          <div className="panel-h"><h2>My position</h2><Link href="/portfolio" className="text-xs text-accent">Portfolio →</Link></div>
          You hold <span className="num">{mine.shares.toLocaleString()}</span> shares at an average of <span className="num">{money(mine.avgCost, cur)}</span>
          {mine.unrealised != null && <> · value <span className="num">{money(mine.marketValue!, cur)}</span> · unrealised <span className={mine.unrealised >= 0 ? "text-up" : "text-down"}>{money(mine.unrealised, cur)} ({pct(mine.unrealisedPct)})</span></>}
          {mine.dividends > 0 && <> · dividends received <span className="num">{money(mine.dividends, cur)}</span></>}.
        </div>
      )}

      {c.exchange === "US" && c.cik ? (
        <Suspense fallback={<div className="card text-sm text-muted">Loading SEC filings…</div>}><SecPanel cik={c.cik} /></Suspense>
      ) : (
        <div className="card text-sm text-muted">
          <div className="panel-h"><h2>Official filings</h2></div>
          NGX filings reader is coming next. Until then, check the company’s disclosures on the NGX website and its investor-relations page.
        </div>
      )}

      <div className="card">
        <div className="panel-h"><h2>News linked to {c.ticker}</h2><Link href="/news" className="text-xs text-accent">All news →</Link></div>
        <NewsList items={await latestNews({ companyIds: [c.id], limit: 15 })} />
      </div>
    </div>
  );
}
