import Link from "next/link";
import { companyPath } from "@/lib/companies";
import { connection } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { money, pct, n } from "@/lib/num";
import { ActionForm } from "@/components/ActionForm";
import { addWatch, removeWatch } from "../actions";

export default async function Watchlist() {
  await connection();
  const db = await getDb();
  const rows = await db.select({ w: schema.watchlist, c: schema.companies }).from(schema.watchlist)
    .innerJoin(schema.companies, eq(schema.watchlist.companyId, schema.companies.id));
  const withPrices = await Promise.all(rows.map(async (r) => {
    const p = await db.select().from(schema.prices).where(eq(schema.prices.companyId, r.c.id)).orderBy(desc(schema.prices.day)).limit(2);
    const chg = p.length === 2 ? ((n(p[0].close) - n(p[1].close)) / n(p[1].close)) * 100 : null;
    return { ...r, last: p[0], chg };
  }));
  return (
    <div className="space-y-6">
      <h1 className="page-title">Watchlist</h1>
      <ActionForm action={addWatch} submit="Watch" className="card">
        <div className="grid md:grid-cols-3 gap-2">
          <input name="ticker" placeholder="Ticker e.g. ZENITHBANK or NVDA.US" className="input" required />
          <input name="reason" placeholder="Why are you watching it?" className="input md:col-span-2" />
        </div>
      </ActionForm>
      <div className="card overflow-x-auto">
        <table className="tbl"><thead><tr><th>Stock</th><th>Last close</th><th>Day change</th><th>Why</th><th></th></tr></thead>
          <tbody>{withPrices.map(({ w, c, last, chg }) => (
            <tr key={w.id}>
              <td><Link href={companyPath(c)} className="text-accent">{c.ticker}</Link> <span className="text-muted">{c.name}</span></td>
              <td className="num">{last ? <>{money(n(last.close), c.currency)} <span className="text-xs text-muted">{last.day}</span></> : "—"}</td>
              <td className={`num ${(chg ?? 0) >= 0 ? "text-up" : "text-down"}`}>{pct(chg)}</td>
              <td className="text-sm text-muted">{w.reason}</td>
              <td><form action={removeWatch}><input type="hidden" name="companyId" value={c.id} /><button className="text-xs text-down">Remove</button></form></td>
            </tr>))}</tbody></table>
        {rows.length === 0 && <p className="text-sm text-muted">Nothing on your watchlist yet.</p>}
      </div>
    </div>
  );
}
