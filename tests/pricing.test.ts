import { describe, it, expect } from 'vitest';
import { estimateCost } from '../src/server/pricing.js';

describe('estimateCost', () => {
  it('returns 0 for zero tokens', () => {
    expect(estimateCost('claude-sonnet-4-6', 0, 0)).toBe(0);
  });

  it('prices Sonnet at $3 in / $15 out per million tokens', () => {
    // 1M in @ $3, 1M out @ $15 → $18
    expect(estimateCost('anthropic/claude-sonnet-4-6', 1_000_000, 1_000_000)).toBeCloseTo(18, 5);
  });

  it('prices Opus higher than Sonnet', () => {
    const sonnet = estimateCost('claude-sonnet-4-6', 1_000_000, 1_000_000);
    const opus   = estimateCost('claude-opus-4-5',   1_000_000, 1_000_000);
    expect(opus).toBeGreaterThan(sonnet);
  });

  // Substring matching is resolved by checking longer keys first, so
  // 'gpt-4o-mini' is priced with its own entry ($0.15 in / $0.60 out) and
  // 'gpt-4o' is priced with its own entry ($2.50 in / $10 out). The mini
  // model is correctly cheaper than the full 4o model.
  it('prices gpt-4o-mini distinctly from gpt-4o (no substring collision)', () => {
    const big   = estimateCost('gpt-4o',      1_000_000, 1_000_000);
    const small = estimateCost('gpt-4o-mini', 1_000_000, 1_000_000);
    expect(small).toBeLessThan(big);
    expect(small).toBeCloseTo(0.75, 5);
    expect(big).toBeCloseTo(12.5, 5);
  });

  it('matches model id case-insensitively and on substring', () => {
    const a = estimateCost('Anthropic/Claude-Sonnet-4-6', 1000, 1000);
    const b = estimateCost('claude-sonnet-4-6',           1000, 1000);
    expect(a).toBeCloseTo(b, 10);
  });

  it('falls back to default pricing for unknown model', () => {
    // unknown model → default { in: 3, out: 15 } (Sonnet-equivalent)
    const unknown = estimateCost('mystery/zeta-9000', 1_000_000, 1_000_000);
    const sonnet  = estimateCost('claude-sonnet-4-6', 1_000_000, 1_000_000);
    expect(unknown).toBeCloseTo(sonnet, 10);
  });

  it('falls back when modelId is undefined', () => {
    expect(estimateCost(undefined, 1_000_000, 0)).toBeCloseTo(3, 5);
  });

  it('scales linearly with token counts', () => {
    const single = estimateCost('claude-sonnet-4-6', 1000, 500);
    const tenx   = estimateCost('claude-sonnet-4-6', 10_000, 5000);
    expect(tenx).toBeCloseTo(single * 10, 10);
  });
});
