import Link from "next/link";
import { connection } from "next/server";
import { latestNews } from "@/lib/news/query";
import { NewsList } from "@/components/NewsList";
import { ActionButton } from "@/components/ActionForm";
import { THEMES } from "@/lib/news/feeds";
import { refreshNewsAction } from "../actions";

export default async function News({ searchParams }: PageProps<"/news">) {
  await connection();
  const theme = String((await searchParams).theme ?? "") || undefined;
  const items = await latestNews({ theme });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">News</h1>
        <ActionButton action={refreshNewsAction} label="Refresh news" />
      </div>
      <div className="flex flex-wrap gap-2 text-sm">
        <Link href="/news" className={`btn-ghost ${!theme ? "border-accent" : ""}`}>All</Link>
        {Object.keys(THEMES).map((t) => <Link key={t} href={`/news?theme=${encodeURIComponent(t)}`} className={`btn-ghost ${theme === t ? "border-accent" : ""}`}>{t}</Link>)}
      </div>
      <div className="card text-xs text-muted space-y-1">
        <p><span className="text-up font-semibold">Official</span> = from NGX, SEC Nigeria, CBN or the company itself. <span className="text-up">Confirmed</span> = two or more independent outlets report the same thing.</p>
        <p><span className="text-warn">Developing</span> = only one source so far; don’t act on it alone. <span className="text-down">Contradicted</span> = an official source says otherwise.</p>
        <p>Company links are found by name and can occasionally be wrong; hover a ticker to see why it was linked.</p>
      </div>
      <div className="card"><NewsList items={items} /></div>
    </div>
  );
}
