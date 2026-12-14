import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { discoverUiCapabilities } from '../../../_refs/shared/ui-capabilities.mjs';
import { evaluateChangeUiSelfReview } from '../../../_refs/shared/validation-map.mjs';
import { evaluateReviewContract } from '../../../_refs/shared/review-contract.mjs';
import { evaluateSimplifyContract } from '../../../_refs/simplify/simplify-contract.mjs';
import { editorSelfReview } from '../../../test/e2e/fixtures/ui-self-review-inputs.mjs';
import { contract } from '../../../test/e2e/support/simplify-contract.mjs';

function fixture(t, files) {
  const root = mkdtempSync(join(tmpdir(),'ui-evidence-'));
  t.after(() => rmSync(root,{recursive:true,force:true}));
  for (const [file,text] of Object.entries(files)) {
    mkdirSync(join(root,file,'..'),{recursive:true});
    writeFileSync(join(root,file),text);
  }
  return root;
}

test('portal-shaped public declarations resolve projected children, view mode and confirmation through the CLI', t => {
  const declarations = {
    button: 'declare class SdButton { entries: (SdButtonItem | SdButtonItemDivider)[]; hasActions: boolean; }\ndeclare class SdButtonItem {}\ndeclare class SdButtonItemDivider {}\ndeclare class InternalButton {}\nexport { SdButton, SdButtonItem, SdButtonItemDivider };',
    'code-editor': 'declare class SdCodeEditor { viewed: boolean; copyToClipboard():void; }\nexport { SdCodeEditor };',
    confirm: 'declare class SdConfirmService {}\nexport { SdConfirmService };',
  };
  const files = {
    'src/edit.html': '<button/><button/><pre>{{source}}</pre>',
    'src/edit.component.ts': 'if (window.confirm("Restore?")) reset();',
    'src/grouped.html': '<sd-button><sd-button-item/><sd-button-item-divider/></sd-button>'.repeat(20),
    'package.json': JSON.stringify({dependencies:{'@org/ui':'22.3.14'}}),
  };
  const exports = {};
  for (const [key,text] of Object.entries(declarations)) {
    exports['./'+key]={types:'./'+key+'.d.ts'};
    files['node_modules/@org/ui/'+key+'.d.ts']=text;
  }
  files['node_modules/@org/ui/package.json']=JSON.stringify({name:'@org/ui',version:'22.3.14',exports});
  const root=fixture(t,files);
  const result = spawnSync(process.execPath,['_refs/shared/ui-capabilities.mjs'],{input:JSON.stringify({
    root, targets:['src/edit.html','src/edit.component.ts'],evidence:['src/grouped.html']
  }),encoding:'utf8'});
  assert.equal(result.status,0);
  const map=JSON.parse(result.stdout);
  const find = (intent,symbol) => map.checks.find(c=>c.intent===intent).candidates.find(c=>c.symbol===symbol);
  assert.ok(find('secondary-actions','SdButtonItemDivider'));
  assert.ok(find('secondary-actions','SdButton'));
  assert.ok(find('code-display','SdCodeEditor').features.includes('copy'));
  assert.ok(find('confirmation','SdConfirmService'));
  assert.doesNotMatch(result.stdout,/InternalButton|Restore/);
});

test('projection covers selected intent across packages without pretending a private subpath is public', async t => {
  const root = fixture(t,{
    'apps/admin/src/edit.tsx':'export const Edit = () => <Button/>',
    'apps/admin/package.json':JSON.stringify({dependencies:{'@org/business-components':'workspace:*'}}),
    'packages/business-components/package.json':JSON.stringify({name:'@org/business-components',exports:{'.':'./src/index.ts'}}),
    'packages/business-components/src/index.ts':'export { AppButton } from "./button";',
    'packages/business-components/src/internal.ts':'export class OtherButton {}',
  });
  const map=await discoverUiCapabilities({root,targets:['apps/admin/src/edit.tsx']});
  assert.equal(map.checks[0].candidates[0]?.entry,'@org/business-components');
  assert.doesNotMatch(JSON.stringify(map),/OtherButton/);
});

