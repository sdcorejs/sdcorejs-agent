import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { readFile,writeFile } from 'node:fs/promises';
import { contextAt, context,note,project } from './fixtures/project-memory.mjs';
import { captureProjectMemories } from '../../_refs/shared/memory-session.mjs';
import { assembleProjectContext } from '../../_refs/shared/project-context.mjs';
import { digest } from '../../_refs/shared/memory-policy.mjs';

const helpers=()=>import('../../_refs/shared/memory-recheck.mjs');

test('file, installed package, allowlisted observation and legacy rechecks are data only', async()=>{
  const {evaluateMemoryRecheck:check}=await helpers();
  const evidence={source_hashes:{'check.mjs':'b'.repeat(64)},packages:{'@unit/parser':'2.0.0'},
    observations:{timezone:'a'.repeat(64)},owner_repository_id:context.repository_id};
  for(const recheck of [note.recheck,'package:@unit/parser@2.0.0','observation:timezone#'+'a'.repeat(64)]) {
    assert.equal(check({...note,recheck},evidence).status,'fresh');
    assert.equal(check({...note,recheck},{}).status,'needs-recheck');
  }
  for(const recheck of [null,'package:@unit/parser@1.2.3','observation:raw#'+'a'.repeat(64),
    'file:../check.mjs#'+'b'.repeat(64),'command:echo unknown']) {
    assert.equal(check({...note,recheck},evidence).status,'needs-recheck');
  }
  assert.equal(check(note,{...evidence,conflicting_paths:['check.mjs']}).status,'conflicting');
  assert.equal(check(note,{...evidence,owner_repository_id:'foreign'}).status,'unrelated');
});

test('context labels a drifted note, prioritizes current evidence and only updates after checked correction',async t=>{
  const {root,git}=await project(t);
  const s=await captureProjectMemories({root,context:contextAt(root),candidates:[note]});
  const [{path}]=s.view().receipts;
  git('add','--',path); git('commit','-qm','seed');
  const current={owner_repository_id:context.repository_id,source_hashes:{'check.mjs':'d'.repeat(64)}};
  const read=async()=> (await assembleProjectContext({root,requestScope:'parcel clock',memoryEvidence:current})).project_context;
  const initial=await read();
  assert.deepEqual(initial.related_artifacts.memories,[path]);
  assert.equal(initial.memory_policy.checks[0].status,'needs-recheck');
  assert.equal(git('status','--porcelain'),'');
  const corrected={...note,recheck:'file:check.mjs#'+'d'.repeat(64),description:'Parcel checks now pin their clock.',
    source:'repository',evidence:'The current fixture sets UTC.'};
  const update=await captureProjectMemories({root,context:contextAt(root),candidates:[corrected]});
  assert.match(update.view().memory_notice,/Updated/);
  assert.equal((await read()).memory_policy.checks[0].status,'fresh');
  assert.equal(git('diff','--name-only'),path);
  await update.reply({action:'drop',index:1});
  assert.equal((await read()).memory_policy.checks[0].status,'needs-recheck');
});

test('maintenance is explicit, compare-and-swap guarded and reversible without persistent reminders',async t=>{
  const {root,git}=await project(t);
  const {mergeProjectMemories,createMemoryReminder}=await helpers();
  const reminder=createMemoryReminder();
  assert.equal(reminder(context.repository_id,40),false);
  assert.equal(reminder(context.repository_id,41),true);
  assert.equal(reminder(context.repository_id,42),false);
  assert.equal(reminder('elsewhere',41),true);
  const s=await captureProjectMemories({root,context:contextAt(root),candidates:[note]});
  const [keep]=s.view().receipts;
  const source=await readFile(join(root,keep.path),'utf8');
  const other='.sdcorejs/memories/general/legacy.md';
  await writeFile(join(root,other),source);
  git('add','--',other,keep.path);git('commit','-qm','two records');
  const request={root,context:{...contextAt(root),task_type:'memory-edit'},keep,
    remove:{path:other,content_hash:digest(source)},explicit:true};
  for (const change of [{explicit:false},{context:{...request.context,worker_role:'parallel-worker'}},
    {keep:{...keep,content_hash:'old'}},{remove:keep},{remove:{path:'../other',content_hash:digest(source)}}]) {
    await assert.rejects(mergeProjectMemories({...request,...change}));
  }
  const merged=await mergeProjectMemories(request);
  assert.deepEqual(merged.paths,[other]);
  assert.equal(await readFile(join(root,keep.path),'utf8'),source);
  await assert.rejects(readFile(join(root,other)),{code:'ENOENT'});
  await merged.undo();
  assert.equal(git('status','--porcelain'),'');
  await writeFile(join(root,other),source+'user change');
  await assert.rejects(mergeProjectMemories(request));
  assert.equal(await readFile(join(root,other),'utf8'),source+'user change');
});

