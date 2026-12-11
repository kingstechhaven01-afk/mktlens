import Link from "next/link";

export const pct = (v: number | null | undefined, d = 2) => (v == null || !Number.isFinite(v) ? "—" : `${v >= 0 ? "+" : ""}${v.toFixed(d)}%`);
export const tone = (v: number | null | undefined) => (v == null ? "text-muted" : v > 0 ? "text-up" : v < 0 ? "text-down" : "text-muted");
export const naira = (v: number | null | undefined) => (v == null ? "—" : `₦${v.toLocaleString("en-NG", { maximumFractionDigits: 2 })}`);
export const big = (v: number) => (v >= 1e9 ? `₦${(v / 1e9).toFixed(2)}bn` : v >= 1e6 ? `₦${(v / 1e6).toFixed(1)}m` : v >= 1e3 ? `₦${(v / 1e3).toFixed(0)}k` : `₦${v.toFixed(0)}`);
export const scoreTone = (s: number | null | undefined) => (s == null ? "text-muted border-line bg-panel2" : s >= 60 ? "text-up border-up/50 bg-up/10" : s <= 40 ? "text-down border-down/50 bg-down/10" : "text-muted border-line bg-panel2");
export const scoreLabel = (s: number) => (s >= 60 ? "Bullish" : s <= 40 ? "Bearish" : "Neutral");

export function Panel({ title, right, children, className = "" }: { title: string; right?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      <div className="panel-h"><h2>{title}</h2>{right}</div>
      {children}
    </section>
  );
}

export function Score({ s, big: lg }: { s: number | null | undefined; big?: boolean }) {
  if (s == null) return <span className="chip text-muted">no score</span>;
  return (
    <span className={`inline-flex items-center gap-1.5 border rounded num whitespace-nowrap ${scoreTone(s)} ${lg ? "px-3 py-1 text-xl" : "px-1.5 py-0.5 text-xs"}`}>
      <b>{s.toFixed(0)}</b><span className={lg ? "text-sm" : "text-[0.6rem] uppercase tracking-wide"}>{scoreLabel(s)}</span>
    </span>
  );
}

export function Meter({ s }: { s: number }) {
  return (
    <div className="relative h-1.5 rounded bg-line w-full min-w-16" aria-hidden>
      <div className="absolute inset-y-0 left-[40%] right-[40%] bg-panel2" />
      <div className={`absolute -top-0.5 w-1.5 h-2.5 rounded-sm ${s >= 60 ? "bg-up" : s <= 40 ? "bg-down" : "bg-muted"}`} style={{ left: `calc(${s}% - 3px)` }} />
    </div>
  );
}

export function Tick({ t, className = "" }: { t: string; className?: string }) {
  return <Link prefetch={false} href={`/stocks/${encodeURIComponent(t)}`} className={`text-accent font-semibold hover:underline ${className}`}>{t}</Link>;
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-sm text-muted">{children}</p>;
}

export function PageHead({ title, sub, right }: { title: string; sub?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-2">
      <div><h1 className="page-title">{title}</h1>{sub && <p className="page-sub">{sub}</p>}</div>
      {right}
    </div>
  );
}

export function NoData() {
  return (
    <div className="card text-sm space-y-2">
      <p className="font-medium">No market data yet.</p>
      <p className="text-muted">Open <Link prefetch={false} href="/data" className="text-accent">Data status</Link> and press “Update everything now”. After that, MktLens updates itself every weekday evening.</p>
    </div>
  );
}