test('evidence survives comparison only for the same decisions and current source', async t => {
  const root=fixture(t,{'src/edit.html':'<button/><button/>','src/shared/button.ts':'export class AppButton {}'});
  const map=await discoverUiCapabilities({root,targets:['src/edit.html']});
  const {target,current,review}=editorSelfReview({associated_HEAD_or_diff:'a'.repeat(40)});
  current.ui_capabilities=map;
  current.ui_self_review.targets[0].source_checks=['ui-reuse'];
  const row = {ui_self_review:[{ ...target,source_checks:['ui-reuse'] }]};
  const audit = {...review,kind:'source-review',check_id:'ui-reuse',fingerprint:map.fingerprint,
    source_ref:'src/edit.html',outcome:'pass',decisions:map.checks.map(c=>({
      intent:c.intent,choice:'recommendation',reason:'Keep frequent actions visible.',evidence_ref:'src/edit.html:1'
    }))};
  const run=()=>evaluateChangeUiSelfReview({ validation_map:[row],current,changedPaths:['src/edit.html'],
    test_evidence:{ui_self_review:[review,audit]} });
  assert.equal(run().status,'PASS');
  const [first,second]=audit.decisions;
  for (const bad of [[first,first],[first],[{...first,choice:'reuse',symbol:'UninstalledButton'},second],
    [{...first,choice:'unverified'},second],[{...first,choice:'violation'},second]]) {
    audit.decisions=bad;
    assert.equal(run().status,'UNVERIFIED');
  }
  audit.decisions=[first,second];
  delete current.ui_capabilities;
  assert.equal(run().status,'UNVERIFIED');
  current.ui_capabilities=map;
  delete current.ui_self_review.targets[0].source_checks;
  assert.equal(run().status,'UNVERIFIED');
});

test('a behavior change cannot be applied through Simplify and a narrow review stays narrow', async t => {
  const root=fixture(t,{'src/home.html':'<button/>'});
  const map=await discoverUiCapabilities({root,targets:['src/home.html']});
  const ret=evaluateSimplifyContract({action:'apply-explicit-scope',invocation:'direct',schema_version:1,
    current_repository_id:'app',artifact_identity:{owner_repository_id:'app',execution_host_repository_id:'app'},
    source_revision:'a'.repeat(40),ui_capabilities:map,public_behavior_change:true,scope:{files:[{path:'src/home.html'}]}});
  assert.equal(ret.status,'planning-handoff');
  assert.equal(ret.write_authorized,false);
  assert.equal(evaluateReviewContract({dimensions:['security'],ui_capabilities:map}).ui_opportunities,undefined);
});

test('automatic discovery does not create non-UI work or persist a cache', async t => {
  const root=fixture(t,{'api/store.controller.ts':'class Store {}','README.md':'<button/>'});
  assert.equal(await discoverUiCapabilities({root,targets:['README.md','api/store.controller.ts']}),undefined);
  assert.throws(()=>readFileSync(join(root,'.sdcorejs/summary.md')),{code:'ENOENT'});
});

test('private workspace implementations are not candidates even under a common root', async t => {
  const root=fixture(t,{
    'src/edit.html':'<button/>',
    'package.json':'{"workspaces":["libs/*"]}',
    'libs/ui/package.json':'{"name":"@org/ui","exports":{".":"./src/index.ts"}}',
    'libs/ui/src/index.ts':'export { AppButton } from "./private";',
    'libs/ui/src/private.ts':'export class PrivateButton {}',
  });
  const map=await discoverUiCapabilities({root,targets:['src/edit.html']});
  assert.deepEqual(map.checks[0].candidates,[]);
});

test('scoped discovery distinguishes example strings from TSX controls and flags truncation', async t => {
  const files={
    'src/Type.tsx':'type Field = FormState<Button>;',
    'src/Doc.tsx':'const doc={template:"<button>Save</button>"};',
    'src/View.vue':'<template><span>{{ "<input>" }}</span></template>',
    'src/Generated.tsx':'// Code generated by tools. DO NOT EDIT.\nconst View = () => <button/>;',
    'src/Menu.tsx':'const View = () => <div role="menu" className="custom-dropdown" />;',
    'src/Edit.tsx':'const View = () => <Button onClick={()=>save()}/>;',
  };
  const root=fixture(t,files);
  for (const target of Object.keys(files).slice(0,4)) assert.equal(await discoverUiCapabilities({root,targets:[target]}),undefined,target);
  const map=await discoverUiCapabilities({root,targets:[...Object.keys(files),...Array.from({length:25},(_,i)=>'src/Missing'+i+'.tsx')]});
  assert.ok(map.limitations.includes('target-budget'));
  assert.deepEqual(map.checks.map(c=>c.intent),['secondary-actions','action']);
});

