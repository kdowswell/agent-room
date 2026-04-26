#!/usr/bin/env node
import { startServer } from './server/index.js';

interface Args {
  port: number;
  open: boolean;
}

function parseArgs(argv: string[]): Args {
  const out: Args = { port: 7878, open: true };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--port' && argv[i + 1]) { out.port = Number(argv[++i]); continue; }
    if (a === '--no-open') { out.open = false; continue; }
    if (a === '--help' || a === '-h') {
      console.log(`agent_room — mission control for AI coding agents

Usage:
  agent-room [--port <n>] [--no-open]

Environment:
  AGENT_ROOM_HOME   override ~/.agent-room state directory

After boot, open http://localhost:<port> and configure your Anthropic key
on the setup screen, or set ANTHROPIC_API_KEY before launching.`);
      process.exit(0);
    }
  }
  return out;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const { manager } = await startServer({ port: args.port });
  const url = `http://localhost:${args.port}`;
  console.log(`agent_room ready → ${url}`);

  if (args.open) {
    try {
      const { default: open } = await import('open');
      await open(url);
    } catch {
      // browser-open is best-effort
    }
  }

  const shutdown = async (sig: string) => {
    console.log(`\nshutting down (${sig})…`);
    await manager.disposeAll();
    process.exit(0);
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('fatal:', err);
  process.exit(1);
});
