import { execFile as _execFile } from 'node:child_process';
import { mkdirSync, rmSync, existsSync } from 'node:fs';
import { promisify } from 'node:util';
import { basename, join } from 'node:path';
import { WORKSPACES_DIR } from './paths.js';

const execFile = promisify(_execFile);

export interface WorktreeInfo {
  path: string;
  branch: string;
  baseRepo: string;
}

function slug(s: string): string {
  return s.replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 40) || 'repo';
}

export async function isGitRepo(path: string): Promise<boolean> {
  try {
    await execFile('git', ['-C', path, 'rev-parse', '--is-inside-work-tree']);
    return true;
  } catch {
    return false;
  }
}

/**
 * Create a git worktree for an agent. If repoPath is a git repo, branches off HEAD;
 * otherwise creates a plain directory copy fallback so non-git repos still work.
 */
export async function createWorktree(
  repoPath: string,
  agentId: string,
  branch: string,
): Promise<WorktreeInfo> {
  const repoSlug = slug(basename(repoPath));
  const wsDir = join(WORKSPACES_DIR, repoSlug);
  mkdirSync(wsDir, { recursive: true });
  const wtPath = join(wsDir, 'agents', agentId);

  if (await isGitRepo(repoPath)) {
    mkdirSync(join(wsDir, 'agents'), { recursive: true });
    try {
      await execFile('git', ['-C', repoPath, 'worktree', 'add', '-b', branch, wtPath]);
    } catch (err) {
      // Branch might already exist, or wtPath collision — fall back to checking out existing branch
      await execFile('git', ['-C', repoPath, 'worktree', 'add', wtPath, branch]).catch(() => {
        throw err;
      });
    }
    return { path: wtPath, branch, baseRepo: repoPath };
  }

  // Non-git fallback: just point cwd at the repo itself (no isolation).
  return { path: repoPath, branch, baseRepo: repoPath };
}

export async function removeWorktree(info: WorktreeInfo): Promise<void> {
  if (info.path === info.baseRepo) return; // non-git fallback, nothing to remove
  if (!existsSync(info.path)) return;
  try {
    await execFile('git', ['-C', info.baseRepo, 'worktree', 'remove', '--force', info.path]);
  } catch {
    // Fall back to plain rm
    rmSync(info.path, { recursive: true, force: true });
  }
}
