import Link from "next/link";
import { connection } from "next/server";
import { getBoard, type Row } from "@/lib/board";
import { squarify } from "@/lib/treemap";
import { sectorLabel } from "@/lib/sectors";
import { NoData, PageHead, Panel, pct, tone, Tick, Score } from "@/components/ui";
import { Sparkline } from "@/components/Sparkline";

const METRICS = [["d1", "Day"], ["w1", "Week"], ["m1", "Month"], ["m3", "3 months"], ["score", "Score"]] as const;
type M = (typeof METRICS)[number][0];
function color(v: number | null, m: M) {
  if (v == null) return "#1c2028";
  const x = m === "score" ? (v - 50) / 25 : v / (m === "d1" ? 4 : m === "w1" ? 8 : m === "m1" ? 15 : 25);
  const k = Math.max(-1, Math.min(1, x));
  return k >= 0 ? `rgba(34,197,94,${0.15 + k * 0.7})` : `rgba(239,68,68,${0.15 - k * 0.7})`;
}

export default async function Market({ searchParams }: PageProps<"/market">) {
  await connection();
  const sp = await searchParams;
  const m = (METRICS.find(([k]) => k === sp.m)?.[0] ?? "d1") as M;
  const focus = typeof sp.sector === "string" ? sp.sector : "";
  const b = await getBoard();
  if (!b) return <div className="space-y-4"><PageHead title="Market map" /><NoData /></div>;
  const rows = b.rows.filter((r) => r.v20 > 0 && (!focus || r.sec === focus));
  const val = (r: Row) => (m === "score" ? r.score : r[m]);
  // Sector blocks sized by value traded, stocks inside sized the same way.
  const bySec = new Map<string, Row[]>();
  for (const r of rows) { const k = r.sec ?? "OTHER"; (bySec.get(k) ?? bySec.set(k, []).get(k)!).push(r); }
  const W = 1000, H = 560;
  const blocks = squarify([...bySec.entries()].map(([k, list]) => ({ v: list.reduce((a, r) => a + Math.sqrt(r.v20), 0), d: { k, list } })), W, H);
  const above = (f: number | null) => (f == null ? "—" : `${f}%`);
  const momentum = [...b.rows].filter((r) => r.v20 >= 1e6 && r.m1 != null).map((r) => ({ ...r, accel: (r.m1 ?? 0) - (r.m3 ?? 0) / 3 })).sort((x, y) => y.accel - x.accel);

  return (
    <div className="space-y-4">
      <PageHead title={focus ? `Market map · ${sectorLabel(focus)}` : "Market map"} sub={<>Every traded NGX stock by sector. Tile size = trading value; colour = {METRICS.find(([k]) => k === m)![1].toLowerCase()} {m === "score" ? "" : "change"}. Close of {b.asOf}.</>}
        right={<div className="flex gap-1 text-xs">{METRICS.map(([k, l]) => <Link prefetch={false} key={k} href={`/market?m=${k}${focus ? `&sector=${encodeURIComponent(focus)}` : ""}`} className={`px-2 py-1 rounded border ${m === k ? "border-accent text-accent" : "border-line text-muted"}`}>{l}</Link>)}{focus && <Link prefetch={false} href={`/market?m=${m}`} className="px-2 py-1 rounded border border-line text-muted">All sectors ×</Link>}</div>} />

      <div className="card !p-1">
        <div className="relative w-full" style={{ aspectRatio: `${W} / ${H}` }}>
          {blocks.map((bl) => {
            const inner = squarify(bl.d.list.map((r) => ({ v: Math.sqrt(r.v20), d: r })), bl.w, bl.h - 14);
            return (
              <div key={bl.d.k} className="absolute border border-bg overflow-hidden" style={{ left: `${(bl.x / W) * 100}%`, top: `${(bl.y / H) * 100}%`, width: `${(bl.w / W) * 100}%`, height: `${(bl.h / H) * 100}%` }}>
                <Link prefetch={false} href={`/market?m=${m}&sector=${encodeURIComponent(bl.d.k)}`} className="block h-[14px] text-[9px] leading-[14px] px-1 uppercase tracking-wider text-muted bg-panel2 truncate hover:text-accent">{sectorLabel(bl.d.k)}</Link>
                <div className="relative" style={{ height: "calc(100% - 14px)" }}>
                  {inner.map((c) => {
                    const v = val(c.d);
                    return (
                      <Link prefetch={false} key={c.d.id} href={`/stocks/${c.d.t}`} title={`${c.d.t} · ${c.d.n}\n${m === "score" ? `Score ${v?.toFixed(0) ?? "—"}` : pct(v)}`}
                        className="absolute border border-bg/80 grid place-items-center text-center overflow-hidden hover:outline hover:outline-1 hover:outline-accent"
                        style={{ left: `${(c.x / bl.w) * 100}%`, top: `${(c.y / (bl.h - 14)) * 100}%`, width: `${(c.w / bl.w) * 100}%`, height: `${(c.h / (bl.h - 14)) * 100}%`, background: color(v, m) }}>
                        {c.w > 38 && c.h > 22 && <span className="leading-tight"><span className="block text-[10px] font-semibold text-fg">{c.d.t}</span>{c.h > 34 && <span className="block text-[9px] num text-fg/80">{m === "score" ? v?.toFixed(0) ?? "" : pct(v, 1)}</span>}</span>}
                      </Link>);
                  })}
                </div>
              </div>);
          })}
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-4">
        <Panel title="Market breadth">
          <div className="grid grid-cols-2 gap-3 text-sm">
            {[["Advancing", b.breadth.adv, "text-up"], ["Declining", b.breadth.dec, "text-down"], ["Unchanged", b.breadth.unch, ""], ["Stocks priced", b.breadth.total, ""],
              ["Above 20-day avg", above(b.breadth.above20), ""], ["Above 50-day avg", above(b.breadth.above50), ""], ["Above 200-day avg", above(b.breadth.above200), ""], ["1-yr highs / lows", `${b.breadth.highs} / ${b.breadth.lows}`, ""]].map(([k, v, c]) => (
              <div key={k as string}><div className="text-[0.65rem] uppercase tracking-wider text-muted">{k}</div><div className={`num text-lg ${c}`}>{v}</div></div>))}
          </div>
          <div className="mt-3"><div className="text-xs text-muted mb-1">MktLens NGX equal-weight index (1 year)</div><Sparkline values={b.market.level} width={400} height={80} className="w-full h-20" /></div>
        </Panel>
        <Panel title="Market mood (risk regime)" right={<Score s={b.regime.score} />}>
          <ul className="space-y-2 text-sm">{b.regime.parts.map((p) => (
            <li key={p.k}><div className="flex justify-between text-xs"><span>{p.k} <span className="text-muted">· {Math.round(p.w * 100)}%</span></span><span className="num">{p.v ?? "—"}</span></div>
              <div className="h-1.5 rounded bg-line overflow-hidden"><div className={`h-full ${p.v == null ? "" : p.v >= 60 ? "bg-up" : p.v <= 40 ? "bg-down" : "bg-muted"}`} style={{ width: `${p.v ?? 0}%` }} /></div></li>))}</ul>
          <p className="text-xs text-muted mt-3">60+ means buyers are in control across the market; 40 or less means sellers are.</p>
        </Panel>
        <Panel title="New 1-year highs and lows">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div><div className="text-xs text-up mb-1">Highs</div>{b.rows.filter((r) => r.hi && r.day === b.asOf).slice(0, 12).map((r) => <div key={r.id} className="flex justify-between"><Tick t={r.t} /><span className={`num text-xs ${tone(r.m1)}`}>{pct(r.m1, 1)}</span></div>)}</div>
            <div><div className="text-xs text-down mb-1">Lows</div>{b.rows.filter((r) => r.lo && r.day === b.asOf).slice(0, 12).map((r) => <div key={r.id} className="flex justify-between"><Tick t={r.t} /><span className={`num text-xs ${tone(r.m1)}`}>{pct(r.m1, 1)}</span></div>)}</div>
          </div>
        </Panel>
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <Panel title="Sector rotation" right={<span className="text-xs text-muted">vs the average NGX stock</span>}>
          <table className="tbl"><thead><tr><th>Sector</th><th className="text-right">1 week</th><th className="text-right">1 month</th><th className="text-right">3 months</th><th className="text-right">vs market (3M)</th><th>Phase</th></tr></thead>
            <tbody>{b.sectors.filter((s) => s.count >= 2).map((s) => {
              const rel3 = s.m3 != null && b.market3m != null ? s.m3 - b.market3m : null, rel1 = s.m1 != null && b.market1m != null ? s.m1 - b.market1m : null;
              const phase = rel3 == null || rel1 == null ? "—" : rel3 > 0 && rel1 > 0 ? "Leading" : rel3 > 0 ? "Fading" : rel1 > 0 ? "Improving" : "Lagging";
              return (<tr key={s.sector}><td><Link prefetch={false} href={`/market?m=${m}&sector=${encodeURIComponent(s.sector)}`} className="hover:text-accent">{sectorLabel(s.sector)}</Link></td>
                <td className={`num text-right ${tone(s.w1)}`}>{pct(s.w1, 1)}</td><td className={`num text-right ${tone(s.m1)}`}>{pct(s.m1, 1)}</td><td className={`num text-right ${tone(s.m3)}`}>{pct(s.m3, 1)}</td>
                <td className={`num text-right ${tone(rel3)}`}>{pct(rel3, 1)}</td><td className={`text-xs ${phase === "Leading" ? "text-up" : phase === "Lagging" ? "text-down" : phase === "Improving" ? "text-info" : "text-warn"}`}>{phase}</td></tr>);
            })}</tbody></table>
        </Panel>
        <Panel title="Momentum basket" right={<span className="text-xs text-muted">speeding up most (liquid stocks)</span>}>
          <table className="tbl"><thead><tr><th>Stock</th><th className="text-right">1W</th><th className="text-right">1M</th><th className="text-right">3M</th><th className="text-right">1Y</th><th className="text-right">Acceleration</th></tr></thead>
            <tbody>{momentum.slice(0, 12).map((r) => (
              <tr key={r.id}><td><Tick t={r.t} /></td><td className={`num text-right ${tone(r.w1)}`}>{pct(r.w1, 1)}</td><td className={`num text-right ${tone(r.m1)}`}>{pct(r.m1, 1)}</td><td className={`num text-right ${tone(r.m3)}`}>{pct(r.m3, 1)}</td><td className={`num text-right ${tone(r.y1)}`}>{pct(r.y1, 1)}</td><td className={`num text-right ${tone(r.accel)}`}>{pct(r.accel, 1)}</td></tr>))}</tbody></table>
          <p className="text-xs text-muted mt-2">Acceleration = last month’s move minus its average monthly pace over 3 months.</p>
        </Panel>
      </div>
    </div>
  );
}