test('terminal owners can discover required capture fields and recheck descriptors without a write',async t=>{
  const {root,git}=await project(t);
  const {spawnSync}=await import('node:child_process');
  const {fileURLToPath}=await import('node:url');
  const helper=fileURLToPath(new URL('../../_refs/shared/memory-session.mjs',import.meta.url));
  const result=spawnSync(process.execPath,[helper,'--help'],{cwd:root,input:'ignored',encoding:'utf8',timeout:3000});
  assert.equal(result.status,0);
  for (const word of ['--markdown','team_shared','durable','task_type','file:','recheck','resume']) assert.ok(result.stdout.includes(word));
  assert.equal(git('status','--porcelain','-uall'),'');
});

test('case-only file rename refreshes the descriptor even when Git reports identical file bytes',async t=>{
  const {terminalProject}=await import('./fixtures/project-memory.mjs');
  const {root,git,run,commit}=await terminalProject(t);
  const content='export const clock = 24;\n', hash=digest(content).slice(7);
  await writeFile(join(root,'check.mjs'),content);
  const first=run({candidates:[{...note,recheck:'file:check.mjs#'+hash}]});
  const [{path}]=first.receipts;
  commit('check.mjs',path);
  git('mv','check.mjs','intermediate.mjs');
  git('mv','intermediate.mjs','Check.mjs');
  git('commit','-qm','correct the filename');
  const lookup=async()=> (await assembleProjectContext({root,requestScope:'parcel clock',changeRef:'FIX-55',
    memoryEvidence:{owner_repository_id:context.repository_id,source_hashes:{'Check.mjs':hash}}})).project_context.memory_policy.checks;
  assert.equal((await lookup())[0].status,'needs-recheck');
  const updated=run({candidates:[{...note,recheck:'file:Check.mjs#'+hash,source:'repository'}]},{task_id:'FIX-29'});
  assert.match(updated.memory_notice,/Updated/);
  assert.deepEqual(updated.receipts.map(r=>r.path),[path]);
  assert.ok((await readFile(join(root,path),'utf8')).includes('file:Check.mjs#'+hash));
  assert.deepEqual(await lookup(),[{path,status:'fresh',usable:true}]);
  run({resume:updated.resume,reply:{action:'drop',index:1}},{task_id:'FIX-29'});
  assert.equal(git('status','--porcelain'),'');
  assert.equal((await lookup())[0].status,'needs-recheck');
});

test('a correction only to the source path in evidence stays case-sensitive and reversible',async t=>{
  const {terminalProject}=await import('./fixtures/project-memory.mjs');
  const {root,git,run,commit}=await terminalProject(t);
  const original={...note,evidence:'src/check.mjs runs the fixture.'};
  const updated={...original,evidence:'src/Check.mjs runs the fixture.'};
  const {path}=run({candidates:[original]}).receipts[0];
  commit(path);
  const previous=await readFile(join(root,path));
  const response=run({candidates:[updated]},{task_id:'FIX-34'});
  assert.deepEqual(response.receipts.map(i=>i.path),[path]);
  assert.match(response.memory_notice,/Updated/);
  assert.ok((await readFile(join(root,path),'utf8')).includes(updated.evidence));
  const undo=run({resume:response.resume,reply:{action:'drop',index:1}},{task_id:'FIX-34'});
  assert.deepEqual(undo.receipts,[]);
  assert.deepEqual(await readFile(join(root,path)),previous);
  assert.equal(git('status','--porcelain'),'');
});
