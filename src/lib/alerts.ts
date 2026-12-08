import "server-only";
import { and, eq, gte, isNull } from "drizzle-orm";
import { getDb, schema } from "@/db";

type NewAlert = { companyId: number | null; kind: string; message: string; sourceUrl?: string | null };

/** Save an alert unless the same one was saved in the last 3 days. */
export async function queueAlert(a: NewAlert) {
  const db = await getDb();
  const since = new Date(Date.now() - 3 * 864e5);
  const dup = await db.select({ id: schema.alerts.id }).from(schema.alerts)
    .where(and(eq(schema.alerts.message, a.message), gte(schema.alerts.createdAt, since))).limit(1);
  if (dup.length) return;
  await db.insert(schema.alerts).values({ companyId: a.companyId, kind: a.kind, message: a.message, sourceUrl: a.sourceUrl ?? null });
}

/** Send unsent alerts to Telegram. Needs TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID. */
export async function sendPendingAlerts() {
  const token = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) return { sent: 0, note: "Telegram not set up yet." };
  const db = await getDb();
  const pending = await db.select().from(schema.alerts).where(isNull(schema.alerts.sentAt)).orderBy(schema.alerts.createdAt).limit(20);
  let sent = 0;
  for (const a of pending) {
    const text = `🔔 MktLens · ${a.kind}\n${a.message}${a.sourceUrl ? `\n${a.sourceUrl}` : ""}`;
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true }),
    });
    if (!res.ok) break;
    await db.update(schema.alerts).set({ sentAt: new Date() }).where(eq(schema.alerts.id, a.id));
    sent++;
  }
  return { sent, note: "" };
}
