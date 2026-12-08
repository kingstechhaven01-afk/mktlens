"use client";
import { useActionState } from "react";
import type { ActionResult } from "@/app/actions";

type Act = (prev: ActionResult | null, form: FormData) => Promise<ActionResult>;

export function ActionForm({ action, children, submit, className }: {
  action: Act; children?: React.ReactNode; submit: string; className?: string;
}) {
  const [state, run, pending] = useActionState(action, null);
  return (
    <form action={run} className={className}>
      {children}
      <div className="flex items-center gap-3 mt-3">
        <button className="btn" disabled={pending}>{pending ? "Working…" : submit}</button>
        {state && <span className={`text-sm ${state.ok ? "text-up" : "text-warn"}`}>{state.message}</span>}
      </div>
    </form>
  );
}

export function ActionButton({ action, label }: { action: () => Promise<ActionResult>; label: string }) {
  const [state, run, pending] = useActionState(async () => action(), null);
  return (
    <form action={run} className="flex items-center gap-3">
      <button className="btn-ghost" disabled={pending}>{pending ? "Working…" : label}</button>
      {state && <span className={`text-sm ${state.ok ? "text-up" : "text-warn"}`}>{state.message}</span>}
    </form>
  );
}
