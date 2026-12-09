import Link from "next/link";
import type { ScoreRow } from "@/lib/score";
import { companyPath, exchangeName } from "@/lib/companies";
import { pct } from "@/lib/num";
import { ScoreBadge, ScoreMeter } from "./Score";
import { Sparkline } from "./Sparkline";

const c = (v: number | null) => (v == null ? "text-muted" : v >= 0 ? "text-up" : "text-down");

export function ScoreTable({ rows, rank, compact }: { rows: ScoreRow[]; rank?: boolean; compact?: boolean }) {
  return (
    <div className="overflow-x-auto">
      <table className="tbl">
        <thead><tr>
          {rank && <th>#</th>}<th>Stock</th><th>Score</th><th className="w-28 hidden sm:table-cell"></th><th className="text-right">Last</th><th className="text-right">Day</th>
          {!compact && <><th className="text-right">1M</th><th className="text-right">3M</th><th className="hidden md:table-cell">60 days</th></>}
        </tr></thead>
        <tbody>{rows.map((r, i) => (
          <tr key={r.companyId}>
            {rank && <td className="num text-muted">{i + 1}</td>}
            <td className="max-w-56"><Link href={companyPath(r)} className="text-accent font-semibold">{r.ticker}</Link> <span className="chip text-muted ml-1">{exchangeName(r.exchange)}</span><div className="text-xs text-muted truncate">{r.name}</div></td>
            <td><ScoreBadge score={r.score} label={r.label} /></td>
            <td className="hidden sm:table-cell"><ScoreMeter score={r.score} /></td>
            <td className="num text-right">{r.currency === "USD" ? "$" : "₦"}{r.last.toLocaleString("en-NG", { maximumFractionDigits: 2 })}<div className="text-[0.65rem] text-muted">{r.lastDay}</div></td>
            <td className={`num text-right ${c(r.dayChg)}`}>{pct(r.dayChg)}</td>
            {!compact && <>
              <td className={`num text-right ${c(r.m1)}`}>{pct(r.m1)}</td>
              <td className={`num text-right ${c(r.m3)}`}>{pct(r.m3)}</td>
              <td className="hidden md:table-cell w-32"><Sparkline values={r.closes} width={120} height={28} className="w-28 h-7" /></td>
            </>}
          </tr>))}
        </tbody>
      </table>
    </div>
  );
}

export function ScoreHowTo() {
  return (
    <div className="text-xs text-muted space-y-1">
      <p><b className="text-fg">MktLens Score</b> (0-100) sums up how a stock&apos;s price has behaved, using only the daily prices shown on its page: <b>Trend</b> 35% (price vs its 20- and 50-day averages), <b>Momentum</b> 30% (1- and 3-month returns), <b>Buying pressure</b> 20% (share of volume on up days) and <b>Near 1-year high</b> 15%.</p>
      <p><span className="text-up">60 and above = Bullish</span>, <span className="text-down">40 and below = Bearish</span>, in between = Neutral. A stock needs at least 30 days of prices to be scored. It describes the past, it doesn&apos;t predict the future, and it isn&apos;t a buy or sell signal.</p>
    </div>
  );
}
