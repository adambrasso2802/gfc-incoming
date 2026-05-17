import 'dotenv/config';
import { CACHE_PATH, ANALYSIS_PATH, readJson, writeJsonAtomic } from '../lib/io.js';
import { CATEGORIES } from '../lib/categories.js';
import { callClaude, extractJson } from '../lib/claude.js';
import { buildMatrix } from './probability.js';

const MAX_CHARS_PER_ITEM = 1500;
const MAX_ITEMS_PER_CATEGORY = 40;

const PRIVATE_CREDIT_ADDENDUM = `
Pay particular attention to Nick Nemeth's "Marked to Fantasy" and "The Hole" arguments:
- "Marked to Fantasy": private credit NAVs are systematically overstated because lenders use mark-to-model rather than mark-to-market. Stress-test: what happens when refinancing walls hit in 2025–2026 and impairments must be recognised?
- "The Hole": the aggregate gap between stated book values and realisable values in a liquidation scenario. Estimate the implied loss magnitude if this reprices.
Weight these arguments appropriately given the author's track record and specificity of claims.
`;

function audienceFor(item) {
  if (item.source === 'substack') return 'specialist';
  if (item.source === 'reddit') return 'retail';
  return 'institutional';
}

function bucketItems(items) {
  const buckets = new Map(CATEGORIES.map(c => [c.id, []]));
  for (const item of items) {
    const cats = item.categories && item.categories.length ? item.categories : [];
    for (const cid of cats) {
      if (buckets.has(cid)) buckets.get(cid).push(item);
    }
  }
  return buckets;
}

function formatSources(items) {
  return items.slice(0, MAX_ITEMS_PER_CATEGORY).map((it, idx) => {
    const audience = audienceFor(it);
    const body = (it.text || '').slice(0, MAX_CHARS_PER_ITEM);
    const quotes = (it.pull_quotes || []).slice(0, 3).join(' | ');
    const comments = (it.comments || []).slice(0, 3).map(c => `  comment(${c.score}): ${c.body.slice(0, 200)}`).join('\n');
    return [
      `[${idx + 1}] (${audience}) ${it.source_name} — ${it.title || '(untitled)'}`,
      `URL: ${it.url}`,
      body,
      quotes ? `Pull quotes: ${quotes}` : '',
      comments ? `Top comments:\n${comments}` : ''
    ].filter(Boolean).join('\n');
  }).join('\n\n---\n\n');
}

function categoryPrompt(category, items) {
  const sourcesText = items.length
    ? formatSources(items)
    : '(No category-tagged sources collected this cycle. Reason from prior macro context and explicitly note the scarcity in your summary.)';
  let prompt = `You are a financial risk analyst. Below is a collection of scraped views on the risk category: ${category.name}.

Sources include institutional commentary, specialist Substack analysis (especially Nick Nemeth / Mispriced Assets on private credit), and retail investor sentiment.

For this category, produce a JSON object with:
- "summary": 3–5 sentence synthesis of the dominant view
- "bull_case": why this risk does NOT materialise into a crisis
- "bear_case": the most credible path to systemic crisis from this risk
- "probability_score": integer 0–100 representing estimated probability of a crisis-level event within 36 months
- "timeline_months": object with keys "base_case", "bear_case", "tail_risk" — each an integer number of months from today
- "key_indicators": array of 3–5 early warning indicators to watch
- "scenario_if_realised": 2–3 sentence description of the knock-on effects if this becomes a crisis
- "source_breakdown": object with keys "institutional", "specialist", "retail" — each a 1–2 sentence summary of what that audience thinks

Sources:
${sourcesText}`;

  if (category.id === 'private_credit') prompt += `\n\n${PRIVATE_CREDIT_ADDENDUM}`;
  prompt += `\n\nRespond with ONLY the JSON object, no prose, no markdown fence.`;
  return prompt;
}

function normaliseCategory(raw, category) {
  const clamp = (v, lo, hi, def) => {
    const n = Number(v);
    if (Number.isFinite(n)) return Math.max(lo, Math.min(hi, Math.round(n)));
    return def;
  };
  return {
    category_id: category.id,
    category_name: category.name,
    summary: String(raw.summary || ''),
    bull_case: String(raw.bull_case || ''),
    bear_case: String(raw.bear_case || ''),
    probability_score: clamp(raw.probability_score, 0, 100, 25),
    timeline_months: {
      base_case: clamp(raw.timeline_months?.base_case, 0, 240, 24),
      bear_case: clamp(raw.timeline_months?.bear_case, 0, 240, 12),
      tail_risk: clamp(raw.timeline_months?.tail_risk, 0, 240, 6)
    },
    key_indicators: Array.isArray(raw.key_indicators) ? raw.key_indicators.map(String).slice(0, 5) : [],
    scenario_if_realised: String(raw.scenario_if_realised || ''),
    source_breakdown: {
      institutional: String(raw.source_breakdown?.institutional || ''),
      specialist: String(raw.source_breakdown?.specialist || ''),
      retail: String(raw.source_breakdown?.retail || '')
    }
  };
}

function sentimentSplit(items) {
  const buckets = { institutional: 0, specialist: 0, retail: 0 };
  for (const it of items) buckets[audienceFor(it)]++;
  return buckets;
}

async function main() {
  const cache = await readJson(CACHE_PATH, null);
  if (!cache || !Array.isArray(cache.items)) {
    throw new Error('No cache.json found. Run `npm run scrape` first.');
  }

  const buckets = bucketItems(cache.items);
  const categories = [];

  for (const cat of CATEGORIES) {
    const items = buckets.get(cat.id) || [];
    console.log(`[analyse] ${cat.id} — ${items.length} items`);
    const user = categoryPrompt(cat, items);
    let parsed;
    try {
      const raw = await callClaude({
        system: 'You are a meticulous financial risk analyst. Return only valid JSON.',
        user,
        maxTokens: 2048
      });
      parsed = extractJson(raw);
    } catch (err) {
      console.warn(`[analyse] ${cat.id} fell back to default: ${err.message}`);
      parsed = {};
    }
    const norm = normaliseCategory(parsed, cat);
    norm.source_counts = sentimentSplit(items);
    norm.source_count_total = items.length;
    categories.push(norm);
  }

  const matrix = await buildMatrix(categories);

  await writeJsonAtomic(ANALYSIS_PATH, {
    generated_at: new Date().toISOString(),
    cache_generated_at: cache.generated_at,
    categories,
    matrix,
    raw_items: cache.items.map(it => ({
      id: it.id,
      source: it.source,
      source_name: it.source_name,
      url: it.url,
      title: it.title,
      published_at: it.published_at || null,
      fetched_at: it.fetched_at,
      categories: it.categories || [],
      excerpt: (it.text || '').slice(0, 200)
    }))
  });
  console.log(`[analyse] wrote analysis.json (${categories.length} categories)`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
