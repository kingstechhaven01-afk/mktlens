import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/db";

export const US = "US";
type Co = typeof schema.companies.$inferSelect;

/** Link path for a company. US tickers carry ".US" so they never clash with NGX ones. */
export const companyPath = (c: { ticker: string; exchange: string }) => `/companies/${encodeURIComponent(c.exchange === US ? `${c.ticker}.US` : c.ticker)}`;
export const exchangeName = (e: string) => (e === "XNSA" ? "NGX" : e === US ? "US" : e);

/** Find a company from what a person types: "MTNN", "AAPL", "AAPL.US", "ngx:zenithbank". NGX wins a tie. */
export async function findCompany(input: string): Promise<Co | undefined> {
  const raw = decodeURIComponent(input).trim().toUpperCase();
  if (!raw) return undefined;
  const db = await getDb();
  const m = raw.match(/^(.+)\.(US|NGX|XNSA)$/);
  if (m) {
    const ex = m[2] === "US" ? US : "XNSA";
    const [c] = await db.select().from(schema.companies).where(and(eq(schema.companies.ticker, m[1]), eq(schema.companies.exchange, ex))).limit(1);
    return c;
  }
  const rows = await db.select().from(schema.companies).where(eq(schema.companies.ticker, raw))
    .orderBy(sql`case when ${schema.companies.exchange} = 'XNSA' then 0 else 1 end`).limit(1);
  return rows[0];
}
