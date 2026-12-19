import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { renderStaticVisualScreen, validateVisualScreen, formatCopiedResponse } from '../../_refs/adlc/static-visual-composer.mjs';

import * as library from '../../_refs/design/visual-library/library.mjs';
import * as selection from '../../_refs/design/visual-library/select-patterns.mjs';
import * as renderer from '../../_refs/design/visual-library/render-pattern.mjs';
import * as choices from '../../_refs/design/visual-library/selection.mjs';
import { validateDesignHandoff } from '../../_refs/shared/design-handoff.mjs';
import { createExampleScreen, EXAMPLES } from '../../_refs/design/visual-library/compose-preview.mjs';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { CRAFT_RENDER_SCALE, CRAFT_RENDER_STATUS_TONES, PATTERN_STYLES } from '../../_refs/design/visual-library/styles.mjs';
import { EXPANDED_STYLES } from '../../_refs/design/visual-library/styles-expanded.mjs';
import { CRAFT_SCALE_FALLBACK, CRAFT_STATUS_TONES } from '../../_refs/shared/visual-craft.mjs';

const expandedJobs = {
  'op-dashboard':'monitor-overview', 'op-board':'track-work', 'op-settings':'configure-preferences',
  'op-files':'browse-files', 'op-messages':'read-conversation', 'op-review':'review-content',
  'web-docs':'read-documentation', 'web-catalog':'browse-catalog', 'web-contact':'contact-team', 'web-faq':'find-answers',
};
test('expanded tasks select their own family without crossing the business/website boundary', () => {
  for(const [id,job] of Object.entries(expandedJobs)) {
    const surface=id.startsWith('op-')?'enterprise-portal':'public-website';
    assert.equal(selection.selectPatterns({surface,job}).patterns[0]?.id,id);
    assert.equal(selection.selectPatterns({surface:id.startsWith('op-')?'public-website':'enterprise-portal',job}).status,'no-match');
    const p=makePreview(id);
    assert.match(renderer.renderPatternDocument(p),new RegExp('data-pattern-id="'+id+'"'));
  }
});

test('board uses explicit bounded groups rather than inferring business status from row order', () => {
  const groups=[{title:'Waiting',items:[{title:'CASE_ALPHA',body:'BODY_ALPHA'}]},{title:'Complete',items:[]}];
  const html=renderer.renderPatternDocument(makePreview('op-board',{content:{groups}}));
  assert.match(html,/Waiting[\s\S]*CASE_ALPHA[\s\S]*BODY_ALPHA[\s\S]*Complete/);
  assert.doesNotMatch(html,/REQ-104|draggable="true"/);
  for(const groups of [[{title:'Missing items'}],Array(7).fill({title:'Too many',items:[]}),[{title:'Bad',items:[{title:'Task',body:'Body',script:'bad'}]}]])
    assert.throws(()=>makePreview('op-board',{content:{groups}}),/groups/i);
  const hostile=renderer.renderPatternDocument(makePreview('op-board',{content:{groups:[{title:'<script>bad</script>',items:[]}]}}));
  assert.match(hostile,/&lt;script&gt;bad/);
});

test('paired expansion examples preserve all sections and records across spatial variants', () => {
  const ids=['dashboard-direction','settings-layout','file-presentation','review-layout','docs-structure','catalog-presentation'];
  for(const id of ids){
    const s=createExampleScreen(id);
    assert.deepEqual(s.options[0].preview.content,s.options[1].preview.content);
    for(const {preview:p} of s.options){
      const html=renderer.renderPatternDocument(p);
      const values=id==='file-presentation'?p.content.rows.flat():p.content.sections.flatMap(s=>[s.title,s.body]).filter(value=>value!==undefined);
      for(const value of values)assert.ok(html.includes(library.escapeText(value)),id+': missing '+value);
    }
  }
});

test('Astryx sources stay pinned with experimental readiness and no inherited runtime dependencies', async () => {
  const sources=JSON.parse(await readFile(new URL('../../_refs/design/visual-library/sources.json',import.meta.url)));
  const astryx=sources.sources.filter(s=>s.repository==='meta/astryx');
  assert.ok(astryx.length>=8);
  for(const source of astryx)assert.match(source.sha256,/^[a-f0-9]{64}$/);
  for(const id of ['astryx-review-workspace','astryx-messaging-shell'])assert.equal(astryx.find(s=>s.id===id)?.upstream_ready,false);
  for(const id of Object.keys(expandedJobs)){
    assert.equal(library.loadPattern(id).component_mapping.core_version_evidence,null);
    assert.doesNotMatch(renderer.renderPatternDocument(makePreview(id)),/<script[^>]+src=|@astryxdesign|react-dom/);
  }
});

