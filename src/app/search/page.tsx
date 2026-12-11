import Link from "next/link";
import { connection } from "next/server";
import { searchAll } from "@/lib/search";
import { FilingList } from "@/components/FilingList";
import { NewsList } from "@/components/NewsList";
import { PageHead, Panel, Score, Tick, pct, tone, naira } from "@/components/ui";
import { sectorLabel } from "@/lib/sectors";

const FACT: Record<string, string> = { mpr: "CBN policy rate (MPR)", inflation: "Headline inflation", core_inflation: "Core inflation", food_inflation: "Food inflation", crr: "Cash reserve ratio", corridor: "Rate corridor", tbill_364: "364-day T-bill" };

export default async function Search({ searchParams }: PageProps<"/search">) {
  await connection();
  const sp = await searchParams;
  const q = String(sp.q ?? "").trim();
  const r = q ? await searchAll(q) : null;
  const total = r ? r.stocks.length + r.sectors.length + r.topics.length + r.filings.length + r.news.length + r.facts.length + r.events.length : 0;
  return (
    <div className="space-y-4">
      <PageHead title={q ? `Search: “${q}”` : "Search everything"} sub={r ? `${total} results across stocks, sectors, policy, NGX filings, news, CBN facts and the calendar.` : "Type a ticker, company, sector, policy (interest rate, naira, oil, tax) or any word from a filing or headline."} />
      <form className="flex gap-2"><input name="q" defaultValue={q} className="input !w-96" placeholder="e.g. Dangote, dividend, recapitalisation, MPR" autoFocus /><button className="btn">Search</button></form>
      {r && <>
        {r.stocks.length > 0 && <Panel title={`Stocks · ${r.stocks.length}`}>
          <div className="overflow-x-auto"><table className="tbl"><thead><tr><th>Stock</th><th>Sector</th><th className="text-right">Last</th><th className="text-right">Day</th><th className="text-right">1M</th><th>Score</th></tr></thead>
            <tbody>{r.stocks.map((s) => <tr key={s.id}><td><Tick t={s.ticker} /><div className="text-xs text-muted">{s.name}</div></td><td className="text-xs text-muted">{sectorLabel(s.sector)}</td>
              <td className="num text-right">{s.row ? naira(s.row.last) : "—"}</td><td className={`num text-right ${tone(s.row?.d1)}`}>{pct(s.row?.d1)}</td><td className={`num text-right ${tone(s.row?.m1)}`}>{pct(s.row?.m1)}</td><td><Score s={s.row?.score} /></td></tr>)}</tbody></table></div>
        </Panel>}
        {(r.topics.length > 0 || r.sectors.length > 0) && <div className="grid md:grid-cols-2 gap-4">
          {r.topics.length > 0 && <Panel title="Policy & macro topics">{r.topics.map((t) => (
            <div key={t.key} className="py-1.5 space-y-0.5"><Link prefetch={false} href={`/signals?topic=${t.key}&days=30`} className="text-accent font-medium">{t.label} →</Link>
              <p className="text-xs text-muted">{t.why} Hits: {t.sectors.join(", ") || "all stocks"}.</p>
              <div className="flex flex-wrap gap-x-3 text-xs">{t.stocks.map((s) => <span key={s.t}><Tick t={s.t} /> <span className={tone(s.d1)}>{pct(s.d1)}</span></span>)}</div></div>))}</Panel>}
          {r.sectors.length > 0 && <Panel title="Sectors">{r.sectors.map((s) => (
            <div key={s.key} className="py-1 flex justify-between text-sm"><Link prefetch={false} href={`/stocks?list=1&sector=${encodeURIComponent(s.stats?.sector ?? s.key)}`} className="text-accent">{s.label}</Link>
              {s.stats && <span className="text-xs"><span className={tone(s.stats.w1)}>{pct(s.stats.w1)} 1W</span> · <span className={tone(s.stats.m1)}>{pct(s.stats.m1)} 1M</span> · {s.stats.count} stocks</span>}</div>))}</Panel>}
        </div>}
        {r.facts.length > 0 && <Panel title="CBN & economy facts">{r.facts.map((f) => <div key={f.id} className="text-sm py-0.5">{FACT[f.key] ?? f.key.replace(/_/g, " ")}: <b>{f.value != null ? `${f.value}%` : f.text}</b> <span className="text-xs text-muted">as of {f.asOf} · <a href={f.sourceUrl} className="hover:underline" target="_blank" rel="noreferrer">source</a></span></div>)}</Panel>}
        {r.filings.length > 0 && <Panel title={`NGX filings · ${r.filings.length}`}><FilingList items={r.filings} /></Panel>}
        {r.news.length > 0 && <Panel title={`News · ${r.news.length}`}><NewsList items={r.news} /></Panel>}
        {r.events.length > 0 && <Panel title="Calendar">{r.events.map(({ e, t }) => <div key={e.id} className="text-sm py-0.5 flex gap-3"><span className="num text-xs text-muted w-20">{e.day}</span>{t && <Tick t={t} />}<span>{e.title}</span></div>)}</Panel>}
        {!total && <p className="text-sm text-muted">Nothing found for “{q}”. Try a ticker, a company name, or a topic like “interest rate”.</p>}
      </>}
    </div>
  );
}
