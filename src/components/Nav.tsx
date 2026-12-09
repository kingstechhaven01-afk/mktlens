"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export const NAV: { group: string; items: [string, string, string][] }[] = [
  { group: "Board", items: [["/", "Market board", "▦"], ["/scanner", "Scanner", "≡"], ["/news", "News", "◉"]] },
  { group: "My money", items: [["/portfolio", "Portfolio", "◧"], ["/watchlist", "Watchlist", "☆"]] },
  { group: "Research", items: [["/companies", "Companies", "▤"], ["/assistant", "Ask MktLens", "✦"], ["/learn", "Learn", "?"]] },
  { group: "Tools", items: [["/tools", "Calculators", "∑"]] },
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
            <Link key={href} href={href}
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
        <Link key={href} href={href} className={`whitespace-nowrap px-2.5 py-1 rounded border ${active(path, href) ? "border-accent text-fg" : "border-line text-muted"}`}>{label}</Link>
      ))}
    </nav>
  );
}
