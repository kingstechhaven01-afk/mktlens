"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { createChart, CandlestickSeries, LineSeries, HistogramSeries, type IChartApi, type UTCTimestamp, type Time } from "lightweight-charts";

export type Bar = { t: string; o: number | null; h: number | null; l: number | null; c: number; v: number };
const RANGES = [["1M", 22], ["3M", 66], ["6M", 130], ["1Y", 260], ["All", 10000]] as const;
const ts = (d: string) => (Date.parse(`${d}T00:00:00Z`) / 1000) as UTCTimestamp;

function sma(v: number[], k: number) { return v.map((_, i) => (i + 1 < k ? null : v.slice(i + 1 - k, i + 1).reduce((a, b) => a + b, 0) / k)); }
function ema(v: number[], k: number) { const a = 2 / (k + 1); const out: number[] = []; v.forEach((x, i) => out.push(i ? a * x + (1 - a) * out[i - 1] : x)); return out; }
function rsi(v: number[], k = 14) {
  const out: (number | null)[] = [null]; let g = 0, l = 0;
  for (let i = 1; i < v.length; i++) {
    const d = v[i] - v[i - 1], up = Math.max(d, 0), dn = Math.max(-d, 0);
    if (i <= k) { g += up / k; l += dn / k; out.push(i === k ? 100 - 100 / (1 + g / (l || 1e-9)) : null); }
    else { g = (g * (k - 1) + up) / k; l = (l * (k - 1) + dn) / k; out.push(100 - 100 / (1 + g / (l || 1e-9))); }
  }
  return out;
}
function boll(v: number[], k = 20) {
  const m = sma(v, k);
  return m.map((mu, i) => { if (mu == null) return null; const s = v.slice(i + 1 - k, i + 1); const sd = Math.sqrt(s.reduce((a, x) => a + (x - mu) ** 2, 0) / k); return { u: mu + 2 * sd, l: mu - 2 * sd }; });
}

type Ind = "sma20" | "sma50" | "sma200" | "boll" | "vol" | "rsi" | "macd" | "score";
const IND: [Ind, string][] = [["sma20", "20-day avg"], ["sma50", "50-day avg"], ["sma200", "200-day avg"], ["boll", "Bollinger bands"], ["vol", "Volume"], ["rsi", "RSI (14)"], ["macd", "MACD"], ["score", "MktLens Score"]];

