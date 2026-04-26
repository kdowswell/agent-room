import { describe, it, expect } from 'vitest';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { removeWorktree } from '../src/server/workspace.js';

describe('removeWorktree', () => {
  it('is a no-op for the non-git fallback (path === baseRepo)', async () => {
    const repo = mkdtempSync(join(tmpdir(), 'ar-ws-'));
    try {
      // Simulate what createWorktree returns when the repo isn't a git repo.
      await removeWorktree({ path: repo, branch: 'feat/x', baseRepo: repo });
      // The directory must still exist — we never own non-git fallbacks.
      expect(existsSync(repo)).toBe(true);
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });

  it('returns silently when the worktree path does not exist', async () => {
    const repo = mkdtempSync(join(tmpdir(), 'ar-ws-'));
    try {
      const ghost = join(repo, 'never-created');
      await expect(
        removeWorktree({ path: ghost, branch: 'feat/y', baseRepo: repo }),
      ).resolves.toBeUndefined();
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });
});
