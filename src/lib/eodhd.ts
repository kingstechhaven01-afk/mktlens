import "server-only";

// EODHD free plan: 20 calls/day + 500 welcome calls, last 1 year of daily prices, personal use.
// EODHD says its NGX prices are aggregated (not direct from the exchange), so we label the source.
const BASE = "https://eodhd.com/api";
export const NGX = "XNSA";

function token() {
  const t = process.env.EODHD_API_KEY;
  if (!t) throw new Error("EODHD_API_KEY is not set. Add it in .env.local (free key at eodhd.com).");
  return t;
}

export type EodhdSymbol = {
  Code: string; Name: string; Country: string; Exchange: string;
  Currency: string; Type: string; Isin: string | null;
};
export type EodhdBar = {
  date: string; open: number; high: number; low: number; close: number;
  adjusted_close: number; volume: number;
};

async function get<T>(pathAndQuery: string): Promise<T> {
  const sep = pathAndQuery.includes("?") ? "&" : "?";
  const res = await fetch(`${BASE}${pathAndQuery}${sep}api_token=${token()}&fmt=json`, { cache: "no-store" });
  if (!res.ok) throw new Error(`EODHD ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json() as Promise<T>;
}

/** 1 API call: every listed symbol on an exchange. */
export function listSymbols(exchange = NGX) {
  return get<EodhdSymbol[]>(`/exchange-symbol-list/${exchange}`);
}

/** 1 API call per ticker. */
export function dailyBars(ticker: string, exchange = NGX, from?: string) {
  const q = from ? `?from=${from}&period=d` : "?period=d";
  return get<EodhdBar[]>(`/eod/${encodeURIComponent(ticker)}.${exchange}${q}`);
}
