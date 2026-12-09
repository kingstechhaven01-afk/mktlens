import { Fragment } from "react";

/** Very small markdown: **bold**, [text](url), bare links, bullet lines, headings. */
function inline(text: string, key: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|https?:\/\/[^\s)]+)/g);
  return parts.map((p, i) => {
    const k = `${key}-${i}`;
    if (/^\*\*[^*]+\*\*$/.test(p)) return <b key={k} className="text-fg">{p.slice(2, -2)}</b>;
    const m = p.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
    if (m) return <a key={k} href={m[2]} target="_blank" rel="noopener noreferrer" className="text-hud underline underline-offset-2">{m[1]}</a>;
    if (/^https?:\/\//.test(p)) return <a key={k} href={p} target="_blank" rel="noopener noreferrer" className="text-hud underline underline-offset-2 break-all">{p}</a>;
    return <Fragment key={k}>{p.replace(/(^|\s)_([^_]+)_(?=\s|$)/g, "$1$2")}</Fragment>;
  });
}

export function Rich({ text }: { text: string }) {
  return (
    <div className="space-y-1.5">
      {text.split("\n").map((line, i) => {
        const t = line.trimEnd();
        if (!t.trim()) return <div key={i} className="h-1" />;
        const h = t.match(/^#{1,4}\s+(.*)/);
        if (h) return <div key={i} className="hud-label pt-1">{h[1]}</div>;
        const b = t.match(/^\s*[-*•]\s+(.*)/);
        if (b) return <div key={i} className="flex gap-2"><span className="text-hud">▸</span><span>{inline(b[1], String(i))}</span></div>;
        return <p key={i}>{inline(t, String(i))}</p>;
      })}
    </div>
  );
}

/** Plain text for the voice: no links, symbols or markdown. */
export function speakable(text: string) {
  return text
    .replace(/_\(searching the web…\)_/g, "")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[#*_>`|]/g, "")
    .replace(/₦/g, " naira ")
    .replace(/\s+/g, " ")
    .trim();
}
