import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { join } from 'node:path';
import { readFile, unlink, writeFile } from 'node:fs/promises';
import { buildArtifactClosure } from '../../_refs/shared/artifact-lifecycle.mjs';
import { captureProjectMemories } from '../../_refs/shared/memory-session.mjs';
import { digest } from '../../_refs/shared/memory-policy.mjs';
import { context, note, terminalProject } from './fixtures/project-memory.mjs';

const revised={...note,description:'The nightly parcel checks require UTC.'};
const edit={action:'edit',index:1,description:revised.description};
const drop={action:'drop',index:1};
async function closure(root,receipts) {
  return (await buildArtifactClosure({root,ownedSharedPaths:receipts.map(r=>r.path),
    artifactContext:{shared_owned:receipts}})).sdcorejs_artifacts;
}

for (const state of ['deleted','staged removal','staged addition missing on disk']) {
  test('automatic capture preserves a user path that is '+state, async t=>{
    const {root,git,run,commit}=await terminalProject(t);
    const {path}=run({candidates:[note]}).receipts[0];
    const file=join(root,path);
    if (state==='staged addition missing on disk') {
      await writeFile(file,'User draft only in the index.\n');
      git('add','--',path);
    } else commit(path);
    await unlink(file);
    if (state==='staged removal') git('add','--',path);
    const status=()=>[git('write-tree'),git('status','--porcelain','-uall')];
    const before=status();
    const result=run({candidates:[revised]},{task_id:'FIX-29'});
    assert.deepEqual(result.receipts,[]);
    assert.doesNotMatch(result.memory_notice,/Project notes saved/);
    assert.deepEqual((await closure(root,result.receipts)).included_paths,[]);
    await assert.rejects(readFile(file),{code:'ENOENT'});
    assert.deepEqual(status(),before);
  });
}

for (const operation of [edit,drop]) {
  test('a staged note stops '+operation.action+' until explicitly unstaged, without touching another path',async t=>{
    const {root,git,run,commit,invoke}=await terminalProject(t);
    const {resume}=run({candidates:[note]});
    const {path}=resume[0],file=join(root,path);
    await writeFile(join(root,'other.txt'),'other task');
    git('add','--','other.txt',path);
    const staged=git('write-tree'),bytes=await readFile(file);
    const child=invoke({resume,reply:operation});
    assert.equal(child.status,1);
    assert.match(child.stderr,/staged/i);
    assert.equal(child.stdout,'');
    assert.deepEqual(await readFile(file),bytes);
    assert.equal(git('write-tree'),staged);
    git('restore','--staged','--',path);
    const result=run({resume,reply:operation});
    assert.deepEqual(git('diff','--cached','--name-only'),'other.txt');
    if (operation===drop) {
      assert.deepEqual(result.receipts,[]);
      await assert.rejects(readFile(file),{code:'ENOENT'});
      commit('other.txt');
      assert.equal(git('ls-tree','HEAD','--',path),'');
    } else {
      assert.equal(result.receipts[0].content_hash,digest(await readFile(file)));
      assert.ok((await readFile(file,'utf8')).includes(operation.description));
    }
  });
}

test('closure checks staged bytes independently even if the workspace matches the receipt',async t=>{
  const {root,git,run}=await terminalProject(t);
  const {receipts}=run({candidates:[note]});
  const {path}=receipts[0],file=join(root,path),bytes=await readFile(file);
  await writeFile(file,Buffer.concat([bytes,Buffer.from('Staged user edit.\n')]));
  git('add','--',path);
  await writeFile(file,bytes);
  const before=git('write-tree');
  const bad=await closure(root,receipts);
  assert.equal(bad.closure_result,'incomplete');
  assert.equal(git('write-tree'),before);
  git('add','--',path);
  assert.equal((await closure(root,receipts)).closure_result,'complete');
});

