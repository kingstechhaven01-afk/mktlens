import Link from "next/link";
import { connection } from "next/server";
import { getBoard, getLinks } from "@/lib/board";
import { mayMoveNext } from "@/lib/ripple";
import { MayMoveList } from "@/components/MayMove";
import { briefing } from "@/lib/briefing";
import { facts, filingCounts, latestFilings, upcomingEvents, macroSeries } from "@/lib/info";
import { latestNews } from "@/lib/news/query";
import { NewsList } from "@/components/NewsList";
import { FilingList } from "@/components/FilingList";
import { Panel, Score, Tick, pct, tone, NoData, PageHead, naira } from "@/components/ui";
import { Sparkline } from "@/components/Sparkline";
import { sectorLabel } from "@/lib/sectors";

export default async function Overview() {
  await connection();
  const b = await getBoard();
  if (!b) return <div className="space-y-4"><PageHead title="Overview" /><NoData /></div>;
  const [links, f, counts, events, filings, news, macro] = await Promise.all([
    getLinks(), facts(), filingCounts(1), upcomingEvents(30), latestFilings({ limit: 10 }), latestNews({ limit: 8 }), macroSeries(["brent", "usdngn"], 60),
  ]);
  const mpr = f.latest.get("mpr")?.value ?? null, infl = f.latest.get("inflation")?.value ?? null;
  const brief = briefing(b, { filings: counts, events: events.map((e) => ({ day: e.e.day, title: e.e.title })), mpr, inflation: infl });
  const today = b.rows.filter((r) => r.day === b.asOf);
  const scored = b.rows.filter((r) => r.score != null).sort((x, y) => y.score! - x.score!);
  const movers = today.filter((r) => r.d1 != null && r.v20 > 0).sort((x, y) => y.d1! - x.d1!);
  const idx = b.market.level, d1 = idx.length > 1 ? (idx.at(-1)! / idx.at(-2)! - 1) * 100 : null;
  const last = (k: string) => macro[k]?.at(-1);

  const tiles: [string, string, string, number | null, number[]?][] = [
    ["NGX average stock", pct(d1), `1 month ${pct(b.market1m)}`, d1, idx.slice(-60)],
    ["Breadth", `${b.breadth.adv} ▲  ${b.breadth.dec} ▼`, `${b.breadth.above50 ?? "—"}% above 50-day avg`, b.breadth.adv - b.breadth.dec],
    ["Market mood", b.regime.label, b.regime.score != null ? `${b.regime.score}/100` : "", b.regime.score == null ? null : b.regime.score - 50],
    ["Brent crude", last("brent") ? `$${last("brent")!.value.toFixed(2)}` : "—", `1 month ${pct(b.macroMoves.brent)}`, b.macroMoves.brent ?? null, macro.brent?.map((r) => r.value)],
    ["Dollar in naira", last("usdngn") ? naira(last("usdngn")!.value) : "—", `1 month ${pct(b.macroMoves.usdngn)}`, b.macroMoves.usdngn == null ? null : -b.macroMoves.usdngn, macro.usdngn?.map((r) => r.value)],
    ["CBN rate (MPR)", mpr != null ? `${mpr}%` : "—", infl != null ? `inflation ${infl}%` : "", null],
  ];

  return (
    <div className="space-y-4">
      <PageHead title="Overview" sub={<>Nigerian Exchange, close of {b.asOf} · scores rebuilt {new Date(b.computedAt).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" })}</>}
        right={<span className="text-xs text-muted num">{b.rows.length} stocks · {scored.length} scored</span>} />

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
        {tiles.map(([k, v, sub, sign, spark]) => (
          <div key={k} className="card">
            <div className="text-[0.65rem] uppercase tracking-wider text-muted">{k}</div>
            <div className={`num text-lg mt-1 ${sign == null ? "" : tone(sign)}`}>{v}</div>
            <div className="flex items-end justify-between gap-2"><span className="text-[0.7rem] text-muted num">{sub}</span>{spark && spark.length > 2 && <Sparkline values={spark} width={80} height={24} className="w-20 h-6" />}</div>
          </div>
        ))}
      </div>

      <div className="grid xl:grid-cols-3 gap-4">
        <Panel title="Today's briefing" className="xl:col-span-2" right={<span className="text-xs text-muted">written from the data</span>}>
          <ul className="space-y-2 text-sm">
            {brief.map((l) => <li key={l.tag} className="flex gap-3"><span className="hud-label w-16 shrink-0 pt-0.5 !text-accent">{l.tag}</span><span>{l.text}</span></li>)}
          </ul>
        </Panel>
        <Panel title="Coming up" right={<Link prefetch={false} href="/calendar" className="text-xs text-accent">Calendar →</Link>}>
          {events.length ? <ul className="text-sm space-y-1.5">{events.slice(0, 8).map(({ e, t }) => (
            <li key={e.id} className="flex gap-2"><span className="num text-xs text-muted w-20 shrink-0">{e.day}</span><span className={e.importance >= 3 ? "text-accent" : ""}>{t ? <Tick t={t} className="mr-1" /> : null}{e.title.replace(`${t}: `, "")}</span></li>))}</ul>
            : <p className="text-sm text-muted">No events in the next 30 days yet.</p>}
        </Panel>
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Panel title="Strongest scores" right={<Link prefetch={false} href="/scanner" className="text-xs text-accent">Trade scanner →</Link>}>
          <ScoreList rows={scored.slice(0, 8)} />
        </Panel>
        <Panel title="Weakest scores" right={<Link prefetch={false} href="/scanner?sort=asc" className="text-xs text-accent">All →</Link>}>
          <ScoreList rows={scored.slice(-8).reverse()} />
        </Panel>
        <Panel title="Movers today" right={<Link prefetch={false} href="/market" className="text-xs text-accent">Market map →</Link>}>
          <div className="grid grid-cols-2 gap-3 text-sm">
            {[["Up", movers.slice(0, 7).filter((r) => r.d1! > 0)], ["Down", movers.slice(-7).reverse().filter((r) => r.d1! < 0)]].map(([l, list]) => (
              <div key={l as string}><div className="text-xs text-muted mb-1">{l as string}</div>
                {(list as typeof movers).map((r) => <div key={r.id} className="flex justify-between py-0.5"><Tick t={r.t} /><span className={`num ${tone(r.d1)}`}>{pct(r.d1)}</span></div>)}
                {!(list as typeof movers).length && <p className="text-xs text-muted">None</p>}
              </div>))}
          </div>
        </Panel>
      </div>

      <Panel title="May move next session · ripple from connected stocks" right={<Link prefetch={false} href="/signals" className="text-xs text-accent">Early signals →</Link>}>
        <MayMoveList items={mayMoveNext(b, links)} limit={8} />
      </Panel>

      <div className="grid lg:grid-cols-2 gap-4">
        <Panel title="Latest NGX filings" right={<Link prefetch={false} href="/filings" className="text-xs text-accent">All filings →</Link>}><FilingList items={filings} /></Panel>
        <Panel title="News & policy" right={<Link prefetch={false} href="/news" className="text-xs text-accent">All news →</Link>}><NewsList items={news} /></Panel>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <Panel title="Sectors this month">
          <table className="tbl"><thead><tr><th>Sector</th><th className="text-right">Day</th><th className="text-right">Week</th><th className="text-right">Month</th><th className="text-right">Avg score</th></tr></thead>
            <tbody>{b.sectors.filter((s) => s.count >= 2).map((s) => (
              <tr key={s.sector}><td><Link prefetch={false} href={`/market?sector=${encodeURIComponent(s.sector)}`} className="hover:text-accent">{sectorLabel(s.sector)}</Link> <span className="text-xs text-muted">{s.count}</span></td>
                <td className={`num text-right ${tone(s.d1)}`}>{pct(s.d1)}</td><td className={`num text-right ${tone(s.w1)}`}>{pct(s.w1)}</td><td className={`num text-right ${tone(s.m1)}`}>{pct(s.m1)}</td><td className="text-right"><Score s={s.score} /></td></tr>))}</tbody></table>
        </Panel>
        <Panel title="Score shifts" right={<span className="text-xs text-muted">bias changed since last run</span>}>
          {b.shifts.length ? <ul className="text-sm space-y-1">{b.shifts.slice(0, 12).map((s) => <li key={s.id} className="flex justify-between"><Tick t={s.t} /><span className="text-xs"><span className="text-muted">{s.from} →</span> <Score s={s.score} /></span></li>)}</ul>
            : <p className="text-sm text-muted">No stock changed bias since the last run.</p>}
        </Panel>
      </div>
    </div>
  );
}

function ScoreList({ rows }: { rows: { id: number; t: string; n: string; score: number | null; d1: number | null }[] }) {
  if (!rows.length) return <p className="text-sm text-muted">Scores appear once stocks have a month of prices.</p>;
  return (
    <ul className="text-sm divide-y divide-line">
      {rows.map((r) => (
        <li key={r.id} className="flex items-center justify-between gap-2 py-1.5">
          <span className="min-w-0"><Tick t={r.t} /> <span className="text-xs text-muted truncate">{r.n}</span></span>
          <span className="flex items-center gap-2"><span className={`num text-xs ${tone(r.d1)}`}>{pct(r.d1)}</span><Score s={r.score} /></span>
        </li>))}
    </ul>
  );
}
