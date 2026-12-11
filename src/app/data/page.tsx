import { msSince } from "@/lib/num";
import { connection } from "next/server";
import { sql } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { feedStatus } from "@/lib/info";
import { ActionButton } from "@/components/ActionForm";
import { PageHead, Panel } from "@/components/ui";
import { runUpdate, recompute } from "../actions";

export const maxDuration = 300;
const EXPECT_HOURS: Record<string, number> = { "NGX prices": 30, "NGX disclosures": 30, "Macro (oil, naira)": 30, News: 30, "Scores & board": 30 };

export default async function Data() {
  await connection();
  const db = await getDb();
  const [runs, [counts]] = await Promise.all([feedStatus(), db.select({
    cos: sql<number>`(select count(*)::int from ${schema.companies})`, px: sql<number>`(select count(*)::int from ${schema.prices})`,
    withHist: sql<number>`(select count(*)::int from (select company_id from ${schema.prices} group by company_id having count(*) >= 120) x)`,
    disc: sql<number>`(select count(*)::int from ${schema.disclosures})`, news: sql<number>`(select count(*)::int from ${schema.newsItems})`,
    macro: sql<number>`(select count(*)::int from ${schema.macroSeries})`, scores: sql<number>`(select count(*)::int from ${schema.scores})`,
  }).from(sql`(select 1) one`)]);
  const age = (d: Date | null) => (d ? msSince(d) / 3600e3 : null);
  return (
    <div className="space-y-4">
      <PageHead title="Data status" sub="Every data feed, when it last worked, and what it holds. MktLens updates itself every weekday at 5 PM Lagos time; use the button to update now." />
      <div className="card flex flex-wrap items-center gap-4">
        <ActionButton action={runUpdate} label="Update everything now (takes up to a few minutes)" />
        <ActionButton action={recompute} label="Rebuild scores only" />
      </div>
      <Panel title="Feeds">
        <table className="tbl"><thead><tr><th>Feed</th><th>Status</th><th>Last run</th><th>Last success</th><th>Result</th></tr></thead>
          <tbody>{runs.map((r) => { const a = age(r.lastOk); const stale = a == null || a > (EXPECT_HOURS[r.feed] ?? 30) + 48; return (
            <tr key={r.feed}><td className="font-medium">{r.feed}</td><td>{r.ok ? <span className={stale ? "text-warn" : "text-up"}>{stale ? "● stale" : "● ok"}</span> : <span className="text-down">● failed</span>}</td>
              <td className="text-xs num">{r.ranAt.toLocaleString("en-NG", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Lagos" })}</td>
              <td className="text-xs num">{r.lastOk ? r.lastOk.toLocaleString("en-NG", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Lagos" }) : "never"}</td>
              <td className="text-xs text-muted max-w-md">{r.message}</td></tr>); })}</tbody></table>
        {!runs.length && <p className="text-sm text-muted">Nothing has run yet. Press “Update everything now”.</p>}
      </Panel>
      <Panel title="What’s stored">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">{[["Companies", counts.cos], ["Daily prices", counts.px], ["Stocks with 6m+ history", counts.withHist], ["NGX filings", counts.disc], ["News stories", counts.news], ["Macro readings", counts.macro], ["Score records", counts.scores]].map(([k, v]) => (
          <div key={k as string}><div className="text-[0.65rem] uppercase tracking-wider text-muted">{k}</div><div className="num text-lg">{Number(v).toLocaleString()}</div></div>))}</div>
      </Panel>
      <Panel title="Sources">
        <ul className="text-xs text-muted space-y-1">
          <li><b className="text-fg">Prices (all NGX stocks):</b> NGX’s public daily equities list, delayed. Saved every weekday so history builds up.</li>
          <li><b className="text-fg">Past prices:</b> EODHD free plan (1 year, 20 calls a day), a few stocks each night until all have history. Aggregated, not exchange-official.</li>
          <li><b className="text-fg">Filings:</b> NGX’s public corporate disclosures list (official).</li>
          <li><b className="text-fg">Oil and gas:</b> FRED. <b className="text-fg">Dollar/naira:</b> open.er-api.com. <b className="text-fg">CBN rate, inflation:</b> typed in with a source link on the CBN rates page.</li>
          <li><b className="text-fg">News:</b> Nairametrics and BusinessDay feeds (plus any you add).</li>
        </ul>
      </Panel>
    </div>
  );
}
