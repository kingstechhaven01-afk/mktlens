import Link from "next/link";
import { companyPath } from "@/lib/companies";
import { connection } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getHoldings } from "@/lib/portfolio";
import { money, pct, n } from "@/lib/num";
import { ActionForm } from "@/components/ActionForm";
import { addTransaction, importTransactionsCsv, deleteTransaction } from "../actions";

export default async function Portfolio() {
  await connection();
  const db = await getDb();
  const [holdings, txs] = await Promise.all([
    getHoldings(),
    db.select({ t: schema.transactions, ticker: schema.companies.ticker }).from(schema.transactions)
      .innerJoin(schema.companies, eq(schema.transactions.companyId, schema.companies.id))
      .orderBy(desc(schema.transactions.day)).limit(100),
  ]);
  const total = holdings.reduce((s, h) => s + (h.marketValue ?? h.invested), 0);
  const sectors = new Map<string, number>();
  holdings.forEach((h) => sectors.set(h.sector ?? "Unclassified", (sectors.get(h.sector ?? "Unclassified") ?? 0) + (h.marketValue ?? h.invested)));

  return (
    <div className="space-y-6">
      <h1 className="page-title">Portfolio</h1>
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>Stock</th><th>Shares</th><th>Avg cost</th><th>Last close</th><th>Value</th><th>Unrealised</th><th>Realised</th><th>Dividends</th><th>Weight</th></tr></thead>
          <tbody>{holdings.map((h) => (
            <tr key={h.companyId}>
              <td><Link href={companyPath(h)} className="text-accent">{h.ticker}</Link></td>
              <td className="num">{h.shares.toLocaleString()}</td>
              <td className="num">{money(h.avgCost, h.currency)}</td>
              <td className="num">{h.lastClose != null ? <>{money(h.lastClose, h.currency)} <span className="text-muted text-xs">{h.lastDay}</span></> : "—"}</td>
              <td className="num">{h.marketValue != null ? money(h.marketValue, h.currency) : "—"}</td>
              <td className={`num ${(h.unrealised ?? 0) >= 0 ? "text-up" : "text-down"}`}>{h.unrealised != null ? `${money(h.unrealised)} (${pct(h.unrealisedPct)})` : "—"}</td>
              <td className="num">{money(h.realised)}</td>
              <td className="num">{money(h.dividends)}</td>
              <td className="num">{total ? `${(((h.marketValue ?? h.invested) / total) * 100).toFixed(1)}%` : "—"}</td>
            </tr>))}
          </tbody>
        </table>
        {holdings.length === 0 && <p className="text-sm text-muted mt-2">Add your first buy below.</p>}
        {sectors.size > 1 && <p className="text-xs text-muted mt-3">Sector mix: {[...sectors].map(([s, v]) => `${s} ${((v / total) * 100).toFixed(0)}%`).join(" · ")}</p>}
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <ActionForm action={addTransaction} submit="Save" className="card space-y-2">
          <h2 className="font-medium">Add a buy, sell or dividend</h2>
          <div className="grid grid-cols-2 gap-2">
            <input name="ticker" placeholder="Ticker e.g. MTNN or AAPL.US" className="input" required />
            <select name="kind" className="input"><option value="buy">Buy</option><option value="sell">Sell</option><option value="dividend">Dividend</option></select>
            <input name="day" type="date" className="input" required />
            <input name="quantity" type="number" step="any" placeholder="Shares" className="input" />
            <input name="price" type="number" step="any" placeholder="Price per share (dividend: total ₦)" className="input" required />
            <input name="fees" type="number" step="any" placeholder="Fees ₦" className="input" />
            <select name="broker" className="input"><option>Bamboo</option><option>Afro Invest 2.0</option><option value="">Other</option></select>
            <input name="note" placeholder="Note (optional)" className="input" />
          </div>
        </ActionForm>

        <ActionForm action={importTransactionsCsv} submit="Import CSV" className="card space-y-2">
          <h2 className="font-medium">Import from a statement (CSV)</h2>
          <p className="text-sm text-muted">Columns: <code className="num">date,ticker,type,quantity,price,fees,broker</code>. Type is buy, sell or dividend. Dates as YYYY-MM-DD.</p>
          <input type="file" name="file" accept=".csv,text/csv" className="input" />
        </ActionForm>
      </div>

      <div className="card overflow-x-auto">
        <h2 className="font-medium mb-2">Transactions</h2>
        <table className="tbl"><thead><tr><th>Date</th><th>Stock</th><th>Type</th><th>Shares</th><th>Price</th><th>Fees</th><th>Broker</th><th></th></tr></thead>
          <tbody>{txs.map(({ t, ticker }) => (
            <tr key={t.id}><td>{t.day}</td><td>{ticker}</td><td>{t.kind}</td><td className="num">{n(t.quantity).toLocaleString()}</td>
              <td className="num">{money(n(t.price))}</td><td className="num">{money(n(t.fees))}</td><td>{t.broker ?? ""}</td>
              <td><form action={deleteTransaction}><input type="hidden" name="id" value={t.id} /><button className="text-xs text-down">Delete</button></form></td></tr>))}
          </tbody></table>
      </div>
    </div>
  );
}
