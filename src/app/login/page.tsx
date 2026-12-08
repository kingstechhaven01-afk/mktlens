"use client";
import { useActionState } from "react";
import { login } from "../actions";

export default function Login() {
  const [state, run, pending] = useActionState(login, null);
  return (
    <form action={run} className="card max-w-sm mx-auto mt-16 space-y-3">
      <h1 className="text-xl font-semibold">Mkt<span className="text-accent">Lens</span></h1>
      <input type="password" name="password" placeholder="Password" className="input" autoFocus />
      <button className="btn w-full" disabled={pending}>Sign in</button>
      {state && !state.ok && <p className="text-sm text-warn">{state.message}</p>}
    </form>
  );
}
