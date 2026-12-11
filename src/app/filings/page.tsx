import { daysAgo } from "@/lib/num";
import Link from "next/link";
import { connection } from "next/server";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { latestFilings } from "@/lib/info";
import { findCompany } from "@/lib/companies";
import { FilingList } from "@/components/FilingList";
import { PageHead, Panel, Tick } from "@/components/ui";

const CATS = [["", "All"], ["results", "Results"], ["forecast", "Earnings forecasts"], ["dividend", "Dividends & actions"], ["insider", "Director dealings"], ["capital", "Capital raising"], ["board", "Board meetings"], ["agm", "AGMs"], ["regulatory", "Regulatory"], ["management", "Management"]] as const;

export default async function Filings({ searchParams }: PageProps<"/filings">) {
  await connection();
  const sp = await searchParams;
  const cat = String(sp.cat ?? ""), t = String(sp.t ?? "").toUpperCase();
  const c = t ? await findCompany(t) : undefined;
  const db = await getDb();
  const [items, clusters] = await Promise.all([
    latestFilings({ category: cat || undefined, companyId: c?.id, limit: 120 }),
    db.select({ sym: schema.disclosures.symbol, n: sql<number>`count(*)::int`, last: sql<Date>`max(${schema.disclosures.publishedAt})` }).from(schema.disclosures)
      .where(and(eq(schema.disclosures.category, "insider"), gte(schema.disclosures.publishedAt, daysAgo(30))))
      .groupBy(schema.disclosures.symbol).orderBy(desc(sql`count(*)`)).limit(15),
  ]);
  const link = (k: string) => `/filings?cat=${k}${t ? `&t=${t}` : ""}`;
  return (
    <div className="space-y-4">
      <PageHead title={c ? `NGX filings · ${c.ticker}` : "NGX filings"} sub="Official company disclosures straight from the Nigerian Exchange: results, dividends, director dealings, board meetings and more. These are what move prices first." />
      <div className="flex flex-wrap gap-2 text-xs">{CATS.map(([k, l]) => <Link prefetch={false} key={k} href={link(k)} className={`btn-ghost ${cat === k ? "!border-accent text-accent" : ""}`}>{l}</Link>)}{c && <Link prefetch={false} href={`/filings?cat=${cat}`} className="btn-ghost">All companies ×</Link>}</div>
      <div className="grid xl:grid-cols-3 gap-4">
        <div className="card xl:col-span-2"><FilingList items={items} /></div>
        <div className="space-y-4">
          <Panel title="Director dealing clusters (30 days)">
            {clusters.length ? <ul className="text-sm space-y-1">{clusters.map((r) => r.sym && <li key={r.sym} className="flex justify-between"><Tick t={r.sym} /><span className={`num ${r.n >= 3 ? "text-warn" : "text-muted"}`}>{r.n} notice{r.n > 1 ? "s" : ""}{r.n >= 3 ? " · cluster" : ""}</span></li>)}</ul>
              : <p className="text-sm text-muted">No director dealings in 30 days.</p>}
            <p className="text-[0.7rem] text-muted mt-2">3+ notices in a month often means directors are buying or selling together. Open the filing to see which way.</p>
          </Panel>
          <Panel title="How filings are labelled">
            <p className="text-xs text-muted">The category comes from NGX’s own filing type. Green / red marks words like “dividend”, “profit” or “suspension” in the title: a quick hint, not a reading of the document.</p>
          </Panel>
        </div>
      </div>
    </div>
  );
}
