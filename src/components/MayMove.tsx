import type { MayMove } from "@/lib/ripple";
import { Tick, pct, tone } from "./ui";
import { sectorLabel } from "@/lib/sectors";

export function MayMoveList({ items, limit = 10 }: { items: MayMove[]; limit?: number }) {
  if (!items.length) return <p className="text-sm text-muted">No ripple signals: none of the usual “leader” stocks made a 3%+ move on the last trading day.</p>;
  return (
    <>
      <ul className="divide-y divide-line">{items.slice(0, limit).map((m) => (
        <li key={m.id} className="py-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-sm">
          <Tick t={m.t} /><span className={`text-xs font-medium ${m.dir > 0 ? "text-up" : "text-down"}`}>{m.dir > 0 ? "▲ may rise" : "▼ may fall"}</span>
          <span className="text-xs text-muted">{sectorLabel(m.sec)}</span>
          <span className="text-xs text-muted w-full">because {m.from.slice(0, 3).map((f, i) => <span key={f.t}>{i ? ", " : ""}<Tick t={f.t} /> <span className={tone(f.d1)}>{pct(f.d1, 1)}</span></span>)} and it usually moves the day after them</span>
        </li>))}</ul>
      <p className="text-[0.65rem] text-muted mt-2">Based on how daily moves lined up over the last year. A pattern to check, not a promise. Confirm with news and filings first.</p>
    </>
  );
}