for (const withEdit of [false,true]) {
  test('committed new note '+(withEdit?'edited then ':'')+'dropped across processes uses the committed preimage',async t=>{
    const {root,git,run,commit}=await terminalProject(t);
    const initial=run({candidates:[note]});
    const {path,content_hash}=initial.receipts[0];
    const head=commit(path);
    const latest=withEdit ? run({resume:initial.resume,reply:edit}) : initial;
    if (withEdit) assert.notEqual(latest.receipts[0].content_hash,content_hash);
    const result=run({resume:latest.resume,reply:drop});
    assert.equal(result.receipts[0].previous_hash,content_hash);
    assert.equal(result.receipts[0].deleted,true);
    assert.equal(result.receipts[0].source_revision,head);
    assert.equal(result.working_tree_only,true);
    assert.deepEqual(result.resume,[]);
    assert.equal(git('rev-parse','HEAD'),head);
    assert.equal(git('diff','--cached','--name-only'),'');
    assert.equal(git('diff','--name-status'),'D\t'+path);
    const check=await closure(root,result.receipts);
    assert.deepEqual(check.included_paths,[path]);
    assert.equal(check.closure_result,'complete');
    git('add','--',path);
    assert.equal((await closure(root,result.receipts)).closure_result,'complete');
    git('commit','-qm','explicit removal');
    assert.equal((await closure(root,result.receipts)).closure_result,'complete');
    assert.equal(git('status','--porcelain'),'');
  });
}

test('a persistent owner checks Git identity on initial capture and again before a reply',async t=>{
  const {root,git,commit}=await terminalProject(t);
  const capture=()=>captureProjectMemories({root,context:{...context,source_revision:git('rev-parse','HEAD')},candidates:[note]});
  const session=await capture();
  const [{path}]=session.view().receipts;
  commit(path);
  git('remote','set-url','origin','https://example.invalid/unit/another.git');
  await assert.rejects(session.reply(drop),/repository|checkout/);
  await assert.rejects(capture(),/repository|checkout/);
  assert.equal(git('status','--porcelain'),'');
});

test('terminal closure accepts exact deletion receipts on stdin and rejects missing or stale proof',async t=>{
  const {root,git,run,commit}=await terminalProject(t);
  const {resume}=run({candidates:[note]});
  const {path}=resume[0];
  commit(path);
  const {receipts}=run({resume,reply:drop});
  const command=fileURLToPath(new URL('../../_refs/shared/artifact-lifecycle.mjs',import.meta.url));
  const check=rows=>spawnSync(process.execPath,[command,'--mode','commit','--owned-shared',path,
    '--memory-receipts-stdin'],{cwd:root,encoding:'utf8',input:JSON.stringify(rows)});
  const actual=check(receipts);
  assert.equal(actual.status,0,actual.stderr);
  assert.deepEqual(JSON.parse(actual.stdout).sdcorejs_artifacts.included_paths,[path]);
  assert.notEqual(check([]).status,0);
  assert.notEqual(check([...receipts,...receipts]).status,0);
  assert.notEqual(check([{...receipts[0],previous_hash:digest('other')}]).status,0);
  assert.notEqual(check([{...receipts[0],path:'other.md'}]).status,0);
  assert.equal(git('diff','--cached','--name-only'),'');
});

test('a user-staged update is preserved even if the file still has the exact reviewed bytes',async t=>{
  const {root,git,run,commit,invoke}=await terminalProject(t);
  const {path}=run({candidates:[note]}).receipts[0];
  commit(path);
  const {resume}=run({candidates:[revised]});
  const file=join(root,path), bytes=await readFile(file);
  await writeFile(file,Buffer.concat([bytes,Buffer.from('User addition.\n')]));
  git('add','--',path);
  const index=git('write-tree');
  await writeFile(file,bytes);
  const failed=invoke({resume,reply:drop});
  assert.equal(failed.status,1);
  assert.match(failed.stderr,/staged/i);
  assert.equal(git('write-tree'),index);
  assert.deepEqual(await readFile(file),bytes);
});

