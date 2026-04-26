import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { CONFIG_FILE } from './paths.js';
import type { ServerConfig } from '../shared/types.js';

const DEFAULTS: ServerConfig = {
  defaultModel: 'anthropic/claude-sonnet-4-6',
  defaultRepo: null,
  tweaks: {
    dark: true,
    accent: '#fb923c',
    tickSpeedMs: 1600,
    density: 'comfy',
    showProximity: true,
  },
};

export function readConfig(): ServerConfig {
  if (!existsSync(CONFIG_FILE)) return { ...DEFAULTS };
  try {
    const data = JSON.parse(readFileSync(CONFIG_FILE, 'utf8'));
    return { ...DEFAULTS, ...data, tweaks: { ...DEFAULTS.tweaks, ...(data.tweaks ?? {}) } };
  } catch {
    return { ...DEFAULTS };
  }
}

export function writeConfig(patch: Partial<ServerConfig>): ServerConfig {
  const next = { ...readConfig(), ...patch };
  writeFileSync(CONFIG_FILE, JSON.stringify(next, null, 2));
  return next;
}
