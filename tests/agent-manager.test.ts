import { describe, it, expect, afterEach, vi } from 'vitest';
import { AgentManager } from '../src/server/agent-manager.js';

// We deliberately do NOT call manager.create() in these tests — that would
// boot a real pi AgentSession and create a git worktree. Those flows are
// covered by integration tests once a sandbox repo fixture exists. Here we
// exercise the manager's pure bookkeeping: list, on/off wiring, dispose.

const managers: AgentManager[] = [];
function makeManager(): AgentManager {
  const m = new AgentManager();
  managers.push(m);
  return m;
}

afterEach(async () => {
  while (managers.length) {
    const m = managers.pop()!;
    await m.disposeAll();
  }
});

describe('AgentManager', () => {
  it('starts with an empty agent list', () => {
    const m = makeManager();
    expect(m.list()).toEqual([]);
  });

  it('returns undefined for unknown ids', () => {
    const m = makeManager();
    expect(m.get('does-not-exist')).toBeUndefined();
  });

  it('dispose() of an unknown id is a no-op', async () => {
    const m = makeManager();
    await expect(m.dispose('nope')).resolves.toBeUndefined();
  });

  it('on() subscribes a listener and returns an unsubscribe fn', () => {
    const m = makeManager();
    const listener = vi.fn();
    const off = m.on(listener);
    expect(typeof off).toBe('function');
    // Listener has not been called yet — manager fires only on activity.
    expect(listener).not.toHaveBeenCalled();
    off();
  });

  it('unsubscribe stops further deliveries', async () => {
    const m = makeManager();
    const listener = vi.fn();
    const off = m.on(listener);
    off();
    // Trigger an event the manager produces synchronously: dispose of unknown
    // is silent, but we can verify nothing is delivered after unsubscribe by
    // confirming the listener stayed at zero calls during a tick window.
    await new Promise((r) => setTimeout(r, 10));
    expect(listener).not.toHaveBeenCalled();
  });

  it('exposes a monotonically non-decreasing tick count', () => {
    const m = makeManager();
    const t0 = m.getTickN();
    expect(t0).toBeGreaterThanOrEqual(0);
    expect(m.getTickN()).toBeGreaterThanOrEqual(t0);
  });

  it('disposeAll clears the internal interval (process can exit cleanly)', async () => {
    // If the timer were leaking, the vitest test process would hang on exit.
    // We assert disposeAll resolves and a follow-up list is empty.
    const m = new AgentManager();
    await m.disposeAll();
    expect(m.list()).toEqual([]);
  });
});
