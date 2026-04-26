import type { Agent } from '../client/types';
import { STATUS_META, TOOL_GLYPH, fmtElapsed } from './format';

interface Props {
  agent: Agent;
  selected: boolean;
  onClick: () => void;
  accent: string;
  tickN: number;
}

export function AgentCard({ agent, selected, onClick, accent, tickN }: Props) {
  const meta = STATUS_META[agent.status];
  const elapsed = Date.now() - agent.startedAt;
  const last = agent.log[agent.log.length - 1];
  const isLive = agent.status === 'running';

  const lastGlyph = !last
    ? '·'
    : last.kind === 'tool' ? (TOOL_GLYPH[last.tool ?? ''] ?? '·')
    : last.kind === 'think' ? '∴'
    : last.kind === 'block' ? '⊘'
    : last.kind === 'fail'  ? '✗'
    : last.kind === 'human' ? '➤' : '✓';

  return (
    <div
      className={'card ' + meta.className + (selected ? ' selected' : '')}
      onClick={onClick}
      data-screen-label={`agent-${agent.id}`}
    >
      <div className="card-hd">
        <span className={'st-dot ' + meta.className}>{meta.glyph}</span>
        <span className="card-name">{agent.name}</span>
        <span className="card-tag">{agent.archTag}</span>
        <span className="card-time">{fmtElapsed(elapsed)}</span>
      </div>

      <div className="card-task">{agent.task}</div>

      {agent.status === 'blocked' ? (
        <div className="card-now is-block">
          <span className="now-glyph">⊘</span>
          <span className="now-text">needs human</span>
        </div>
      ) : (
        <div className={'card-now k-' + (last?.kind ?? 'tool')}>
          <span className="now-glyph">{lastGlyph}</span>
          <span className="now-text">{last?.text ?? '—'}</span>
          {isLive && <span className="cursor-blk" />}
        </div>
      )}

      {isLive && (
        <div className="card-pulse">
          <div
            className="pulse-fill"
            style={{
              width: 40 + ((idHash(agent.id) * 13 + tickN * 7) % 60) + '%',
              background: accent,
            }}
          />
        </div>
      )}
    </div>
  );
}

function idHash(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(h);
}
