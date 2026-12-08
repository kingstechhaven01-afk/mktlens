# MktLens

Personal market research terminal. NGX first, then US stocks.
Research support only — not financial advice.

## What works now
- **Portfolio**: add buys, sells and dividends by hand or import a CSV from Bamboo / Afro Invest statements.
  Average cost, market value, unrealised and realised profit, dividends, sector weight.
- **Watchlist** with daily change.
- **Companies**: full NGX list (from EODHD), price chart, 1-year range, average volume.
- **Ask MktLens**: AI assistant that explains terms in very simple language and researches with cited, dated sources.
- **News**: free Nigerian business news feeds (Nairametrics, BusinessDay, optional Marketaux), tagged with the companies
  and themes they touch (oil, naira, interest rates, dividends, insider dealing…) and labelled Confirmed / Unverified.
- **Alerts**: news about your holdings or watchlist, and daily moves above 5%, shown on Overview and sent to Telegram.
- **Daily update**: `/api/cron` refreshes prices, news and alerts each weekday at 5pm Lagos time on Vercel (needs `CRON_SECRET`).
- Works on phone browsers and can be added to the home screen. Built with Next.js so it can later be wrapped as iOS/Android apps.

## Coming next
NGX filing reader (insider dealing, dividends, results) with official-source cross-checks that can mark stories Confirmed or Contradicted, AI company tagging,
company connection map, US stocks (SEC EDGAR).

## Run it on your computer
1. Install Node.js 22+.
2. `npm install`
3. Copy `.env.example` to `.env.local` and fill in:
   - `EODHD_API_KEY` — free key from eodhd.com (20 calls/day, 1 year of daily prices, personal use).
   - `ANTHROPIC_API_KEY` — for the AI assistant (pay as you go).
4. `npm run dev` and open http://localhost:3000
5. On Overview press **Load NGX companies**, add holdings on Portfolio, then press **Update prices for my stocks** once a day.

Without `DATABASE_URL`, data is kept in a built-in local database in `.data/`.

## Telegram alerts
1. In Telegram, message @BotFather, send `/newbot`, and copy the token into `TELEGRAM_BOT_TOKEN`.
2. Send any message to your new bot, then open `https://api.telegram.org/bot<TOKEN>/getUpdates` and copy `chat.id` into `TELEGRAM_CHAT_ID`.

## Put it online (free tiers)
- Database: create a free Supabase project and set `DATABASE_URL` (use the connection pooler URL).
- Hosting: deploy to Vercel, set the same environment variables plus `APP_PASSWORD` (shared password for you and friends).

## Data notes
- EODHD states its NGX prices are aggregated, not taken directly from the exchange. Check important figures against
  the official NGX daily price list. Plan: buy the official NGX end-of-day licence (about ₦125,000/year) before relying on the data.
- Every price row stores its source.
