"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

type Item = { kind: string; label: string; sub: string; href: string };

/** Header search: instant results for stocks, policy topics, sectors, filings and news. Press / to focus. */
export function SearchBox() {
  const router = useRouter();
  const [q, setQ] = useState(""), [items, setItems] = useState<Item[]>([]), [open, setOpen] = useState(false), [sel, setSel] = useState(0);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName)) { e.preventDefault(); ref.current?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); };
  }, []);
  useEffect(() => {
    const term = q.trim();
    if (!term) return;
    const ctl = new AbortController();
    const id = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal: ctl.signal }).then((r) => r.json()).then((d) => { setItems(d.items ?? []); setSel(0); }).catch(() => {});
    }, 140);
    return () => { clearTimeout(id); ctl.abort(); };
  }, [q]);
  const go = (href: string) => {
    setOpen(false); setQ(""); ref.current?.blur();
    if (href.startsWith("http")) window.open(href, "_blank", "noopener"); else router.push(href);
  };
  const submit = () => { const term = q.trim(); if (!term) return; if (items[sel] && open) go(items[sel].href); else go(`/search?q=${encodeURIComponent(term)}`); };
  return (
    <div className="relative flex-1 max-w-xl ml-auto lg:ml-0">
      <input ref={ref} value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(s + 1, items.length)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
          else if (e.key === "Enter") { e.preventDefault(); submit(); }
          else if (e.key === "Escape") { setOpen(false); ref.current?.blur(); }
        }}
        placeholder="Search everything: MTNN, Dangote, interest rates, dividend, oil…  ( / )" className="input py-1.5" aria-label="Search everything" />
      {open && q.trim() && (
        <div className="absolute left-0 right-0 mt-1 card !p-1 z-30 max-h-[70vh] overflow-y-auto shadow-xl">
          {items.map((it, i) => (
            <button key={i} type="button" onMouseDown={(e) => { e.preventDefault(); go(it.href); }} onMouseEnter={() => setSel(i)}
              className={`w-full text-left px-2 py-1.5 rounded flex gap-2 items-baseline ${i === sel ? "bg-line" : ""}`}>
              <span className="text-[0.65rem] uppercase tracking-wide text-muted w-12 shrink-0">{it.kind}</span>
              <span className="min-w-0"><span className="block truncate text-sm">{it.label}</span>{it.sub && <span className="block truncate text-xs text-muted">{it.sub}</span>}</span>
            </button>))}
          <button type="button" onMouseDown={(e) => { e.preventDefault(); go(`/search?q=${encodeURIComponent(q.trim())}`); }}
            className={`w-full text-left px-2 py-1.5 rounded text-sm text-accent ${sel === items.length ? "bg-line" : ""}`}>See everything for “{q.trim()}” →</button>
        </div>)}
    </div>
  );
}
