import "server-only";
import { desc, eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { dailyBars } from "./eodhd";
import { queueAlert } from "./alerts";
import { n } from "./num";

const MOVE_ALERT_PCT = Number(process.env.PRICE_ALERT_PCT ?? 5);

export async function syncPricesCore(): Promise<{ ok: boolean; message: string }> {
  if (!process.env.EODHD_API_KEY) return { ok: false, message: "Add your free EODHD key first (EODHD_API_KEY)." };
  const db = await getDb();
  const held = new Set((await db.selectDistinct({ id: schema.transactions.companyId }).from(schema.transactions)).map((r) => r.id));
  const watched = (await db.selectDistinct({ id: schema.watchlist.companyId }).from(schema.watchlist)).map((r) => r.id);
  const ids = [...new Set([...held, ...watched])];
  if (!ids.length) return { ok: false, message: "Add a holding or a watchlist stock first." };
  // Holdings first, so they always fit inside the daily limit.
  const cos = (await db.select().from(schema.companies).where(inArray(schema.companies.id, ids)))
    .sort((a, b) => Number(held.has(b.id)) - Number(held.has(a.id)));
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
      const last2 = await db.select().from(schema.prices).where(eq(schema.prices.companyId, c.id)).orderBy(desc(schema.prices.day)).limit(2);
      if (last2.length === 2 && n(last2[1].close) > 0) {
        const chg = ((n(last2[0].close) - n(last2[1].close)) / n(last2[1].close)) * 100;
        if (Math.abs(chg) >= MOVE_ALERT_PCT) {
          await queueAlert({ companyId: c.id, kind: "price_move",
            message: `${c.ticker}${held.has(c.id) ? " (you hold this)" : ""} moved ${chg >= 0 ? "+" : ""}${chg.toFixed(1)}% on ${last2[0].day}: ₦${n(last2[1].close)} → ₦${n(last2[0].close)} (EODHD, check against NGX)` });
        }
      }
    } catch { failed.push(c.ticker); }
  }
  const skipped = cos.length > limit ? ` ${cos.length - limit} skipped to stay within the free daily limit.` : "";
  return { ok: failed.length === 0, message: `Saved ${bars} daily prices for ${Math.min(cos.length, limit) - failed.length} stocks.${failed.length ? ` Failed: ${failed.join(", ")}.` : ""}${skipped}` };
}
