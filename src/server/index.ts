import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import websocket from '@fastify/websocket';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync, statSync } from 'node:fs';

import { AgentManager } from './agent-manager.js';
import { ensureRoot } from './paths.js';
import { readConfig, writeConfig } from './config-store.js';
import { listConfiguredProviders, setApiKey } from './auth.js';
import { isGitRepo } from './workspace.js';
import type {
  Archetype, AuthRequest, CreateAgentRequest, MessageRequest, ServerConfig, WSMessage,
} from '../shared/types.js';

export interface StartOpts {
  port: number;
  uiDir?: string;
}

export async function startServer(opts: StartOpts) {
  ensureRoot();
  const app = Fastify({ logger: false });
  await app.register(websocket);

  const manager = new AgentManager();

  // ── Static UI ─────────────────────────────────────────────────────────
  const uiDir = opts.uiDir ?? defaultUiDir();
  if (uiDir && existsSync(uiDir)) {
    await app.register(fastifyStatic, { root: uiDir, prefix: '/' });
  } else {
    app.get('/', async (_req, reply) => {
      reply.type('text/html').send(`
        <!doctype html><meta charset="utf-8">
        <title>agent_room</title>
        <body style="font-family:ui-monospace,monospace;background:#111;color:#eee;padding:32px">
        <h1>agent_room — UI not built</h1>
        <p>Run <code>npm run build:ui</code> to populate <code>dist/ui/</code>, or <code>npm run dev</code> for dev mode at :5173.</p>
        <p>API is live at <code>/api/agents</code>.</p>
      `);
    });
  }

  // ── REST ──────────────────────────────────────────────────────────────
  app.get('/api/agents', async () => manager.list());

  app.post<{ Body: CreateAgentRequest }>('/api/agents', async (req, reply) => {
    const body = req.body;
    if (!body?.repoPath || !body?.task || !body?.archetype) {
      reply.code(400); return { error: 'repoPath, task, archetype required' };
    }
    const repoPath = resolve(body.repoPath);

    if (!existsSync(repoPath) || !statSync(repoPath).isDirectory()) {
      reply.code(400);
      return {
        error: 'repoPath does not exist or is not a directory',
        repoPath,
      };
    }

    const isGit = await isGitRepo(repoPath);
    if (!isGit && !body.allowNonGit) {
      reply.code(409);
      return {
        error: 'not_a_git_repo',
        message: `${repoPath} is not a git repository. Without git, agent_room cannot create an isolated worktree — the agent would edit your live source tree.`,
        hint: `Run \`git init\` in that directory first, or retry with allowNonGit: true to spawn anyway (no isolation).`,
        repoPath,
        canForce: true,
      };
    }

    const agent = await manager.create({
      repoPath,
      archetype: body.archetype as Archetype,
      task: body.task,
      branch: body.branch,
      modelId: body.model,
    });
    return agent;
  });

  app.delete<{ Params: { id: string } }>('/api/agents/:id', async (req) => {
    await manager.dispose(req.params.id);
    return { ok: true };
  });

  app.post<{ Params: { id: string }; Body: MessageRequest }>(
    '/api/agents/:id/message',
    async (req, reply) => {
      const rec = manager.get(req.params.id);
      if (!rec) { reply.code(404); return { error: 'not found' }; }
      await rec.sendMessage(req.body?.text ?? '');
      return { ok: true };
    },
  );

  for (const action of ['pause', 'resume', 'approve', 'reject'] as const) {
    app.post<{ Params: { id: string } }>(`/api/agents/:id/${action}`, async (req, reply) => {
      const rec = manager.get(req.params.id);
      if (!rec) { reply.code(404); return { error: 'not found' }; }
      await (rec as any)[action]();
      return { ok: true };
    });
  }

  app.get('/api/auth', async () => ({ providers: await listConfiguredProviders() }));
  app.post<{ Body: AuthRequest }>('/api/auth', async (req, reply) => {
    const { provider, apiKey } = req.body ?? ({} as AuthRequest);
    if (!provider || !apiKey) { reply.code(400); return { error: 'provider and apiKey required' }; }
    await setApiKey(provider, apiKey);
    return { ok: true };
  });

  app.get('/api/config', async () => readConfig());
  app.post<{ Body: Partial<ServerConfig> }>('/api/config', async (req) => writeConfig(req.body ?? {}));

  // ── WebSocket ─────────────────────────────────────────────────────────
  // @fastify/websocket@10: handler signature is (socket, request) — the socket
  // IS the WebSocket directly. Older docs / v7 used `conn.socket.send(...)`.
  app.register(async (ws) => {
    ws.get('/ws/stream', { websocket: true }, (socket: any /* WebSocket */) => {
      const send = (m: WSMessage) => {
        try { socket.send(JSON.stringify(m)); } catch { /* ignore */ }
      };

      send({ type: 'agents.snapshot', agents: manager.list() });

      const tickInterval = setInterval(
        () => send({ type: 'tick', n: manager.getTickN() }),
        1000,
      );

      const off = manager.on((m) => {
        if (m.kind === 'update') send({ type: 'agent.update', agent: m.agent });
        else if (m.kind === 'log') send({ type: 'log.append', agentId: m.agentId, entry: m.entry });
        else if (m.kind === 'removed') send({ type: 'agent.removed', agentId: m.agentId });
      });

      socket.on('close', () => { off(); clearInterval(tickInterval); });
    });
  });

  await app.listen({ host: '127.0.0.1', port: opts.port });
  return { app, manager };
}

function defaultUiDir(): string {
  const here = dirname(fileURLToPath(import.meta.url));
  // dist/server/index.js → dist/ui
  return resolve(here, '..', 'ui');
}
