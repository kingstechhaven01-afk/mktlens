import Link from "next/link";
import { connection } from "next/server";
import { getDb, schema } from "@/db";
import { scoreCompanies } from "@/lib/score";
import { ScoreTable, ScoreHowTo } from "@/components/ScoreTable";

const VIEWS = [["all", "All scored"], ["mine", "My holdings"], ["watch", "Watchlist"], ["ngx", "NGX"], ["us", "US"]] as const;
const MOODS = [["", "Any"], ["Bullish", "Bullish"], ["Neutral", "Neutral"], ["Bearish", "Bearish"]] as const;
const SORTS = [["score", "Score"], ["day", "Day change"], ["m1", "1 month"], ["m3", "3 months"]] as const;

export default async function Scanner({ searchParams }: PageProps<"/scanner">) {
  await connection();
  const sp = await searchParams;
  const view = String(sp.view ?? "all"), mood = String(sp.mood ?? ""), sort = String(sp.sort ?? "score");
  const db = await getDb();
  const [rows, held, watched] = await Promise.all([
    scoreCompanies(),
    db.selectDistinct({ id: schema.transactions.companyId }).from(schema.transactions),
    db.selectDistinct({ id: schema.watchlist.companyId }).from(schema.watchlist),
  ]);
  const H = new Set(held.map((r) => r.id)), W = new Set(watched.map((r) => r.id));
  let list = rows.filter((r) =>
    view === "mine" ? H.has(r.companyId) : view === "watch" ? W.has(r.companyId) : view === "ngx" ? r.exchange === "XNSA" : view === "us" ? r.exchange === "US" : true);
  if (mood) list = list.filter((r) => r.label === mood);
  const key = (r: (typeof rows)[number]) => (sort === "day" ? r.dayChg : sort === "m1" ? r.m1 : sort === "m3" ? r.m3 : r.score) ?? -Infinity;
  list = [...list].sort((a, b) => key(b) - key(a));
  const q = (p: Record<string, string>) => `/scanner?${new URLSearchParams({ view, mood, sort, ...p })}`;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="page-title">Scanner</h1>
        <p className="page-sub">Every stock we have prices for, ranked by MktLens Score. Load more by opening any company and pressing “Load prices”.</p>
      </div>
      <div className="card flex flex-wrap gap-x-6 gap-y-2 text-xs">
        {[["Show", VIEWS, "view", view], ["Mood", MOODS, "mood", mood], ["Sort by", SORTS, "sort", sort]].map(([label, opts, k, cur]) => (
          <div key={label as string} className="flex items-center gap-1 flex-wrap">
            <span className="text-muted mr-1">{label as string}</span>
            {(opts as readonly (readonly [string, string])[]).map(([v, l]) => (
              <Link key={v} href={q({ [k as string]: v })} className={`px-2 py-0.5 rounded border ${cur === v ? "border-accent text-accent" : "border-line text-muted hover:text-fg"}`}>{l}</Link>
            ))}
          </div>
        ))}
      </div>
      <div className="card">
        <div className="panel-h"><h2>{list.length} stocks</h2></div>
        {list.length ? <ScoreTable rows={list} rank /> : <p className="text-sm text-muted">Nothing here yet. Stocks appear once they have 30+ days of prices.</p>}
      </div>
      <div className="card"><ScoreHowTo /></div>
    </div>
  );
}
