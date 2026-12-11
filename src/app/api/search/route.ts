import { NextResponse, type NextRequest } from "next/server";
import { searchAll } from "@/lib/search";

export async function GET(req: NextRequest) {
  const r = await searchAll(req.nextUrl.searchParams.get("q") ?? "", { quick: true });
  if (!r) return NextResponse.json({ items: [] });
  const items = [
    ...r.stocks.map((s) => ({ kind: "Stock", label: `${s.ticker} · ${s.name}`, sub: s.row ? `₦${s.row.last} · ${s.row.d1 == null ? "" : (s.row.d1 >= 0 ? "+" : "") + s.row.d1.toFixed(2) + "%"}` : s.sector ?? "", href: `/stocks/${encodeURIComponent(s.ticker)}` })),
    ...r.topics.map((t) => ({ kind: "Policy", label: t.label, sub: `Hits ${t.sectors.join(", ") || "all stocks"}`, href: `/signals?topic=${t.key}` })),
    ...r.sectors.map((s) => ({ kind: "Sector", label: s.label, sub: s.stats ? `${s.stats.count} stocks` : "", href: `/stocks?list=1&sector=${encodeURIComponent(s.stats?.sector ?? s.key)}` })),
    ...r.filings.map((f) => ({ kind: "Filing", label: f.title, sub: `${f.symbol ?? f.companyName ?? ""} · ${f.publishedAt.toISOString().slice(0, 10)}`, href: f.symbol ? `/stocks/${encodeURIComponent(f.symbol)}` : f.url })),
    ...r.news.map((n) => ({ kind: "News", label: n.title, sub: n.sourceName, href: n.url })),
  ].slice(0, 14);
  return NextResponse.json({ items }, { headers: { "cache-control": "private, max-age=30" } });
}
