import { useEffect, useRef, useState } from 'react';
import type { Agent } from '../client/types';
import { STATUS_META, TOOL_GLYPH, fmtCost, fmtElapsed, fmtTokens } from './format';

interface Props {
  agent: Agent;
  onClose: () => void;
  onPauseToggle: (id: string) => void;
  onSendMessage: (id: string, text: string) => void;
  onRemove: (id: string) => void;
  accent: string;
  replayIdx: number | null;
  setReplayIdx: (i: number | null) => void;
}

function KV({ k, v, cls, mono }: { k: string; v: string | number; cls?: string; mono?: boolean }) {
  return (
    <div className="kv">
      <span className="kv-k">{k}</span>
      <span className={'kv-v ' + (cls ?? '') + (mono ? ' mono' : '')}>{v}</span>
    </div>
  );
}

export function Drawer({
  agent, onClose, onPauseToggle, onSendMessage, onRemove, accent, replayIdx, setReplayIdx,
}: Props) {
  const logRef = useRef<HTMLDivElement | null>(null);
  const [draft, setDraft] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [histPos, setHistPos] = useState(-1);

  useEffect(() => { setDraft(''); setHistPos(-1); }, [agent?.id]);

  useEffect(() => {
    if (!logRef.current) return;
    const el = logRef.current.querySelector('.dlog-line.is-cursor') as HTMLElement | null;
    if (el) logRef.current.scrollTop = el.offsetTop - 80;
  }, [replayIdx, agent?.id]);

  const cursor = replayIdx == null ? agent.log.length - 1 : replayIdx;
  const meta = STATUS_META[agent.status];
  const elapsed = Date.now() - agent.startedAt;
  const isLive = agent.status === 'running' && replayIdx == null;
  const totalLines = agent.log.length;

  const canChat = agent.status === 'running' || agent.status === 'blocked' ||
                  agent.status === 'idle'    || agent.status === 'done';
  const isReplay = replayIdx != null;
  const disabled = !canChat || isReplay;
  const placeholder = isReplay
    ? 'replay mode — return to live to send a message'
    : !canChat
      ? `cannot message a ${STATUS_META[agent.status].label.toLowerCase()} agent`
      : agent.status === 'blocked'
        ? `nudge ${agent.name} or answer the request…`
        : agent.status === 'done'
          ? `${agent.name} finished. send a follow-up to continue…`
          : `message ${agent.name}…   (↑ history · ⏎ send)`;

  const submit = () => {
    const text = draft.trim();
    if (!text || disabled) return;
    onSendMessage(agent.id, text);
    setHistory((h) => [...h, text]);
    setHistPos(-1);
    setDraft('');
  };

  return (
    <section className="drawer" data-screen-label="drawer">
      <div className="drawer-hd">
        <div className="drawer-title">
          <span className={'st-dot ' + meta.className}>{meta.glyph}</span>
          <span className="drawer-name">{agent.name}</span>
          <span className="drawer-id">#{agent.id.slice(-3)}</span>
          <span className="drawer-tag">{agent.archTag}</span>
          <span className="drawer-task">{agent.task}</span>
        </div>
        <div className="drawer-actions">
          {agent.status === 'running' && (
            <button className="btn" onClick={() => onPauseToggle(agent.id)}>⏸ pause</button>
          )}
          {agent.status === 'idle' && (
            <button
              className="btn btn-primary"
              style={{ ['--accent' as any]: accent }}
              onClick={() => onPauseToggle(agent.id)}
            >▶ resume</button>
          )}
          <button className="btn" onClick={() => onRemove(agent.id)} title="remove agent and worktree">
            ✕ remove
          </button>
          <button className="btn btn-x" onClick={onClose}>✕</button>
        </div>
      </div>

      <div className="drawer-body">
        <div className="dlog" ref={logRef}>
          {agent.log.map((l, i) => (
            <div
              key={i}
              className={
                'dlog-line k-' + l.kind +
                (i === cursor ? ' is-cursor' : '') +
                (i > cursor ? ' is-future' : '')
              }
              onClick={() => setReplayIdx(i === totalLines - 1 ? null : i)}
            >
              <span className="dlog-num">{String(i).padStart(3, '0')}</span>
              <span className="dlog-glyph">
                {l.kind === 'tool'  ? (TOOL_GLYPH[l.tool ?? ''] ?? '·')
                  : l.kind === 'think' ? '∴'
                  : l.kind === 'block' ? '⊘'
                  : l.kind === 'fail'  ? '✗'
                  : l.kind === 'human' ? '➤' : '✓'}
              </span>
              <span className="dlog-text">{l.text}</span>
              {l.file && <span className="dlog-file">{l.file}</span>}
            </div>
          ))}
          {isLive && (
            <div className="dlog-line k-cursor is-cursor">
              <span className="dlog-num">{String(totalLines).padStart(3, '0')}</span>
              <span className="dlog-glyph">›</span>
              <span className="cursor-blk" />
            </div>
          )}
        </div>

        <div className="dmeta">
          <div className="dmeta-section">
            <div className="dmeta-h">runtime</div>
            <KV k="status" v={meta.label} cls={meta.className} />
            <KV k="branch" v={agent.branch} mono />
            <KV k="started" v={fmtElapsed(elapsed) + ' ago'} />
            <KV k="cwd" v={shortPath(agent.workspacePath)} mono />
          </div>
          <div className="dmeta-section">
            <div className="dmeta-h">economics (estimate)</div>
            <KV k="cost" v={fmtCost(agent.cost)} />
            <KV k="in" v={fmtTokens(agent.tokensIn) + ' tok'} />
            <KV k="out" v={fmtTokens(agent.tokensOut) + ' tok'} />
            <KV k="calls" v={agent.toolCalls} />
          </div>
          <div className="dmeta-section">
            <div className="dmeta-h">files touched ({agent.filesTouched.length})</div>
            {agent.filesTouched.length === 0 && (
              <div className="dmeta-file" style={{ opacity: 0.5 }}>—</div>
            )}
            {agent.filesTouched.map((f) => (
              <div key={f} className="dmeta-file">▤ {f}</div>
            ))}
          </div>
          {agent.blockedReason && (
            <div className="dmeta-section dmeta-block">
              <div className="dmeta-h">⊘ blocked on</div>
              <div className="dmeta-block-text">{agent.blockedReason}</div>
            </div>
          )}
        </div>
      </div>

      <form
        className={'tinput' + (disabled ? ' is-disabled' : '')}
        onSubmit={(e) => { e.preventDefault(); submit(); }}
      >
        <span className="tinput-prompt" style={{ color: disabled ? undefined : accent }}>
          {agent.name}@room <span className="tinput-arrow">›</span>
        </span>
        <input
          className="tinput-field"
          type="text"
          value={draft}
          disabled={disabled}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); }
            else if (e.key === 'ArrowUp' && history.length) {
              e.preventDefault();
              const next = histPos < 0 ? history.length - 1 : Math.max(0, histPos - 1);
              setHistPos(next); setDraft(history[next] || '');
            } else if (e.key === 'ArrowDown' && history.length) {
              e.preventDefault();
              const next = histPos < 0 ? -1 : histPos + 1 >= history.length ? -1 : histPos + 1;
              setHistPos(next); setDraft(next < 0 ? '' : history[next]);
            }
          }}
          autoComplete="off"
          spellCheck={false}
        />
        <span className="tinput-count">{draft.length ? draft.length + 'c' : ''}</span>
        <button
          type="submit"
          className="btn btn-primary tinput-send"
          style={{ ['--accent' as any]: accent }}
          disabled={disabled || !draft.trim()}
        >send ⏎</button>
      </form>

      <div className="scrub">
        <div className="scrub-lbl">replay</div>
        <input
          type="range"
          min={0}
          max={Math.max(0, totalLines - 1)}
          step={1}
          value={cursor < 0 ? 0 : cursor}
          onChange={(e) => {
            const v = Number(e.target.value);
            setReplayIdx(v === totalLines - 1 ? null : v);
          }}
        />
        <div className="scrub-pos">
          step {Math.max(0, cursor) + 1} / {Math.max(1, totalLines)}
          {replayIdx != null && (
            <span className="scrub-live" onClick={() => setReplayIdx(null)}> · return to live →</span>
          )}
        </div>
      </div>
    </section>
  );
}

function shortPath(p: string): string {
  if (!p) return '—';
  return p.length > 40 ? '…' + p.slice(-40) : p;
}
