"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Orb, type OrbState } from "./Orb";
import { Rich, speakable } from "./Rich";

type Msg = { role: "user" | "assistant"; content: string };
const STORE = "mktlens-assistant-v1";

// Minimal typing for the browser speech API (not in TS's DOM lib everywhere).
type Recog = { lang: string; interimResults: boolean; continuous: boolean; start(): void; stop(): void; abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null };

function greeting() {
  const h = Number(new Date().toLocaleString("en-GB", { hour: "numeric", hour12: false, timeZone: "Africa/Lagos" }));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

const QUICK = [
  ["Brief me", "Give me my market briefing: how my holdings and watchlist are doing, their MktLens Scores, the biggest moves, any alerts, and news on my stocks. Keep it short."],
  ["This page", "Explain what I'm looking at on this page and what stands out."],
  ["Teach me", "Teach me one investing idea I should know as a beginner, with a simple Nigerian example."],
  ["Risks", "What are the main risks in my portfolio right now?"],
] as const;

export function AssistantCore({ compact = false, initial = "" }: { compact?: boolean; initial?: string }) {
  const path = usePathname();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState(initial);
  const [state, setState] = useState<OrbState>("idle");
  const [voiceOut, setVoiceOut] = useState(false);
  const [canListen, setCanListen] = useState(false);
  const [heard, setHeard] = useState("");
  const recog = useRef<Recog | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const busy = state === "thinking";

  // Restore the conversation and voice setting from this device (browser-only, so after mount).
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem(STORE) ?? "{}");
      if (Array.isArray(s.msgs)) setMsgs(s.msgs.slice(-30));
      if (typeof s.voiceOut === "boolean") setVoiceOut(s.voiceOut);
    } catch {}
    const w = window as unknown as { SpeechRecognition?: new () => Recog; webkitSpeechRecognition?: new () => Recog };
    setCanListen(!!(w.SpeechRecognition || w.webkitSpeechRecognition));
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */
  useEffect(() => { try { localStorage.setItem(STORE, JSON.stringify({ msgs: msgs.slice(-30), voiceOut })); } catch {} }, [msgs, voiceOut]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [msgs]);

  const speak = useCallback((text: string) => {
    if (!voiceOut || typeof speechSynthesis === "undefined") return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(speakable(text).slice(0, 1200));
    const voices = speechSynthesis.getVoices();
    const pick = ["Google UK English Male", "Daniel", "Microsoft Ryan Online (Natural) - English (United Kingdom)", "Arthur"]
      .map((n) => voices.find((v) => v.name.startsWith(n))).find(Boolean) ?? voices.find((v) => v.lang === "en-GB") ?? voices.find((v) => v.lang.startsWith("en"));
    if (pick) u.voice = pick;
    u.rate = 1.03; u.pitch = 0.95;
    u.onstart = () => setState("speaking");
    u.onend = u.onerror = () => setState("idle");
    speechSynthesis.speak(u);
  }, [voiceOut]);

  const send = useCallback(async (text: string) => {
    if (!text.trim() || busy) return;
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    const next: Msg[] = [...msgs, { role: "user", content: text.trim() }];
    setMsgs([...next, { role: "assistant", content: "" }]);
    setInput(""); setHeard(""); setState("thinking");
    let acc = "";
    try {
      const res = await fetch("/api/assistant", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: next, page: path }) });
      if (!res.ok || !res.body) { acc = await res.text(); setMsgs([...next, { role: "assistant", content: acc }]); return; }
      const reader = res.body.getReader(); const dec = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        acc += dec.decode(value, { stream: true });
        setMsgs([...next, { role: "assistant", content: acc }]);
      }
    } catch {
      acc = "I lost the connection. Please try again.";
      setMsgs([...next, { role: "assistant", content: acc }]);
    } finally {
      setState("idle");
      if (acc) speak(acc);
    }
  }, [busy, msgs, path, speak]);

  // Ask straight away when opened with a question (e.g. "Ask about MTNN").
  const asked = useRef(false);
  useEffect(() => { if (initial && !asked.current) { asked.current = true; send(initial); } }, [initial, send]);

  function listen() {
    if (state === "listening") { recog.current?.stop(); return; }
    const w = window as unknown as { SpeechRecognition?: new () => Recog; webkitSpeechRecognition?: new () => Recog };
    const R = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!R) return;
    if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
    const r = new R();
    r.lang = "en-NG"; r.interimResults = true; r.continuous = false;
    let finalText = "";
    r.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) finalText += res[0].transcript; else interim += res[0].transcript;
      }
      setHeard(finalText + interim);
    };
    r.onerror = (e) => { setHeard(e.error === "not-allowed" ? "Microphone blocked. Allow it in your browser settings." : ""); setState("idle"); };
    r.onend = () => { setState((s) => (s === "listening" ? "idle" : s)); if (finalText.trim()) send(finalText); };
    recog.current = r;
    setState("listening"); setHeard("");
    r.start();
    if (!voiceOut) setVoiceOut(true); // talking to it implies wanting spoken replies
  }

  const status = state === "listening" ? "Listening…" : state === "thinking" ? "Working on it…" : state === "speaking" ? "Speaking…" : "Online";

  return (
    <div className={`hud-panel rounded-lg flex flex-col ${compact ? "h-full" : "min-h-[70vh]"}`}>
      <div className="flex items-center gap-3 px-4 py-3 border-b border-hud/20">
        <Orb state={state} size={compact ? 40 : 56} />
        <div className="flex-1 min-w-0">
          <div className="hud-label">MktLens Assistant</div>
          <div className="text-sm"><span className={`inline-block w-1.5 h-1.5 rounded-full mr-1.5 align-middle ${state === "idle" ? "bg-up" : "bg-hud animate-pulse"}`} />{status}</div>
        </div>
        <button onClick={() => { setVoiceOut((v) => !v); if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel(); }}
          className={`btn-ghost text-xs ${voiceOut ? "border-hud text-hud" : ""}`} title="Speak replies out loud">{voiceOut ? "🔊 Voice on" : "🔈 Voice off"}</button>
        {msgs.length > 0 && <button onClick={() => { setMsgs([]); if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel(); }} className="btn-ghost text-xs" title="Start a new conversation">New</button>}
      </div>

      <div className={`flex-1 overflow-y-auto px-4 py-4 space-y-4 hud-grid ${compact ? "" : "max-h-[60vh]"}`}>
        {msgs.length === 0 && (
          <div className="flex flex-col items-center text-center gap-4 py-6">
            {!compact && <Orb state={state} size={140} />}
            <div>
              <div className="text-lg">{greeting()}. What would you like to look into?</div>
              <p className="text-sm text-muted mt-1">I know your holdings, watchlist, scores and news. {canListen ? "Tap the mic and talk, or type." : "Type your question."}</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              {QUICK.map(([label, q]) => <button key={label} onClick={() => send(q)} className="btn-ghost text-xs hover:border-hud">{label}</button>)}
            </div>
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={m.role === "user" ? "flex justify-end" : "flex gap-2"}>
            {m.role === "assistant" && <span className="hud-label pt-1 shrink-0">ML›</span>}
            <div className={`text-sm leading-relaxed max-w-[88%] ${m.role === "user" ? "bg-hud/10 border border-hud/30 rounded-lg px-3 py-2" : ""}`}>
              {m.content ? (m.role === "assistant" ? <Rich text={m.content} /> : m.content) : <span className="text-hud animate-pulse">Analysing…</span>}
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>

      {heard && <div className="px-4 py-1 text-xs text-hud border-t border-hud/20 truncate">“{heard}”</div>}
      <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex gap-2 p-3 border-t border-hud/20">
        {canListen && (
          <button type="button" onClick={listen} aria-label={state === "listening" ? "Stop listening" : "Talk"}
            className={`shrink-0 w-10 h-10 rounded-full border grid place-items-center ${state === "listening" ? "border-hud bg-hud/20 text-hud animate-pulse" : "border-line hover:border-hud"}`}>🎙</button>
        )}
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={state === "listening" ? "Listening…" : "Ask anything about markets or your stocks…"} className="input" />
        <button className="btn !bg-hud" disabled={busy}>Send</button>
      </form>
    </div>
  );
}
