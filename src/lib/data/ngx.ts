import "server-only";
import { XMLParser } from "fast-xml-parser";

// Public NGX endpoints used by ngxgroup.com itself. Free, delayed, no key. They can change without notice,
// so every run is logged on the Data status page.
const UA = "Mozilla/5.0 (compatible; MktLens/1.0; personal research)";
const HEADERS = { "User-Agent": UA, Referer: "https://ngxgroup.com/", Origin: "https://ngxgroup.com" };

export type NgxQuote = {
  symbol: string; name: string; sector: string | null; prevClose: number | null; open: number | null; high: number | null; low: number | null;
  close: number; change: number | null; pctChange: number | null; trades: number | null; volume: number | null; value: number | null; isin: string | null; date: string | null;
};

const num = (v: unknown) => { if (v == null || v === "") return null; const x = Number(String(v).replace(/,/g, "")); return Number.isFinite(x) ? x : null; };
/** Read a field whatever its capitalisation, trying several names. */
function pick(r: Record<string, unknown>, ...names: string[]) {
  const lower = new Map(Object.keys(r).map((k) => [k.toLowerCase(), k]));
  for (const n of names) { const k = lower.get(n.toLowerCase()); if (k && r[k] != null && r[k] !== "") return r[k]; }
  return null;
}

/** Every listed equity with today's (delayed) prices: one or two requests. */
export async function ngxEquities(): Promise<NgxQuote[]> {
  const out: NgxQuote[] = [];
  for (let page = 0; page < 5; page++) {
    const res = await fetch(`https://doclib.ngxgroup.com/REST/api/statistics/equities/?market=&sector=&orderby=&pageSize=300&pageNo=${page}`,
      { headers: { ...HEADERS, Accept: "application/json" }, cache: "no-store" });
    if (!res.ok) throw new Error(`NGX equities HTTP ${res.status}`);
    const j = await res.json() as unknown;
    const rows = (Array.isArray(j) ? j : (j as { data?: unknown[]; Data?: unknown[] }).data ?? (j as { Data?: unknown[] }).Data ?? []) as Record<string, unknown>[];
    if (!rows.length) break;
    for (const r of rows) {
      const symbol = String(pick(r, "symbol", "Symbol") ?? "").trim().toUpperCase();
      const close = num(pick(r, "closeprice", "ClosePrice", "close", "price", "CurrentPrice"));
      if (!symbol || close == null) continue;
      const d = pick(r, "tradedate", "TradeDate", "date", "LastTradeDate");
      out.push({
        symbol, name: String(pick(r, "company2", "Company2", "companyname", "CompanyName", "company", "name") ?? symbol).trim(),
        sector: (pick(r, "sector", "Sector") as string | null)?.trim() || null,
        prevClose: num(pick(r, "prevclosingprice", "PrevClosingPrice", "previousclose")), open: num(pick(r, "openingprice", "OpeningPrice", "open")),
        high: num(pick(r, "highprice", "HighPrice", "high")), low: num(pick(r, "lowprice", "LowPrice", "low")), close,
        change: num(pick(r, "change", "Change")), pctChange: num(pick(r, "percchange", "PercChange", "pctchange")),
        trades: num(pick(r, "trades", "Trades", "deals")), volume: num(pick(r, "volume", "Volume")), value: num(pick(r, "value", "Value")),
        isin: (pick(r, "isin", "ISIN", "InternationSecIN") as string | null) ?? null,
        date: d ? new Date(String(d)).toISOString().slice(0, 10) : null,
      });
    }
    if (rows.length < 300) break;
  }
  if (!out.length) throw new Error("NGX equities returned no rows");
  return out;
}

export type NgxDisclosure = { id: string; symbol: string | null; company: string | null; isin: string | null; type: string; title: string; url: string; created: Date };

/** Latest official company disclosures from NGX's public list (newest first). */
export async function ngxDisclosures(top = 300): Promise<NgxDisclosure[]> {
  const url = `https://doclib.ngxgroup.com/_api/Web/Lists/GetByTitle('XFinancial_News')/items/?$select=Id,URL,Modified,Created,CompanyName,CompanySymbol,InternationSecIN,Type_of_Submission&$orderby=Created%20desc&$top=${top}`;
  const res = await fetch(url, { headers: { ...HEADERS, Accept: "application/json;odata=nometadata" }, cache: "no-store" });
  if (!res.ok) throw new Error(`NGX disclosures HTTP ${res.status}`);
  const text = await res.text();
  let items: Record<string, unknown>[] = [];
  if (text.trim().startsWith("{")) {
    const j = JSON.parse(text);
    items = j.value ?? j.d?.results ?? [];
  } else {
    // Atom XML fallback
    const x = new XMLParser({ ignoreAttributes: true, removeNSPrefix: true, parseTagValue: false }).parse(text);
    items = [x?.feed?.entry ?? []].flat().map((e: Record<string, any>) => { // eslint-disable-line @typescript-eslint/no-explicit-any
      const p = e?.content?.properties ?? {};
      const id = String(e?.id ?? "").match(/Items\((\d+)\)/)?.[1];
      return { ...p, Id: p.Id ?? id };
    });
  }
  return items.map((it) => {
    const u = it.URL as { Url?: string; Description?: string } | string | undefined;
    const link = typeof u === "string" ? u : u?.Url ?? "";
    const desc = typeof u === "string" ? "" : u?.Description ?? "";
    const val = (v: unknown) => (v && typeof v === "object" && "#text" in (v as object) ? String((v as { "#text": unknown })["#text"]) : v == null ? null : String(v));
    return {
      id: String(val(it.Id) ?? link), symbol: val(it.CompanySymbol)?.trim().toUpperCase() || null, company: val(it.CompanyName)?.trim() || null,
      isin: val(it.InternationSecIN), type: val(it.Type_of_Submission) ?? "Other", title: (desc || link.split("/").pop() || "").replace(/\s+/g, " ").trim(),
      url: link, created: new Date(String(val(it.Created) ?? val(it.Modified))),
    };
  }).filter((d) => d.url.startsWith("http") && !isNaN(d.created.getTime()));
}

/** Sort a disclosure into a category, and give it a tone from plain keyword rules. */
export function classifyDisclosure(type: string, title: string): { category: string; tone: "positive" | "negative" | "neutral" } {
  const t = `${type} ${title}`.toLowerCase();
  const category =
    /director|insider|dealing/.test(t) ? "insider" :
    /earning ?forc?ast|forecast/.test(t) ? "forecast" :
    /financial statement|result|audited|unaudited|quarter|half year|full year/.test(t) ? "results" :
    /dividend|bonus|closure of register|qualification date|payment date/.test(t) ? "dividend" :
    /rights issue|public offer|private placement|capital rais|commercial paper|bond|listing|share reconstruction|buy ?back/.test(t) ? "capital" :
    /annual general|\bagm\b|extra-?ordinary general|\begm\b/.test(t) ? "agm" :
    /board meeting|\(bm\)|\(cbm\)|closed period/.test(t) ? "board" :
    /suspension|suspend|delist|sanction|penalt|qualified opinion|going concern/.test(t) ? "regulatory" :
    /appointment|resignation|retirement|change of|director/.test(t) ? "management" : "other";
  const neg = /suspension|suspend|delist|loss|decline|sanction|penalt|qualified|going concern|resignation|default|downgrade|late filing|fine/.test(t);
  const pos = /dividend|bonus|profit (up|rise|grow)|record|growth|acquisition|upgrade|buy ?back|interim dividend|special dividend/.test(t);
  return { category, tone: neg ? "negative" : pos ? "positive" : "neutral" };
}
