import "server-only";
import { desc, eq, inArray } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { getDb, schema } from "@/db";
import type { Links, Driver } from "./engine/compute";

export type Row = {
  id: number; t: string; n: string; sec: string | null; last: number; day: string; d1: number | null; w1: number | null; m1: number | null; m3: number | null; y1: number | null;
  v20: number; hi: boolean; lo: boolean; bars: number; score: number | null; cov: number | null; dr: (number | null)[] | null; spark: number[]; rv?: number | null;
};
export type Board = {
  asOf: string; computedAt: string; rows: Row[]; market: { days: string[]; level: number[] }; market1m: number | null; market3m: number | null;
  breadth: { adv: number; dec: number; unch: number; above20: number | null; above50: number | null; above200: number | null; highs: number; lows: number; total: number };
  sectors: { sector: string; count: number; d1: number | null; w1: number | null; m1: number | null; m3: number | null; value: number; score: number | null }[];
  regime: { score: number | null; label: string; parts: { k: string; v: number | null; w: number }[] };
  macroMoves: Record<string, number | null>; shifts: { id: number; t: string; from: string; to: string; score: number }[];
};
export const DRIVER_KEYS = ["price", "momentum", "participation", "macro", "disclosures", "news", "seasonality", "fundamentals"] as const;
export const DRIVER_SHORT = ["Price", "Mom.", "Buying", "Macro", "Filings", "News", "Season", "Fund."];

export async function getBoard(): Promise<Board | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("board");
  const db = await getDb();
  const [r] = await db.select().from(schema.kv).where(eq(schema.kv.key, "board"));
  return (r?.value as Board) ?? null;
}
export async function getLinks(): Promise<Record<string, Links>> {
  "use cache";
  cacheLife("hours");
  cacheTag("board");
  const db = await getDb();
  const [r] = await db.select().from(schema.kv).where(eq(schema.kv.key, "links"));
  return (r?.value as Record<string, Links>) ?? {};
}
export async function latestScore(companyId: number) {
  const db = await getDb();
  const [s] = await db.select().from(schema.scores).where(eq(schema.scores.companyId, companyId)).orderBy(desc(schema.scores.day)).limit(1);
  return s ? { ...s, drivers: (s.drivers as { list: Driver[]; read: string }) } : null;
}
export async function scoreHistory(companyId: number) {
  const db = await getDb();
  return db.select({ day: schema.scores.day, score: schema.scores.score }).from(schema.scores).where(eq(schema.scores.companyId, companyId)).orderBy(schema.scores.day);
}
export async function watchIds() {
  const db = await getDb();
  return new Set((await db.selectDistinct({ id: schema.watchlist.companyId }).from(schema.watchlist)).map((r) => r.id));
}
export async function companiesById(ids: number[]) {
  if (!ids.length) return new Map<number, typeof schema.companies.$inferSelect>();
  const db = await getDb();
  return new Map((await db.select().from(schema.companies).where(inArray(schema.companies.id, ids))).map((c) => [c.id, c]));
}
export const labelOf = (s: number | null) => (s == null ? null : s >= 60 ? "Bullish" : s <= 40 ? "Bearish" : "Neutral");
export type Study = { computedAt: string; filings: number; cells: Record<string, import("./engine/compute").StudyCell> };
export async function getStudy(): Promise<Study | null> {
  "use cache";
  cacheLife("hours");
  cacheTag("board");
  const db = await getDb();
  const [r] = await db.select().from(schema.kv).where(eq(schema.kv.key, "study"));
  return (r?.value as Study) ?? null;
}
