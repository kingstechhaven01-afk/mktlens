import Link from "next/link";
import { connection } from "next/server";
import { getHoldings } from "@/lib/portfolio";
import { money, pct } from "@/lib/num";
import { ActionButton } from "@/components/ActionForm";
import { importNgxCompanies, importUsCompanies, syncPrices, refreshNewsAction } from "./actions";
import { latestNews, recentAlerts, dataFreshness } from "@/lib/news/query";
import { NewsList } from "@/components/NewsList";
import { scoreCompanies } from "@/lib/score";
import { ScoreTable, ScoreHowTo } from "@/components/ScoreTable";
import { companyPath } from "@/lib/companies";
import { getDb, schema } from "@/db";
import { sql } from "drizzle-orm";

const fmt = (d: Date | null) => d ? d.toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" }) : "never";
const staleDays = (day: string | null) => day ? (Date.now() - new Date(day).getTime()) / 864e5 : 0;

export default async function Board() {
  await connection();
  const db = await getDb();
  const [holdings, alerts, fresh, scores, watched, byEx] = await Promise.all([
    getHoldings(), recentAlerts(8), dataFreshness(), scoreCompanies(),
    db.selectDistinct({ id: schema.watchlist.companyId }).from(schema.watchlist),
    db.select({ ex: schema.companies.exchange, c: sql<number>`count(*)::int` }).from(schema.companies).groupBy(schema.companies.exchange),
  ]);
  const myNews = await latestNews({ companyIds: holdings.map((h) => h.companyId), limit: 8 });
  const mine = new Set([...holdings.map((h) => h.companyId), ...watched.map((w) => w.id)]);
  const myScores = scores.filter((s) => mine.has(s.companyId));
  const movers = scores.filter((s) => s.dayChg != null).sort((a, b) => b.dayChg! - a.dayChg!);
  const gainers = movers.filter((m) => m.dayChg! > 0).slice(0, 5), losers = movers.slice(-5).reverse().filter((m) => m.dayChg! < 0);
  const ngxCount = byEx.find((r) => r.ex === "XNSA")?.c ?? 0, usCount = byEx.find((r) => r.ex === "US")?.c ?? 0;

  const currencies = [...new Set(holdings.map((h) => h.currency))];
  const totals = (currencies.length ? currencies : ["NGN"]).map((cur) => {
    const hs = holdings.filter((h) => h.currency === cur);
    const invested = hs.reduce((s, h) => s + h.invested, 0), value = hs.reduce((s, h) => s + (h.marketValue ?? h.invested), 0);
    return { cur, invested, value, pl: value - invested, plPct: invested ? ((value - invested) / invested) * 100 : null, income: hs.reduce((s, h) => s + h.dividends + h.realised, 0) };
  });
  const bulls = scores.filter((s) => s.label === "Bullish").length, bears = scores.filter((s) => s.label === "Bearish").length;

  const setup = [
    { done: !!process.env.EODHD_API_KEY, text: "Add a free EODHD key (EODHD_API_KEY) for prices" },
    { done: ngxCount > 0, text: "Load the NGX company list (button below)" },
    { done: usCount > 0, text: "Load the US company list (button below)" },
    { done: holdings.length > 0, text: "Add your Bamboo / Afro Invest holdings on Portfolio" },
    { done: !!process.env.ANTHROPIC_API_KEY, text: "Add an Anthropic key (ANTHROPIC_API_KEY) for Ask MktLens" },
    { done: !!process.env.TELEGRAM_BOT_TOKEN && !!process.env.TELEGRAM_CHAT_ID, text: "Connect Telegram for alerts" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="page-title">Market board</h1>
          <p className="page-sub">{new Date().toLocaleDateString("en-NG", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Lagos" })} · prices up to <span className={staleDays(fresh.lastPriceDay) > 4 ? "text-warn" : "text-fg"}>{fresh.lastPriceDay ?? "none yet"}</span> · news checked {fmt(fresh.lastNews)}</p>
        </div>
        <p className="text-xs text-muted num">{ngxCount.toLocaleString()} NGX · {usCount.toLocaleString()} US companies · {scores.length} scored</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {totals.flatMap((t) => [
          ["Portfolio value" + (totals.length > 1 ? ` (${t.cur})` : ""), money(t.value, t.cur), ""],
          ["Unrealised P/L", `${money(t.pl, t.cur)}`, pct(t.plPct), t.pl],
        ] as [string, string, string, number?][]).concat([
          ["Board mood", `${bulls} bullish · ${bears} bearish`, `of ${scores.length} scored stocks`],
          ["Alerts (recent)", String(alerts.length), alerts[0] ? `latest ${fmt(alerts[0].createdAt)}` : "none yet"],
        ]).map(([k, v, sub, sign]) => (
          <div key={k} className="card">
            <div className="text-[0.65rem] uppercase tracking-wider text-muted">{k}</div>
            <div className={`num text-lg mt-1 ${sign == null ? "" : sign >= 0 ? "text-up" : "text-down"}`}>{v}</div>
            {sub && <div className="text-xs text-muted num">{sub}</div>}
          </div>
        ))}
      </div>

      {setup.some((s) => !s.done) && (
        <div className="card">
          <div className="panel-h"><h2>Getting started</h2><span className="text-xs text-muted">{setup.filter((s) => s.done).length}/{setup.length} done</span></div>
          <ul className="text-sm grid md:grid-cols-2 gap-1">
            {setup.map((s) => <li key={s.text} className={s.done ? "text-up" : "text-muted"}>{s.done ? "✓" : "○"} {s.text}</li>)}
          </ul>
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="card lg:col-span-2">
          <div className="panel-h"><h2>Scores: my stocks</h2><Link href="/scanner" className="text-xs text-accent">Full scanner →</Link></div>
          {myScores.length ? <ScoreTable rows={myScores} compact /> : (
            <p className="text-sm text-muted">No scores yet. Add holdings or watchlist stocks, then press “Update prices for my stocks”. Each stock needs 30+ days of prices. You can also open any company and press “Load prices”.</p>
          )}
        </div>
        <div className="card">
          <div className="panel-h"><h2>Top movers (last session)</h2></div>
          {movers.length === 0 ? <p className="text-sm text-muted">Movers show once prices are loaded.</p> : (
            <div className="space-y-3 text-sm">
              {[["Gainers", gainers], ["Losers", losers]].map(([label, list]) => (
                <div key={label as string}>
                  <div className="text-xs text-muted mb-1">{label as string}</div>
                  {(list as typeof gainers).map((m) => (
                    <Link key={m.companyId} href={companyPath(m)} className="flex justify-between py-0.5 hover:text-accent">
                      <span className="font-medium">{m.ticker}</span>
                      <span className={`num ${m.dayChg! >= 0 ? "text-up" : "text-down"}`}>{pct(m.dayChg)}</span>
                    </Link>
                  ))}
                  {(list as typeof gainers).length === 0 && <p className="text-xs text-muted">None</p>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="card lg:col-span-2">
          <div className="panel-h"><h2>News on my stocks</h2><Link href="/news" className="text-xs text-accent">All news →</Link></div>
          <NewsList items={myNews} />
        </div>
        <div className="card">
          <div className="panel-h"><h2>Alerts</h2><span className="text-xs text-muted">sent to Telegram</span></div>
          {alerts.length === 0 ? <p className="text-sm text-muted">No alerts yet. You&apos;ll get one when a stock you hold moves 5%+ or is in the news.</p> : (
            <ul className="text-sm space-y-2">{alerts.map((a) => (
              <li key={a.id}><span className="text-[0.65rem] text-muted uppercase">{a.kind.replace("_", " ")} · {fmt(a.createdAt)}{a.sentAt ? " · sent" : ""}</span><br />
                {a.sourceUrl ? <a href={a.sourceUrl} target="_blank" rel="noopener noreferrer" className="hover:text-accent">{a.message}</a> : a.message}</li>))}</ul>)}
        </div>
      </div>

      <div className="card">
        <div className="panel-h"><h2>Data controls</h2><span className="text-xs text-muted">Company list updated {fmt(fresh.companyList)} · last Telegram alert {fmt(fresh.lastTelegram)}</span></div>
        <div className="flex flex-wrap gap-3">
          <ActionButton action={importNgxCompanies} label={ngxCount ? `Refresh NGX list (${ngxCount})` : "Load NGX companies"} />
          <ActionButton action={importUsCompanies} label={usCount ? `Refresh US list (${usCount.toLocaleString()})` : "Load US companies"} />
          <ActionButton action={syncPrices} label="Update prices for my stocks" />
          <ActionButton action={refreshNewsAction} label="Refresh news" />
        </div>
        <p className="text-xs text-muted mt-2">Prices update automatically every weekday at 5 PM Lagos time. The free price plan allows 20 price loads a day.</p>
      </div>

      <div className="card"><ScoreHowTo /></div>
    </div>
  );
}
