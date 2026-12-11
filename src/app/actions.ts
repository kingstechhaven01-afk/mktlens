"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireAuth, hashPw, COOKIE } from "@/lib/auth";
import { findCompany } from "@/lib/companies";
import { runAll, compute } from "@/lib/engine/run";

export type ActionResult = { ok: boolean; message: string };

export async function login(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const pw = process.env.APP_PASSWORD;
  if (!pw || form.get("password") !== pw) return { ok: false, message: "Wrong password" };
  (await cookies()).set(COOKIE, hashPw(pw), { httpOnly: true, sameSite: "lax", secure: true, maxAge: 60 * 60 * 24 * 30 });
  redirect("/");
}

/** Run the full data update now (same as the nightly run). */
export async function runUpdate(): Promise<ActionResult> {
  await requireAuth();
  const r = await runAll();
  revalidatePath("/", "layout");
  const failed = Object.entries(r).filter(([, v]) => v == null).map(([k]) => k);
  return { ok: failed.length === 0, message: failed.length ? `Done, but these steps failed: ${failed.join(", ")}. See the list below.` : "Everything updated." };
}

export async function recompute(): Promise<ActionResult> {
  await requireAuth();
  const r = await compute(await getDb());
  revalidatePath("/", "layout");
  return { ok: true, message: r.message };
}

export async function addWatch(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  await requireAuth();
  const c = await findCompany(String(form.get("ticker") ?? ""));
  if (!c) return { ok: false, message: "Ticker not found. Use the NGX symbol, e.g. MTNN." };
  const db = await getDb();
  await db.insert(schema.watchlist).values({ companyId: c.id, reason: String(form.get("reason") || "") || null }).onConflictDoNothing();
  revalidatePath("/", "layout");
  return { ok: true, message: `Watching ${c.ticker}. You'll get alerts on its filings, news, big moves and score changes.` };
}

export async function removeWatch(form: FormData) {
  await requireAuth();
  const db = await getDb();
  await db.delete(schema.watchlist).where(and(eq(schema.watchlist.owner, "me"), eq(schema.watchlist.companyId, Number(form.get("companyId")))));
  revalidatePath("/", "layout");
}

/** Add an official fact (MPR, inflation...) with its source. */
export async function addFact(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  await requireAuth();
  const key = String(form.get("key") ?? ""), src = String(form.get("sourceUrl") ?? ""), asOf = String(form.get("asOf") ?? "");
  if (!key || !/^https?:\/\//.test(src) || !/^\d{4}-\d{2}-\d{2}$/.test(asOf)) return { ok: false, message: "Pick a figure, a date and a source link." };
  const v = Number(form.get("value"));
  const db = await getDb();
  await db.insert(schema.macroFacts).values({ key, value: Number.isFinite(v) ? v : null, asOf, sourceUrl: src, note: String(form.get("note") || "") || null })
    .onConflictDoUpdate({ target: [schema.macroFacts.key, schema.macroFacts.asOf], set: { value: Number.isFinite(v) ? v : null, sourceUrl: src } });
  revalidatePath("/", "layout");
  return { ok: true, message: "Saved." };
}

/** Add a calendar event with its source. */
export async function addEvent(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  await requireAuth();
  const day = String(form.get("day") ?? ""), title = String(form.get("title") ?? "").trim(), src = String(form.get("sourceUrl") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !title) return { ok: false, message: "Add a date and a title." };
  const c = form.get("ticker") ? await findCompany(String(form.get("ticker"))) : undefined;
  const db = await getDb();
  await db.insert(schema.events).values({ day, title, kind: String(form.get("kind") || "other"), importance: Number(form.get("importance") || 2), companyId: c?.id ?? null, sourceUrl: src || null, ref: `manual-${day}-${title.slice(0, 60)}` }).onConflictDoNothing();
  revalidatePath("/", "layout");
  return { ok: true, message: "Added to the calendar." };
}

/** Add a sourced company connection (owner, subsidiary, supplier, customer, partner). */
export async function addConnection(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  await requireAuth();
  const a = await findCompany(String(form.get("from") ?? "")), toName = String(form.get("to") ?? "").trim();
  const src = String(form.get("sourceUrl") ?? "");
  if (!a || !toName || !/^https?:\/\//.test(src)) return { ok: false, message: "Need a listed stock, the other company and a source link." };
  const b = await findCompany(toName);
  const db = await getDb();
  await db.insert(schema.relationships).values({ fromName: a.name, fromCompanyId: a.id, toName: b?.name ?? toName, toCompanyId: b?.id ?? null, kind: String(form.get("kind") || "partner"), detail: String(form.get("detail") || "") || null, sourceUrl: src, verified: true });
  revalidatePath("/", "layout");
  return { ok: true, message: "Connection saved." };
}
