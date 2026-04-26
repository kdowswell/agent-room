import type { Agent, Archetype, LogEntry } from '../shared/types.js';
import { AgentRecord } from './agent-record.js';

type Listener = (msg:
  | { kind: 'snapshot' }
  | { kind: 'update'; agent: Agent }
  | { kind: 'log'; agentId: string; entry: LogEntry }
  | { kind: 'removed'; agentId: string }
) => void;

export class AgentManager {
  private records = new Map<string, AgentRecord>();
  private listeners = new Set<Listener>();
  private tickN = 0;
  private tickTimer?: NodeJS.Timeout;

  constructor() {
    this.tickTimer = setInterval(() => this.tickN++, 1000);
  }

  list(): Agent[] {
    return [...this.records.values()].map((r) => r.agent);
  }

  get(id: string): AgentRecord | undefined {
    return this.records.get(id);
  }

  on(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  private fireUpdate = (a: Agent) => {
    for (const l of this.listeners) l({ kind: 'update', agent: a });
  };

  private fireLog = (id: string, e: LogEntry) => {
    for (const l of this.listeners) l({ kind: 'log', agentId: id, entry: e });
  };

  private fireRemoved = (id: string) => {
    for (const l of this.listeners) l({ kind: 'removed', agentId: id });
  };

  async create(p: { repoPath: string; archetype: Archetype; task: string; branch?: string; modelId?: string; }): Promise<Agent> {
    const taken = new Set([...this.records.values()].map((r) => r.agent.name));
    const rec = new AgentRecord({
      archetype: p.archetype,
      task: p.task,
      repoPath: p.repoPath,
      branch: p.branch,
      modelId: p.modelId,
      takenNames: taken,
      onUpdate: this.fireUpdate,
      onLog: this.fireLog,
    });
    this.records.set(rec.agent.id, rec);
    this.fireUpdate(rec.agent);
    // Fire-and-forget the actual session boot so the HTTP response returns fast.
    rec.start(p.repoPath).catch((err) => {
      const a = rec.agent;
      a.status = 'failed';
      a.log.push({ t: 0, kind: 'fail', text: `start error: ${String(err?.message ?? err)}` });
      a.cursorOnLine = a.log.length - 1;
      this.fireUpdate(a);
    });
    return rec.agent;
  }

  async dispose(id: string): Promise<void> {
    const rec = this.records.get(id);
    if (!rec) return;
    this.records.delete(id);
    await rec.dispose();
    this.fireRemoved(id);
  }

  async disposeAll(): Promise<void> {
    const ids = [...this.records.keys()];
    await Promise.all(ids.map((id) => this.dispose(id)));
    if (this.tickTimer) clearInterval(this.tickTimer);
  }

  getTickN(): number { return this.tickN; }
}
