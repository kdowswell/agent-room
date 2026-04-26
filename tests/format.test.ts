import { describe, it, expect } from 'vitest';
import {
  STATUS_META,
  TOOL_GLYPH,
  fmtElapsed,
  fmtCost,
  fmtTokens,
} from '../ui/src/components/format.js';

describe('STATUS_META', () => {
  it('has an entry for every agent status', () => {
    for (const s of ['running', 'blocked', 'idle', 'done', 'failed'] as const) {
      expect(STATUS_META[s]).toBeDefined();
      expect(STATUS_META[s].glyph).toBeTruthy();
      expect(STATUS_META[s].label).toBeTruthy();
      expect(STATUS_META[s].className).toMatch(/^st-/);
    }
  });
});

describe('TOOL_GLYPH', () => {
  it('exposes glyphs for each known tool palette', () => {
    expect(TOOL_GLYPH.read).toBeTruthy();
    expect(TOOL_GLYPH.edit).toBeTruthy();
    expect(TOOL_GLYPH.write).toBeTruthy();
    expect(TOOL_GLYPH.grep).toBeTruthy();
    expect(TOOL_GLYPH.bash).toBeTruthy();
    expect(TOOL_GLYPH.comment).toBeTruthy();
  });
});

describe('fmtElapsed', () => {
  it('formats sub-minute as Ns', () => {
    expect(fmtElapsed(0)).toBe('0s');
    expect(fmtElapsed(999)).toBe('0s');
    expect(fmtElapsed(1000)).toBe('1s');
    expect(fmtElapsed(59_000)).toBe('59s');
  });

  it('formats minutes with zero-padded seconds', () => {
    expect(fmtElapsed(60_000)).toBe('1m00');
    expect(fmtElapsed(65_000)).toBe('1m05');
    expect(fmtElapsed(125_000)).toBe('2m05');
  });

  it('formats hours with zero-padded minutes', () => {
    expect(fmtElapsed(3_600_000)).toBe('1h00');
    expect(fmtElapsed(3_660_000)).toBe('1h01');
    expect(fmtElapsed(7_320_000)).toBe('2h02');
  });
});

describe('fmtCost', () => {
  it('formats with leading $ and 2 decimals', () => {
    expect(fmtCost(0)).toBe('$0.00');
    expect(fmtCost(0.1)).toBe('$0.10');
    expect(fmtCost(1.235)).toBe('$1.24'); // toFixed rounds
    expect(fmtCost(12.5)).toBe('$12.50');
  });
});

describe('fmtTokens', () => {
  it('formats <1k as raw integers', () => {
    expect(fmtTokens(0)).toBe('0');
    expect(fmtTokens(42)).toBe('42');
    expect(fmtTokens(999)).toBe('999');
  });

  it('formats thousands with one decimal and k suffix', () => {
    expect(fmtTokens(1000)).toBe('1.0k');
    expect(fmtTokens(1500)).toBe('1.5k');
    expect(fmtTokens(999_999)).toBe('1000.0k');
  });

  it('formats millions with two decimals and M suffix', () => {
    expect(fmtTokens(1_000_000)).toBe('1.00M');
    expect(fmtTokens(2_345_678)).toBe('2.35M');
  });
});
