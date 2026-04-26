import { createAgentSession, SessionManager } from '@mariozechner/pi-coding-agent';
import type { Agent, Archetype, LogEntry } from '../shared/types.js';
import { getAuthStorage, hasAuth } from './auth.js';
import { createWorktree, removeWorktree, type WorktreeInfo } from './workspace.js';
import { normalizePiEvent } from './pi-bridge.js';
import { estimateCost } from './pricing.js';

const ARCH_TAG: Record<Archetype, string> = {
  feature: 'FEAT', bugfix: 'FIX', test: 'TEST', review: 'REV',
};

const NAME_POOL = [
  'orca','finch','lynx','otter','heron','mantis','wren','kit',
  'sable','koda','tanuki','shrike','pika','fennec','civet','genet',
  'ibis','caracal','serval','margay','cacomistle','olingo','zorilla','binturong',
];

let _seq = 0;
function nextId(): string { return `a${(++_seq).toString(36)}${Date.now().toString(36).slice(-4)}`; }

function extractErrorMessage(ev: any): string | undefined {
  if (!ev || typeof ev !== 'object') return undefined;
  // pi event types known to carry errors:
  // - compaction_end { errorMessage?, aborted, willRetry }
  // - auto_retry_start { errorMessage }
  // - auto_retry_end { finalError? }
  if (typeof ev.errorMessage === 'string' && ev.errorMessage) return `pi: ${ev.errorMessage}`;
  if (typeof ev.finalError === 'string' && ev.finalError) return `pi: ${ev.finalError}`;
  // generic { type: 'error', error: ... } shape
  if (ev.type === 'error') {
    const msg = ev.error?.message ?? ev.message ?? ev.error;
    if (msg) return `pi error: ${String(msg)}`;
  }
  return undefined;
}

function providerFromModel(modelId: string | undefined): string | undefined {
  if (!modelId) return undefined;
  const lower = modelId.toLowerCase();
  if (lower.includes('/')) return lower.split('/')[0];
  if (lower.startsWith('claude')) return 'anthropic';
  if (lower.startsWith('gpt') || lower.startsWith('o1') || lower.startsWith('o3')) return 'openai';
  if (lower.startsWith('gemini')) return 'google';
  return undefined;
}
function pickName(taken: Set<string>): string {
  for (const n of NAME_POOL) if (!taken.has(n)) return n;
  return `agent-${_seq}`;
}

export type AgentEventHandler = (kind: 'update', agent: Agent) => void | ((kind: 'log', agentId: string, entry: LogEntry) => void);

export interface AgentRecordParams {
  archetype: Archetype;
  task: string;
  repoPath: string;
  branch?: string;
  modelId?: string;
  takenNames: Set<string>;
  onUpdate: (agent: Agent) => void;
  onLog: (agentId: string, entry: LogEntry) => void;
}

/**
 * One agent in the room: wraps a pi AgentSession + the normalized state the UI consumes.
 */
export class AgentRecord {
  readonly agent: Agent;
  private session: any;          // pi AgentSession (typed loosely for cross-version safety)
  private worktree!: WorktreeInfo;
  private thinkingBuf = { current: '' };
  private modelId?: string;
  private onUpdate: (a: Agent) => void;
  private onLog: (id: string, e: LogEntry) => void;
  private disposed = false;
  /**
   * Latches true on the first `agent_end` after productive work. Marks the
   * agent's *original* task as done. Subsequent prompt-ends (after the user
   * sends a follow-up) flip to `idle` instead, because by then the agent is
   * mid-conversation rather than fresh from a completed job.
   */
  private hasCompletedOnce = false;

  constructor(params: AgentRecordParams) {
    const id = nextId();
    const name = pickName(params.takenNames);
    const archTag = ARCH_TAG[params.archetype];
    const branch = params.branch ?? `${archTag.toLowerCase()}/${name}-${id.slice(-3)}`;
    this.modelId = params.modelId;
    this.onUpdate = params.onUpdate;
    this.onLog = params.onLog;

    this.agent = {
      id, name, arch: params.archetype, archTag,
      status: 'idle',
      blockedReason: null,
      task: params.task,
      branch,
      startedAt: Date.now(),
      cost: 0, tokensIn: 0, tokensOut: 0, toolCalls: 0,
      filesTouched: [], primaryFile: '',
      log: [], cursorOnLine: -1,
      workspacePath: '',
    };
  }

