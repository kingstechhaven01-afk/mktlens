import { connection } from "next/server";
import { upcomingEvents } from "@/lib/info";
import { PageHead, Panel, Tick } from "@/components/ui";
import { ActionForm } from "@/components/ActionForm";
import { addEvent } from "../actions";

const KIND: Record<string, string> = { mpc: "CBN MPC", cpi: "Inflation (NBS)", gdp: "GDP", agm: "AGM", board: "Board meeting", dividend: "Dividend", holiday: "Holiday", other: "Event" };
const days = (d: string) => Math.round((Date.parse(`${d}T12:00:00Z`) - Date.now()) / 864e5);

export default async function Calendar() {
  await connection();
  const ev = await upcomingEvents(120);
  const byDay = new Map<string, typeof ev>();
  for (const e of ev) (byDay.get(e.e.day) ?? byDay.set(e.e.day, []).get(e.e.day)!).push(e);
  const next = ev.find((e) => e.e.importance >= 3 && days(e.e.day) >= 0);
  return (
    <div className="space-y-4">
      <PageHead title="Calendar" sub="Economic and company events for the next four months: CBN rate decisions, inflation releases, AGMs, board meetings and dividend dates. Board meetings and AGMs are added automatically from NGX filings." />
      {next && <div className="card flex flex-wrap items-center gap-4"><span className="hud-label !text-accent">Next big event</span><span className="text-lg">{next.e.title}</span><span className="num text-2xl text-accent">{days(next.e.day)} days</span><span className="text-muted text-sm">{next.e.day}</span></div>}
      <div className="grid xl:grid-cols-3 gap-4">
        <div className="card xl:col-span-2">
          {byDay.size ? [...byDay.entries()].map(([d, list]) => (
            <div key={d} className="flex gap-4 py-2 border-b border-line last:border-0">
              <div className="w-28 shrink-0"><div className="num text-sm">{d}</div><div className="text-[0.7rem] text-muted">{new Date(`${d}T12:00:00Z`).toLocaleDateString("en-NG", { weekday: "long" })} · {days(d) === 0 ? "today" : days(d) > 0 ? `in ${days(d)}d` : `${-days(d)}d ago`}</div></div>
              <ul className="space-y-1 text-sm flex-1">{list.map(({ e, t }) => (
                <li key={e.id} className="flex flex-wrap items-center gap-2">
                  <span className={`chip ${e.importance >= 3 ? "text-accent border-accent/50" : "text-muted"}`}>{KIND[e.kind] ?? e.kind}</span>
                  {t && <Tick t={t} />}
                  {e.sourceUrl ? <a href={e.sourceUrl} target="_blank" rel="noopener noreferrer" className="hover:text-accent">{e.title.replace(`${t}: `, "")}</a> : e.title}
                </li>))}</ul>
            </div>)) : <p className="text-sm text-muted">No events yet.</p>}
        </div>
        <Panel title="Add an event">
          <ActionForm action={addEvent} submit="Add" className="space-y-2 text-sm">
            <input type="date" name="day" className="input" required />
            <input name="title" placeholder="e.g. NBS November CPI release" className="input" required />
            <select name="kind" className="input">{Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            <select name="importance" className="input" defaultValue="2"><option value="1">Low impact</option><option value="2">Medium impact</option><option value="3">High impact</option></select>
            <input name="ticker" placeholder="NGX ticker (optional)" className="input" />
            <input name="sourceUrl" placeholder="Source link" className="input" />
          </ActionForm>
        </Panel>
      </div>
    </div>
  );
}
