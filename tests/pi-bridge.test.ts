import { describe, it, expect } from 'vitest';
import {
  mapToolName,
  extractFile,
  verbForTool,
  shorten,
  normalizePiEvent,
} from '../src/server/pi-bridge.js';

describe('mapToolName', () => {
  it.each([
    ['read', 'read'],
    ['View', 'read'],
    ['ls', 'read'],
    ['str_replace', 'edit'],
    ['Patch', 'edit'],
    ['create', 'write'],
    ['search', 'grep'],
    ['exec', 'bash'],
    ['shell', 'bash'],
    ['review', 'comment'],
  ])('maps %s → %s', (input, expected) => {
    expect(mapToolName(input)).toBe(expected);
  });

  it('falls back to bash for unknown / undefined', () => {
    expect(mapToolName(undefined)).toBe('bash');
    expect(mapToolName('totally-new-tool')).toBe('bash');
  });

  it('matches via substring (e.g., file_read → read)', () => {
    expect(mapToolName('file_read')).toBe('read');
    expect(mapToolName('grep_files')).toBe('grep');
  });
});

describe('extractFile', () => {
  it('finds the file across alias keys', () => {
    expect(extractFile({ file_path: '/a.ts' })).toBe('/a.ts');
    expect(extractFile({ path: '/b.ts' })).toBe('/b.ts');
    expect(extractFile({ filename: 'c.ts' })).toBe('c.ts');
    expect(extractFile({ file: 'd.ts' })).toBe('d.ts');
  });

  it('returns undefined for non-objects / missing', () => {
    expect(extractFile(null)).toBeUndefined();
    expect(extractFile(undefined)).toBeUndefined();
    expect(extractFile('string')).toBeUndefined();
    expect(extractFile({})).toBeUndefined();
  });
});

describe('verbForTool', () => {
  it('formats per-tool verbs', () => {
    expect(verbForTool('read',  { path: 'x.ts' })).toBe('read x.ts');
    expect(verbForTool('edit',  { path: 'x.ts' })).toBe('edit x.ts');
    expect(verbForTool('write', { path: 'x.ts' })).toBe('write x.ts');
    expect(verbForTool('grep',  { pattern: 'foo' })).toBe('grep "foo"');
    expect(verbForTool('bash',  { command: 'ls -la' })).toBe('bash $ ls -la');
    expect(verbForTool('comment', { path: 'pr.md' })).toBe('comment on pr.md');
  });

  it('handles missing args', () => {
    expect(verbForTool('read', {})).toBe('read');
    expect(verbForTool('grep', {})).toBe('grep');
    expect(verbForTool('bash', {})).toBe('bash');
  });

  it('returns unknown tools as-is', () => {
    expect(verbForTool('weird', { path: 'x' })).toBe('weird');
  });

  it('truncates long bash commands', () => {
    const cmd = 'echo ' + 'a'.repeat(200);
    const out = verbForTool('bash', { command: cmd });
    expect(out.startsWith('bash $ ')).toBe(true);
    expect(out.length).toBeLessThanOrEqual('bash $ '.length + 60);
    expect(out.endsWith('…')).toBe(true);
  });
});

describe('shorten', () => {
  it('returns the string unchanged when within limit', () => {
    expect(shorten('hello', 80)).toBe('hello');
    expect(shorten('hello', 5)).toBe('hello');
  });

  it('truncates with ellipsis', () => {
    const out = shorten('abcdefghij', 5);
    expect(out).toHaveLength(5);
    expect(out.endsWith('…')).toBe(true);
  });
});

describe('normalizePiEvent', () => {
  const buf = () => ({ current: '' });

  it('returns {} for nullish or non-object events', () => {
    expect(normalizePiEvent(null, buf())).toEqual({});
    expect(normalizePiEvent(undefined, buf())).toEqual({});
    expect(normalizePiEvent('hi' as any, buf())).toEqual({});
  });

  it('emits a tool entry on tool_execution_start', () => {
    const out = normalizePiEvent(
      { type: 'tool_execution_start', toolName: 'read', args: { path: 'src/x.ts' } },
      buf(),
    );
    expect(out.entry).toMatchObject({ kind: 'tool', tool: 'read', file: 'src/x.ts' });
    expect(out.entry?.text).toContain('read src/x.ts');
  });

  it('emits a fail entry on tool_execution_end with isError', () => {
    const out = normalizePiEvent(
      { type: 'tool_execution_end', isError: true, result: 'boom' },
      buf(),
    );
    expect(out.entry?.kind).toBe('fail');
    expect(out.entry?.text).toContain('boom');
  });

  it('emits nothing on successful tool_execution_end', () => {
    const out = normalizePiEvent({ type: 'tool_execution_end', isError: false }, buf());
    expect(out).toEqual({});
  });

  it('accumulates thinking_delta and flushes on text_delta', () => {
    const b = buf();
    expect(normalizePiEvent(
      { type: 'message_update', assistantMessageEvent: { type: 'thinking_delta', delta: 'I am ' } },
      b,
    )).toEqual({});
    expect(b.current).toBe('I am ');

    expect(normalizePiEvent(
      { type: 'message_update', assistantMessageEvent: { type: 'thinking_delta', delta: 'thinking.' } },
      b,
    )).toEqual({});
    expect(b.current).toBe('I am thinking.');

    const flushed = normalizePiEvent(
      { type: 'message_update', assistantMessageEvent: { type: 'text_delta', delta: 'Hello' } },
      b,
    );
    expect(flushed.entry).toMatchObject({ kind: 'think', text: 'I am thinking.' });
    expect(b.current).toBe('');
  });

  it('text_delta with empty buffer emits nothing', () => {
    const b = buf();
    const out = normalizePiEvent(
      { type: 'message_update', assistantMessageEvent: { type: 'text_delta', delta: 'hi' } },
      b,
    );
    expect(out).toEqual({});
  });

  it('turn_end flushes buffered thinking and reads usage', () => {
    const b = { current: 'leftover thought   ' };
    const out = normalizePiEvent(
      { type: 'turn_end', message: { usage: { input: 100, output: 50 } } },
      b,
    );
    expect(out.turnEnded).toBe(true);
    expect(out.entry).toMatchObject({ kind: 'think', text: 'leftover thought' });
    expect(out.usage).toEqual({ input: 100, output: 50 });
    expect(b.current).toBe('');
  });

  it('turn_end accepts alternative usage shapes', () => {
    expect(normalizePiEvent(
      { type: 'turn_end', message: { tokenUsage: { input_tokens: 1, output_tokens: 2 } } },
      buf(),
    ).usage).toEqual({ input: 1, output: 2 });

    expect(normalizePiEvent(
      { type: 'turn_end', message: { tokens: { in: 5, out: 7 } } },
      buf(),
    ).usage).toEqual({ input: 5, output: 7 });
  });

  it('turn_end with no usage returns undefined usage', () => {
    const out = normalizePiEvent({ type: 'turn_end', message: {} }, buf());
    expect(out.usage).toBeUndefined();
    expect(out.turnEnded).toBe(true);
  });

  it('agent_end signals prompt + turn end without entry/usage', () => {
    // promptEnded marks the entire pi.prompt() cycle as done (no autoloop will
    // resume), distinct from turn_end which can fire mid-loop. AgentRecord
    // uses promptEnded as the definitive signal to flip status to idle.
    const out = normalizePiEvent({ type: 'agent_end' }, buf());
    expect(out).toEqual({ turnEnded: true, promptEnded: true });
  });

  it('returns {} for unknown event types', () => {
    expect(normalizePiEvent({ type: 'something_weird' }, buf())).toEqual({});
  });
});
