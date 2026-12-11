import { msSince } from "@/lib/num";
import Link from "next/link";
import { connection } from "next/server";
import { facts, upcomingEvents } from "@/lib/info";
import { getBoard } from "@/lib/board";
import { PageHead, Panel, pct, tone, Score } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { addFact } from "../actions";

const NAMES: Record<string, string> = { mpr: "Monetary Policy Rate (MPR)", inflation: "Headline inflation", core_inflation: "Core inflation", food_inflation: "Food inflation", crr: "Cash reserve ratio (banks)", corridor: "Standing facilities corridor", tbill_364: "364-day T-bill rate" };

export default async function Rates() {
  await connection();
  const [{ latest, all }, ev, b] = await Promise.all([facts(), upcomingEvents(400), getBoard()]);
  const mpr = latest.get("mpr")?.value, infl = latest.get("inflation")?.value;
  const real = mpr != null && infl != null ? mpr - infl : null;
  const nextMpc = ev.find((e) => e.e.kind === "mpc" && msSince(e.e.day) <= 864e5);
  const mpcs = all.filter((f) => f.key === "mpr");
  const inflHist = all.filter((f) => f.key === "inflation").slice(0, 12).reverse();
  const banks = b?.sectors.find((s) => s.sector === "FINANCIAL SERVICES");
  return (
    <div className="space-y-4">
      <PageHead title="CBN rates" sub="Where Nigerian interest rates stand, what the next decision is, and how banks (the stocks most tied to rates) are behaving. Every figure links to its source." />
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[["MPR", mpr != null ? `${mpr}%` : "—", latest.get("mpr")?.asOf], ["Inflation", infl != null ? `${infl}%` : "—", latest.get("inflation")?.note ?? latest.get("inflation")?.asOf], ["Real rate (MPR − inflation)", real != null ? `${real.toFixed(2)}%` : "—", real != null ? (real > 0 ? "positive: savers paid above inflation" : "negative") : ""], ["Next MPC decision", nextMpc ? nextMpc.e.day : "not set", nextMpc ? `${Math.round(-msSince(nextMpc.e.day) / 864e5)} days` : "add it on the Calendar"]].map(([k, v, s]) => (
          <div key={k} className="card"><div className="text-[0.65rem] uppercase tracking-wider text-muted">{k}</div><div className="num text-2xl mt-1">{v}</div><div className="text-xs text-muted">{s}</div></div>))}
      </div>
      <div className="grid lg:grid-cols-3 gap-4">
        <Panel title="Current settings">
          <ul className="text-sm divide-y divide-line">{[...latest.values()].map((f) => (
            <li key={f.key} className="py-1.5 flex justify-between gap-3"><span>{NAMES[f.key] ?? f.key}<div className="text-[0.7rem] text-muted">as of {f.asOf} · <a href={f.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-accent">source</a></div></span><span className="num">{f.value != null ? `${f.value}%` : f.text}</span></li>))}</ul>
        </Panel>
        <Panel title="Rate decisions on record">
          <ul className="text-sm space-y-1">{mpcs.map((f) => <li key={f.id} className="flex justify-between"><span className="num text-muted">{f.asOf}</span><span className="num">{f.value}%</span><a href={f.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-accent">source</a></li>)}</ul>
          <p className="text-[0.7rem] text-muted mt-2">{inflHist.length > 1 ? `Inflation path: ${inflHist.map((f) => `${f.value}%`).join(" → ")}.` : ""} Add each new decision below so the history grows.</p>
        </Panel>
        <Panel title="Rate-sensitive stocks: banks">
          {banks ? <div className="text-sm space-y-1"><div className="flex justify-between"><span>Banks & finance, 1 month</span><span className={`num ${tone(banks.m1)}`}>{pct(banks.m1)}</span></div><div className="flex justify-between"><span>3 months</span><span className={`num ${tone(banks.m3)}`}>{pct(banks.m3)}</span></div><div className="flex justify-between"><span>Average score</span><Score s={banks.score} /></div>
            <p className="text-[0.7rem] text-muted pt-2">High rates help banks earn more on loans and T-bills, but make shares less attractive than fixed income. A rate cut usually lifts the whole market.</p>
            <Link prefetch={false} href="/market?sector=FINANCIAL%20SERVICES" className="text-xs text-accent">See all bank stocks →</Link></div> : <p className="text-sm text-muted">No data yet.</p>}
        </Panel>
      </div>
      <Panel title="Record a new official figure">
        <ActionForm action={addFact} submit="Save" className="grid md:grid-cols-5 gap-2 text-sm">
          <select name="key" className="input">{Object.entries(NAMES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          <input name="value" placeholder="Value, e.g. 22.5" className="input" inputMode="decimal" />
          <input type="date" name="asOf" className="input" required />
          <input name="sourceUrl" placeholder="Source link (CBN, NBS)" className="input md:col-span-2" required />
        </ActionForm>
      </Panel>
    </div>
  );
}
