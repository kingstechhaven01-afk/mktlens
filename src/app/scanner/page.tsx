import { connection } from "next/server";
import { getBoard } from "@/lib/board";
import { SECTOR_LABEL } from "@/lib/sectors";
import { NoData, PageHead } from "@/components/ui";
import { Scanner } from "./Scanner";

export default async function ScannerPage({ searchParams }: PageProps<"/scanner">) {
  await connection();
  const sort = String((await searchParams).sort ?? "score");
  const b = await getBoard();
  if (!b) return <div className="space-y-4"><PageHead title="Trade scanner" /><NoData /></div>;
  const sectors = [...new Set(b.rows.map((r) => r.sec).filter((s): s is string => !!s))].sort();
  const labels = Object.fromEntries(sectors.map((s) => [s, SECTOR_LABEL[s.toUpperCase()] ?? s]));
  return (
    <div className="space-y-4">
      <PageHead title="Trade scanner" sub={<>Every NGX stock ranked by MktLens Score, with a column for each driver. Close of {b.asOf}. Click a column to sort.</>} />
      <Scanner rows={b.rows.map((r) => ({ ...r, spark: [] }))} sectors={sectors} labels={labels} initialSort={sort} />
      <div className="card text-xs text-muted space-y-1">
        <p><b className="text-fg">How the score works.</b> Eight drivers, each read 0–100 on a fixed scale: Price strength 20%, Momentum 20%, Buying interest 10%, Macro tailwind 15% (how the stock reacts to oil and the naira, times this month&apos;s move), Official filings 15% (NGX disclosures), News flow 10%, Seasonality 5%, Fundamentals 5%.</p>
        <p>A driver without data drops out and the rest are reweighted; the small % next to a score shows how much of the model is live. <span className="text-up">60+ Bullish</span>, <span className="text-down">40 or less Bearish</span>. Recalculated every weekday evening after the close. It describes what the data shows, not when to buy or sell.</p>
      </div>
    </div>
  );
}