test('unrelated or incomplete current scope cannot clear UI checks with a green audit', async t => {
  const root=fixture(t,{'src/edit.html':'<button/>'});
  const map=await discoverUiCapabilities({root,targets:['src/edit.html']});
  const {current,review}=editorSelfReview({associated_HEAD_or_diff:'a'.repeat(40)});
  current.ui_capabilities=map;
  const audit={...review,kind:'source-review',check_id:'ui-reuse',fingerprint:map.fingerprint,
    source_ref:'src/edit.html',outcome:'pass',decisions:[{intent:'action',choice:'exception',
      reason:'Demonstrate platform semantics.',evidence_ref:'src/edit.html:1'}]};
  const run=paths=>evaluateChangeUiSelfReview({current,changedPaths:paths,test_evidence:{ui_self_review:[review,audit]}}).status;
  assert.equal(run(['src/edit.html','test/edit.spec.tsx','api/store.ts']),'PASS');
  assert.equal(run(['src/other.tsx']),'UNVERIFIED');
  assert.equal(run(['src/edit.html','src/other.tsx']),'UNVERIFIED');
  audit.source_ref='src/other.tsx';
  assert.equal(run(['src/edit.html']),'UNVERIFIED');
});

test('a changed re-exported owner, contradictory replacement proof or narrowed observation cannot replay', async t => {
  const { buildPortableHandoff } = await import('../../../_refs/harness/communication-economy.mjs');
  const { runUiReviewLoop } = await import('../../../_refs/harness/ui-review-loop.mjs');
  const { uiReuseOutcome } = await import('../../../_refs/shared/ui-reuse-policy.mjs');
  const root=fixture(t,{
    'src/home.html':'<button/>',
    'tsconfig.json':JSON.stringify({compilerOptions:{paths:{'@org/ui':['packages/ui/index.ts']}}}),
    'packages/ui/index.ts':'export { AppButton } from "./button";',
    'packages/ui/button.ts':'export class AppButton { audit; permission; } export class PrivateButton {}',
  });
  const targets=['src/home.html'];
  const map=await discoverUiCapabilities({root,targets});
  assert.ok(map.checks[0].candidates[0].features.includes('audit'));
  assert.doesNotMatch(JSON.stringify(map),/PrivateButton/);
  const identity={ associated_HEAD_or_diff:'a'.repeat(40),config_fingerprint:'sha256:v1:'+'d'.repeat(64),environment_fingerprint:'sha256:v1:'+'c'.repeat(64) };
  const decision={ intent:'action',choice:'reuse',symbol:'AppButton',reason:'Keep permission and audit.',evidence_ref:targets[0] };
  const reuse={fingerprint:map.fingerprint,decisions:[decision]};
  assert.equal(uiReuseOutcome(map,{...reuse,decisions:[{...decision,behavior:{result:'changed',evidence_ref:'actions'}}]}),undefined);
  const context={schema_version:1,action:'analyze-explicit-scope',baseline:{HEAD:identity.associated_HEAD_or_diff,diff_scope_hash:'e'.repeat(64)},
    scope:{files:targets},preserved_surfaces:{ui:true},passes:[],result:{status:'analyzed'},verification:{mode:'read-only'},
    artifact_context:{writes:[]},ui_capabilities:map,ui_reuse:reuse};
  const portable=()=>buildPortableHandoff({contextType:'simplify_context',consumer:'sdcorejs-review',context});
  assert.deepEqual(portable().authoritative.ui_reuse,reuse);
  const current={...identity,revision:identity.associated_HEAD_or_diff,dirty:false,changed_paths:targets,
    ui_self_review:{impact:'minor',targets:[],reason:'One existing control.'},ui_capabilities:map};
  const audit={ ...identity,...reuse,kind:'source-review',check_id:'ui-reuse',source_ref:targets[0],
    evidence_ref:'probe://ui',redactions_applied:true,critique:'Checked public owner.',outcome:'pass' };
  const loop=ui_capabilities=>runUiReviewLoop({current:{...current,ui_capabilities},observe:()=>({current,test_evidence:{ui_self_review:[audit]}})});
  assert.equal((await loop(map)).status,'complete');
  assert.equal((await loop(await discoverUiCapabilities({root,targets,intents:['confirmation']}))).status,'partial');
  writeFileSync(join(root,'packages/ui/button.ts'),'export class AppButton { throttle; }');
  context.ui_capabilities=await discoverUiCapabilities({root,targets});
  assert.notEqual(context.ui_capabilities.fingerprint,map.fingerprint);
  assert.throws(portable);
});

