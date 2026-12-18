import { evaluateLessonFreshness } from './learning-loop.mjs';
import { digest, isMemoryOwner, memoryHeader, validRecheck } from './memory-policy.mjs';
import { applyMemoryChange, memoryInventory, memoryMode, readMemoryFile } from './memory-store.mjs';
import { sensitiveKinds } from './secret-screening.mjs';

const recheck = {status:'needs-recheck',usable:false};
const outcome = status => ({status,usable:status==='fresh'});

/** Compare only host-supplied observations. No filesystem path or command is trusted from a note. */
export function evaluateMemoryRecheck(note, evidence = {}) {
  if (!note || !evidence || !note.owner_repository_id || !evidence.owner_repository_id) return {...recheck};
  if (note.owner_repository_id !== evidence.owner_repository_id) return outcome('unrelated');
  if (note.lesson_id) {
    const {status}=evaluateLessonFreshness(note,evidence);
    return ['stale','unknown'].includes(status) ? {...recheck} : outcome(status);
  }
  const descriptor=note.recheck;
  if (typeof descriptor!=='string' || !validRecheck(descriptor)) return {...recheck};
  const [type,value]=descriptor.split(':');
  const split=value.lastIndexOf(type==='package'?'@':'#');
  const key=value.slice(0,split), expected=value.slice(split+1);
  const observed={file:evidence.source_hashes,package:evidence.packages,observation:evidence.observations}[type];
  if (evidence.conflicting_paths?.includes(key)) return outcome('conflicting');
  return observed && Object.hasOwn(observed,key) && observed[key]===expected ? outcome('fresh') : {...recheck};
}

/** Allocate once per conversation. A reminder has no persistence or cleanup authority. */
export function createMemoryReminder() {
  const seen=new Set();
  return (repositoryId,count) => {
    if (!repositoryId || !Number.isInteger(count) || count<=40 || seen.has(repositoryId)) return false;
    seen.add(repositoryId);
    return true;
  };
}

/** Consolidate one user-selected pair. The retained note must already contain the approved facts. */
export async function mergeProjectMemories({root,context,explicit,keep,remove}) {
  if (!isMemoryOwner(context) || context.task_type!=='memory-edit' || explicit!==true ||
      !keep?.path || !remove?.path || keep.path===remove.path || await memoryMode(root)==='disabled') {
    throw new Error('explicit memory reconciliation required');
  }
  const inventory=await memoryInventory(root);
  async function verify(item) {
    const row=inventory.find(r=>r.path===item.path);
    if (!row || row.foreign_changes) throw new Error('unowned or dirty memory');
    const content=await readMemoryFile(root,item.path);
    if (!content || digest(content)!==item.content_hash ||
        sensitiveKinds(content,{customerNames:context.customer_names}).length) throw new Error('memory changed or unsafe');
    const meta=memoryHeader(content);
    if (meta.owner_repository_id!==context.repository_id || meta.owner!=='sdcorejs-explore' ||
        meta.artifact_kind!=='memory' || meta.commit_policy!=='conditional' || !meta.kind || !meta.applies_to) {
      throw new Error('memory ownership or scope missing');
    }
    return {content,meta};
  }
  const retained=await verify(keep), donor=await verify(remove);
  if (!['track','kind','applies_to'].every(key=>retained.meta[key]===donor.meta[key])) {
    throw new Error('memory scopes differ');
  }
  if (digest(await readMemoryFile(root,keep.path))!==keep.content_hash) throw new Error('retained memory changed');
  const result=await applyMemoryChange({root,context,path:remove.path,content:null,expected_existing:remove.content_hash});
  return {
    paths:[remove.path],receipt:result.receipt,
    rerun:['artifact-closure','affected-tests','verify-before-done','convergence','branch-ready'],
    undo:()=>applyMemoryChange({root,context,path:remove.path,content:donor.content,expected_existing:'absent',undoDeletion:result.receipt}),
  };
}
