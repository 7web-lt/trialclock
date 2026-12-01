# TrialClock

A fast, mobile-friendly static site that estimates when a free trial ends and when the first charge is expected.
No accounts, no database, no server – everything runs in the browser and nothing the user enters is stored or sent.

Built with [Astro](https://astro.build) + TypeScript. The calculator is a small vanilla TypeScript island on a
pre-rendered HTML page.

## Calculation rule

> TrialClock assumes the trial starts on the selected date. Your provider may calculate the end date differently.

- `lastFreeDay = startDate + durationDays − 1`
- `expectedFirstChargeDate = startDate + durationDays`

Example: start on the 1st, 7-day trial → last free day the 7th, expected first charge the 8th.

Dates are handled as calendar dates (`YYYY-MM-DD`), never as instants: the string is split into year/month/day and
shifted on the UTC calendar, so results are identical in every browser time zone. `new Date("YYYY-MM-DD")` and
`toISOString()` are not used for date math. Duration must be a whole number from 1 to 365.

## Features

- Start date + trial length (days) with presets, "Use today", keyboard-friendly inputs and text error messages
- Result panel with last free day, expected first charge and a countdown, announced to screen readers
- Reset button
- **Add to calendar** – downloads an all-day `.ics` reminder (on the last free day, or 2/3/7 days before the charge)
- **Copy results** and **Share link** (`/#start=2025-03-01&days=7`, optional `&remind=3`); shared links auto-calculate.
  Parameters live in the URL fragment so they are never sent to the host or in the Referer header
- SEO pages, canonical URLs, Open Graph/Twitter metadata, JSON-LD, `sitemap-index.xml`, `robots.txt`
- Pages render fully without JavaScript (the calculator explains the manual formula in `<noscript>`)

## Project structure

```
public/                 favicon.svg, og-image.png, _headers (Cloudflare Pages headers)
src/components/         TrialCalculator.astro, ResultPanel.astro, Faq.astro
src/layouts/            BaseLayout.astro (meta, canonical, OG, header/footer)
src/lib/date-only.ts    pure date logic + validation (no DOM)
src/lib/calendar-file.ts .ics generation (RFC 5545, CRLF, line folding)
src/lib/analytics.ts    no-op unless a consent-aware gtag is present
src/scripts/            trial-calculator.ts (DOM wiring)
src/pages/              /, /how-trial-periods-work/, /free-trial-cancellation-guide/, /privacy/, /about/, robots.txt
tests/                  Vitest unit tests
```

## Development

Requires Node 22.23.4+ (Astro 7 minimum).

```sh
npm install
npm run dev        # http://localhost:4321
npm test           # unit tests
npm run test:tz    # unit tests in 4 different time zones
npm run build      # astro check + static build into dist/
npm run preview    # serve dist/
```

## Deploying to Cloudflare

`wrangler.jsonc` deploys the site as a Cloudflare Worker serving static assets: `npx wrangler deploy` runs
`npm ci && npm run build` and uploads `dist` (with `_headers` and the custom 404 page).

1. Cloudflare dashboard → Workers & Pages → Create → Import a repository → select this repository.
   Keep the default deploy command `npx wrangler deploy`; no build command is needed.
2. Variables (build): `SITE_URL=https://your-domain.com` (used for canonical URLs, sitemap, robots, OG).
3. Production branch: `main`. Pull requests get preview builds.
4. Settings → Domains & Routes → add your custom domain (HTTPS is automatic).
5. Submit `https://your-domain.com/sitemap-index.xml` in Google Search Console.

## Analytics

No analytics script is included. `src/lib/analytics.ts` already emits `calculator_submit`, `calendar_download`,
`share_click` and `validation_error` (with only coarse values such as a duration bucket – never dates or free text),
but only if `window.gtag` exists. Add GA4 together with a consent solution (Google Consent Mode) for your target
markets, and update `/privacy/` before enabling it.

## Not in the MVP

Accounts, email reminders, service catalogue, price tracking, payments, and a "day 0 / day 1" provider mode.
