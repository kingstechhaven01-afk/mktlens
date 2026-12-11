import Link from "next/link";
import { connection } from "next/server";
import { latestNews } from "@/lib/news/query";
import { NewsList } from "@/components/NewsList";
import { THEMES } from "@/lib/news/feeds";
import { DRIVERS, sectorLabel } from "@/lib/sectors";
import { PageHead, Panel } from "@/components/ui";

export default async function News({ searchParams }: PageProps<"/news">) {
  await connection();
  const sp = await searchParams;
  const theme = String(sp.theme ?? "") || undefined, topic = String(sp.topic ?? "") || undefined;
  const view = String(sp.view ?? (topic ? "policy" : "wire"));
  const items = await latestNews({ theme: topic ? `policy:${topic}` : view === "policy" ? "policy:" : theme, limit: 80 });
  const tab = (v: string, l: string) => <Link prefetch={false} href={`/news?view=${v}`} className={`px-3 py-1 rounded border text-sm ${view === v ? "border-accent text-accent" : "border-line text-muted"}`}>{l}</Link>;
  const grouped = new Map<string, typeof items>();
  if (view === "stocks") for (const n of items) for (const c of n.companies ?? []) (grouped.get(c.ticker) ?? grouped.set(c.ticker, []).get(c.ticker)!).push(n);
  return (
    <div className="space-y-4">
      <PageHead title="News & policy" sub="Market news from Nigerian outlets, linked to the stocks and sectors it is likely to move. Government and CBN decisions are tagged with the sectors they usually hit." />
      <div className="flex flex-wrap gap-2">{tab("wire", "Wire")}{tab("policy", "Government & policy")}{tab("stocks", "By stock")}</div>
      {view === "policy" && (
        <div className="flex flex-wrap gap-2 text-xs">
          <Link prefetch={false} href="/news?view=policy" className={`btn-ghost ${!topic ? "!border-accent" : ""}`}>All policy</Link>
          {DRIVERS.map((d) => <Link prefetch={false} key={d.key} href={`/news?topic=${d.key}`} title={`${d.why} Affects: ${d.sectors.map(sectorLabel).join(", ") || "all"}`} className={`btn-ghost ${topic === d.key ? "!border-accent" : ""}`}>{d.label}</Link>)}
        </div>
      )}
      {view === "wire" && (
        <div className="flex flex-wrap gap-2 text-xs">
          <Link prefetch={false} href="/news" className={`btn-ghost ${!theme ? "!border-accent" : ""}`}>All</Link>
          {Object.keys(THEMES).map((t) => <Link prefetch={false} key={t} href={`/news?theme=${encodeURIComponent(t)}`} className={`btn-ghost ${theme === t ? "!border-accent" : ""}`}>{t}</Link>)}
        </div>
      )}
      {topic && (() => { const d = DRIVERS.find((x) => x.key === topic); return d ? <div className="card text-sm"><b>{d.label}.</b> <span className="text-muted">{d.why}</span> {d.sectors.length > 0 && <>Usually affects: {d.sectors.map((s) => <Link prefetch={false} key={s} href={`/market?sector=${encodeURIComponent(s)}`} className="text-accent mr-2">{sectorLabel(s)}</Link>)}</>}</div> : null; })()}
      {view === "stocks" ? (
        <div className="grid lg:grid-cols-2 gap-4">{[...grouped.entries()].sort((a, b) => b[1].length - a[1].length).map(([t, list]) => (
          <Panel key={t} title={`${t} · ${list.length}`} right={<Link prefetch={false} href={`/stocks/${t}`} className="text-xs text-accent">Stock →</Link>}><NewsList items={list.slice(0, 5)} /></Panel>))}
          {!grouped.size && <p className="text-sm text-muted">No stories linked to stocks yet.</p>}</div>
      ) : <div className="card"><NewsList items={items} /></div>}
      <div className="card text-xs text-muted space-y-1">
        <p><span className="text-up font-semibold">Official</span> = from NGX, SEC Nigeria, CBN or the company itself. <span className="text-up">Confirmed</span> = two or more outlets report the same thing. <span className="text-warn">Developing</span> = one source so far, be careful. <span className="text-down">Contradicted</span> = an official source says otherwise.</p>
      </div>
    </div>
  );
}
