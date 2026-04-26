// agent_room — shell components: top status, inbox, and the deep-dive drawer.

const { useState: useS2, useEffect: useE2, useRef: useR2, useMemo: useM2 } = React;

// ── Top status bar ───────────────────────────────────────────────────────
function StatusBar({ agents, accent, tickN, onAccentClick }) {
  const counts = useM2(() => {
    const c = { running: 0, blocked: 0, idle: 0, done: 0, failed: 0 };
    agents.forEach((a) => c[a.status]++);
    return c;
  }, [agents.map((a) => a.status).join(',')]);

  const totalCost = agents.reduce((s, a) => s + a.cost, 0);
  const totalTokens = agents.reduce((s, a) => s + a.tokensIn + a.tokensOut, 0);
  const totalCalls = agents.reduce((s, a) => s + a.toolCalls, 0);
  const filesActive = new Set();
  agents.forEach((a) => a.filesTouched.forEach((f) => filesActive.add(f)));

  const time = new Date().toLocaleTimeString('en-US', { hour12: false });

  return (
    <header className="topbar">
      <div className="topbar-l">
        <div className="brand" onClick={onAccentClick}>
          <span className="brand-bracket">[</span>
          <span className="brand-name">agent_room</span>
          <span className="brand-bracket">]</span>
          <span className="brand-cursor" style={{ background: accent }} />
        </div>
        <div className="brand-sub">mission control · {time} UTC</div>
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
        <div className="live-dot" style={{ background: accent }} />
        <span className="live-label">LIVE · {tickN}</span>
      </div>
    </header>);

}

function Stat({ k, v, cls }) {
  return (
    <div className="stat">
      <span className="stat-k">{k}</span>
      <span className={'stat-v ' + (cls || '')}>{v}</span>
    </div>);

}

// ── Right rail: inbox of human-intervention requests ─────────────────────
function Inbox({ agents, onSelect, onResolve, accent }) {
  const blocked = agents.filter((a) => a.status === 'blocked');

  return (
    <aside className="inbox">
      <div className="inbox-hd">
        <span className="inbox-title">requests/</span>
        <span className="inbox-count">{blocked.length}</span>
      </div>
      {blocked.length === 0 &&
      <div className="inbox-empty">— no requests pending —</div>
      }
      {blocked.map((a) =>
      <div key={a.id} className="inbox-item" onClick={() => onSelect(a.id)}>
          <div className="inbox-item-hd">
            <span className="inbox-name" style={{ fontFamily: "\"JetBrains Mono\"" }}>{a.name}</span>
            <span className="inbox-tag">{a.archTag}</span>
            <span className="inbox-id">#{String(a.id).padStart(3, '0')}</span>
          </div>
          <div className="inbox-reason">{a.blockedReason}</div>
          <div className="inbox-actions">
            <button className="btn btn-primary" style={{ '--accent': accent }}
          onClick={(e) => {e.stopPropagation();onResolve(a.id, 'approve');}}>
              approve
            </button>
            <button className="btn" onClick={(e) => {e.stopPropagation();onResolve(a.id, 'reject');}}>
              reject
            </button>
            <button className="btn" onClick={(e) => {e.stopPropagation();onSelect(a.id);}}>
              view →
            </button>
          </div>
        </div>
      )}

      <div className="inbox-hd inbox-hd-2">
        <span className="inbox-title">hints/</span>
      </div>
      <div className="inbox-hint">
        <span className="hint-glyph">∴</span>
        <span>2 agents are editing the same file. Consider pausing one to avoid merge conflicts.</span>
      </div>
      <div className="inbox-hint">
        <span className="hint-glyph">∴</span>
        <span>Fleet $ burn is 18% above 7-day average.</span>
      </div>
    </aside>);

}

