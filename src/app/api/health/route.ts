import { sql } from "drizzle-orm";
import { getDb } from "@/db";

// Setup check: which settings are present (yes/no only, never the values) and whether the database answers.
export async function GET() {
  const has = (k: string) => Boolean(process.env[k]);
  const settings = Object.fromEntries(
    ["DATABASE_URL", "EODHD_API_KEY", "TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID", "APP_PASSWORD", "CRON_SECRET", "ANTHROPIC_API_KEY"].map((k) => [k, has(k)]),
  );
  let database = "ok";
  try {
    const db = await getDb();
    await db.execute(sql`select 1`);
  } catch (e) {
    let msg = e instanceof Error ? `${e.message}${e.cause instanceof Error ? ` (${e.cause.message})` : ""}` : String(e);
    for (const secret of [process.env.DATABASE_URL, process.env.DATABASE_URL?.match(/:\/\/[^:]+:([^@]+)@/)?.[1]]) {
      if (secret) msg = msg.split(secret).join("[hidden]");
    }
    database = `error: ${msg.slice(0, 300)}`;
  }
  return Response.json({ settings, database }, { headers: { "Cache-Control": "no-store" } });
}
