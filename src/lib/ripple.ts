import type { Board } from "./board";
import type { Links } from "./engine/compute";

export type MayMove = { id: number; t: string; sec: string | null; d1: number | null; dir: 1 | -1; strength: number; from: { t: string; d1: number; r: number }[] };

/**
 * Stocks that may move next session: over the last year they tended to move the day AFTER certain "leader"
 * stocks, and those leaders made a big move on the latest day. A pattern, not a promise.
 */
export function mayMoveNext(b: Board, links: Record<string, Links>, minMove = 3): MayMove[] {
  const byId = new Map(b.rows.map((r) => [r.id, r]));
  const out: MayMove[] = [];
  for (const r of b.rows) {
    const l = links[r.id]; if (!l?.leaders.length) continue;
    const from = l.leaders.map((x) => ({ x, lr: byId.get(x.id) }))
      .filter(({ lr }) => lr && lr.day === b.asOf && lr.d1 != null && Math.abs(lr.d1) >= minMove)
      .map(({ x, lr }) => ({ t: lr!.t, d1: lr!.d1!, r: x.r }));
    if (!from.length) continue;
    const s = from.reduce((a, f) => a + f.r * f.d1, 0);
    if (Math.abs(s) < 0.5) continue;
    out.push({ id: r.id, t: r.t, sec: r.sec, d1: r.d1, dir: s > 0 ? 1 : -1, strength: Math.round(Math.abs(s) * 100) / 100, from: from.sort((a, c) => c.r - a.r) });
  }
  return out.sort((a, c) => c.strength - a.strength);
}
