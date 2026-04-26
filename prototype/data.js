// Mock data + live tick simulator for agent_room
// 24 agents across 4 archetypes. Each agent has a stream of events that
// gets advanced by the central tick clock.

(function () {
  const ARCHETYPES = {
    feature:  { tag: 'FEAT', tools: ['read', 'edit', 'bash', 'grep', 'write'] },
    bugfix:   { tag: 'FIX',  tools: ['read', 'grep', 'edit', 'bash'] },
    test:     { tag: 'TEST', tools: ['read', 'write', 'bash'] },
    review:   { tag: 'REV',  tools: ['read', 'grep', 'comment'] },
  };

  const FILE_POOLS = {
    feature: [
      'src/checkout/PaymentForm.tsx', 'src/checkout/api.ts', 'src/lib/stripe.ts',
      'src/components/Button.tsx', 'src/hooks/useCart.ts', 'tests/checkout.test.ts',
      'docs/payments.md', 'src/auth/session.ts', 'src/api/orders.ts',
    ],
    bugfix: [
      'src/lib/parser.ts', 'src/lib/cache.ts', 'src/utils/date.ts',
      'src/components/Modal.tsx', 'src/api/sync.ts', 'src/state/store.ts',
    ],
    test: [
      'tests/auth.test.ts', 'tests/checkout.test.ts', 'tests/api.test.ts',
      'tests/utils.test.ts', 'tests/components/Button.test.tsx',
    ],
    review: [
      'PR #4821', 'PR #4822', 'PR #4823', 'PR #4824', 'PR #4825',
    ],
  };

  const TASKS = {
    feature: [
      'Add Apple Pay to checkout flow',
      'Build invite-friend onboarding step',
      'Implement saved-cards list view',
      'Add CSV export to reports page',
      'Wire up new pricing tiers',
      'Build admin user-impersonation tool',
    ],
    bugfix: [
      'Fix flaky parser on emoji input',
      'Resolve race in cache invalidation',
      'Fix timezone drift on schedule view',
      'Modal closes on background scroll',
      'Sync drops events under load',
      'Store hydration mismatch in SSR',
    ],
    test: [
      'Backfill auth flow test coverage',
      'Add e2e for checkout edge cases',
      'Snapshot tests for new Button variants',
      'Property tests for date utils',
      'Regression suite for sync layer',
    ],
    review: [
      'Review #4821 — refactor auth middleware',
      'Review #4822 — add rate-limiter',
      'Review #4823 — migrate to drizzle',
      'Review #4824 — split Settings page',
      'Review #4825 — typed analytics events',
    ],
  };

  const AGENT_NAMES = [
    'orca', 'finch', 'lynx', 'otter', 'heron', 'mantis', 'wren', 'kit',
    'sable', 'koda', 'tanuki', 'shrike', 'pika', 'fennec', 'civet', 'genet',
    'ibis', 'caracal', 'serval', 'margay', 'cacomistle', 'olingo', 'zorilla', 'binturong',
  ];

  const STATUSES = ['running', 'running', 'running', 'running', 'running',
                    'running', 'running', 'blocked', 'blocked', 'idle', 'done', 'failed'];

  // ── Log line generators ────────────────────────────────────────────────
  const verbForTool = {
    read:    (f) => `read ${f}`,
    edit:    (f) => `edit ${f}`,
    write:   (f) => `write ${f}`,
    grep:    (f) => `grep "TODO" ${f}`,
    bash:    () => `bash $ pnpm test --filter checkout`,
    comment: (f) => `comment on ${f}`,
  };

  const REASONING = [
    'Looking for where the cart total is computed.',
    'Need to confirm whether this hook is memoized.',
    'Adding optimistic update before the server roundtrip.',
    'This is the third place we duplicate this regex — extracting.',
    'Test failed — checking the mock for stripe.charges.',
    'Suspect a stale closure here. Adding a ref.',
    'Reading the existing PaymentForm to match its style.',
    'Found the off-by-one. Patching now.',
    'Running the affected suite to confirm green.',
    'Diff is bigger than expected. Asking for confirmation.',
    'Checking ownership: who last touched this file.',
    'Type error in the union — narrowing with a discriminant.',
  ];

  const NEEDS_HUMAN = [
    'Approve: run database migration on staging?',
    'Two viable approaches — pick one (see plan).',
    'This change touches 14 files. Proceed?',
    'Stripe key missing from env. Provide?',
    'Test suite has been failing on main for 3 days. Continue?',
    'Refactor would delete 200 lines. Confirm?',
  ];

  // ── Agent factory ──────────────────────────────────────────────────────
  let _id = 0;
  function makeAgent(arch, nameIdx, statusOverride) {
    const id = ++_id;
    const archDef = ARCHETYPES[arch];
    const status = statusOverride || STATUSES[(id * 7) % STATUSES.length];
    const startedSecondsAgo = 60 + (id * 137) % 7200;
    const totalCost = 0.02 + ((id * 13) % 480) / 100;
    const tokensIn = 4000 + ((id * 911) % 80000);
    const tokensOut = 800 + ((id * 521) % 18000);
    const filesTouched = (id % 7) + 1;
    const toolCalls = 8 + ((id * 17) % 140);
    const branch = `${archDef.tag.toLowerCase()}/${AGENT_NAMES[nameIdx]}-${(id * 31) % 999}`;

    // Pre-roll a log buffer of past events so the timeline has weight
    const log = [];
    const filePool = FILE_POOLS[arch];
    let t = -startedSecondsAgo;
    for (let i = 0; i < 24 + (id % 12); i++) {
      const tool = archDef.tools[(i * 3 + id) % archDef.tools.length];
      const file = filePool[(i + id) % filePool.length];
      log.push({
        t: t,
        kind: 'tool',
        tool,
        text: verbForTool[tool](file),
        file,
      });
      t += 8 + (i * 13 + id * 5) % 80;
      if (i % 5 === 2) {
        log.push({ t: t, kind: 'think', text: REASONING[(i + id) % REASONING.length] });
        t += 4 + (i % 6);
      }
    }
    // last event is "now-ish"
    if (status === 'blocked') {
      log.push({ t: -2, kind: 'block', text: NEEDS_HUMAN[id % NEEDS_HUMAN.length] });
    } else if (status === 'done') {
      log.push({ t: -10, kind: 'done', text: 'Task complete. 4 files changed, +127 / -42.' });
    } else if (status === 'failed') {
      log.push({ t: -5, kind: 'fail', text: 'Tests failing after 3 retry attempts. Stopping.' });
    }

    return {
      id, arch, archTag: archDef.tag,
      name: AGENT_NAMES[nameIdx],
      status,
      task: TASKS[arch][(id * 11) % TASKS[arch].length],
      branch,
      startedAt: Date.now() - startedSecondsAgo * 1000,
      cost: totalCost,
      tokensIn, tokensOut,
      filesTouched: Array.from({ length: filesTouched },
        (_, i) => filePool[(id + i) % filePool.length]),
      toolCalls,
      log,
      cursorOnLine: log.length - 1,
      blockedReason: status === 'blocked' ? log[log.length - 1].text : null,
      // for proximity wiring
      primaryFile: filePool[id % filePool.length],
    };
  }

  // 24 agents distributed across archetypes
  const archMix = ['feature','feature','feature','feature','feature','feature','feature','feature',
                   'bugfix','bugfix','bugfix','bugfix','bugfix','bugfix','bugfix',
                   'test','test','test','test','test',
                   'review','review','review','review'];
  const AGENTS = archMix.map((a, i) => makeAgent(a, i % AGENT_NAMES.length));

  // Force a few specific states for a richer demo
  AGENTS[2].status = 'blocked';
  AGENTS[2].blockedReason = NEEDS_HUMAN[1];
  AGENTS[7].status = 'blocked';
  AGENTS[7].blockedReason = NEEDS_HUMAN[3];
  AGENTS[14].status = 'failed';
  AGENTS[19].status = 'done';
  AGENTS[5].status = 'idle';

  // ── Live tick: nudges running agents forward ──────────────────────────
  function tick(agent) {
    if (agent.status !== 'running') return false;
    const archDef = ARCHETYPES[agent.arch];
    const filePool = FILE_POOLS[agent.arch];
    const i = agent.log.length;
    const r = Math.random();
    if (r < 0.15) {
      agent.log.push({
        t: 0, kind: 'think',
        text: REASONING[Math.floor(Math.random() * REASONING.length)],
      });
    } else {
      const tool = archDef.tools[Math.floor(Math.random() * archDef.tools.length)];
      const file = filePool[Math.floor(Math.random() * filePool.length)];
      agent.log.push({
        t: 0, kind: 'tool', tool, text: verbForTool[tool](file), file,
      });
      agent.toolCalls += 1;
      if (!agent.filesTouched.includes(file) && agent.filesTouched.length < 12) {
        agent.filesTouched.push(file);
      }
    }
    agent.cost += 0.002 + Math.random() * 0.012;
    agent.tokensIn += 80 + Math.floor(Math.random() * 600);
    agent.tokensOut += 20 + Math.floor(Math.random() * 200);
    agent.cursorOnLine = agent.log.length - 1;
    // Occasionally a running agent gets blocked
    if (Math.random() < 0.004) {
      agent.status = 'blocked';
      const reason = NEEDS_HUMAN[Math.floor(Math.random() * NEEDS_HUMAN.length)];
      agent.blockedReason = reason;
      agent.log.push({ t: 0, kind: 'block', text: reason });
    }
    return true;
  }

  window.AGENT_DATA = { AGENTS, ARCHETYPES, tick };
})();
