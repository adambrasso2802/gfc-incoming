import { chromium } from 'playwright';
import { sleep } from '../lib/io.js';
import { classifyByKeywords } from '../lib/categories.js';

const PRIORITY_POSTS = [
  {
    url: 'https://mispricedmarkets.substack.com/p/marked-to-fantasy',
    title: 'Marked to Fantasy',
    author: 'Nick Nemeth / Mispriced Assets',
    forceCategories: ['private_credit']
  },
  {
    url: 'https://mispricedmarkets.substack.com/p/the-hole',
    title: 'The Hole',
    author: 'Nick Nemeth / Mispriced Assets',
    forceCategories: ['private_credit']
  }
];

const ARCHIVE_URL = 'https://mispricedmarkets.substack.com/archive';
const ARCHIVE_KEYWORDS = [
  'private credit', 'direct lending', 'bdc', 'clo',
  'valuation', 'nav', 'distress', 'default'
];

const REQUEST_DELAY_MS = 2500;

async function scrapePost(page, post) {
  await page.goto(post.url, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await page.waitForTimeout(1500);

  const data = await page.evaluate(() => {
    const root = document.querySelector('article') || document.body;
    const title = (document.querySelector('h1') || {}).innerText || document.title;
    const paragraphs = Array.from(root.querySelectorAll('p, blockquote, h2, h3, li'))
      .map(el => el.innerText.trim())
      .filter(Boolean);
    const pullQuotes = Array.from(root.querySelectorAll('blockquote'))
      .map(el => el.innerText.trim())
      .filter(Boolean);
    const numbers = (root.innerText.match(/\$?\d[\d,.]*\s?(?:%|bn|bps|billion|million|trillion|tn|m|b)?/gi) || []).slice(0, 50);
    return { title, body: paragraphs.join('\n\n'), pullQuotes, numbers };
  });

  return {
    id: post.url,
    source: 'substack',
    source_name: post.author,
    url: post.url,
    title: post.title || data.title,
    fetched_at: new Date().toISOString(),
    text: data.body,
    pull_quotes: data.pullQuotes,
    numbers: data.numbers,
    categories: post.forceCategories || classifyByKeywords(`${data.title}\n${data.body}`)
  };
}

async function discoverArchive(page) {
  try {
    await page.goto(ARCHIVE_URL, { waitUntil: 'domcontentloaded', timeout: 60_000 });
    await page.waitForTimeout(2000);
    const links = await page.evaluate(() => {
      const anchors = Array.from(document.querySelectorAll('a[href*="/p/"]'));
      const seen = new Set();
      const out = [];
      for (const a of anchors) {
        const href = a.href.split('?')[0];
        if (seen.has(href)) continue;
        seen.add(href);
        out.push({ href, text: (a.innerText || '').trim() });
      }
      return out;
    });
    return links.filter(l => {
      const t = l.text.toLowerCase();
      return ARCHIVE_KEYWORDS.some(k => t.includes(k));
    });
  } catch (err) {
    console.warn('[substack] archive discovery failed:', err.message);
    return [];
  }
}

export async function scrapeSubstack() {
  const items = [];
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const ctx = await browser.newContext({
      userAgent: 'Mozilla/5.0 (compatible; FinancialCrisisMonitor/1.0)'
    });
    const page = await ctx.newPage();

    for (const post of PRIORITY_POSTS) {
      try {
        console.log(`[substack] ${post.url}`);
        items.push(await scrapePost(page, post));
      } catch (err) {
        console.warn(`[substack] failed ${post.url}: ${err.message}`);
      }
      await sleep(REQUEST_DELAY_MS);
    }

    const discovered = await discoverArchive(page);
    await sleep(REQUEST_DELAY_MS);
    const seen = new Set(PRIORITY_POSTS.map(p => p.url));
    for (const link of discovered.slice(0, 8)) {
      if (seen.has(link.href)) continue;
      seen.add(link.href);
      try {
        console.log(`[substack] (archive) ${link.href}`);
        items.push(await scrapePost(page, {
          url: link.href,
          title: link.text,
          author: 'Mispriced Assets (archive)'
        }));
      } catch (err) {
        console.warn(`[substack] archive failed ${link.href}: ${err.message}`);
      }
      await sleep(REQUEST_DELAY_MS);
    }
  } finally {
    if (browser) await browser.close();
  }
  return items;
}
