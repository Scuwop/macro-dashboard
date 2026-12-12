# Macro desk

Julian Menjivar — finance at St. Edward’s University, and an AI/ML builder.

A mobile-first desk for the Fed and the macro data behind a rates view. Public FRED data, no API key, and a recession score you can recompute from the page.

![Macro desk on a 1280-pixel screen](docs/desktop-1280.png)

![Macro desk on a 360-pixel screen](docs/mobile-360.png)

## Run

```bash
npm install
npm test
npm run dev
```

No environment variables.

## What is on the page

- Fed funds target range and the effective rate, plus Treasuries from 3-month to 30-year
- The yield curve today versus 1 month, 1 year, and 2 years ago
- 10-year minus 2-year and 10-year minus 3-month, with inversions and NBER recessions shaded
- CPI, core CPI, PCE, and core PCE, year-over-year and 3-month annualized, plus the 5-year 5-year breakeven
- Unemployment, payrolls, initial claims, and real GDP
- The Sahm rule, a free leading-indicator proxy (the Conference Board index is not on FRED), and a 0–100 recession score whose weights are written out on the page
- The next FOMC date from the published 2026–2027 calendar, a “what changed this week” strip, and a range control on each chart

Each chart cites its FRED series ids. Tests cover CSV parsing, the Sahm rule, and the spread math.

## Stack

Next.js App Router, TypeScript, Node 22. The page revalidates every six hours. If FRED is down, a saved snapshot still renders the desk. Deploy steps are in [DEPLOY.md](DEPLOY.md).

This is not investment advice.
