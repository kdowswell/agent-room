// Rough per-million-token pricing for cost-display purposes only.
// Authoritative billing is whatever your LLM provider charges.
const PRICES: Record<string, { in: number; out: number }> = {
  'claude-opus-4-5': { in: 15, out: 75 },
  'claude-opus-4-7': { in: 15, out: 75 },
  'claude-sonnet-4-6': { in: 3, out: 15 },
  'claude-haiku-4-5': { in: 1, out: 5 },
  'gpt-4o': { in: 2.5, out: 10 },
  'gpt-4o-mini': { in: 0.15, out: 0.6 },
  'gemini-2.5-pro': { in: 1.25, out: 5 },
};

// Sort keys longest-first so more specific ids (e.g. 'gpt-4o-mini') match
// before shorter prefixes (e.g. 'gpt-4o').
const SORTED_KEYS = Object.keys(PRICES).sort((a, b) => b.length - a.length);

export function estimateCost(modelId: string | undefined, inTok: number, outTok: number): number {
  const id = (modelId ?? '').toLowerCase();
  const key = SORTED_KEYS.find((k) => id.includes(k));
  const price = key ? PRICES[key] : { in: 3, out: 15 };
  return (inTok * price.in + outTok * price.out) / 1_000_000;
}
