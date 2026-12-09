"use client";
import { useMemo, useState } from "react";

type Bar = { day: string; close: number; volume: number };
const RANGES = [["1M", 22], ["3M", 66], ["6M", 130], ["1Y", 260], ["All", 100000]] as const;
const ma = (v: number[], k: number) => v.map((_, i) => (i + 1 < k ? null : v.slice(i + 1 - k, i + 1).reduce((s, x) => s + x, 0) / k));

export function PriceChart({ bars, currency }: { bars: Bar[]; currency: string }) {
  const [range, setRange] = useState<number>(260);
  const [show20, set20] = useState(true);
  const [show50, set50] = useState(true);
  const [hover, setHover] = useState<number | null>(null);
  const sym = currency === "USD" ? "$" : "₦";

  const d = useMemo(() => {
    const closes = bars.map((b) => b.close);
    const m20 = ma(closes, 20), m50 = ma(closes, 50);
    const start = Math.max(0, bars.length - range);
    return { bars: bars.slice(start), m20: m20.slice(start), m50: m50.slice(start) };
  }, [bars, range]);

  if (bars.length < 2) return <p className="text-sm text-muted">Not enough price history yet.</p>;
  const W = 800, H = 260, VH = 50;
  const vals = [...d.bars.map((b) => b.close), ...(show20 ? d.m20 : []), ...(show50 ? d.m50 : [])].filter((v): v is number => v != null);
  const min = Math.min(...vals), max = Math.max(...vals), span = max - min || 1;
  const x = (i: number) => (i / Math.max(1, d.bars.length - 1)) * W;
  const y = (v: number) => H - ((v - min) / span) * (H - 16) - 8;
  const line = (arr: (number | null)[]) => arr.map((v, i) => (v == null ? null : `${x(i)},${y(v)}`)).filter(Boolean).join(" ");
  const maxVol = Math.max(...d.bars.map((b) => b.volume), 1);
  const first = d.bars[0].close, last = d.bars.at(-1)!.close;
  const up = last >= first;
  const h = hover != null ? d.bars[hover] : d.bars.at(-1)!;
  const chg = ((h.close - first) / first) * 100;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-2 text-xs">
        {RANGES.map(([l, n]) => (
          <button key={l} onClick={() => setRange(n)} className={`px-2 py-0.5 rounded border ${range === n ? "border-accent text-accent" : "border-line text-muted"}`}>{l}</button>
        ))}
        <span className="mx-1 text-line">|</span>
        <label className="flex items-center gap-1 text-muted"><input type="checkbox" checked={show20} onChange={(e) => set20(e.target.checked)} /> <span className="text-info">20-day avg</span></label>
        <label className="flex items-center gap-1 text-muted"><input type="checkbox" checked={show50} onChange={(e) => set50(e.target.checked)} /> <span className="text-accent">50-day avg</span></label>
        <span className="ml-auto num text-muted">{h.day} · <span className="text-fg">{sym}{h.close.toLocaleString()}</span> · <span className={chg >= 0 ? "text-up" : "text-down"}>{chg >= 0 ? "+" : ""}{chg.toFixed(2)}%</span> since {d.bars[0].day} · vol {h.volume.toLocaleString()}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H + VH}`} className="w-full h-72" preserveAspectRatio="none" role="img" aria-label="Price chart"
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setHover(Math.round(((e.clientX - r.left) / r.width) * (d.bars.length - 1))); }}>
        {[0.25, 0.5, 0.75].map((f) => <line key={f} x1={0} x2={W} y1={H * f} y2={H * f} stroke="var(--line)" strokeDasharray="2 4" vectorEffect="non-scaling-stroke" />)}
        {d.bars.map((b, i) => (
          <rect key={i} x={x(i) - W / d.bars.length / 2} width={Math.max(1, W / d.bars.length - 1)} y={H + VH - (b.volume / maxVol) * VH} height={(b.volume / maxVol) * VH}
            fill={i > 0 && b.close < d.bars[i - 1].close ? "var(--down)" : "var(--up)"} opacity={0.35} />
        ))}
        <polyline fill="none" stroke={up ? "var(--up)" : "var(--down)"} strokeWidth="2" vectorEffect="non-scaling-stroke" points={line(d.bars.map((b) => b.close))} />
        {show20 && <polyline fill="none" stroke="var(--info)" strokeWidth="1.2" vectorEffect="non-scaling-stroke" points={line(d.m20)} />}
        {show50 && <polyline fill="none" stroke="var(--accent)" strokeWidth="1.2" vectorEffect="non-scaling-stroke" points={line(d.m50)} />}
        {hover != null && <line x1={x(hover)} x2={x(hover)} y1={0} y2={H + VH} stroke="var(--muted)" vectorEffect="non-scaling-stroke" />}
      </svg>
      <div className="flex justify-between text-[0.65rem] text-muted num"><span>{sym}{min.toLocaleString()} low</span><span>{sym}{max.toLocaleString()} high</span></div>
    </div>
  );
}
