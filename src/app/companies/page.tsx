import Link from "next/link";
import { connection } from "next/server";
import { ilike, or } from "drizzle-orm";
import { getDb, schema } from "@/db";

export default async function Companies({ searchParams }: PageProps<"/companies">) {
  await connection();
  const q = String((await searchParams).q ?? "").trim();
  const db = await getDb();
  const base = db.select().from(schema.companies);
  const rows = await (q ? base.where(or(ilike(schema.companies.ticker, `%${q}%`), ilike(schema.companies.name, `%${q}%`))) : base)
    .orderBy(schema.companies.ticker).limit(300);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Companies</h1>
      <form className="flex gap-2"><input name="q" defaultValue={q} placeholder="Search ticker or name" className="input" /><button className="btn">Search</button></form>
      <div className="card overflow-x-auto">
        <table className="grid"><thead><tr><th>Ticker</th><th>Name</th><th>Exchange</th></tr></thead>
          <tbody>{rows.map((c) => (
            <tr key={c.id}><td><Link href={`/companies/${c.ticker}`} className="text-accent">{c.ticker}</Link></td><td>{c.name}</td><td className="text-muted">{c.exchange === "XNSA" ? "NGX" : c.exchange}</td></tr>))}
          </tbody></table>
        {rows.length === 0 && <p className="text-sm text-muted">No companies loaded yet. Use “Load NGX companies” on the Overview page.</p>}
      </div>
    </div>
  );
}
