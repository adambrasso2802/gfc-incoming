import axios from 'axios';
import { sleep } from '../lib/io.js';
import { classifyByKeywords } from '../lib/categories.js';

const SUBS = [
  { name: 'investing', limit: 50, minUpvotes: 100, focus: null },
  { name: 'economics', limit: 50, minUpvotes: 100, focus: null },
  { name: 'wallstreetbets', limit: 25, minUpvotes: 100, focus: 'macro' }
];

const REQUEST_DELAY_MS = 2500;
const WSB_INCLUDE = ['crash', 'recession', 'macro', 'fed', 'rates', 'crisis', 'inflation', 'debt', 'banking', 'credit', 'china', 'cre', 'ai bubble'];
const WSB_EXCLUDE_TITLE = ['yolo', 'gain porn', 'loss porn', '0dte', 'options play'];

const headers = { 'User-Agent': 'FinancialCrisisMonitor/1.0 (by /u/none)' };

async function fetchJson(url) {
  const res = await axios.get(url, { headers, timeout: 30_000 });
  return res.data;
}

function isWsbRelevant(title) {
  const t = (title || '').toLowerCase();
  if (WSB_EXCLUDE_TITLE.some(x => t.includes(x))) return false;
  return WSB_INCLUDE.some(x => t.includes(x));
}

async function topComments(permalink) {
  try {
    const data = await fetchJson(`https://www.reddit.com${permalink}.json?limit=10&sort=top`);
    const comments = data?.[1]?.data?.children || [];
    return comments
      .filter(c => c.kind === 't1' && c.data && c.data.body)
      .slice(0, 10)
      .map(c => ({ author: c.data.author, score: c.data.score, body: c.data.body }));
  } catch (err) {
    return [];
  }
}

export async function scrapeReddit() {
  const items = [];
  for (const sub of SUBS) {
    try {
      console.log(`[reddit] r/${sub.name}`);
      const data = await fetchJson(`https://www.reddit.com/r/${sub.name}/top.json?t=week&limit=${sub.limit}`);
      const posts = (data?.data?.children || []).map(c => c.data).filter(Boolean);
      for (const p of posts) {
        if (sub.focus === 'macro' && !isWsbRelevant(p.title)) continue;
        const baseText = `${p.title}\n\n${p.selftext || ''}`;
        let comments = [];
        if (p.ups > sub.minUpvotes && p.permalink) {
          await sleep(REQUEST_DELAY_MS);
          comments = await topComments(p.permalink);
        }
        items.push({
          id: `reddit_${p.id}`,
          source: 'reddit',
          source_name: `r/${sub.name}`,
          url: `https://www.reddit.com${p.permalink}`,
          title: p.title,
          fetched_at: new Date().toISOString(),
          published_at: p.created_utc ? new Date(p.created_utc * 1000).toISOString() : null,
          score: p.ups,
          text: baseText,
          comments,
          categories: classifyByKeywords(`${baseText}\n${comments.map(c => c.body).join('\n')}`)
        });
      }
    } catch (err) {
      console.warn(`[reddit] r/${sub.name} failed: ${err.message}`);
    }
    await sleep(REQUEST_DELAY_MS);
  }
  return items;
}
