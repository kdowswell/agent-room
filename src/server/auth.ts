import { AuthStorage } from '@mariozechner/pi-coding-agent';
import { AUTH_FILE } from './paths.js';

let _instance: AuthStorage | null = null;

export function getAuthStorage(): AuthStorage {
  if (!_instance) _instance = AuthStorage.create(AUTH_FILE);
  return _instance;
}

/**
 * Persist an API key to ~/.agent-room/auth.json (file mode 0600).
 * Survives CLI restarts. Pi's setRuntimeApiKey alone is in-memory only.
 */
export async function setApiKey(provider: string, apiKey: string): Promise<void> {
  const auth = getAuthStorage();
  // Disk-persisted credential
  auth.set(provider, { type: 'api_key', key: apiKey });
  // Also set as runtime override so it takes effect immediately for any
  // subsequent getApiKey() call, even before reload().
  auth.setRuntimeApiKey(provider, apiKey);
}

export async function listConfiguredProviders(): Promise<string[]> {
  const auth = getAuthStorage();
  // Refresh from disk so we see keys written by other processes / earlier runs
  auth.reload();
  return auth.list();
}

export async function hasAuth(provider: string): Promise<boolean> {
  return getAuthStorage().hasAuth(provider);
}
