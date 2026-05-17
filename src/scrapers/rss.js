import Parser from 'rss-parser';
import { sleep } from '../lib/io.js';
import { classifyByKeywords } from '../lib/categories.js';

const FEEDS = [
  { name: 'FT', url: 'https://www.ft.com/rss/home', filter: true },
  { name: 'Bloomberg', url: 'https://feeds.bloomberg.com/markets/news.rss', filter: true },
  { name: 'Reuters', url: 'https://feeds.reuters.com/reuters/businessNews', filter: true },
  { name: 'BIS', url: 'https://www.bis.org/doclist/wppubls.rss', filter: false }
];

const KEYWORDS = [
  'private credit', 'direct lending', 'shadow banking',
  'cre', 'commercial real estate',
  'regional bank', 'banking', 'leverage', 'default',
  'recession', 'systemic risk', 'liquidity', 'fiscal',
  'credit', 'derivative', 'china', 'ai bubble'
];

const REQUEST_DELAY_MS = 2500;

function matches(item) {
  const hay = `${item.title || ''} ${item.contentSnippet || item.content || ''}`.toLowerCase();
  return KEYWORDS.some(k => hay.includes(k));
}

export async function scrapeRss() {
  const parser = new Parser({
    timeout: 30_000,
    headers: { 'User-Agent': 'FinancialCrisisMonitor/1.0' }
  });
  const items = [];
  for (const feed of FEEDS) {
    try {
      console.log(`[rss] ${feed.name}`);
      const parsed = await parser.parseURL(feed.url);
      for (const entry of parsed.items || []) {
        if (feed.filter && !matches(entry)) continue;
        const text = entry.contentSnippet || entry.content || entry.summary || '';
        items.push({
          id: entry.guid || entry.link,
          source: 'rss',
          source_name: feed.name,
          url: entry.link,
          title: entry.title,
          fetched_at: new Date().toISOString(),
          published_at: entry.isoDate || entry.pubDate || null,
          text,
          categories: classifyByKeywords(`${entry.title || ''}\n${text}`)
        });
      }
    } catch (err) {
      console.warn(`[rss] ${feed.name} failed: ${err.message}`);
    }
    await sleep(REQUEST_DELAY_MS);
  }
  return items;
}
