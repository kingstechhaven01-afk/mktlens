import "server-only";
import { cookies } from "next/headers";
import { createHash } from "node:crypto";

// Simple shared-password gate for personal use (PEACE + a few friends).
// If APP_PASSWORD is not set (running on your own computer), the app is open.
export const COOKIE = "mk_auth";
export const hashPw = (pw: string) => createHash("sha256").update(`mktlens:${pw}`).digest("hex");

export async function isAuthed() {
  const pw = process.env.APP_PASSWORD;
  if (!pw) return true;
  return (await cookies()).get(COOKIE)?.value === hashPw(pw);
}

export async function requireAuth() {
  if (!(await isAuthed())) throw new Error("Not signed in");
}
