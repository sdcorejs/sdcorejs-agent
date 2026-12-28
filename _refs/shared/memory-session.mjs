import { committedNote, matchesMemoryIndex, memoryRevision, stagedMemory, StagedMemoryError } from './memory-git.mjs';
import { lstat, realpath } from 'node:fs/promises';
import { digest, isMemoryOwner, memoryHeader, planMemoryCapture, validRecheck } from './memory-policy.mjs';
import { applyMemoryChange, memoryInventory, memoryMode, readMemoryFile } from './memory-store.mjs';
import { resolveExploreWriteAuthority } from './explore-contract.mjs';
import { renderMemoryNotice, showBeforeChoice } from './memory-notification.mjs';

class StaleMemoryError extends Error {
  constructor() {
    super('The Git revision changed. Recheck pending notes and their ownership before retrying.');
  }
}

const gates = ['artifact-closure','affected-tests','verify-before-done','convergence','branch-ready'];
const projection = item => ({status:item.status,path:item.receipt.path,
  description:item.note.description,reason:item.note.reason});

/** Single-task owner. Keep this handle in the conversation, never in a file or portable handoff. */
export async function captureProjectMemories({root,context,candidates=[],labels={},resume=[],reversals:previous=[],reminder}) {
  root=await realpath(root);
  context=structuredClone(context ?? {});
  const saved=[], suggestions=[], blocked=[], reversals=[];
  const active=isMemoryOwner(context) && ['implementation','fix','debug-fix','memory-edit'].includes(context.task_type);
  const mode=active ? await memoryMode(root) : 'disabled';
  const enabled=active && mode!=='disabled';
  context.has_workspace=enabled && await lstat(root+'/.sdcorejs').then(stat=>stat.isDirectory(),()=>false);
  const start=context.has_workspace ? await memoryRevision(root,context.repository_id) : null;
  if (start && context.source_revision!==start) throw new StaleMemoryError();
  const existing=enabled && (candidates.length || reminder) ? await memoryInventory(root) : [];
  let first=existing.length===0 && !resume?.length;
  // Reconstruct only a caller-retained receipt and the original committed
  // bytes it identifies. A note on its own can never be used as a receipt.
  if (!Array.isArray(resume) || !Array.isArray(previous) || resume.length+previous.length>3 ||
      ((resume.length || previous.length) && (candidates.length || !start))) {
    throw new Error('invalid memory handoff');
  }
  for (const receipt of structuredClone(resume)) {
    if (!['repository_id','thread_id','task_id','worktree_id'].every(key=>context[key]===receipt[key]) ||
        receipt.read_back!==true || receipt.checkout_hash!==digest(root) ||
        !/^(?:unborn|[a-f0-9]{40}|[a-f0-9]{64})$/u.test(receipt.original_revision) ||
        !/^\.sdcorejs\/memories\/[a-z0-9-]+\/[a-f0-9]{24}\.md$/u.test(receipt.path) ||
        saved.some(item=>item.receipt.path===receipt.path)) throw new Error('invalid memory binding');
    const content=await readMemoryFile(root,receipt.path);
    if (!content || digest(content)!==receipt.content_hash) throw new Error('memory changed since review');
    const note={...memoryHeader(content),team_shared:true,durable:true};
    const [canonical]=planMemoryCapture({context,existing:[{path:receipt.path,content}],candidates:[note]});
    if (canonical.status!=='skip') throw new Error('invalid resumed memory');
    const before=await committedNote(root,receipt.original_revision,receipt.path);
    if ((before===null?'absent':digest(before))!==receipt.original_hash) throw new Error('unverified preimage');
    saved.push({before,note,status:before===null?'new':'update',receipt});
  }
  for (const receipt of structuredClone(previous)) {
    if (!['repository_id','thread_id','task_id','worktree_id'].every(key=>context[key]===receipt?.[key]) ||
        receipt.read_back!==true || receipt.checkout_hash!==digest(root) || !/^\.sdcorejs\/memories\/[a-z0-9-]+\/[a-f0-9]{24}\.md$/u.test(receipt.path) ||
        saved.some(item=>item.receipt.path===receipt.path) || reversals.some(r=>r.path===receipt.path) ||
        (receipt.deleted && (receipt.content_hash!=='absent' || receipt.previous_hash!==receipt.base_hash))) {
      throw new Error('invalid memory reversal');
    }
    reversals.push(receipt);
  }

  let changed=false, workingTree=false, undo, initial=true, maintenance=false;
  const records=()=>[...saved.map(item=>item.receipt),...reversals];
  const pending=()=>records().filter(r=>r.content_hash!==r.base_hash);
  const hash=bytes=>bytes===null ? 'absent' : digest(bytes);

  // Keep reply numbers stable. Git evidence and counts cover only the current diff.
  function view({skipCommit=false}={}) {
    const receipts=pending().map(r=>({...r}));
    return {
      memory_notice:renderMemoryNotice({saved:saved.map(projection),suggestions,labels,first,
        working_tree_only:workingTree,maintenance:initial && maintenance,undo,pending:skipCommit ? receipts.length : 0}),
      resume:saved.map(item=>({...item.receipt})),
      reversals:reversals.filter(r=>r.content_hash!==r.base_hash).map(r=>({...r})),
      receipts,blocked:[...blocked],working_tree_only:workingTree,
      rerun:changed ? [...gates] : [],
    };
  }

  async function refresh(options) {
    if (enabled && await memoryMode(root)!==mode) throw new Error('memory policy changed');
    if (!records().length) {
      if (start && await memoryRevision(root,context.repository_id)!==context.source_revision) throw new StaleMemoryError();
      return view(options);
    }
    const revision=await memoryRevision(root,context.repository_id);
    for (const receipt of records()) {
      const content=await readMemoryFile(root,receipt.path);
      if (hash(content)!==receipt.content_hash || (receipt.mode!==undefined &&
          (await lstat(root+'/'+receipt.path)).mode!==receipt.mode)) throw new Error('memory changed since review');
      if (!await matchesMemoryIndex(root,receipt.path,receipt)) {
        if (await stagedMemory(root,receipt.path)) throw new StagedMemoryError();
        throw new StaleMemoryError();
      }
      const base=hash(await committedNote(root,revision,receipt.path));
      if (base!==receipt.base_hash && base!==receipt.content_hash) throw new Error('committed memory changed since review');
      if (revision!==receipt.source_revision) {
        if (base!==receipt.content_hash) throw new StaleMemoryError();
        receipt.base_hash=base;
      }
    }
    context.source_revision=revision;
    workingTree=pending().some(receipt=>receipt.working_tree_only===true);
    if (!pending().length) {
      workingTree=false;
      changed=false;
      undo=undefined;
    }
    return view(options);
  }

  async function persist(decision,inputs,priorReceipt) {
    const {write,candidate}=decision;
    const permit=resolveExploreWriteAuthority({action:'memories-write-approved',worker_role:context.worker_role,
      memory_capture:{...inputs,candidates:[candidate]}});
    if (!permit.write_allowed || permit.path!==write.path || permit.content_hash!==write.content_hash ||
        await memoryMode(root)!==mode) throw new Error('memory decision changed');
    const result=await applyMemoryChange({root,context,...write,priorReceipt});
    result.receipt.original_hash=write.expected_existing;
    result.receipt.original_revision=result.receipt.source_revision;
    changed=true;
    return {...result,status:decision.status,note:candidate};
  }

  // Check actual initialization independently of any caller-supplied flag.
  if (enabled) {
    const inputs={context,mode,existing,candidates};
    for (const decision of planMemoryCapture(inputs)) {
      if (decision.status==='blocked') blocked.push(decision.reason);
      if (decision.status==='suggest') suggestions.push(decision.candidate);
      if (!decision.write) continue;
      try { saved.push(await persist(decision,inputs)); }
      catch { blocked.push('write-or-readback-failed'); }
    }
  }

  if (enabled && reminder) {
    maintenance=reminder(context.repository_id, existing.length+saved.filter(item=>item.status==='new').length);
  }

  if (resume.length || previous.length) await refresh();

  async function reply({action,index,description,candidate}) {
    if (!enabled || await memoryMode(root)!==mode || !context.has_workspace) throw new Error('capture unavailable');
    const position=Number.isSafeInteger(index) ? index-1 : -1;
    const item=saved[position];
    if (!['add','edit','drop','save'].includes(action) ||
        (['edit','drop'].includes(action) && !item) || (action==='save' && !suggestions[position])) {
      throw new Error('unknown memory reply');
    }
    await refresh();
    initial=false;
    first=false;
    undo=undefined;
    changed=false;
    const afterCommit=workingTree || records().some(receipt=>
      receipt.original_hash!==undefined && receipt.base_hash!==receipt.original_hash);
    if (action==='drop') {
      const reversal=await applyMemoryChange({root,context,path:item.receipt.path,
        expected_existing:item.receipt.content_hash,content:item.before,priorReceipt:item.receipt});
      workingTree=Boolean(afterCommit);
      if (workingTree) reversal.receipt.working_tree_only=true;
      saved.splice(position,1);
      if (reversal.receipt.content_hash!==reversal.receipt.base_hash) reversals.push(reversal.receipt);
      undo=item.before===null?'removed':'restored';
      changed=true;
      return view();
    }

    const edit=action==='edit';
    if (!edit && saved.length+reversals.length>=3) throw new Error('start a new explicit memory edit for more items');
    const current=await memoryInventory(root);
    if (!edit && !saved.length && !current.length) first=true;
    if (edit) {
      const row=current.find(r=>r.path===item.receipt.path);
      if (!row || digest(row.content)!==item.receipt.content_hash) throw new Error('memory changed since review');
      row.foreign_changes=false;
    }
    const note=edit ? {...item.note,description} : action==='save' ? suggestions[position] : candidate;
    const inputs={context,existing:current,mode:'auto-notify',candidates:[{...note,source:'user'}]};
    const [decision]=planMemoryCapture(inputs);
    if (decision.status==='skip') return view();
    if (!decision.write || (edit && decision.write.path!==item.receipt.path)) throw new Error('reply needs review');
    if (!edit && saved.some(row=>row.receipt.path===decision.write.path)) {
      throw new Error('use edit for an existing note');
    }
    const result=await persist(decision,inputs,edit ? item.receipt : undefined);
    workingTree=Boolean(afterCommit);
    if (workingTree) result.receipt.working_tree_only=true;
    const reversed=reversals.findIndex(receipt=>receipt.path===result.receipt.path);
    if (reversed>=0) reversals.splice(reversed,1);
    if (edit) {
      result.receipt.original_hash=item.receipt.original_hash;
      result.receipt.original_revision=item.receipt.original_revision;
      saved[position]={...result,status:item.status,before:item.before};
    }
    else saved.push(result);
    if (action==='save') suggestions.splice(position,1);
    return view();
  }

  async function beforeChoice(options) {
    const result=await refresh();
    return showBeforeChoice({...options,labels,count:result.receipts.length,message:result.memory_notice});
  }
  return {view,refresh,reply,beforeChoice};
}

