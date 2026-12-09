import { NextResponse, type NextRequest } from "next/server";

// Optimistic check only; every server action also calls requireAuth().
export async function proxy(request: NextRequest) {
  const pw = process.env.APP_PASSWORD;
  if (!pw) return NextResponse.next();
  const data = new TextEncoder().encode(`mktlens:${pw}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  const expected = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (request.cookies.get("mk_auth")?.value === expected) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = { matcher: ["/((?!login|_next|favicon.ico|manifest.webmanifest|api/cron|api/health).*)"] };
