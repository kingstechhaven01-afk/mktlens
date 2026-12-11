import {
  pgTable, serial, text, integer, numeric, date, timestamp, boolean, uniqueIndex, index, jsonb, doublePrecision,
} from "drizzle-orm/pg-core";

// Listed companies (NGX first, US later). Filled from a data provider, never typed by hand.
export const companies = pgTable("companies", {
  id: serial("id").primaryKey(),
  ticker: text("ticker").notNull(),           // e.g. MTNN
  exchange: text("exchange").notNull(),       // XNSA (NGX) or US
  name: text("name").notNull(),
  sector: text("sector"),
  cik: integer("cik"),                        // SEC id for US companies (used for EDGAR filings)
  kind: text("kind"),                         // Common Stock | ETF | Preferred Stock ...
  isin: text("isin"),
  active: boolean("active").notNull().default(true),
  currency: text("currency").notNull().default("NGN"),
  source: text("source").notNull(),           // where the listing came from
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (t) => [uniqueIndex("companies_ticker_exchange").on(t.ticker, t.exchange)]);

// Daily closing prices. Every row records its source so we can audit it.
export const prices = pgTable("prices", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id),
  day: date("day").notNull(),
  open: numeric("open"),
  high: numeric("high"),
  low: numeric("low"),
  close: numeric("close").notNull(),
  volume: numeric("volume"),
  source: text("source").notNull(),
}, (t) => [uniqueIndex("prices_company_day").on(t.companyId, t.day)]);

