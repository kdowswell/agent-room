import type { AgentStatus } from '../client/types';

export const STATUS_META: Record<AgentStatus, { glyph: string; label: string; className: string }> = {
  running: { glyph: '◉', label: 'RUN',   className: 'st-run'   },
  blocked: { glyph: '⊘', label: 'BLOCK', className: 'st-block' },
  idle:    { glyph: '○', label: 'IDLE',  className: 'st-idle'  },
  done:    { glyph: '✓', label: 'DONE',  className: 'st-done'  },
  failed:  { glyph: '✗', label: 'FAIL',  className: 'st-fail'  },
};

export const TOOL_GLYPH: Record<string, string> = {
  read: '▤', edit: '✎', write: '+', grep: '⌕', bash: '$', comment: '"',
};

export function fmtElapsed(ms: number): string {
  const s = Math.floor(ms / 1000);
  if (s < 60) return s + 's';
  const m = Math.floor(s / 60);
  if (m < 60) return m + 'm' + String(s % 60).padStart(2, '0');
  const h = Math.floor(m / 60);
  return h + 'h' + String(m % 60).padStart(2, '0');
}

export function fmtCost(n: number): string { return '$' + n.toFixed(2); }

export function fmtTokens(n: number): string {
  if (n < 1000) return String(n);
  if (n < 1_000_000) return (n / 1000).toFixed(1) + 'k';
  return (n / 1_000_000).toFixed(2) + 'M';
}
