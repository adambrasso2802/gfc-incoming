export const CATEGORIES = [
  { id: 'private_credit', name: 'Private credit / direct lending valuation collapse',
    keywords: ['private credit', 'direct lending', 'bdc', 'business development company', 'mark-to-model', 'nav', 'cov-lite', 'covenant-lite', 'middle market loan'] },
  { id: 'cre', name: 'Commercial real estate distress',
    keywords: ['commercial real estate', 'cre', 'office vacancy', 'cmbs', 'office tower', 'multifamily distress', 'real estate refinancing'] },
  { id: 'us_fiscal', name: 'US sovereign debt / fiscal dominance',
    keywords: ['us debt', 'fiscal dominance', 'treasury', 'deficit', 'sovereign debt', 'budget deficit', 'debt ceiling', 'bond auction'] },
  { id: 'china', name: 'China credit / property sector contagion',
    keywords: ['china', 'evergrande', 'country garden', 'lgfv', 'chinese property', 'pboc', 'yuan'] },
  { id: 'ai_bubble', name: 'AI capex bubble / tech leverage unwind',
    keywords: ['ai bubble', 'ai capex', 'nvidia', 'data center', 'hyperscaler', 'gpu', 'tech bubble', 'magnificent seven'] },
  { id: 'banking', name: 'Systemic banking stress (regional banks, Basel)',
    keywords: ['regional bank', 'bank stress', 'basel', 'svb', 'first republic', 'deposit flight', 'banking crisis', 'fdic'] },
  { id: 'liquidity', name: 'Liquidity crisis / dollar funding squeeze',
    keywords: ['liquidity', 'dollar funding', 'repo', 'swap line', 'reverse repo', 'funding squeeze', 'sofr'] },
  { id: 'derivatives', name: 'Derivatives / shadow banking / interconnectedness',
    keywords: ['derivatives', 'shadow banking', 'hedge fund', 'basis trade', 'archegos', 'counterparty', 'clearing'] }
];

export const CATEGORY_IDS = CATEGORIES.map(c => c.id);

export function classifyByKeywords(text) {
  if (!text) return [];
  const lower = text.toLowerCase();
  const hits = [];
  for (const cat of CATEGORIES) {
    if (cat.keywords.some(k => lower.includes(k))) hits.push(cat.id);
  }
  return hits;
}
