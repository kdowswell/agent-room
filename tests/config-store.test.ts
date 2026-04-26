import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// config-store reads paths.ts which reads process.env.AGENT_ROOM_HOME at import time,
// so we need to set the env var BEFORE importing the module under test.
let TMP_HOME: string;

beforeEach(() => {
  TMP_HOME = mkdtempSync(join(tmpdir(), 'agent-room-test-'));
  process.env.AGENT_ROOM_HOME = TMP_HOME;
});

afterEach(() => {
  rmSync(TMP_HOME, { recursive: true, force: true });
  delete process.env.AGENT_ROOM_HOME;
});

async function freshImport() {
  // paths.ts captures AGENT_ROOM_HOME at module-load, so reset between tests.
  vi.resetModules();
  return await import('../src/server/config-store.js');
}

describe('config-store', () => {
  it('returns defaults when no config file exists', async () => {
    const { readConfig } = await freshImport();
    const cfg = readConfig();
    expect(cfg.defaultModel).toBe('anthropic/claude-sonnet-4-6');
    expect(cfg.defaultRepo).toBeNull();
    expect(cfg.tweaks).toMatchObject({
      dark: true,
      accent: '#fb923c',
      tickSpeedMs: 1600,
      density: 'comfy',
      showProximity: true,
    });
  });

  it('returns defaults when config file is corrupt JSON', async () => {
    writeFileSync(join(TMP_HOME, 'config.json'), '{not json');
    const { readConfig } = await freshImport();
    const cfg = readConfig();
    expect(cfg.defaultModel).toBe('anthropic/claude-sonnet-4-6');
  });

  it('merges persisted config over defaults', async () => {
    writeFileSync(
      join(TMP_HOME, 'config.json'),
      JSON.stringify({ defaultRepo: '/some/path', tweaks: { dark: false } }),
    );
    const { readConfig } = await freshImport();
    const cfg = readConfig();
    expect(cfg.defaultRepo).toBe('/some/path');
    // model still default
    expect(cfg.defaultModel).toBe('anthropic/claude-sonnet-4-6');
    // tweak override + remaining defaults preserved
    expect(cfg.tweaks.dark).toBe(false);
    expect(cfg.tweaks.accent).toBe('#fb923c');
  });

  it('writeConfig persists patch and returns merged result', async () => {
    const { writeConfig, readConfig } = await freshImport();
    const out = writeConfig({ defaultRepo: '/repo/x' });
    expect(out.defaultRepo).toBe('/repo/x');

    const file = join(TMP_HOME, 'config.json');
    expect(existsSync(file)).toBe(true);
    const onDisk = JSON.parse(readFileSync(file, 'utf8'));
    expect(onDisk.defaultRepo).toBe('/repo/x');

    // round-trips through readConfig
    expect(readConfig().defaultRepo).toBe('/repo/x');
  });

  it('writeConfig preserves prior values across patches', async () => {
    const { writeConfig } = await freshImport();
    writeConfig({ defaultRepo: '/repo/a' });
    const out = writeConfig({ defaultModel: 'openai/gpt-4o' });
    expect(out.defaultRepo).toBe('/repo/a');
    expect(out.defaultModel).toBe('openai/gpt-4o');
  });
});
