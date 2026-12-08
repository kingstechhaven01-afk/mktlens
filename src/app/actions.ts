"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { and, eq, inArray } from "drizzle-orm";
import Papa from "papaparse";
import { getDb, schema } from "@/db";
import { requireAuth, hashPw, COOKIE } from "@/lib/auth";
import { listSymbols, dailyBars, NGX } from "@/lib/eodhd";

export type ActionResult = { ok: boolean; message: string };

export async function login(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  const pw = process.env.APP_PASSWORD;
  if (!pw || form.get("password") !== pw) return { ok: false, message: "Wrong password" };
  (await cookies()).set(COOKIE, hashPw(pw), { httpOnly: true, sameSite: "lax", secure: true, maxAge: 60 * 60 * 24 * 30 });
  redirect("/");
}

/** Load every NGX listing from EODHD (1 API call). */
export async function importNgxCompanies(): Promise<ActionResult> {
  await requireAuth();
  if (!process.env.EODHD_API_KEY) return { ok: false, message: "Add your free EODHD key first (EODHD_API_KEY)." };
  const db = await getDb();
  const rows = (await listSymbols(NGX)).filter((s) => s.Type === "Common Stock" || s.Type === "Preferred Stock" || s.Type === "ETF");
  for (const s of rows) {
    await db.insert(schema.companies)
      .values({ ticker: s.Code, exchange: NGX, name: s.Name, currency: s.Currency || "NGN", source: "EODHD exchange-symbol-list" })
      .onConflictDoUpdate({ target: [schema.companies.ticker, schema.companies.exchange], set: { name: s.Name, updatedAt: new Date() } });
  }
  revalidatePath("/", "layout");
  return { ok: true, message: `Loaded ${rows.length} NGX listings from EODHD.` };
}

/** Update prices only for stocks we hold or watch, to stay inside the free 20 calls/day. */
export async function syncPrices(): Promise<ActionResult> {
  await requireAuth();
  if (!process.env.EODHD_API_KEY) return { ok: false, message: "Add your free EODHD key first (EODHD_API_KEY)." };
  const db = await getDb();
  const held = await db.selectDistinct({ id: schema.transactions.companyId }).from(schema.transactions);
  const watched = await db.selectDistinct({ id: schema.watchlist.companyId }).from(schema.watchlist);
  const ids = [...new Set([...held, ...watched].map((r) => r.id))];
  if (!ids.length) return { ok: false, message: "Add a holding or a watchlist stock first." };
  const cos = await db.select().from(schema.companies).where(inArray(schema.companies.id, ids));
  const limit = Number(process.env.PRICE_SYNC_MAX ?? 15);
  const from = new Date(Date.now() - 370 * 864e5).toISOString().slice(0, 10);
  let bars = 0; const failed: string[] = [];
  for (const c of cos.slice(0, limit)) {
    try {
      const data = await dailyBars(c.ticker, c.exchange, from);
      for (const b of data) {
        await db.insert(schema.prices).values({
          companyId: c.id, day: b.date, open: String(b.open), high: String(b.high), low: String(b.low),
          close: String(b.close), volume: String(b.volume), source: "EODHD (aggregated)",
        }).onConflictDoUpdate({ target: [schema.prices.companyId, schema.prices.day], set: { close: String(b.close), volume: String(b.volume) } });
        bars++;
      }
    } catch { failed.push(c.ticker); }
  }
  revalidatePath("/", "layout");
  const skipped = cos.length > limit ? ` ${cos.length - limit} skipped to stay within the free daily limit.` : "";
  return { ok: failed.length === 0, message: `Saved ${bars} daily prices for ${cos.length - failed.length} stocks.${failed.length ? ` Failed: ${failed.join(", ")}.` : ""}${skipped}` };
}

async function companyByTicker(ticker: string) {
  const db = await getDb();
  const [c] = await db.select().from(schema.companies).where(eq(schema.companies.ticker, ticker.trim().toUpperCase())).limit(1);
  return c;
}

export async function addTransaction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  await requireAuth();
  const ticker = String(form.get("ticker") ?? "");
  const c = await companyByTicker(ticker);
  if (!c) return { ok: false, message: `${ticker} isn't in the company list. Load NGX companies first, or check the ticker.` };
  const kind = String(form.get("kind"));
  if (!["buy", "sell", "dividend"].includes(kind)) return { ok: false, message: "Pick buy, sell or dividend." };
  const db = await getDb();
  await db.insert(schema.transactions).values({
    companyId: c.id, kind, day: String(form.get("day")),
    quantity: String(Number(form.get("quantity") || 0)), price: String(Number(form.get("price") || 0)),
    fees: String(Number(form.get("fees") || 0)), broker: String(form.get("broker") || "") || null,
    note: String(form.get("note") || "") || null,
  });
  revalidatePath("/", "layout");
  return { ok: true, message: `Saved ${kind} of ${c.ticker}.` };
}

export async function deleteTransaction(form: FormData) {
  await requireAuth();
  const db = await getDb();
  await db.delete(schema.transactions).where(eq(schema.transactions.id, Number(form.get("id"))));
  revalidatePath("/", "layout");
}

/** CSV columns: date,ticker,type,quantity,price,fees,broker  (type = buy|sell|dividend) */
export async function importTransactionsCsv(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  await requireAuth();
  const file = form.get("file");
  if (!(file instanceof File) || !file.size) return { ok: false, message: "Choose a CSV file." };
  const parsed = Papa.parse<Record<string, string>>(await file.text(), { header: true, skipEmptyLines: true, transformHeader: (h) => h.trim().toLowerCase() });
  const db = await getDb();
  let saved = 0; const problems: string[] = [];
  for (const [i, r] of parsed.data.entries()) {
    const c = await companyByTicker(r.ticker ?? "");
    const kind = (r.type ?? "").trim().toLowerCase();
    if (!c || !["buy", "sell", "dividend"].includes(kind) || !r.date) { problems.push(`row ${i + 2}`); continue; }
    await db.insert(schema.transactions).values({
      companyId: c.id, kind, day: r.date.trim(), quantity: String(Number(r.quantity || 0)),
      price: String(Number(r.price || 0)), fees: String(Number(r.fees || 0)), broker: r.broker?.trim() || null,
    });
    saved++;
  }
  revalidatePath("/", "layout");
  return { ok: problems.length === 0, message: `Imported ${saved} rows.${problems.length ? ` Skipped ${problems.join(", ")} (unknown ticker, type or date).` : ""}` };
}

export async function addWatch(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  await requireAuth();
  const c = await companyByTicker(String(form.get("ticker") ?? ""));
  if (!c) return { ok: false, message: "Ticker not found in the company list." };
  const db = await getDb();
  await db.insert(schema.watchlist).values({ companyId: c.id, reason: String(form.get("reason") || "") || null }).onConflictDoNothing();
  revalidatePath("/", "layout");
  return { ok: true, message: `Watching ${c.ticker}.` };
}

export async function removeWatch(form: FormData) {
  await requireAuth();
  const db = await getDb();
  await db.delete(schema.watchlist).where(and(eq(schema.watchlist.owner, "me"), eq(schema.watchlist.companyId, Number(form.get("companyId")))));
  revalidatePath("/", "layout");
}
