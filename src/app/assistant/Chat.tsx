"use client";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";

type Msg = { role: "user" | "assistant"; content: string };
const starters = ["Explain P/E ratio like I'm five", "What's the difference between large cap and small cap?", "What is a dividend yield and why does it matter?", "How do interest rate changes by the CBN affect bank stocks?"];

export function Chat() {
  const initial = useSearchParams().get("q") ?? "";
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState(initial);
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => end.current?.scrollIntoView({ behavior: "smooth" }), [msgs]);

  async function send(text: string) {
    if (!text.trim() || busy) return;
    const next: Msg[] = [...msgs, { role: "user", content: text.trim() }];
    setMsgs([...next, { role: "assistant", content: "" }]);
    setInput(""); setBusy(true);
    try {
      const res = await fetch("/api/assistant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: next }) });
      if (!res.ok || !res.body) { setMsgs([...next, { role: "assistant", content: await res.text() }]); return; }
      const reader = res.body.getReader(); const dec = new TextDecoder(); let acc = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += dec.decode(value, { stream: true });
        setMsgs([...next, { role: "assistant", content: acc }]);
      }
    } finally { setBusy(false); }
  }

  return (
    <div className="card space-y-4">
      {msgs.length === 0 && (
        <div className="flex flex-wrap gap-2">{starters.map((s) => <button key={s} onClick={() => send(s)} className="btn-ghost text-sm">{s}</button>)}</div>
      )}
      <div className="space-y-3 max-h-[60vh] overflow-y-auto">
        {msgs.map((m, i) => (
          <div key={i} className={m.role === "user" ? "text-right" : ""}>
            <div className={`inline-block text-left whitespace-pre-wrap rounded-lg px-3 py-2 text-sm max-w-[90%] ${m.role === "user" ? "bg-accent/15" : "bg-bg border border-line"}`}>
              {m.content || (busy ? "Thinking…" : "")}
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>
      <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex gap-2">
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask a question…" className="input" />
        <button className="btn" disabled={busy}>Send</button>
      </form>
    </div>
  );
}