test('Simplify cannot authorize another control with a green decision for the first one', async t => {
  const targets = ['src/one.tsx', 'src/two.tsx'];
  const root = fixture(t, Object.fromEntries(targets.map(file => [file, 'export default () => <button/>'])));
  const map = await discoverUiCapabilities({ root, targets: [targets[0]] });
  const ui_reuse = { fingerprint: map.fingerprint, decisions: [{
    intent: 'action', choice: 'exception', reason: 'Use the native submit control.', evidence_ref: targets[0],
  }] };
  const canApply = paths => evaluateSimplifyContract(contract({
    invocation: 'direct', ui_capabilities: map, ui_reuse,
  }, [paths])).write_authorized;
  assert.equal(canApply([targets[0]]), true);
  assert.equal(canApply([targets[1]]), false);
  assert.equal(canApply(targets), false);
});

test('Next JS routes count toward discovery and scope while API handlers remain outside', async t => {
  const files = ['src/home.tsx', 'app/page.js', 'src/app/account/layout.js', 'pages/profile.js', 'pages/api/save.js', 'app/api/route.js'];
  const root = fixture(t, Object.fromEntries(files.map(file => [file, 'export default () => <button/>'])));
  const map = await discoverUiCapabilities({ root, targets: files });
  assert.deepEqual(map.targets, files.slice(0, 4));
  for (const page of files.slice(1, 4)) {
    const single = await discoverUiCapabilities({root, targets:[page]});
    assert.equal(single?.checks[0].intent, 'action');
  }
  const first = await discoverUiCapabilities({root, targets:[files[0]]});
  const ui_reuse = {fingerprint:first.fingerprint, decisions:[{
    intent:'action', choice:'exception', reason:'Native submit.', evidence_ref:files[0],
  }]};
  const run = paths => evaluateSimplifyContract(contract({
    invocation:'direct', ui_capabilities:first, ui_reuse,
  }, [paths])).write_authorized;
  assert.equal(run([files[0], ...files.slice(4)]),true);
  assert.equal(run(files.slice(0,2)),false);
});

test('a decision without its map cannot authorize Simplify', () => {
  const ui_reuse = { fingerprint: 'sha256:v1:' + 'a'.repeat(64), decisions: [{
    intent:'action', choice:'violation', reason:'Missing guard.', evidence_ref:'src/home.tsx',
    rule_ref:'policy://permission', impact:'Unauthorized actions visible.',
  }] };
  const result = evaluateSimplifyContract(contract({invocation:'direct',ui_reuse}, [['src/home.tsx']]));
  assert.equal(result.write_authorized,false);
});

