"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export const NAV: { group: string; items: [string, string, string][] }[] = [
  { group: "Board", items: [["/", "Overview", "▦"], ["/scanner", "Trade scanner", "≡"], ["/market", "Market map", "▩"], ["/signals", "Early signals", "⚑"]] },
  { group: "Stocks", items: [["/stocks", "All stocks", "▤"], ["/connections", "Connections", "⟡"], ["/watchlist", "Watchlist", "☆"]] },
  { group: "Information", items: [["/news", "News & policy", "◉"], ["/filings", "NGX filings", "▣"], ["/calendar", "Calendar", "◷"]] },
  { group: "Macro", items: [["/rates", "CBN rates", "%"], ["/macro", "Oil & naira", "◈"]] },
  { group: "Tools", items: [["/tools", "Calculators", "∑"], ["/learn", "Learn", "?"], ["/data", "Data status", "◌"]] },
];

const active = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));

export function SideNav() {
  const path = usePathname();
  return (
    <nav className="space-y-5 text-sm">
      {NAV.map((g) => (
        <div key={g.group}>
          <div className="px-3 mb-1 text-[0.65rem] uppercase tracking-widest text-muted/70">{g.group}</div>
          {g.items.map(([href, label, icon]) => (
            <Link prefetch={false} key={href} href={href}
              className={`flex items-center gap-2.5 px-3 py-1.5 rounded border-l-2 ${active(path, href) ? "border-accent bg-panel2 text-fg" : "border-transparent text-muted hover:text-fg hover:bg-panel2"}`}>
              <span className="w-4 text-center text-xs opacity-80" aria-hidden>{icon}</span>{label}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}

export function MobileNav() {
  const path = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto text-xs px-3 pb-2 lg:hidden">
      {NAV.flatMap((g) => g.items).map(([href, label]) => (
        <Link prefetch={false} key={href} href={href} className={`whitespace-nowrap px-2.5 py-1 rounded border ${active(path, href) ? "border-accent text-fg" : "border-line text-muted"}`}>{label}</Link>
      ))}
    </nav>
  );
}
