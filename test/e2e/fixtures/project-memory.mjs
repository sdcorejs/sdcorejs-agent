import { execFileSync, spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const context = {
  repository_id: 'example.invalid/unit/parcel', task_id: 'FIX-10', worker_role: 'sequential-owner',
  task_type: 'fix', target_root_kind: 'target-project', deferred: false, has_workspace: true,
  source_revision: 'a'.repeat(40), thread_id: 'thread-1', worktree_id: 'worktree-1',
};
export const contextAt = root => ({...context,source_revision:execFileSync('git',['rev-parse','HEAD'],
  {cwd:root,encoding:'utf8'}).trim()});
export const note = {
  owner_repository_id: context.repository_id, team_shared: true, durable: true, source: 'command',
  track: 'general', kind: 'environment', applies_to: 'parcel fixtures', name: 'Parcel clock',
  description: 'Parcel checks need UTC.', reason: 'Local offsets change the expected label.',
  usage: 'Select UTC for the parcel check.', evidence: 'The same fixture passed in UTC.',
  confirmed_at: '2026-10-01', recheck: 'file:check.mjs#' + 'b'.repeat(64),
};
export async function project(t, workspace = true, {unborn=false}={}) {
  const root = await mkdtemp(join(tmpdir(), 'memory-check-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Fixture', '-c', 'user.email=test@example.invalid', ...args],
    { cwd: root, encoding: 'utf8' }).trim();
  git('init', '-q');
  git('remote', 'add', 'origin', 'https://example.invalid/unit/parcel.git');
  if (!unborn) git('commit', '--allow-empty', '-qm', 'base');
  if (workspace) await mkdir(join(root, '.sdcorejs'));
  return { root, git };
}

// A new process for each turn. No session file or in-process handle can mask handoff bugs.
export async function terminalProject(t,options) {
  const {root,git} = await project(t,true,options);
  const command = fileURLToPath(new URL('../../../_refs/shared/memory-session.mjs',import.meta.url));
  const invoke = (input, options = {}) => spawnSync(process.execPath, [command], {
    cwd:root, encoding:'utf8', timeout:10000,
    input: JSON.stringify({context:{...context,source_revision:undefined,...options},...input}),
  });
  const run = (...args) => {
    const child=invoke(...args);
    if (child.status!==0) throw new Error(child.stderr || 'memory process failed');
    return JSON.parse(child.stdout);
  };
  const commit = (...paths) => {
    git('add','--',...paths);
    git('commit','-qm','fixture change');
    return git('rev-parse','HEAD');
  };
  return {root,git,invoke,run,commit};
}
