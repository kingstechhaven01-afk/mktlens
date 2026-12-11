"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { Row } from "@/lib/board";

const DR = ["Price", "Momentum", "Buying", "Macro", "Filings", "News", "Season", "Fundam."];
const cell = (v: number | null) => v == null ? "text-muted/40" : v >= 60 ? "bg-up/20 text-up" : v <= 40 ? "bg-down/20 text-down" : "text-muted";
const p = (v: number | null) => (v == null ? "—" : `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`);
const t = (v: number | null) => (v == null ? "text-muted" : v > 0 ? "text-up" : v < 0 ? "text-down" : "text-muted");
const bias = (s: number) => (s >= 60 ? "Bullish" : s <= 40 ? "Bearish" : "Neutral");

export function Scanner({ rows, sectors, labels, initialSort }: { rows: Row[]; sectors: string[]; labels: Record<string, string>; initialSort: string }) {
  const [q, setQ] = useState(""); const [sector, setSector] = useState(""); const [side, setSide] = useState("");
  const [agree, setAgree] = useState(false); const [sort, setSort] = useState(initialSort); const [liquid, setLiquid] = useState(true);
  const list = useMemo(() => {
    let r = rows.filter((x) => x.score != null);
    if (liquid) r = r.filter((x) => x.v20 >= 1e6);
    if (q) { const Q = q.toUpperCase(); r = r.filter((x) => x.t.includes(Q) || x.n.toUpperCase().includes(Q)); }
    if (sector) r = r.filter((x) => x.sec === sector);
    if (side) r = r.filter((x) => bias(x.score!) === side);
    if (agree) r = r.filter((x) => { const dir = x.score! >= 50 ? 1 : -1; return (x.dr ?? []).filter((v) => v != null && (dir > 0 ? v >= 60 : v <= 40)).length >= 4; });
    const key = (x: Row): number => {
      if (sort === "asc") return -(x.score ?? 0);
      if (sort === "d1") return x.d1 ?? -999; if (sort === "m1") return x.m1 ?? -999; if (sort === "m3") return x.m3 ?? -999; if (sort === "value") return x.v20;
      if (sort.startsWith("dr")) return x.dr?.[Number(sort.slice(2))] ?? -1;
      return x.score ?? 0;
    };
    return [...r].sort((a, b) => key(b) - key(a));
  }, [rows, q, sector, side, agree, sort, liquid]);
  const th = (k: string, l: string, cls = "") => <th className={`cursor-pointer select-none ${cls} ${sort === k ? "!text-accent" : ""}`} onClick={() => setSort(k)}>{l}{sort === k ? " ▾" : ""}</th>;

  return (
    <div className="space-y-3">
      <div className="card flex flex-wrap items-center gap-2 text-xs">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by ticker or name" className="input !w-48 !py-1" />
        <select value={sector} onChange={(e) => setSector(e.target.value)} className="input !w-48 !py-1"><option value="">All sectors</option>{sectors.map((s) => <option key={s} value={s}>{labels[s] ?? s}</option>)}</select>
        {["", "Bullish", "Neutral", "Bearish"].map((s) => <button key={s} onClick={() => setSide(s)} className={`px-2 py-1 rounded border ${side === s ? "border-accent text-accent" : "border-line text-muted"}`}>{s || "All"}</button>)}
        <label className="flex items-center gap-1 text-muted ml-2"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} /> 4+ drivers agree</label>
        <label className="flex items-center gap-1 text-muted"><input type="checkbox" checked={liquid} onChange={(e) => setLiquid(e.target.checked)} /> Hide thinly traded (&lt;₦1m a day)</label>
        <span className="ml-auto text-muted">{list.length} stocks</span>
      </div>
      <div className="card !p-0 overflow-x-auto">
        <table className="tbl">
          <thead><tr>
            <th>#</th><th>Stock</th>{th("score", "Score")}<th className="hidden md:table-cell">Bias</th>{th("d1", "Day", "text-right")}{th("m1", "1M", "text-right")}{th("m3", "3M", "text-right")}
            {DR.map((d, i) => th(`dr${i}`, d, "text-center hidden lg:table-cell"))}{th("value", "Value/day", "text-right hidden md:table-cell")}
          </tr></thead>
          <tbody>{list.map((x, i) => (
            <tr key={x.id}>
              <td className="num text-muted text-xs">{i + 1}</td>
              <td className="max-w-52"><Link prefetch={false} href={`/stocks/${x.t}`} className="text-accent font-semibold">{x.t}</Link><div className="text-[0.7rem] text-muted truncate">{labels[x.sec ?? ""] ?? x.sec ?? ""}</div></td>
              <td><span className={`num font-semibold ${x.score! >= 60 ? "text-up" : x.score! <= 40 ? "text-down" : ""}`}>{x.score!.toFixed(0)}</span>{x.cov != null && x.cov < 70 && <span className="text-[0.6rem] text-muted ml-1" title="Share of the model with live data">{x.cov}%</span>}</td>
              <td className="hidden md:table-cell text-xs">{bias(x.score!)}</td>
              <td className={`num text-right ${t(x.d1)}`}>{p(x.d1)}</td><td className={`num text-right ${t(x.m1)}`}>{p(x.m1)}</td><td className={`num text-right ${t(x.m3)}`}>{p(x.m3)}</td>
              {DR.map((_, k) => { const v = x.dr?.[k] ?? null; return <td key={k} className="hidden lg:table-cell text-center !p-1"><span className={`inline-block w-9 rounded num text-xs py-0.5 ${cell(v)}`}>{v == null ? "·" : v}</span></td>; })}
              <td className="num text-right text-xs text-muted hidden md:table-cell">{x.v20 >= 1e9 ? `₦${(x.v20 / 1e9).toFixed(1)}bn` : `₦${(x.v20 / 1e6).toFixed(1)}m`}</td>
            </tr>))}
          </tbody>
        </table>
        {!list.length && <p className="p-4 text-sm text-muted">No stocks match.</p>}
      </div>
    </div>
  );
}
