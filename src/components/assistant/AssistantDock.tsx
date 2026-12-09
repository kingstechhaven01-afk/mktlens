"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Orb } from "./Orb";
import { AssistantCore } from "./AssistantCore";

/** Floating assistant on every page. Ctrl/Cmd + J opens it. */
export function AssistantDock() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "j") { e.preventDefault(); setOpen((o) => !o); }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);
  if (path === "/login" || path.startsWith("/assistant")) return null;
  return (
    <>
      {open && (
        <div className="fixed z-40 inset-x-2 bottom-2 top-16 sm:inset-auto sm:right-4 sm:bottom-24 sm:w-[420px] sm:h-[600px]">
          <AssistantCore compact />
        </div>
      )}
      <button onClick={() => setOpen((o) => !o)} aria-label={open ? "Close assistant" : "Open assistant (Ctrl+J)"} title="Assistant (Ctrl+J)"
        className={`fixed z-50 right-4 bottom-4 rounded-full bg-black/80 border border-hud/40 p-1.5 shadow-[0_0_30px_-5px_var(--hud)] ${open ? "hidden sm:block" : ""}`}>
        <Orb size={52} />
      </button>
    </>
  );
}
