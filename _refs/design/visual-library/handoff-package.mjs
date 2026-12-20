/**
 * Editable FE handoff package (architecture PC-005). Pure and deterministic: the same design
 * gives byte-identical files. No clock, no randomness, no model calls (B-004).
 */
import { createHash } from 'node:crypto';
import { BASE_STATES, MODIFIER_STATES, loadCatalogV2, validateDesign } from './library.mjs';
import { exportTokens } from './tokens.mjs';
import { PERSISTENT_REGION_IDS, designTheme, renderDesignDocument, renderDesignFragment, assertDesignRenders, drawnModifiers, stateCopy } from './render-template.mjs';

const freeze = (v) => Object.freeze(v);
export const HANDOFF_PACKAGE_FILES = freeze(['design.json', 'tokens.json', 'tokens.css', 'preview.html', 'component-map.json', 'states.json']);
export const PACKAGE_DATA_FILES = freeze(HANDOFF_PACKAGE_FILES.filter((f) => f !== 'preview.html'));
export const COMPONENT_TARGETS = freeze(['angular_core_ui', 'nextjs']);
const DEFAULT_TARGET = freeze({ ops: 'angular_core_ui', dashboard: 'angular_core_ui', web: 'nextjs' });
const BLUEPRINT = /^sdcorejs-blueprint@([a-f0-9]{40}):(.+)$/;
const BLUEPRINT_REPOSITORY = 'github.com/sdcorejs/sdcorejs-blueprint';
const SEGMENT = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const hex = (text) => createHash('sha256').update(text, 'utf8').digest('hex');

/** JSON with sorted object keys, two-space indent and a final newline. */
export function stableJson(value) {
  const sort = (v) => (Array.isArray(v) ? v.map(sort)
    : v !== null && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sort(v[k])])) : v);
  return `${JSON.stringify(sort(value), null, 2)}\n`;
}

function evidence(ref) {
  const m = BLUEPRINT.exec(ref);
  if (!m) throw new TypeError(`Unsupported component evidence reference: ${ref}`);
  return { repository_id: BLUEPRINT_REPOSITORY, path: m[2], revision: m[1] };
}

// Legacy pattern templates have no block regions; these blocks carry their nearest component evidence.
const LEGACY_BLOCKS = freeze({
  'op-list': ['blk-op-page-header', 'blk-op-filter-bar', 'blk-op-record-table'],
  'op-tree': ['blk-op-page-header', 'blk-op-record-detail'],
  'op-hierarchy': ['blk-op-page-header', 'blk-op-record-detail'],
  'op-split': ['blk-op-page-header', 'blk-op-inbox-list', 'blk-op-record-detail'],
  'op-detail': ['blk-op-page-header', 'blk-op-record-detail', 'blk-op-activity-timeline'],
  'op-form': ['blk-op-page-header', 'blk-op-form-panel'],
  'op-wizard': ['blk-op-page-header', 'blk-op-workflow-stages', 'blk-op-form-panel'],
  'op-drawer': ['blk-op-record-table', 'blk-op-form-panel'],
  'op-dashboard': ['blk-dash-header', 'blk-dash-kpis', 'blk-dash-trend', 'blk-dash-table'],
  'op-board': ['blk-op-page-header', 'blk-op-kanban-board'],
  'op-settings': ['blk-op-page-header', 'blk-op-form-panel'],
  'op-files': ['blk-op-page-header', 'blk-op-record-table'],
  'op-messages': ['blk-op-inbox-list', 'blk-op-activity-timeline'],
  'op-review': ['blk-op-page-header', 'blk-op-record-detail', 'blk-op-form-panel'],
  'web-product': ['blk-web-site-header', 'blk-web-hero', 'blk-web-features', 'blk-web-cta-band', 'blk-web-footer'],
  'web-service': ['blk-web-site-header', 'blk-web-hero', 'blk-web-steps', 'blk-web-cta-band', 'blk-web-footer'],
  'web-pricing': ['blk-web-site-header', 'blk-web-pricing', 'blk-web-comparison', 'blk-web-faq', 'blk-web-footer'],
  'web-editorial': ['blk-web-site-header', 'blk-web-hero', 'blk-web-footer'],
  'web-docs': ['blk-web-site-header', 'blk-web-footer'],
  'web-catalog': ['blk-web-site-header', 'blk-web-product-grid', 'blk-web-footer'],
  'web-contact': ['blk-web-site-header', 'blk-web-contact-form', 'blk-web-footer'],
  'web-faq': ['blk-web-site-header', 'blk-web-faq', 'blk-web-footer'],
});
const CHART_COMPONENT = freeze({
  angular_core_ui: 'sd-card hosting a chart component the project chooses, fed by this chart spec',
  nextjs: 'Chart component the project chooses (server-rendered SVG preferred), fed by this chart spec',
});

