import { syncPricesCore } from "@/lib/prices";
import { refreshNews } from "@/lib/news/ingest";
import { sendPendingAlerts } from "@/lib/alerts";

// Called by the host's scheduler (e.g. Vercel Cron) with "Authorization: Bearer <CRON_SECRET>".
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 });
  const prices = await syncPricesCore();
  const news = await refreshNews();
  const telegram = await sendPendingAlerts();
  return Response.json({ prices, news, telegram });
}
