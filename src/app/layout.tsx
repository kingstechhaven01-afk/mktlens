import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { SideNav, MobileNav } from "@/components/Nav";
import { Tape } from "@/components/Tape";
import { AssistantDock } from "@/components/assistant/AssistantDock";
import "./globals.css";

const sans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "MktLens",
  description: "Personal market research terminal: NGX and US stocks.",
  manifest: "/manifest.webmanifest",
};
export const viewport: Viewport = { themeColor: "#050608" };

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
      <span className="grid place-items-center w-6 h-6 rounded bg-accent text-black text-xs font-bold">ML</span>
      <span>Mkt<span className="text-accent">Lens</span></span>
    </Link>
  );
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} h-full antialiased`}>
      <body className="min-h-full flex">
        <aside className="hidden lg:flex flex-col w-52 shrink-0 border-r border-line bg-panel sticky top-0 h-screen py-4 gap-6">
          <div className="px-4"><Logo /></div>
          <Suspense><SideNav /></Suspense>
          <p className="mt-auto px-4 text-[0.65rem] leading-relaxed text-muted">Research support only, not financial advice. Prices may be delayed; every figure shows its source.</p>
        </aside>
        <div className="flex-1 min-w-0 flex flex-col">
          <header className="sticky top-0 z-10 bg-bg/90 backdrop-blur border-b border-line">
            <div className="flex items-center gap-3 px-4 py-2">
              <div className="lg:hidden"><Logo /></div>
              <form action="/companies" className="flex-1 max-w-md ml-auto lg:ml-0">
                <input name="q" placeholder="Search any NGX or US company, e.g. MTNN, Dangote, AAPL" className="input py-1.5" aria-label="Search companies" />
              </form>
              <span className="hidden md:inline text-[0.7rem] text-muted num">NGX · US</span>
            </div>
            <Suspense><MobileNav /></Suspense>
            <div className="border-t border-line bg-panel"><Suspense fallback={<div className="h-7" />}><Tape /></Suspense></div>
          </header>
          <main className="w-full max-w-7xl mx-auto px-4 py-5 flex-1">
            <Suspense fallback={<p className="text-muted text-sm">Loading…</p>}>{children}</Suspense>
          </main>
          <Suspense><AssistantDock /></Suspense>
          <footer className="lg:hidden px-4 py-4 text-xs text-muted">Research support only, not financial advice.</footer>
        </div>
      </body>
    </html>
  );
}
