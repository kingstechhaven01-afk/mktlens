import Link from "next/link";
import { connection } from "next/server";
import { and, asc, gte, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getBoard, getLinks, getStudy, type Row } from "@/lib/board";
import { latestFilings, upcomingEvents } from "@/lib/info";
import { latestNews } from "@/lib/news/query";
import { DRIVERS, sectorLabel } from "@/lib/sectors";
import { mayMoveNext } from "@/lib/ripple";
import { MayMoveList } from "@/components/MayMove";
import { isoDaysAgo, n } from "@/lib/num";
import { PageHead, Panel, Tick, NoData, pct, tone } from "@/components/ui";

const CAT: Record<string, string> = { results: "Results", forecast: "Earnings forecast", dividend: "Dividend / action", insider: "Director dealing", capital: "Capital raise", regulatory: "Regulatory", management: "Management", board: "Board meeting", agm: "AGM", other: "Filing" };
const MOVERS = ["results", "forecast", "dividend", "insider", "capital", "management", "regulatory"];

export default async function Signals({ searchParams }: PageProps<"/signals">) {
  await connection();
  const sp = await searchParams;
  const days = Math.min(30, Math.max(1, Number(sp.days ?? 7) || 7));
  const topic = String(sp.topic ?? "");
  const [b, links, study, filings, news, events] = await Promise.all([
    getBoard(), getLinks(), getStudy(), latestFilings({ sinceDays: days, limit: 200 }),
    latestNews({ theme: topic ? `policy:${topic}` : "policy:", limit: 150 }), upcomingEvents(14),
  ]);
  if (!b) return <NoData />;
  const byId = new Map(b.rows.map((r) => [r.id, r])), byT = new Map(b.rows.map((r) => [r.t, r]));
  const watchNext = (id: number, k = 3) => { const l = links[id]; if (!l) return [] as { t: string; r: number; why: string }[];
    return [...l.followers.map((x) => ({ ...x, why: "next day" })), ...l.peers.map((x) => ({ ...x, why: "same day" }))].sort((a, c) => c.r - a.r)
      .filter((x, i, a) => a.findIndex((y) => y.id === x.id) === i).slice(0, k).map((x) => ({ t: byId.get(x.id)?.t ?? "?", r: x.r, why: x.why })); };
  const Ripple = ({ id }: { id: number }) => { const w = watchNext(id); return w.length ? <span className="text-xs text-muted">Watch: {w.map((x, i) => <span key={x.t}>{i ? ", " : ""}<Tick t={x.t} /> <span title={`Correlation ${x.r.toFixed(2)}, moves ${x.why}`}>({x.why})</span></span>)}</span> : null; };

  // 1. Filings that usually move prices, with the move since and what usually happens next.
  const fl = filings.filter((f) => MOVERS.includes(f.category) && f.companyId);
  const ids = [...new Set(fl.map((f) => f.companyId!))];
  const db = await getDb();
  const px = ids.length ? await db.select({ c: schema.prices.companyId, day: schema.prices.day, close: schema.prices.close }).from(schema.prices)
    .where(and(inArray(schema.prices.companyId, ids), gte(schema.prices.day, isoDaysAgo(days + 10)))).orderBy(asc(schema.prices.day)) : [];
  const before = (c: number, day: string) => { let v: number | null = null; for (const p of px) if (p.c === c && p.day < day) v = n(p.close); return v; };
  const filingRows = fl.map((f) => {
    const r = byId.get(f.companyId!); const base = before(f.companyId!, f.publishedAt.toISOString().slice(0, 10));
    const since = r && base ? (r.last / base - 1) * 100 : null;
    const cell = study?.cells[`${f.category}|${f.tone}`] ?? study?.cells[`${f.category}|all`];
    return { f, r, since, cell };
  }).sort((a, c) => (c.f.tone !== "neutral" ? 1 : 0) - (a.f.tone !== "neutral" ? 1 : 0) || Math.abs(c.since ?? 0) - Math.abs(a.since ?? 0));
  const shown = filingRows.slice(0, 25);

  // 2. Policy topics in the news, the sectors they hit and how those sectors moved.
  const recent = news.filter((x) => (x.publishedAt ?? new Date(0)) >= new Date(isoDaysAgo(days)));
  const topics = DRIVERS.filter((d) => !topic || d.key === topic).map((d) => {
    const items = recent.filter((x) => x.themes?.split(",").includes(`policy:${d.key}`));
    const secs = d.sectors.map((s) => ({ s, st: b.sectors.find((x) => x.sector.toUpperCase() === s) }));
    const stocks = b.rows.filter((r) => d.sectors.includes((r.sec ?? "").toUpperCase())).sort((a, c) => c.v20 - a.v20).slice(0, 8);
    return { d, items, secs, stocks };
  }).filter((t) => t.items.length || topic).sort((a, c) => c.items.length - a.items.length);

  // 3. Unusual trading and 4. big movers with their usual followers.
  const liquid = (r: Row) => r.v20 >= 2e6;
  const unusual = b.rows.filter((r) => (r.rv ?? 0) >= 2.5 && liquid(r) && r.day === b.asOf).sort((a, c) => (c.rv ?? 0) - (a.rv ?? 0)).slice(0, 15);
  const movers = b.rows.filter((r) => r.day === b.asOf && Math.abs(r.d1 ?? 0) >= 5 && liquid(r)).sort((a, c) => Math.abs(c.d1 ?? 0) - Math.abs(a.d1 ?? 0)).slice(0, 15);
  const dayLink = (d: number, l: string) => <Link prefetch={false} href={`/signals?days=${d}${topic ? `&topic=${topic}` : ""}`} className={`btn-ghost ${days === d ? "!border-accent" : ""}`}>{l}</Link>;

  return (
    <div className="space-y-4">
      <PageHead title="Early signals" sub={<>What usually comes before a price move: company filings, government and CBN decisions, unusual buying and selling, and the stocks that tend to follow. Prices as of {b.asOf}.</>}
        right={<div className="flex gap-2 text-xs">{dayLink(1, "Today")}{dayLink(7, "7 days")}{dayLink(30, "30 days")}</div>} />

      <Panel title={`NGX filings that can move the price · ${filingRows.length}`} right={<Link prefetch={false} href="/filings" className="text-xs text-accent">All filings →</Link>}>
        {filingRows.length ? (
          <div className="overflow-x-auto"><table className="tbl"><thead><tr><th>Stock</th><th>Filing</th><th className="text-right">Moved since</th><th>Usually, 5 days after</th><th>Who moves with it</th></tr></thead>
            <tbody>{shown.map(({ f, r, since, cell }) => (
              <tr key={f.id}>
                <td>{f.symbol ? <Tick t={f.symbol} /> : "—"}<div className="text-[0.65rem] text-muted">{f.publishedAt.toISOString().slice(0, 10)}</div></td>
                <td className="max-w-md"><span className={`chip mr-1 ${f.tone === "positive" ? "text-up" : f.tone === "negative" ? "text-down" : "text-muted"}`}>{CAT[f.category] ?? f.type}</span>
                  <a href={f.url} target="_blank" rel="noreferrer" className="text-sm hover:underline">{f.title}</a></td>
                <td className={`num text-right ${tone(since)}`}>{r ? pct(since) : "—"}</td>
                <td className="text-xs">{cell && cell.d5 != null ? <span title={`Based on ${cell.n} past filings of this kind. 5 days before: ${pct(cell.pre)}; 20 days after: ${pct(cell.d20)}`}><span className={tone(cell.d5)}>{pct(cell.d5)}</span> avg · up {cell.up5}% of the time · {cell.n} cases</span> : <span className="text-muted">Not enough history yet</span>}</td>
                <td>{f.companyId ? <Ripple id={f.companyId} /> : null}</td>
              </tr>))}</tbody></table>{filingRows.length > shown.length && <p className="text-xs text-muted mt-2">Showing the 25 strongest of {filingRows.length}. <Link prefetch={false} href="/filings" className="text-accent">See all filings →</Link></p>}</div>
        ) : <p className="text-sm text-muted">No price-moving filings in this window yet.</p>}
      </Panel>

      <Panel title="May move next session · ripple from connected stocks"><MayMoveList items={mayMoveNext(b, links)} limit={15} /></Panel>

      <div className="grid lg:grid-cols-2 gap-4">
        <Panel title={`Unusual trading · volume 2.5× normal or more`}>
          {unusual.length ? <ul className="divide-y divide-line">{unusual.map((r) => (
            <li key={r.id} className="py-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <Tick t={r.t} /><span className="num text-xs">{r.rv}× normal volume</span><span className={`num text-xs ${tone(r.d1)}`}>{pct(r.d1)} today</span>
              <span className="text-xs text-muted">{sectorLabel(r.sec)}</span><div className="w-full"><Ripple id={r.id} /></div>
            </li>))}</ul> : <p className="text-sm text-muted">No stock traded far above its normal volume on {b.asOf}. Heavy volume often comes before news is public.</p>}
        </Panel>
        <Panel title="Big moves today and who usually follows">
          {movers.length ? <ul className="divide-y divide-line">{movers.map((r) => (
            <li key={r.id} className="py-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <Tick t={r.t} /><span className={`num text-xs ${tone(r.d1)}`}>{pct(r.d1)}</span><span className="text-xs text-muted">{sectorLabel(r.sec)}</span>
              <div className="w-full"><Ripple id={r.id} /></div>
            </li>))}</ul> : <p className="text-sm text-muted">No liquid stock moved 5% or more on {b.asOf}.</p>}
          <p className="text-[0.65rem] text-muted mt-2">“Next day” stocks have tended to move the day after this one over the last year (correlation of daily moves). It is a pattern, not a promise.</p>
        </Panel>
      </div>

      <Panel title="Government & CBN decisions in the news" right={<div className="flex flex-wrap gap-1 text-xs">
        <Link prefetch={false} href={`/signals?days=${days}`} className={`btn-ghost ${!topic ? "!border-accent" : ""}`}>All</Link>
        {DRIVERS.map((d) => <Link prefetch={false} key={d.key} href={`/signals?days=${days}&topic=${d.key}`} className={`btn-ghost ${topic === d.key ? "!border-accent" : ""}`}>{d.label}</Link>)}</div>}>
        {topics.length ? <div className="space-y-4">{topics.map(({ d, items, secs, stocks }) => (
          <div key={d.key} className="space-y-1">
            <div className="flex flex-wrap items-baseline gap-2"><span className="font-medium">{d.label}</span><span className="text-xs text-muted">{items.length} {items.length === 1 ? "story" : "stories"}</span></div>
            <p className="text-xs text-muted">{d.why}</p>
            <div className="flex flex-wrap gap-2 text-xs">{secs.map(({ s, st }) => <span key={s} className="chip">{sectorLabel(s)} <span className={tone(st?.w1)}>{pct(st?.w1)} 1W</span></span>)}</div>
            {stocks.length > 0 && <div className="flex flex-wrap gap-x-3 text-xs">{stocks.map((r) => <span key={r.id}><Tick t={r.t} /> <span className={tone(r.d1)}>{pct(r.d1)}</span></span>)}</div>}
            <ul className="text-sm space-y-0.5">{items.slice(0, 4).map((x) => <li key={x.id}><a href={x.url} target="_blank" rel="noreferrer" className="hover:underline">{x.title}</a> <span className="text-xs text-muted">· {x.sourceName}{x.publishedAt ? ` · ${x.publishedAt.toISOString().slice(0, 10)}` : ""}</span></li>)}</ul>
          </div>))}</div> : <p className="text-sm text-muted">No policy stories in this window.</p>}
      </Panel>

      <Panel title="Known dates in the next 2 weeks" right={<Link prefetch={false} href="/calendar" className="text-xs text-accent">Calendar →</Link>}>
        {events.length ? <ul className="text-sm space-y-1">{events.map(({ e, t }) => <li key={e.id} className="flex gap-3"><span className="num text-xs text-muted w-20 shrink-0">{e.day}</span>{t && byT.has(t) ? <Tick t={t} /> : null}<span>{e.title}</span></li>)}</ul>
          : <p className="text-sm text-muted">Nothing scheduled.</p>}
      </Panel>

      {study && <Panel title="What prices usually did around each kind of filing (last 2 years)">
        <div className="overflow-x-auto"><table className="tbl"><thead><tr><th>Filing</th><th className="text-right">Cases</th><th className="text-right">5 days before</th><th className="text-right">Next day</th><th className="text-right">5 days after</th><th className="text-right">20 days after</th><th className="text-right">Up after 5 days</th></tr></thead>
          <tbody>{Object.entries(study.cells).filter(([k, c]) => !k.endsWith("|all") && c.n >= 3).sort((a, c) => c[1].n - a[1].n).map(([k, c]) => { const [cat, tn] = k.split("|"); return (
            <tr key={k}><td>{CAT[cat] ?? cat} <span className={`text-xs ${tn === "positive" ? "text-up" : tn === "negative" ? "text-down" : "text-muted"}`}>{tn}</span></td><td className="num text-right">{c.n}</td>
              <td className={`num text-right ${tone(c.pre)}`}>{pct(c.pre)}</td><td className={`num text-right ${tone(c.d1)}`}>{pct(c.d1)}</td><td className={`num text-right ${tone(c.d5)}`}>{pct(c.d5)}</td><td className={`num text-right ${tone(c.d20)}`}>{pct(c.d20)}</td><td className="num text-right">{c.up5 == null ? "—" : `${c.up5}%`}</td></tr>); })}</tbody></table></div>
        <p className="text-[0.65rem] text-muted mt-2">Average price change of the filing company, measured from the close before the filing. A big “5 days before” number means the price often moved before the news was public. Built from {study.filings} NGX filings in the database.</p>
      </Panel>}
    </div>
  );
}
