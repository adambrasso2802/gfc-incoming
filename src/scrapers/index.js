import 'dotenv/config';
import { CACHE_PATH, readJson, writeJsonAtomic } from '../lib/io.js';
import { scrapeSubstack } from './substack.js';
import { scrapeRss } from './rss.js';
import { scrapeReddit } from './reddit.js';

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

function isFresh(timestamp) {
  if (!timestamp) return false;
  return Date.now() - new Date(timestamp).getTime() < CACHE_TTL_MS;
}

async function main() {
  const force = process.argv.includes('--force');
  const existing = await readJson(CACHE_PATH, null);

  if (!force && existing && isFresh(existing.generated_at)) {
    const ageMin = Math.round((Date.now() - new Date(existing.generated_at).getTime()) / 60000);
    console.log(`[scrape] cache fresh (${ageMin}m old, TTL 360m). Use --force to override.`);
    return;
  }

  const merged = existing?.items ? new Map(existing.items.map(i => [i.id, i])) : new Map();

  const runners = [
    { name: 'substack', fn: scrapeSubstack },
    { name: 'rss', fn: scrapeRss },
    { name: 'reddit', fn: scrapeReddit }
  ];

  for (const r of runners) {
    try {
      const fresh = await r.fn();
      let n = 0;
      for (const item of fresh) {
        if (!item || !item.id) continue;
        merged.set(item.id, item);
        n++;
      }
      console.log(`[scrape] ${r.name}: +${n} items`);
    } catch (err) {
      console.error(`[scrape] ${r.name} runner failed: ${err.message}`);
    }
  }

  const items = Array.from(merged.values());
  await writeJsonAtomic(CACHE_PATH, {
    generated_at: new Date().toISOString(),
    count: items.length,
    items
  });
  console.log(`[scrape] wrote ${items.length} items to cache.json`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
