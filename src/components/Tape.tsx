import Link from "next/link";
import { connection } from "next/server";
import { isAuthed } from "@/lib/auth";
import { getBoard } from "@/lib/board";

/** Scrolling strip: the 30 most-traded NGX stocks, latest close and day change. */
export async function Tape() {
  await connection();
  if (!(await isAuthed())) return null;
  const b = await getBoard().catch(() => null);
  if (!b?.rows.length) return <div className="text-xs text-muted px-4 py-1.5">NGX tape appears after the first data update.</div>;
  const top = [...b.rows].filter((r) => r.day === b.asOf).sort((x, y) => y.v20 - x.v20).slice(0, 30);
  const items = [...top, ...top];
  return (
    <div className="overflow-hidden whitespace-nowrap text-xs py-1.5" aria-label="NGX ticker tape">
      <div className="tape inline-flex gap-7 pl-4">
        {items.map((m, i) => (
          <Link prefetch={false} key={i} href={`/stocks/${m.t}`} className="inline-flex gap-2 num" aria-hidden={i >= top.length} tabIndex={i >= top.length ? -1 : undefined}>
            <span className="text-fg font-semibold">{m.t}</span>
            <span className="text-muted">{m.last.toLocaleString("en-NG", { maximumFractionDigits: 2 })}</span>
            <span className={(m.d1 ?? 0) > 0 ? "text-up" : (m.d1 ?? 0) < 0 ? "text-down" : "text-muted"}>{m.d1 == null ? "" : `${m.d1 > 0 ? "▲" : m.d1 < 0 ? "▼" : "■"} ${Math.abs(m.d1).toFixed(2)}%`}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