/**
 * Rows shaped like design-handoff `component_mapping`, one block at a time in region order, then one
 * row per chart: no chart component exists in either target, so charts are new work with the
 * design.json chart spec (type, unit, period, series, references) as their contract.
 */
function componentMap(design, template, variant, cat, target) {
  const blocks = new Map(cat.blocks.map((b) => [b.id, b]));
  const ids = template.legacy_pattern ? LEGACY_BLOCKS[template.id] ?? [] : variant.regions.map((r) => r.block);
  const seen = new Set();
  const rows = [];
  for (const id of ids) {
    for (const row of blocks.get(id)?.component_refs[target] ?? []) {
      const key = `${row.need}\u0000${row.component}`;
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push({ need: row.need, component: row.component, status: row.status, evidence_refs: row.evidence_refs.map(evidence) });
    }
  }
  if (template.legacy_pattern) {
    rows.push({ need: `${template.name} layout (${design.template.variant})`, component: 'Feature layout composed from the rows above; confirm against the installed framework', status: 'unknown', evidence_refs: [] });
  }
  for (const region of Object.keys(design.content?.regions ?? {}).sort()) {
    const slots = design.content.regions[region];
    const chart = slots?.chart;
    if (chart?.type) rows.push({ need: `${chart.type} chart in ${region}: ${chart.title}`, component: CHART_COMPONENT[target], status: 'new', evidence_refs: [] });
  }
  return rows;
}

// Page actions marked restricted: true, which the screen hides from a role without access.
const restrictedActions = (content) => Object.keys(content?.regions ?? {}).sort().map((id) => content.regions[id]).flatMap((slots) => (Array.isArray(slots?.actions) ? slots.actions : []))
  .filter((a) => a && typeof a === 'object' && a.restricted === true).map((a) => a.label);

