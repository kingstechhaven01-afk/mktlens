import Link from "next/link";
import { connection } from "next/server";
import { eq, or } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { getBoard, getLinks } from "@/lib/board";
import { findCompany } from "@/lib/companies";
import { sectorLabel, DRIVERS } from "@/lib/sectors";
import { NoData, PageHead, Panel, pct, tone, Score } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { addConnection } from "../actions";

type Node = { key: string; label: string; sub: string; kind: "follower" | "leader" | "peer" | "sector" | "macro" | "business"; r?: number; href?: string; d1?: number | null };
const COLORS: Record<Node["kind"], string> = { follower: "#22c55e", leader: "#38bdf8", peer: "#ffb020", sector: "#7d8594", macro: "#a78bfa", business: "#f472b6" };
const NAMES: Record<Node["kind"], string> = { follower: "Moves the day after", leader: "Moves the day before", peer: "Moves together", sector: "Same sector", macro: "Macro driver", business: "Business link (sourced)" };
const MACRO: Record<string, string> = { market: "NGX market", brent: "Oil (Brent)", usdngn: "Dollar/naira", wti: "WTI oil", natgas: "Gas" };

export default async function Connections({ searchParams }: PageProps<"/connections">) {
  await connection();
  const t = String((await searchParams).t ?? "").toUpperCase();
  const [b, links] = await Promise.all([getBoard(), getLinks()]);
  if (!b) return <div className="space-y-4"><PageHead title="Connections" /><NoData /></div>;
  const top = [...b.rows].sort((x, y) => y.v20 - x.v20);
  const c = t ? await findCompany(t) : undefined;
  const pick = (
    <form className="flex gap-2"><input name="t" defaultValue={t} placeholder="Ticker, e.g. ZENITHBANK" className="input !w-64" /><button className="btn">Map it</button></form>
  );
  if (!c) {
    return (
      <div className="space-y-4">
        <PageHead title="Connections" sub="Pick a stock to see what it is linked to: stocks that move the day after it, stocks that move with it, its sector, macro drivers and sourced business links." />
        {pick}
        <Panel title="Most traded: start here"><div className="flex flex-wrap gap-2">{top.slice(0, 40).map((r) => <Link prefetch={false} key={r.id} href={`/connections?t=${r.t}`} className="chip hover:border-accent"><b>{r.t}</b><span className={`num ${tone(r.d1)}`}>{pct(r.d1, 1)}</span></Link>)}</div></Panel>
        <LeadLagBoard b={b} links={links} />
      </div>
    );
  }
  const db = await getDb();
  const rels = await db.select().from(schema.relationships).where(or(eq(schema.relationships.fromCompanyId, c.id), eq(schema.relationships.toCompanyId, c.id)));
  const byId = new Map(b.rows.map((r) => [r.id, r]));
  const L = links[String(c.id)];
  const me = byId.get(c.id);
  const nodes: Node[] = [];
  const seen = new Set<string>();
  const push = (nd: Node) => { if (!seen.has(nd.key)) { seen.add(nd.key); nodes.push(nd); } };
  for (const f of L?.followers.slice(0, 6) ?? []) { const r = byId.get(f.id); if (r) push({ key: r.t, label: r.t, sub: `r ${f.r.toFixed(2)}`, kind: "follower", r: f.r, href: `/connections?t=${r.t}`, d1: r.d1 }); }
  for (const f of L?.leaders.slice(0, 5) ?? []) { const r = byId.get(f.id); if (r) push({ key: r.t, label: r.t, sub: `r ${f.r.toFixed(2)}`, kind: "leader", r: f.r, href: `/connections?t=${r.t}`, d1: r.d1 }); }
  for (const f of L?.peers.slice(0, 6) ?? []) { const r = byId.get(f.id); if (r) push({ key: r.t, label: r.t, sub: `r ${f.r.toFixed(2)}`, kind: "peer", r: f.r, href: `/connections?t=${r.t}`, d1: r.d1 }); }
  for (const r of b.rows.filter((x) => x.sec === c.sector && x.id !== c.id).sort((x, y) => y.v20 - x.v20).slice(0, 5)) push({ key: r.t, label: r.t, sub: "sector", kind: "sector", href: `/connections?t=${r.t}`, d1: r.d1 });
  for (const m of (L?.macro ?? []).filter((m) => Math.abs(m.r) >= 0.1)) push({ key: `m-${m.key}`, label: MACRO[m.key] ?? m.key, sub: `r ${m.r.toFixed(2)}`, kind: "macro", r: m.r, href: "/macro" });
  for (const d of DRIVERS.filter((d) => d.sectors.includes((c.sector ?? "").toUpperCase())).slice(0, 3)) push({ key: `p-${d.key}`, label: d.label, sub: "policy", kind: "macro", href: `/news?topic=${d.key}` });
  for (const r of rels) { const other = r.fromCompanyId === c.id ? r.toName : r.fromName; push({ key: `b-${r.id}`, label: other.slice(0, 18), sub: r.kind, kind: "business", href: r.sourceUrl }); }

  const W = 760, H = 520, cx = W / 2, cy = H / 2, R = 200;
  const pos = nodes.map((nd, i) => { const a = (i / Math.max(1, nodes.length)) * Math.PI * 2 - Math.PI / 2; const rr = R * (nd.kind === "follower" || nd.kind === "leader" ? 0.78 : 1); return { ...nd, x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr * 0.85 }; });

  return (
    <div className="space-y-4">
      <PageHead title={`Connections · ${c.ticker}`} sub={<>{c.name} · {sectorLabel(c.sector)} · <Link prefetch={false} href={`/stocks/${c.ticker}`} className="text-accent">Stock in full →</Link></>} right={pick} />
      <div className="grid xl:grid-cols-3 gap-4">
        <div className="card xl:col-span-2 !p-2">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label={`Connections map for ${c.ticker}`}>
            {pos.map((p) => <line key={`l-${p.key}`} x1={cx} y1={cy} x2={p.x} y2={p.y} stroke={COLORS[p.kind]} strokeOpacity={0.5} strokeWidth={p.r ? 1 + Math.abs(p.r) * 5 : 1} strokeDasharray={p.kind === "sector" || p.kind === "macro" ? "4 4" : undefined} />)}
            {pos.map((p) => (
              <a key={p.key} href={p.href}>
                <g className="cursor-pointer">
                  <circle cx={p.x} cy={p.y} r={30} fill="#0c0e12" stroke={COLORS[p.kind]} strokeWidth={1.5} />
                  <text x={p.x} y={p.y - 2} textAnchor="middle" fontSize={p.label.length > 10 ? 8 : 11} fill="#e7e9ee" fontWeight={600}>{p.label.length > 14 ? p.label.slice(0, 13) + "…" : p.label}</text>
                  <text x={p.x} y={p.y + 11} textAnchor="middle" fontSize={8.5} fill={p.d1 == null ? "#7d8594" : p.d1 > 0 ? "#22c55e" : p.d1 < 0 ? "#ef4444" : "#7d8594"}>{p.d1 != null ? pct(p.d1, 1) : p.sub}</text>
                </g>
              </a>))}
            <circle cx={cx} cy={cy} r={44} fill="#11141a" stroke="#ffb020" strokeWidth={2} />
            <text x={cx} y={cy - 3} textAnchor="middle" fontSize={13} fill="#ffb020" fontWeight={700}>{c.ticker}</text>
            <text x={cx} y={cy + 13} textAnchor="middle" fontSize={10} fill={me?.d1 == null ? "#7d8594" : me.d1 >= 0 ? "#22c55e" : "#ef4444"}>{pct(me?.d1, 1)}</text>
          </svg>
          <div className="flex flex-wrap gap-3 text-[0.7rem] px-2 pb-1">{(Object.keys(NAMES) as Node["kind"][]).map((k) => <span key={k} className="flex items-center gap-1"><span className="inline-block w-3 h-0.5" style={{ background: COLORS[k] }} />{NAMES[k]}</span>)}</div>
        </div>
        <div className="space-y-4">
          <Panel title="How to read it">
            <ul className="text-xs text-muted space-y-1.5">
              <li><b className="text-up">Green</b>: stocks that have tended to move in the same direction <b>the next trading day</b> after {c.ticker}. When {c.ticker} jumps, look at these.</li>
              <li><b className="text-info">Blue</b>: stocks whose moves have tended to come <b>a day before</b> {c.ticker}’s: early warning.</li>
              <li><b className="text-accent">Amber</b>: stocks that move on the same days. Thicker line = stronger link (correlation r).</li>
              <li>Grey: same sector. Purple: oil, naira and policy forces. Pink: business links you added with a source.</li>
              <li>Links come from the last year of daily prices. Many NGX stocks trade thinly, so treat them as tendencies, not rules.</li>
            </ul>
          </Panel>
          <Panel title="Add a business link">
            <ActionForm action={addConnection} submit="Save link" className="space-y-2 text-sm">
              <input type="hidden" name="from" value={c.ticker} />
              <select name="kind" className="input"><option value="subsidiary">has a subsidiary</option><option value="owns">is a shareholder of</option><option value="owned_by">is owned by</option><option value="supplier">supplies</option><option value="customer">buys from</option><option value="partner">partners with</option><option value="competitor">competes with</option></select>
              <input name="to" placeholder="Other company or NGX ticker" className="input" required />
              <input name="detail" placeholder="Detail, e.g. holds 30%" className="input" />
              <input name="sourceUrl" placeholder="Source link (annual report, NGX filing)" className="input" required />
            </ActionForm>
          </Panel>
        </div>
      </div>
      <Panel title={`${c.ticker} connections in a table`}>
        <table className="tbl"><thead><tr><th>Link</th><th>Type</th><th className="text-right">Strength</th><th className="text-right">Day</th><th>Score</th></tr></thead>
          <tbody>{nodes.map((nd) => { const r = b.rows.find((x) => x.t === nd.label); return (
            <tr key={nd.key}><td>{nd.href ? <Link prefetch={false} href={nd.href} className="text-accent">{nd.label}</Link> : nd.label}</td><td className="text-xs" style={{ color: COLORS[nd.kind] }}>{NAMES[nd.kind]}</td>
              <td className="num text-right text-xs">{nd.r != null ? nd.r.toFixed(2) : "—"}</td><td className={`num text-right ${tone(nd.d1)}`}>{pct(nd.d1)}</td><td>{r ? <Score s={r.score} /> : null}</td></tr>); })}</tbody></table>
      </Panel>
    </div>
  );
}

