/**
 * Editable FE handoff package (architecture PC-005). Pure and deterministic: the same design
 * gives byte-identical files. No clock, no randomness, no model calls (B-004).
 */
import { createHash } from 'node:crypto';
import { BASE_STATES, MODIFIER_STATES, loadCatalogV2, validateDesign } from './library.mjs';
import { exportTokens } from './tokens.mjs';
import { PERSISTENT_REGION_IDS, designTheme, renderDesignDocument, assertDesignRenders, drawnModifiers } from './render-template.mjs';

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

/** Rows shaped like design-handoff `component_mapping`, one block at a time in region order. */
function componentMap(template, variant, cat, target) {
  if (template.legacy_pattern) return [];
  const blocks = new Map(cat.blocks.map((b) => [b.id, b]));
  const seen = new Set();
  const rows = [];
  for (const region of variant.regions) {
    const block = blocks.get(region.block);
    for (const row of block.component_refs[target] ?? []) {
      const key = `${row.need}\u0000${row.component}`;
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push({ need: row.need, component: row.component, status: row.status, evidence_refs: row.evidence_refs.map(evidence) });
    }
  }
  return rows;
}

function statesDoc(design, template, variant, cat) {
  return {
    schema_version: 1,
    template: { id: template.id, variant: variant?.id ?? design.template.variant },
    base_states: template.states.filter((s) => BASE_STATES.includes(s)),
    // Only modifiers a block of this variant draws; the rest would promise states the screen never shows.
    modifiers: drawnModifiers(template, variant, cat),
    selected: { base: design.state.base, modifiers: [...design.state.modifiers] },
    persistent_regions: (variant?.regions ?? []).filter((r) => PERSISTENT_REGION_IDS.includes(r.id)).map((r) => r.id),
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
    'component-map.json': stableJson(componentMap(template, variant, cat, chosen)),
    'states.json': stableJson(statesDoc(design, template, variant, cat)),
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
  return PACKAGE_DATA_FILES.map((f) => ({ path: paths[f], sha256: pkg.sha256[f] }));
}
