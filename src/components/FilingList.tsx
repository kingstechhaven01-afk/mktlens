import Link from "next/link";

type F = { id: number; symbol: string | null; companyName: string | null; type: string; category: string; tone: string; title: string; url: string; publishedAt: Date };
const CAT: Record<string, string> = { results: "Results", forecast: "Earnings forecast", dividend: "Dividend / action", insider: "Director dealing", board: "Board meeting", agm: "AGM", capital: "Capital raise", regulatory: "Regulatory", management: "Management", other: "Filing" };
const T: Record<string, string> = { positive: "text-up", negative: "text-down", neutral: "text-muted" };

export function FilingList({ items, hideTicker }: { items: F[]; hideTicker?: boolean }) {
  if (!items.length) return <p className="text-sm text-muted">No NGX filings yet.</p>;
  return (
    <ul className="divide-y divide-line">
      {items.map((f) => (
        <li key={f.id} className="py-2 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="chip text-up border-up/50">Official · NGX</span>
            <span className={`chip ${T[f.tone]}`}>{CAT[f.category] ?? f.type}</span>
            {!hideTicker && f.symbol && <Link prefetch={false} href={`/stocks/${f.symbol}`} className="text-accent font-semibold">{f.symbol}</Link>}
            <span className="text-muted">{f.publishedAt.toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Lagos" })}</span>
          </div>
          <a href={f.url} target="_blank" rel="noopener noreferrer" className="text-sm hover:text-accent">{f.title || f.companyName}</a>
        </li>
      ))}
    </ul>
  );
}