// Behaviour notes for the states this template declares; a page without loading or access states gets none.
const STATE_BEHAVIOUR = Object.freeze({
  loading: 'Header, toolbar and filter controls are disabled until data arrives; other regions show the loading panel.',
  'permission-denied': 'Header and toolbar actions and the filters are hidden; the panel explains the access rule and offers its action.',
  validation: 'Every invalid field shows its own error and the summary above the form lists each one.',
  saving: 'The form is busy (aria-busy) and its submit keeps focus with aria-disabled until the request ends.',
});
// Submit outcomes the preview does not draw; the FE builds them from these rules and writes the copy.
const FORM_OUTCOMES = Object.freeze({
  status: 'to-design',
  submitted: 'Replace the form with a confirmation that names the next step and when the person hears back; move focus to its heading.',
  'submit-error': 'Keep the entered values, show an error summary above the form that says what failed and how to retry, and keep the submit available.',
});

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", '#x27': "'" };
const plain = (html) => html.replace(/<[^>]*>/g, ' ').replace(/&(amp|lt|gt|quot|#39|#x27);/g, (_, k) => ENTITIES[k]).replace(/\s+/g, ' ').trim();

// Destructive triggers as the data state draws them: label, confirm or undo pattern, whether the
// preview draws the confirm step, and the consequence text the trigger is described by.
// Repeated row triggers collapse into one entry with a count.
function destructiveActions(design, cat) {
  // A static fragment excludes alternate templates, so actions are counted only once.
  const { html } = renderDesignFragment({ ...design, state: { base: 'data', modifiers: [] } }, { scope: 'handoff', catalog: cat });
  const seen = new Map();
  for (const m of html.matchAll(/<(button|summary)\b([^>]*\bdata-destructive="(confirm|undo)"[^>]*)>([\s\S]*?)<\/\1>/g)) {
    const describedBy = m[2].match(/\baria-describedby="([^"]+)"/)?.[1];
    const target = describedBy && html.match(new RegExp(`<(\\w+)\\b[^>]*\\bid="${describedBy}"[^>]*>([\\s\\S]*?)</\\1>`));
    // A summary trigger opens its drawn confirm panel; a confirm on a plain button is left to design.
    const confirm_step = m[3] === 'undo' ? 'not-applicable' : m[1] === 'summary' ? 'drawn' : 'to-design';
    const entry = { label: plain(m[4]), pattern: m[3], confirm_step, consequence: target ? plain(target[2]) : '' };
    const key = JSON.stringify(entry);
    if (seen.has(key)) seen.get(key).count += 1; else seen.set(key, { ...entry, count: 1 });
  }
  return [...seen.values()];
}

function statesDoc(design, template, variant, cat, preview) {
  const modifiers = drawnModifiers(template, variant, cat, preview);
  const declared = (s) => template.states.includes(s) && (BASE_STATES.includes(s) || modifiers.includes(s));
  const behaviour = Object.fromEntries(Object.entries(STATE_BEHAVIOUR).filter(([s]) => declared(s)));
  const savesForm = modifiers.includes('saving') && /<form\b[^>]*data-when-modifier="saving"/.test(preview);
  if (modifiers.includes('saving')) {
    const notes = savesForm ? [behaviour.saving] : [];
    if (/<div class="pp-table-wrap pp-op-matrix-wrap"[^>]*data-when-modifier="saving"/.test(preview)) notes.push('Mark the matrix aria-busy, disable its checkboxes and show the pending command.');
    if (/<p class="pp-op-note" role="status" data-when-modifier="saving"/.test(preview)) {
      const row = preview.includes('class="pp-row-actions"><button ');
      const bulk = preview.includes('class="pp-bulk-actions"><button ');
      const commands = row && bulk ? 'row and bulk' : row ? 'row' : 'bulk';
      notes.push(`Hide ${commands} actions while pending and announce the update with a status message.`);
    }
    behaviour.saving = notes.length ? notes.join(' ') : 'Show the pending record command in an aria-busy group with aria-disabled until the request ends.';
  }
  if (template.states.some((s) => BASE_STATES.includes(s) && s !== 'data')) behaviour.other = 'Regions not listed as persistent give way to the state panel; persistent regions stay visible.';
  return {
    schema_version: 1,
    template: { id: template.id, variant: variant?.id ?? design.template.variant },
    base_states: template.states.filter((s) => BASE_STATES.includes(s)),
    // Only modifiers a block of this variant draws; the rest would promise states the screen never shows.
    modifiers,
    selected: { base: design.state.base, modifiers: [...design.state.modifiers] },
    persistent_regions: (variant?.regions ?? []).filter((r) => PERSISTENT_REGION_IDS.includes(r.id) || r.persistent === true).map((r) => r.id),
    // What each state panel says and offers; legacy pattern templates draw their own state copy.
    copy: template.legacy_pattern ? {} : stateCopy(design, { catalog: cat }),
    behaviour,
    ...(savesForm ? { form_outcomes: { ...FORM_OUTCOMES } } : {}),
    restricted_actions: restrictedActions(design.content),
    destructive_actions: destructiveActions(design, cat),
  };
}

/**
 * Builds the six handoff files for one design. `target` selects the component map
 * (default by profile: ops and dashboard use angular_core_ui, web uses nextjs).
 * Returns `{files, sha256, editable_preview_sha256, target}`; `sha256` maps each file to `sha256:v1:<hex>`.
 */
export function buildHandoffPackage(design, { catalog, target } = {}) {
  const cat = catalog ?? loadCatalogV2();
  const errors = validateDesign(design, { catalog: cat });
  if (errors.length) throw new TypeError(errors.join('; '));
  assertDesignRenders(design, { catalog: cat });
  const template = cat.templates.find((t) => t.id === design.template.id);
  const variant = template.variants?.find((v) => v.id === design.template.variant);
  const chosen = target ?? DEFAULT_TARGET[template.profile];
  if (!COMPONENT_TARGETS.includes(chosen)) throw new TypeError(`Unknown component target: ${chosen}`);
  const theme = designTheme(design, { catalog: cat });
  const preview = renderDesignDocument(design, { catalog: cat });
  const files = {
    'design.json': stableJson(design),
    'tokens.json': stableJson(exportTokens(theme, { format: 'dtcg' })),
    'tokens.css': exportTokens(theme, { format: 'css' }),
    'preview.html': preview,
    'component-map.json': stableJson(componentMap(design, template, variant, cat, chosen)),
    'states.json': stableJson(statesDoc(design, template, variant, cat, preview)),
  };
  const sha256 = Object.fromEntries(HANDOFF_PACKAGE_FILES.map((f) => [f, `sha256:v1:${hex(files[f])}`]));
  return freeze({ files: freeze(files), sha256: freeze(sha256), editable_preview_sha256: hex(preview), target: chosen });
}

/** Canonical write locations for one screen (PC-005 storage rules). */
export function handoffPackagePaths({ feature, screen }) {
  if (!SEGMENT.test(feature ?? '') || !SEGMENT.test(screen ?? '')) throw new TypeError('feature and screen must be kebab-case segments');
  return freeze({
    'preview.html': `.sdcorejs/design/wireframes/${feature}/${screen}.html`,
    ...Object.fromEntries(PACKAGE_DATA_FILES.map((f) => [f, `.sdcorejs/design/packages/${feature}/${screen}/${f}`])),
  });
}

/** `package_refs` entries for design-handoff: the five data files with their hashes. */
export function packageRefs(pkg, { feature, screen }) {
  const paths = handoffPackagePaths({ feature, screen });
  return PACKAGE_DATA_FILES.map((f) => ({
    path: paths[f], sha256: pkg.sha256[f], source_editable_artifact_hash: pkg.sha256['preview.html'],
  }));
}
