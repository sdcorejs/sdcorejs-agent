import { execFile } from 'node:child_process';
import { realpath } from 'node:fs/promises';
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

export async function committedNote(root, revision, path) {
  if (revision === 'unborn') return null;
  if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(revision)) throw new Error('invalid memory revision');
  const row = await git(root,['ls-tree','-z',revision,'--',path]);
  if (!row) return null;
  if (!/^100(?:644|755) blob /u.test(row)) throw new Error('unexpected memory object');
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
export async function matchesMemoryIndex(root, path, proof) {
  if (!await stagedMemory(root,path)) return true;
  const row = await git(root,['ls-files','--stage','-z','--',path]);
  if (!row) return proof.deleted === true && proof.content_hash === 'absent';
  const match = row.match(/^(100(?:644|755)) ([a-f0-9]+) 0\t/u);
  if (!match || proof.deleted) return false;
  const expectedMode = proof.mode & 0o100 ? '100755' : '100644';
  if (match[1] !== expectedMode) return false;
  const bytes = await git(root,['cat-file','blob',match[2]],{encoding:'buffer',maxBuffer:65536});
  return digest(bytes) === proof.content_hash;
}

export class StagedMemoryError extends Error {
  constructor() {
    super('The project note is staged. Review the index and unstage that note before retrying.');
  }
}
