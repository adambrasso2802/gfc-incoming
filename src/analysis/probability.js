import { callClaude, extractJson } from '../lib/claude.js';

const DEFAULT_CONTAGION = {
  private_credit: ['banking', 'liquidity', 'derivatives'],
  cre: ['banking', 'private_credit'],
  us_fiscal: ['liquidity', 'banking'],
  china: ['liquidity', 'derivatives', 'banking'],
  ai_bubble: ['private_credit', 'banking'],
  banking: ['liquidity', 'derivatives'],
  liquidity: ['banking', 'derivatives'],
  derivatives: ['banking', 'liquidity']
};

function fallbackScenarios(weighted) {
  const systemic = Math.max(5, Math.min(70, Math.round(weighted * 0.6)));
  const contained = Math.max(10, Math.min(60, Math.round(weighted * 0.5)));
  const tail = Math.max(3, Math.min(20, Math.round(weighted * 0.2)));
  let soft = 100 - systemic - contained - tail;
  if (soft < 5) {
    const deficit = 5 - soft;
    return normaliseScenarios([
      { name: 'Soft landing', probability: 5, description: 'Growth slows but credit conditions ease and no major institution fails.' },
      { name: 'Contained credit event', probability: Math.max(0, contained - Math.ceil(deficit / 2)), description: 'One sector (likely private credit or CRE) reprices sharply; losses are absorbed without systemic spillover.' },
      { name: 'Systemic crisis', probability: Math.max(0, systemic - Math.floor(deficit / 2)), description: 'Credit losses cascade across banks, NBFIs and funding markets, requiring policy intervention.' },
      { name: 'Black swan / tail risk', probability: tail, description: 'Sovereign or geopolitical shock triggers correlated deleveraging across multiple categories.' }
    ]);
  }
  return normaliseScenarios([
    { name: 'Soft landing', probability: soft, description: 'Growth slows but credit conditions ease and no major institution fails.' },
    { name: 'Contained credit event', probability: contained, description: 'One sector (likely private credit or CRE) reprices sharply; losses are absorbed without systemic spillover.' },
    { name: 'Systemic crisis', probability: systemic, description: 'Credit losses cascade across banks, NBFIs and funding markets, requiring policy intervention.' },
    { name: 'Black swan / tail risk', probability: tail, description: 'Sovereign or geopolitical shock triggers correlated deleveraging across multiple categories.' }
  ]);
}

function normaliseScenarios(scenarios) {
  let total = scenarios.reduce((a, s) => a + (Number(s.probability) || 0), 0);
  if (total <= 0) {
    return scenarios.map((s, i) => ({ ...s, probability: i === 0 ? 100 : 0 }));
  }
  const scaled = scenarios.map(s => ({ ...s, probability: (Number(s.probability) || 0) * 100 / total }));
  const rounded = scaled.map(s => ({ ...s, probability: Math.floor(s.probability) }));
  let drift = 100 - rounded.reduce((a, s) => a + s.probability, 0);
  const remainders = scaled
    .map((s, i) => ({ i, frac: s.probability - Math.floor(s.probability) }))
    .sort((a, b) => b.frac - a.frac);
  for (let k = 0; k < remainders.length && drift > 0; k++, drift--) {
    rounded[remainders[k].i].probability += 1;
  }
  return rounded;
}

export async function buildMatrix(categories) {
  const weighted = Math.round(
    categories.reduce((a, c) => a + c.probability_score, 0) / Math.max(1, categories.length)
  );
  const sortedByProb = [...categories].sort((a, b) => b.probability_score - a.probability_score);
  const topCat = sortedByProb[0];
  const mostLikelyTimeline = topCat?.timeline_months?.base_case ?? 24;

  let scenarios;
  try {
    const summary = categories.map(c =>
      `- ${c.category_id} (${c.probability_score}/100, base ${c.timeline_months.base_case}m): ${c.summary}`
    ).join('\n');
    const raw = await callClaude({
      system: 'You produce concise macro scenario probabilities. Return only valid JSON.',
      user: `Given the per-category risk views below, allocate probabilities across four 36-month macro scenarios so they sum to exactly 100. Respond ONLY with JSON of shape {"scenarios":[{"name":"Soft landing","probability":int,"description":"..."}, {"name":"Contained credit event",...}, {"name":"Systemic crisis",...}, {"name":"Black swan / tail risk",...}]}.

Category views:
${summary}`,
      maxTokens: 1024
    });
    const parsed = extractJson(raw);
    if (Array.isArray(parsed.scenarios) && parsed.scenarios.length === 4) {
      scenarios = normaliseScenarios(parsed.scenarios.map(s => ({
        name: String(s.name || ''),
        probability: Number(s.probability) || 0,
        description: String(s.description || '')
      })));
    }
  } catch (err) {
    console.warn(`[matrix] scenario call failed: ${err.message}`);
  }
  if (!scenarios) scenarios = fallbackScenarios(weighted);

  return {
    generated_at: new Date().toISOString(),
    overall_crisis_probability_36m: weighted,
    most_likely_trigger: topCat?.category_id || null,
    most_likely_timeline_months: mostLikelyTimeline,
    contagion_map: DEFAULT_CONTAGION,
    scenarios
  };
}
