import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { and, asc, eq, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { n, msSince } from "@/lib/num";
import { findCompany } from "@/lib/companies";
import { getBoard, getLinks, getStudy, latestScore, scoreHistory } from "@/lib/board";
import { mayMoveNext } from "@/lib/ripple";
import { latestFilings, upcomingEvents } from "@/lib/info";
import { latestNews } from "@/lib/news/query";
import { sectorLabel, DRIVERS } from "@/lib/sectors";
import { StockChart } from "@/components/StockChart";
import { NewsList } from "@/components/NewsList";
import { FilingList } from "@/components/FilingList";
import { ActionForm } from "@/components/ActionForm";
import { Panel, Score, Meter, Tick, pct, tone, naira, big } from "@/components/ui";
import { addWatch } from "../../actions";

const MACRO_NAME: Record<string, string> = { market: "the NGX market", brent: "the oil price (Brent)", usdngn: "the dollar vs naira", wti: "WTI oil", natgas: "natural gas" };
const strength = (r: number) => (Math.abs(r) >= 0.5 ? "strongly" : Math.abs(r) >= 0.3 ? "clearly" : Math.abs(r) >= 0.15 ? "somewhat" : "barely");

export default async function Stock({ params }: PageProps<"/stocks/[ticker]">) {
  await connection();
  const { ticker } = await params;
  const c = await findCompany(ticker);
  if (!c) notFound();
  const db = await getDb();
  const [prices, sc, hist, board, links, filings, news, events, rels, watched, study, policy] = await Promise.all([
    db.select().from(schema.prices).where(eq(schema.prices.companyId, c.id)).orderBy(asc(schema.prices.day)),
    latestScore(c.id), scoreHistory(c.id), getBoard(), getLinks(),
    latestFilings({ companyId: c.id, limit: 25 }), latestNews({ companyIds: [c.id], limit: 15 }), upcomingEvents(90, c.id),
    db.select().from(schema.relationships).where(or(eq(schema.relationships.fromCompanyId, c.id), eq(schema.relationships.toCompanyId, c.id))),
    db.select().from(schema.watchlist).where(and(eq(schema.watchlist.owner, "me"), eq(schema.watchlist.companyId, c.id))).limit(1),
    getStudy(), latestNews({ theme: "policy:", limit: 120 }),
  ]);
  const row = board?.rows.find((r) => r.id === c.id);
  const byId = new Map((board?.rows ?? []).map((r) => [r.id, r]));
  const L = links[String(c.id)];
  const peersSector = (board?.rows ?? []).filter((r) => r.sec === c.sector && r.id !== c.id).sort((a, b) => b.v20 - a.v20).slice(0, 10);
  const insider90 = filings.filter((f) => f.category === "insider" && msSince(f.publishedAt) < 90 * 864e5).length;
  const last = prices.at(-1);
  const sectorDrivers = DRIVERS.filter((d) => d.sectors.includes((c.sector ?? "").toUpperCase()));

  // Signals for this stock: things that often come before a move.
  const CATN: Record<string, string> = { results: "results", forecast: "earnings forecast", dividend: "dividend / corporate action", insider: "director dealing", capital: "capital raise", management: "management change", regulatory: "regulatory filing" };
  const signals: { tone: "up" | "down" | "warn" | "muted"; text: React.ReactNode }[] = [];
  if (row?.rv != null && row.rv >= 2) signals.push({ tone: "warn", text: <>Volume on {row.day} was <b>{row.rv}×</b> its normal level. Heavy trading often comes before news is public.</> });
  const mm = board && mayMoveNext(board, links).find((m) => m.id === c.id);
  if (mm) signals.push({ tone: mm.dir > 0 ? "up" : "down", text: <>{mm.from.slice(0, 3).map((f, i) => <span key={f.t}>{i ? ", " : ""}<Tick t={f.t} /> {pct(f.d1, 1)}</span>)} on the last trading day. {c.ticker} usually moves the day after them, so it <b>may {mm.dir > 0 ? "rise" : "fall"}</b> next session.</> });
  for (const f of filings.filter((x) => msSince(x.publishedAt) < 14 * 864e5 && CATN[x.category]).slice(0, 4)) {
    const cell = study?.cells[`${f.category}|${f.tone}`] ?? study?.cells[`${f.category}|all`];
    signals.push({ tone: f.tone === "positive" ? "up" : f.tone === "negative" ? "down" : "muted", text: <>New {CATN[f.category]} filed {f.publishedAt.toISOString().slice(0, 10)}: <a href={f.url} target="_blank" rel="noreferrer" className="hover:underline">{f.title}</a>.{cell?.d5 != null ? <> Across NGX, this kind of filing was followed by {pct(cell.d5)} on average over 5 days ({cell.n} cases).</> : null}</> });
  }
  for (const d of sectorDrivers) {
    const items = policy.filter((x) => x.themes?.split(",").includes(`policy:${d.key}`) && x.publishedAt && msSince(x.publishedAt) < 14 * 864e5);
    if (items.length) signals.push({ tone: "muted", text: <>{items.length} {items.length === 1 ? "story" : "stories"} on <b>{d.label}</b> in the last 2 weeks, which usually hits {sectorLabel(c.sector)}. Latest: <a href={items[0].url} target="_blank" rel="noreferrer" className="hover:underline">{items[0].title}</a>. <Link prefetch={false} href={`/signals?topic=${d.key}&days=30`} className="text-accent">More →</Link></> });
  }
  const soon = events.find(({ e }) => e.day >= new Date().toISOString().slice(0, 10) && msSince(e.day) > -14 * 864e5);
  if (soon) signals.push({ tone: "warn", text: <>Coming up {soon.e.day}: {soon.e.title}.</> });
  // How this stock itself reacted after its own filings.
  const own = new Map<string, number[]>();
  for (const f of filings) {
    const day = f.publishedAt.toISOString().slice(0, 10), i = prices.findIndex((p) => p.day >= day);
    if (i < 1 || i + 4 >= prices.length || !CATN[f.category]) continue;
    const base = n(prices[i - 1].close); if (base > 0) (own.get(f.category) ?? own.set(f.category, []).get(f.category)!).push((n(prices[i + 4].close) / base - 1) * 100);
  }
  for (const [cat, v] of own) if (v.length >= 2) { const a = v.reduce((x, y) => x + y, 0) / v.length;
    signals.push({ tone: a > 0 ? "up" : "down", text: <>After its last {v.length} {CATN[cat]} filings, {c.ticker} moved <b className={tone(a)}>{pct(a)}</b> on average over the next 5 trading days.</> }); }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link prefetch={false} href="/stocks" className="text-xs text-muted">← All stocks</Link>
          <h1 className="text-2xl font-semibold flex flex-wrap items-center gap-2">{c.ticker} {sc && <Score s={sc.score} />}</h1>
          <p className="text-muted text-sm">{c.name} · <Link prefetch={false} href={`/market?sector=${encodeURIComponent(c.sector ?? "")}`} className="hover:text-accent">{sectorLabel(c.sector)}</Link> · NGX</p>
        </div>
        <div className="flex flex-wrap gap-2 items-center">
          {last && <div className="text-right mr-2"><div className="num text-xl">{naira(n(last.close))}</div><div className={`num text-sm ${tone(row?.d1)}`}>{pct(row?.d1)} · {last.day}</div></div>}
          {!watched.length ? <ActionForm action={addWatch} submit="☆ Watch" ghost><input type="hidden" name="ticker" value={c.ticker} /></ActionForm> : <span className="chip text-accent border-accent/50">★ On watchlist</span>}
          <Link prefetch={false} href={`/connections?t=${c.ticker}`} className="btn">⟡ Connections</Link>
        </div>
      </div>

      {row && (
        <div className="grid grid-cols-3 md:grid-cols-6 gap-3">
          {[["1 week", row.w1], ["1 month", row.m1], ["3 months", row.m3], ["1 year", row.y1]].map(([k, v]) => (
            <div key={k as string} className="card"><div className="text-[0.65rem] uppercase tracking-wider text-muted">{k}</div><div className={`num text-lg ${tone(v as number | null)}`}>{pct(v as number | null)}</div></div>))}
          <div className="card"><div className="text-[0.65rem] uppercase tracking-wider text-muted">Value traded / day</div><div className="num text-lg">{big(row.v20)}</div></div>
          <div className="card"><div className="text-[0.65rem] uppercase tracking-wider text-muted">Director dealings (90d)</div><div className={`num text-lg ${insider90 >= 3 ? "text-warn" : ""}`}>{insider90}</div>{insider90 >= 3 && <div className="text-[0.65rem] text-warn">cluster</div>}</div>
        </div>
      )}

      <div className="grid xl:grid-cols-3 gap-4">
        <Panel title="Price chart" className="xl:col-span-2" right={<span className="text-xs text-muted">{last ? `Source: ${last.source}` : ""}</span>}>
          <StockChart bars={prices.map((p) => ({ t: p.day, o: p.open ? n(p.open) : null, h: p.high ? n(p.high) : null, l: p.low ? n(p.low) : null, c: n(p.close), v: n(p.volume) }))} scores={hist} />
        </Panel>
        <Panel title="MktLens Score" right={sc ? <span className="text-xs text-muted">{sc.coverage}% of model live · {sc.day}</span> : null}>
          {sc ? (
            <div className="space-y-4">
              <div className="flex items-center gap-3"><Score s={sc.score} big /></div>
              <Meter s={sc.score} />
              <p className="text-sm leading-relaxed">{sc.drivers.read}</p>
              <ul className="space-y-3">{sc.drivers.list.map((d) => (
                <li key={d.key}>
                  <div className="flex justify-between text-xs mb-1"><span>{d.label} <span className="text-muted">· weight {Math.round(d.weight * 100)}%</span></span>
                    <span className="num">{d.reading == null ? <span className="text-muted">not live</span> : <>{d.reading} <span className={tone(d.pull)}>({d.pull > 0 ? "+" : ""}{d.pull})</span></>}</span></div>
                  <div className="h-1.5 rounded bg-line overflow-hidden">{d.reading != null && <div className={`h-full ${d.reading >= 60 ? "bg-up" : d.reading <= 40 ? "bg-down" : "bg-muted"}`} style={{ width: `${d.reading}%` }} />}</div>
                  <p className="text-[0.7rem] text-muted mt-1">{d.note}</p>
                </li>))}</ul>
              <p className="text-[0.65rem] text-muted">Number in brackets = how many points the driver adds or takes from the score. Not advice.</p>
            </div>
          ) : <p className="text-sm text-muted">Needs about a month of prices to score.</p>}
        </Panel>
      </div>

      <Panel title={`Signals to check · ${signals.length}`} right={<Link prefetch={false} href="/signals" className="text-xs text-accent">All early signals →</Link>}>
        {signals.length ? <ul className="space-y-1.5 text-sm">{signals.map((x, i) => <li key={i} className="flex gap-2"><span className={x.tone === "up" ? "text-up" : x.tone === "down" ? "text-down" : x.tone === "warn" ? "text-warn" : "text-muted"}>●</span><span>{x.text}</span></li>)}</ul>
          : <p className="text-sm text-muted">Nothing unusual right now: no new filings, unusual volume, ripple from connected stocks, or policy news for its sector in the last 2 weeks.</p>}
      </Panel>

      <div className="grid lg:grid-cols-3 gap-4">
        <Panel title="What moves it">
          {L?.macro.length ? (
            <ul className="space-y-2 text-sm">{L.macro.sort((a, b) => Math.abs(b.r) - Math.abs(a.r)).map((m) => (
              <li key={m.key}><div className="flex justify-between"><span>{MACRO_NAME[m.key] ?? m.key}</span><span className={`num ${tone(m.r)}`}>{m.r.toFixed(2)}</span></div>
                <div className="relative h-1.5 bg-line rounded"><div className={`absolute h-full ${m.r >= 0 ? "bg-up left-1/2" : "bg-down right-1/2"}`} style={{ width: `${Math.min(50, Math.abs(m.r) * 50)}%` }} /></div>
                <p className="text-[0.7rem] text-muted">{Math.abs(m.r) < 0.1 ? "No real link." : `Daily moves have ${strength(m.r)} gone ${m.r > 0 ? "with" : "against"} ${MACRO_NAME[m.key] ?? m.key}`} ({m.n} days).</p></li>))}</ul>
          ) : <p className="text-sm text-muted">Needs more trading days to measure.</p>}
          {sectorDrivers.length > 0 && <div className="mt-3 pt-3 border-t border-line text-xs space-y-1"><div className="text-muted">Policy that usually hits {sectorLabel(c.sector)}:</div>{sectorDrivers.map((d) => <p key={d.key}><b>{d.label}</b>: <span className="text-muted">{d.why}</span></p>)}</div>}
        </Panel>
        <Panel title="Connections" right={<Link prefetch={false} href={`/connections?t=${c.ticker}`} className="text-xs text-accent">Open map →</Link>}>
          <div className="space-y-3 text-sm">
            <Group title="Tend to move the day AFTER this stock" items={L?.followers ?? []} byId={byId} hint="watch these when it moves" />
            <Group title="This stock tends to move the day after" items={L?.leaders ?? []} byId={byId} hint="early warning for it" />
            <Group title="Move together (same day)" items={L?.peers ?? []} byId={byId} />
            {rels.length > 0 && <div><div className="text-xs text-muted mb-1">Business links (sourced)</div>{rels.map((r) => <div key={r.id} className="text-xs">{r.fromCompanyId === c.id ? `${r.kind} → ${r.toName}` : `${r.fromName} ${r.kind} →`} {r.detail && <span className="text-muted">({r.detail})</span>} <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-accent">source</a></div>)}</div>}
          </div>
        </Panel>
        <Panel title={`Sector & peers · ${sectorLabel(c.sector)}`}>
          <table className="tbl"><thead><tr><th>Stock</th><th className="text-right">1M</th><th className="text-right">3M</th><th className="text-right">Score</th></tr></thead>
            <tbody>
              {row && <tr className="bg-panel2"><td className="font-semibold">{c.ticker}</td><td className={`num text-right ${tone(row.m1)}`}>{pct(row.m1, 1)}</td><td className={`num text-right ${tone(row.m3)}`}>{pct(row.m3, 1)}</td><td className="text-right"><Score s={row.score} /></td></tr>}
              {peersSector.map((r) => <tr key={r.id}><td><Tick t={r.t} /></td><td className={`num text-right ${tone(r.m1)}`}>{pct(r.m1, 1)}</td><td className={`num text-right ${tone(r.m3)}`}>{pct(r.m3, 1)}</td><td className="text-right"><Score s={r.score} /></td></tr>)}
            </tbody></table>
        </Panel>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <Panel title="Official NGX filings" right={<Link prefetch={false} href={`/filings?t=${c.ticker}`} className="text-xs text-accent">All →</Link>}><FilingList items={filings.slice(0, 12)} hideTicker /></Panel>
        <Panel title="News & policy around it"><NewsList items={news} /></Panel>
      </div>
      {events.length > 0 && <Panel title="Coming up"><ul className="text-sm space-y-1">{events.map(({ e }) => <li key={e.id}><span className="num text-xs text-muted mr-2">{e.day}</span>{e.sourceUrl ? <a href={e.sourceUrl} target="_blank" rel="noopener noreferrer" className="hover:text-accent">{e.title}</a> : e.title}</li>)}</ul></Panel>}
    </div>
  );
}

function Group({ title, items, byId, hint }: { title: string; items: { id: number; r: number; n: number }[]; byId: Map<number, { t: string; d1: number | null }>; hint?: string }) {
  return (
    <div>
      <div className="text-xs text-muted mb-1">{title}{hint && <span className="text-[0.65rem]"> · {hint}</span>}</div>
      {items.length ? <div className="flex flex-wrap gap-1.5">{items.slice(0, 8).map((p) => { const r = byId.get(p.id); return r ? <Link prefetch={false} key={p.id} href={`/stocks/${r.t}`} className="chip hover:border-accent" title={`correlation ${p.r.toFixed(2)} over ${p.n} days`}><b className="text-fg">{r.t}</b><span className="num text-muted">{p.r.toFixed(2)}</span></Link> : null; })}</div>
        : <p className="text-xs text-muted">None found yet.</p>}
    </div>
  );
}
