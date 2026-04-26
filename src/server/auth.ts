import { AuthStorage } from '@mariozechner/pi-coding-agent';
import { AUTH_FILE } from './paths.js';

let _instance: AuthStorage | null = null;

export function getAuthStorage(): AuthStorage {
  if (!_instance) _instance = AuthStorage.create(AUTH_FILE);
  return _instance;
}

export async function setApiKey(provider: string, apiKey: string): Promise<void> {
  const auth = getAuthStorage();
  auth.setRuntimeApiKey(provider, apiKey);
  // Best-effort persist to disk: AuthStorage's exact persisted-key API varies by version,
  // but setRuntimeApiKey at minimum keeps the key in memory for this process.
  const anyAuth = auth as unknown as { setApiKey?: (p: string, k: string) => Promise<void> | void };
  if (typeof anyAuth.setApiKey === 'function') {
    await anyAuth.setApiKey(provider, apiKey);
  }
}

export async function listConfiguredProviders(): Promise<string[]> {
  const auth = getAuthStorage();
  const providers: string[] = [];
  for (const p of ['anthropic', 'openai', 'google', 'groq', 'xai', 'openrouter']) {
    try {
      const key = await auth.getApiKey(p);
      if (key) providers.push(p);
    } catch {
      // ignore
    }
  }
  return providers;
}
