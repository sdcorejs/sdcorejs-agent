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
  for(const file of ['skills/shared/workflow/debug.md','skills/shared/workflow/review.md','skills/shared/adlc/03-plan.md',
    'skills/shared/adlc/04-execute-plan.md','skills/tracks/test/sdcorejs-test.md','_refs/simplify/before-writing-code.md',
    'skills/shared/adlc/01-brainstorming.md','skills/shared/adlc/02-spec.md']) {
    const body=await readFile(new URL('../../'+file,import.meta.url),'utf8');
    const marker=body.indexOf('project-context.md#selective-memory-retrieval');
    assert.ok(marker>0 && (!file.endsWith('/debug.md')||marker<body.indexOf('## Step 1')),file);
  }
});

test('short Vietnamese phrases survive a ticket change, but isolated fragments and template fields do not match',async t=>{
  const {write,find}=await fixture(t);
  await write('sign.md','name: Ký số\napplies_to: ký số');
  await write('legacy.md','name: <short stable topic>\napplies_to: <scope>\ndescription: <one sentence>');
  await write('unrelated.md','name: ký duyệt hồ sơ');
  for (const query of ['Ký số','ky so','Dịch vụ KÝ SỐ'.normalize('NFD'),'verify ky so']) {
    assert.deepEqual(await find(query,'FIX-29'),['sign.md'],query);
  }
  for (const query of ['ky','so','so ky','scope','stable topic','sentence','01 23','angular']) {
    assert.deepEqual(await find(query,'FIX-29'),[],query);
  }
});

test('filter foreign Markdown and JSON before ranking in both the API and the installed command',async t=>{
  const {context,terminalProject}=await import('./fixtures/project-memory.mjs');
  const {execFileSync}=await import('node:child_process');
  const {fileURLToPath}=await import('node:url');
  const {root}=await terminalProject(t);
  const dir='.sdcorejs/memories/general/';
  await mkdir(join(root,dir),{recursive:true});
  for(const n of [1,2])await writeFile(join(root,dir+'foreign'+n+'.md'),
    '---\nartifact_kind: memory\nowner_repository_id: example.invalid/unit/other\nname: Parcel labels UTC\n---\n');
  await writeFile(join(root,dir+'other.json'),JSON.stringify({artifact_kind:'memory',
    owner_repository_id:'example.invalid/unit/other',applicability:{keywords:['parcel labels UTC']}}));
  await writeFile(join(root,dir+'local.md'),'---\nartifact_kind: memory\nowner_repository_id: '+context.repository_id+
    '\nname: Parcel checks\nrecheck: file:check.mjs#'+'b'.repeat(64)+'\n---\n');
  await writeFile(join(root,dir+'legacy.md'),'---\nname: UTC\n---\n');
  const requestScope='parcel labels UTC',changeRef='FIX-29';
  const {project_context:api}=await assembleProjectContext({root,requestScope,changeRef,
    memoryEvidence:{owner_repository_id:context.repository_id,source_hashes:{'check.mjs':'b'.repeat(64)}}});
  const script=fileURLToPath(new URL('../../_refs/shared/project-context.mjs',import.meta.url));
  const {project_context:cli}=JSON.parse(execFileSync(process.execPath,[script,'--root',root,
    '--request',requestScope,'--change-ref',changeRef],{cwd:root}));
  for(const output of [api,cli])assert.deepEqual(output.related_artifacts.memories,[dir+'legacy.md',dir+'local.md']);
  assert.deepEqual(api.memory_policy.checks.map(i=>i.status),['needs-recheck','fresh']);
  assert.deepEqual(cli.memory_policy.checks.map(i=>i.usable),[false,false]);
});

test('one-letter syllables remain searchable without ranking English filler above the right note',async t=>{
  const {write,find}=await fixture(t);
  await write('vehicle.md','name: Ô tô');
  await write('sign.md','description: Ký số');
  for (const n of [1,2,3]) await write('other'+n+'.md','name: This is an example');
  for (const q of ['Ô tô','o to','O TO'.normalize('NFD')]) {
    assert.deepEqual(await find(q,'FIX-35'),['vehicle.md']);
  }
  assert.deepEqual(await find('Is an update to Ký số needed?','FIX-35'),['sign.md']);
  assert.deepEqual(await find('This is an unrelated phrase','FIX-35'),[]);
  assert.deepEqual(await find('o','FIX-35'),[]);
});

test('filler in a question does not displace the exact accented or unaccented topic',async t=>{
  const {write,find}=await fixture(t);
  for (const [i,heading] of ['Thuế','Biên nhận','Biểu phí'].entries()) {
    await write('a'+i+'.md','name: '+heading+' là gì\ndescription: Is it applicable here?');
  }
  await write('z.md','name: Ký số');
  for (const query of ['Ký số là gì?','Ky so la gi?','Is it Ký số?','Is it ky so?']) {
    assert.deepEqual(await find(query,'FIX-60'),['z.md'],query);
  }
  assert.deepEqual(await find('là gì?'),[]);
  await write('red.md','name: Tô đỏ');
  assert.deepEqual(await find('Tô đỏ'),['red.md']);
  assert.deepEqual(await find('to do'),['red.md']);
});

test('question filler cannot make a partial match across the topic boundary',async t=>{
  const {write,find}=await fixture(t);
  for (const [i,name] of ['Mã số là gì','Biển số là gì','Chữ số là gì'].entries()) {
    await write('a'+i+'.md','name: '+name);
  }
  await write('z.md','name: Hướng dẫn ký số');
  for (const q of ['Ký số','Ký số là gì?','Ky so la gi?','Is it ký số?']) {
    assert.deepEqual(await find(q,'FIX-61'),['z.md'],q);
  }
  await write('bridge.md','name: Mã ký');
  assert.deepEqual(await find('Mã là gì? Ký số','FIX-61'),['z.md']);
  assert.deepEqual(await find('Ký là gì số','FIX-61'),[]);
});
