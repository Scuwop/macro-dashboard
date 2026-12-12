# Deploy

The desk is built for Vercel’s free (Hobby) plan. It does not need environment variables or a paid data vendor.

## 1. Push the repo

The app is a Next.js project. `package.json` sets `"node": "22.x"`. Vercel should pick that up. If the project settings show another version, set Node.js to 22.x before the first deploy.

## 2. Import it on Vercel

1. In the Vercel dashboard, import this Git repository.
2. Framework preset: Next.js. Root directory: the repo root.
3. Leave environment variables empty. Do not add a FRED API key.
4. Deploy.

The production build fetches FRED while it prerenders the page. If that request fails, the build still succeeds and the page uses `data/snapshot.json`.

## 3. What keeps the data current

Two mechanisms, both without secrets:

- **Six-hour revalidation.** `getDashboard` in `lib/load.ts` uses Next.js Cache Components with `revalidate: 21600` (6 hours), `stale: 3600`, and `expire: 604800` (7 days). After six hours, the next visit serves the cached page and refreshes FRED in the background. The build output lists `/` as revalidating every 6 hours.
- **A daily cron.** `vercel.json` calls `GET /api/cron` at 14:00 UTC. Hobby cron jobs run once a day, so the schedule is daily rather than every six hours. The route is dynamic and reads the same cached dashboard, which refreshes the cache when the six-hour window has passed. It returns `{ ok, source, asOf }` and does not require a cron secret, because busting the cache on every anonymous hit would hammer FRED.

Confirm the deploy by opening `/api/cron`. `source` should be `"live"` when FRED answered, or `"snapshot"` / `"mixed"` when the fallback filled a gap.

## 4. The fallback

`data/snapshot.json` is the last good copy of the series, committed in the repo. The page merges it in whenever a live series is missing, so a FRED outage does not blank the desk. Refresh that file locally when you want a newer committed fallback:

```bash
npm run snapshot
```

That script calls the same public CSV endpoint the app uses: `https://fred.stlouisfed.org/graph/fredgraph.csv?id=SERIES`. Several ids can be comma-separated. Mixed frequencies come back as a ZIP of CSVs; the app and the script both unpack that.

## 5. Checks before you ship a change

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

`npm test` covers FRED CSV parsing (including a deflated ZIP entry), the Sahm rule, spread alignment and inversion spans, and the recession-score anchors.

## 6. Custom domain

Optional. The app has no auth and no server secrets, so a Vercel domain or a custom domain both work as-is.
