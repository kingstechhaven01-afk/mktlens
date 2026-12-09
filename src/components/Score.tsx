import type { Driver } from "@/lib/score";

const tone = (s: number) => (s >= 60 ? "text-up border-up/50 bg-up/10" : s <= 40 ? "text-down border-down/50 bg-down/10" : "text-muted border-line bg-panel2");
const bar = (s: number) => (s >= 60 ? "bg-up" : s <= 40 ? "bg-down" : "bg-muted");

export function ScoreBadge({ score, label, big }: { score: number; label: string; big?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 border rounded num ${tone(score)} ${big ? "px-3 py-1 text-lg" : "px-1.5 py-0.5 text-xs"}`}>
      <b>{score}</b><span className={big ? "text-sm" : "text-[0.65rem] uppercase tracking-wide"}>{label}</span>
    </span>
  );
}

export function ScoreMeter({ score }: { score: number }) {
  return (
    <div className="relative h-1.5 rounded bg-line w-full" aria-hidden>
      <div className="absolute inset-y-0 left-[40%] right-[40%] bg-panel2" />
      <div className={`absolute -top-0.5 w-1.5 h-2.5 rounded-sm ${bar(score)}`} style={{ left: `calc(${score}% - 3px)` }} />
    </div>
  );
}

export function DriverBars({ drivers }: { drivers: Driver[] }) {
  return (
    <ul className="space-y-3">
      {drivers.map((d) => (
        <li key={d.key}>
          <div className="flex justify-between text-xs mb-1">
            <span>{d.label} <span className="text-muted">· {Math.round(d.weight * 100)}% of score</span></span>
            <span className="num">{d.score}</span>
          </div>
          <div className="h-1.5 rounded bg-line overflow-hidden"><div className={`h-full ${bar(d.score)}`} style={{ width: `${d.score}%` }} /></div>
          <p className="text-xs text-muted mt-1">{d.why}</p>
        </li>
      ))}
    </ul>
  );
}
