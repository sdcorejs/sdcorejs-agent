import { execFile } from 'node:child_process';
import { lstat, realpath } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { digest } from './memory-policy.mjs';
import { stableRepositoryId } from './repository-contract.mjs';

const run = promisify(execFile);
const git = async (cwd, args, options = {}) => (await run('git', args, {cwd, ...options})).stdout;

// A persistent handle may outlive a checkout change. Resolve the owner on every write.
export async function memoryRevision(root, owner) {
  const top = await git(root, ['rev-parse','--show-toplevel']);
  const remote = await git(root, ['remote','get-url','origin']);
  if (await realpath(top.trim()) !== await realpath(root) ||
      stableRepositoryId({remote_url:remote.trim()}) !== owner) {
    throw new Error('memory repository changed');
  }
  try {
    return (await git(root,['rev-parse','--verify','--quiet','HEAD'])).trim();
  } catch (error) {
    if (error.code === 1) return 'unborn';
    throw new Error('cannot verify memory checkout');
  }
}

const gitMode = mode => mode & 0o100 ? '100755' : '100644';

export async function committedNote(root, revision, path, expectedMode) {
  if (revision === 'unborn') return null;
  if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(revision)) throw new Error('invalid memory revision');
  const row = await git(root,['ls-tree','-z',revision,'--',path]);
  if (!row) return null;
  if (!/^100(?:644|755) blob /u.test(row)) throw new Error('unexpected memory object');
  if (expectedMode !== undefined && !row.startsWith(gitMode(expectedMode)+' ')) {
    throw new Error('committed memory mode changed since review');
  }
  return git(root, ['show',revision+':'+path], {maxBuffer:65536});
}

export async function stagedMemory(root, path) {
  try {
    await git(root, ['diff','--cached','--ita-visible-in-index','--quiet','--',path]);
    return false;
  } catch (error) {
    if (error.code === 1) return true;
    throw error;
  }
}

// Capture must never displace staged work. At closure a staged path is valid
// only when its actual blob (or verified absence) matches the read-back receipt.
export async function matchesMemoryIndex(root, path, proof, { pending = false } = {}) {
  if (pending && !proof.checkout_hash) return false;
  if (proof.checkout_hash !== undefined) {
    if (proof.checkout_hash !== digest(await realpath(root))) return false;
    const revision = await memoryRevision(root,proof.repository_id);
    if (pending && proof.source_revision !== revision) return false;
  }
  if (proof.mode!==undefined && (await lstat(join(root,path))).mode!==proof.mode) return false;
  const staged = await stagedMemory(root,path);
  if (!staged && (proof.deleted || proof.mode===undefined)) return true;
  const row = await git(root,['ls-files','--stage','-z','--',path]);
  if (!row) return !staged || (proof.deleted === true && proof.content_hash === 'absent');
  const match = row.match(/^(100(?:644|755)) ([a-f0-9]+) 0\t/u);
  if (!match || proof.deleted) return false;
  if (match[1] !== gitMode(proof.mode)) return false;
  if (!staged) return true;
  const bytes = await git(root,['cat-file','blob',match[2]],{encoding:'buffer',maxBuffer:65536});
  return digest(bytes) === proof.content_hash;
}

export class StagedMemoryError extends Error {
  constructor() {
    super('The project note is staged. Review the index and unstage that note before retrying.');
  }
}
