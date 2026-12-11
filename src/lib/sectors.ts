// Plain-language sector names and the outside forces that usually move them in Nigeria.
// Used to link news and government policy to the companies they are likely to affect.

export const SECTOR_LABEL: Record<string, string> = {
  "FINANCIAL SERVICES": "Banks & finance", "CONSUMER GOODS": "Consumer goods", "INDUSTRIAL GOODS": "Industrial goods",
  "OIL AND GAS": "Oil & gas", "OIL & GAS": "Oil & gas", "ICT": "Telecoms & tech", "AGRICULTURE": "Agriculture",
  "CONGLOMERATES": "Conglomerates", "CONSTRUCTION/REAL ESTATE": "Construction & real estate", "HEALTHCARE": "Healthcare",
  "SERVICES": "Services", "INSURANCE": "Insurance", "NATURAL RESOURCES": "Natural resources", "UTILITIES": "Utilities & power",
};
export const sectorLabel = (s: string | null | undefined) => (s ? SECTOR_LABEL[s.toUpperCase()] ?? s.replace(/\b\w+/g, (w) => w[0] + w.slice(1).toLowerCase()) : "Other");

/** Policy and macro topics: the words that signal them, and the sectors they usually hit. */
export const DRIVERS: { key: string; label: string; re: RegExp; sectors: string[]; why: string }[] = [
  { key: "rates", label: "Interest rates / CBN", re: /\b(mpr|monetary policy|interest rate|cbn|crr|cash reserve|liquidity ratio|open market operation|omo|treasury bill|t-bill)\b/i,
    sectors: ["FINANCIAL SERVICES"], why: "Rates change what banks earn on loans and bills, and how attractive shares are against fixed income." },
  { key: "recap", label: "Bank / insurance recapitalisation", re: /\b(recapitali[sz]ation|minimum capital|naicom|capital requirement)\b/i,
    sectors: ["FINANCIAL SERVICES"], why: "New capital rules force rights issues and mergers, which can dilute or re-rate shares." },
  { key: "fx", label: "Naira / FX policy", re: /\b(naira|exchange rate|forex|\bfx\b|devaluation|nfem|dollar)\b/i,
    sectors: ["CONSUMER GOODS", "INDUSTRIAL GOODS", "OIL AND GAS", "HEALTHCARE"], why: "A weaker naira raises import costs for manufacturers but lifts naira value of dollar earnings (oil exporters)." },
  { key: "oil", label: "Oil price / petroleum policy", re: /\b(crude|brent|oil price|opec|petrol|pms|subsidy|refinery|nnpc|nuprc|upstream|downstream)\b/i,
    sectors: ["OIL AND GAS"], why: "Oil prices and petroleum rules drive revenue for upstream producers and margins for marketers." },
  { key: "power", label: "Electricity tariffs / power", re: /\b(electricity|tariff|nerc|band a|power sector|discos?|gencos?)\b/i,
    sectors: ["UTILITIES", "INDUSTRIAL GOODS"], why: "Tariff changes affect power companies' revenue and factories' energy costs." },
  { key: "telecom", label: "Telecom rules / NCC", re: /\b(ncc|telecom tariff|data price|call rate|spectrum)\b/i,
    sectors: ["ICT"], why: "Telecom tariff approvals and spectrum costs move operators' revenue." },
  { key: "tax", label: "Tax & levies", re: /\b(tax|vat|excise|levy|duty|tariff on|finance act|firs)\b/i,
    sectors: ["CONSUMER GOODS", "FINANCIAL SERVICES", "INDUSTRIAL GOODS"], why: "New taxes or levies cut margins or demand for the products taxed." },
  { key: "infra", label: "Budget, roads & construction", re: /\b(budget|capital expenditure|capex|infrastructure|road project|housing|cement)\b/i,
    sectors: ["INDUSTRIAL GOODS", "CONSTRUCTION/REAL ESTATE"], why: "Government building drives demand for cement and construction." },
  { key: "food", label: "Food, farming & import rules", re: /\b(import ban|food import|farm|agricultur|harvest|fertili[sz]er|grains?|sugar|flour)\b/i,
    sectors: ["AGRICULTURE", "CONSUMER GOODS"], why: "Import rules and harvests change input costs and prices for food companies." },
  { key: "market", label: "Market rules (SEC / NGX)", re: /\b(sec nigeria|securities and exchange commission|ngx rule|listing rule|capital market)\b/i,
    sectors: [], why: "Market rules affect every listed company." },
];

export function topicsFor(text: string) {
  return DRIVERS.filter((d) => d.re.test(text));
}