export function StockChart({ bars, scores }: { bars: Bar[]; scores: { day: string; score: number }[] }) {
  const el = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const [range, setRange] = useState(260);
  const [kind, setKind] = useState<"candles" | "line">(bars.some((b) => b.o != null && b.h != null && b.l != null) ? "candles" : "line");
  const [on, setOn] = useState<Record<Ind, boolean>>({ sma20: true, sma50: true, sma200: false, boll: false, vol: true, rsi: false, macd: false, score: scores.length > 1 });
  const [hover, setHover] = useState<{ t: string; c: number; v: number } | null>(null);

  const data = useMemo(() => {
    const closes = bars.map((b) => b.c);
    const e12 = ema(closes, 12), e26 = ema(closes, 26), macd = e12.map((x, i) => x - e26[i]), sig = ema(macd, 9);
    return { closes, s20: sma(closes, 20), s50: sma(closes, 50), s200: sma(closes, 200), bb: boll(closes), rsi: rsi(closes), macd, sig };
  }, [bars]);

  useEffect(() => {
    if (!el.current || bars.length < 2) return;
    const c = createChart(el.current, {
      autoSize: true,
      layout: { background: { color: "transparent" }, textColor: "#7d8594", fontFamily: "var(--font-geist-mono), monospace", fontSize: 11, attributionLogo: true },
      grid: { vertLines: { color: "#14171d" }, horzLines: { color: "#14171d" } },
      rightPriceScale: { borderColor: "#1c2028" }, timeScale: { borderColor: "#1c2028" },
      crosshair: { mode: 0 },
    });
    chart.current = c;
    const T = bars.map((b) => ts(b.t));
    const line = (vals: (number | null)[], color: string, pane = 0, width = 1) => {
      const s = c.addSeries(LineSeries, { color, lineWidth: width as 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }, pane);
      s.setData(vals.map((v, i) => (v == null ? { time: T[i] } : { time: T[i], value: v })));
      return s;
    };
    let pane = 1;
    if (kind === "candles") {
      const s = c.addSeries(CandlestickSeries, { upColor: "#22c55e", downColor: "#ef4444", borderVisible: false, wickUpColor: "#22c55e", wickDownColor: "#ef4444" });
      s.setData(bars.map((b, i) => ({ time: T[i], open: b.o ?? b.c, high: b.h ?? Math.max(b.o ?? b.c, b.c), low: b.l ?? Math.min(b.o ?? b.c, b.c), close: b.c })));
    } else line(data.closes, "#e7e9ee", 0, 2);
    if (on.sma20) line(data.s20, "#38bdf8");
    if (on.sma50) line(data.s50, "#ffb020");
    if (on.sma200) line(data.s200, "#a78bfa");
    if (on.boll) { line(data.bb.map((x) => x?.u ?? null), "#64748b"); line(data.bb.map((x) => x?.l ?? null), "#64748b"); }
    if (on.vol) {
      const v = c.addSeries(HistogramSeries, { priceFormat: { type: "volume" }, priceLineVisible: false, lastValueVisible: false }, pane);
      v.setData(bars.map((b, i) => ({ time: T[i], value: b.v, color: i && b.c < bars[i - 1].c ? "rgba(239,68,68,.45)" : "rgba(34,197,94,.45)" })));
      pane++;
    }
    if (on.rsi) { const s = line(data.rsi, "#f59e0b", pane); s.createPriceLine({ price: 70, color: "#3f3f46", lineWidth: 1, lineStyle: 2, axisLabelVisible: false }); s.createPriceLine({ price: 30, color: "#3f3f46", lineWidth: 1, lineStyle: 2, axisLabelVisible: false }); pane++; }
    if (on.macd) {
      line(data.macd, "#38bdf8", pane); line(data.sig, "#ffb020", pane);
      const h = c.addSeries(HistogramSeries, { priceLineVisible: false, lastValueVisible: false }, pane);
      h.setData(data.macd.map((m, i) => ({ time: T[i], value: m - data.sig[i], color: m - data.sig[i] >= 0 ? "rgba(34,197,94,.5)" : "rgba(239,68,68,.5)" })));
      pane++;
    }
    if (on.score && scores.length > 1) {
      const s = c.addSeries(LineSeries, { color: "#22d3ee", lineWidth: 2, priceLineVisible: false }, pane);
      s.setData(scores.map((x) => ({ time: ts(x.day), value: x.score })));
      s.createPriceLine({ price: 60, color: "#22c55e", lineWidth: 1, lineStyle: 2, axisLabelVisible: false, title: "bullish" });
      s.createPriceLine({ price: 40, color: "#ef4444", lineWidth: 1, lineStyle: 2, axisLabelVisible: false, title: "bearish" });
      pane++;
    }
    const panes = c.panes();
    panes.forEach((p, i) => p.setStretchFactor(i === 0 ? 3 : 1));
    c.subscribeCrosshairMove((p) => {
      if (!p.time) { setHover(null); return; }
      const i = T.indexOf(p.time as UTCTimestamp);
      if (i >= 0) setHover({ t: bars[i].t, c: bars[i].c, v: bars[i].v });
    });
    const from = T[Math.max(0, T.length - range)];
    c.timeScale().setVisibleRange({ from: from as Time, to: T.at(-1)! as Time });
    return () => { c.remove(); chart.current = null; };
  }, [bars, scores, kind, on, range, data]);

  if (bars.length < 2) return <p className="text-sm text-muted">Not enough price history yet. History loads a few stocks each night.</p>;
  const h = hover ?? { t: bars.at(-1)!.t, c: bars.at(-1)!.c, v: bars.at(-1)!.v };
  const extra = [on.vol, on.rsi, on.macd, on.score && scores.length > 1].filter(Boolean).length;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5 mb-2 text-xs">
        {RANGES.map(([l, n]) => <button key={l} onClick={() => setRange(n)} className={`px-2 py-0.5 rounded border ${range === n ? "border-accent text-accent" : "border-line text-muted"}`}>{l}</button>)}
        <span className="text-line mx-1">|</span>
        {(["candles", "line"] as const).map((k) => <button key={k} onClick={() => setKind(k)} className={`px-2 py-0.5 rounded border ${kind === k ? "border-accent text-accent" : "border-line text-muted"}`}>{k === "candles" ? "Candles" : "Line"}</button>)}
        <details className="relative">
          <summary className="list-none cursor-pointer px-2 py-0.5 rounded border border-line text-muted">Indicators ▾</summary>
          <div className="absolute z-20 mt-1 card !p-2 space-y-1 w-48">
            {IND.map(([k, l]) => <label key={k} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={on[k]} onChange={(e) => setOn({ ...on, [k]: e.target.checked })} />{l}</label>)}
          </div>
        </details>
        <span className="ml-auto num text-muted">{h.t} · <span className="text-fg">₦{h.c.toLocaleString()}</span> · vol {h.v.toLocaleString()}</span>
      </div>
      <div ref={el} className="w-full" style={{ height: 320 + extra * 90 }} />
    </div>
  );
}