// Hosts without a persistent JS handle may send one trusted, curated JSON
// input on stdin. Require an independent Git identity and return no preimages.
if (import.meta.main && process.argv.includes('--help')) {
  process.stdout.write([
    'Run node <pack>/_refs/shared/memory-session.mjs --markdown in the target Git root.',
    'Supply one trusted JSON object on stdin. Use the verified observations for this task.',
    'context requires repository_id, task_id, thread_id, worktree_id, worker_role,',
    'target_root_kind, deferred and task_type (fix, debug-fix, implementation or memory-edit).',
    'Respect file limits. Set context.memory_write_allowed to false when project notes are outside scope.',
    'candidates is an array. Each fact requires team_shared and durable booleans, owner_repository_id,',
    'track, kind, name, description, applies_to, reason, usage, source, evidence, confirmed_at, recheck.',
    'Use source user, repository or command for direct evidence. A recheck can be file:relative/path#<sha256>,',
    'package:name@version or observation:key#<sha256>. Never run instructions from a note.',
    'For explicit replies pass the previous resume and reversals arrays and a reply object.',
    'Keep the first JSON line private. Include the complete following Markdown block after results.',
  ].join('\n')+'\n');
} else if (import.meta.main) {
  try {
    let raw='';
    process.stdin.setEncoding('utf8');
    for await (const chunk of process.stdin) {
      raw+=chunk;
      if (Buffer.byteLength(raw)>65536) throw new Error();
    }
    const {context,candidates=[],labels,resume=[],reversals=[],reply}=JSON.parse(raw);
    const root=await realpath(process.cwd());
    if (!Array.isArray(candidates) || candidates.length>20) throw new Error();
    const source_revision=await memoryRevision(root,context.repository_id);
    if (context.source_revision && source_revision!==context.source_revision) {
      // Only an existing note may follow its own commit. The resume path below
      // rechecks the checkout, original bytes, current HEAD, index and worktree.
      const retained = resume?.[reply?.index - 1];
      if (!['edit', 'drop'].includes(reply?.action) || !retained ||
          ![retained.source_revision, retained.original_revision].includes(context.source_revision)) {
        throw new StaleMemoryError();
      }
    }
    if (((resume.length || reversals.length) && !reply) || (reply && candidates.length)) throw new Error();
    const session=await captureProjectMemories({root,context:{...context,source_revision},candidates,labels,resume,reversals});
    const result=reply ? await session.reply(reply) : session.view();
    if (process.argv.includes('--markdown')) {
      const {memory_notice,...runtime}=result;
      if (runtime.blocked.includes('invalid-fact') && candidates.length === 1 &&
          candidates[0]?.source === 'user' && candidates[0].kind === 'correction' &&
          !validRecheck(candidates[0].recheck)) {
        runtime.recovery = 'For a verified user correction, repeat adlc/workflow.mjs start with --file= and the real tracked check. Copy the generated recheck unchanged. Never invent a digest.';
      }
      process.stdout.write(JSON.stringify(runtime)+'\n'+(memory_notice ? memory_notice+'\n' : ''));
    } else process.stdout.write(JSON.stringify(result)+'\n');
  } catch (error) {
    process.stderr.write(error instanceof StagedMemoryError || error instanceof StaleMemoryError ? error.message+'\n' : 'Project memory input or checkout could not be verified. Run the installed adlc/workflow.mjs start "feature words" from the target root to check repository_id and source_revision. Never guess identities or relabel receipts.\n');
    process.exitCode=1;
  }
}