test('terminal turns retain only current receipts and carry a verified removal across another edit',async t=>{
  const {git,run,invoke,commit,root}=await terminalProject(t);
  const second={...note,kind:'decision',name:'Barcode format',description:'Include a check digit.'};
  const first=run({candidates:[note,second]});
  const [one,two]=first.receipts;
  const head=commit(one.path,two.path);
  const deleted=run({resume:first.resume,reply:drop});
  assert.deepEqual(deleted.receipts.map(r=>r.path),[one.path]);
  assert.deepEqual(deleted.resume.map(r=>r.path),[two.path]);
  const input={resume:deleted.resume,reversals:deleted.reversals,reply:{...edit,description:'Validate the barcode digit.'}};
  for (const invalid of [{task_id:'other'},{previous_hash:digest('unrelated')},{path:two.path}]) {
    assert.notEqual(invoke({...input,reversals:[{...deleted.reversals[0],...invalid}]}).status,0);
    assert.equal(git('diff','--name-only'),one.path);
  }
  const updated=run(input);
  assert.deepEqual(updated.receipts.map(r=>r.path).sort(),[one.path,two.path].sort());
  assert.ok(updated.receipts.every(r=>r.source_revision===head));
  const check=await closure(root,updated.receipts);
  assert.equal(check.closure_result,'complete');
  assert.deepEqual(check.included_paths.sort(),[one.path,two.path].sort());
  commit(...check.included_paths);
  assert.equal(git('ls-tree','--name-only','HEAD','--',one.path),'');
  assert.match(git('show','HEAD:'+two.path),/Validate the barcode digit/);
  assert.equal(git('status','--porcelain'),'');
});

test('receipt refresh after external commit counts only a removal and keeps unrelated edits intact',async t=>{
  const {root,git,commit}=await terminalProject(t);
  const s=await captureProjectMemories({root,context:{...context,source_revision:git('rev-parse','HEAD')},candidates:[note]});
  const [{path}]=s.view().receipts;
  commit(path);
  assert.equal((await s.refresh({skipCommit:true})).receipts.length,0);
  await writeFile(join(root,'unrelated.txt'),'pending');
  const result=await s.reply(drop);
  assert.equal(result.receipts.length,1);
  assert.match(s.view({skipCommit:true}).memory_notice,/Uncommitted notes — 1/);
  assert.match(await s.beforeChoice({publish:async()=>{},choose:v=>v,label:'Commit'}),/included — 1/);
  commit(path);
  const clean=await s.refresh({skipCommit:true});
  assert.deepEqual(clean.receipts,[]);
  assert.deepEqual(clean.reversals,[]);
  assert.equal(clean.memory_notice,'');
  assert.equal(git('status','--porcelain'),'?? unrelated.txt');
});

test('a partial external commit requests new verification of the pending sibling before a reply',async t=>{
  const {git,run,invoke,commit}=await terminalProject(t);
  const {resume}=run({candidates:[note,{...note,kind:'decision',name:'Labels',description:'Print two labels.'}]});
  commit(resume[0].path);
  const before=git('status','--porcelain','-uall');
  const child=invoke({resume,reply:{...edit,index:2}});
  assert.equal(child.status,1);
  assert.match(child.stderr,/revision.*recheck/i);
  assert.equal(child.stdout,'');
  assert.equal(git('status','--porcelain','-uall'),before);
  assert.equal(git('diff','--cached','--name-only'),'');
});

test('a stale verification revision cannot become proof for the current checkout',async t=>{
  const {root,git,invoke}=await terminalProject(t);
  const source_revision=git('rev-parse','HEAD');
  await writeFile(join(root,'check.mjs'),'// new behavior\n');
  git('add','--','check.mjs'); git('commit','-qm','changed after observation');
  const before=[git('rev-parse','HEAD'),git('write-tree')];
  assert.equal(invoke({candidates:[note]},{source_revision}).status,1);
  await assert.rejects(captureProjectMemories({root,context:{...context,source_revision},candidates:[note]}),/revision/i);
  const {applyMemoryChange}=await import('../../_refs/shared/memory-store.mjs');
  await assert.rejects(applyMemoryChange({root,context:{...context,source_revision},
    path:'.sdcorejs/memories/general/clock.md',expected_existing:'absent',content:'Old fact.'}),/revision/i);
  assert.deepEqual([git('rev-parse','HEAD'),git('write-tree')],before);
  assert.equal(git('status','--porcelain','-uall'),'');
});

