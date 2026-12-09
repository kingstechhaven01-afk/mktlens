"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { and, eq, sql } from "drizzle-orm";
import Papa from "papaparse";
import { getDb, schema } from "@/db";
import { requireAuth, hashPw, COOKIE } from "@/lib/auth";
import { listSymbols, NGX } from "@/lib/eodhd";
import { syncPricesCore, syncOne } from "@/lib/prices";
import { usListings } from "@/lib/sec";
import { findCompany, US } from "@/lib/companies";
import { refreshNews } from "@/lib/news/ingest";
import { sendPendingAlerts } from "@/lib/alerts";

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
  const rows = (await listSymbols(NGX)).filter((s) => s.Code && s.Name);
  for (let i = 0; i < rows.length; i += 200) {
    await db.insert(schema.companies)
      .values(rows.slice(i, i + 200).map((s) => ({ ticker: s.Code.toUpperCase(), exchange: NGX, name: s.Name, kind: s.Type || null, currency: s.Currency || "NGN", source: "EODHD exchange-symbol-list" })))
      .onConflictDoUpdate({ target: [schema.companies.ticker, schema.companies.exchange], set: { name: sql`excluded.name`, kind: sql`excluded.kind`, updatedAt: new Date() } });
  }
  revalidatePath("/", "layout");
  return { ok: true, message: `Loaded ${rows.length} NGX listings from EODHD.` };
}

/** Load every NYSE / Nasdaq company from SEC's official list (free, no key). */
export async function importUsCompanies(): Promise<ActionResult> {
  await requireAuth();
  const db = await getDb();
  let rows;
  try { rows = await usListings(); } catch (e) { return { ok: false, message: String((e as Error).message) }; }
  const seen = new Set<string>();
  rows = rows.filter((r) => r.ticker && !seen.has(r.ticker) && seen.add(r.ticker));
  for (let i = 0; i < rows.length; i += 500) {
    await db.insert(schema.companies)
      .values(rows.slice(i, i + 500).map((r) => ({ ticker: r.ticker, exchange: US, name: r.name, cik: r.cik, kind: r.listedOn, currency: "USD", source: "SEC company_tickers_exchange" })))
      .onConflictDoUpdate({ target: [schema.companies.ticker, schema.companies.exchange], set: { name: sql`excluded.name`, cik: sql`excluded.cik`, kind: sql`excluded.kind`, updatedAt: new Date() } });
  }
  revalidatePath("/", "layout");
  return { ok: true, message: `Loaded ${rows.length} US companies (NYSE, Nasdaq, Cboe) from SEC.` };
}

/** Fetch prices for one company on demand (uses 1 of the 20 free EODHD calls a day). */
export async function loadPricesFor(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  await requireAuth();
  if (!process.env.EODHD_API_KEY) return { ok: false, message: "Add your free EODHD key first (EODHD_API_KEY)." };
  const db = await getDb();
  const [c] = await db.select().from(schema.companies).where(eq(schema.companies.id, Number(form.get("companyId")))).limit(1);
  if (!c) return { ok: false, message: "Company not found." };
  try {
    const bars = await syncOne(c);
    revalidatePath("/", "layout");
    return { ok: bars > 0, message: bars ? `Loaded ${bars} days of prices.` : "The data provider returned no prices for this ticker." };
  } catch (e) {
    const m = String((e as Error).message);
    return { ok: false, message: /402|429|limit/i.test(m) ? "Today's free price calls are used up. Try again tomorrow." : m.slice(0, 160) };
  }
}

/** Update prices only for stocks we hold or watch, to stay inside the free 20 calls/day. */
export async function syncPrices(): Promise<ActionResult> {
  await requireAuth();
  const r = await syncPricesCore();
  revalidatePath("/", "layout");
  return r;
}

export async function refreshNewsAction(): Promise<ActionResult> {
  await requireAuth();
  const r = await refreshNews();
  const t = await sendPendingAlerts();
  revalidatePath("/", "layout");
  return { ok: r.errors.length === 0, message: `Added ${r.added} market stories, ${r.tagged} company links.${t.sent ? ` Sent ${t.sent} Telegram alerts.` : ""}${r.errors.length ? ` Problems: ${r.errors.join("; ")}` : ""}` };
}

const companyByTicker = (ticker: string) => findCompany(ticker);

export async function addTransaction(_: ActionResult | null, form: FormData): Promise<ActionResult> {
  await requireAuth();
  const ticker = String(form.get("ticker") ?? "");
  const c = await companyByTicker(ticker);
  if (!c) return { ok: false, message: `${ticker} isn't in the company list. Load the NGX or US list first, or check the ticker (add .US for a US stock).` };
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
