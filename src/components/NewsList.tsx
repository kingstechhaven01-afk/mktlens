import Link from "next/link";
import { DRIVERS, sectorLabel } from "@/lib/sectors";

export type NewsRow = {
  id: number; url: string; title: string; summary: string | null; sourceName: string;
  publishedAt: Date | null; credibility: string; credibilityNote: string | null; themes: string | null;
  companies?: { ticker: string; why: string | null }[];
};

const LABEL: Record<string, [string, string]> = {
  official: ["Official", "text-up border-up/60 font-semibold"],
  confirmed: ["Confirmed · 2+ outlets", "text-up border-up/40"],
  developing: ["Developing · one source, be careful", "text-warn border-warn/40"],
  unverified: ["Unverified · be careful", "text-warn border-warn/40"],
  contradicted: ["Contradicted · likely false", "text-down border-down/40"],
};

export function NewsList({ items }: { items: NewsRow[] }) {
  if (!items.length) return <p className="text-sm text-muted">No market stories yet. Press “Refresh news”.</p>;
  return (
    <ul className="divide-y divide-line">
      {items.map((n) => {
        const [label, cls] = LABEL[n.credibility] ?? LABEL.developing;
        return (
          <li key={n.id} className="py-3 space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className={`border rounded px-1.5 py-0.5 ${cls}`} title={n.credibilityNote ?? ""}>{label}</span>
              <span className="text-muted">{n.sourceName} · {n.publishedAt ? n.publishedAt.toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" }) : "date unknown"}</span>
              {n.themes?.split(",").filter((t) => t && !t.startsWith("policy:")).map((t) => <span key={t} className="bg-line rounded px-1.5 py-0.5">{t}</span>)}
            </div>
            <a href={n.url} target="_blank" rel="noopener noreferrer" className="font-medium hover:text-accent">{n.title}</a>
            {n.summary && <p className="text-sm text-muted line-clamp-2">{n.summary}</p>}
            {n.themes?.includes("policy:") && (() => {
              const ds = DRIVERS.filter((d) => n.themes!.split(",").includes(`policy:${d.key}`));
              return <div className="text-xs flex flex-wrap gap-x-3 gap-y-1"><span className="chip text-info border-info/40">Policy / macro</span>{ds.map((d) => (
                <span key={d.key} title={d.why}><b className="text-fg">{d.label}</b>{d.sectors.length ? <span className="text-muted"> → {d.sectors.map((s) => <Link prefetch={false} key={s} href={`/market?sector=${encodeURIComponent(s)}`} className="hover:text-accent">{sectorLabel(s)}</Link>).reduce<React.ReactNode[]>((a, x, i) => (i ? [...a, ", ", x] : [x]), [])}</span> : <span className="text-muted"> → all stocks</span>}</span>))}</div>;
            })()}
            {!!n.companies?.length && (
              <div className="text-xs flex flex-wrap gap-2">Affects: {n.companies.map((c) => (
                <Link prefetch={false} key={c.ticker} href={`/stocks/${c.ticker}`} className="text-accent" title={c.why ?? ""}>{c.ticker}</Link>))}
              </div>
            )}
            {n.credibility !== "official" && n.credibilityNote && <p className="text-xs text-muted">{n.credibilityNote}</p>}
          </li>
        );
      })}
    </ul>
  );
}