// Buys, sells and dividends from Bamboo / Afro Invest statements.
export const transactions = pgTable("transactions", {
  id: serial("id").primaryKey(),
  owner: text("owner").notNull().default("me"),
  companyId: integer("company_id").notNull().references(() => companies.id),
  kind: text("kind").notNull(),               // buy | sell | dividend
  day: date("day").notNull(),
  quantity: numeric("quantity").notNull().default("0"),
  price: numeric("price").notNull().default("0"),   // per share; for dividends: total cash received
  fees: numeric("fees").notNull().default("0"),
  broker: text("broker"),                     // Bamboo | Afro Invest 2.0 | other
  note: text("note"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const watchlist = pgTable("watchlist", {
  id: serial("id").primaryKey(),
  owner: text("owner").notNull().default("me"),
  companyId: integer("company_id").notNull().references(() => companies.id),
  reason: text("reason"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => [uniqueIndex("watch_owner_company").on(t.owner, t.companyId)]);

// News and filings. credibility: official | confirmed (2+ outlets) | developing (1 source) | contradicted
export const newsItems = pgTable("news_items", {
  id: serial("id").primaryKey(),
  url: text("url").notNull(),
  title: text("title").notNull(),
  summary: text("summary"),
  sourceName: text("source_name").notNull(),
  sourceKind: text("source_kind").notNull(),  // official | media | social
  publishedAt: timestamp("published_at"),
  fetchedAt: timestamp("fetched_at").defaultNow().notNull(),
  credibility: text("credibility").notNull().default("unverified"),
  credibilityNote: text("credibility_note"),
  themes: text("themes"),                     // comma list, e.g. "oil price,naira"
}, (t) => [uniqueIndex("news_url").on(t.url), index("news_published").on(t.publishedAt)]);

export const newsCompanies = pgTable("news_companies", {
  id: serial("id").primaryKey(),
  newsId: integer("news_id").notNull().references(() => newsItems.id),
  companyId: integer("company_id").notNull().references(() => companies.id),
  why: text("why"),
}, (t) => [uniqueIndex("news_company").on(t.newsId, t.companyId)]);

// Company connection map. No source document, no edge.
export const relationships = pgTable("relationships", {
  id: serial("id").primaryKey(),
  fromName: text("from_name").notNull(),
  fromCompanyId: integer("from_company_id").references(() => companies.id),
  toName: text("to_name").notNull(),
  toCompanyId: integer("to_company_id").references(() => companies.id),
  kind: text("kind").notNull(),               // owns | subsidiary | supplier | customer | partner | director
  detail: text("detail"),                     // e.g. "holds 28.5%"
  sourceUrl: text("source_url").notNull(),
  sourceDate: date("source_date"),
  verified: boolean("verified").notNull().default(false),
});

export const alerts = pgTable("alerts", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").references(() => companies.id),
  kind: text("kind").notNull(),               // price_move | insider | dividend | results | news
  message: text("message").notNull(),
  sourceUrl: text("source_url"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  sentAt: timestamp("sent_at"),
});

// Official NGX company disclosures (results, corporate actions, director dealings, board meetings...).
export const disclosures = pgTable("disclosures", {
  id: serial("id").primaryKey(),
  ngxId: text("ngx_id").notNull(),            // the NGX list item id
  symbol: text("symbol"),
  companyId: integer("company_id").references(() => companies.id),
  companyName: text("company_name"),
  type: text("type").notNull(),               // NGX's own Type_of_Submission
  category: text("category").notNull(),       // results | forecast | dividend | insider | board | agm | capital | other
  tone: text("tone").notNull().default("neutral"), // positive | negative | neutral (keyword rule)
  title: text("title").notNull(),
  url: text("url").notNull(),
  publishedAt: timestamp("published_at").notNull(),
}, (t) => [uniqueIndex("disclosures_ngx").on(t.ngxId), index("disclosures_company").on(t.companyId), index("disclosures_pub").on(t.publishedAt)]);

// Daily macro series: brent, wti, natgas, usdngn ...
export const macroSeries = pgTable("macro_series", {
  id: serial("id").primaryKey(),
  key: text("key").notNull(),
  day: date("day").notNull(),
  value: doublePrecision("value").notNull(),
  source: text("source").notNull(),
}, (t) => [uniqueIndex("macro_key_day").on(t.key, t.day)]);

// Official facts typed in with their source (MPR, inflation, CRR...). Each change is a new row (history).
export const macroFacts = pgTable("macro_facts", {
  id: serial("id").primaryKey(),
  key: text("key").notNull(),                 // mpr | inflation | core_inflation | food_inflation | crr | corridor | tbill_364
  value: doublePrecision("value"),
  text: text("text"),
  asOf: date("as_of").notNull(),
  sourceUrl: text("source_url").notNull(),
  note: text("note"),
}, (t) => [uniqueIndex("macro_fact_key_asof").on(t.key, t.asOf)]);

// Calendar: MPC meetings, CPI releases, AGMs, board meetings, dividend dates.
export const events = pgTable("events", {
  id: serial("id").primaryKey(),
  day: date("day").notNull(),
  title: text("title").notNull(),
  kind: text("kind").notNull(),               // mpc | cpi | gdp | agm | board | dividend | holiday | other
  importance: integer("importance").notNull().default(2), // 1 low .. 3 high
  companyId: integer("company_id").references(() => companies.id),
  sourceUrl: text("source_url"),
  ref: text("ref"),                           // dedupe key
}, (t) => [uniqueIndex("events_ref").on(t.ref), index("events_day").on(t.day)]);

// Nightly score per stock, so we keep score history.
export const scores = pgTable("scores", {
  id: serial("id").primaryKey(),
  companyId: integer("company_id").notNull().references(() => companies.id),
  day: date("day").notNull(),
  score: doublePrecision("score").notNull(),
  coverage: doublePrecision("coverage").notNull(),
  drivers: jsonb("drivers").notNull(),
}, (t) => [uniqueIndex("scores_company_day").on(t.companyId, t.day), index("scores_day").on(t.day)]);

// Pre-computed board data (market map, breadth, correlations...) so pages load instantly.
export const kv = pgTable("kv", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

// Each data feed run, for the Data status panel.
export const feedRuns = pgTable("feed_runs", {
  id: serial("id").primaryKey(),
  feed: text("feed").notNull(),
  ok: boolean("ok").notNull(),
  count: integer("count").notNull().default(0),
  message: text("message"),
  ranAt: timestamp("ran_at").defaultNow().notNull(),
}, (t) => [index("feed_runs_feed").on(t.feed, t.ranAt)]);
