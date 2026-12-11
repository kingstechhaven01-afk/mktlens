import { connection } from "next/server";
import { macroSeries } from "@/lib/info";
import { getBoard, getLinks } from "@/lib/board";
import { MACRO } from "@/lib/data/macro";
import { PageHead, Panel, pct, tone, Tick } from "@/components/ui";
import { Sparkline } from "@/components/Sparkline";

export default async function Macro() {
  await connection();
  const [s, b, links] = await Promise.all([macroSeries(Object.keys(MACRO), 400), getBoard(), getLinks()]);
  const byId = new Map((b?.rows ?? []).map((r) => [r.id, r]));
  const sensitive = (key: string) => Object.entries(links).flatMap(([id, l]) => { const m = l.macro.find((x) => x.key === key); const r = byId.get(Number(id)); return m && r && m.n >= 60 ? [{ r, c: m.r }] : []; });
  const chg = (arr: { value: number }[] | undefined, d: number) => (arr && arr.length > d ? (arr.at(-1)!.value / arr[arr.length - 1 - d].value - 1) * 100 : null);
  return (
    <div className="space-y-4">
      <PageHead title="Oil & naira" sub="The two outside forces that move the most NGX stocks, and which stocks have followed them over the past year." />
      <div className="grid md:grid-cols-2 xl:grid-cols-4 gap-4">
        {Object.entries(MACRO).map(([k, m]) => { const a = s[k]; const last = a?.at(-1); return (
          <Panel key={k} title={m.label} right={<span className="text-xs text-muted">{m.unit}</span>}>
            {last ? <><div className="num text-2xl">{last.value.toLocaleString("en-NG", { maximumFractionDigits: 2 })}</div><div className="text-xs text-muted">{last.day} · {last.source}</div>
              <div className="flex gap-3 text-xs num mt-1">{[["1W", 5], ["1M", 21], ["3M", 63], ["1Y", 250]].map(([l, d]) => <span key={l as string}>{l} <span className={tone(chg(a, d as number))}>{pct(chg(a, d as number), 1)}</span></span>)}</div>
              <Sparkline values={a.map((x) => x.value)} width={300} height={70} className="w-full h-16 mt-2" /></> : <p className="text-sm text-muted">No data yet.</p>}
          </Panel>); })}
      </div>
      <div className="grid lg:grid-cols-2 gap-4">
        {[["brent", "Stocks that move with oil"], ["usdngn", "Stocks that move with the dollar (naira weakness)"]].map(([k, title]) => {
          const list = sensitive(k).sort((a, b2) => b2.c - a.c);
          return (
            <Panel key={k} title={title} right={<span className="text-xs text-muted">daily correlation, 1 year</span>}>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div><div className="text-xs text-up mb-1">Rise with it</div>{list.filter((x) => x.c > 0.05).slice(0, 10).map((x) => <div key={x.r.id} className="flex justify-between"><Tick t={x.r.t} /><span className="num">{x.c.toFixed(2)}</span></div>)}</div>
                <div><div className="text-xs text-down mb-1">Fall when it rises</div>{list.filter((x) => x.c < -0.05).reverse().slice(0, 10).map((x) => <div key={x.r.id} className="flex justify-between"><Tick t={x.r.t} /><span className="num">{x.c.toFixed(2)}</span></div>)}</div>
              </div>
              {!list.length && <p className="text-sm text-muted">Needs more shared trading days.</p>}
            </Panel>);
        })}
      </div>
      <p className="text-xs text-muted">Oil and gas prices: FRED (US Federal Reserve data). Dollar/naira: open.er-api.com daily rate, close to but not the CBN NFEM official rate.</p>
    </div>
  );
}