test('terminal execution, test and observer decisions must match the current source audit', async t => {
  const { buildPortableHandoff, evaluateImplementationCompletion } = await import('../../../_refs/harness/communication-economy.mjs');
  const file = 'src/home.tsx';
  const root = fixture(t, {[file]:'export default () => <button/>'});
  const map = await discoverUiCapabilities({root,targets:[file]});
  const row = {intent:'action',choice:'exception',reason:'Native submit.',evidence_ref:file};
  const good = {fingerprint:map.fingerprint,decisions:[row]};
  const bad = {...good,decisions:[{...row,choice:'violation',rule_ref:'policy://permission',impact:'Unauthorized actions visible.'}]};
  const identity = {associated_HEAD_or_diff:'a'.repeat(40),config_fingerprint:'sha256:v1:'+'b'.repeat(64),
    environment_fingerprint:'sha256:v1:'+'c'.repeat(64)};
  const current = {...identity,dirty:false,revision:identity.associated_HEAD_or_diff,changed_paths:[file],
    ui_self_review:{impact:'minor',targets:[],reason:'One existing control.'},ui_capabilities:map};
  const audit = {...identity,...good,kind:'source-review',check_id:'ui-reuse',source_ref:file,evidence_ref:'probe://ui',
    redactions_applied:true,critique:'Checked public owner.',outcome:'pass'};
  const test_evidence = {ui_self_review:[audit]};
  const completion = {requestedStatus:'complete',current,test_evidence};
  const context = {decision_coverage:{id:'c'},goal_backward_review:{id:'c'},architecture_gate:{id:'c'},
    architecture_context:null,validation_map:[],convergence_trace:[],contract_id:'c',approved_spec_path:'spec',
    approved_spec_hash:'hash',approved_plan_path:'plan',approved_plan_hash:'hash',execution_mode:'direct',
    target_root:'app',target_root_kind:'standalone',track:'nextjs',stack_profile:'nextjs',
    working_tree_preflight:{current_HEAD:current.revision},files_changed:[file],artifact_context:{id:'c'},
    commands_run:[],commands_skipped:[],tasks_remaining:[],redaction_applied:true,ui_capabilities:map};
  const run = ui_reuse => buildPortableHandoff({contextType:'execution_context',consumer:'sdcorejs-test',
    context:{...context,ui_reuse},completion,stateDelta:{status:'complete'}});
  assert.equal(run(good).state_delta.status,'complete');
  assert.equal(run(bad).state_delta.status,'partial');
  assert.equal(run(bad).authoritative.implementation_completion.ui_status,'UNVERIFIED');
  for (const key of ['current','test_evidence']) {
    const input = {...completion,[key]:{...completion[key],ui_capabilities:map,ui_reuse:bad}};
    assert.equal(evaluateImplementationCompletion(input).status,'partial');
  }
});

test('documentation applications and named routes retain UI coverage without scanning examples', async t => {
  const routes = [
    'docs/app/checkout/page.tsx', 'documentation/pages/lookup.tsx', 'docs/src/pages/users.astro',
    'src/app/docs/checkout.tsx', 'src/app/vendor/page.tsx', 'docs/src/app/docs/checkout.tsx',
    'src/app/docs/page.tsx', 'src/app/stories/page.tsx', 'src/app/fixtures/page.tsx', 'docs/src/routes/+page.svelte',
  ];
  const examples = [
    'docs/form.html', 'docs/fixtures/app/editor/page.tsx', 'docs/app/api/route.js', 'docs/pages/api/lookup.js',
    'app/node_modules/team/page.tsx', 'src/app/docs/submit.spec.tsx', 'src/app/docs/generated/launch.tsx',
    'docs/src/Button.stories.tsx', 'docs/node_modules/pages/copy.tsx', 'vendor/app/view/page.tsx',
  ];
  const root = fixture(t, Object.fromEntries([...routes,...examples].map(path => [path,
    path.endsWith('.tsx') ? 'export default () => <button/>' : '<button/>'])));
  const selected = await discoverUiCapabilities({root, targets:[...routes,...examples]});
  assert.deepEqual(selected?.targets, routes);
  for (const page of routes) {
    assert.equal((await discoverUiCapabilities({root, targets:[page]}))?.checks[0].intent, 'action', page);
  }
  assert.equal(await discoverUiCapabilities({root, targets:examples}), undefined);
  const map = await discoverUiCapabilities({root, targets:[routes[0]]});
  const {current,review} = editorSelfReview({associated_HEAD_or_diff:'d'.repeat(40)});
  current.ui_capabilities = map;
  const audit = {...review,kind:'source-review',check_id:'ui-reuse',source_ref:routes[0],fingerprint:map.fingerprint,
    outcome:'pass',decisions:[{ intent:'action',choice:'exception',reason:'Native submit.',evidence_ref:routes[0] }]};
  const run = paths => evaluateChangeUiSelfReview({
    current,changedPaths:paths,test_evidence:{ui_self_review:[review,audit]},
  }).status;
  assert.equal(run([routes[0], ...examples]),'PASS');
  for (const page of routes.slice(1)) assert.equal(run([routes[0],page]),'UNVERIFIED',page);
});

