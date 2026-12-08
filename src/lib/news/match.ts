// Free, keyword-based company tagging. Conservative on purpose: better to miss a link than to invent one.
const STRIP = /\b(plc|p\.l\.c\.?|limited|ltd|nigeria|nig\.?|holdings?|group|company|co\.?|international|intl|the|of|and|&|corporation|corp)\b/gi;
const TOO_COMMON = new Set(["access", "united", "first", "union", "guaranty", "fidelity", "sterling", "unity", "wema", "nestle", "total", "international", "africa", "african", "capital", "trust", "bank", "insurance", "energy", "oil", "gas", "cement", "flour", "mills", "breweries", "transcorp", "custodian", "presco"]);

export type Matchable = { id: number; ticker: string; name: string };
export type Matcher = { id: number; ticker: string; test: (text: string) => string | null };

function esc(s: string) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

export function buildMatchers(companies: Matchable[]): Matcher[] {
  return companies.map((c) => {
    const core = c.name.replace(/\(.*?\)/g, "").replace(STRIP, " ").replace(/\s+/g, " ").trim();
    const words = core.split(" ").filter(Boolean);
    const patterns: RegExp[] = [];
    // Full core name, case-sensitive (proper noun), e.g. "Dangote Cement" or "Zenith Bank"
    if (core.length >= 4 && !(words.length === 1 && TOO_COMMON.has(core.toLowerCase()))) patterns.push(new RegExp(`\\b${esc(core)}\\b`));
    // Full registered name, e.g. "Access Holdings Plc"
    patterns.push(new RegExp(`\\b${esc(c.name.replace(/\s+/g, " ").trim())}\\b`, "i"));
    // First two words of the registered name, e.g. "MTN Nigeria", "Guaranty Trust"
    const legal = c.name.replace(/\(.*?\)/g, "").replace(/\b(plc|p\.l\.c\.?|limited|ltd)\b/gi, "").trim().split(/\s+/);
    if (legal.length >= 2 && !legal.slice(0, 2).every((w) => TOO_COMMON.has(w.toLowerCase()))) patterns.push(new RegExp(`\\b${esc(legal.slice(0, 2).join(" "))}\\b`));
    // Acronym brand name in capitals, e.g. "MTN", "UBA"
    if (/^[A-Z]{3,}$/.test(legal[0] ?? "") && !TOO_COMMON.has(legal[0].toLowerCase())) patterns.push(new RegExp(`\\b${esc(legal[0])}\\b`));
    // Ticker in capitals, only if long enough not to clash with ordinary words
    if (c.ticker.length >= 4) patterns.push(new RegExp(`\\b${esc(c.ticker)}\\b`));
    return {
      id: c.id, ticker: c.ticker,
      test: (text: string) => {
        for (const p of patterns) { const m = text.match(p); if (m) return `mentions “${m[0]}”`; }
        return null;
      },
    };
  });
}
