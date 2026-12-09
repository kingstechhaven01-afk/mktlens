import { isoDaysAgo } from "@/lib/num";
import { recentFilings, insiderTrades, codeText } from "@/lib/sec";

const KEY_FORMS = new Set(["10-K", "10-Q", "8-K", "DEF 14A", "S-1", "20-F", "6-K", "SC 13D", "SC 13G", "4"]);

export async function SecPanel({ cik }: { cik: number }) {
  let data;
  try {
    data = await recentFilings(cik, 60);
  } catch (e) {
    return <div className="card text-sm text-warn">Couldn’t reach SEC EDGAR right now: {(e as Error).message}</div>;
  }
  const trades = await insiderTrades(cik, data.filings, 10).catch(() => []);
  const since = isoDaysAgo(90);
  const recent = trades.filter((t) => t.date >= since);
  const buys = recent.filter((t) => t.action === "Buy"), sells = recent.filter((t) => t.action === "Sell");
  const people = (l: typeof trades) => new Set(l.map((t) => t.who)).size;
  const filings = data.filings.filter((f) => KEY_FORMS.has(f.form)).slice(0, 15);

  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <div className="card">
        <div className="panel-h"><h2>Insider trades (SEC Form 4)</h2><span className="text-xs text-muted">official</span></div>
        <div className="flex flex-wrap gap-3 text-xs mb-3">
          <span className="chip text-up">{buys.length} open-market buys by {people(buys)} people (90 days)</span>
          <span className="chip text-down">{sells.length} open-market sells by {people(sells)} people (90 days)</span>
          {people(buys) >= 3 && <span className="chip text-up border-up/50">Cluster buying: 3+ insiders bought</span>}
          {people(sells) >= 3 && <span className="chip text-warn border-warn/50">Cluster selling: 3+ insiders sold</span>}
        </div>
        {trades.length === 0 ? <p className="text-sm text-muted">No recent Form 4 filings found.</p> : (
          <div className="overflow-x-auto"><table className="tbl"><thead><tr><th>Date</th><th>Who</th><th>What</th><th className="text-right">Shares</th><th className="text-right">Price</th></tr></thead>
            <tbody>{trades.slice(0, 15).map((t, i) => (
              <tr key={i}>
                <td className="num text-xs">{t.date}</td>
                <td className="text-xs">{t.who}<div className="text-muted">{t.role}</div></td>
                <td className={`text-xs ${t.action === "Buy" ? "text-up" : t.action === "Sell" ? "text-down" : "text-muted"}`}><a href={t.url} target="_blank" rel="noopener noreferrer" className="hover:underline">{codeText(t.code)}</a></td>
                <td className="num text-right text-xs">{t.shares.toLocaleString()}</td>
                <td className="num text-right text-xs">{t.price != null ? `$${t.price.toLocaleString()}` : "—"}</td>
              </tr>))}</tbody></table></div>
        )}
        <p className="text-[0.65rem] text-muted mt-2">Routine awards, tax withholding and planned (10b5-1) sales are common and usually mean less than open-market buys.</p>
      </div>
      <div className="card">
        <div className="panel-h"><h2>Latest SEC filings</h2><a href={`https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${cik}`} target="_blank" rel="noopener noreferrer" className="text-xs text-accent">All on EDGAR →</a></div>
        <ul className="divide-y divide-line text-sm">
          {filings.map((f) => (
            <li key={f.accession + f.primary} className="py-1.5 flex gap-3">
              <span className="num text-xs text-muted w-20 shrink-0">{f.date}</span>
              <span className="chip text-info shrink-0">{f.form}</span>
              <a href={f.url} target="_blank" rel="noopener noreferrer" className="hover:text-accent truncate">{f.description}</a>
            </li>))}
        </ul>
        <p className="text-[0.65rem] text-muted mt-2">10-K = yearly report · 10-Q = quarterly report · 8-K = major event · 4 = insider trade.</p>
      </div>
    </div>
  );
}
