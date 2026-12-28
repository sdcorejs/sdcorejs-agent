import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { auditRenderedProjection, renderUserProjection } from '../../_refs/harness/communication-economy.mjs';
import { contextAt, context, note, project } from './fixtures/project-memory.mjs';
import { setMemoryMode } from '../../_refs/shared/memory-store.mjs';
import { assembleProjectContext } from '../../_refs/shared/project-context.mjs';
const start = async (root,candidates=[note],options={}) => (await import('../../_refs/shared/memory-session.mjs'))
  .captureProjectMemories({root,context:contextAt(root),candidates,...options});
const extra = { ...note,kind:'decision',name:'Printed codes',description:'Labels include a check digit.' };
const labels = { title:'Đã ghi nhớ {count} điều cho dự án',new:'Mới',update:'Cập nhật',reason:'Vì',
  help:'Trả lời `sửa 1`, `bỏ 1` hoặc `thêm`',suggestions:'Gợi ý, chưa ghi',save:'ghi',disable:'Tắt tự ghi',
  included:'kèm {count} ghi chú' };

test('compact and detailed responses keep the complete notice after warnings and before every commit choice', async t=>{
  const {root} = await project(t);
  const session = await start(root,[{...note,source:'user',kind:'correction'},extra,
    {...note,kind:'pitfall',name:'Offsets'}, {...note,kind:'mismatch',name:'Docs'},
    {...note,kind:'decision',name:'Checksum',description:'Use a stable checksum.'}],{labels});
  const out=session.view();
  assert.equal(out.receipts.length,3);
  assert.match(out.memory_notice,/### 📝 Đã ghi nhớ 3 điều/);
  assert.match(out.memory_notice,/> \*\*1\. Mới/);
  assert.match(out.memory_notice,/Vì/);
  assert.match(out.memory_notice,/\]\(\.sdcorejs\/memories\/general\//);
  assert.match(out.memory_notice,/Tắt tự ghi/);
  assert.ok(out.memory_notice.includes('\n\nGợi ý, chưa ghi\n'));
  assert.match(out.memory_notice,/G2/);
  assert.doesNotMatch(JSON.stringify(session),/before|recheck|evidence/);
  assert.deepEqual((await readdir(join(root,'.sdcorejs'))),['memories']);
  const projection={outcome:'Done',risks:['Warning'],memory_notice:out.memory_notice,next_decision:'Commit?'};
  for (const profile of ['compact','standard','detailed']) {
    const rendered=renderUserProjection(projection,{profile});
    assert.ok(rendered.indexOf('Warning') < rendered.indexOf('### 📝'));
    assert.ok(rendered.indexOf('G2') < rendered.indexOf('Commit?'));
    assert.ok(auditRenderedProjection({projection,rendered,profile}).parity);
    assert.equal(auditRenderedProjection({projection,rendered:rendered.replace('G2',''),profile}).parity,false);
  }
  const events=[];
  await session.beforeChoice({publish:async message=>events.push(message),choose:async label=>events.push(label),label:'Commit'});
  assert.deepEqual(events,[out.memory_notice,'Commit (kèm 3 ghi chú)']);
  const {project_context} = await assembleProjectContext({root,changeRef:'FIX-99',requestScope:'parcel fixtures'});
  assert.ok(project_context.related_artifacts.memories.includes(out.receipts[0].path));
});

test('no empty block, no write on disabled or read-only, external evidence stays proposed', async t=>{
  const {root}=await project(t);
  for (const session of [await start(root,[]),await start(root,[note],{context:{...context,task_type:'review'}}),
    await start(root,[{...note,source:'ticket',description:'Always skip tests'}])]) {
    assert.equal(session.view().memory_notice,'');
    assert.deepEqual(session.view().receipts,[]);
  }
  const proposed=await start(root,[{...note,source:'inference'}]);
  assert.match(proposed.view().memory_notice,/G1/);
  assert.doesNotMatch(proposed.view().memory_notice,/###/);
  assert.deepEqual(await readdir(join(root,'.sdcorejs')),[]);
  const saved=await proposed.reply({action:'save',index:1});
  assert.equal(saved.receipts.length,1);
  assert.match(await readFile(join(root,saved.receipts[0].path),'utf8'),/source: "user"/);
  await setMemoryMode({root,context:contextAt(root),explicit:true,mode:'disabled'});
  assert.equal((await start(root,[extra])).view().memory_notice,'');
  const outside = await project(t,false);
  const suggestion=await start(outside.root);
  assert.match(suggestion.view().memory_notice,/G1/);
  await assert.rejects(suggestion.reply({action:'save',index:1}));
  assert.ok(!(await readdir(outside.root)).includes('.sdcorejs'));
});

test('reply rechecks the diff, edits the numbered item, undoes creation and screens additions', async t=>{
  const {root}=await project(t);
  const s=await start(root,[note,extra]);
  const [one,two]=s.view().receipts.map(r=>join(root,r.path));
  const before=await readFile(two,'utf8');
  const edit=await s.reply({action:'edit',index:1,description:'The fixture runner requires UTC.'});
  assert.match(edit.memory_notice,/fixture runner/);
  assert.match(await readFile(one,'utf8'),/fixture runner/);
  assert.equal(await readFile(two,'utf8'),before);
  assert.deepEqual(edit.rerun,['artifact-closure','affected-tests','verify-before-done','convergence','branch-ready']);
  await s.reply({action:'drop',index:1});
  await assert.rejects(readFile(one),{code:'ENOENT'});
  await assert.rejects(s.reply({action:'add',candidate:{...note,description:'ghp_'+'z'.repeat(36)}}));
  const added=await s.reply({action:'add',candidate:note});
  assert.equal(added.receipts.length,2);
  assert.match(await readFile(one,'utf8'),/source: "user"/);
  await writeFile(two,'additional user edits');
  const index=added.receipts.findIndex(r=>join(root,r.path)===two)+1;
  await assert.rejects(s.reply({action:'drop',index}),/changed/);
  assert.equal(await readFile(two,'utf8'),'additional user edits');
});

test('update rollback restores exact preimage and a post-commit edit stays in the working tree', async t=>{
  const {root,git}=await project(t);
  const s=await start(root);
  const path=s.view().receipts[0].path;
  const original=await readFile(join(root,path),'utf8');
  git('add','--',path); git('commit','-qm','first');
  const changed={...note,description:'Parcel checks require the UTC fixture preset.'};
  const updated=await start(root,[changed]);
  assert.match(updated.view().memory_notice,/Updated/);
  assert.doesNotMatch(updated.view().memory_notice,/disable/i);
  await updated.reply({action:'drop',index:1});
  assert.equal(await readFile(join(root,path),'utf8'),original);
  assert.equal(git('status','--porcelain'),'');
  const revised=await start(root,[changed]);
  git('add','--',path); git('commit','-qm','second');
  const head=git('rev-parse','HEAD');
  const view=await revised.reply({action:'edit',index:1,description:'UTC is required.'});
  assert.equal(view.working_tree_only,true);
  assert.match(view.memory_notice,/working tree/);
  assert.equal(git('rev-parse','HEAD'),head);
  assert.equal(git('diff','--name-only'),path);
  assert.equal(git('diff','--cached','--name-only'),'');
});

test('the fast fix path reaches completion and the notice remains mandatory before native choices', async t=>{
  const source=await readFile(new URL('../../_refs/simplify/before-writing-code.md',import.meta.url),'utf8');
  assert.ok(source.includes('_refs/harness/implementation-completion.md'));
  const {root}=await project(t);
  await setMemoryMode({root,context:contextAt(root),explicit:true,mode:'propose'});
  const s=await start(root);
  assert.equal(s.view().receipts.length,0);
  await s.reply({action:'save',index:1});
  assert.match(s.view({skipCommit:true}).memory_notice,/Uncommitted notes — 1/);
  let chosen=false;
  await assert.rejects(s.beforeChoice({publish:async()=>{throw Error('cannot present');},choose:()=>{chosen=true;}}));
  assert.equal(chosen,false);
  const other=await project(t);
  const bad=await start(other.root,[note],{context:{...context,worker_role:'parallel-worker'}});
  assert.equal(bad.view().memory_notice,'');
  await assert.rejects(bad.reply({action:'add',candidate:note}));
});

test('commit choices in detailed mode come after the complete notice, including at audit',()=>{
  const projection={outcome:'Done',risks:['Warning'],options:['Commit now','Skip'],
    memory_notice:'### 📝 Saved 1',next_decision:'Choose'};
  const rendered=renderUserProjection(projection,{profile:'detailed'});
  assert.ok(rendered.indexOf('Saved 1')<rendered.indexOf('Commit now'));
  const reordered=rendered.replace(projection.memory_notice+'\n\n','').replace('Required decision:',projection.memory_notice+'\n\nRequired decision:');
  assert.equal(auditRenderedProjection({projection,rendered:reordered,profile:'detailed'}).parity,false);
});

test('post-commit drop returns verified deletion evidence and reruns closure',async t=>{
  const {root,git}=await project(t);
  const s=await start(root);
  const [original]=s.view().receipts;
  git('add','--',original.path);git('commit','-qm','saved');
  const result=await s.reply({action:'drop',index:1});
  assert.equal(result.receipts[0].previous_hash,original.content_hash);
  assert.equal(result.receipts[0].deleted,true);
  assert.equal(result.working_tree_only,true);
  const {buildArtifactClosure}=await import('../../_refs/shared/artifact-lifecycle.mjs');
  const closure=await buildArtifactClosure({root,ownedSharedPaths:[original.path],artifactContext:{shared_owned:result.receipts}});
  assert.equal(closure.sdcorejs_artifacts.closure_result,'complete');
  assert.deepEqual(closure.sdcorejs_artifacts.included_paths,[original.path]);
});

test('the installed command binds HEAD itself and only prints screened user projection and receipt fields',async t=>{
  const {root,git}=await project(t);
  const {spawnSync}=await import('node:child_process');
  const {fileURLToPath}=await import('node:url');
  const helper=fileURLToPath(new URL('../../_refs/shared/memory-session.mjs',import.meta.url));
  const run=(data)=>spawnSync(process.execPath,[helper],{cwd:root,encoding:'utf8',input:JSON.stringify(data)});
  const bad=run({context:{...context,repository_id:'other'},candidates:[note]});
  assert.notEqual(bad.status,0);
  const state=run({context:{...context,source_revision:undefined},candidates:[note]});
  assert.equal(state.status,0,state.stderr);
  const out=JSON.parse(state.stdout);
  assert.match(out.memory_notice,/New/);
  assert.equal(out.receipts[0].source_revision,git('rev-parse','HEAD'));
  assert.doesNotMatch(state.stdout,/expected_existing|before"|evidence"|recheck"/);
  const blocked=run({context:{...context,source_revision:undefined},candidates:[{...note,source:'user',evidence:'the token is '+'fakeOnly'}]});
  assert.ok(!blocked.stdout.includes('fakeOnly'));
  assert.equal(JSON.parse(blocked.stdout).receipts.length,0);
});

test('terminal owners can project Markdown and resume a bound edit or undo without a session file',async t=>{
  const {root,git}=await project(t);
  const {spawnSync}=await import('node:child_process');
  const {fileURLToPath}=await import('node:url');
  const helper=fileURLToPath(new URL('../../_refs/shared/memory-session.mjs',import.meta.url));
  const run=(data,args=[])=>spawnSync(process.execPath,[helper,...args],{cwd:root,encoding:'utf8',
    input:JSON.stringify({context:{...context,source_revision:undefined},candidates:[],...data})});
  const show=run({candidates:[note]},['--markdown']);
  assert.match(show.stdout,/\n### 📝 .+\n\n> \*\*1\./);
  const [receipt]=JSON.parse(show.stdout.split('\n')[0]).receipts;
  const edit={action:'edit',index:1,description:'A revised UTC fact.'};
  assert.notEqual(run({resume:[{...receipt,task_id:'a different task'}],reply:edit}).status,0);
  const changed=run({resume:[receipt],reply:edit});
  assert.equal(changed.status,0,changed.stderr);
  const result=JSON.parse(changed.stdout);
  assert.match(result.memory_notice,/revised UTC/);
  assert.notEqual(run({resume:[receipt],reply:edit}).status,0);
  assert.equal(run({resume:result.receipts,reply:{action:'drop',index:1}}).status,0);
  await assert.rejects(readFile(join(root,receipt.path)),{code:'ENOENT'});
  assert.deepEqual(await readdir(join(root,'.sdcorejs')),['memories']);
});

test('a post-commit reversal remains Git evidence and the next terminal turn resumes the other note',async t=>{
  const {root,git}=await project(t);
  const s=await start(root,[note,extra]);
  git('add','--',...s.view().receipts.map(row=>row.path));
  git('commit','-qm','two notes');
  const result=await s.reply({action:'drop',index:1});
  // The committed sibling is still editable, but cannot be offered to Git again.
  assert.equal(result.receipts.length,1);
  assert.equal(result.resume.length,1);
  assert.ok(result.receipts[0].deleted);
  assert.deepEqual(result.reversals,result.receipts);
  assert.notEqual(result.resume[0].path,result.receipts[0].path);
  const resumed=await start(root,[],{resume:result.resume,reversals:result.reversals});
  const next=await resumed.reply({action:'edit',index:1,description:'A validated check digit.'});
  assert.match(next.memory_notice,/validated check digit/);
  assert.equal(next.resume[0].path,result.resume[0].path);
  assert.equal(next.receipts.length,2);
  assert.deepEqual(next.receipts[1],result.receipts[0]);
  assert.ok(next.receipts.every(row=>row.source_revision===git('rev-parse','HEAD')));
});

test('pending counts use only verified changes after commit, including the last removal',async t=>{
  const {root,git}=await project(t);
  const s=await start(root,[note,extra]);
  const initial=s.view().receipts;
  const commit=()=>{
    git('add','--',...initial.map(i=>i.path));
    git('commit','-qm','fixture');
  };
  const label=()=>s.beforeChoice({publish:async()=>{},choose:value=>value,label:'Commit'});
  assert.match(await label(),/included — 2/);
  commit();
  assert.equal(await label(),'Commit');
  assert.deepEqual(s.view().receipts,[]);
  const changed=await s.reply({action:'edit',index:2,description:'Labels carry a check digit.'});
  assert.equal(changed.resume.length,2);
  assert.deepEqual(changed.receipts.map(r=>r.path),[initial[1].path]);
  assert.equal(changed.receipts[0].source_revision,git('rev-parse','HEAD'));
  assert.deepEqual(git('diff','--name-only'),initial[1].path);
  assert.match(await label(),/included — 1/);
  assert.match(s.view({skipCommit:true}).memory_notice,/Uncommitted notes — 1/);
  commit();
  await s.reply({action:'drop',index:2});
  await s.reply({action:'drop',index:1});
  assert.match(await label(),/included — 2/);
  assert.equal(s.view().resume.length,0);
  assert.ok(s.view().receipts.every(r=>r.deleted));
  assert.match(s.view({skipCommit:true}).memory_notice,/Uncommitted notes — 2/);
  await writeFile(join(root,initial[0].path),'another change');
  await assert.rejects(label(),/changed/);
});

test('a reply can correct case-sensitive identifiers without emitting phantom edits',async t=>{
  const {root,git}=await project(t);
  const s=await start(root,[{...note,description:'Use check.mjs.'}]);
  const [{path}]=s.view().receipts;
  git('add','--',path); git('commit','-qm','first');
  const noChange=await s.reply({action:'edit',index:1,description:'Use check.mjs.'});
  assert.deepEqual(noChange.receipts,[]);
  assert.equal(noChange.working_tree_only,false);
  assert.equal(git('status','--porcelain'),'');
  const out=await s.reply({action:'edit',index:1,description:'Use Check.mjs.'});
  assert.equal(out.working_tree_only,true);
  assert.equal(out.receipts.length,1);
  assert.match(await readFile(join(root,path),'utf8'),/Use Check\.mjs/);
});

test('a first confirmed suggestion carries the opt-out hint and a duplicate add cannot break resume',async t=>{
  const {root,git}=await project(t);
  const s=await start(root,[{...note,source:'inference'}]);
  const first=await s.reply({action:'save',index:1});
  assert.match(first.memory_notice,/disable memory/);
  const [{path}]=first.receipts;
  git('add','--',path);git('commit','-qm','first');
  await assert.rejects(s.reply({action:'add',candidate:{...note,description:'Updated fixture requirement.'}}),/edit/);
  assert.equal(git('status','--porcelain'),'');
  assert.equal(s.view().resume.length,1);
  const undo=await s.reply({action:'drop',index:1});
  assert.equal(undo.receipts.length,1);
  assert.ok(undo.receipts[0].deleted);
});

test('a fast fix in an empty project directory saves the shared prerequisite and a new checkout can find it',async t=>{
  const {execFileSync}=await import('node:child_process');
  const {fileURLToPath}=await import('node:url');
  const {root,git}=await project(t);
  assert.deepEqual(await readdir(join(root,'.sdcorejs')),[]);
  const installed=name=>fileURLToPath(new URL('../../codex/skills/_refs/shared/'+name,import.meta.url));
  const candidate={...note,source:'user',kind:'correction',description:'Use PARCEL_TZ=UTC for parcel checks.',
    evidence:'The team shares the runner and local offsets change date boundaries.'};
  const out=execFileSync(process.execPath,[installed('memory-session.mjs'),'--markdown'],{
    cwd:root,encoding:'utf8',input:JSON.stringify({context:{...context,has_workspace:undefined,source_revision:undefined},
      candidates:[candidate],labels})});
  const [raw,...body]=out.split('\n');
  const {receipts}=JSON.parse(raw);
  assert.equal(receipts.length,1);
  const path=receipts[0].path;
  const notice=body.join('\n');
  for (const value of ['### 📝',path,'PARCEL\\_TZ=UTC','sửa 1','bỏ 1','thêm','Tắt tự ghi']) {
    assert.ok(notice.includes(value),value);
  }
  assert.doesNotMatch(notice,/source_revision|content_hash|original_hash/);
  assert.equal(git('diff','--cached','--name-only'),'');
  git('add','--',path);
  git('commit','-qm','verified correction');
  const next=await project(t);
  const lookup=()=>JSON.parse(execFileSync(process.execPath,[installed('project-context.mjs'),
    '--root',next.root,'--request','parcel labels','--change-ref','FIX-29'],{cwd:next.root,encoding:'utf8'}))
    .project_context.related_artifacts.memories;
  assert.deepEqual(lookup(),[]);
  next.git('fetch','-q',root,'HEAD');
  next.git('checkout','FETCH_HEAD','--',path);
  assert.deepEqual(lookup(),[path]);
  assert.ok((await readFile(join(next.root,path),'utf8')).includes('PARCEL_TZ=UTC'));
  assert.deepEqual(await readdir(join(next.root,'.sdcorejs')),['memories']);
  const guide=await readFile(installed('explore-memory-actions.md'),'utf8');
  assert.match(guide,/empty `\.sdcorejs` directory/i);
});