  async start(repoPath: string): Promise<void> {
    // Pre-flight: make sure SOME provider is configured. Without this pi's
    // prompt() rejects asynchronously, agent_end fires, and our normalizer
    // flips status back to idle — making it look like the agent silently
    // never started.
    const provider = providerFromModel(this.modelId) ?? 'anthropic';
    if (!(await hasAuth(provider))) {
      this.appendLog({
        t: 0, kind: 'fail',
        text: `no API key configured for "${provider}". Open the Tweaks panel (⚙) and save your key, then re-spawn.`,
      });
      this.agent.status = 'failed';
      this.onUpdate(this.agent);
      return;
    }

    this.worktree = await createWorktree(repoPath, this.agent.id, this.agent.branch);
    this.agent.workspacePath = this.worktree.path;

    const authStorage = getAuthStorage();
    const result = await createAgentSession({
      cwd: this.worktree.path,
      authStorage,
      sessionManager: SessionManager.create(this.worktree.path),
    });
    this.session = result.session;

    this.session.subscribe((ev: any) => this.handleEvent(ev));

    this.appendLog({ t: 0, kind: 'tool', tool: 'read', text: `started in ${this.worktree.path}` });
    this.setStatus('running');

    // Kick off the task. prompt() resolves once the turn completes.
    this.session.prompt(this.agent.task).catch((err: any) => {
      this.appendLog({ t: 0, kind: 'fail', text: `prompt error: ${String(err?.message ?? err)}` });
      this.setStatus('failed');
    });
  }

  private handleEvent(ev: any) {
    if (this.disposed) return;

    // Capture any error-shaped event types pi emits (auth rejections, LLM
    // errors, retry exhaustion) so we don't silently flip to idle.
    const errMsg = extractErrorMessage(ev);
    if (errMsg) {
      this.appendLog({ t: 0, kind: 'fail', text: errMsg });
      this.setStatus('failed');
      return;
    }

    const out = normalizePiEvent(ev, this.thinkingBuf);
    if (out.entry) {
      if (out.entry.kind === 'tool') {
        this.agent.toolCalls += 1;
        if (out.entry.file && !this.agent.filesTouched.includes(out.entry.file)) {
          this.agent.filesTouched.push(out.entry.file);
          if (!this.agent.primaryFile) this.agent.primaryFile = out.entry.file;
        }
      }
      this.appendLog(out.entry);
    }
    if (out.usage) {
      this.agent.tokensIn += out.usage.input;
      this.agent.tokensOut += out.usage.output;
      this.agent.cost += estimateCost(this.modelId, out.usage.input, out.usage.output);
      this.onUpdate(this.agent);
    }
    // promptEnded comes only from agent_end — the whole pi.prompt() cycle is
    // finished, no autoloop will resume. This is the definitive terminal
    // signal for one prompt cycle. turn_end alone may fire mid-loop while pi
    // is about to start another turn (steering messages, tool follow-ups),
    // so don't act on it.
    if (out.promptEnded && !this.disposed && this.agent.status === 'running') {
      if (this.agent.tokensIn === 0 && this.agent.tokensOut === 0 && this.agent.toolCalls === 0) {
        this.appendLog({
          t: 0, kind: 'fail',
          text: 'agent ended without making any progress — likely an invalid API key, network error, or model rejection. Check the saved key.',
        });
        this.setStatus('failed');
      } else if (!this.hasCompletedOnce) {
        // First successful prompt cycle ⇒ task done. Latches so a follow-up
        // doesn't keep re-flipping us to "done".
        this.hasCompletedOnce = true;
        this.setStatus('done');
      } else {
        // Subsequent prompt-ends after a follow-up message ⇒ idle (active
        // conversation, awaiting next instruction).
        this.setStatus('idle');
      }
    }
  }

  private appendLog(entry: LogEntry) {
    this.agent.log.push(entry);
    this.agent.cursorOnLine = this.agent.log.length - 1;
    this.onLog(this.agent.id, entry);
  }

  private setStatus(s: Agent['status'], reason: string | null = null) {
    this.agent.status = s;
    this.agent.blockedReason = reason;
    this.onUpdate(this.agent);
  }

  async sendMessage(text: string): Promise<void> {
    this.appendLog({ t: 0, kind: 'human', text: `human: ${text}` });
    if (!this.session) return;
    if (this.session.isStreaming) {
      await this.session.steer(text);
    } else {
      this.setStatus('running');
      this.session.prompt(text).catch((err: any) => {
        this.appendLog({ t: 0, kind: 'fail', text: `prompt error: ${String(err?.message ?? err)}` });
        this.setStatus('failed');
      });
    }
  }

  async pause(): Promise<void> {
    if (this.session?.isStreaming) await this.session.abort();
    this.setStatus('idle');
  }

  async resume(): Promise<void> {
    if (this.agent.status === 'running') return;
    this.setStatus('running');
    this.session.prompt('continue').catch((err: any) => {
      this.appendLog({ t: 0, kind: 'fail', text: `prompt error: ${String(err?.message ?? err)}` });
      this.setStatus('failed');
    });
  }

  async approve(): Promise<void> {
    if (this.agent.status !== 'blocked') return;
    this.appendLog({ t: 0, kind: 'human', text: 'human: approved. resuming.' });
    await this.resume();
  }

  async reject(): Promise<void> {
    if (this.agent.status !== 'blocked') return;
    this.appendLog({ t: 0, kind: 'human', text: 'human: rejected. stopping.' });
    this.setStatus('idle');
  }

  async dispose(): Promise<void> {
    this.disposed = true;
    try { await this.session?.abort?.(); } catch { /* ignore */ }
    try { this.session?.dispose?.(); } catch { /* ignore */ }
    if (this.worktree) await removeWorktree(this.worktree).catch(() => undefined);
  }
}
