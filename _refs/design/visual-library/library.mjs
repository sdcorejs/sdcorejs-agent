import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { THEME_DIRECTIONS, THEME_MODES, upgradeTheme, validateTheme } from './tokens.mjs';

const root = new URL('./', import.meta.url);
const json = (path) => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
export const catalog = json('catalog.json');
const provenance = json('sources.json');
const samples = json('sample-content.json');
const object = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = (v) => typeof v === 'string' && v.trim().length > 0 && v.length <= 1000;
const only = (v, keys) => Object.keys(v).every(k => keys.includes(k));
export const escapeText = (v) => String(v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const deepFreeze = (v) => { if (v && typeof v === 'object' && !Object.isFrozen(v)) { Object.freeze(v); for (const k of Object.keys(v)) deepFreeze(v[k]); } return v; };
export const DEFAULT_TOKENS = Object.freeze({ bg:'#f3f5f8', surface:'#ffffff', text:'#17283b', muted:'#506176', border:'#7c8b9d', accent:'#2457a7', accent_text:'#ffffff', soft:'#e8eff9', font:'sans' });
// Optional status roles. They never enter DEFAULT_TOKENS: without them the
// renderer uses its self-contained status tone pairs.
const STATUS_TOKEN_ROLES = Object.freeze(['success','warning','danger','info']);
const TOKEN_ROLES = Object.freeze([...Object.keys(DEFAULT_TOKENS), ...STATUS_TOKEN_ROLES]);
const COLUMN_ROLES = Object.freeze(['id','text','number','date','status','person']);
const STATUS_TONES = Object.freeze(['neutral','info','success','warning','danger']);
const NAVIGATION_ICONS = Object.freeze(['inbox','overview','people','reports','settings','files','messages','calendar','catalog','docs']);
const DELTA_TONES = Object.freeze(['positive','negative','neutral']);
const METRIC_KEYS = Object.freeze(['label','value','delta','delta_tone','period']);
// Optional labels are filled in English only when no labels bundle is supplied.
// A bundle without one of these keys makes the renderer omit the dependent element.
export const OPTIONAL_PREVIEW_LABELS = Object.freeze({ cancel:'Cancel', previous:'Previous', results:'Results' });
export const PREVIEW_LABELS = Object.freeze({ viewport:'Viewport', desktop:'Desktop', tablet:'Tablet', mobile:'Mobile', state:'State', data:'Content', loading:'Loading', empty:'Empty', 'no-results':'No results', error:'Error', 'permission-denied':'Unavailable', sample:'Illustrative preview · local actions only', search:'Search records', action:'View record', back:'Back', next:'Next', close:'Close preview', retry:'Try again', status:'Local preview updated. No data was saved.', details:'Record details', summary:'Overview', activity:'Activity', choose:'Select', section:'Section', sample_value:'Sample value', sample_price:'Price to confirm', sample_plan:'Plan', sample_term:'Terms to confirm', sample_step:'Step', sample_body:'Replace this sample content with the approved brief.', state_loading:'Loading the requested information.', state_empty:'No records yet. Add approved content to continue.', state_no_results:'No matching records. Adjust your search.', state_error:'The information could not be loaded. Try again.', state_permission_denied:'This information is unavailable for this role.' });
export const DEFAULT_HIERARCHY = Object.freeze({nodes:[{id:'requests',label:'Requests',parent_id:null},{id:'account',label:'Account',parent_id:'requests'},{id:'access',label:'Account access',parent_id:'account'},{id:'documents',label:'Document review',parent_id:'requests'},{id:'workspace',label:'Workspace setup',parent_id:'requests'}],columns:[{id:'select',label:'Select'}],selected:[]});
// The subtitle and metrics state what the default rows hold (6 active, 3 open, 2 in review, 1 pending);
// change them together with the rows.
export const DEFAULT_CONTENT = Object.freeze({hierarchy:DEFAULT_HIERARCHY, brand:'Casework', title:'Service requests', subtitle:'6 active requests across 4 teams: 3 open, 2 in review, 1 pending.', primary_action:'New request', navigation:['Requests','Overview','Reports'], columns:['Reference','Subject','Team','Status'], rows:[['REQ-104','Account access','Operations','Open'],['REQ-105','Document review','Support','In review'],['REQ-106','Workspace setup','Operations','Pending'],['REQ-107','Equipment request','People','Open'],['REQ-108','Vendor onboarding','Finance','In review'],['REQ-109','Policy clarification','People','Open']], fields:['Reference','Subject','Team','Status'], tabs:['Overview','Related records','Activity'], steps:['Information','Review','Confirm'], sections:[{title:'Request overview',body:'Keep the request, its owner and the next action together.'},{title:'Related information',body:'Supporting records stay with the work they belong to.'},{title:'Recent activity',body:'Review the context before handing the request to the next team.'}], metrics:[{label:'Open requests',value:'3',delta:'+1',delta_tone:'negative',period:'vs yesterday'},{label:'Requests in review',value:'2',delta:'+1',delta_tone:'neutral',period:'vs yesterday'},{label:'Pending requests',value:'1',delta:'-1',delta_tone:'positive',period:'vs yesterday'}] });
// Teaching copy for a fictional product, replaced by the consuming brief.
// Website previews should not inherit an operational screen's page title or CTA.
export const DEFAULT_WEBSITE_CONTENT = Object.freeze({
  title:'Good work starts with a clear workspace.',
  subtitle:'Bring requests, context and next steps into one considered workspace. Less chasing updates. More moving forward.',
  primary_action:'Explore the workspace',
  navigation:['Product','How it works','Plans'],
  // The hero window is a snapshot beside the same default rows: plain counts that match them, no change line.
  metrics:[{label:'Open requests',value:'3'},{label:'Requests in review',value:'2'},{label:'Pending requests',value:'1'}],
  sections:[
    {title:'Find the work that matters.',body:'A focused queue gives each request a place and each team a clear next step.'},
    {title:'Keep the whole story close.',body:'Move from an overview to the details without losing the thread of your work.'},
    {title:'Make the next handoff clearer.',body:'Keep ownership and supporting information together as work moves between teams.'},
  ],
});

// Semantic annotations live beside, not inside, each content layer. Each one
// describes arrays of the same layer: column_roles and status_tones -> columns
// and rows, navigation_icons -> navigation. It is inherited only when every
// described array comes from that one layer and the input overrides none of
// them (nor the annotation itself).
const ANNOTATED_ARRAYS = deepFreeze({ column_roles:['columns','rows'], navigation_icons:['navigation'], status_tones:['columns','rows'] });
const BASE_ANNOTATIONS = deepFreeze({
  column_roles:['id','text','text','status'],
  navigation_icons:['inbox','overview','reports'],
  status_tones:{'Open':'info','In review':'warning','Pending':'neutral'},
});
const WEBSITE_ANNOTATIONS = deepFreeze({});
const SAMPLE_ANNOTATIONS = deepFreeze({
  'op-dashboard':{navigation_icons:['overview','inbox','reports']},
  'op-files':{column_roles:['text','text','person','date']},
});

function inheritedAnnotations(patternId, override) {
  const layers=[[DEFAULT_CONTENT,BASE_ANNOTATIONS]];
  if(patternId.startsWith('web-'))layers.push([DEFAULT_WEBSITE_CONTENT,WEBSITE_ANNOTATIONS]);
  layers.push([samples[patternId]??{},SAMPLE_ANNOTATIONS[patternId]??{}]);
  const inherited={};
  for(const [key,sources] of Object.entries(ANNOTATED_ARRAYS)){
    if(object(override)&&[key,...sources].some(name=>Object.hasOwn(override,name)))continue;
    const owners=sources.map(source=>layers.findLast(([content])=>Object.hasOwn(content,source)));
    const owner=owners[0];
    if(owner&&owners.every(item=>item===owner)&&owner[1][key]!==undefined)inherited[key]=structuredClone(owner[1][key]);
  }
  return inherited;
}

export function loadPattern(id) {
  const entry = catalog.patterns.find(p => p.id === id);
  if (!entry || entry.path !== `patterns/${id}.json` || !/^(op|web)-[a-z-]+$/.test(id)) throw new TypeError('Unknown pattern');
  return json(entry.path);
}

export function loadTheme(id) {
  if (id === 'project') return {id, tokens:{...DEFAULT_TOKENS}, source_refs:[]};
  const entry = catalog.themes.find(t => t.id === id);
  if (!entry || entry.path !== `themes/${id}.json` || !/^[a-z-]+$/.test(id)) throw new TypeError('Unknown theme');
  return json(entry.path);
}

// Content hash memoized on a stat fingerprint (path, size, mtime) so repeated calls in one
// render do not re-read every file; any edit changes the fingerprint and forces a re-hash.
let revisionCache = null;
export function libraryRevision() {
  const files = [];
  function visit(url, prefix='') {
    for (const name of readdirSync(url).sort()) {
      // Derived PNGs/index bind their source revision separately; including the
      // capture index here would make its own revision self-referential.
      if(prefix===''&&name==='thumbnails')continue;
      const file = new URL(name, url); const relative = prefix + name; const stat = statSync(file);
      if (stat.isDirectory()) visit(new URL(name+'/', url), relative+'/');
      else if (/\.(?:json|mjs|css|txt)$/.test(name)) files.push({ file, relative, stamp: relative+'\0'+stat.size+'\0'+stat.mtimeMs });
    }
  }
  visit(root);
  const fingerprint = files.map(f => f.stamp).join('\n');
  if (revisionCache?.fingerprint === fingerprint) return revisionCache.revision;
  const hash = createHash('sha256');
  for (const { file, relative } of files) hash.update(relative+'\0').update(readFileSync(file)).update('\0');
  revisionCache = { fingerprint, revision: 'sha256:'+hash.digest('hex') };
  return revisionCache.revision;
}

export function validateTokens(tokens) {
  if (!object(tokens) || !only(tokens,TOKEN_ROLES)) return ['Unknown token role'];
  return Object.entries(tokens).flatMap(([key,value]) => key === 'font'
    ? ['sans','serif','mono'].includes(value) ? [] : ['Invalid font token']
    : typeof value === 'string' && /^#[a-fA-F0-9]{6}$/.test(value) ? [] : [`Invalid token ${key}`]);
}

export function validateHierarchy(hierarchy) {
  if (!object(hierarchy) || !only(hierarchy,['nodes','columns','selected'])) return ['Invalid hierarchy shape'];
  const {nodes,columns,selected}=hierarchy;
  const id=value=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(value);
  if(!Array.isArray(nodes)||!nodes.length||nodes.length>64||nodes.some(n=>!object(n)||!only(n,['id','label','parent_id'])||!id(n.id)||!text(n.label)||(n.parent_id!==null&&!id(n.parent_id))))return ['Invalid hierarchy nodes'];
  if(!Array.isArray(columns)||!columns.length||columns.length>8||columns.some(c=>!object(c)||!only(c,['id','label'])||!id(c.id)||!text(c.label)))return ['Invalid hierarchy columns'];
  const byId=new Map(nodes.map(n=>[n.id,n])),columnIds=new Set(columns.map(c=>c.id)),parents=new Set(nodes.map(n=>n.parent_id).filter(Boolean));
  if(byId.size!==nodes.length||columnIds.size!==columns.length)return ['Duplicate hierarchy identity'];
  for(const node of nodes){
    const seen=new Set();let current=node;
    while(current){
      if(seen.has(current.id)||seen.size>=6)return ['Hierarchy cycle or depth exceeds six levels'];
      seen.add(current.id);
      if(current.parent_id!==null&&!byId.has(current.parent_id))return ['Dangling hierarchy parent'];
      current=current.parent_id===null?null:byId.get(current.parent_id);
    }
  }
  if(!Array.isArray(selected)||selected.length>512||selected.some(s=>!object(s)||!only(s,['node_id','column_id'])||!byId.has(s.node_id)||parents.has(s.node_id)||!columnIds.has(s.column_id)))return ['Invalid hierarchy leaf selection'];
  if(new Set(selected.map(s=>JSON.stringify([s.node_id,s.column_id]))).size!==selected.length)return ['Duplicate hierarchy selection'];
  return [];
}

export function validatePatternPreview(preview) {
  const errors=[];
  if (!object(preview) || !only(preview,['kind','pattern_id','variant','theme_id','tokens','token_refs','content','state','viewport','shell','locale','labels','library_revision','caption'])) return ['Unknown pattern preview properties'];
  if (preview.kind !== 'pattern') errors.push('Invalid pattern kind');
  let pattern; try { pattern=loadPattern(preview.pattern_id); } catch { errors.push('Unknown pattern'); }
  if (pattern && !pattern.variants.some(v=>v.id===preview.variant)) errors.push('Unknown pattern variant');
  try { loadTheme(preview.theme_id); } catch { errors.push('Unknown theme'); }
  if (preview.library_revision !== libraryRevision()) errors.push('Stale library revision');
  errors.push(...validateTokens(preview.tokens));
  if (!Array.isArray(preview.token_refs) || preview.token_refs.length>16 || !preview.token_refs.every(text)) errors.push('Invalid token references');
  if (pattern && !pattern.states.includes(preview.state)) errors.push('Invalid preview state');
  if (!['desktop','tablet','mobile'].includes(preview.viewport)) errors.push('Invalid preview viewport');
  if (typeof preview.shell !== 'boolean') errors.push('Invalid shell');
  if (!/^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/.test(preview.locale??'')) errors.push('Invalid locale');
  if (!object(preview.labels) || !only(preview.labels,[...Object.keys(PREVIEW_LABELS),...Object.keys(OPTIONAL_PREVIEW_LABELS)]) || Object.keys(PREVIEW_LABELS).some(k=>!text(preview.labels[k]))) errors.push('Complete preview labels required');
  else if (Object.keys(OPTIONAL_PREVIEW_LABELS).some(k=>preview.labels[k]!==undefined&&!text(preview.labels[k]))) errors.push('Invalid optional preview label');
  const c=preview.content;
  if (!object(c) || !only(c,[...Object.keys(DEFAULT_CONTENT),'groups','field_groups',...Object.keys(ANNOTATED_ARRAYS)])) return [...errors,'Invalid preview content'];
  if (c.groups !== undefined || preview.pattern_id === 'op-board') {
    if (!Array.isArray(c.groups) || c.groups.length > 6 || (preview.pattern_id === 'op-board' && !c.groups.length) || c.groups.some(group=>
      !object(group) || !only(group,['title','items']) || !text(group.title) || !Array.isArray(group.items) || group.items.length > 24 || group.items.some(item=>
        !object(item) || !only(item,['title','body']) || !text(item.title) || !text(item.body)))) errors.push('Invalid content groups');
  }
  if (c.field_groups !== undefined || preview.pattern_id === 'op-settings') {
    const groups=c.field_groups;
    if (!Array.isArray(c.fields) || !Array.isArray(c.sections) || !Array.isArray(groups) || groups.length!==c.sections.length ||
      groups.some(group=>!Array.isArray(group) || group.some(index=>!Number.isInteger(index) || index<0 || index>=c.fields.length)) ||
      groups.flat().length!==c.fields.length || new Set(groups.flat()).size!==c.fields.length) errors.push('Invalid content field_groups');
  }
  errors.push(...validateHierarchy(c.hierarchy));
  for (const key of ['brand','title','subtitle','primary_action']) if (!text(c[key])) errors.push(`Invalid content ${key}`);
  for (const key of ['navigation','columns','fields','tabs','steps']) if (!Array.isArray(c[key]) || c[key].length<1 || c[key].length>8 || !c[key].every(text)) errors.push(`Invalid content ${key}`);
  if (!Array.isArray(c.rows) || c.rows.length>24 || c.rows.some(row=>!Array.isArray(row)||row.length!==c.columns?.length||!row.every(text))) errors.push('Invalid content rows');
  // Allowed keys are separate from the required [title] / [label, value] keys. A section body is
  // optional text; metric extras are bounded below.
  for (const [key,allowed,required,optional] of [['sections',['title','body'],['title'],['body']],['metrics',METRIC_KEYS,['label','value'],[]]]) {
    if (!Array.isArray(c[key])||c[key].length<1||c[key].length>6||c[key].some(row=>!object(row)||!only(row,allowed)||required.some(k=>!text(row[k]))||optional.some(k=>row[k]!==undefined&&!text(row[k])))) errors.push(`Invalid content ${key}`);
  }
  if (Array.isArray(c.metrics) && c.metrics.some(m=>object(m)&&(
    (m.delta!==undefined&&(!text(m.delta)||m.delta.length>40)) ||
    (m.delta_tone!==undefined&&(m.delta===undefined||!DELTA_TONES.includes(m.delta_tone))) ||
    (m.period!==undefined&&(!text(m.period)||m.period.length>120))))) errors.push('Invalid content metrics delta, delta_tone or period');
  if (c.column_roles!==undefined && (!Array.isArray(c.column_roles) || !Array.isArray(c.columns) || c.column_roles.length!==c.columns.length || !c.column_roles.every(role=>COLUMN_ROLES.includes(role)))) errors.push('Invalid content column_roles');
  if (c.navigation_icons!==undefined && (!Array.isArray(c.navigation_icons) || !Array.isArray(c.navigation) || c.navigation_icons.length!==c.navigation.length || !c.navigation_icons.every(name=>NAVIGATION_ICONS.includes(name)))) errors.push('Invalid content navigation_icons');
  if (c.status_tones!==undefined && (!object(c.status_tones) || Object.keys(c.status_tones).length>12 || Object.entries(c.status_tones).some(([label,tone])=>!text(label)||!STATUS_TONES.includes(tone)))) errors.push('Invalid content status_tones');
  if (preview.caption!==undefined && !text(preview.caption)) errors.push('Invalid caption');
  if (JSON.stringify(preview).length>48000) errors.push('Preview content exceeds bounds');
  return errors;
}

export function createPatternPreview(input) {
  if (!object(input) || !only(input,['pattern_id','variant','theme_id','tokens','token_refs','content','state','viewport','shell','locale','labels','caption'])) throw new TypeError('Invalid pattern input');
  const pattern=loadPattern(input.pattern_id); const locale=input.locale??'en';
  if (pattern.id==='op-settings' && (input.content?.fields!==undefined || input.content?.sections!==undefined) && input.content?.field_groups===undefined) throw new TypeError('Custom settings fields or sections require explicit field_groups');
  if (!/^en(?:-|$)/i.test(locale) && (!input.labels || !object(input.content) || Object.keys(DEFAULT_CONTENT).some(key=>!(key in input.content)))) throw new TypeError('Localized preview requires a complete labels bundle and localized content');
  if (!/^en(?:-|$)/i.test(locale) && pattern.id==='op-board' && !input.content.groups) throw new TypeError('Localized board requires explicit localized groups');
  const defaults={...structuredClone(DEFAULT_CONTENT),...(pattern.id.startsWith('web-')?structuredClone(DEFAULT_WEBSITE_CONTENT):{}),...structuredClone(samples[pattern.id]??{})};
  const annotations=inheritedAnnotations(pattern.id,input.content);
  const preview={kind:'pattern',pattern_id:pattern.id,variant:input.variant??pattern.variants[0].id,theme_id:input.theme_id??'project',tokens:input.tokens??{},token_refs:input.token_refs??[],content:{...defaults,...annotations,...input.content},state:input.state??'data',viewport:input.viewport??'desktop',shell:input.shell??pattern.id.startsWith('op-'),locale,labels:input.labels??{...PREVIEW_LABELS,...OPTIONAL_PREVIEW_LABELS},library_revision:libraryRevision(),...(input.caption===undefined?{}:{caption:input.caption})};
  const errors=validatePatternPreview(preview); if(errors.length)throw new TypeError(errors.join('; '));
  return preview;
}

export function validateLibrary() {
  const errors=[]; const sources=new Map(provenance.sources.map(s=>[s.id,s]));
  if (sources.size!==provenance.sources.length) errors.push('Duplicate source id');
  for (const source of sources.values()) {
    if (!/^[a-f0-9]{40}$/.test(source.revision)||!/^[a-f0-9]{64}$/.test(source.sha256)) errors.push(`Invalid source hash: ${source.id}`);
    if (source.url!==`https://github.com/${source.repository}/blob/${source.revision}/${source.path}`) errors.push(`Source URL mismatch: ${source.id}`);
    if (!/^licenses\/[a-z]+(?:-[a-z]+)*\.txt$/.test(source.license_path)) errors.push(`Invalid license path: ${source.id}`);
    else try { if(readFileSync(new URL(source.license_path,root),'utf8').length<500)errors.push(`License incomplete: ${source.id}`); }catch{errors.push(`Missing license: ${source.id}`);}
  }
  const seen=new Set();
  for (const entry of [...catalog.patterns,...catalog.themes]) {
    if(seen.has(entry.id))errors.push(`Duplicate catalog id: ${entry.id}`);seen.add(entry.id);
    try {
      const record=entry.path.startsWith('patterns/')?loadPattern(entry.id):loadTheme(entry.id);
      if (!record.source_refs?.length||record.source_refs.some(id=>!sources.has(id))) errors.push(`Unresolved source: ${entry.id}`);
      if (record.variants && (!text(record.applicability)||!text(record.avoid_when)||!record.variants.length||new Set(record.variants.map(v=>v.id)).size!==record.variants.length)) errors.push(`Invalid pattern: ${entry.id}`);
      if (record.tokens) errors.push(...validateTokens(record.tokens));
    }catch(e){errors.push(e.message);}
  }
  return errors;
}

// ---------------------------------------------------------------- template catalog v2 (PC-002, PC-004, PC-005)
// Patterns, theme v1 and every function above keep their behaviour. Fragments
// under catalog/ are read lazily, only when loadCatalogV2 runs.

export const TEMPLATE_PROFILES = deepFreeze(['ops', 'dashboard', 'web']);
export const PROFILE_SURFACES = deepFreeze({ ops: ['enterprise-portal', 'mobile-web'], dashboard: ['dashboard'], web: ['public-website', 'landing-page'] });
export const DEFAULT_THEME_BY_PROFILE = deepFreeze({ ops: 'enterprise', dashboard: 'data-dense', web: 'modern-saas' });
export const DOMAINS = deepFreeze(['generic', 'crm', 'erp', 'hrm', 'sales', 'inventory']);
export const JOBS = deepFreeze([
  'browse-records', 'browse-hierarchy', 'process-queue', 'inspect-record', 'edit-record', 'complete-steps', 'select-hierarchy',
  'promote-product', 'promote-service', 'compare-plans', 'present-work', 'monitor-overview', 'track-work', 'configure-preferences',
  'browse-files', 'read-conversation', 'review-content', 'read-documentation', 'browse-catalog', 'contact-team', 'find-answers',
  'approve-requests', 'follow-workflow', 'manage-tasks', 'schedule-work', 'review-notifications', 'audit-changes', 'manage-access',
  'plan-board', 'monitor-kpis', 'analyze-trends', 'investigate-anomalies', 'convert-visitors', 'capture-leads', 'sell-products', 'show-work',
]);
export const LAYOUT_FAMILIES = deepFreeze([
  'list', 'split', 'detail', 'form', 'wizard', 'drawer', 'tree', 'board', 'calendar', 'timeline', 'inbox', 'matrix', 'settings',
  'files', 'conversation', 'review', 'dash-grid', 'dash-narrative', 'dash-monitor', 'web-long', 'web-short', 'web-catalog', 'web-docs', 'web-form',
]);
export const LEGACY_LAYOUT_FAMILY = deepFreeze({
  'op-list': 'list', 'op-tree': 'tree', 'op-split': 'split', 'op-detail': 'detail', 'op-form': 'form', 'op-wizard': 'wizard',
  'op-drawer': 'drawer', 'op-hierarchy': 'tree', 'op-dashboard': 'dash-grid', 'op-board': 'board', 'op-settings': 'settings',
  'op-files': 'files', 'op-messages': 'conversation', 'op-review': 'review', 'web-product': 'web-long', 'web-service': 'web-long',
  'web-pricing': 'web-short', 'web-editorial': 'web-docs', 'web-docs': 'web-docs', 'web-catalog': 'web-catalog', 'web-contact': 'web-form', 'web-faq': 'web-short',
});
export const BASE_STATES = deepFreeze(['data', 'loading', 'empty', 'no-results', 'error', 'permission-denied']);
export const MODIFIER_STATES = deepFreeze(['validation', 'saving', 'read-only', 'conflict', 'stale', 'bulk-select']);
export const SLOT_TYPES = deepFreeze(['text', 'list', 'table', 'chart', 'record', 'form', 'media']);
const FRAGMENT_ORDER = deepFreeze(['ops', 'dashboard', 'web', 'themes']);
const TEMPLATE_PREFIX = deepFreeze({ ops: 'op-', dashboard: 'dash-', web: 'web-page-' });
const BLOCK_PREFIX = deepFreeze({ ops: 'blk-op-', dashboard: 'blk-dash-', web: 'blk-web-' });
const BLUEPRINT_EVIDENCE = 'sdcorejs-blueprint@470802f42f0151232ff3515beb401e3b6cf50692:';
const KNOWN_SURFACES = deepFreeze(Object.keys(JSON.parse(readFileSync(new URL('../uiux/catalog.json', root), 'utf8')).surfaces));
const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const REGION_ID = /^[a-z][a-z0-9_-]{0,31}$/;
const SLOT_NAME = /^[a-z][a-z0-9_]{0,31}$/;
const LABEL_KEY = /^[a-z][a-z0-9_]{0,47}$/;
const POINTER = /^(?:\/[A-Za-z0-9_-]{1,64}){1,6}$/;
const kebabList = (v, min, max, len = 40) => Array.isArray(v) && v.length >= min && v.length <= max && v.every((x) => typeof x === 'string' && x.length <= len && KEBAB.test(x)) && new Set(v).size === v.length;
const sourceIds = () => new Set(provenance.sources.map((s) => s.id));
const legacyProfile = (id) => (id === 'op-dashboard' ? 'dashboard' : id.startsWith('web-') ? 'web' : 'ops');
const familyProfile = (family) => (family.startsWith('dash-') ? 'dashboard' : family.startsWith('web-') ? 'web' : 'ops');

function validateRows(rows, where) {
  if (!Array.isArray(rows)) return [`${where} must be a list`];
  return rows.flatMap((r, i) => (object(r) && only(r, ['need', 'component', 'status', 'evidence_refs']) && text(r.need) && text(r.component) && r.status === 'candidate'
    ? (Array.isArray(r.evidence_refs) && r.evidence_refs.length > 0 && r.evidence_refs.every((ref) => typeof ref === 'string' && ref.startsWith(BLUEPRINT_EVIDENCE) && ref.length > BLUEPRINT_EVIDENCE.length)
      ? [] : [`${where}[${i}] evidence_refs must cite ${BLUEPRINT_EVIDENCE}<path>`])
    : [`${where}[${i}] must be a candidate component row`]));
}

/** Validates one block declaration (architecture PC-002). */
export function validateBlock(block) {
  if (!object(block) || !only(block, ['id', 'kind', 'name', 'profile', 'slots', 'modifiers', 'component_refs', 'source_refs'])) return ['Unknown block properties'];
  const errors = [];
  if (block.kind !== 'block') errors.push('Block kind must be block');
  if (!TEMPLATE_PROFILES.includes(block.profile)) errors.push('Invalid block profile');
  else if (typeof block.id !== 'string' || !block.id.startsWith(BLOCK_PREFIX[block.profile]) || !KEBAB.test(block.id) || block.id.length > 64) errors.push(`Block id needs the ${BLOCK_PREFIX[block.profile]} prefix`);
  if (block.name !== undefined && !text(block.name)) errors.push('Invalid block name');
  const slots = Object.entries(object(block.slots) ? block.slots : {});
  if (!object(block.slots) || slots.length < 1 || slots.length > 16 || !slots.every(([name, type]) => SLOT_NAME.test(name) && SLOT_TYPES.includes(type))) errors.push('Block slots must map slot names to slot types');
  if (!Array.isArray(block.modifiers) || !block.modifiers.every((m) => MODIFIER_STATES.includes(m)) || new Set(block.modifiers).size !== block.modifiers.length) errors.push('Block modifiers must be unique modifier states');
  if (!object(block.component_refs) || !only(block.component_refs, ['angular_core_ui', 'nextjs'])) errors.push('Block component_refs must map angular_core_ui and nextjs rows');
  else for (const [key, rows] of Object.entries(block.component_refs)) errors.push(...validateRows(rows, `component_refs.${key}`));
  const sources = sourceIds();
  if (!Array.isArray(block.source_refs) || !block.source_refs.length || block.source_refs.some((id) => !sources.has(id))) errors.push('Block source_refs must resolve in sources.json');
  return errors.map((m) => (typeof block?.id === 'string' ? `${block.id}: ${m}` : m));
}

/** Validates one template. `blocks` is a Map of every block id in the merged catalog. */
export function validateTemplate(template, { blocks = new Map() } = {}) {
  const keys = ['id', 'kind', 'name', 'profile', 'surfaces', 'jobs', 'domains', 'data_shapes', 'style_tags', 'layout_family', 'variants', 'states', 'source_refs'];
  if (!object(template) || !only(template, keys)) return ['Unknown template properties'];
  const errors = [];
  const { profile } = template;
  if (template.kind !== 'template') errors.push('Template kind must be template');
  if (!TEMPLATE_PROFILES.includes(profile)) errors.push('Invalid template profile');
  else {
    if (typeof template.id !== 'string' || !template.id.startsWith(TEMPLATE_PREFIX[profile]) || !KEBAB.test(template.id) || template.id.length > 64) errors.push(`Template id needs the ${TEMPLATE_PREFIX[profile]} prefix`);
    if (!kebabList(template.surfaces, 1, 6) || template.surfaces.some((s) => !KNOWN_SURFACES.includes(s)) || !template.surfaces.some((s) => PROFILE_SURFACES[profile].includes(s))) errors.push(`Template surfaces must be known and include one of ${PROFILE_SURFACES[profile].join(', ')}`);
    if (!LAYOUT_FAMILIES.includes(template.layout_family) || familyProfile(template.layout_family) !== profile) errors.push('Template layout_family must be a family of its profile');
  }
  if (!text(template.name)) errors.push('Invalid template name');
  if (!kebabList(template.jobs, 1, 6) || template.jobs.some((j) => !JOBS.includes(j))) errors.push('Template jobs must come from the job vocabulary');
  if (!kebabList(template.domains, 1, 6) || template.domains.some((d) => !DOMAINS.includes(d))) errors.push('Template domains must come from the domain vocabulary');
  if (!kebabList(template.data_shapes, 1, 8)) errors.push('Template data_shapes must be kebab-case ids');
  if (!kebabList(template.style_tags, 0, 8)) errors.push('Template style_tags must be kebab-case ids');
  const used = new Set();
  if (!Array.isArray(template.variants) || template.variants.length < 1 || template.variants.length > 4) errors.push('Template needs one to four variants');
  else {
    if (new Set(template.variants.map((v) => v?.id)).size !== template.variants.length) errors.push('Duplicate variant id');
    for (const variant of template.variants) {
      if (!object(variant) || !only(variant, ['id', 'name', 'regions']) || !KEBAB.test(variant.id ?? '') || !text(variant.name)) { errors.push('Invalid variant'); continue; }
      if (!Array.isArray(variant.regions) || variant.regions.length < 1 || variant.regions.length > 16) { errors.push(`Variant ${variant.id} needs one to sixteen regions`); continue; }
      if (new Set(variant.regions.map((r) => r?.id)).size !== variant.regions.length) errors.push(`Variant ${variant.id} has a duplicate region id`);
      for (const region of variant.regions) {
        if (!object(region) || !only(region, ['id', 'block', 'bind', 'persistent']) || (region.persistent !== undefined && region.persistent !== true) || !REGION_ID.test(region.id ?? '')) { errors.push(`Variant ${variant.id} has an invalid region`); continue; }
        if (region.bind !== undefined && (typeof region.bind !== 'string' || !POINTER.test(region.bind))) errors.push(`Region ${region.id} bind must be a JSON pointer`);
        const declared = blocks.get(region.block);
        if (!declared) errors.push(`Unknown block ${region.block} in region ${region.id}`);
        else for (const m of declared.modifiers) used.add(m);
      }
    }
  }
  if (!Array.isArray(template.states) || new Set(template.states).size !== template.states?.length || !template.states.includes('data')) errors.push('Template states must be unique and include data');
  else for (const state of template.states) {
    if (MODIFIER_STATES.includes(state) && !used.has(state)) errors.push(`Modifier ${state} is not declared by any block of the template`);
    else if (!BASE_STATES.includes(state) && !MODIFIER_STATES.includes(state)) errors.push(`Unknown state ${state}`);
  }
  const sources = sourceIds();
  if (!Array.isArray(template.source_refs) || !template.source_refs.length || template.source_refs.some((id) => !sources.has(id))) errors.push('Template source_refs must resolve in sources.json');
  return errors.map((m) => (typeof template?.id === 'string' ? `${template.id}: ${m}` : m));
}

function validateThemeEntry(entry) {
  if (!object(entry) || !only(entry, ['id', 'name', 'direction', 'path']) || !KEBAB.test(entry.id ?? '') || !text(entry.name)) return ['Invalid theme entry'];
  const errors = [];
  if (!THEME_DIRECTIONS.includes(entry.direction) || entry.direction === 'legacy') errors.push(`Theme ${entry.id} has an invalid direction`);
  if (entry.path !== `themes/v2/${entry.id}.json`) errors.push(`Theme ${entry.id} path must be themes/v2/${entry.id}.json`);
  return errors;
}

/** Validates one fragment against the profile its file name declares. Block references are checked after merging. */
export function validateCatalogFragment(fragment, profile) {
  if (!FRAGMENT_ORDER.includes(profile)) return [`Unknown fragment ${profile}`];
  if (!object(fragment) || !only(fragment, ['schema_version', 'kind', 'profile', 'labels', 'templates', 'blocks', 'themes'])) return [`Unknown fragment properties in ${profile}`];
  const errors = [];
  if (fragment.schema_version !== 1) errors.push(`${profile}: schema_version must be 1`);
  if (fragment.kind !== 'catalog-fragment') errors.push(`${profile}: kind must be catalog-fragment`);
  if (fragment.profile !== profile) errors.push(`${profile}: fragment profile must be ${profile}`);
  for (const key of ['templates', 'blocks', 'themes']) if (!Array.isArray(fragment[key])) errors.push(`${profile}: ${key} must be a list`);
  if (errors.length) return errors;
  if (fragment.labels !== undefined && (!object(fragment.labels) || Object.entries(fragment.labels).some(([k, v]) => !LABEL_KEY.test(k) || !text(v) || v.length > 120))) errors.push(`${profile}: labels must map label keys to English text`);
  if (profile === 'themes') {
    if (fragment.templates.length || fragment.blocks.length) errors.push('themes: a theme fragment holds no template or block');
    fragment.themes.forEach((entry) => errors.push(...validateThemeEntry(entry)));
  } else {
    if (fragment.themes.length) errors.push(`${profile}: themes belong to the themes fragment`);
    for (const b of fragment.blocks) {
      errors.push(...validateBlock(b));
      if (object(b) && b.profile !== profile) errors.push(`${profile}: block ${b.id} has profile ${b.profile}`);
    }
    for (const tpl of fragment.templates) if (object(tpl) && tpl.profile !== profile) errors.push(`${profile}: template ${tpl.id} has profile ${tpl.profile}`);
  }
  const ids = [...fragment.templates, ...fragment.blocks, ...fragment.themes].map((x) => x?.id);
  for (const id of new Set(ids.filter((id, i) => ids.indexOf(id) !== i))) errors.push(`Duplicate catalog id: ${id}`);
  return errors;
}

function legacyTemplate(entry) {
  const pattern = loadPattern(entry.id);
  return {
    id: entry.id, kind: 'template', name: entry.name, profile: legacyProfile(entry.id), surfaces: [...entry.surfaces], jobs: [...entry.jobs],
    domains: ['generic'], data_shapes: [...entry.data_shapes], style_tags: [], layout_family: LEGACY_LAYOUT_FAMILY[entry.id],
    variants: pattern.variants.map((v) => ({ id: v.id, name: v.name ?? v.id })), states: [...pattern.states], source_refs: [...pattern.source_refs], legacy_pattern: true,
  };
}

/**
 * Merges catalog.json patterns (as legacy_pattern templates) with the fragments
 * in the fixed order ops, dashboard, web, themes. `fragments` replaces the
 * files for tests; without it, existing files under catalog/ are read now.
 */
export function loadCatalogV2({ fragments } = {}) {
  if (fragments !== undefined && (!object(fragments) || Object.keys(fragments).some((k) => !FRAGMENT_ORDER.includes(k)))) throw new TypeError('Unknown catalog fragment');
  const sources = fragments ?? Object.fromEntries(FRAGMENT_ORDER.filter((p) => existsSync(new URL(`catalog/${p}.json`, root))).map((p) => [p, json(`catalog/${p}.json`)]));
  const loaded = FRAGMENT_ORDER.filter((p) => Object.hasOwn(sources, p));
  const errors = loaded.flatMap((p) => validateCatalogFragment(sources[p], p));
  if (errors.length) throw new TypeError(errors.join('; '));
  const templates = [...catalog.patterns.map(legacyTemplate), ...loaded.flatMap((p) => sources[p].templates)];
  const blocks = loaded.flatMap((p) => sources[p].blocks);
  const themes = [...catalog.themes.map((t) => ({ id: t.id, name: t.name, direction: 'legacy', path: t.path, legacy_theme: true })), ...loaded.flatMap((p) => sources[p].themes)];
  const seen = new Set();
  for (const item of [...templates, ...blocks, ...themes]) {
    if (seen.has(item.id)) throw new TypeError(`Duplicate catalog id: ${item.id}`);
    seen.add(item.id);
  }
  const byId = new Map(blocks.map((b) => [b.id, b]));
  const templateErrors = templates.filter((tpl) => !tpl.legacy_pattern).flatMap((tpl) => validateTemplate(tpl, { blocks: byId }));
  if (templateErrors.length) throw new TypeError(templateErrors.join('; '));
  const labels = Object.fromEntries(TEMPLATE_PROFILES.map((p) => [p, { ...(sources[p]?.labels ?? {}) }]));
  return deepFreeze(structuredClone({ templates, blocks, themes, labels, fragments: loaded }));
}

/** Template label defaults per profile, merged from fragment labels and read on access. */
export const TEMPLATE_LABELS = Object.freeze(Object.defineProperties({}, Object.fromEntries(TEMPLATE_PROFILES.map((p) => [p, { enumerable: true, get: () => loadCatalogV2().labels[p] }]))));

/** Loads a theme as v2: v2 fragment themes as stored, legacy themes and `project` through upgradeTheme. */
export function loadThemeV2(id, { catalog: merged } = {}) {
  if (typeof id !== 'string' || !KEBAB.test(id)) throw new TypeError('Unknown theme');
  if (id === 'project') return upgradeTheme({ schema_version: 1, id, name: 'Project tokens', tokens: { ...DEFAULT_TOKENS }, source_refs: ['sdcorejs-agent-in-house'] });
  const entry = (merged ?? loadCatalogV2()).themes.find((t) => t.id === id);
  if (!entry) throw new TypeError('Unknown theme');
  if (entry.legacy_theme) return upgradeTheme(loadTheme(id));
  const theme = json(entry.path);
  const errors = validateTheme(theme);
  if (errors.length || theme.id !== id) throw new TypeError(`Invalid theme ${id}: ${errors.join('; ') || 'id mismatch'}`);
  return theme;
}

const OVERRIDE_ROOTS = deepFreeze(['color', 'typography', 'spacing', 'density', 'radius', 'elevation', 'chart', 'expressiveness']);

/** Returns a copy of `theme` with dotted-path leaf overrides applied. Paths must exist; value types must match. */
export function applyTokenOverrides(theme, tokens) {
  if (!object(theme) || !object(tokens) || Object.keys(tokens).length > 48) throw new TypeError('Invalid token overrides');
  const next = structuredClone(theme);
  for (const [path, value] of Object.entries(tokens)) {
    const parts = path.split('.');
    if (!OVERRIDE_ROOTS.includes(parts[0]) || parts.length < 2 || parts.some((p) => !/^[a-z0-9_]+$/.test(p))) throw new TypeError(`Invalid override path: ${path}`);
    let target = next;
    for (const part of parts.slice(0, -1)) {
      if (target === null || typeof target !== 'object' || !Object.hasOwn(target, part)) throw new TypeError(`Unknown override path: ${path}`);
      target = target[part];
    }
    const leaf = parts[parts.length - 1];
    if (target === null || typeof target !== 'object' || !Object.hasOwn(target, leaf)) throw new TypeError(`Unknown override path: ${path}`);
    const current = target[leaf];
    if (current === null || typeof current === 'object' || typeof current !== typeof value) throw new TypeError(`Override ${path} must replace a ${current === null || typeof current === 'object' ? 'leaf' : typeof current} value`);
    target[leaf] = value;
  }
  return next;
}

const SLOT_CHECKS = deepFreeze({
  text: (v) => typeof v === 'string' && v.trim().length > 0 && v.length <= 2000,
  list: (v) => Array.isArray(v) && v.length <= 48,
  table: (v) => object(v) && Array.isArray(v.columns) && Array.isArray(v.rows),
  chart: (v) => object(v) && typeof v.type === 'string',
  record: (v) => object(v),
  form: (v) => object(v) && Array.isArray(v.fields),
  media: (v) => object(v) && typeof v.alt === 'string',
});
const pointerGet = (doc, pointer) => pointer.split('/').slice(1).reduce((v, k) => (object(v) && Object.hasOwn(v, k) ? v[k] : undefined), doc);

/** Validates design or pack content for one template variant. Returns error strings. */
function validateTemplateContent(content, templateEntry, variantId, blocks, where) {
  const variant = templateEntry.variants.find((v) => v.id === variantId);
  if (!variant) return [`${where}: unknown variant ${variantId}`];
  if (templateEntry.legacy_pattern) {
    if (!object(content) || !only(content, ['pattern']) || !object(content.pattern)) return [`${where}: legacy template content must be {pattern}`];
    try { createPatternPreview({ pattern_id: templateEntry.id, variant: variantId, content: content.pattern }); return []; }
    catch (error) { return [`${where}: ${error.message}`]; }
  }
  if (!object(content) || !only(content, ['regions']) || !object(content.regions)) return [`${where}: template content must be {regions}`];
  const errors = [];
  const bound = new Set();
  for (const region of variant.regions) {
    const pointer = region.bind ?? `/regions/${region.id}`;
    if (pointer.startsWith('/regions/')) bound.add(pointer.split('/')[2]);
    const value = pointerGet(content, pointer);
    if (!object(value)) { errors.push(`${where}: region ${region.id} has no content at ${pointer}`); continue; }
    const slots = blocks.get(region.block)?.slots ?? {};
    for (const [slot, slotValue] of Object.entries(value)) {
      if (!Object.hasOwn(slots, slot)) errors.push(`${where} region ${region.id}: unknown slot ${slot}`);
      else if (!SLOT_CHECKS[slots[slot]](slotValue)) errors.push(`${where} region ${region.id}: slot ${slot} must be ${slots[slot] === 'text' ? 'text' : `a ${slots[slot]}`}`);
    }
  }
  for (const key of Object.keys(content.regions)) if (!bound.has(key)) errors.push(`${where}: unbound region content: ${key}`);
  return errors;
}

/** Validates a content pack against the merged catalog (architecture PC-004). */
export function validateContentPack(pack, { catalog: merged } = {}) {
  if (!object(pack) || !only(pack, ['id', 'kind', 'domain', 'screens'])) return ['Unknown content pack properties'];
  const cat = merged ?? loadCatalogV2();
  const errors = [];
  if (typeof pack.id !== 'string' || !/^pack-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(pack.id)) errors.push('Content pack id needs the pack- prefix');
  if (pack.kind !== 'content-pack') errors.push('Content pack kind must be content-pack');
  if (!DOMAINS.includes(pack.domain)) errors.push('Content pack domain must come from the domain vocabulary');
  if (!Array.isArray(pack.screens) || pack.screens.length < 1 || pack.screens.length > 16) return [...errors, 'Content pack needs one to sixteen screens'];
  const templates = new Map(cat.templates.map((t) => [t.id, t]));
  const blocks = new Map(cat.blocks.map((b) => [b.id, b]));
  const seen = new Set();
  for (const screen of pack.screens) {
    if (!object(screen) || !only(screen, ['id', 'template', 'variant', 'content', 'labels']) || !KEBAB.test(screen.id ?? '')) { errors.push('Invalid content pack screen'); continue; }
    // Screen labels override catalog copy for this screen only, such as its state titles and actions.
    if (screen.labels !== undefined && (!object(screen.labels) || !Object.entries(screen.labels).every(([k, v]) => /^[a-z][a-z0-9_-]{0,63}$/.test(k) && typeof v === 'string' && v.trim() && v.length <= 300))) errors.push(`Screen ${screen.id}: labels must map label keys to text`);
    if (seen.has(screen.id)) errors.push(`Duplicate screen id: ${screen.id}`);
    seen.add(screen.id);
    const tpl = templates.get(screen.template);
    if (!tpl) { errors.push(`Screen ${screen.id}: Unknown template ${screen.template}`); continue; }
    errors.push(...validateTemplateContent(screen.content, tpl, screen.variant, blocks, `Screen ${screen.id}`));
  }
  if (JSON.stringify(pack).length > 200000) errors.push('Content pack exceeds bounds');
  return errors;
}

const DESIGN_KEYS = deepFreeze(['schema_version', 'kind', 'template', 'theme', 'mode', 'switch_themes', 'overrides', 'content', 'state', 'viewport', 'locale', 'labels', 'library_revision']);

/** Validate the variant contract first. With rendered content, also require
 * a live block that consumes the modifier (e.g. a form with actions). */
export function drawnModifiers(template, variant, cat, markup) {
  const drawn = new Set((variant?.regions ?? []).flatMap((region) => cat.blocks.find((b) => b.id === region.block)?.modifiers ?? []));
  const declared = template.states.filter((s) => MODIFIER_STATES.includes(s) && drawn.has(s));
  if (markup === undefined) return declared;
  const used = new Set();
  for (const [, condition, names] of markup.matchAll(/\sdata-(when|unless)-modifier="([^"]+)"/g)) {
    // Hiding an action alone does not draw a pending command or status.
    for (const name of names.split(' ')) if (name !== 'saving' || condition === 'when') used.add(name);
  }
  return declared.filter((s) => used.has(s));
}

/** Checks the design structure (PC-005) independently of block implementations. Use validateDesignForPreview before publication. */
export function validateDesign(design, { catalog: merged } = {}) {
  if (!object(design) || !only(design, DESIGN_KEYS) || DESIGN_KEYS.some((k) => !Object.hasOwn(design, k))) return ['Unknown design properties or missing design keys'];
  const cat = merged ?? loadCatalogV2();
  const errors = [];
  if (design.schema_version !== 1) errors.push('Design schema_version must be 1');
  if (design.kind !== 'sdcorejs-design') errors.push('Design kind must be sdcorejs-design');
  const tpl = object(design.template) && only(design.template, ['id', 'variant']) ? cat.templates.find((t) => t.id === design.template.id) : undefined;
  if (!tpl) errors.push('Unknown template');
  else if (!tpl.variants.some((v) => v.id === design.template.variant)) errors.push('Unknown template variant');

  let theme = null;
  const t = design.theme;
  if (object(t) && only(t, ['id']) && typeof t.id === 'string') {
    try { theme = loadThemeV2(t.id, { catalog: cat }); } catch { errors.push(`Unknown theme ${t.id}`); }
  } else if (object(t) && only(t, ['inline'])) {
    const themeErrors = validateTheme(t.inline);
    if (themeErrors.length) errors.push(`Invalid inline theme: ${themeErrors.join('; ')}`);
    else theme = t.inline;
  } else errors.push('Design theme must be {id} or {inline}');
  if (!THEME_MODES.includes(design.mode)) errors.push('Invalid design mode');
  else if (theme && design.mode === 'dark' && !theme.color.dark) errors.push(`Theme ${theme.id} has no dark mode`);
  if (!Array.isArray(design.switch_themes) || design.switch_themes.length > 4 || new Set(design.switch_themes).size !== design.switch_themes.length) errors.push('switch_themes must list at most four unique theme ids');
  else for (const id of design.switch_themes) { try { loadThemeV2(id, { catalog: cat }); } catch { errors.push(`switch_themes has unknown theme ${id}`); } }
  if (!object(design.overrides) || !only(design.overrides, ['tokens']) || !object(design.overrides.tokens)) errors.push('Design overrides must be {tokens}');
  else if (theme) {
    try {
      const overridden = applyTokenOverrides(theme, design.overrides.tokens);
      const themeErrors = validateTheme(overridden);
      if (themeErrors.length) errors.push(`Token override produces an invalid theme: ${themeErrors.join('; ')}`);
    } catch (error) { errors.push(`Invalid token override: ${error.message}`); }
  }
  if (tpl) errors.push(...validateTemplateContent(design.content, tpl, design.template.variant, new Map(cat.blocks.map((b) => [b.id, b])), 'Design content'));
  const s = design.state;
  if (!object(s) || !only(s, ['base', 'modifiers']) || !Array.isArray(s.modifiers)) errors.push('Design state must be {base, modifiers}');
  else if (tpl) {
    if (!BASE_STATES.includes(s.base) || !tpl.states.includes(s.base)) errors.push(`Design state ${s.base} is not a base state of the template`);
    if (s.modifiers.length && s.base !== 'data') errors.push('Design modifiers apply only to the data state');
    const allowed = drawnModifiers(tpl, tpl.variants.find((v) => v.id === design.template.variant), cat);
    if (new Set(s.modifiers).size !== s.modifiers.length || s.modifiers.some((m) => !allowed.includes(m))) errors.push('Design modifiers must be unique modifier states of the template variant');
  }
  if (!['desktop', 'tablet', 'mobile'].includes(design.viewport)) errors.push('Invalid design viewport');
  if (!/^[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/.test(design.locale ?? '')) errors.push('Invalid design locale');
  if (!object(design.labels) || Object.keys(design.labels).length > 200 || Object.entries(design.labels).some(([k, v]) => !LABEL_KEY.test(k) || !text(v))) errors.push('Design labels must map label keys to text');
  if (design.library_revision !== libraryRevision()) errors.push('Stale library revision');
  if (JSON.stringify(design).length > 200000) errors.push('Design exceeds bounds');
  return errors;
}

const CONTENT_PACK_AREAS = deepFreeze(['domains', 'dashboards', 'web']);

/**
 * Reads every content pack (PC-004) from content-packs/<area>/*.json in a fixed order and validates
 * each against the merged catalog. Packs are sample content for previews, never production data.
 */
export function loadContentPacks({ catalog: merged } = {}) {
  const cat = merged ?? loadCatalogV2();
  const packs = [];
  for (const area of CONTENT_PACK_AREAS) {
    const dir = new URL(`content-packs/${area}/`, root);
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir).filter((n) => n.endsWith('.json')).sort()) {
      const pack = json(`content-packs/${area}/${name}`);
      const errors = validateContentPack(pack, { catalog: cat });
      if (errors.length) throw new TypeError(`content-packs/${area}/${name}: ${errors.join('; ')}`);
      packs.push(pack);
    }
  }
  const ids = packs.map((p) => p.id);
  const dup = ids.find((id, i) => ids.indexOf(id) !== i);
  if (dup) throw new TypeError(`Duplicate content pack id: ${dup}`);
  return deepFreeze(packs);
}
