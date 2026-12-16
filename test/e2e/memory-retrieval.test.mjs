import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { assembleProjectContext } from '../../_refs/shared/project-context.mjs';
import { measureDiscovery } from '../../authoring/evals/memory/two-session.mjs';

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'recall-'));
  t.after(() => rm(root, {recursive:true, force:true}));
  const base = '.sdcorejs/memories/ui-extension/orders/';
  await mkdir(join(root,base), { recursive:true });
  const write = async (name, fields, body = '') => writeFile(join(root,base,name),
    typeof fields === 'string' ? `---\nartifact_kind: memory\nchange_ref: shared-project-memory\n${fields}\n---\n${body}` : JSON.stringify(fields));
  const find = async (requestScope,changeRef) => {
    const { project_context:c } = await assembleProjectContext({ root, requestScope, changeRef });
    assert.equal(c.writes_allowed,false);
    assert.equal(c.memory_policy.authority,'advisory');
    assert.ok(!JSON.stringify(c).includes('hidden prose'));
    return c.related_artifacts.memories.map(p=>p.slice(base.length));
  };
  return { write,find };
}
test('a second process finds the seeded lesson for another ticket and nothing in the control',async()=>{
  assert.deepEqual((await measureDiscovery()).map(r=>[r.seeded,r.found,r.extra]),[[false,false,0],[true,true,0]]);
});
test('metadata, heading, nested folders and Vietnamese accents are searchable without reading prose into context',async t=>{
  const {write,find}=await fixture(t);
  await write('a.md','name: lỗi đăng nhập\ndescription: session timeout\napplies_to:\n  - checkout\n  - ledger','# Authentication\nhidden prose');
  await write('b.json',{artifact_kind:'memory',applicability:{keywords:['invoice']}});
  await write('c.md','applies_to: [billing, payments]');
  for (const query of ['lỗi đăng nhập','loi dang nhap','LỖI ĐĂNG NHẬP'.normalize('NFD'),'timeout','ledger','authentication']) {
    assert.deepEqual(await find(query,'FIX-99'),['a.md'],query);
  }
  assert.deepEqual(await find('invoice','FIX-99'),['b.json']);
  assert.deepEqual(await find('payments'),['c.md']);
  for(const q of ['project settings page','angular','hidden','']) assert.deepEqual(await find(q),[]);
});
test('stable top three, matching ticket bonus, no config or evidence files',async t=>{
  const {write,find}=await fixture(t);
  for(const n of ['c','b','a','d'])await write(n+'.md','name: pagination');
  await write('z.json',{artifact_kind:'memory',change_ref:'FIX-44',applicability:{keywords:['pagination']}});
  await write('pagination.json',{mode:'disabled'});
  await write('pagination.yaml','name: pagination');
  await write('pagination.md','artifact_kind: test-plan');
  assert.deepEqual(await find('pagination','FIX-44'),['z.json','a.md','b.md']);
  assert.deepEqual(await find('pagination'),['a.md','b.md','c.md']);
});
test('each direct path points at the shared task lookup and debug does so before diagnosis',async()=>{
  for(const file of ['skills/shared/workflow/debug.md','skills/shared/workflow/review.md','skills/shared/sdlc/03-plan.md',
    'skills/shared/sdlc/04-execute-plan.md','skills/tracks/test/sdcorejs-test.md','_refs/simplify/before-writing-code.md',
    'skills/shared/sdlc/01-brainstorming.md','skills/shared/sdlc/02-spec.md']) {
    const body=await readFile(new URL('../../'+file,import.meta.url),'utf8');
    const marker=body.indexOf('project-context.md#selective-memory-retrieval');
    assert.ok(marker>0 && (!file.endsWith('/debug.md')||marker<body.indexOf('## Step 1')),file);
  }
});
