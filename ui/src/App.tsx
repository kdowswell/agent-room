import { useEffect, useMemo, useState } from 'react';
import type { Agent, AgentStatus, Archetype } from './client/types';
import { api, ApiError } from './client/api';
import { useRoomState } from './client/ws';
import { StatusBar } from './components/StatusBar';
import { AgentGrid } from './components/AgentGrid';
import { Inbox } from './components/Inbox';
import { Drawer } from './components/Drawer';
import { TweaksPanel, useTweaks } from './components/tweaks/TweaksPanel';

type Filter = 'all' | AgentStatus;

const FILTERS: [Filter, string][] = [
  ['all', 'all'], ['running', 'run'], ['blocked', 'block'],
  ['idle', 'idle'], ['done', 'done'], ['failed', 'fail'],
];

export function App() {
  const room = useRoomState();
  const [tweaks, setTweaks] = useTweaks();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [replayIdx, setReplayIdx] = useState<number | null>(null);
  const [defaultRepo, setDefaultRepo] = useState('');
  const [authProviders, setAuthProviders] = useState<string[]>([]);

  // Apply theme + accent
  useEffect(() => {
    document.body.classList.toggle('theme-dark', !!tweaks.dark);
    document.body.classList.toggle('theme-light', !tweaks.dark);
    document.documentElement.style.setProperty('--accent', tweaks.accent);
  }, [tweaks.dark, tweaks.accent]);

  // Initial config + auth
  useEffect(() => {
    api.getConfig().then((c) => { if (c.defaultRepo) setDefaultRepo(c.defaultRepo); }).catch(() => undefined);
    api.getAuth().then((a) => setAuthProviders(a.providers)).catch(() => undefined);
  }, []);

  useEffect(() => { setReplayIdx(null); }, [selectedId]);

  // Auto-select first blocked agent if nothing selected
  useEffect(() => {
    if (selectedId) return;
    const firstBlocked = room.agents.find((a) => a.status === 'blocked');
    if (firstBlocked) setSelectedId(firstBlocked.id);
  }, [room.agents, selectedId]);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: room.agents.length, running: 0, blocked: 0, idle: 0, done: 0, failed: 0 };
    for (const a of room.agents) c[a.status]++;
    return c;
  }, [room.agents]);

  const filtered = useMemo(
    () => filter === 'all' ? room.agents : room.agents.filter((a) => a.status === filter),
    [room.agents, filter],
  );

  const selected: Agent | undefined = room.agents.find((a) => a.id === selectedId) ?? undefined;

  const trySpawn = async (p: { archetype: Archetype; task: string; repoPath: string; allowNonGit?: boolean }) => {
    const a = await api.createAgent(p);
    setSelectedId(a.id);
    api.setConfig({ defaultRepo: p.repoPath }).catch(() => undefined);
    return a;
  };

  const onSpawn = async (p: { archetype: Archetype; task: string; repoPath: string }) => {
    try {
      await trySpawn(p);
    } catch (e) {
      if (e instanceof ApiError && e.body?.error === 'not_a_git_repo' && e.body?.canForce) {
        const ok = confirm(
          `${e.body.message}\n\n${e.body.hint}\n\nSpawn anyway without isolation?`,
        );
        if (ok) {
          try { await trySpawn({ ...p, allowNonGit: true }); }
          catch (err) { alert('Failed to spawn agent: ' + (err as Error).message); }
        }
        return;
      }
      alert('Failed to spawn agent: ' + (e as Error).message);
    }
  };

  return (
    <>
      <StatusBar agents={room.agents} accent={tweaks.accent} tickN={room.tickN} connected={room.connected} />

      <main className="main" data-screen-label="grid">
        <div className="main-hd">
          <div className="main-hd-title">the room <b>· {filtered.length} agents</b></div>
          <div className="main-hd-filters">
            {FILTERS.map(([k, lbl]) => (
              <button
                key={k}
                className={'filter-pill' + (filter === k ? ' is-on' : '')}
                onClick={() => setFilter(k)}
              >{lbl}<span className="pill-n">{counts[k] ?? 0}</span></button>
            ))}
          </div>
        </div>
        {room.agents.length === 0 ? (
          <div className="empty-room">
            <div className="empty-glyph">[ ]</div>
            <div>the room is empty.</div>
            <div className="empty-sub">spawn an agent from the right rail →</div>
          </div>
        ) : (
          <AgentGrid
            agents={filtered}
            selectedId={selectedId}
            onSelect={setSelectedId}
            accent={tweaks.accent}
            tickN={room.tickN}
            density={tweaks.density}
          />
        )}
      </main>

      <Inbox
        agents={room.agents}
        onSelect={setSelectedId}
        onResolve={(id, kind) => kind === 'approve' ? api.approve(id) : api.reject(id)}
        onSpawn={onSpawn}
        defaultRepo={defaultRepo}
        setDefaultRepo={setDefaultRepo}
        accent={tweaks.accent}
      />

      {selected ? (
        <Drawer
          agent={selected}
          onClose={() => setSelectedId(null)}
          onPauseToggle={(id) => {
            const a = room.agents.find((x) => x.id === id);
            if (!a) return;
            if (a.status === 'running') api.pause(id);
            else if (a.status === 'idle') api.resume(id);
          }}
          onSendMessage={(id, text) => api.message(id, text)}
          onRemove={(id) => {
            if (!confirm('Remove this agent and its worktree?')) return;
            api.remove(id);
            if (selectedId === id) setSelectedId(null);
          }}
          accent={tweaks.accent}
          replayIdx={replayIdx}
          setReplayIdx={setReplayIdx}
        />
      ) : (
        <section className="drawer" style={{ height: 80 }}>
          <div className="drawer-empty">— select an agent to inspect —</div>
        </section>
      )}

      <TweaksPanel
        tweaks={tweaks}
        onChange={setTweaks}
        authProviders={authProviders}
        onSetKey={async (provider, apiKey) => {
          await api.setAuth(provider, apiKey);
          const a = await api.getAuth();
          setAuthProviders(a.providers);
        }}
      />
    </>
  );
}
