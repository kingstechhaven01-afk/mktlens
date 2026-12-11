import Link from "next/link";
import { connection } from "next/server";
import { desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getBoard } from "@/lib/board";
import { ActionForm } from "@/components/ActionForm";
import { PageHead, Panel, Score, Tick, pct, tone, naira } from "@/components/ui";
import { addWatch, removeWatch } from "../actions";

export default async function Watchlist() {
  await connection();
  const db = await getDb();
  const [w, b] = await Promise.all([
    db.select({ w: schema.watchlist, t: schema.companies.ticker, n: schema.companies.name }).from(schema.watchlist).innerJoin(schema.companies, eq(schema.watchlist.companyId, schema.companies.id)),
    getBoard(),
  ]);
  const ids = w.map((x) => x.w.companyId);
  const alerts = ids.length ? await db.select().from(schema.alerts).where(inArray(schema.alerts.companyId, ids)).orderBy(desc(schema.alerts.createdAt)).limit(30) : [];
  const row = new Map((b?.rows ?? []).map((r) => [r.id, r]));
  return (
    <div className="space-y-4">
      <PageHead title="Watchlist" sub="Stocks you are studying. You get Telegram alerts for their NGX filings, news, 5%+ moves and score changes." />
      <ActionForm action={addWatch} submit="Watch" className="card">
        <div className="grid md:grid-cols-3 gap-2"><input name="ticker" placeholder="NGX ticker, e.g. ZENITHBANK" className="input" required /><input name="reason" placeholder="Why are you watching it?" className="input md:col-span-2" /></div>
      </ActionForm>
      <div className="card !p-0 overflow-x-auto">
        <table className="tbl"><thead><tr><th>Stock</th><th className="text-right">Last</th><th className="text-right">Day</th><th className="text-right">1M</th><th>Score</th><th>Why</th><th></th></tr></thead>
          <tbody>{w.map(({ w: x, t, n }) => { const r = row.get(x.companyId); return (
            <tr key={x.id}><td><Tick t={t} /><div className="text-xs text-muted">{n}</div></td><td className="num text-right">{naira(r?.last)}</td><td className={`num text-right ${tone(r?.d1)}`}>{pct(r?.d1)}</td><td className={`num text-right ${tone(r?.m1)}`}>{pct(r?.m1)}</td>
              <td><Score s={r?.score} /></td><td className="text-xs text-muted">{x.reason}</td>
              <td className="whitespace-nowrap"><Link prefetch={false} href={`/connections?t=${t}`} className="text-xs text-accent mr-3">Connections</Link><form action={removeWatch} className="inline"><input type="hidden" name="companyId" value={x.companyId} /><button className="text-xs text-down">Remove</button></form></td></tr>); })}</tbody></table>
        {!w.length && <p className="p-4 text-sm text-muted">Nothing on your watchlist yet.</p>}
      </div>
      <Panel title="Alerts on my watchlist">
        {alerts.length ? <ul className="text-sm space-y-1.5">{alerts.map((a) => <li key={a.id}><span className="text-[0.65rem] uppercase text-muted mr-2">{a.kind.replace("_", " ")} · {a.createdAt.toLocaleString("en-NG", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Lagos" })}{a.sentAt ? " · sent" : ""}</span>{a.sourceUrl ? <a href={a.sourceUrl} target="_blank" rel="noopener noreferrer" className="hover:text-accent">{a.message}</a> : a.message}</li>)}</ul> : <p className="text-sm text-muted">No alerts yet.</p>}
      </Panel>
    </div>
  );
}
