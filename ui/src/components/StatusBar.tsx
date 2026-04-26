import { useMemo } from 'react';
import type { Agent } from '../client/types';
import { fmtTokens } from './format';

interface Props {
  agents: Agent[];
  accent: string;
  tickN: number;
  connected: boolean;
}

function Stat({ k, v, cls }: { k: string; v: string | number; cls?: string }) {
  return (
    <div className="stat">
      <span className="stat-k">{k}</span>
      <span className={'stat-v ' + (cls ?? '')}>{v}</span>
    </div>
  );
}

export function StatusBar({ agents, accent, tickN, connected }: Props) {
  const counts = useMemo(() => {
    const c = { running: 0, blocked: 0, idle: 0, done: 0, failed: 0 };
    for (const a of agents) c[a.status]++;
    return c;
  }, [agents]);

  const totalCost = agents.reduce((s, a) => s + a.cost, 0);
  const totalTokens = agents.reduce((s, a) => s + a.tokensIn + a.tokensOut, 0);
  const totalCalls = agents.reduce((s, a) => s + a.toolCalls, 0);
  const filesActive = new Set<string>();
  for (const a of agents) for (const f of a.filesTouched) filesActive.add(f);

  const time = new Date().toLocaleTimeString('en-US', { hour12: false });

  return (
    <header className="topbar">
      <div className="topbar-l">
        <div className="brand">
          <span className="brand-bracket">[</span>
          <span className="brand-name">agent_room</span>
          <span className="brand-bracket">]</span>
          <span className="brand-cursor" style={{ background: accent }} />
        </div>
        <div className="brand-sub">mission control · {time}</div>
      </div>
      <div className="topbar-c">
        <Stat k="RUN" v={counts.running} cls="st-run" />
        <Stat k="BLOCK" v={counts.blocked} cls="st-block" />
        <Stat k="IDLE" v={counts.idle} cls="st-idle" />
        <Stat k="DONE" v={counts.done} cls="st-done" />
        <Stat k="FAIL" v={counts.failed} cls="st-fail" />
        <span className="topbar-sep" />
        <Stat k="$ burn" v={'$' + totalCost.toFixed(2)} />
        <Stat k="tokens" v={fmtTokens(totalTokens)} />
        <Stat k="∎ files" v={filesActive.size} />
        <Stat k="⚒ calls" v={totalCalls} />
      </div>
      <div className="topbar-r">
        <div
          className="live-dot"
          style={{ background: connected ? accent : '#888' }}
          title={connected ? 'connected' : 'disconnected'}
        />
        <span className="live-label">{connected ? 'LIVE' : 'OFFLINE'} · {tickN}</span>
      </div>
    </header>
  );
}
