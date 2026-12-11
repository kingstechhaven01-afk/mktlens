import "server-only";
import { and, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";

export const stockPath = (ticker: string) => `/stocks/${encodeURIComponent(ticker)}`;

export async function findCompany(input: string) {
  const t = decodeURIComponent(input).trim().toUpperCase();
  if (!t) return undefined;
  const db = await getDb();
  const [c] = await db.select().from(schema.companies).where(and(eq(schema.companies.ticker, t), eq(schema.companies.exchange, "XNSA"))).limit(1);
  return c;
}