test('settings require explicit complete field membership and preserve it across variants', () => {
  const content={fields:['Workspace field','Appearance field','Notification field'],rows:[['Team','Readable','Weekly']],columns:['Workspace','Appearance','Notifications'],sections:[{title:'Workspace group',body:'Workspace description'},{title:'Appearance group',body:'Appearance description'},{title:'Notification group',body:'Notification description'}],field_groups:[[0],[1],[2]]};
  for(const variant of ['sidebar','stacked']){
    const html=renderer.renderPatternDocument(makePreview('op-settings',{variant,content}));
    const panels=html.match(/<section class="pp-card pp-stack"[^>]*>[\s\S]*?<\/section>/g);
    assert.equal(panels.length,3);
    for(let i=0;i<3;i++)for(let j=0;j<3;j++)assert.equal(panels[i].includes(content.fields[j]),i===j);
  }
  for(const field_groups of [[[0],[0],[2]],[[0],[1],[]],[[0],[1],[3]],[[0],[1]],[[0],[1],[2.5]]])
    assert.throws(()=>makePreview('op-settings',{content:{...content,field_groups}}),/field.groups/i);
  const {field_groups,...unmapped}=content;
  assert.throws(()=>makePreview('op-settings',{content:unmapped}),/field.groups/i);
});
const makePreview = (id, extra = {}) => library.createPatternPreview({ pattern_id: id, ...extra });
const contrastRatio=(a,b)=>{const lum=hex=>{const c=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return c[0]*.2126+c[1]*.7152+c[2]*.0722;};const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
const screen = () => ({ schema_version: 2, screen_id: 'support-layout', type: 'comparison', question: 'Choose a support workspace', criteria: ['Keep the queue visible'], recommendation: 'split', fallback_prompt: 'Reply split or drawer.', options: [
  { id: 'split', label: 'Side by side', summary: 'Process consecutive records.', best_when: 'Frequent review', tradeoff: 'Uses width', preview_asset: 'Editable queue', preview: makePreview('op-split') },
  { id: 'drawer', label: 'Drawer', summary: 'Inspect a record occasionally.', best_when: 'Occasional inspection', tradeoff: 'Covers the list', preview_asset: 'Editable drawer', preview: makePreview('op-drawer') },
] });

test('task lookup returns a work queue, excludes marketing and abstains on an unknown task', () => {
  assert.equal(typeof selection.selectPatterns, 'function', 'task-indexed visual library is required');
  const result = selection.selectPatterns({ surface: 'enterprise-portal', job: 'process-queue' });
  assert.equal(result.status, 'matched');
  assert.equal(result.patterns[0].id, 'op-split');
  assert.ok(result.patterns.every(p => !p.id.startsWith('web-')));
  assert.equal(selection.selectPatterns({ surface: 'enterprise-portal', job: 'quantum-console' }).status, 'no-match');
  assert.equal(selection.selectPatterns({ surface: 'landing-page', job: 'process-queue' }).status, 'no-match');
});

test('existing tokens stay authoritative and unsupported installed Core versions stay unverified', () => {
  const result = selection.selectPatterns({ surface: 'enterprise-portal', job: 'browse-records', core_version: '22.99.0', existing_design: true });
  assert.equal(result.theme_policy, 'reuse-project-tokens');
  assert.ok(result.patterns.every(p => p.component_compatibility === 'unverified'));
  assert.ok(result.patterns.every(p => Array.isArray(p.source_refs) && p.source_refs.length));
});

test('editing alone cannot introduce dependent steps or a permission matrix', () => {
  for(const shape of [undefined,'flat']){
    const result=selection.selectPatterns({surface:'enterprise-portal',job:'edit-record',data_shape:shape});
    assert.ok(result.patterns.every(p=>!['op-wizard','op-hierarchy'].includes(p.id)));
  }
  assert.ok(selection.selectPatterns({surface:'enterprise-portal',job:'complete-steps',data_shape:'dependent-steps'}).patterns.some(p=>p.id==='op-wizard'));
});

test('source provenance and licenses resolve for every shipped pattern and theme', async () => {
  assert.deepEqual(library.validateLibrary(), []);
  for (const p of library.catalog.patterns) {
    const record = library.loadPattern(p.id);
    assert.ok(record.applicability && record.avoid_when && record.source_refs.length);
    const html = renderer.renderPatternDocument(makePreview(p.id));
    assert.ok(html.startsWith('<!doctype html>'));
    assert.ok(html.includes('data-pattern-id="' + p.id + '"'));
    assert.doesNotMatch(html, /<sd-|\[routerLink\]|\(click\)=/);
  }
  for (const theme of library.catalog.themes) {
    const html = renderer.renderPatternDocument(makePreview('web-product', { theme_id: theme.id }));
    assert.ok(html.includes('--pp-bg:'));
  }
  const sources = JSON.parse(await readFile(new URL('../../_refs/design/visual-library/sources.json', import.meta.url)));
  assert.ok(sources.sources.some(s => s.repository === 'sdcorejs/portal-template'));
  assert.ok(sources.sources.some(s => s.repository === 'sdcorejs/sdcorejs-angular'));
});

test('screen v2 renders real examples and keeps selection separate from preview controls', () => {
  const s = screen();
  assert.deepEqual(validateVisualScreen(s), []);
  const html = renderStaticVisualScreen(s);
  assert.match(html, /<table/);
  assert.match(html, /data-preview-state/);
  assert.match(html, /data-preview-viewport/);
  assert.match(html, /data-screen-digest="sha256:/);
  assert.ok(html.indexOf('</button>') < html.indexOf('data-pattern-id='), 'interactive preview is outside the choice button');
  assert.doesNotMatch(html, /<iframe|https:\/\/fonts|<script\s+src=/);
});

test('untrusted content is escaped, unsafe token values and extra preview properties fail closed', () => {
  const preview = makePreview('op-list', { content: { title: '<img src=x onerror="fetch(1)">' } });
  const html = renderer.renderPatternDocument(preview);
  assert.doesNotMatch(html, /<img src=x/);
  assert.match(html, /&lt;img/);
  assert.throws(() => makePreview('../outside'), /pattern/i);
  assert.throws(() => makePreview('op-list', { tokens: { accent: 'red; background:url(https://bad.test)' } }), /token/i);
  const s = screen(); s.options[0].preview.html = '<script>1</script>';
  assert.ok(validateVisualScreen(s).length);
  s.options[0].preview = makePreview('op-split'); s.schema_version = 1;
  assert.ok(validateVisualScreen(s).length, 'v1 does not silently accept a new preview contract');
});

test('unknown pattern, variant, theme, state and stale library revision are rejected before rendering', () => {
  for (const changes of [{ pattern_id: 'missing' }, { variant: 'missing' }, { theme_id: 'missing' }, { state: 'executed' }, { library_revision: 'sha256:' + '0'.repeat(64) }]) {
    const s = screen(); Object.assign(s.options[0].preview, changes);
    assert.ok(validateVisualScreen(s).length, JSON.stringify(changes));
    assert.throws(() => renderStaticVisualScreen(s));
  }
});

test('screen digest binds content, rejects old selections and cannot grant approval', () => {
  const s = screen(); const digest = choices.visualScreenDigest(s);
  const response = formatCopiedResponse({ screen: s, screen_digest: digest, selected_option_ids: ['split'], feedback: 'Use this direction.' });
  const choice = choices.createVisualSelection({ screen: s, response });
  assert.equal(choice.authority, 'design-feedback-only');
  assert.equal(choice.options[0].pattern_id, 'op-split');
  assert.equal(choice.screen_digest, digest);
  assert.equal(choice.approval, undefined);
  assert.throws(() => formatCopiedResponse({ screen: s, selected_option_ids: ['split'], feedback: '' }), /digest/i);
  const changed = structuredClone(s); changed.options[0].preview.content.title = 'Changed subject';
  assert.throws(() => choices.createVisualSelection({ screen: changed, response }), /digest|stale/i);
  assert.throws(() => choices.createVisualSelection({ screen: s, response: { ...response, selected_option_ids: ['outside'] } }), /option/i);
});

test('single selected layout has a standalone editable preview without fabricated alternatives', () => {
  const html = renderer.renderPatternDocument(makePreview('op-form'));
  assert.match(html, /<input/);
  assert.doesNotMatch(html, /data-option-id/);
  assert.match(html, /form-action 'none'/);
});

test('handoff checks the carried screen and choice instead of trusting a claimed selection', () => {
  const s = screen();
  const response = formatCopiedResponse({ screen:s, screen_digest:choices.visualScreenDigest(s), selected_option_ids:['split'], feedback:'' });
  const result = choices.createVisualSelection({screen:s,response});
  const valid = validateDesignHandoff({visual_selection:{screen:s,response,result}});
  assert.ok(!valid.errors.some(e=>e.code==='INVALID_VISUAL_SELECTION'));
  result.authority='execution-approved';
  const invalid = validateDesignHandoff({visual_selection:{screen:s,response,result}});
  assert.ok(invalid.errors.some(e=>e.code==='INVALID_VISUAL_SELECTION'));
});

test('non-English preview requires complete localized content, including states and controls', () => {
  assert.throws(()=>makePreview('op-list',{locale:'vi',labels:{...library.PREVIEW_LABELS},content:{title:'Localized title'}}), /localized content/i);
});

// A family's own sample layer may carry page copy only (a detail page names its record, a form its
// edit); the record data both options present always matches.
const PAGE_COPY=Object.freeze(['title','subtitle','primary_action','tabs','metrics','sections']);
// Exactly the copy a cross-family pair may differ in. Form and wizard share the job and its heading;
// only their sections differ (form sections group fields, wizard sections are standalone notes).
// A detail page names its record, while the drawer option stays on the list.
const CROSS_FAMILY_COPY=Object.freeze({'form-flow':['sections'],'record-context':['metrics','primary_action','sections','subtitle','tabs','title']});
test('paired examples use the same content and every shipped variant renders', async () => {
  const samples=JSON.parse(await readFile(new URL('../../_refs/design/visual-library/sample-content.json',import.meta.url),'utf8'));
  for(const [id,sample] of Object.entries(samples))if(/^op-(?:detail|form|wizard)$/.test(id))assert.deepEqual(Object.keys(sample).filter(key=>!PAGE_COPY.includes(key)),[],`${id}: sample carries page copy only`);
  for(const id of EXAMPLES){
    const s=createExampleScreen(id);
    const [first,second]=s.options.map(option=>option.preview);
    if(first.pattern_id===second.pattern_id)assert.deepEqual(first.content,second.content,`${id}: same family, same content`);
    else{
      const own=new Set([first,second].flatMap(p=>Object.keys(samples[p.pattern_id]??{})));
      assert.ok([...own].every(key=>PAGE_COPY.includes(key)),`${id}: only page copy may differ`);
      const shared=content=>Object.fromEntries(Object.entries(content).filter(([key])=>!own.has(key)));
      assert.deepEqual(shared(first.content),shared(second.content),`${id}: identical record data`);
      const differing=Object.keys(first.content).filter(key=>!isDeepStrictEqual(first.content[key],second.content[key])).sort();
      assert.deepEqual(differing,CROSS_FAMILY_COPY[id]??[],`${id}: differs only in the expected page copy`);
      // Once the brief supplies the page copy, both options render the same content.
      const brief=Object.fromEntries([...own].map(key=>[key,first.content[key]]));
      const supplied=createExampleScreen(id,{content:brief}).options.map(option=>option.preview.content);
      assert.deepEqual(supplied[0],supplied[1],`${id}: supplied page copy is identical across options`);
    }
    assert.equal(s.options[0].preview.viewport,s.options[1].preview.viewport);
    assert.notEqual(s.options[0].preview.pattern_id+'/'+s.options[0].preview.variant,s.options[1].preview.pattern_id+'/'+s.options[1].preview.variant);
    assert.deepEqual(validateVisualScreen(s),[]);
  }
  for(const entry of library.catalog.patterns)for(const variant of library.loadPattern(entry.id).variants){
    assert.match(renderer.renderPatternDocument(makePreview(entry.id,{variant:variant.id})),/data-pattern-id=/);
  }
});

test('shipped theme text and CTA pairs meet AA contrast; borders remain distinguishable', () => {
  const contrast=contrastRatio;
  for(const theme of [{id:'project',tokens:library.DEFAULT_TOKENS},...library.catalog.themes.map(t=>library.loadTheme(t.id))]){
    for(const bg of ['bg','surface','soft'])for(const fg of ['text','muted'])assert.ok(contrast(theme.tokens[bg],theme.tokens[fg])>=4.5,theme.id+': '+fg+'/'+bg);
    assert.ok(contrast(theme.tokens.accent,theme.tokens.accent_text)>=4.5,theme.id+': CTA');
    assert.ok(contrast(theme.tokens.border,theme.tokens.surface)>=3,theme.id+': control border');
  }
});

const hierarchy = {nodes:[{id:'root',label:'All records',parent_id:null},{id:'group-a',label:'Group A',parent_id:'root'},{id:'leaf-a',label:'Child A',parent_id:'group-a'},{id:'leaf-b',label:'Child B',parent_id:'root'}],columns:[{id:'select',label:'Select'},{id:'review',label:'Review'}],selected:[{node_id:'leaf-a',column_id:'select'}]};
test('hierarchy preserves three-level parent links and the same leaf identities in tree and matrix', () => {
  const tree=renderer.renderPatternDocument(makePreview('op-hierarchy',{variant:'tree',content:{hierarchy}}));
  const matrix=renderer.renderPatternDocument(makePreview('op-hierarchy',{variant:'matrix',content:{hierarchy}}));
  for(const html of [tree,matrix]){
    assert.equal((html.match(/data-node-id="leaf-a"/g)||[]).length,2);
    assert.equal((html.match(/data-node-id="leaf-b"/g)||[]).length,2);
    assert.equal((html.match(/type="checkbox"/g)||[]).length,4);
    assert.equal((html.match(/ checked/g)||[]).length,1);
  }
  assert.match(tree,/data-tree-node="group-a"[\s\S]*data-tree-node="leaf-a"/);
  const cycle=structuredClone(hierarchy);cycle.nodes[0].parent_id='leaf-a';
  assert.throws(()=>makePreview('op-tree',{content:{hierarchy:cycle}}),/hierarchy/i);
  const dangling=structuredClone(hierarchy);dangling.nodes[2].parent_id='outside';
  assert.throws(()=>makePreview('op-tree',{content:{hierarchy:dangling}}),/hierarchy/i);
});

test('record groups and form-flow comparisons retain every approved section and field', () => {
  const content={sections:[{title:'Group one',body:'OVERVIEW_ONLY_CONTENT'},{title:'Group two',body:'RELATED_ONLY_CONTENT'},{title:'Group three',body:'HISTORY_ONLY_CONTENT'}]};
  for(const id of ['record-groups','form-flow'])for(const option of createExampleScreen(id,{content}).options){
    const html=renderer.renderPatternDocument(option.preview);
    for(const section of content.sections)assert.ok(html.includes(section.body),`${id}/${option.id}: ${section.body}`);
    if(id==='form-flow')assert.equal((html.match(/<input /g)||[]).length,option.preview.content.fields.length,'No invented form fields');
  }
});

test('selection and handoff bind the exact chosen editable HTML bytes', () => {
  const s=screen(),response=formatCopiedResponse({screen:s,screen_digest:choices.visualScreenDigest(s),selected_option_ids:['split'],feedback:''});
  const result=choices.createVisualSelection({screen:s,response});
  const hash=html=>createHash('sha256').update(html).digest('hex');
  const selected=hash(renderer.renderPatternDocument(s.options[0].preview));
  assert.equal(result.options[0].editable_preview_sha256,selected);
  const valid=validateDesignHandoff({visual_selection:{screen:s,response,result},editable_source:{status:'available',format:'html',artifact_hash:'sha256:v1:'+selected}});
  assert.ok(!valid.errors.some(e=>e.code==='VISUAL_SELECTION_SOURCE_MISMATCH'));
  const bad=validateDesignHandoff({visual_selection:{screen:s,response,result},editable_source:{status:'available',format:'html',artifact_hash:'sha256:v1:'+hash(renderer.renderPatternDocument(s.options[1].preview))}});
  assert.ok(bad.errors.some(e=>e.code==='VISUAL_SELECTION_SOURCE_MISMATCH'));
  assert.throws(()=>choices.createVisualSelection({screen:s,response:{...response,approval:true}}),/response/i);
});

// Craft structures (AC-005), backward-compatible optional contract (AC-006, VAL-001),
// mirrored constants (VAL-003) and status tone contrast (VAL-007).
const VOID_TAGS=new Set(['area','base','br','col','embed','hr','img','input','link','meta','source','track','wbr','path']);
/** Nesting depth, among elements whose class list holds `className`, of each such element. */
function classDepths(html,className){
  const body=html.replace(/<style>[\s\S]*?<\/style>|<script>[\s\S]*?<\/script>/g,'');
  const stack=[],found=[];
  for(const [,closing,tag,attrs] of body.matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>/g)){
    const name=tag.toLowerCase();
    if(closing){const at=stack.map(item=>item.tag).lastIndexOf(name);if(at>=0)stack.length=at;continue;}
    if(VOID_TAGS.has(name)||attrs.endsWith('/'))continue;
    const marked=new RegExp(`class="[^"]*\\b${className}\\b`).test(attrs);
    if(marked)found.push(stack.filter(item=>item.marked).length);
    stack.push({tag:name,marked});
  }
  return found;
}
const visibleText=html=>html.replace(/<style>[\s\S]*?<\/style>|<script>[\s\S]*?<\/script>/g,' ')
  .replace(/<[^>]*?(?:aria-label|title|placeholder|data-local-status|value)="([^"]*)"[^>]*>/g,' $1 ').replace(/<[^>]+>/g,' ');