test('a cached owner and observation cannot override a changed checkout origin',async t=>{
  const {root,git,run,commit}=await terminalProject(t);
  const {assembleProjectContext}=await import('../../_refs/shared/project-context.mjs');
  const [{path}]=run({candidates:[note]}).receipts;
  commit(path);
  const memoryEvidence={owner_repository_id:context.repository_id,source_hashes:{'check.mjs':'b'.repeat(64)}};
  const lookup=async()=>(await assembleProjectContext({root,requestScope:'parcel clock',memoryEvidence})).project_context;
  assert.equal((await lookup()).memory_policy.checks[0].usable,true);
  git('remote','set-url','origin','https://example.invalid/other/parcel.git');
  const result=await lookup();
  assert.deepEqual(result.related_artifacts.memories,[]);
  assert.deepEqual(result.memory_policy.checks,[]);
  assert.equal(git('status','--porcelain'),'');
});

test('terminal owners can edit then undo their first note before the first commit',async t=>{
  const {git,run,invoke}=await terminalProject(t,{unborn:true});
  const first=run({candidates:[note]});
  assert.equal(first.resume[0].original_revision,'unborn');
  assert.equal(invoke({resume:[{...first.resume[0],original_hash:digest('invented')}],reply:drop}).status,1);
  const revised=run({resume:first.resume,reply:edit});
  assert.match(revised.memory_notice,/nightly/);
  const removed=run({resume:revised.resume,reply:drop});
  assert.deepEqual(removed.receipts,[]);
  assert.equal(git('status','--porcelain','-uall'),'');
  assert.equal(git('ls-files'),'');
});

test('an addition following a committed sibling is reported as worktree-only',async t=>{
  const {git,run,commit}=await terminalProject(t);
  const initial=run({candidates:[note]});
  const head=commit(initial.receipts[0].path);
  const result=run({resume:initial.resume,reply:{action:'add',candidate:{
    ...note,kind:'decision',name:'Printed codes',description:'Label codes carry a check digit.'}}});
  assert.equal(result.working_tree_only,true);
  assert.match(result.memory_notice,/working tree only/);
  assert.equal(result.receipts.length,1);
  assert.equal(result.resume.length,2);
  assert.equal(git('rev-parse','HEAD'),head);
  assert.equal(git('diff','--cached','--name-only'),'');
});

test('explicit consolidation undo restores exact permissions as well as bytes',{skip:process.platform==='win32'},async t=>{
  const {root,git,run,commit}=await terminalProject(t);
  const {mergeProjectMemories}=await import('../../_refs/shared/memory-recheck.mjs');
  const {chmod,stat}=await import('node:fs/promises');
  const [keep]=run({candidates:[note]}).receipts;
  const path='.sdcorejs/memories/general/second.md', file=join(root,path);
  const bytes=await readFile(join(root,keep.path));
  await writeFile(file,bytes);
  await chmod(file,0o750);
  const head=commit(path,keep.path);
  const before=[head,git('write-tree')];
  const merged=await mergeProjectMemories({root,context:{...context,source_revision:head,task_type:'memory-edit'},
    keep,remove:{path,content_hash:keep.content_hash},explicit:true});
  await assert.rejects(readFile(file),{code:'ENOENT'});
  await merged.undo();
  assert.deepEqual(await readFile(file),bytes);
  assert.equal((await stat(file)).mode & 0o777,0o750);
  assert.deepEqual([git('rev-parse','HEAD'),git('write-tree')],before);
  assert.equal(git('status','--porcelain','-uall'),'');
});

test('a second worktree with the same origin and commit cannot reuse a deletion receipt',async t=>{
  const {root,git,commit,run}=await terminalProject(t);
  const first=run({candidates:[note]});
  const [{path}]=first.resume;
  const head=commit(path);
  const other=join(root,'detached');
  git('worktree','add','--quiet','--detach',other,head);
  const command=fileURLToPath(new URL('../../_refs/shared/memory-session.mjs',import.meta.url));
  const result=spawnSync(process.execPath,[command],{cwd:other,encoding:'utf8',
    input:JSON.stringify({context:{...context,source_revision:undefined},resume:first.resume,reply:drop})});
  assert.equal(result.status,1);
  assert.equal(result.stdout,'');
  assert.deepEqual(await readFile(join(other,path)),await readFile(join(root,path)));
  assert.equal(git('-C',other,'status','--porcelain'),'');
  assert.equal((await closure(other,first.receipts)).closure_result,'incomplete');
  assert.equal((await closure(root,first.receipts)).closure_result,'complete');
});

