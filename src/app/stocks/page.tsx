import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { and, eq, ilike, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getBoard } from "@/lib/board";
import { sectorLabel } from "@/lib/sectors";
import { PageHead, Score, pct, tone, naira, big } from "@/components/ui";

export default async function Stocks({ searchParams }: PageProps<"/stocks">) {
  await connection();
  const sp = await searchParams;
  const q = String(sp.q ?? "").trim(), sector = String(sp.sector ?? "");
  const db = await getDb();
  const conds = [eq(schema.companies.exchange, "XNSA")];
  if (q) conds.push(or(ilike(schema.companies.ticker, `%${q}%`), ilike(schema.companies.name, `%${q}%`))!);
  if (sector) conds.push(eq(schema.companies.sector, sector));
  const [cos, b] = await Promise.all([db.select().from(schema.companies).where(and(...conds)).orderBy(schema.companies.ticker), getBoard()]);
  // Exact ticker typed in the search bar: go straight to the stock.
  if (q && cos.length && cos.some((c) => c.ticker === q.toUpperCase()) && !sp.list) redirect(`/stocks/${q.toUpperCase()}`);
  const row = new Map((b?.rows ?? []).map((r) => [r.id, r]));
  const sectors = [...new Set(cos.map((c) => c.sector).filter(Boolean))] as string[];
  const list = cos.map((c) => ({ c, r: row.get(c.id) })).sort((x, y) => (y.r?.v20 ?? -1) - (x.r?.v20 ?? -1));
  return (
    <div className="space-y-4">
      <PageHead title="All NGX stocks" sub={`${cos.length} listed securities${q ? ` matching “${q}”` : ""}. Sorted by trading value.`} />
      <form className="flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="Ticker or company name" className="input !w-72" /><input type="hidden" name="list" value="1" />
        <select name="sector" defaultValue={sector} className="input !w-56"><option value="">All sectors</option>{(sector ? [sector] : sectors).concat(sector ? [] : []).sort().map((s) => <option key={s} value={s}>{sectorLabel(s)}</option>)}</select>
        <button className="btn">Search</button>
      </form>
      <div className="card !p-0 overflow-x-auto">
        <table className="tbl"><thead><tr><th>Stock</th><th>Sector</th><th className="text-right">Last</th><th className="text-right">Day</th><th className="text-right">1M</th><th className="text-right">Value/day</th><th>Score</th></tr></thead>
          <tbody>{list.map(({ c, r }) => (
            <tr key={c.id}>
              <td><Link prefetch={false} href={`/stocks/${c.ticker}`} className="text-accent font-semibold">{c.ticker}</Link><div className="text-xs text-muted">{c.name}</div></td>
              <td className="text-xs text-muted">{sectorLabel(c.sector)}</td>
              <td className="num text-right">{r ? naira(r.last) : "—"}</td><td className={`num text-right ${tone(r?.d1)}`}>{pct(r?.d1)}</td><td className={`num text-right ${tone(r?.m1)}`}>{pct(r?.m1)}</td>
              <td className="num text-right text-xs text-muted">{r ? big(r.v20) : "—"}</td><td><Score s={r?.score} /></td>
            </tr>))}</tbody></table>
        {!list.length && <p className="p-4 text-sm text-muted">No match. Data loads on the first update (Data status page).</p>}
      </div>
    </div>
  );
}
