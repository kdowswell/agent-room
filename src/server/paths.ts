import { homedir } from 'node:os';
import { join } from 'node:path';
import { mkdirSync } from 'node:fs';

export const ROOT = process.env.AGENT_ROOM_HOME ?? join(homedir(), '.agent-room');
export const AUTH_FILE = join(ROOT, 'auth.json');
export const CONFIG_FILE = join(ROOT, 'config.json');
export const SESSIONS_DIR = join(ROOT, 'sessions');
export const WORKSPACES_DIR = join(ROOT, 'workspaces');

export function ensureRoot() {
  mkdirSync(ROOT, { recursive: true });
  mkdirSync(SESSIONS_DIR, { recursive: true });
  mkdirSync(WORKSPACES_DIR, { recursive: true });
}
