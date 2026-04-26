# agent_room

Mission-control dashboard for AI coding agents. Run a fleet of [pi-coding-agent](https://github.com/badlogic/pi-mono/tree/main/packages/coding-agent) sessions in parallel against your local repos and supervise them through a terminal/htop-style web UI.

```
[ agent_room ]   mission control            RUN 4   BLOCK 1   IDLE 2   $ burn $1.42
─────────────────────────────────────────────────────────────────────────────────────
 ◉ orca    FEAT  3m12s    ▤ read src/checkout/PaymentForm.tsx
 ⊘ finch   FIX   8m04s    needs human
 ◉ heron   TEST  1m30s    ✎ edit tests/auth.test.ts
 ○ lynx    REV   12m      —
```

## What it does

- Spawns multiple `AgentSession` instances side-by-side, one per task.
- Each agent gets its own **git worktree** under `~/.agent-room/workspaces/`, so two agents on the same repo can't stomp on each other's working tree.
- Streams every tool call, thinking trace, and turn boundary into a live timeline you can scrub through.
- Lets you **steer** a running agent with `session.steer()` from a terminal-style input bar.
- Tracks token usage and a rough cost estimate per agent and across the fleet.

## Install

Requires Node 20+ and `git` on PATH.

```sh
npm i -g agent-room
agent-room
```

Or run without installing:

```sh
npx agent-room
```

The CLI starts a local server on `http://localhost:7878` and opens it in your browser.

## First-run setup

1. Open the **Tweaks** panel (cog button, lower-right).
2. Paste your Anthropic API key under **API keys → anthropic**. Keys are kept under `~/.agent-room/auth.json` (file mode `0600`) and never leave your machine.
3. In the right rail, fill in:
   - **Repo path** — absolute path to a git repo on your machine.
   - **Task** — what the agent should do.
   - **Archetype** — `FEAT`, `FIX`, `TEST`, or `REV` (purely cosmetic — affects tag and default branch name).
4. Click **+ spawn agent**.

## How it works

```
┌─ Browser (localhost:7878) ─────────────────┐
│  React UI (Vite)                           │
│  WebSocket ←→ live agent state             │
│  REST       → spawn / pause / message      │
└──────────────┬─────────────────────────────┘
               │
┌──────────────▼─────────────────────────────┐
│  Local Node CLI                            │
│  Fastify HTTP + WS                         │
│  AgentManager → N × AgentRecord            │
│  WorkspaceManager → git worktrees          │
└──────────────┬─────────────────────────────┘
               │ @mariozechner/pi-coding-agent
┌──────────────▼─────────────────────────────┐
│  N × pi AgentSession                       │
│  cwd = ~/.agent-room/workspaces/<repo>/    │
│         agents/<agentId>/                  │
└────────────────────────────────────────────┘
```

State lives under `~/.agent-room/`:

| path                       | what                                                            |
|----------------------------|-----------------------------------------------------------------|
| `auth.json`                | provider API keys (file mode `0600`)                            |
| `config.json`              | tweaks panel state, default repo, default model                 |
| `sessions/`                | pi `SessionManager` JSONL files for replay/resume               |
| `workspaces/<repo>/agents/<id>/` | one git worktree per running agent                       |

Override the root by setting `AGENT_ROOM_HOME=/path/to/state`.

## CLI flags

| flag           | default | meaning                                |
|----------------|---------|----------------------------------------|
| `--port <n>`   | `7878`  | port to bind (localhost only)          |
| `--no-open`    | —       | don't launch a browser on boot         |
| `--help`, `-h` | —       | print usage                            |

## Develop

```sh
git clone <this-repo>
cd agent_room
npm install
npm run dev       # tsc --watch + vite dev (UI proxies /api+/ws to :7878)
```

In another shell:

```sh
node dist/cli.js  # rebuilds via tsc --watch; UI runs separately at :5173
```

For a one-shot prod build:

```sh
npm run build
node dist/cli.js
```

## Architecture

The non-trivial glue lives in:

- **`src/server/pi-bridge.ts`** — normalizes pi's `AgentEvent` stream into the prototype's `LogEntry` shape (`tool` / `think` / `block` / `human` / `done` / `fail`).
- **`src/server/agent-record.ts`** — owns one `AgentSession`, mirrors live state into a plain `Agent` object the UI can render.
- **`src/server/workspace.ts`** — `git worktree add` per agent so concurrent edits don't collide. Falls back to the bare repo dir when the target isn't a git checkout.
- **`src/server/agent-manager.ts`** — the `Map<id, AgentRecord>` plus a fan-out hub that the WS endpoint subscribes to.

The UI is a near-verbatim TSX port of the original HTML/CSS/JSX prototype kept under `prototype/` for visual reference. `styles.css` is reused unchanged.

## Status / known gaps

- Cost is an **estimate** based on a small built-in price table (`src/server/pricing.ts`) — your provider invoice is the source of truth.
- `pause` calls `session.abort()`; `resume` sends `prompt("continue")`. There's no first-class "freeze and rehydrate" in pi today.
- The "blocked" status is wired in the UI for human-approval flows, but setting an agent to blocked currently requires implementing a pi extension that surfaces tool-permission requests through `agent-record.ts`. Approve/reject endpoints are in place; the gate isn't yet.
- BYO key is anthropic-tested; other providers are exposed in the Tweaks panel but not all are smoke-tested.

## License

MIT — see `LICENSE`. Built on top of [`@mariozechner/pi-coding-agent`](https://github.com/badlogic/pi-mono) (also MIT).

---

Thanks for watching my video! If you enjoyed it, please **like** and **subscribe** for more. 🎬👍
https://www.youtube.com/@kurtdowswell