function LeadLagBoard({ b, links }: { b: NonNullable<Awaited<ReturnType<typeof getBoard>>>; links: Awaited<ReturnType<typeof getLinks>> }) {
  const byId = new Map(b.rows.map((r) => [r.id, r]));
  const today = b.rows.filter((r) => r.day === b.asOf && r.d1 != null && Math.abs(r.d1) >= 3);
  const ideas = today.flatMap((r) => (links[String(r.id)]?.followers ?? []).slice(0, 3).map((f) => ({ lead: r, follow: byId.get(f.id), rr: f.r }))).filter((x) => x.follow).sort((a, b2) => b2.rr - a.rr).slice(0, 15);
  return (
    <Panel title="Today’s ripple watch" right={<span className="text-xs text-muted">big movers today → stocks that have tended to follow next day</span>}>
      {ideas.length ? <table className="tbl"><thead><tr><th>Moved today</th><th className="text-right">Move</th><th>Has tended to lead</th><th className="text-right">Link r</th><th>Follower score</th></tr></thead>
        <tbody>{ideas.map((x, i) => <tr key={i}><td><Link prefetch={false} href={`/connections?t=${x.lead.t}`} className="text-accent">{x.lead.t}</Link></td><td className={`num text-right ${tone(x.lead.d1)}`}>{pct(x.lead.d1, 1)}</td><td><Link prefetch={false} href={`/stocks/${x.follow!.t}`} className="text-accent">{x.follow!.t}</Link></td><td className="num text-right">{x.rr.toFixed(2)}</td><td><Score s={x.follow!.score} /></td></tr>)}</tbody></table>
        : <p className="text-sm text-muted">No big moves with a known follower today.</p>}
    </Panel>
  );
}