test('a current reuse audit cannot turn an exported design into running-app evidence', async t => {
  const file = 'src/order.component.html';
  const root = fixture(t, {[file]:'<button/>'});
  const map = await discoverUiCapabilities({root,targets:[file]});
  const run = ref => {
    const {current,review} = editorSelfReview({associated_HEAD_or_diff:'e'.repeat(40)}, '/order', true, ref);
    current.ui_capabilities = map;
    const audit = {...review,kind:'source-review',check_id:'ui-reuse',source_ref:file,evidence_ref:file,
      fingerprint:map.fingerprint,outcome:'pass',decisions:[{
        intent:'action',choice:'exception',reason:'Use a native form submit.',evidence_ref:file,
      }]};
    return evaluateChangeUiSelfReview({
      current,changedPaths:[file],test_evidence:{ui_self_review:[review,audit]},
    });
  };
  assert.equal(run('artifact://browser/submit').status, 'PASS');
  const exported = run('.sdcorejs/design/exports/png/submit.png');
  assert.equal(exported.status, 'UNVERIFIED');
  assert.equal(exported.source_checks[0].result, 'PASS');
});

test('a routed documentation app can resolve its own shared controls without pulling in prose or fixtures', async t => {
  const page = 'docs/src/pages/order.astro';
  const root = fixture(t, {
    'docs/package.json':'{"name":"docs-app"}',
    [page]:'<button>Save</button>',
    'docs/src/shared/index.ts':'export class AppButton { permission; }',
    'docs/src/shared/fixtures/example.ts':'export class DemoButton {}',
    'docs/help.html':'<input/>',
  });
  const map = await discoverUiCapabilities({root,targets:[page],evidence:['docs/help.html']});
  assert.deepEqual(map?.checks[0].candidates.map(c => c.symbol), ['AppButton']);
  assert.equal(map.checks[0].candidates[0].ref,'docs/src/shared/index.ts:1');
});

test('mixed applications cannot share one owner decision or hide a second package', async t => {
  const targets = ['apps/a/src/edit.component.html','apps/b/src/edit.component.html'];
  const root = fixture(t, {
    [targets[0]]:'<button/>', [targets[1]]:'<button/>',
    'apps/a/package.json':'{"name":"a"}', 'apps/b/package.json':'{"name":"b"}',
    'apps/a/src/shared/controls.ts':'export class AButton {}',
    'apps/b/src/shared/controls.ts':'export class BButton {}',
  });
  const map = await discoverUiCapabilities({root,targets});
  assert.ok(map.limitations.includes('multiple-packages'));
  assert.deepEqual(map.checks[0].candidates, []);
  const {uiReuseOutcome} = await import('../../../_refs/shared/ui-reuse-policy.mjs');
  const decisions = [{intent:'action',choice:'exception',reason:'Native semantics.',evidence_ref:targets[0]}];
  assert.equal(uiReuseOutcome(map,{fingerprint:map.fingerprint,decisions}),undefined);
  for (const [id, file] of targets.entries()) {
    const one = await discoverUiCapabilities({root,targets:[file]});
    assert.deepEqual(one.checks[0].candidates.map(c=>c.symbol), [id ? 'BButton':'AButton']);
    assert.equal(uiReuseOutcome(one,{fingerprint:one.fingerprint,decisions}), 'pass');
  }
});

