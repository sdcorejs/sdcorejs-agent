import assert from 'node:assert/strict';
import { lstat, mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';

// Run unchanged against an archive of the baseline, canonical source or an installed pack.
const refs = resolve(process.env.SDCOREJS_UI_SKILL_ROOT ?? '.', '_refs');
const load = id => import(pathToFileURL(join(refs, id + '.mjs')));
const { assembleProjectContext } = await load('shared/project-context');
const { evaluateImplementationCompletion, buildPortableHandoff } = await load('harness/communication-economy');
const { evaluateSimplifyContract } = await load('simplify/simplify-contract');
const { evaluateReviewContract, firstClassReviewProfiles } = await load('shared/review-contract');
const { projectUiSelfReviewContext } = await load('shared/convergence-contract');
const json = JSON.stringify;
const button = '<button>Save</button>';
const shared = 'src/shared/button.ts';
const wrapper = 'export class AppButton { permission; audit; throttle; }';
const base = { 'src/edit.html': button, [shared]: wrapper };
const revision = 'a'.repeat(40);
const installed = {
  'package.json': json({ dependencies: { '@sdcorejs/angular': '22.3.14' } }),
  'node_modules/@sdcorejs/angular/package.json': json({ name: '@sdcorejs/angular', version: '22.3.14',
    exports: { './components/button': { types: './button.d.ts' }, './components/code-editor': { types: './code.d.ts' } } }),
  'node_modules/@sdcorejs/angular/button.d.ts': 'export declare class SdButton { disabled: boolean; }\nexport declare class SdButtonItem {}\nexport declare class SdButtonItemDivider {}',
  'node_modules/@sdcorejs/angular/code.d.ts': 'export declare class SdCodeEditor { viewed: boolean; language: string; }',
};
async function project(t, files) {
  const root = await mkdtemp(join(tmpdir(), 'reuse-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  async function put(path, content) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), content);
  }
  for (const [file, text] of Object.entries(files)) await put(file, text);
  const read = async (explicitFiles = [Object.keys(files)[0]], ui = {}) =>
    (await assembleProjectContext({ root, explicitFiles, ui })).project_context.ui_capabilities;
  return { root, put, read };
}
function check(map, intent) {
  const row = map?.checks.find(r => r.intent === intent);
  assert.ok(row, 'missing UI capability for ' + intent);
  return row;
}
function candidate(map, intent, symbol) {
  const c = check(map, intent).candidates.find(c => c.symbol === symbol);
  assert.ok(c, 'missing ' + symbol);
  return c;
}
function signal(map, intent, kind) {
  assert.ok(check(map, intent).signals.some(s => s.kind === kind && /:\d+$/.test(s.ref)), kind);
}
const scope = { impact: 'minor', targets: [], reason: 'One existing control.' };
function audit(map, changes = {}) {
  const identity = { associated_HEAD_or_diff: revision, config_fingerprint: 'sha256:v1:' + 'b'.repeat(64),
    environment_fingerprint: 'sha256:v1:' + 'c'.repeat(64) };
  const current = { ...identity, dirty: false, revision, changed_paths: map?.targets ?? ['src/edit.html'],
    ui_self_review: scope, ui_capabilities: map };
  const record = { ...identity, kind: 'source-review', check_id: 'ui-reuse', source_ref: current.changed_paths[0],
    evidence_ref: 'probe://ui', redactions_applied: true, critique: 'Checked the control and public owner.', outcome: 'pass',
    fingerprint: map?.fingerprint, decisions: map?.checks.map(({intent}) => ({ intent, choice: 'exception',
      reason: 'Native semantics required by the platform.', evidence_ref: 'probe://native' })), ...changes };
  const run = (records = [record]) => evaluateImplementationCompletion({ requestedStatus: 'complete', current,
    test_evidence: { ui_self_review: records } });
  return { current, record, run };
}

test('A · before rendering, discover installed child actions and read-only preview API', async t => {
  const { read } = await project(t, installed);
  const map = await read(['src/new.component.html'], { intents: ['action', 'secondary-actions', 'code-display'] });
  candidate(map, 'action', 'SdButton');
  candidate(map, 'secondary-actions', 'SdButtonItem');
  candidate(map, 'secondary-actions', 'SdButtonItemDivider');
  assert.ok(candidate(map, 'code-display', 'SdCodeEditor').features.includes('viewed'));
  assert.equal(map.packages[0].version, '22.3.14');
});

test('B · plain Angular prefers project controls and reports primitive bypass candidates', async t => {
  const { read } = await project(t, { 'src/edit.component.html': '<button mat-button>Save</button><select/><dialog/>',
    'src/shared/index.ts': 'export { AppButton, AppSelect, AppDialog } from "./controls";' });
  const map = await read();
  for (const [intent, symbol] of [['action','AppButton'], ['select','AppSelect'], ['dialog','AppDialog']])
    assert.equal(check(map, intent).candidates[0].symbol, symbol);
  signal(map,'action','wrapper-bypass');
  assert.doesNotMatch(json(map), /sdcorejs/i);
});

test('C · Next component actions can compose a menu and reuse the shared table', async t => {
  const { read } = await project(t, { 'app/page.tsx': 'export default () => <><Button/><Button/><table/></>',
    'components/ui/button.tsx': 'export function Button() {}',
    'components/ui/dropdown-menu.tsx': 'export const DropdownMenu = Menu.Root;',
    'components/shared/data-table.tsx': 'export function DataTable() {}' });
  const map = await read();
  signal(map,'secondary-actions','action-group');
  candidate(map,'secondary-actions','DropdownMenu');
  candidate(map,'table','DataTable');
});

test('D · Vue semantic alternatives survive a failed exact-name search', async t => {
  const { read } = await project(t, { 'src/home.vue': '<template><div class="custom-dropdown" /></template>',
    'src/components/index.ts': 'export { ActionMenu, MoreActions, CommandMenu } from "./commands";' });
  const map = await read();
  for (const name of ['ActionMenu','MoreActions','CommandMenu']) candidate(map,'secondary-actions',name);
});

test('E · green build pressure does not hide UI opportunities from Simplify and Review', async t => {
  const { read } = await project(t, { 'src/edit.html': button.repeat(4) + '<pre><code>{{ json }}</code></pre>',
    'src/edit.scss': '.custom {color:#0260cc}', 'src/shared/theme.css': ':root { --brand: #0260cc }',
    [shared]: wrapper, 'src/shared/menu.ts': 'export class MoreActions {}', 'src/shared/code.ts': 'export class AppCodeViewer {}' });
  const map = await read(['src/edit.html','src/edit.scss']);
  const simplified = evaluateSimplifyContract({ action:'analyze-explicit-scope', invocation:'direct', schema_version:1,
    current_repository_id:'app', artifact_identity:{ owner_repository_id:'app', execution_host_repository_id:'app' },
    source_revision:revision, scope:{ files: [{ path:'src/edit.html' },{ path:'src/edit.scss' }] }, ui_capabilities:map });
  const reviewed = evaluateReviewContract({ mode:'read-only', schema_version:1, subject_track:'angular',
    review_profile:firstClassReviewProfiles.angular, dimensions:['code'], ui_capabilities:map });
  assert.equal(simplified.status,'analyzed');
  assert.equal(reviewed.status,'reviewed');
  for (const result of [simplified, reviewed]) {
    assert.ok(result.ui_opportunities?.some(o => o.intent === 'secondary-actions' && o.candidates.includes('MoreActions')));
    assert.ok(result.ui_opportunities.some(o => o.intent === 'code-display' && o.candidates.includes('AppCodeViewer')));
  }
  signal(map,'action','native');
  signal(map,'styling','token-match');
  assert.equal(simplified.write_authorized,false);
  assert.deepEqual(reviewed.findings, []);
});

test('F · unexplained custom work stays open, a supported local exception passes', async t => {
  const { read } = await project(t, { 'src/picker.html': '<input type="file"/>' });
  const { run, record } = audit(await read());
  assert.equal(run([]).status,'partial');
  record.decisions[0].choice = 'custom';
  assert.equal(run().status,'partial');
  Object.assign(record.decisions[0], { gap:'No local control accepts directory selection. Composition cannot supply the browser picker.',
    owner:'feature-local', risk:'Retest keyboard selection and file labels.' });
  assert.equal(run().status,'complete');
});

test('G · offline lookup uses public installed evidence and local consumers, ignoring example strings', async t => {
  const { read } = await project(t, { 'src/page.component.ts': "const demo = '<button>fake</button>'; @Component({template: `<pre><code>{{code}}</code></pre>`}) class Page { save(){window.confirm('ok')} }",
    'src/shared/service.ts': 'export class ConfirmService {}', ...installed });
  const map = await read();
  candidate(map,'confirmation','ConfirmService');
  candidate(map,'code-display','SdCodeEditor');
  assert.ok(!map.checks.some(c => c.intent === 'action'));
  assert.doesNotMatch(json(map), /fake/);
});

test('H · replacing a native control requires a current interaction comparison', async t => {
  const { read } = await project(t, base);
  const { record, run } = audit(await read());
  const decision = { intent:'action', choice:'reuse', symbol:'AppButton', reason:'Keep the audit contract.',
    evidence_ref:shared, replacement:true };
  record.decisions=[decision];
  assert.equal(run().status,'partial');
  decision.behavior = { result:'changed', evidence_ref:'test://rapid-click' };
  assert.equal(run().status,'partial');
  decision.behavior.result = 'preserved';
  assert.equal(run().status,'complete');
  record.associated_HEAD_or_diff='stale';
  assert.equal(run().status,'partial');
});

test('I · fast fix discovery is automatic, bounded and survives portable delivery', async t => {
  const { read } = await project(t, { ...base, 'apps/other/shared/hidden.ts':'export class OtherButton {}' });
  const map = await read(undefined, undefined);
  const context = { schema_version:1, action:'analyze-explicit-scope', baseline:{ HEAD:revision, diff_scope_hash:'e'.repeat(64) },
    scope:{files:['src/edit.html']}, preserved_surfaces:{ui:true}, passes:[], result:{status:'analyzed'}, verification:{mode:'read-only'}, artifact_context:{writes:[]}, ui_capabilities:map };
  const portable = buildPortableHandoff({ contextType:'simplify_context', consumer:'sdcorejs-review', context });
  candidate(portable.authoritative.ui_capabilities,'action','AppButton');
  assert.doesNotMatch(json(portable), /OtherButton/);
  assert.throws(() => buildPortableHandoff({contextType:'simplify_context',consumer:'sdcorejs-review',
    context:{ ...context, ui_capabilities:{ ...map, raw:'do not forward' } }}));
});

test('J · scoped workspace alias resolves a public barrel, never the private sibling', async t => {
  const { read } = await project(t, { 'apps/admin/src/edit.tsx':'const edit = <button/>',
    'tsconfig.json':json({compilerOptions:{ paths:{ '@org/ui':['packages/shared-ui/src/index.ts'] } }}),
    'packages/shared-ui/src/index.ts':'export { AppButton } from "./internal";',
    'packages/shared-ui/src/internal.ts':'export class PrivateButton {}',
    'apps/customer-portal/src/ui.tsx':'export class OtherButton {}' });
  const map = await read();
  assert.equal(candidate(map,'action','AppButton').entry,'@org/ui');
  assert.doesNotMatch(json(map), /PrivateButton|OtherButton/);
});

test('K · lost permission and audit are verified findings, advice alone never blocks', async t => {
  const { read } = await project(t, { 'src/edit.tsx':"import { Button } from '@vendor/ui'; export const Edit = () => <Button/>", [shared]:wrapper });
  const map = await read();
  signal(map,'action','wrapper-bypass');
  const hints = candidate(map,'action','AppButton').features;
  for (const f of ['permission','audit','throttle']) assert.ok(hints.includes(f));
  const { run,record } = audit(map);
  const d = record.decisions[0];
  d.choice='recommendation';
  assert.equal(run().status,'complete');
  Object.assign(d,{ choice:'violation', impact:'Unauthorized actions are visible.', rule_ref:'policy://permission' });
  assert.equal(run().status,'partial');
  record.outcome='required-fix';
  assert.equal(run().ui_status,'FAIL');
});

test('L · vanilla controls remain legitimate and the map introduces no library', async t => {
  const { read } = await project(t, { 'index.html':button });
  const map = await read();
  assert.deepEqual(check(map,'action').candidates,[]);
  assert.deepEqual(map.packages,[]);
  assert.equal(audit(map).run().status,'complete');
});

test('M · version drift, owner, convention and API mutations invalidate evidence', async t => {
  const { read,put } = await project(t, { 'src/edit.html':button.repeat(2), ...installed, [shared]:wrapper });
  const before = await read();
  candidate(before,'secondary-actions','SdButtonItem');
  const { run, current } = audit(before);
  assert.equal(run().status,'complete');
  for (const [path,content] of [
    ['node_modules/@sdcorejs/angular/button.d.ts','export declare class SdButton {}'],
    ['node_modules/@sdcorejs/angular/package.json',installed['node_modules/@sdcorejs/angular/package.json'].replace('22.3.14','21.0.0')],
    [shared], ['AGENTS.md','Use project wrappers.'], ['package-lock.json','{}'],
  ]) {
    await put(path,content ?? 'export class AppButton { disabled; }');
    const map=await read();
    assert.notEqual(map.fingerprint,current.ui_capabilities.fingerprint);
    current.ui_capabilities=map;
    assert.equal(run().status,'partial');
    assert.ok(!json(map).includes('SdButtonItem'));
    assert.deepEqual(projectUiSelfReviewContext(current).ui_capabilities,map);
  }
  const other = await project(t, { 'src/edit.html':button.repeat(2), ...installed, [shared]:wrapper });
  assert.notEqual((await other.read()).fingerprint,before.fingerprint);
});

test('N · compare fourth list with equivalent pages, retaining peer locators', async t => {
  const files = {'src/lists/product-list.tsx':'const List = () => <table/>'};
  for (const name of ['customer','order','supplier']) files['src/lists/'+name+'-list.tsx'] =
    'const List = () => <><PageHeader/><QueryBar/><DataTable/><Pagination/><DataState/></>';
  const { read } = await project(t, files);
  const map = await read();
  assert.equal(map?.peers.length,3);
  signal(map,'layout','peer-difference');
  candidate(map,'table','DataTable');
  assert.match(json(check(map,'layout')), /PageHeader/);
});

test('O · exclude examples, strings, generated and third-party code, preserve intentional semantics', async t => {
  const files = { 'src/edit.tsx': 'const demo = "<button/>"; /* window.alert() */ const example = `<select/>`;',
    'src/view.vue':'<!-- <select/> --><template><div/></template><script>const code="<input>"</script>',
    'src/file.html':'<input type="file" aria-label="Choose"/>', 'src/privacy.ts':'// no component here' };
  for(const file of ['docs/demo.html','src/Edit.stories.tsx','src/Edit.spec.tsx','fixtures/row.html','generated/edit.html','vendor/edit.html','node_modules/ui/view.html']) files[file]=button;
  const { read, root }=await project(t,files);
  const linked = join(root,'src','linked');
  try {
    await symlink(join(root,'docs'),linked,'dir');
  } catch (error) {
    if (process.platform !== 'win32' || error.code !== 'EPERM' || error.syscall !== 'symlink') throw error;
    await symlink(join(root,'docs'),linked,'junction');
    t.diagnostic('Native directory symlink NOT_RUN (Windows EPERM). Exercising a directory junction.');
  }
  assert.ok((await lstat(linked)).isSymbolicLink());
  const map=await read([...Object.keys(files),'src/linked/demo.html']);
  assert.deepEqual(map?.checks.map(r => r.intent),['input']);
  assert.equal(audit(map).run().status,'complete');
  assert.equal(await read(['src/privacy.ts']), undefined);
});
