# Financial Crisis Monitor

Scrapes commentary on potential sources of the next financial crisis, synthesises it with the Claude API, scores probabilities and timelines, and serves an interactive dashboard.

## Setup

```bash
npm install
npx playwright install chromium
cp .env.example .env       # add your ANTHROPIC_API_KEY
npm run all
```

Then open http://localhost:3000.

## Scripts
- `npm run scrape` — scrape all configured sources into `src/data/cache.json`
  - `node src/scrapers/index.js --force` bypasses the 6-hour cache TTL
- `npm run analyse` — synthesise cache into `src/data/analysis.json` via Claude
- `npm run dashboard` — start Express dashboard at http://localhost:3000
- `npm run all` — full pipeline

## Sources
- Substack: Mispriced Assets ("Marked to Fantasy", "The Hole", archive discovery)
- RSS: FT, Bloomberg, Reuters, BIS Working Papers
- Reddit JSON: r/investing, r/economics, r/wallstreetbets

## Crisis Categories
`private_credit`, `cre`, `us_fiscal`, `china`, `ai_bubble`, `banking`, `liquidity`, `derivatives`

## Tech
Node ESM, Playwright, Axios + Cheerio, rss-parser, @anthropic-ai/sdk (model `claude-sonnet-4-20250514`), Express, Chart.js.
