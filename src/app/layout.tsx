import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import "./globals.css";

const sans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "MktLens",
  description: "Personal market research terminal: NGX first, then US.",
  manifest: "/manifest.webmanifest",
};
export const viewport: Viewport = { themeColor: "#0b1220" };

const nav = [
  ["/", "Overview"], ["/portfolio", "Portfolio"], ["/watchlist", "Watchlist"],
  ["/companies", "Companies"], ["/news", "News"], ["/learn", "Learn"], ["/assistant", "Ask MktLens"],
] as const;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <header className="border-b border-line bg-panel/80 backdrop-blur sticky top-0 z-10">
          <div className="mx-auto max-w-6xl px-4 py-3 flex flex-wrap items-center gap-x-6 gap-y-2">
            <Link href="/" className="font-semibold tracking-tight text-lg">
              Mkt<span className="text-accent">Lens</span>
            </Link>
            <nav className="flex flex-wrap gap-1 text-sm">
              {nav.map(([href, label]) => (
                <Link key={href} href={href} className="px-3 py-1.5 rounded-md text-muted hover:text-fg hover:bg-line/60">
                  {label}
                </Link>
              ))}
            </nav>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl px-4 py-6 flex-1">
          <Suspense fallback={<p className="text-muted text-sm">Loading…</p>}>{children}</Suspense>
        </main>
        <footer className="mx-auto max-w-6xl px-4 py-6 text-xs text-muted">
          Research support only, not financial advice. Prices may be delayed or incomplete; every figure shows its source.
        </footer>
      </body>
    </html>
  );
}
