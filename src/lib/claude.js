import Anthropic from '@anthropic-ai/sdk';

export const MODEL = 'claude-sonnet-4-20250514';

let _client = null;
export function client() {
  if (!_client) {
    if (!process.env.ANTHROPIC_API_KEY) {
      throw new Error('ANTHROPIC_API_KEY missing — copy .env.example to .env and set it.');
    }
    _client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  }
  return _client;
}

export async function callClaude({ system, user, maxTokens = 2048, temperature = 0.2 }) {
  const c = client();
  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await c.messages.create({
        model: MODEL,
        max_tokens: maxTokens,
        temperature,
        system,
        messages: [{ role: 'user', content: user }]
      });
      return res.content.map(b => (b.type === 'text' ? b.text : '')).join('');
    } catch (err) {
      lastErr = err;
      const wait = 1000 * Math.pow(2, attempt);
      console.warn(`[claude] attempt ${attempt + 1} failed (${err.message}). retry in ${wait}ms`);
      await new Promise(r => setTimeout(r, wait));
    }
  }
  throw lastErr;
}

export function extractJson(text) {
  if (!text) throw new Error('empty model response');
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const candidate = fence ? fence[1] : text;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('no JSON object found');
  return JSON.parse(candidate.slice(start, end + 1));
}
