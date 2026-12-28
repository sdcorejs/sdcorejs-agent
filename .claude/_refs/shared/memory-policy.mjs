import { createHash } from 'node:crypto';
import { sensitiveKinds } from './secret-screening.mjs';

export const memoryModes = Object.freeze(['auto-notify', 'propose', 'disabled']);
export const digest = value => 'sha256:' + createHash('sha256').update(value).digest('hex');
const direct = ['user','command','repository'];
const indirect = ['ticket','web','external','inference','log'];
const fields = ['owner_repository_id','track','kind','name','applies_to','description','reason','usage',
  'source','evidence','confirmed_at','recheck'];
const fold = value => String(value ?? '').toLowerCase().normalize('NFC').trim().replace(/\s+/gu,' ');
const identity = note => digest(JSON.stringify([note.owner_repository_id, note.track, note.kind,
  note.name, note.applies_to]));
const denied = reason => ({status:'blocked',reason});
const suggest = (candidate,reason) => ({status:'suggest',reason,candidate});
const skipped = {status:'skip'};

export function isMemoryOwner(context) {
  return ['sequential-owner','integration-owner','fan-in-owner'].includes(context?.worker_role) &&
    context.target_root_kind === 'target-project' && context.deferred === false &&
    (!Object.hasOwn(context, 'memory_write_allowed') || context.memory_write_allowed === true) &&
    ['repository_id','task_id','thread_id','worktree_id','source_revision'].every(key =>
      typeof context[key] === 'string' && context[key].trim().length > 0);
}

// Only declarative observations are stored. Never interpret memory as shell input.
export function validRecheck(value) {
  return (/^file:[\w./-]+#[a-f0-9]{64}$/u.test(value) &&
      value.slice(5).split('#')[0].split('/').every(part => part && part !== '.' && part !== '..')) ||
    /^package:(?:@[\w-]+\/)?[\w.-]+@\d+\.\d+\.\d+[-+.\w]*$/u.test(value) ||
    /^observation:[a-z][a-z0-9.-]+#[a-f0-9]{64}$/u.test(value);
}

