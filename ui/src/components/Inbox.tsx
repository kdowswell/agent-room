import type { Agent, Archetype } from '../client/types';

interface Props {
  agents: Agent[];
  onSelect: (id: string) => void;
  onResolve: (id: string, kind: 'approve' | 'reject') => void;
  onSpawn: (p: { archetype: Archetype; task: string; repoPath: string }) => void;
  defaultRepo: string;
  setDefaultRepo: (s: string) => void;
  accent: string;
}

export function Inbox({ agents, onSelect, onResolve, onSpawn, defaultRepo, setDefaultRepo, accent }: Props) {
  const blocked = agents.filter((a) => a.status === 'blocked');

  return (
    <aside className="inbox">
      <div className="inbox-hd">
        <span className="inbox-title">requests/</span>
        <span className="inbox-count">{blocked.length}</span>
      </div>
      {blocked.length === 0 && <div className="inbox-empty">— no requests pending —</div>}
      {blocked.map((a) => (
        <div key={a.id} className="inbox-item" onClick={() => onSelect(a.id)}>
          <div className="inbox-item-hd">
            <span className="inbox-name">{a.name}</span>
            <span className="inbox-tag">{a.archTag}</span>
            <span className="inbox-id">#{a.id.slice(-3)}</span>
          </div>
          <div className="inbox-reason">{a.blockedReason}</div>
          <div className="inbox-actions">
            <button
              className="btn btn-primary"
              style={{ ['--accent' as any]: accent }}
              onClick={(e) => { e.stopPropagation(); onResolve(a.id, 'approve'); }}
            >approve</button>
            <button className="btn" onClick={(e) => { e.stopPropagation(); onResolve(a.id, 'reject'); }}>
              reject
            </button>
            <button className="btn" onClick={(e) => { e.stopPropagation(); onSelect(a.id); }}>
              view →
            </button>
          </div>
        </div>
      ))}

      <div className="inbox-hd inbox-hd-2">
        <span className="inbox-title">spawn/</span>
      </div>
      <SpawnForm onSpawn={onSpawn} defaultRepo={defaultRepo} setDefaultRepo={setDefaultRepo} accent={accent} />

      <div className="inbox-hd inbox-hd-2">
        <span className="inbox-title">hints/</span>
      </div>
      <div className="inbox-hint">
        <span className="hint-glyph">∴</span>
        <span>Each agent runs in its own git worktree under <code>~/.agent-room/workspaces/</code>.</span>
      </div>
      <div className="inbox-hint">
        <span className="hint-glyph">∴</span>
        <span>Set your <code>ANTHROPIC_API_KEY</code> via the Tweaks panel before spawning agents.</span>
      </div>
    </aside>
  );
}

function SpawnForm({
  onSpawn, defaultRepo, setDefaultRepo, accent,
}: { onSpawn: Props['onSpawn']; defaultRepo: string; setDefaultRepo: (s: string) => void; accent: string }) {
  return (
    <form
      className="spawn-form"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        const repoPath = String(fd.get('repoPath') || defaultRepo).trim();
        const task = String(fd.get('task') || '').trim();
        const archetype = String(fd.get('archetype') || 'feature') as Archetype;
        if (!repoPath || !task) return;
        setDefaultRepo(repoPath);
        onSpawn({ archetype, task, repoPath });
        (e.currentTarget.elements.namedItem('task') as HTMLInputElement).value = '';
      }}
    >
      <input
        name="repoPath" className="spawn-input" placeholder="absolute repo path"
        defaultValue={defaultRepo} spellCheck={false}
      />
      <input
        name="task" className="spawn-input" placeholder="task for the agent…"
        spellCheck={false} required
      />
      <div className="spawn-row">
        <select name="archetype" className="spawn-select" defaultValue="feature">
          <option value="feature">FEAT</option>
          <option value="bugfix">FIX</option>
          <option value="test">TEST</option>
          <option value="review">REV</option>
        </select>
        <button
          type="submit"
          className="btn btn-primary"
          style={{ ['--accent' as any]: accent, flex: 1 }}
        >+ spawn agent</button>
      </div>
    </form>
  );
}
