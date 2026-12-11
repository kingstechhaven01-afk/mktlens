import { runAll } from "@/lib/engine/run";

export const maxDuration = 300;

// Called by Vercel Cron with "Authorization: Bearer <CRON_SECRET>" every weekday evening.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new Response("Unauthorized", { status: 401 });
  return Response.json(await runAll());
}