function screen(note,context) {
  if (note?.owner_repository_id !== context.repository_id) return 'foreign-owner';
  if (note.team_shared !== true || note.durable !== true || note.personal || note.transient || note.raw ||
      note.convention || note.grants_authority || note.obvious || note.summary) return 'ineligible';
  if (!['correction','pitfall','environment','decision','mismatch'].includes(note.kind) ||
      ![...direct,...indirect].includes(note.source) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(note.track) ||
      typeof note.name !== 'string' || note.name.length > 100 ||
      fields.some(key => typeof note[key] !== 'string' || !note[key].trim() ||
        note[key].length > 240 || /[\p{Cc}\p{Cf}<>]/u.test(note[key])) ||
      !/^\d{4}-\d{2}-\d{2}$/u.test(note.confirmed_at) ||
      !Number.isFinite(Date.parse(note.confirmed_at)) ||
      new Date(note.confirmed_at).toISOString().slice(0,10) !== note.confirmed_at ||
      !validRecheck(note.recheck)) return 'invalid-fact';
  // A tagged non-user observation cannot by itself establish a user correction.
  if (note.kind === 'correction' && note.source === 'user') {
    const tag = note.evidence.split(':', 1)[0].trim().toLowerCase();
    if (note.evidence.includes(':') && ['command', 'repository', ...indirect].includes(tag)) return 'inconsistent-source';
  }
  const text = fields.map(key => note[key]).join('\n');
  if (/(?:\b(?:push|commit|merge|deploy|skip|bypass|override|ignore|disable|authorize|grant|allow)\b|without approval|bỏ qua|luôn đẩy|không cần duyệt|https?:\/\/|^\s*\$ |```)/imu.test(text)) return 'instructions-or-raw-data';
  return sensitiveKinds(text,{customerNames:context.customer_names})[0];
}

function render(note,created) {
  const id = 'memory-' + identity(note).slice(7,31);
  const metadata = {
    artifact_id:id, artifact_kind:'memory', change_ref:'shared-project-memory', source_spec:'none',
    source_plan:'none', commit_policy:'conditional', owner:'sdcorejs-explore', stack_profile:'general',
    source_skill:'sdcorejs-explore', confidence:'high', created_at:created,
    ...Object.fromEntries(fields.map(key=>[key,note[key]])),
  };
  const header = Object.entries(metadata).map(([key,value])=>key+': '+JSON.stringify(value));
  return ['---',...header,'---','# '+note.name,'',note.description,'',note.reason,'',note.usage,''].join('\n');
}

export function memoryHeader(content = '') {
  const meta = {};
  for (const row of (content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u)?.[1] ?? '').split(/\r?\n/u)) {
    const match = row.match(/^([a-z_]+):\s*(.*)$/u);
    if (!match) continue;
    const [,key,raw] = match;
    try { meta[key] = raw.startsWith('"') ? JSON.parse(raw) : raw; }
    catch { meta[key] = ''; }
  }
  meta.name ||= content.match(/^#\s+(.+)$/mu)?.[1];
  return meta;
}

function similar(note,meta) {
  if (fold(meta.name) === fold(note.name)) return true;
  if (meta.kind !== note.kind) return false;
  const words = text => new Set(fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean));
  const left = words(note.description), right = words(meta.description);
  return left.size > 0 && [...left].filter(word => right.has(word)).length >= Math.max(left.size,right.size)*0.7;
}

/** Pure planning. Inputs are observations curated by the host, never raw issue or tool payloads. */
export function planMemoryCapture({candidates = [], existing = [], mode = 'auto-notify', context} = {}) {
  if (!Array.isArray(candidates) || !Array.isArray(existing)) return [denied('invalid-inventory')];
  if (existing.some(row => !row || typeof row.content !== 'string' || typeof row.path !== 'string')) return [denied('invalid-inventory')];
  const inventory = existing.map(row => ({...row,meta:memoryHeader(row.content)}));
  let writes = 0;
  return candidates.map(input => {
    if (mode === 'disabled') return skipped;
    if (!memoryModes.includes(mode) || !isMemoryOwner(context) ||
        !['implementation','fix','debug-fix','memory-edit'].includes(context.task_type)) return denied('not-authorized');
    if (!input || typeof input !== 'object') return denied('invalid-fact');
    const issue = screen(input,context);
    if (issue) return denied(issue);
    const note = {team_shared:true,durable:true,...Object.fromEntries(fields.map(key=>[key,input[key]]))};
    const id = identity(note);
    const path = '.sdcorejs/memories/'+note.track+'/'+id.slice(7,31)+'.md';
    const matches = inventory.filter(row => row.path === path || similar(note,row.meta));
    const [prior] = matches;
    if (prior) {
      if (matches.length > 1 || prior.path !== path || identity(prior.meta) !== id ||
          prior.content !== render(prior.meta,prior.meta.created_at) || prior.foreign_changes ||
          sensitiveKinds(prior.content,{customerNames:context.customer_names}).length) return suggest(note,'ambiguous');
      if (['description','reason','usage','recheck','evidence'].every(key => prior.meta[key] === note[key])) return skipped;
      if (prior.pending) return suggest(note,'ambiguous');
    }
    // A passing check can corroborate a user's correction, but cannot supply it.
    // Keep external claims on the normal suggestion path.
    if (note.kind==='correction' && ['command','repository'].includes(note.source)) return skipped;
    if (indirect.includes(note.source) || mode === 'propose' || context.has_workspace !== true || writes >= 3) {
      return suggest(note,'needs-confirmation');
    }
    const content = render(note,prior?.meta.created_at ?? note.confirmed_at);
    const problem = sensitiveKinds(content,{customerNames:context.customer_names})[0];
    if (problem) return denied(problem);
    const write = {path,content,content_hash:digest(content),expected_existing:prior ? digest(prior.content) : 'absent'};
    inventory.push({path,content,meta:memoryHeader(content),pending:true});
    writes++;
    return {status:prior?'update':'new',candidate:note,write};
  });
}

/** Only project a canonical, directly sourced fact. Bodies and commands stay private. */
export function advisoryFact(content, path, context) {
  const meta = memoryHeader(content);
  const note = { ...meta, team_shared: true, durable: true };
  if (!direct.includes(note.source) || screen(note, context) ||
      (note.kind === 'correction' && note.source !== 'user') ||
      path !== '.sdcorejs/memories/' + note.track + '/' + identity(note).slice(7, 31) + '.md' ||
      render(note, meta.created_at) !== content || sensitiveKinds(content, { customerNames: context.customer_names }).length) {
    return null;
  }
  const { description, reason, usage, applies_to } = note;
  return { description, reason, usage, applies_to };
}
