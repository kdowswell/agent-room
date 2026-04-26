import type { LogEntry, LogKind } from '../shared/types.js';

// Map pi tool names → the small palette the prototype renders glyphs for.
// Anything unknown maps to "bash" which uses the generic "$" glyph.
const TOOL_NAME_MAP: Record<string, string> = {
  read: 'read',
  view: 'read',
  ls: 'read',
  list: 'read',
  edit: 'edit',
  str_replace: 'edit',
  patch: 'edit',
  write: 'write',
  create: 'write',
  grep: 'grep',
  search: 'grep',
  find: 'grep',
  bash: 'bash',
  exec: 'bash',
  shell: 'bash',
  comment: 'comment',
  review: 'comment',
};

export function mapToolName(name: string | undefined): string {
  if (!name) return 'bash';
  const lower = name.toLowerCase();
  if (TOOL_NAME_MAP[lower]) return TOOL_NAME_MAP[lower];
  for (const k of Object.keys(TOOL_NAME_MAP)) {
    if (lower.includes(k)) return TOOL_NAME_MAP[k];
  }
  return 'bash';
}

export function extractFile(args: any): string | undefined {
  if (!args || typeof args !== 'object') return undefined;
  return args.file_path ?? args.path ?? args.filename ?? args.file ?? undefined;
}

export function verbForTool(tool: string, args: any): string {
  const f = extractFile(args);
  switch (tool) {
    case 'read':  return f ? `read ${f}` : 'read';
    case 'edit':  return f ? `edit ${f}` : 'edit';
    case 'write': return f ? `write ${f}` : 'write';
    case 'grep':  return args?.pattern ? `grep "${shorten(String(args.pattern), 40)}"` : 'grep';
    case 'bash': {
      const cmd = args?.command ?? args?.cmd ?? '';
      return cmd ? `bash $ ${shorten(String(cmd), 60)}` : 'bash';
    }
    case 'comment': return f ? `comment on ${f}` : 'comment';
    default: return tool;
  }
}

export function shorten(s: string, n = 80): string {
  if (s.length <= n) return s;
  return s.slice(0, n - 1) + '…';
}

/**
 * Pi events are unioned by `type`. We accept `unknown` and sniff defensively so
 * a minor version bump on pi doesn't break our log stream.
 */
export interface NormalizedEvent {
  entry?: LogEntry;
  usage?: { input: number; output: number };
  error?: string;
  turnEnded?: boolean;
  /** Set by `agent_end` — the whole prompt() cycle is done, not just one turn. */
  promptEnded?: boolean;
}

export function normalizePiEvent(ev: any, thinkingBuf: { current: string }): NormalizedEvent {
  if (!ev || typeof ev !== 'object') return {};

  switch (ev.type) {
    case 'tool_execution_start': {
      const tool = mapToolName(ev.toolName);
      const text = verbForTool(tool, ev.args);
      const file = extractFile(ev.args);
      return { entry: { t: 0, kind: 'tool', tool, text, file } };
    }
    case 'tool_execution_end': {
      if (ev.isError) {
        const msg = stringifyResult(ev.result);
        return { entry: { t: 0, kind: 'fail', text: shorten(`tool error: ${msg}`, 120) } };
      }
      return {};
    }
    case 'message_update': {
      const inner = ev.assistantMessageEvent;
      if (inner?.type === 'thinking_delta' && typeof inner.delta === 'string') {
        thinkingBuf.current += inner.delta;
      }
      // Flush thinking buffer on text deltas — feels more natural in the UI
      if (inner?.type === 'text_delta' && thinkingBuf.current) {
        const text = thinkingBuf.current.trim();
        thinkingBuf.current = '';
        if (text) return { entry: { t: 0, kind: 'think', text: shorten(text, 200) } };
      }
      return {};
    }
    case 'turn_end': {
      // Flush any leftover thinking
      let entry: LogEntry | undefined;
      if (thinkingBuf.current.trim()) {
        entry = { t: 0, kind: 'think' as LogKind, text: shorten(thinkingBuf.current.trim(), 200) };
        thinkingBuf.current = '';
      }
      // If the assistant produced a final text message on this turn, capture
      // it so the user can see "what did the agent decide?" without diving
      // into the pi session jsonl.
      const finalText = readAssistantText(ev.message);
      if (finalText && !entry) {
        entry = { t: 0, kind: 'done' as LogKind, text: shorten(finalText, 240) };
      } else if (finalText && entry) {
        // We already have a thinking entry; queue the final text as a fail-
        // through. (We can only return one entry per call; the assistant
        // text is more valuable, so override.)
        entry = { t: 0, kind: 'done' as LogKind, text: shorten(finalText, 240) };
      }
      const usage = readUsage(ev.message);
      return { entry, usage, turnEnded: true };
    }
    case 'agent_end': {
      // The entire prompt() cycle is complete — pi will not autoloop further.
      // This is the definitive signal to flip status out of "running".
      return { turnEnded: true, promptEnded: true };
    }
    default:
      return {};
  }
}

function readAssistantText(message: any): string | undefined {
  if (!message) return undefined;
  // pi messages typically have role:'assistant', content: TextContent[]
  const content = message.content;
  if (Array.isArray(content)) {
    const textPart = content.find((c: any) => c?.type === 'text' && typeof c.text === 'string');
    if (textPart?.text) return String(textPart.text).trim();
  }
  if (typeof message.text === 'string') return message.text.trim();
  return undefined;
}

function readUsage(message: any): { input: number; output: number } | undefined {
  const u = message?.usage ?? message?.tokenUsage ?? message?.tokens;
  if (!u) return undefined;
  const input = Number(u.input ?? u.input_tokens ?? u.in ?? 0);
  const output = Number(u.output ?? u.output_tokens ?? u.out ?? 0);
  if (!input && !output) return undefined;
  return { input, output };
}

function stringifyResult(r: any): string {
  if (r == null) return '';
  if (typeof r === 'string') return r;
  try { return JSON.stringify(r); } catch { return String(r); }
}