test('a new observation of the same source must account for previously supplied decisions without test status', async t => {
  const {runUiReviewLoop} = await import('../../../_refs/harness/ui-review-loop.mjs');
  const file = 'src/order.html';
  const root = fixture(t,{[file]:'<button/>'});
  const map = await discoverUiCapabilities({root, targets:[file]});
  const identity = {associated_HEAD_or_diff:'d'.repeat(40),config_fingerprint:'sha256:v1:'+'e'.repeat(64),
    environment_fingerprint:'sha256:v1:'+'f'.repeat(64)};
  const current = {...identity,dirty:false,revision:identity.associated_HEAD_or_diff,changed_paths:[file],
    ui_self_review:{impact:'minor',targets:[],reason:'One control.'},ui_capabilities:map};
  const native = {intent:'action',choice:'exception',reason:'Native form.',evidence_ref:file};
  const audit = {...identity,kind:'source-review',check_id:'ui-reuse',source_ref:file,evidence_ref:file,
    fingerprint:map.fingerprint,decisions:[native],redactions_applied:true,critique:'Checked submit.',outcome:'pass'};
  const run = data => runUiReviewLoop({current,test_evidence:{...data,ui_self_review:[audit]},
    observe:()=>({current,test_evidence:{ui_self_review:[audit]}})});
  const project = decision => ({ui_reuse:{fingerprint:map.fingerprint,decisions:[decision]}});
  assert.equal((await run(project(native))).status,'complete');
  const conflict = await run(project({...native,choice:'violation',impact:'Exposes action.',rule_ref:'policy://visibility'}));
  assert.equal(conflict.status,'partial');
  assert.equal(conflict.ui_status,'UNVERIFIED');
  assert.equal((await run({ui_capabilities:{...map,targets:['other.html']}})).status,'partial');
});

test('legacy public star barrels resolve only local exported declarations and identify a template-only bypass', async t => {
  const prefix = 'node_modules/@sd-angular/core/';
  const page = 'src/view.component.html';
  const root = fixture(t, {
    [page]:'<sd-button/><sd-button/>',
    'src/shared/actions.ts':'export class AppButton { permission; }',
    'package.json':'{"dependencies":{"@sd-angular/core":"19.0.56"}}',
    [prefix+'package.json']:JSON.stringify({name:'@sd-angular/core',version:'19.0.56',exports:{
      './components/button':{types:'./components/button/index.d.ts'},
    }}),
    [prefix+'components/button/index.d.ts']:"export * from './src/button.component';\nexport * from './src/item';\nexport * from '../../../other';\n// export * from './src/private';",
    [prefix+'components/button/src/button.component.d.ts']:'export declare class SdButton {}',
    [prefix+'components/button/src/item.d.ts']:'export declare class SdButtonItem {}\nexport default class PrivateButton {}',
    [prefix+'components/button/src/private.d.ts']:'export declare class SecretButton {}',
    'node_modules/@sd-angular/other.d.ts':'export declare class WrongButton {}',
  });
  const map = await discoverUiCapabilities({root,targets:[page]});
  const action = map.checks.find(r=>r.intent==='action');
  assert.deepEqual(action.candidates.map(c=>c.symbol),['AppButton','SdButton']);
  assert.ok(action.signals.some(s=>s.kind==='wrapper-bypass'));
  assert.equal(map.checks.find(r=>r.intent==='secondary-actions').candidates[0].entry,'@sd-angular/core/components/button');
  assert.doesNotMatch(JSON.stringify(map),/PrivateButton|SecretButton|WrongButton/);
});

test('a platform file picker alone is not evidence of bypassing a shared text field', async t => {
  const root = fixture(t, {
    'src/import.tsx': 'export const Upload = () => <input type="file" aria-label="Choose" />',
    'src/picker.tsx': 'export const Upload = () => <input type={ "file" } />',
    'src/import.html': '<input type=file aria-label="Choose">',
    'src/name.html': '<input type="text">',
    'src/shared/controls.ts': 'export class AppInput {}',
  });
  const signals = async targets => (await discoverUiCapabilities({root, targets})).checks
    .find(row => row.intent === 'input').signals.map(s => s.kind);
  for (const target of ['src/import.tsx', 'src/import.html', 'src/picker.tsx']) {
    assert.deepEqual(await signals([target]), ['native-file']);
    assert.ok((await signals([target,'src/name.html'])).includes('wrapper-bypass'));
  }
});

test('common peer list roles include the page frame, filters and pager', async t => {
  const root = fixture(t, {
    'src/accounts-list.tsx':'export const Accounts = () => <table />',
    'src/orders-list.tsx':'export const Orders = () => <ListFrame><Filters/><DataGrid/><Pager/></ListFrame>',
  });
  const map = await discoverUiCapabilities({root, targets:['src/accounts-list.tsx'], intents:['layout','filter','pagination']});
  for (const [intent,symbol] of [['layout','ListFrame'],['filter','Filters'],['pagination','Pager']]) {
    assert.ok(map.checks.find(row => row.intent === intent).candidates.some(c => c.source === 'peer' && c.symbol === symbol), symbol);
  }
});

