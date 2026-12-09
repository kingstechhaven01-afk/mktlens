import Link from "next/link";
import { connection } from "next/server";
import { and, eq, ilike, or, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { companyPath, exchangeName } from "@/lib/companies";

const PAGE = 100;

export default async function Companies({ searchParams }: PageProps<"/companies">) {
  await connection();
  const sp = await searchParams;
  const q = String(sp.q ?? "").trim(), ex = String(sp.ex ?? ""), page = Math.max(1, Number(sp.page ?? 1) || 1);
  const db = await getDb();
  const conds = [];
  if (q) conds.push(or(ilike(schema.companies.ticker, `%${q}%`), ilike(schema.companies.name, `%${q}%`)));
  if (ex) conds.push(eq(schema.companies.exchange, ex));
  const where = conds.length ? and(...conds) : undefined;
  const lastPx = db.select({ c: schema.prices.companyId, day: sql<string>`max(${schema.prices.day})::text`.as("day"), n: sql<number>`count(*)::int`.as("n") })
    .from(schema.prices).groupBy(schema.prices.companyId).as("px");
  const [rows, [{ total }], counts] = await Promise.all([
    db.select({ c: schema.companies, day: lastPx.day, n: lastPx.n }).from(schema.companies).leftJoin(lastPx, eq(lastPx.c, schema.companies.id)).where(where)
      .orderBy(q ? sql`case when upper(${schema.companies.ticker}) = ${q.toUpperCase()} then 0 else 1 end` : sql`1`, sql`case when ${schema.companies.exchange} = 'XNSA' then 0 else 1 end`, schema.companies.ticker)
      .limit(PAGE).offset((page - 1) * PAGE),
    db.select({ total: sql<number>`count(*)::int` }).from(schema.companies).where(where),
    db.select({ ex: schema.companies.exchange, c: sql<number>`count(*)::int` }).from(schema.companies).groupBy(schema.companies.exchange),
  ]);
  const link = (p: Record<string, string | number>) => `/companies?${new URLSearchParams({ q, ex, page: "1", ...Object.fromEntries(Object.entries(p).map(([k, v]) => [k, String(v)])) })}`;
  const pages = Math.ceil(total / PAGE);
  return (
    <div className="space-y-4">
      <div>
        <h1 className="page-title">Companies</h1>
        <p className="page-sub">{counts.map((c) => `${c.c.toLocaleString()} ${exchangeName(c.ex)}`).join(" · ") || "No companies loaded yet. Use the buttons on the Market board."}</p>
      </div>
      <form className="flex gap-2">
        <input name="q" defaultValue={q} placeholder="Search ticker or name" className="input" />
        <select name="ex" defaultValue={ex} className="input w-32"><option value="">All</option><option value="XNSA">NGX</option><option value="US">US</option></select>
        <button className="btn">Search</button>
      </form>
      <div className="card overflow-x-auto">
        <div className="panel-h"><h2>{total.toLocaleString()} found</h2>{pages > 1 && <span className="text-xs text-muted">page {page} of {pages}</span>}</div>
        <table className="tbl"><thead><tr><th>Ticker</th><th>Name</th><th>Market</th><th>Type</th><th>Prices</th></tr></thead>
          <tbody>{rows.map(({ c, day, n }) => (
            <tr key={c.id}>
              <td><Link href={companyPath(c)} className="text-accent font-semibold">{c.ticker}</Link></td>
              <td>{c.name}</td>
              <td className="text-muted">{exchangeName(c.exchange)}</td>
              <td className="text-muted text-xs">{c.kind ?? ""}</td>
              <td className="text-xs num">{day ? <span className="text-up">{n} days, to {day}</span> : <span className="text-muted">not loaded</span>}</td>
            </tr>))}
          </tbody></table>
        {rows.length === 0 && <p className="text-sm text-muted mt-2">No match. Check the spelling, or load the NGX / US lists on the Market board.</p>}
        {pages > 1 && (
          <div className="flex gap-2 mt-3 text-sm">
            {page > 1 && <Link href={link({ page: page - 1 })} className="btn-ghost">← Previous</Link>}
            {page < pages && <Link href={link({ page: page + 1 })} className="btn-ghost">Next →</Link>}
          </div>
        )}
      </div>
    </div>
  );
}
