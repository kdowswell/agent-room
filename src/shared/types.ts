export type AgentStatus = 'running' | 'blocked' | 'idle' | 'done' | 'failed';
export type Archetype = 'feature' | 'bugfix' | 'test' | 'review';
export type LogKind = 'tool' | 'think' | 'block' | 'fail' | 'done' | 'human';

export interface LogEntry {
  t: number;
  kind: LogKind;
  tool?: string;
  text: string;
  file?: string;
}

export interface Agent {
  id: string;
  name: string;
  arch: Archetype;
  archTag: string;
  status: AgentStatus;
  blockedReason: string | null;
  task: string;
  branch: string;
  startedAt: number;
  cost: number;
  tokensIn: number;
  tokensOut: number;
  toolCalls: number;
  filesTouched: string[];
  primaryFile: string;
  log: LogEntry[];
  cursorOnLine: number;
  workspacePath: string;
}

export type WSMessage =
  | { type: 'agents.snapshot'; agents: Agent[] }
  | { type: 'agent.update'; agent: Agent }
  | { type: 'agent.removed'; agentId: string }
  | { type: 'log.append'; agentId: string; entry: LogEntry }
  | { type: 'tick'; n: number };

export interface CreateAgentRequest {
  repoPath: string;
  archetype: Archetype;
  task: string;
  branch?: string;
  model?: string;
  /** Allow spawning into a non-git directory (no worktree isolation). Default: false. */
  allowNonGit?: boolean;
}

export interface MessageRequest { text: string; }

export interface AuthRequest { provider: string; apiKey: string; }

export interface ServerConfig {
  defaultModel: string;
  defaultRepo: string | null;
  tweaks: Record<string, unknown>;
}
