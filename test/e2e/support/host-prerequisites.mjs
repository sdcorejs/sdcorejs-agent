import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { symlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** An archive nested inside another working tree has no source history of its own. */
export function sourceHistorySkip(directory, revisions = []) {
  const commits = [...new Set(revisions)];
  if (commits.some(sha => typeof sha !== 'string' || !/^[a-f0-9]{40}$/u.test(sha))) {
    throw new TypeError('Expected a full 40-character commit SHA.');
  }
  const cwd = directory instanceof URL ? fileURLToPath(directory) : directory;
  if (!existsSync(path.join(cwd, '.git'))) return 'Requires a source Git checkout with its own history.';
  if (commits.length === 0) return false;
  const options = { cwd, encoding: 'utf8', windowsHide: true };
  if (execFileSync('git', ['rev-parse', '--is-shallow-repository'], options).trim() !== 'true') return false;

  const probe = spawnSync('git', ['cat-file', '--batch-check=%(objectname) %(objecttype)'], {
    ...options, input: commits.join('\n') + '\n', env: { ...process.env, GIT_NO_LAZY_FETCH: '1' },
  });
  if (probe.error) throw probe.error;
  if (probe.status !== 0 || probe.signal || probe.stderr) {
    throw new Error(`Git object check failed (${probe.signal ?? probe.status}): ${probe.stderr.trim()}`);
  }
  const records = probe.stdout.replace(/\r?\n$/u, '').split(/\r?\n/u);
  if (records.length !== commits.length) throw new Error('Incomplete Git object check response.');
  const missing = [];
  for (const [index, sha] of commits.entries()) {
    if (records[index] === `${sha} missing`) missing.push(sha);
    else if (records[index] !== `${sha} commit`) throw new Error(`Expected Git commit ${sha}; received ${records[index]}.`);
  }
  return missing.length ? `Shallow checkout lacks required historical commit(s): ${missing.join(', ')}.` : false;
}

/** Only a denied fixture creation may skip a link-dependent assertion. */
export async function createFixtureSymlink(t, target, link, type) {
  try {
    await symlink(target, link, type);
    return true;
  } catch (error) {
    if (error.code !== 'EPERM' && error.code !== 'EACCES') throw error;
    t.skip(`Fixture symlink creation requires permission (${error.code}).`);
    return false;
  }
}
