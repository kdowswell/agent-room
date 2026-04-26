import { useEffect, useRef, useState } from 'react';
import type { Agent, WSMessage } from './types';

export interface RoomState {
  agents: Agent[];
  tickN: number;
  connected: boolean;
}

function applyMessage(state: RoomState, msg: WSMessage): RoomState {
  switch (msg.type) {
    case 'agents.snapshot': return { ...state, agents: msg.agents };
    case 'agent.update': {
      const i = state.agents.findIndex((a) => a.id === msg.agent.id);
      if (i < 0) return { ...state, agents: [...state.agents, msg.agent] };
      const next = state.agents.slice();
      next[i] = msg.agent;
      return { ...state, agents: next };
    }
    case 'agent.removed':
      return { ...state, agents: state.agents.filter((a) => a.id !== msg.agentId) };
    case 'log.append': {
      const i = state.agents.findIndex((a) => a.id === msg.agentId);
      if (i < 0) return state;
      const next = state.agents.slice();
      const a = { ...next[i], log: [...next[i].log, msg.entry] };
      a.cursorOnLine = a.log.length - 1;
      next[i] = a;
      return { ...state, agents: next };
    }
    case 'tick': return { ...state, tickN: msg.n };
    default: return state;
  }
}

export function useRoomState(): RoomState {
  const [state, setState] = useState<RoomState>({ agents: [], tickN: 0, connected: false });
  const sock = useRef<WebSocket | null>(null);

  useEffect(() => {
    let stopped = false;
    let backoff = 500;
    const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws/stream`;

    const connect = () => {
      if (stopped) return;
      const ws = new WebSocket(url);
      sock.current = ws;
      ws.onopen = () => { backoff = 500; setState((s) => ({ ...s, connected: true })); };
      ws.onclose = () => {
        setState((s) => ({ ...s, connected: false }));
        if (!stopped) {
          backoff = Math.min(backoff * 2, 5000);
          setTimeout(connect, backoff);
        }
      };
      ws.onmessage = (ev) => {
        try { setState((s) => applyMessage(s, JSON.parse(ev.data))); }
        catch { /* ignore */ }
      };
    };

    connect();
    return () => { stopped = true; sock.current?.close(); };
  }, []);

  return state;
}