test('a repeated post-commit reply keeps its working tree warning and pending proof',async t=>{
  const {run,commit}=await terminalProject(t);
  const first=run({candidates:[note]});
  commit(first.resume[0].path);
  const changed=run({resume:first.resume,reply:edit});
  const repeated=run({resume:changed.resume,reply:edit});
  assert.deepEqual(repeated.receipts,changed.receipts);
  assert.equal(repeated.working_tree_only,true);
  assert.match(repeated.memory_notice,/working tree only/);
});

test('a pending reversal consumes one of the three permitted paths',async t=>{
  const {git,commit,run,invoke}=await terminalProject(t);
  const first=run({candidates:[note,{...note,kind:'decision',name:'A'},{...note,kind:'pitfall',name:'B'}]});
  assert.equal(first.resume.length,3);
  commit(...first.resume.map(r=>r.path));
  const undone=run({resume:first.resume,reply:drop});
  const before=git('status','--porcelain','-uall');
  const result=invoke({resume:undone.resume,reversals:undone.reversals,reply:{
    action:'add',candidate:{...note,kind:'mismatch',name:'C'}}});
  assert.notEqual(result.status,0);
  assert.equal(git('status','--porcelain','-uall'),before);
});

test('a saved suggestion must still belong to the revision that supplied its evidence',async t=>{
  const {root,git}=await terminalProject(t);
  const session=await captureProjectMemories({root,context:{...context,source_revision:git('rev-parse','HEAD')},
    candidates:[{...note,source:'inference'}]});
  git('commit','--allow-empty','-qm','another change');
  await assert.rejects(session.reply({action:'save',index:1}),/revision/i);
  assert.equal(git('status','--porcelain','-uall'),'');
});

test('an ignored destination cannot produce a shared note, notice or Git receipt',async t=>{
  const {root,git,commit,run}=await terminalProject(t);
  await writeFile(join(root,'.gitignore'),'.sdcorejs/memories/\n');
  const head=commit('.gitignore');
  const result=run({candidates:[note]});
  assert.deepEqual(result.receipts,[]);
  assert.deepEqual(result.resume,[]);
  assert.equal(result.memory_notice,'');
  assert.equal(git('status','--porcelain','--ignored','-uall'),'');
  assert.equal(git('rev-parse','HEAD'),head);
  await assert.rejects(readFile(join(root,'.sdcorejs/memories')),{code:'ENOENT'});
});

test('terminal closure requires a bound receipt even for a known path with matching worktree bytes',async t=>{
  const {root,run,git}=await terminalProject(t);
  const {receipts}=run({candidates:[note]});
  const [{path}]=receipts, file=join(root,path), original=await readFile(file);
  const command=fileURLToPath(new URL('../../_refs/shared/artifact-lifecycle.mjs',import.meta.url));
  const check=rows=>spawnSync(process.execPath,[command,'--mode','commit','--owned-shared',path,
    ...(rows ? ['--memory-receipts-stdin'] : [])],{cwd:root,encoding:'utf8',input:JSON.stringify(rows)});
  assert.equal(check(receipts).status,0);
  await writeFile(file,'Different staged content.\n');
  git('add','--',path);
  await writeFile(file,original);
  const tree=git('write-tree');
  assert.notEqual(check().status,0);
  assert.notEqual(check([{...receipts[0],checkout_hash:undefined}]).status,0);
  assert.notEqual(check(receipts).status,0);
  assert.equal(git('write-tree'),tree);
  assert.deepEqual(await readFile(file),original);
});