const decode=value=>value.replace(/&(quot|amp|lt|gt|#39);/g,(_,name)=>({quot:'"',amp:'&',lt:'<',gt:'>','#39':"'"}[name]));
const attrsOf=source=>new Map([...source.matchAll(/([a-zA-Z-]+)(?:="([^"]*)")?/g)].map(([,name,value])=>[name,value===undefined?'':decode(value)]));
/** Leaf elements of one tag with decoded attributes and text, independent of attribute order. */
const elements=(html,tag)=>[...html.matchAll(new RegExp(`<${tag}\\b([^>]*)>([^<]*)</${tag}>`,'g'))].map(([,attrs,text])=>({attrs:attrsOf(attrs),text:decode(text)}));
const classesOf=element=>(element.attrs.get('class')??'').split(/\s+/).filter(Boolean);
const primaryCount=html=>(html.match(/class="pp-primary"/g)||[]).length;
const navOf=html=>html.slice(html.indexOf('class="pp-nav"'),html.indexOf('class="pp-main'));

test('forms keep exactly one primary action and detail previews never nest cards or repeat the list', () => {
  for(const id of ['op-form','op-wizard','op-settings'])for(const {id:variant} of library.loadPattern(id).variants){
    assert.equal(primaryCount(renderer.renderPatternDocument(makePreview(id,{variant}))),1,`${id}/${variant}: one primary action`);
  }
  for(const {id:variant} of library.loadPattern('op-detail').variants){
    const html=renderer.renderPatternDocument(makePreview('op-detail',{variant}));
    assert.ok(classDepths(html,'pp-card').length>0);
    assert.deepEqual(classDepths(html,'pp-card').filter(depth=>depth>0),[],`op-detail/${variant}: no card inside a card`);
    assert.doesNotMatch(html,/<table/,`op-detail/${variant}: the record list is not repeated`);
  }
  for(const {id:variant} of library.loadPattern('op-drawer').variants){
    const html=renderer.renderPatternDocument(makePreview('op-drawer',{variant}));
    assert.equal((html.match(/<table/g)||[]).length,1,`op-drawer/${variant}: one list table`);
  }
  for(const entry of library.catalog.patterns)for(const {id:variant} of library.loadPattern(entry.id).variants){
    const html=renderer.renderPatternDocument(makePreview(entry.id,{variant}));
    assert.deepEqual(classDepths(html,'pp-card').filter(depth=>depth>0),[],`${entry.id}/${variant}: flat containers`);
  }
});

test('declared status columns, metric deltas and navigation icons render; nothing is inferred from text', () => {
  const list=renderer.renderPatternDocument(makePreview('op-list'));
  assert.match(list,/<td><span class="pp-badge" data-tone="info"><span class="pp-badge-dot" aria-hidden="true"><\/span>Open<\/span><\/td>/);
  assert.match(list,/data-tone="warning"><span class="pp-badge-dot" aria-hidden="true"><\/span>In review/);
  assert.match(list,/<td class="pp-id">REQ-104<\/td>/);
  assert.match(navOf(list),/<li aria-current="page"><svg class="pp-icon"[^>]*stroke="currentColor"[^>]*>[\s\S]*?<\/svg><span>Requests<\/span>/);
  assert.doesNotMatch(list,/data:image|<img|[\u{1F300}-\u{1FAFF}]/u,'Icons are inline stroke SVG, not images or emoji');
  const svgs=[...['op-list','op-files','op-messages','web-catalog'].map(id=>renderer.renderPatternDocument(makePreview(id))).join('').matchAll(/<svg\b[^>]*>/g)].map(match=>match[0]);
  assert.ok(svgs.length>0&&svgs.every(svg=>svg.includes('aria-hidden="true"')&&svg.includes('focusable="false"')),'Every icon is decorative and hidden from assistive technology');
  const status=['Ready','Blocked','Ready'];
  const rows=status.map((value,i)=>['Item '+i,value]);
  const neutral=renderer.renderPatternDocument(makePreview('op-list',{content:{columns:['Item','State'],column_roles:['text','status'],rows}}));
  assert.equal((neutral.match(/class="pp-badge" data-tone="neutral"/g)||[]).length,3,'Status without status_tones stays neutral');
  const toned=renderer.renderPatternDocument(makePreview('op-list',{content:{columns:['Item','State'],column_roles:['text','status'],status_tones:{Blocked:'danger'},rows}}));
  assert.equal((toned.match(/class="pp-badge" data-tone="danger"/g)||[]).length,1);
  const plain=renderer.renderPatternDocument(makePreview('op-list',{content:{columns:['Item','Amount','Due','State'],rows:[['Error budget','1.250','12 Nov','Failed']]}}));
  assert.doesNotMatch(plain,/class="pp-badge"|class="pp-num"|class="pp-id"/,'Without column_roles cells stay plain text');
  const numbers=renderer.renderPatternDocument(makePreview('op-list',{content:{columns:['Item','Amount'],column_roles:['text','number'],rows:[['A','1.250']]}}));
  assert.match(numbers,/<th scope="col" class="pp-num">Amount<\/th>[\s\S]*<td class="pp-num">1.250<\/td>/);
  const metrics=[{label:'Open requests',value:'24',delta:'+3',delta_tone:'negative',period:'Last 7 days'},{label:'Resolved',value:'62',delta:'+12%'},{label:'Median age',value:'2 d',period:'This month'}];
  const dashboard=renderer.renderPatternDocument(makePreview('op-dashboard',{content:{metrics}}));
  assert.match(dashboard,/<span class="pp-delta" data-tone="danger">\+3<\/span><span>Last 7 days<\/span>/);
  assert.match(dashboard,/<span class="pp-delta" data-tone="neutral">\+12%<\/span>/);
  assert.match(dashboard,/<p class="pp-metric-meta"><span>This month<\/span><\/p>/);
  assert.doesNotMatch(renderer.renderPatternDocument(makePreview('op-dashboard',{content:{metrics:[{label:'Open requests',value:'24'}]}})),/class="pp-metric-meta"|class="pp-delta"/,'Metrics without delta or period show neither');
  assert.doesNotMatch(navOf(renderer.renderPatternDocument(makePreview('op-list',{content:{navigation:['One','Two']}}))),/<svg/,'Navigation without icons draws none');
  const web=renderer.renderPatternDocument(makePreview('web-product'));
  const linksAt=web.indexOf('<span class="pp-web-links">'),links=web.slice(linksAt,web.indexOf('<button',linksAt));
  assert.equal((links.match(/<span>(?:<span>|<svg)/g)||[]).length,library.DEFAULT_WEBSITE_CONTENT.navigation.length,'every web link is inspected');
  assert.doesNotMatch(links,/<svg/,'Website links without navigation_icons draw none');
});

test('optional preview fields validate strictly and overrides drop inherited annotations', () => {
  const base=makePreview('op-list');
  assert.deepEqual(base.content.column_roles,['id','text','text','status']);
  assert.deepEqual(base.content.navigation_icons,['inbox','overview','reports']);
  assert.equal(base.content.status_tones.Open,'info');
  assert.deepEqual(makePreview('op-files').content.column_roles,['text','text','person','date'],'Sample layer annotates its own columns');
  assert.equal(makePreview('web-product').content.navigation_icons,undefined,'Website navigation is a different layer than base icons');
  assert.equal(makePreview('op-settings').content.status_tones,undefined,'Sample rows do not inherit base tones');
  assert.equal(makePreview('op-settings').content.column_roles,undefined,'Sample rows under base columns: roles need both arrays from one layer');
  assert.equal(makePreview('op-list',{content:{rows:[['A','B','C','Open']]}}).content.column_roles,undefined,'Overriding rows drops inherited roles');
  assert.equal(makePreview('op-list',{content:{columns:['A','B','C','D']}}).content.status_tones,undefined,'Overriding columns drops inherited tones');
  assert.equal(makePreview('op-list',{content:{columns:['A','B','C','D']}}).content.column_roles,undefined,'Overriding columns drops inherited roles instead of failing');
  assert.equal(makePreview('op-list',{content:{rows:[['A','B','C','Open']]}}).content.status_tones,undefined);
  assert.equal(makePreview('op-list',{content:{navigation:['One']}}).content.navigation_icons,undefined);
  assert.equal(EXAMPLES.length,12);
  for(const id of EXAMPLES){
    const [first,...others]=createExampleScreen(id).options.map(option=>option.preview.content);
    assert.ok(others.length>0,`${id}: paired options`);
    for(const other of others)for(const key of ['column_roles','status_tones','navigation_icons'])assert.deepEqual(other[key],first[key],`${id}: identical ${key}`);
  }
  const rejected=[
    [{content:{column_roles:['id','bogus','text','status']}},/column_roles/],
    [{content:{column_roles:['id','text','status']}},/column_roles/],
    [{content:{navigation_icons:['inbox','rocket','reports']}},/navigation_icons/],
    [{content:{navigation_icons:['inbox']}},/navigation_icons/],
    [{content:{status_tones:{Open:'red'}}},/status_tones/],
    [{content:{status_tones:{' ':'info'}}},/status_tones/],
    [{content:{status_tones:Object.fromEntries(Array.from({length:13},(_,i)=>['S'+i,'neutral']))}},/status_tones/],
    [{content:{metrics:[{label:'A',value:'1',delta_tone:'positive'}]}},/metrics/],
    [{content:{metrics:[{label:'A',value:'1',delta:'+1',delta_tone:'up'}]}},/metrics/],
    [{content:{metrics:[{label:'A',value:'1',delta:'x'.repeat(41)}]}},/metrics/],
    [{content:{metrics:[{label:'A',value:'1',period:'x'.repeat(121)}]}},/metrics/],
    [{content:{metrics:[{label:'A',value:'1',trend:'up'}]}},/metrics/],
    [{tokens:{success:'green'}},/token/],
    [{tokens:{critical:'#b42318'}},/token/],
    [{labels:{...library.PREVIEW_LABELS,results:''}},/label/],
    [{labels:{...library.PREVIEW_LABELS,...library.OPTIONAL_PREVIEW_LABELS,footer:'Footer'}},/label/],
  ];
  for(const [input,pattern] of rejected)assert.throws(()=>makePreview('op-list',input),pattern,JSON.stringify(input).slice(0,80));
  const accepted=makePreview('op-list',{tokens:{success:'#05603a',info:'#1849a9'},content:{metrics:[{label:'A',value:'1',delta:'+1',delta_tone:'positive',period:'Q3'}]}});
  assert.match(renderer.renderPatternDocument(accepted),/--pp-success:#05603a/);
});

test('old inputs stay valid and localized bundles without the new labels emit no English text', () => {
  for(const id of EXAMPLES)assert.deepEqual(validateVisualScreen(createExampleScreen(id)),[],id);
  const labels=Object.fromEntries(Object.keys(library.PREVIEW_LABELS).map(key=>[key,`x-${key}`]));
  const english=[...Object.values(library.PREVIEW_LABELS),...Object.values(library.OPTIONAL_PREVIEW_LABELS)];
  for(const pattern_id of ['op-list','op-split','op-drawer','op-form','op-files','op-dashboard','web-product']){
    const content={...Object.fromEntries(Object.entries(library.DEFAULT_CONTENT).filter(([key])=>key!=='hierarchy').map(([key,value])=>[key,
      typeof value==='string'?`x-${key}`:Array.isArray(value)&&typeof value[0]==='string'?value.map((_,i)=>`x-${key}-${i}`):value])),
      columns:['x-c0','x-c1','x-c2','x-c3'],rows:[['x-r0','x-r1','x-r2','x-r3'],['x-s0','x-s1','x-s2','x-s3']],
      sections:[{title:'x-st',body:'x-sb'}],metrics:[{label:'x-ml',value:'1'}],
      hierarchy:{nodes:[{id:'n',label:'x-n',parent_id:null}],columns:[{id:'c',label:'x-hc'}],selected:[]}};
    const preview=library.createPatternPreview({pattern_id,locale:'fr',labels,content,...(pattern_id==='op-files'?{variant:'list'}:{})});
    assert.equal(preview.labels.cancel,undefined);
    for(const key of ['column_roles','status_tones','navigation_icons'])assert.equal(preview.content[key],undefined,`${pattern_id}: no English-keyed ${key}`);
    const html=renderer.renderPatternDocument(preview),text=visibleText(html);
    for(const value of english)assert.ok(!text.includes(value),`${pattern_id}: English "${value}" leaked`);
    assert.doesNotMatch(text,/\d+–\d+ \/ \d+/,`${pattern_id}: result count needs the results label`);
    assert.doesNotMatch(html,/class="pp-pager"|class="pp-results"/,`${pattern_id}: no pager or count without their labels`);
    assert.doesNotMatch(html,/undefined/,`${pattern_id}: no missing label prints "undefined"`);
  }
  for(const pattern_id of ['op-list','op-split','op-drawer','op-form','op-wizard']){
    const html=renderer.renderPatternDocument(makePreview(pattern_id,{labels:{...library.PREVIEW_LABELS}}));
    assert.doesNotMatch(html,/class="pp-pager"|class="pp-results"|>Cancel</,`${pattern_id}: an English bundle without optional labels omits their elements`);
    assert.doesNotMatch(html,/undefined/,`${pattern_id}: no "undefined"`);
  }
  const englishList=renderer.renderPatternDocument(makePreview('op-list'));
  assert.match(englishList,/Results: 1–6 \/ 6/);
  assert.match(englishList,/>Previous<\/button>/);
  assert.match(renderer.renderPatternDocument(makePreview('op-form')),/>Cancel<\/button>/);
  const partial=makePreview('op-form',{labels:{...library.PREVIEW_LABELS}});
  assert.doesNotMatch(renderer.renderPatternDocument(partial),/>Cancel</,'A missing optional label omits its element in English too');
});

test('renderer scale and status tones mirror the craft probe without importing it', async () => {
  assert.deepStrictEqual(CRAFT_RENDER_SCALE,CRAFT_SCALE_FALLBACK);
  assert.deepStrictEqual(CRAFT_RENDER_STATUS_TONES,CRAFT_STATUS_TONES);
  const source=await readFile(new URL('../../_refs/design/visual-library/styles.mjs',import.meta.url),'utf8');
  assert.doesNotMatch(source,/visual-craft/);
  for(const px of CRAFT_RENDER_SCALE.font_sizes_px)assert.ok(PATTERN_STYLES.includes(`--pp-fs-${px}:${px/16}rem`),`font ${px}`);
  for(const px of CRAFT_RENDER_SCALE.radii_px)assert.ok(PATTERN_STYLES.includes(`--pp-radius-${px}:${px}px`),`radius ${px}`);
  for(const {text,background} of Object.values(CRAFT_RENDER_STATUS_TONES))assert.ok(PATTERN_STYLES.includes(text)&&PATTERN_STYLES.includes(background));
  assert.ok(PATTERN_STYLES.includes(EXPANDED_STYLES),'expanded family styles are part of the checked stylesheet');
  // Only host page chrome (main:has, body:has, .vc-*) may use literal sizes; every preview rule, in any @container or @media block, uses the scale.
  const host=selector=>selector.split(',').every(part=>/^\s*(?:main:has|body:has|\.vc-)/.test(part));
  const rules=[...PATTERN_STYLES.replace(/\/\*[\s\S]*?\*\//g,'').matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([,selector,body])=>({selector:selector.trim(),body}));
  assert.ok(rules.some(rule=>rule.selector==='.pp-board-lane p')&&rules.some(rule=>rule.selector.startsWith('.pp-hero h2,')),'rule parser reaches expanded and container rules');
  const literal=rules.filter(rule=>!host(rule.selector)&&/(?:^|[;\s])font(?:-size)?:(?:[^;]*?[\s/])?[0-9.]+(?:rem|px|em)\b/.test(rule.body)).map(rule=>rule.selector);
  assert.equal(host('main:has(.pp)>h1'),true);
  assert.deepEqual(['font-size:.8125rem','font:500 0.875rem/1.5 x','font-size:13px'].filter(body=>!/(?:^|[;\s])font(?:-size)?:(?:[^;]*?[\s/])?[0-9.]+(?:rem|px|em)\b/.test(body)),[],'literal sizes are detected');
  assert.deepEqual(literal,[],'Preview type uses the scale variables only');
  for(const tone of ['info','success','warning','danger'])assert.ok(PATTERN_STYLES.includes(`.pp [data-tone=${tone}]{--pp-tone-text:var(--pp-${tone},${CRAFT_RENDER_STATUS_TONES[tone].text})`),`status token ${tone} feeds its tone`);
  assert.ok(PATTERN_STYLES.includes(`.pp [data-tone=neutral]{--pp-tone-text:${CRAFT_RENDER_STATUS_TONES.neutral.text};`)&&!PATTERN_STYLES.includes('var(--pp-neutral'),'neutral is not overridable');
  assert.match(PATTERN_STYLES,/\.pp-badge,\.pp-delta\{[^}]*color:var\(--pp-tone-text\)/);
  assert.match(renderer.renderPatternDocument(makePreview('op-list',{tokens:{danger:'#7a1212'}})),/--pp-danger:#7a1212/);
  // The validator's tone enum stays module-private; it must accept exactly the probe's tones.
  for(const name of ['STATUS_TOKEN_ROLES','COLUMN_ROLES','STATUS_TONES','NAVIGATION_ICONS','DELTA_TONES'])assert.equal(library[name],undefined,`${name} stays module-private`);
  const rows=[...CRAFT_RENDER_SCALE.status_tones,'other'].map(label=>['A',label]);
  const toned=makePreview('op-list',{content:{columns:['Item','State'],column_roles:['text','status'],status_tones:Object.fromEntries(CRAFT_RENDER_SCALE.status_tones.map(tone=>[tone,tone])),rows}});
  const html=renderer.renderPatternDocument(toned);
  for(const tone of CRAFT_RENDER_SCALE.status_tones)assert.match(html,new RegExp(`<span class="pp-badge" data-tone="${tone}">[\\s\\S]*?${tone}</span>`),`tone ${tone}`);
  assert.throws(()=>makePreview('op-list',{content:{columns:['Item','State'],column_roles:['text','status'],status_tones:{A:'critical'},rows}}),/status_tones/);
});

test('local interactions keep declared badges, recount results and keep one primary per step', async () => {
  const source=await readFile(new URL('../../_refs/design/visual-library/interaction.mjs',import.meta.url),'utf8');
  assert.doesNotMatch(source,/\beval\(|new Function|innerHTML|\son[a-z]+=/,'CSP-safe: no eval, innerHTML or inline handlers');
  const split=renderer.renderPatternDocument(makePreview('op-split'));
  const tones=[...split.matchAll(/data-record-tones="([^"]*)"/g)].map(match=>JSON.parse(match[1].replaceAll('&quot;','"')));
  assert.equal(tones.length,6,'every selectable record carries its tones');
  assert.deepEqual(tones[1],[null,null,null,'warning']);
  assert.deepEqual(tones[2],[null,null,null,'neutral']);
  const [results]=elements(split,'span').filter(element=>classesOf(element).includes('pp-results'));
  assert.deepEqual([results.attrs.get('role'),results.attrs.get('data-results-label'),results.text],['status','Results','Results: 1–6 / 6']);
  const plain=renderer.renderPatternDocument(makePreview('op-split',{content:{columns:['A','B'],rows:[['a','b']]}}));
  assert.doesNotMatch(plain,/data-record-tones/,'No declared status column, no tones');
  const partial=makePreview('op-split',{labels:{...library.PREVIEW_LABELS}});
  assert.doesNotMatch(renderer.renderPatternDocument(partial),/<span class="pp-results"|data-results-label="/,'Without the results label nothing is counted');
  const footer=html=>{const buttons=elements(html.match(/<footer class="pp-actions">[\s\S]*?<\/footer>/)[0],'button');return {next:buttons.find(b=>b.attrs.has('data-step-next')),submit:buttons.find(b=>b.attrs.has('data-step-submit'))};};
  const wizard=footer(renderer.renderPatternDocument(makePreview('op-wizard')));
  assert.ok(classesOf(wizard.next).includes('pp-primary')&&!wizard.next.attrs.has('hidden')&&!wizard.next.attrs.has('disabled'),'Next starts as the primary');
  assert.ok(!classesOf(wizard.submit).includes('pp-primary')&&wizard.submit.attrs.has('data-preview-action'),'submit starts as a secondary action');
  const singleHtml=renderer.renderPatternDocument(makePreview('op-wizard',{content:{steps:['Only']}})),single=footer(singleHtml);
  assert.ok(!classesOf(single.next).includes('pp-primary')&&single.next.attrs.has('hidden')&&single.next.attrs.has('disabled'),'a one-step wizard hides Next');
  assert.ok(classesOf(single.submit).includes('pp-primary'),'a one-step wizard starts with submit as its primary');
  assert.equal(primaryCount(singleHtml),1,'a one-step wizard has one primary action');
});

const HOSTILE=`"]><script>x</script><img src=x onerror=y>'&`;
test('hostile text in every new sink is escaped and round-trips through data attributes', () => {
  const short=`"><img src=x onerror=y>'&`;
  const labels={...library.PREVIEW_LABELS,cancel:HOSTILE,previous:HOSTILE,results:HOSTILE};
  const rows=[['R-1',HOSTILE,HOSTILE],['R-2','b','constructor'],['R-3','c','__proto__'],['R-4','d','toString']];
  const content={navigation:[HOSTILE,'Two'],navigation_icons:['inbox','reports'],columns:['Ref',HOSTILE,'State'],column_roles:['id','text','status'],rows,
    status_tones:{[HOSTILE]:'danger',Open:'info'},metrics:[{label:'M',value:'1',delta:short,delta_tone:'positive',period:HOSTILE}]};
  const safe=library.escapeText(HOSTILE),badgeOf=(tone,label)=>`<span class="pp-badge" data-tone="${tone}"><span class="pp-badge-dot" aria-hidden="true"></span>${label}</span>`;
  for(const pattern_id of ['op-list','op-split','op-form','op-dashboard','op-files']){
    const html=renderer.renderPatternDocument(makePreview(pattern_id,{labels,content,...(pattern_id==='op-files'?{variant:'grid'}:{})}));
    assert.equal((html.match(/<script/g)||[]).length,1,`${pattern_id}: only the fixed preview script`);
    assert.doesNotMatch(html,/<img/i,`${pattern_id}: no raw image tag`);
    assert.ok(navOf(html).includes(`<span>${safe}</span>`),`${pattern_id}: navigation text escaped`);
    if(pattern_id==='op-list'||pattern_id==='op-split'){
      assert.deepEqual(elements(html,'span').filter(element=>classesOf(element).includes('pp-results')).map(element=>element.attrs.get('data-results-label')),[HOSTILE],'results label round-trips');
      assert.ok(html.includes(`<th scope="col">${safe}</th>`)&&elements(html,'button').some(button=>button.text===HOSTILE&&classesOf(button).includes('pp-ghost')),'column and pager label escaped');
    }
    if(pattern_id==='op-list'){
      assert.ok(html.includes(`<td>${badgeOf('danger',safe)}</td>`),'hostile status label keeps its declared tone and is escaped');
      for(const key of ['constructor','__proto__','toString'])assert.ok(html.includes(`<td>${badgeOf('neutral',key)}</td>`),`prototype key ${key} is not a declared tone`);
    }
    if(pattern_id==='op-split'){
      assert.deepEqual([...html.matchAll(/ data-record-tones="([^"]*)"/g)].map(match=>JSON.parse(decode(match[1]))),[[null,null,'danger'],[null,null,'neutral'],[null,null,'neutral'],[null,null,'neutral']]);
      assert.deepEqual([...html.matchAll(/ data-record-cells="([^"]*)"/g)].map(match=>JSON.parse(decode(match[1]))),rows);
    }
    if(pattern_id==='op-files'){
      // The file grid renders declared status cells with the same escaped badge as tables.
      assert.ok(html.includes(`<dd>${badgeOf('danger',safe)}</dd>`),'grid status label keeps its declared tone and is escaped');
      for(const key of ['constructor','__proto__','toString'])assert.ok(html.includes(`<dd>${badgeOf('neutral',key)}</dd>`),`grid prototype key ${key} is neutral`);
    }
    if(pattern_id==='op-form')assert.ok(html.includes(`>${safe}</button>`),'cancel label escaped');
    if(pattern_id==='op-dashboard')assert.ok(html.includes(`<span class="pp-delta" data-tone="success">${library.escapeText(short)}</span><span>${safe}</span>`),'delta and period escaped');
  }
});

test('the featured pricing plan is chosen by position and carries the single filled action', () => {
  const cards=sections=>[...renderer.renderPatternDocument(makePreview('web-pricing',{variant:'cards',content:{sections}})).matchAll(/<article class="pp-card( pp-featured)?">([\s\S]*?)<\/article>/g)]
    .map(([,featured,body])=>[Boolean(featured),/class="pp-primary"/.test(body)]);
  const plans=['Starter','Team','Scale'].map(title=>({title,body:title+' plan'}));
  assert.deepEqual(cards(plans),[[false,false],[true,true],[false,false]]);
  assert.deepEqual(cards([...plans].reverse()),[[false,false],[true,true],[false,false]],'position, not plan text');
  assert.deepEqual(cards(plans.slice(0,1)),[[true,true]],'a single plan is featured');
});

test('every status tone pair reaches 4.5:1 under the project theme and all shipped themes', () => {
  const themes=[{id:'project',tokens:library.DEFAULT_TOKENS},...library.catalog.themes.map(theme=>library.loadTheme(theme.id))];
  assert.equal(themes.length,7);
  for(const theme of themes)for(const [tone,pair] of Object.entries(CRAFT_STATUS_TONES)){
    const text=tone!=='neutral'&&theme.tokens[tone]?theme.tokens[tone]:pair.text;
    assert.ok(contrastRatio(text,pair.background)>=4.5,`${theme.id}/${tone}: ${contrastRatio(text,pair.background).toFixed(2)}`);
  }
});

// AC-011 polish: optional section bodies, persistent collection toolbars and contextual reference copy.
test('a section body is optional and an omitted body prints no empty paragraph', async () => {
  const schema=JSON.parse(await readFile(new URL('../../_refs/design/visual-library/preview.schema.json',import.meta.url),'utf8'));
  const item=schema.properties.content.properties.sections.items;
  assert.deepEqual(item.required,['title']);
  assert.equal(item.properties.body.minLength,1,'a present body is still non-empty text');
  for(const sections of [[{title:'A',body:''}],[{title:'A',body:null}],[{title:'A',body:5}],[{body:'Only a body'}],[{title:'A',note:'x'}]])
    assert.throws(()=>makePreview('op-dashboard',{content:{sections}}),/sections/,JSON.stringify(sections));
  const sections=[{title:'TITLE_ONLY'},{title:'TITLE_TWO',body:'BODY_TWO'}];
  const cases=[['op-dashboard','overview'],['op-dashboard','activity-rail'],['op-detail','overview'],['op-detail','tabs'],['op-form','sections'],['op-wizard','horizontal'],
    ['op-drawer','sections'],['op-messages','split'],['op-review','stacked'],['op-settings','stacked'],['op-settings','sidebar'],['web-product','feature-led'],['web-service','overview'],
    ['web-editorial','editorial'],['web-pricing','cards'],['web-docs','sidebar'],['web-catalog','grid'],['web-contact','split'],['web-faq','grouped']];
  for(const [id,variant] of cases){
    const content={sections,...(id==='op-settings'?{field_groups:[[0,1],[2,3]]}:{})};
    const html=renderer.renderPatternDocument(makePreview(id,{variant,content}));
    assert.match(html,/TITLE_ONLY<\/(?:h3|h4|summary)>/,`${id}/${variant}: title-only section renders its heading`);
    assert.doesNotMatch(html,/TITLE_ONLY<\/(?:h3|h4|summary)><p>/,`${id}/${variant}: no paragraph under a title-only heading`);
    assert.match(html,/TITLE_TWO<\/(?:h3|h4|summary)><p>BODY_TWO<\/p>/,`${id}/${variant}: a supplied body still renders`);
    assert.doesNotMatch(html,/<p><\/p>|undefined/,`${id}/${variant}: no empty paragraph or missing value`);
  }
});

/** Rendered markup without the fixed stylesheet and script, whose source text names the same attributes. */
const markupOf=html=>html.replace(/<style>[\s\S]*?<\/style>|<script>[\s\S]*?<\/script>/g,'');
const TAG=/<(\/?)([a-zA-Z][a-zA-Z0-9-]*)([^>]*)>/g;
/** Strict balance: every closing tag closes the innermost open element; void and self-closing tags are skipped. */
function balanced(html){
  const stack=[];
  for(const [,closing,tag,attrs] of html.matchAll(TAG)){
    const name=tag.toLowerCase();
    if(closing){if(stack.pop()!==name)return false;continue;}
    if(!VOID_TAGS.has(name)&&!attrs.endsWith('/'))stack.push(name);
  }
  return stack.length===0;
}
/** Outer markup of the element whose opening tag starts at `start`, closed by the matching same-name tag. */
function outerAt(html,start){
  const name=html.slice(start+1).match(/^[a-zA-Z][a-zA-Z0-9-]*/)[0].toLowerCase();
  let depth=0;
  for(const match of html.slice(start).matchAll(TAG)){
    if(match[2].toLowerCase()!==name||(!match[1]&&match[3].endsWith('/')))continue;
    depth+=match[1]?-1:1;
    if(depth===0)return html.slice(start,start+match.index+match[0].length);
  }
  return html.slice(start);
}
/** For each element carrying the `marker` attribute, whether an element carrying `ancestor` encloses it. Throws on unbalanced markup. */
function nestedIn(html,marker,ancestor){
  const has=(attrs,name)=>new RegExp(`\\s${name}(?:[\\s=]|$)`).test(attrs);
  const stack=[],found=[];
  for(const [,closing,tag,attrs] of markupOf(html).matchAll(TAG)){
    const name=tag.toLowerCase();
    if(closing){assert.equal(stack.pop()?.tag,name,`</${name}> closes the innermost open element`);continue;}
    if(VOID_TAGS.has(name)||attrs.endsWith('/'))continue;
    if(has(attrs,marker))found.push(stack.some(item=>item.ancestor));
    stack.push({tag:name,ancestor:has(attrs,ancestor)});
  }
  return found;
}
const openTags=(html,attribute)=>[...html.matchAll(new RegExp(`<[a-z]+\\s[^>]*?\\b${attribute}\\b[^>]*>`,'g'))].map(match=>match[0]);
const hiddenTag=tag=>/\shidden(?:[\s>=]|$)/.test(tag);
test('collection states keep the search toolbar; only an unavailable role hides it', async () => {
  for(const entry of library.catalog.patterns){
    const pattern=library.loadPattern(entry.id);
    for(const {id:variant} of pattern.variants)for(const state of pattern.states){
      const html=markupOf(renderer.renderPatternDocument(makePreview(entry.id,{variant,state}))),where=`${entry.id}/${variant}/${state}`;
      const main=html.indexOf('<div class="pp-main');
      assert.ok(main>=0&&balanced(outerAt(html,main)),`${where}: the main region is balanced`);
      const regions=[...html.matchAll(/<div data-preview-data[\s>]/g)].map(match=>outerAt(html,match.index));
      assert.ok(regions.length>0&&regions.every(balanced),`${where}: every data region is balanced`);
      assert.ok(openTags(html,'data-preview-data').every(tag=>hiddenTag(tag)===(state!=='data')),`${where}: data regions show only with data`);
      const toolbars=openTags(html,'data-preview-toolbar');
      if(!html.includes('data-preview-search')){
        assert.equal(toolbars.length,0,`${where}: no toolbar without search`);
        assert.equal(regions.length,1,`${where}: one data region`);
        continue;
      }
      assert.equal(toolbars.length,1,`${where}: one toolbar`);
      assert.equal(hiddenTag(toolbars[0]),state==='permission-denied',`${where}: toolbar ${state==='permission-denied'?'hidden':'visible'}`);
      assert.deepEqual(nestedIn(html,'data-preview-toolbar','data-preview-data'),[false],`${where}: toolbar sits outside the data regions`);
      if(state!=='data'){
        const panel=openTags(html,'data-state-panel').find(tag=>tag.includes(`data-state-panel="${state}"`));
        assert.ok(panel&&!hiddenTag(panel),`${where}: state panel visible`);
        const toolbarAt=html.indexOf(toolbars[0]),panelAt=html.indexOf(panel);
        assert.ok(toolbarAt>=0&&panelAt>=0&&toolbarAt<panelAt,`${where}: toolbar precedes the state panel`);
      }
    }
  }
  // The data state keeps its order: summary metrics, then search, then the table.
  const summary=markupOf(renderer.renderPatternDocument(makePreview('op-list',{variant:'summary'}))),main=summary.indexOf('class="pp-main');
  const [metricsAt,toolbarAt,tableAt]=['class="pp-metrics"','data-preview-toolbar','<table'].map(marker=>summary.indexOf(marker,main));
  assert.ok(main>=0&&metricsAt>=0&&toolbarAt>=0&&tableAt>=0,'op-list summary: metrics, search and table all render');
  assert.ok(metricsAt<toolbarAt&&toolbarAt<tableAt,'op-list summary: metrics, search, table');
  const source=await readFile(new URL('../../_refs/design/visual-library/interaction.mjs',import.meta.url),'utf8');
  assert.match(source,/querySelectorAll\("\[data-preview-data\]"\)[^;]*hidden=value!=="data"/,'every data region follows the state');
  assert.match(source,/querySelectorAll\("\[data-preview-toolbar\]"\)[^;]*hidden=value==="permission-denied"/,'only an unavailable role hides the toolbar');
});

test('reference screens carry contextual copy, one matching primary action and no filler subtitles', () => {
  const primaries=html=>elements(html,'button').filter(button=>classesOf(button).includes('pp-primary')).map(button=>button.text);
  const heading=html=>html.match(/<header class="pp-heading"><div><h2>([^<]*)<\/h2><p[^>]*>([^<]*)<\/p>/).slice(1).map(decode);
  // The shared subtitle states what the default rows hold.
  const {rows,subtitle}=library.DEFAULT_CONTENT,count=status=>rows.filter(row=>row[3]===status).length;
  assert.equal(subtitle,`${rows.length} active requests across ${new Set(rows.map(row=>row[2])).size} teams: ${count('Open')} open, ${count('In review')} in review, ${count('Pending')} pending.`);
  const formPreview=makePreview('op-form',{variant:'sections'}),form=renderer.renderPatternDocument(formPreview);
  assert.deepEqual(primaries(form),['Save changes']);
  assert.notDeepEqual(heading(form),[library.DEFAULT_CONTENT.title,subtitle],'op-form does not reuse the list heading');
  // Identity fields sit under the bare heading; assignment fields under the single help line.
  const formSections=[...form.matchAll(/<section class="pp-card pp-stack"><h3>([^<]*)<\/h3>(?:<p>([^<]*)<\/p>)?<div class="pp-fields">([\s\S]*?)<\/div><\/section>/g)]
    .map(([,title,help,fields])=>({title:decode(title),help:help!==undefined,fields:[...fields.matchAll(/<label>([^<]*)<input/g)].map(match=>decode(match[1]))}));
  assert.deepEqual(formSections.map(({help,fields})=>[help,fields]),[[false,['Reference','Subject']],[true,['Team','Status']]],'op-form field grouping and help line');
  const wizardPreview=makePreview('op-wizard'),wizard=renderer.renderPatternDocument(wizardPreview);
  assert.deepEqual(heading(wizard),heading(form),'op-wizard shares the form job and heading');
  assert.equal(elements(wizard,'button').find(button=>button.attrs.has('data-step-submit'))?.text,'Save changes','op-wizard submits the same job');
  assert.ok(wizardPreview.content.sections.every(section=>section.body),'op-wizard notes stand alone, so each carries record content');
  for(const {title} of [...formPreview.content.sections,...wizardPreview.content.sections])assert.doesNotMatch(title,/activity/i,`form section "${title}" holds fields, not activity`);
  const detail=makePreview('op-detail'),detailHtml=renderer.renderPatternDocument(detail);
  assert.deepEqual(primaries(detailHtml),['Start review']);
  assert.match(heading(detailHtml)[0],new RegExp(rows[0][0]),'op-detail names its record');
  for(const metric of detail.content.metrics)assert.ok(/^\d+(?:\.\d+)? (?:h|days?)$/.test(metric.value)&&metric.period,`op-detail metric ${metric.label} carries a unit and a period`);
  const dashboard=makePreview('op-dashboard'),dashboardHtml=renderer.renderPatternDocument(dashboard);
  assert.deepEqual(primaries(dashboardHtml),['Assign requests']);
  assert.match(heading(dashboardHtml)[1],/compared with/,'op-dashboard states its period and baseline');
  assert.ok(dashboard.content.metrics.every(metric=>metric.delta&&metric.delta_tone&&metric.period),'op-dashboard metrics carry delta, valence and period');
  for(const {title,body} of dashboard.content.sections){
    assert.ok(!['Queue health','Team handoffs','Review cadence'].includes(title),`op-dashboard section "${title}" is not the old filler`);
    assert.ok(/\bREQ-\d+/.test(body)&&/\blead\b/.test(body),`op-dashboard section "${title}" names records and an owner role`);
  }
  for(const html of [form,detailHtml,dashboardHtml])assert.equal(primaryCount(html),1,'one primary action per screen');
});

test('shown metrics agree with the rows and subtitle on the same screen', () => {
  const {rows,metrics}=library.DEFAULT_CONTENT;
  const STATUS_METRICS={'Open requests':'Open','Requests in review':'In review','Pending requests':'Pending'};
  assert.deepEqual(metrics.map(metric=>metric.label),Object.keys(STATUS_METRICS));
  assert.ok(metrics.every(metric=>metric.delta&&metric.delta_tone&&metric.period),'default metrics state their change and baseline');
  const tiles=html=>Object.fromEntries([...html.matchAll(/<small>([^<]*)<\/small><strong>([^<]*)<\/strong>/g)].map(([,label,value])=>[decode(label),decode(value)]));
  const statuses=html=>[...html.matchAll(/<tr data-search-row>([\s\S]*?)<\/tr>/g)].map(([,row])=>decode([...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)][3][1].replace(/<[^>]+>/g,'')));
  for(const [id,variant] of [['op-list','summary'],['web-product','feature-led']]){
    const html=renderer.renderPatternDocument(makePreview(id,{variant})),shown=statuses(html),values=tiles(html);
    assert.equal(shown.length,rows.length,`${id}: every default row renders`);
    for(const [label,status] of Object.entries(STATUS_METRICS))assert.equal(values[label],String(shown.filter(value=>value===status).length),`${id}: ${label} counts the rows on screen`);
  }
  const summary=renderer.renderPatternDocument(makePreview('op-list',{variant:'summary'})),values=tiles(summary);
  const [,active,,open,review,pending]=summary.match(/<p data-preview-subtitle>(\d+) active requests across (\d+) teams: (\d+) open, (\d+) in review, (\d+) pending\.<\/p>/)??[];
  assert.deepEqual([open,review,pending],[values['Open requests'],values['Requests in review'],values['Pending requests']],'op-list summary: subtitle and tiles agree');
  assert.equal(Number(active),statuses(summary).length,'op-list summary: subtitle counts the rows');
  const dashboard=renderer.renderPatternDocument(makePreview('op-dashboard'));
  assert.equal(tiles(dashboard)['Active requests'],String(statuses(dashboard).length),'op-dashboard: active requests match its rows');
});

test('the page subtitle shows only in states where it stays true', async () => {
  for(const entry of library.catalog.patterns.filter(item=>item.id.startsWith('op-'))){
    const pattern=library.loadPattern(entry.id);
    for(const {id:variant} of pattern.variants)for(const state of pattern.states){
      const tags=openTags(markupOf(renderer.renderPatternDocument(makePreview(entry.id,{variant,state}))),'data-preview-subtitle'),where=`${entry.id}/${variant}/${state}`;
      assert.equal(tags.length,1,`${where}: one subtitle element`);
      assert.equal(hiddenTag(tags[0]),!['data','no-results'].includes(state),`${where}: subtitle ${['data','no-results'].includes(state)?'shown':'hidden'}`);
    }
  }
  assert.equal(openTags(renderer.renderPatternDocument(makePreview('web-product',{state:'empty'})),'data-preview-subtitle').length,0,'website copy stays inside its data region');
  const source=await readFile(new URL('../../_refs/design/visual-library/interaction.mjs',import.meta.url),'utf8');
  assert.match(source,/querySelectorAll\("\[data-preview-subtitle\]"\)[^;]*hidden=value!=="data"&&value!=="no-results"/,'local state changes apply the same rule');
});

test('a legacy screen can mark its own navigation item current without reordering the app navigation', () => {
  const current = (html) => (html.match(/<li aria-current="page">.{0,300}/) || [''])[0];
  const marked = renderer.renderPatternDocument(makePreview('op-list', { content: { navigation: ['Alpha', 'Beta', 'Gamma'], navigation_current: 1 } }));
  assert.ok(current(marked).includes('Beta'));
  assert.equal((marked.match(/aria-current="page"/g) || []).length, 1);
  assert.ok(current(renderer.renderPatternDocument(makePreview('op-list', { content: { navigation: ['Alpha', 'Beta'] } }))).includes('Alpha'), 'the first item stays the default');
  for (const bad of [2, -1, 1.5, '1']) assert.throws(() => makePreview('op-list', { content: { navigation: ['A', 'B'], navigation_current: bad } }), /navigation_current/);
});
