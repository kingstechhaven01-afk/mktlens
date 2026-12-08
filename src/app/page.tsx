import Link from "next/link";
import { connection } from "next/server";
import { getHoldings, companyCount } from "@/lib/portfolio";
import { money, pct } from "@/lib/num";
import { ActionButton } from "@/components/ActionForm";
import { importNgxCompanies, syncPrices } from "./actions";

export default async function Overview() {
  await connection();
  const [holdings, count] = await Promise.all([getHoldings(), companyCount()]);
  const invested = holdings.reduce((s, h) => s + h.invested, 0);
  const value = holdings.reduce((s, h) => s + (h.marketValue ?? h.invested), 0);
  const divs = holdings.reduce((s, h) => s + h.dividends, 0);
  const realised = holdings.reduce((s, h) => s + h.realised, 0);
  const setup = [
    { done: !!process.env.EODHD_API_KEY, text: "Add a free EODHD key (EODHD_API_KEY) for NGX prices" },
    { done: count > 0, text: "Load the NGX company list" },
    { done: holdings.length > 0, text: "Add your Bamboo / Afro Invest holdings" },
    { done: !!process.env.ANTHROPIC_API_KEY, text: "Add an Anthropic key (ANTHROPIC_API_KEY) for the AI assistant" },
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

      {setup.some((s) => !s.done) && (
        <div className="card">
          <h2 className="font-medium mb-2">Getting started</h2>
          <ul className="text-sm space-y-1">
            {setup.map((s) => <li key={s.text} className={s.done ? "text-up" : "text-muted"}>{s.done ? "✓" : "○"} {s.text}</li>)}
          </ul>
        </div>
      )}

      <div className="card flex flex-wrap gap-4">
        <ActionButton action={importNgxCompanies} label={count ? `Refresh NGX list (${count} loaded)` : "Load NGX companies"} />
        <ActionButton action={syncPrices} label="Update prices for my stocks" />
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
    </div>
  );
}