for (const firstAction of [edit, drop]) {
  test('a retained start revision permits ' + firstAction.action + ' only on a proven post-commit note', async t => {
    const { root, git, invoke, run, commit } = await terminalProject(t);
    const binding = { source_revision: git('rev-parse', 'HEAD') };
    const { resume } = run({ candidates: [note] }, binding);
    const { path } = resume[0];
    const head = commit(path);
    const tree = git('write-tree');
    const original = await readFile(join(root, path));
    for (const [reply, context] of [
      [{ action: 'add', candidate: { ...note, name: 'Other' } }, binding],
      [firstAction, { source_revision: 'f'.repeat(40) }],
      [firstAction, { ...binding, worktree_id: 'different' }],
    ]) {
      assert.equal(invoke({ resume, reply }, context).status, 1);
      assert.deepEqual(await readFile(join(root, path)), original);
    }
    const applied = run({ resume, reply: firstAction }, binding);
    assert.equal(applied.working_tree_only, true);
    assert.equal(applied.receipts[0].source_revision, head);
    if (firstAction === edit) {
      assert.ok((await readFile(join(root, path), 'utf8')).includes(edit.description));
      assert.equal(run({ resume: applied.resume, reply: drop }, binding).working_tree_only, true);
    }
    await assert.rejects(readFile(join(root, path)), { code: 'ENOENT' });
    assert.equal(git('write-tree'), tree);
    assert.equal(git('rev-parse', 'HEAD'), head);
  });
}

test('a retained start revision never carries an uncommitted note across unrelated commits', async t => {
  const { root, git, invoke, run, commit } = await terminalProject(t);
  const binding = { source_revision: git('rev-parse', 'HEAD') };
  const { resume } = run({ candidates: [note] }, binding);
  await writeFile(join(root, 'other.txt'), 'New revision');
  commit('other.txt');
  const status = git('status', '--porcelain', '-uall');
  for (const reply of [edit, drop]) {
    assert.equal(invoke({ resume, reply }, binding).status, 1);
    assert.equal(git('status', '--porcelain', '-uall'), status);
    assert.equal(digest(await readFile(join(root, resume[0].path))), resume[0].content_hash);
  }
});

for (const scenario of ['staged', 'unstaged', 'sibling committed', 'pending deletion']) {
  test('Git closure rejects a stale pending receipt after HEAD moves, including ' + scenario, async t => {
    const { root, git, run, commit } = await terminalProject(t);
    const sibling = scenario === 'sibling committed';
    let { receipts, resume } = run({ candidates: sibling ? [note, { ...note, kind: 'decision', name: 'Another' }] : [note] });
    const [{ path }] = receipts;
    if (scenario === 'pending deletion') {
      commit(path);
      receipts = run({ resume, reply: drop }).receipts;
    }
    if (scenario === 'staged') git('add', '--', path);
    const command = fileURLToPath(new URL('../../_refs/shared/artifact-lifecycle.mjs', import.meta.url));
    const check = rows => spawnSync(process.execPath, [command, '--mode', 'commit',
      ...receipts.flatMap(row => ['--owned-shared', row.path]), '--memory-receipts-stdin'],
      { cwd: root, encoding: 'utf8', input: JSON.stringify(rows) });
    assert.equal(check(receipts).status, 0);
    if (sibling) commit(path);
    else {
      await writeFile(join(root, 'check.mjs'), 'New runner revision');
      git('add', '--', 'check.mjs');
      git('commit', '-qm', 'different source', '--', 'check.mjs');
    }
    const status = () => [git('write-tree'), git('status', '--porcelain', '-uall')];
    const before = status();
    assert.equal((await closure(root, receipts)).closure_result, 'incomplete');
    assert.equal(check(receipts).status, 2);
    assert.deepEqual(status(), before);
  });
}

test('a clean committed note retains its proof but requires a real source revision on stdin', async t => {
  const { root, run, commit } = await terminalProject(t);
  const { receipts } = run({ candidates: [note] });
  const [{ path }] = receipts;
  commit(path);
  const command = fileURLToPath(new URL('../../_refs/shared/artifact-lifecycle.mjs', import.meta.url));
  const check = rows => spawnSync(process.execPath, [command, '--mode', 'commit', '--owned-shared',
    path, '--memory-receipts-stdin'], { cwd: root, encoding: 'utf8', input: JSON.stringify(rows) });
  assert.equal(check(receipts).status, 0);
  for (const source_revision of [undefined, 'HEAD', '', 'invalid']) {
    assert.notEqual(check([{ ...receipts[0], source_revision }]).status, 0);
  }
});
