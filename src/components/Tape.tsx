import Link from "next/link";
import { connection } from "next/server";
import { getDb, schema } from "@/db";
import { isAuthed } from "@/lib/auth";
import { lastMoves } from "@/lib/score";
import { companyPath } from "@/lib/companies";

/** Scrolling strip of the latest close and day change for holdings and watchlist. */
export async function Tape() {
  await connection();
  if (!(await isAuthed())) return null;
  let moves: Awaited<ReturnType<typeof lastMoves>> = [];
  try {
    const db = await getDb();
    const held = await db.selectDistinct({ id: schema.transactions.companyId }).from(schema.transactions);
    const watched = await db.selectDistinct({ id: schema.watchlist.companyId }).from(schema.watchlist);
    moves = await lastMoves([...new Set([...held, ...watched].map((r) => r.id))]);
  } catch { return null; }
  if (!moves.length) return <div className="text-xs text-muted px-4 py-1.5">Ticker tape: add holdings or watchlist stocks and load their prices to see them here.</div>;
  const items = [...moves, ...moves];
  return (
    <div className="overflow-hidden whitespace-nowrap text-xs py-1.5" aria-label="Ticker tape">
      <div className="tape inline-flex gap-8 pl-4">
        {items.map((m, i) => (
          <Link key={i} href={companyPath(m)} className="inline-flex gap-2 num" aria-hidden={i >= moves.length}>
            <span className="text-fg font-semibold">{m.ticker}</span>
            <span className="text-muted">{m.last.toLocaleString("en-NG", { maximumFractionDigits: 2 })}</span>
            <span className={(m.chg ?? 0) >= 0 ? "text-up" : "text-down"}>{m.chg == null ? "" : `${m.chg >= 0 ? "▲" : "▼"} ${Math.abs(m.chg).toFixed(2)}%`}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
