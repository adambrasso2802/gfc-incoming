# Financial Crisis Monitor

Full-stack tool that scrapes finance commentary (Substack, RSS, Reddit), synthesises it with the Claude API into per-category risk views, computes a master risk matrix, and renders an interactive dark-terminal dashboard.

## Commands
- `npm run scrape` — scrape all sources into `src/data/cache.json` (use `-- --force` to bypass 6h TTL)
- `npm run analyse` — call Claude to produce `src/data/analysis.json`
- `npm run dashboard` — Express server on port 3000
- `npm run all` — full cycle

## Conventions
- ESM only (`"type": "module"`). No TypeScript.
- Model: `claude-sonnet-4-20250514`
- Cache TTL: 6 hours, atomic JSON writes
- `.env` is never committed

## Crisis categories
`private_credit`, `cre`, `us_fiscal`, `china`, `ai_bubble`, `banking`, `liquidity`, `derivatives`

Private credit analysis must incorporate Nick Nemeth's "Marked to Fantasy" and "The Hole" arguments with explicit attribution.
