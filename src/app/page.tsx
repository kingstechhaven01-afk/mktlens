import Link from "next/link";
import { connection } from "next/server";
import { getHoldings, companyCount } from "@/lib/portfolio";
import { money, pct } from "@/lib/num";
import { ActionButton } from "@/components/ActionForm";
import { importNgxCompanies, syncPrices, refreshNewsAction } from "./actions";
import { latestNews, recentAlerts, dataFreshness } from "@/lib/news/query";
import { NewsList } from "@/components/NewsList";

const fmt = (d: Date | null) => d ? d.toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" }) : "never";
const staleDays = (day: string | null) => day ? (Date.now() - new Date(day).getTime()) / 864e5 : 0;

export default async function Overview() {
  await connection();
  const [holdings, count, alerts, fresh] = await Promise.all([getHoldings(), companyCount(), recentAlerts(8), dataFreshness()]);
  const myNews = await latestNews({ companyIds: holdings.map((h) => h.companyId), limit: 8 });
  const invested = holdings.reduce((s, h) => s + h.invested, 0);
  const value = holdings.reduce((s, h) => s + (h.marketValue ?? h.invested), 0);
  const unpriced = holdings.filter((h) => h.marketValue == null).map((h) => h.ticker);
  const divs = holdings.reduce((s, h) => s + h.dividends, 0);
  const realised = holdings.reduce((s, h) => s + h.realised, 0);
  const setup = [
    { done: !!process.env.EODHD_API_KEY, text: "Add a free EODHD key (EODHD_API_KEY) for NGX prices" },
    { done: count > 0, text: "Load the NGX company list" },
    { done: holdings.length > 0, text: "Add your Bamboo / Afro Invest holdings" },
    { done: !!process.env.ANTHROPIC_API_KEY, text: "Add an Anthropic key (ANTHROPIC_API_KEY) for the AI assistant" },
    { done: !!process.env.TELEGRAM_BOT_TOKEN && !!process.env.TELEGRAM_CHAT_ID, text: "Connect Telegram for alerts (TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID)" },
  ];
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Overview</h1>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[["Invested", money(invested)], ["Market value", money(value)],
          ["Unrealised P/L", `${money(value - invested)} (${pct(invested ? ((value - invested) / invested) * 100 : null)})`],
          ["Dividends + realised", money(divs + realised)]].map(([k, v]) => (
          <div key={k} className="card"><div className="text-xs text-muted">{k}</div><div className="num text-lg mt-1">{v}</div></div>
        ))}
      </div>
      {unpriced.length > 0 && <p className="text-xs text-warn">No price yet for {unpriced.join(", ")}: counted at what you paid until prices are updated.</p>}

      {setup.some((s) => !s.done) && (
        <div className="card">
          <h2 className="font-medium mb-2">Getting started</h2>
          <ul className="text-sm space-y-1">
            {setup.map((s) => <li key={s.text} className={s.done ? "text-up" : "text-muted"}>{s.done ? "✓" : "○"} {s.text}</li>)}
          </ul>
        </div>
      )}

      <div className="card text-xs text-muted flex flex-wrap gap-x-6 gap-y-1">
        <span className="text-fg font-medium">Data freshness</span>
        <span>Prices up to: <b className={staleDays(fresh.lastPriceDay) > 4 ? "text-warn" : "text-fg"}>{fresh.lastPriceDay ?? "none yet"}</b></span>
        <span>News checked: <b className="text-fg">{fmt(fresh.lastNews)}</b></span>
        <span>Company list: <b className="text-fg">{fmt(fresh.companyList)}</b></span>
        <span>Last Telegram alert: <b className="text-fg">{fmt(fresh.lastTelegram)}</b></span>
      </div>

      <div className="card flex flex-wrap gap-4">
        <ActionButton action={importNgxCompanies} label={count ? `Refresh NGX list (${count} loaded)` : "Load NGX companies"} />
        <ActionButton action={syncPrices} label="Update prices for my stocks" />
        <ActionButton action={refreshNewsAction} label="Refresh news" />
      </div>

      <div className="card">
        <div className="flex justify-between mb-2"><h2 className="font-medium">Holdings</h2><Link href="/portfolio" className="text-sm text-accent">Manage →</Link></div>
        {holdings.length === 0 ? <p className="text-sm text-muted">No holdings yet.</p> : (
          <table className="grid"><thead><tr><th>Stock</th><th>Shares</th><th>Value</th><th>P/L</th></tr></thead>
            <tbody>{holdings.map((h) => (
              <tr key={h.companyId}>
                <td><Link href={`/companies/${h.ticker}`} className="text-accent">{h.ticker}</Link> <span className="text-muted">{h.name}</span></td>
                <td className="num">{h.shares.toLocaleString()}</td>
                <td className="num">{h.marketValue != null ? money(h.marketValue, h.currency) : "no price yet"}</td>
                <td className={`num ${(h.unrealised ?? 0) >= 0 ? "text-up" : "text-down"}`}>{h.unrealised != null ? `${money(h.unrealised, h.currency)} (${pct(h.unrealisedPct)})` : "—"}</td>
              </tr>))}</tbody></table>
        )}
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="card">
          <h2 className="font-medium mb-2">Alerts</h2>
          {alerts.length === 0 ? <p className="text-sm text-muted">No alerts yet.</p> : (
            <ul className="text-sm space-y-2">{alerts.map((a) => (
              <li key={a.id}><span className="text-xs text-muted">{a.createdAt.toLocaleString("en-NG", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Lagos" })} · {a.kind}{a.sentAt ? " · sent" : ""}</span><br />
                {a.sourceUrl ? <a href={a.sourceUrl} target="_blank" rel="noopener noreferrer" className="hover:text-accent">{a.message}</a> : a.message}</li>))}</ul>)}
        </div>
        <div className="card"><div className="flex justify-between mb-1"><h2 className="font-medium">News on my holdings</h2><Link href="/news" className="text-sm text-accent">All news →</Link></div><NewsList items={myNews} /></div>
      </div>
    </div>
  );
}
