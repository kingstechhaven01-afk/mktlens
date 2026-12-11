// Squarified treemap layout (Bruls et al.). Returns rectangles in a 0..W x 0..H box.
export type Rect = { x: number; y: number; w: number; h: number };
export function squarify<T>(items: { v: number; d: T }[], W: number, H: number): (Rect & { d: T })[] {
  const total = items.reduce((a, i) => a + i.v, 0);
  if (!total) return [];
  const scale = (W * H) / total;
  const nodes = items.filter((i) => i.v > 0).sort((a, b) => b.v - a.v).map((i) => ({ a: i.v * scale, d: i.d }));
  const out: (Rect & { d: T })[] = [];
  let x = 0, y = 0, w = W, h = H;
  const worst = (row: number[], side: number) => { const s = row.reduce((p, q) => p + q, 0); const mx = Math.max(...row), mn = Math.min(...row); return Math.max((side * side * mx) / (s * s), (s * s) / (side * side * mn)); };
  let row: typeof nodes = [];
  const flush = () => {
    const s = row.reduce((p, q) => p + q.a, 0);
    if (w >= h) { const cw = s / h; let cy = y; for (const r of row) { const ch = r.a / cw; out.push({ x, y: cy, w: cw, h: ch, d: r.d }); cy += ch; } x += cw; w -= cw; }
    else { const ch = s / w; let cx = x; for (const r of row) { const cw = r.a / ch; out.push({ x: cx, y, w: cw, h: ch, d: r.d }); cx += cw; } y += ch; h -= ch; }
    row = [];
  };
  for (const nd of nodes) {
    const side = Math.min(w, h);
    if (!row.length || worst([...row.map((r) => r.a), nd.a], side) <= worst(row.map((r) => r.a), side)) row.push(nd);
    else { flush(); row.push(nd); }
  }
  if (row.length) flush();
  return out;
}
