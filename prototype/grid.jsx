// agent_room — agent grid components
// The "room" metaphor: each agent is an occupant of a workstation.
// Cards are tiny live-output terminals.

const { useState, useEffect, useRef, useMemo } = React;

// ── Status glyph + meta ──────────────────────────────────────────────────
const STATUS_META = {
  running: { glyph: '◉', label: 'RUN',   className: 'st-run'   },
  blocked: { glyph: '⊘', label: 'BLOCK', className: 'st-block' },
  idle:    { glyph: '○', label: 'IDLE',  className: 'st-idle'  },
  done:    { glyph: '✓', label: 'DONE',  className: 'st-done'  },
  failed:  { glyph: '✗', label: 'FAIL',  className: 'st-fail'  },
};

const TOOL_GLYPH = {
  read:    '▤', edit: '✎', write: '+', grep: '⌕',
  bash:    '$', comment: '"',
};

function fmtElapsed(ms) {
  const s = Math.floor(ms / 1000);
  if (s < 60) return s + 's';
  const m = Math.floor(s / 60);
  if (m < 60) return m + 'm' + String(s % 60).padStart(2, '0');
  const h = Math.floor(m / 60);
  return h + 'h' + String(m % 60).padStart(2, '0');
}

function fmtCost(n) {
  return '$' + n.toFixed(2);
}

function fmtTokens(n) {
  if (n < 1000) return n + '';
  if (n < 1000000) return (n / 1000).toFixed(1) + 'k';
  return (n / 1000000).toFixed(2) + 'M';
}

// ── Agent card ───────────────────────────────────────────────────────────
function AgentCard({ agent, selected, onClick, accent, tickN }) {
  const meta = STATUS_META[agent.status];
  const elapsed = Date.now() - agent.startedAt;

  // One single live line — the most recent action
  const last = agent.log[agent.log.length - 1];
  const isLive = agent.status === 'running';

  // Pick the glyph for the last action
  const lastGlyph = last
    ? (last.kind === 'tool' ? (TOOL_GLYPH[last.tool] || '·')
        : last.kind === 'think' ? '∴'
        : last.kind === 'block' ? '⊘'
        : last.kind === 'fail'  ? '✗'
        : last.kind === 'human' ? '➤' : '✓')
    : '·';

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
        <div className={'card-now k-' + (last?.kind || 'tool')}>
          <span className="now-glyph">{lastGlyph}</span>
          <span className="now-text">{last?.text || '—'}</span>
          {isLive && <span className="cursor-blk" />}
        </div>
      )}

      {/* live activity bar */}
      {isLive && (
        <div className="card-pulse">
          <div className="pulse-fill" style={{
            width: (40 + ((agent.id * 13 + tickN * 7) % 60)) + '%',
            background: accent,
          }} />
        </div>
      )}
    </div>
  );
}

// ── Grid: groups agents by archetype, draws proximity lines ──────────────
function AgentGrid({ agents, selectedId, onSelect, accent, tickN, density }) {
  // Find file-collisions across agents → light up "proximity" links
  const conflicts = useMemo(() => {
    const m = new Map();
    agents.forEach(a => {
      if (a.status !== 'running' && a.status !== 'blocked') return;
      a.filesTouched.forEach(f => {
        if (!m.has(f)) m.set(f, []);
        m.get(f).push(a.id);
      });
    });
    const out = [];
    m.forEach((ids, f) => {
      if (ids.length > 1) out.push({ file: f, ids });
    });
    return out;
  }, [agents.map(a => a.id + ':' + a.filesTouched.length).join('|')]);

  const conflictIds = useMemo(() => {
    const s = new Set();
    conflicts.forEach(c => c.ids.forEach(id => s.add(id)));
    return s;
  }, [conflicts]);

  return (
    <div className={'grid grid-' + density}>
      {agents.map(a => (
        <div key={a.id} className={'grid-cell' + (conflictIds.has(a.id) ? ' has-conflict' : '')}>
          {conflictIds.has(a.id) && <div className="conflict-flag" title="Touching same file as another agent">· shared file</div>}
          <AgentCard
            agent={a}
            selected={a.id === selectedId}
            onClick={() => onSelect(a.id)}
            accent={accent}
            tickN={tickN}
          />
        </div>
      ))}
    </div>
  );
}

Object.assign(window, { AgentCard, AgentGrid, STATUS_META, TOOL_GLYPH, fmtElapsed, fmtCost, fmtTokens });
