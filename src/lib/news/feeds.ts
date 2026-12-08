// Free news sources. kind "official" = regulator/exchange/company; "media" = news outlet.
export type Feed = { name: string; url: string; kind: "official" | "media" };

export const FEEDS: Feed[] = [
  { name: "Nairametrics", url: "https://nairametrics.com/feed/", kind: "media" },
  { name: "BusinessDay", url: "https://businessday.ng/feed/", kind: "media" },
  // Extra feeds without code changes: EXTRA_FEEDS="Name|https://url|media;Other|https://url|official"
  ...(process.env.EXTRA_FEEDS ?? "").split(";").filter(Boolean).map((f) => {
    const [name, url, kind] = f.split("|");
    return { name, url, kind: kind === "official" ? "official" : "media" } as Feed;
  }),
];

// Words that mark an item as market-relevant, and the theme they belong to.
export const THEMES: Record<string, RegExp> = {
  "oil price": /\b(crude|brent|oil price|opec)\b/i,
  "gold": /\bgold\b/i,
  "naira / FX": /\b(naira|exchange rate|forex|fx market|devaluation)\b/i,
  "interest rates": /\b(mpr|monetary policy|interest rate|cbn rate|rate hike|rate cut)\b/i,
  "inflation": /\binflation\b/i,
  "dividend": /\b(dividend|interim payout|final payout)\b/i,
  "results": /\b(half[- ]year|full[- ]year|q[1-4]|quarter|profit after tax|pat|earnings|revenue)\b/i,
  "insider dealing": /\b(insider|share dealing|director[s']* (buys|sells|acquires|purchases|disposes))\b/i,
  "capital raise": /\b(rights issue|public offer|private placement|recapitali[sz]ation)\b/i,
  "regulation": /\b(sec nigeria|regulator|sanction|fine[sd]?|licen[cs]e revoked)\b/i,
  "NGX market": /\b(ngx|nigerian exchange|all[- ]share index|asi)\b/i,
};
