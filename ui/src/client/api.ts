import type { Agent, Archetype, ServerConfig } from './types';

export class ApiError extends Error {
  status: number;
  body: any;
  constructor(status: number, body: any) {
    super(body?.message ?? body?.error ?? `${status} error`);
    this.status = status;
    this.body = body;
  }
}

async function json<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    let body: any = null;
    try { body = await res.json(); } catch { /* ignore */ }
    throw new ApiError(res.status, body ?? { error: res.statusText });
  }
  return res.json() as Promise<T>;
}

export const api = {
  listAgents: () => json<Agent[]>('/api/agents'),
  createAgent: (body: { repoPath: string; archetype: Archetype; task: string; branch?: string; model?: string; allowNonGit?: boolean }) =>
    json<Agent>('/api/agents', { method: 'POST', body: JSON.stringify(body) }),
  remove: (id: string) => json<{ ok: true }>(`/api/agents/${id}`, { method: 'DELETE' }),
  message: (id: string, text: string) =>
    json<{ ok: true }>(`/api/agents/${id}/message`, { method: 'POST', body: JSON.stringify({ text }) }),
  pause:   (id: string) => json<{ ok: true }>(`/api/agents/${id}/pause`,   { method: 'POST' }),
  resume:  (id: string) => json<{ ok: true }>(`/api/agents/${id}/resume`,  { method: 'POST' }),
  approve: (id: string) => json<{ ok: true }>(`/api/agents/${id}/approve`, { method: 'POST' }),
  reject:  (id: string) => json<{ ok: true }>(`/api/agents/${id}/reject`,  { method: 'POST' }),
  getAuth:  () => json<{ providers: string[] }>('/api/auth'),
  setAuth:  (provider: string, apiKey: string) =>
    json<{ ok: true }>('/api/auth', { method: 'POST', body: JSON.stringify({ provider, apiKey }) }),
  getConfig: () => json<ServerConfig>('/api/config'),
  setConfig: (patch: Partial<ServerConfig>) =>
    json<ServerConfig>('/api/config', { method: 'POST', body: JSON.stringify(patch) }),
};
