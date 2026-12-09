import "server-only";
import { XMLParser } from "fast-xml-parser";

// SEC EDGAR: free, official US data. SEC asks every app to name itself (and ideally a contact email)
// in the User-Agent. Set SEC_USER_AGENT, e.g. "MktLens yourname@example.com".
const UA = () => process.env.SEC_USER_AGENT || "MktLens personal research app";

async function sec<T>(url: string, as: "json" | "text" = "json"): Promise<T> {
  const res = await fetch(url, { headers: { "User-Agent": UA(), Accept: as === "json" ? "application/json" : "*/*" }, cache: "no-store" });
  if (!res.ok) throw new Error(`SEC ${res.status} for ${url.replace(/^https:\/\/[^/]+/, "")}${res.status === 403 ? " (set SEC_USER_AGENT to 'MktLens your-email')" : ""}`);
  return (as === "json" ? res.json() : res.text()) as Promise<T>;
}

/** Every company listed on NYSE, Nasdaq or Cboe, from SEC's official ticker file (1 request). */
export async function usListings() {
  const j = await sec<{ fields: string[]; data: [number, string, string, string | null][] }>("https://www.sec.gov/files/company_tickers_exchange.json");
  return j.data
    .filter(([, , t, ex]) => t && ex && /^(NYSE|Nasdaq|CBOE)$/i.test(ex))
    .map(([cik, name, ticker, ex]) => ({ cik, name, ticker: ticker.toUpperCase().replace(/[^A-Z0-9.\-]/g, ""), listedOn: ex! }));
}

export type Filing = { form: string; date: string; description: string; url: string; accession: string; primary: string };

const pad = (cik: number) => String(cik).padStart(10, "0");

/** Most recent filings for one company. */
export async function recentFilings(cik: number, limit = 40): Promise<{ name: string; filings: Filing[] }> {
  const j = await sec<{ name: string; filings: { recent: Record<string, string[]> } }>(`https://data.sec.gov/submissions/CIK${pad(cik)}.json`);
  const r = j.filings.recent;
  const out: Filing[] = [];
  for (let i = 0; i < Math.min(limit, r.form.length); i++) {
    const acc = r.accessionNumber[i].replace(/-/g, "");
    out.push({
      form: r.form[i], date: r.filingDate[i], description: r.primaryDocDescription?.[i] || r.form[i],
      accession: acc, primary: r.primaryDocument[i],
      url: `https://www.sec.gov/Archives/edgar/data/${cik}/${acc}/${r.primaryDocument[i]}`,
    });
  }
  return { name: j.name, filings: out };
}

export type InsiderTrade = {
  who: string; role: string; date: string; code: string; action: "Buy" | "Sell" | "Other";
  shares: number; price: number | null; url: string;
};

const CODES: Record<string, string> = {
  P: "Open-market buy", S: "Open-market sell", A: "Award / grant", M: "Option exercise", F: "Tax withholding",
  G: "Gift", D: "Returned to company", C: "Conversion", X: "Option exercise",
};
export const codeText = (c: string) => CODES[c] ?? c;

const parser = new XMLParser({ ignoreAttributes: true, parseTagValue: false });
const arr = <T,>(v: T | T[] | undefined): T[] => (v == null ? [] : Array.isArray(v) ? v : [v]);
const val = (v: unknown) => (v && typeof v === "object" && "value" in v ? String((v as { value: unknown }).value) : v == null ? "" : String(v));

/** Read the actual Form 4 documents (insider trades) among the given filings. */
export async function insiderTrades(cik: number, filings: Filing[], max = 8): Promise<InsiderTrade[]> {
  const f4 = filings.filter((f) => f.form === "4").slice(0, max);
  const results = await Promise.allSettled(f4.map(async (f) => {
    const raw = f.primary.replace(/^xsl[^/]+\//, "");
    const xml = await sec<string>(`https://www.sec.gov/Archives/edgar/data/${cik}/${f.accession}/${raw}`, "text");
    const doc = parser.parse(xml)?.ownershipDocument;
    if (!doc) return [];
    const owner = arr(doc.reportingOwner)[0];
    const who = val(owner?.reportingOwnerId?.rptOwnerName);
    const rel = owner?.reportingOwnerRelationship ?? {};
    const role = [rel.isDirector === "1" || rel.isDirector === "true" ? "Director" : "", val(rel.officerTitle), rel.isTenPercentOwner === "1" ? "10% owner" : ""].filter(Boolean).join(", ") || "Insider";
    return arr(doc.nonDerivativeTable?.nonDerivativeTransaction).map(// eslint-disable-next-line @typescript-eslint/no-explicit-any
      (t: Record<string, any>): InsiderTrade => {
      const code = val(t.transactionCoding?.transactionCode);
      const price = Number(val(t.transactionAmounts?.transactionPricePerShare));
      return {
        who, role, date: val(t.transactionDate) || f.date, code,
        action: code === "P" ? "Buy" : code === "S" ? "Sell" : "Other",
        shares: Number(val(t.transactionAmounts?.transactionShares)) || 0,
        price: Number.isFinite(price) && price > 0 ? price : null, url: f.url,
      };
    });
  }));
  return results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
}