test('JSX click closures do not hide a group of buttons or shift evidence lines', async t => {
  const target = 'src/edit.tsx';
  const root = fixture(t, {
    [target]: 'export const Edit = () => <>\n<Button onClick={() => save()} />\n<Button onClick={event => clone(event)} />\n<div onClick={() => close()} role="menu"/>\n</>',
    'src/shared/actions.ts': 'export class ActionMenu {}',
  });
  const map = await discoverUiCapabilities({root, targets:[target]});
  const row = map?.checks.find(c => c.intent === 'secondary-actions');
  assert.equal(row?.signals[0].ref, target + ':3');
  assert.equal(row.signals.find(s => s.kind === 'custom')?.ref, target + ':4');
  assert.equal(row?.candidates[0].symbol,'ActionMenu');
});

test('a package can expose its wrapper without exposing JSX internals or hidden aliases', async t => {
  const { uiReuseOutcome } = await import('../../../_refs/shared/ui-reuse-policy.mjs');
  const target = 'apps/admin/src/edit.tsx';
  const internal = 'packages/ui/src/private/index.ts';
  const root = fixture(t, {
    [target]: 'export const Edit = () => <button/>',
    'apps/admin/package.json': JSON.stringify({dependencies:{'@org/ui':'workspace:*'}}),
    'packages/ui/package.json': JSON.stringify({name:'@org/ui',exports:{'.':'./src/index.tsx'}}),
    'packages/ui/src/index.tsx': 'import { PrivateButton } from "./private"; export const AppButton = () => <PrivateButton/>',
    [internal]: 'export class PrivateButton {}',
    'tsconfig.json': JSON.stringify({compilerOptions:{paths:{'@org/hidden':[internal]}}}),
  });
  for (const extra of [{}, {evidence:[internal]}, {peers:[internal]}]) {
    const map = await discoverUiCapabilities({root, targets:[target], ...extra});
    assert.deepEqual(map.checks[0].candidates.map(c => [c.symbol,c.entry]), [['AppButton','@org/ui']]);
    const outcome = symbol => uiReuseOutcome(map,{fingerprint:map.fingerprint,decisions:[
      {intent:'action',choice:'reuse',symbol,reason:'Keep the approved owner.',evidence_ref:target}
    ]});
    assert.equal(outcome('PrivateButton'),undefined);
    assert.equal(outcome('AppButton'),'pass');
  }
});

test('a declared package export takes precedence over a contradictory path mapping', async t => {
  const root = fixture(t, {
    'src/edit.tsx':'export const Edit = () => <button/>',
    'package.json':'{"dependencies":{"@org/ui":"workspace:*"}}',
    'tsconfig.json':'{"compilerOptions":{"paths":{"@org/ui":["packages/ui/src/index.ts"]}}}',
    'packages/ui/package.json':'{"name":"@org/ui","exports":{".":"./public-api.ts"}}',
    'packages/ui/src/index.ts':'export class PrivateButton {}',
    'packages/ui/public-api.ts':'export class AppButton {}',
  });
  const map = await discoverUiCapabilities({root,targets:['src/edit.tsx']});
  assert.deepEqual(map.checks[0].candidates.map(c => c.symbol),['AppButton']);
});

test('comparisons inside JSX attributes retain controls and Svelte string examples stay inert', async t => {
  const targets = ['src/form.tsx', 'src/sample.svelte'];
  const root = fixture(t, {
    [targets[0]]:'const Form = () => <>\n<button disabled={n < 5}>Submit</button>\n<input hidden={n > 5} type="file"/>\n{ok && <AppSelect/>}</>',
    [targets[1]]:'<div>{"<button>"}</div>',
  });
  const map = await discoverUiCapabilities({root, targets});
  const first = intent => map.checks.find(c => c.intent === intent)?.signals[0];
  assert.equal(first('action')?.ref,'src/form.tsx:2');
  assert.equal(first('input')?.kind,'native-file');
  assert.equal(first('select')?.ref,'src/form.tsx:4');
  assert.equal(await discoverUiCapabilities({root,targets:[targets[1]]}),undefined);
});