// ── Bottom drawer: detailed timeline + replay scrubber ───────────────────
function Drawer({ agent, onClose, onPauseToggle, onReplay, onSendMessage, accent, replayIdx, setReplayIdx }) {
  const logRef = useR2(null);
  const [draft, setDraft] = useS2('');
  const [history, setHistory] = useS2([]);
  const [histPos, setHistPos] = useS2(-1);
  const inputRef = useR2(null);

  // clear draft when switching agents
  useE2(() => {setDraft('');setHistPos(-1);}, [agent?.id]);

  // auto-scroll to current cursor when replayIdx changes
  useE2(() => {
    if (!logRef.current) return;
    const el = logRef.current.querySelector('.dlog-line.is-cursor');
    if (el) el.scrollIntoViewIfNeeded ? el.scrollIntoViewIfNeeded() :
    logRef.current.scrollTop = el.offsetTop - 80;
  }, [replayIdx, agent?.id]);

  if (!agent) return null;

  const cursor = replayIdx == null ? agent.log.length - 1 : replayIdx;
  const meta = STATUS_META[agent.status];
  const elapsed = Date.now() - agent.startedAt;
  const isLive = agent.status === 'running' && replayIdx == null;

  // pre-compute per-line meta
  const totalLines = agent.log.length;

  return (
    <section className="drawer" data-screen-label="drawer">
      <div className="drawer-hd">
        <div className="drawer-title">
          <span className={'st-dot ' + meta.className}>{meta.glyph}</span>
          <span className="drawer-name">{agent.name}</span>
          <span className="drawer-id">#{String(agent.id).padStart(3, '0')}</span>
          <span className="drawer-tag">{agent.archTag}</span>
          <span className="drawer-task">{agent.task}</span>
        </div>
        <div className="drawer-actions">
          {agent.status === 'running' &&
          <button className="btn" onClick={() => onPauseToggle(agent.id)}>⏸ pause</button>
          }
          {agent.status === 'idle' &&
          <button className="btn btn-primary" style={{ '--accent': accent }}
          onClick={() => onPauseToggle(agent.id)}>▶ resume</button>
          }
          <button className="btn" onClick={() => onReplay(agent.id)}>↺ replay step</button>
          <button className="btn btn-x" onClick={onClose}>✕</button>
        </div>
      </div>

      <div className="drawer-body">
        {/* LEFT: log */}
        <div className="dlog" ref={logRef}>
          {agent.log.map((l, i) =>
          <div key={i}
          className={'dlog-line k-' + l.kind + (
          i === cursor ? ' is-cursor' : '') + (
          i > cursor ? ' is-future' : '')}
          onClick={() => setReplayIdx(i === totalLines - 1 ? null : i)}>
              <span className="dlog-num">{String(i).padStart(3, '0')}</span>
              <span className="dlog-glyph">
                {l.kind === 'tool' ? TOOL_GLYPH[l.tool] || '·' :
              l.kind === 'think' ? '∴' :
              l.kind === 'block' ? '⊘' :
              l.kind === 'fail' ? '✗' :
              l.kind === 'human' ? '➤' : '✓'}
              </span>
              <span className="dlog-text">{l.text}</span>
              {l.file && <span className="dlog-file">{l.file}</span>}
            </div>
          )}
          {isLive &&
          <div className="dlog-line k-cursor is-cursor">
              <span className="dlog-num">{String(totalLines).padStart(3, '0')}</span>
              <span className="dlog-glyph">›</span>
              <span className="cursor-blk" />
            </div>
          }
        </div>

        {/* RIGHT: meta + replay scrubber */}
        <div className="dmeta">
          <div className="dmeta-section">
            <div className="dmeta-h">runtime</div>
            <KV k="status" v={meta.label} cls={meta.className} />
            <KV k="branch" v={agent.branch} mono />
            <KV k="started" v={fmtElapsed(elapsed) + ' ago'} />
            <KV k="model" v="claude-sonnet-4.5" />
          </div>

          <div className="dmeta-section">
            <div className="dmeta-h">economics</div>
            <KV k="cost" v={fmtCost(agent.cost)} />
            <KV k="in" v={fmtTokens(agent.tokensIn) + ' tok'} />
            <KV k="out" v={fmtTokens(agent.tokensOut) + ' tok'} />
            <KV k="calls" v={agent.toolCalls} />
          </div>

          <div className="dmeta-section">
            <div className="dmeta-h">files touched ({agent.filesTouched.length})</div>
            {agent.filesTouched.map((f) =>
            <div key={f} className="dmeta-file">▤ {f}</div>
            )}
          </div>

          {agent.blockedReason &&
          <div className="dmeta-section dmeta-block">
              <div className="dmeta-h">⊘ blocked on</div>
              <div className="dmeta-block-text">{agent.blockedReason}</div>
              <div className="dmeta-actions">
                <button className="btn btn-primary" style={{ '--accent': accent }}>approve</button>
                <button className="btn">reject</button>
              </div>
            </div>
          }
        </div>
      </div>

      {/* Input line — send a message to this agent */}
      {(() => {
        const canChat = agent.status === 'running' || agent.status === 'blocked' || agent.status === 'idle';
        const isReplay = replayIdx != null;
        const disabled = !canChat || isReplay;
        const placeholder = isReplay ?
        'replay mode — return to live to send a message' :
        !canChat ?
        `cannot message a ${STATUS_META[agent.status].label.toLowerCase()} agent` :
        agent.status === 'blocked' ?
        `nudge ${agent.name} or answer the request…` :
        `message ${agent.name}…   (↑ history · ⏎ send)`;

        const submit = () => {
          const text = draft.trim();
          if (!text || disabled) return;
          onSendMessage(agent.id, text);
          setHistory((h) => [...h, text]);
          setHistPos(-1);
          setDraft('');
        };

        const onKey = (e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();submit();
          } else if (e.key === 'ArrowUp' && history.length) {
            e.preventDefault();
            const next = histPos < 0 ? history.length - 1 : Math.max(0, histPos - 1);
            setHistPos(next);setDraft(history[next] || '');
          } else if (e.key === 'ArrowDown' && history.length) {
            e.preventDefault();
            const next = histPos < 0 ? -1 : histPos + 1 >= history.length ? -1 : histPos + 1;
            setHistPos(next);setDraft(next < 0 ? '' : history[next]);
          }
        };

        return (
          <form className={'tinput' + (disabled ? ' is-disabled' : '')}
          onSubmit={(e) => {e.preventDefault();submit();}}>
            <span className="tinput-prompt" style={{ color: disabled ? null : accent }}>
              {agent.name}@room <span className="tinput-arrow">›</span>
            </span>
            <input
              ref={inputRef}
              className="tinput-field"
              type="text"
              value={draft}
              disabled={disabled}
              placeholder={placeholder}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={onKey}
              autoComplete="off"
              spellCheck="false" />
            
            <span className="tinput-count">{draft.length ? draft.length + 'c' : ''}</span>
            <button type="submit" className="btn btn-primary tinput-send"
            style={{ '--accent': accent }}
            disabled={disabled || !draft.trim()}>
              send ⏎
            </button>
          </form>);

      })()}

      {/* Replay scrubber across the bottom */}
      <div className="scrub">
        <div className="scrub-lbl">replay</div>
        <input type="range" min={0} max={totalLines - 1} step={1}
        value={cursor}
        onChange={(e) => {
          const v = Number(e.target.value);
          setReplayIdx(v === totalLines - 1 ? null : v);
        }} />
        <div className="scrub-pos">
          step {cursor + 1} / {totalLines}
          {replayIdx != null && <span className="scrub-live" onClick={() => setReplayIdx(null)}>· return to live →</span>}
        </div>
      </div>
    </section>);

}

function KV({ k, v, cls, mono }) {
  return (
    <div className="kv">
      <span className="kv-k">{k}</span>
      <span className={'kv-v ' + (cls || '') + (mono ? ' mono' : '')}>{v}</span>
    </div>);

}

Object.assign(window, { StatusBar, Inbox, Drawer });