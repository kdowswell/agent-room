import { useMemo } from 'react';
import type { Agent } from '../client/types';
import { AgentCard } from './AgentCard';

interface Props {
  agents: Agent[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  accent: string;
  tickN: number;
  density: string;
}

export function AgentGrid({ agents, selectedId, onSelect, accent, tickN, density }: Props) {
  const conflictIds = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const a of agents) {
      if (a.status !== 'running' && a.status !== 'blocked') continue;
      for (const f of a.filesTouched) {
        if (!m.has(f)) m.set(f, []);
        m.get(f)!.push(a.id);
      }
    }
    const s = new Set<string>();
    m.forEach((ids) => { if (ids.length > 1) ids.forEach((id) => s.add(id)); });
    return s;
  }, [agents]);

  return (
    <div className={'grid grid-' + density}>
      {agents.map((a) => (
        <div key={a.id} className={'grid-cell' + (conflictIds.has(a.id) ? ' has-conflict' : '')}>
          {conflictIds.has(a.id) && (
            <div className="conflict-flag" title="Touching same file as another agent">
              · shared file
            </div>
          )}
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
