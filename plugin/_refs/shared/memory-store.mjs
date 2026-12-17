import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { randomUUID } from 'node:crypto';
import { chmod, lstat, mkdir, open, readdir, readFile, realpath, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { digest, isMemoryOwner, memoryModes, planMemoryCapture } from './memory-policy.mjs';
import { committedNote, memoryRevision, stagedMemory, StagedMemoryError } from './memory-git.mjs';
import { sensitiveKinds } from './secret-screening.mjs';

export const memoryGit = promisify(execFile);
const config = '.sdcorejs/memory-policy.json';
const folder = '.sdcorejs/memories';
const maybe = async path => lstat(path).catch(error => {
  if (error.code !== 'ENOENT') throw error;
  return null;
});

async function directory(root,relative,create = false) {
  let current = root;
  for (const part of relative.split('/')) {
    current = join(current,part);
    if (create && !(await maybe(current))) await mkdir(current);
    const stat = await maybe(current);
    if (!stat) return false;
    if (!stat.isDirectory() || await maybe(join(current,'.git'))) throw new Error('unsafe memory directory');
  }
  return true;
}

export async function isAuthoringRoot(base) {
  return Boolean(await maybe(join(base, 'MIRROR_POLICY.md')) ||
    (await maybe(join(base, 'skills')) && await maybe(join(base, '_refs'))));
}

async function target(root) {
  const base = await realpath(root);
  if (await isAuthoringRoot(base)) throw new Error('authoring guard');
  return { base, present:await directory(base,'.sdcorejs') };
}

export async function readMemoryFile(base,path) {
  if (path !== config && !/^\.sdcorejs\/memories\/(?:[\w-]+\/)*[\w.-]+\.(?:md|json)$/u.test(path)) {
    throw new Error('invalid memory path');
  }
  if (!(await directory(base,path.slice(0,path.lastIndexOf('/'))))) return null;
  const file = join(base,path), stat = await maybe(file);
  if (!stat) return null;
  if (!stat.isFile() || stat.nlink !== 1 || stat.size > 65536) throw new Error('unsafe memory file');
  return readFile(file,'utf8');
}

export async function memoryMode(root) {
  const {base,present} = await target(root);
  const value = present ? await readMemoryFile(base,config) : null;
  if (value === null) return 'auto-notify';
  let policy;
  try { policy = JSON.parse(value); } catch { throw new Error('invalid memory policy'); }
  if (!memoryModes.includes(policy?.mode) || Object.keys(policy).length !== 1) throw new Error('invalid memory policy');
  return policy.mode;
}

// This low-level operation is only for a reviewed host decision. Serialize
// writers in the integration owner. Check the expected bytes immediately before mutation.
export async function applyMemoryChange({root,path,expected_existing:expected,content,context,policy = false, priorReceipt, undoDeletion}) {
  const {base,present} = await target(root);
  if (!isMemoryOwner(context) || !present || (path === config) !== policy ||
      (!policy && (!['implementation','fix','debug-fix','memory-edit'].includes(context.task_type) ||
        (await memoryMode(base)) === 'disabled'))) throw new Error('memory write not authorized');
  if (content !== null && (typeof content !== 'string' || Buffer.byteLength(content) > 65536 ||
      sensitiveKinds(content,{customerNames:context.customer_names}).length)) throw new Error('unsafe memory content');
  const revision = await memoryRevision(base,context.repository_id);
  if (context.source_revision !== revision) throw new Error('memory revision changed');
  const file = join(base,path);
  const originalMode = (await maybe(file))?.mode;
  const verify = async () => {
    const prior = await readMemoryFile(base,path);
    if ((prior === null ? 'absent' : digest(prior)) !== expected) throw new Error('memory changed since review');
    const currentMode = (await maybe(file))?.mode;
    if (currentMode !== originalMode || (priorReceipt?.mode !== undefined && currentMode !== priorReceipt.mode)) {
      throw new Error('memory file mode changed since review');
    }
    if (await stagedMemory(base,path)) throw new StagedMemoryError();
    if (await memoryRevision(base,context.repository_id)!==revision) throw new Error('memory revision changed');
    return prior;
  };
  const before = await verify();
  if (before === null && !policy) {
    const ignored=await memoryGit('git',['check-ignore','--quiet','--',path],{cwd:base})
      .then(()=>true, error=>{ if (error.code===1) return false; throw error; });
    if (ignored) throw new Error('project memory destination is ignored');
  }
  const committed = await committedNote(base,revision,path,originalMode);
  const baseHash = committed === null ? 'absent' : digest(committed);
  if (priorReceipt && ![priorReceipt.content_hash, priorReceipt.base_hash, priorReceipt.original_hash].includes(baseHash)) {
    throw new Error('committed memory changed since review');
  }
  if (before === null && committed !== null &&
      !(undoDeletion?.deleted === true && undoDeletion.path === path &&
        undoDeletion.previous_hash === baseHash && undoDeletion.checkout_hash === digest(base) &&
        Number.isInteger(undoDeletion.previous_mode) && committed === content)) {
    throw new Error('a project note was removed outside this task');
  }
  if (before === null) {
    if (content === null) throw new Error('missing project memory');
    await directory(base,path.slice(0,path.lastIndexOf('/')),true);
    await verify();
    const handle=await open(file,'wx',undoDeletion ? 0o600 : 0o666);
    try {
      await handle.writeFile(content);
      if (undoDeletion && process.platform!=='win32') await handle.chmod(undoDeletion.previous_mode & 0o777);
    } finally { await handle.close(); }
  } else if (content === null) {
    await verify();
    await unlink(file);
  } else {
    const temporary = file+'.'+randomUUID()+'.tmp';
    await writeFile(temporary,content,{flag:'wx',mode:0o600});
    try {
      if (process.platform!=='win32') await chmod(temporary,originalMode & 0o777);
      await verify();
      await rename(temporary,file);
    } finally { await unlink(temporary).catch(()=>{}); }
  }
  if (await readMemoryFile(base,path) !== content) throw new Error('memory read-back failed');
  const {repository_id,task_id,thread_id,worktree_id} = context;
  const mode=(await maybe(file))?.mode;
  return {before,receipt:{path,mode,checkout_hash:digest(base),base_hash:baseHash,
    ...(content === null ? {deleted:true,previous_hash:baseHash,previous_mode:originalMode} : {}),content_hash:content === null ? 'absent' : digest(content),
    repository_id,task_id,thread_id,worktree_id,source_revision:revision,read_back:true}};
}

export async function setMemoryMode({root,context,mode,explicit}) {
  if (explicit !== true || !isMemoryOwner(context) || !memoryModes.includes(mode)) throw new Error('explicit mode change required');
  const {base,present} = await target(root);
  if (!present) throw new Error('project initialization required');
  const before = await readMemoryFile(base,config);
  if (before !== null) await memoryMode(base);
  return applyMemoryChange({root:base,path:config,context,policy:true,
    expected_existing:before === null ? 'absent' : digest(before), content:JSON.stringify({mode})+'\n'});
}

export async function memoryInventory(root) {
  const {base,present} = await target(root);
  const existing = [];
  if (!present) return existing;
  // A deleted path is absent from readdir, even when it still has user bytes in Git.
  const {stdout}=await memoryGit('git',['status','--porcelain','-z','--no-renames','-uall','--ignored','--',folder],{cwd:base});
  const dirty=new Set(stdout.split('\0').filter(Boolean).map(line=>line.slice(3)));
  async function visit(dir) {
    if (!await directory(base,dir)) return;
    for (const item of await readdir(join(base,dir),{withFileTypes:true})) {
      const path = dir+'/'+item.name;
      if (item.isSymbolicLink()) throw new Error('unsafe memory tree');
      if (item.isDirectory()) await visit(path);
      else if (item.name.endsWith('.md')) {
        const content = await readMemoryFile(base,path);
        existing.push({path,content,foreign_changes:dirty.delete(path)});
      }
    }
  }
  await visit(folder);
  for (const path of dirty) {
    if (path.endsWith('.md')) existing.push({path,content:'',foreign_changes:true,missing:true});
  }
  return existing;
}

export async function prepareMemoryCapture({root,context,candidates}) {
  if (!isMemoryOwner(context)) return planMemoryCapture({context,candidates});
  const {base,present} = await target(root);
  const mode = await memoryMode(base);
  const existing = mode === 'disabled' ? [] : await memoryInventory(base);
  return planMemoryCapture({candidates,existing,mode,context:{...context,has_workspace:present}});
}
