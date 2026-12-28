// Ops portal templates (spec AC-007, AC-008; architecture PC-002, PC-011, B-001, B-002).
// Covers the ops block and style modules, the ops catalog fragment and the five
// domain content packs. Node built-ins only; no browser, no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as library from '../../_refs/design/visual-library/library.mjs';
import { SHARED_LABELS } from '../../_refs/design/visual-library/render-shared.mjs';
import { OPS_BLOCKS } from '../../_refs/design/visual-library/blocks-ops.mjs';
import { OPS_STYLES } from '../../_refs/design/visual-library/styles-ops.mjs';
import * as renderTemplate from '../../_refs/design/visual-library/render-template.mjs';

const VL = new URL('../../_refs/design/visual-library/', import.meta.url);
const read = (path) => readFileSync(new URL(path, VL), 'utf8');
const PACK_NAMES = ['crm', 'erp', 'hrm', 'sales', 'inventory'];
const MODIFIERS = ['validation', 'saving', 'read-only', 'conflict', 'stale', 'bulk-select'];
const PERSISTENT = ['header', 'filters', 'toolbar'];
const BLUEPRINT = 'sdcorejs-blueprint@470802f42f0151232ff3515beb401e3b6cf50692:';
// Files that exist in the pinned blueprint commit and back the ops component candidates.
const BLUEPRINT_PATHS = [
  'angular/ui-patterns.md',
  'angular/conventions/accessibility.md',
  'angular/conventions/permission.md',
  'angular/project-structure/configuration.md',
  ...['actions', 'app-router', 'authentication', 'caching', 'client-data', 'interactions', 'operations', 'rendering', 'sales'].map((n) => `react/nextjs/${n}.md`),
];
const VIETNAMESE = /[\u0102\u0103\u00c2\u00e2\u0110\u0111\u00ca\u00ea\u00d4\u00f4\u01a0\u01a1\u01af\u01b0\u00c0\u00c1\u00c3\u00c8\u00c9\u00cc\u00cd\u00d2\u00d3\u00d5\u00d9\u00da\u00dd\u00e0\u00e1\u00e3\u00e8\u00e9\u00ec\u00ed\u00f2\u00f3\u00f5\u00f9\u00fa\u00fd\u1ea0-\u1ef9]/u;
const PLACEHOLDER = /lorem|ipsum|\bTODO\b|\bTBD\b|\bxxx\b|\bsample\b|placeholder/i;

const blocksSource = read('blocks-ops.mjs');
const stylesSource = read('styles-ops.mjs');
const fragmentText = read('catalog/ops.json');
const fragment = JSON.parse(fragmentText);
const packTexts = Object.fromEntries(PACK_NAMES.map((n) => [n, read(`content-packs/domains/${n}.json`)]));
const packs = Object.fromEntries(PACK_NAMES.map((n) => [n, JSON.parse(packTexts[n])]));
const catalog = library.loadCatalogV2({ fragments: { ops: fragment } });
const labels = { ...SHARED_LABELS, ...fragment.labels };
const blockById = new Map(fragment.blocks.map((b) => [b.id, b]));
const allScreens = PACK_NAMES.flatMap((n) => packs[n].screens.map((s) => ({ ...s, pack: n })));
const ctxFor = (regionId, state = 'data') => ({ labels, locale: 'en', profile: 'ops', viewport: 'desktop', state, ids: (name) => `r-${regionId}-${name}` });

/** Every (template, variant, region, slots) the packs bind to an ops block. */
function boundRegions() {
  const out = [];
  for (const screen of allScreens) {
    const template = fragment.templates.find((t) => t.id === screen.template);
    if (!template) continue;
    const variant = template.variants.find((v) => v.id === screen.variant);
    for (const region of variant.regions) out.push({ screen, template, variant, region, slots: screen.content.regions[region.id] ?? {} });
  }
  return out;
}
const render = ({ region, slots }, state = 'data') => OPS_BLOCKS[region.block](blockById.get(region.block), slots, ctxFor(region.id, state));

/** Top-level selectors of a stylesheet, with @container wrappers removed. */
function selectors(css) {
  const flat = css.replace(/@container[^{]*\{/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [];
  for (const rule of flat.split('}')) {
    const head = rule.split('{')[0].trim();
    if (!head || !rule.includes('{')) continue;
    let depth = 0; let current = '';
    for (const ch of head) {
      if (ch === '(') depth += 1;
      if (ch === ')') depth -= 1;
      if (ch === ',' && depth === 0) { out.push(current.trim()); current = ''; } else current += ch;
    }
    if (current.trim()) out.push(current.trim());
  }
  return out;
}

/** Tag balance check for renderer output (void elements and self-closing SVG tags excluded). */
function balanced(html) {
  const VOID = new Set(['input', 'br', 'img', 'hr', 'meta', 'link', 'col', 'source', 'wbr']);
  const stack = [];
  for (const m of html.matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*?(\/?)>/g)) {
    const [, closing, name, selfClosing] = m;
    const tag = name.toLowerCase();
    if (VOID.has(tag) || selfClosing) continue;
    if (!closing) stack.push(tag);
    else if (stack.pop() !== tag) return false;
  }
  return stack.length === 0;
}
const modifierTokens = (html, attr) => [...html.matchAll(new RegExp(`${attr}="([^"]*)"`, 'g'))].flatMap((m) => m[1].split(/\s+/).filter(Boolean));
const textOf = (html) => html.replace(/<[^>]*>/g, ' ');

// ---------------------------------------------------------------- module boundaries

test('blocks-ops imports only render-shared and charts (B-001)', () => {
  const imports = [...blocksSource.matchAll(/\bimport\b[^'"]*?from\s*['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)|\bimport\s+['"]([^'"]+)['"]/g)].map((m) => m[1] ?? m[2] ?? m[3]);
  assert.ok(imports.length > 0, 'blocks-ops should reuse render-shared helpers');
  for (const spec of imports) assert.ok(['./render-shared.mjs', './charts.mjs'].includes(spec), `unexpected import ${spec}`);
  assert.doesNotMatch(blocksSource, /\brequire\s*\(/);
});

test('styles-ops has no imports and exports only the ops stylesheet', () => {
  const imports = [...stylesSource.matchAll(/^\s*import\b.*$/gm)].map((m) => m[0]);
  for (const line of imports) assert.match(line, /import\s*\{\s*BREAKPOINTS\s*\}\s*from\s*['"]\.\/render-shared\.mjs['"]/);
  assert.equal(typeof OPS_STYLES, 'string');
  assert.ok(OPS_STYLES.length > 1000);
});

test('ops modules carry no colour, font-size, shadow or breakpoint literals (B-002)', () => {
  for (const [name, text] of [['blocks-ops.mjs', blocksSource], ['styles-ops.mjs', stylesSource], ['OPS_STYLES', OPS_STYLES]]) {
    assert.doesNotMatch(text, /#[0-9a-fA-F]{3,8}\b/, `${name}: no hex colour literal`);
    assert.doesNotMatch(text, /\b(?:rgb|rgba|hsl|hsla)\(/, `${name}: colours come from theme variables`);
    assert.doesNotMatch(text, /@media/, `${name}: no media queries`);
  }
  assert.doesNotMatch(OPS_STYLES, /font-size:\s*(?!var\(--pp-type-\d+\))/, 'font sizes come from the theme scale');
  assert.doesNotMatch(OPS_STYLES, /box-shadow:\s*(?!var\(--pp-shadow-(?:flat|raised|overlay)\)|none)/, 'shadows come from the theme');
  assert.doesNotMatch(OPS_STYLES, /gradient\(/, 'ops uses one flat accent, no gradients');
  const queries = [...OPS_STYLES.matchAll(/@container[^{]*/g)].map((m) => m[0].trim());
  assert.ok(queries.length >= 2, 'ops layouts reflow at both container breakpoints');
  for (const q of queries) assert.match(q, /^@container pattern \(max-width:(56\.25|43\.75)rem\)$/);
  assert.doesNotMatch(blocksSource, /\bstyle=/, 'renderers never emit inline styles');
});

test('every ops selector is scoped to the ops frame or an ops class', () => {
  const all = selectors(OPS_STYLES);
  assert.ok(all.length > 100);
  for (const sel of all) assert.ok(sel.startsWith('.pp-frame[data-profile="ops"]') || sel.startsWith('.pp-op-'), `unscoped selector: ${sel}`);
});

test('renderers are pure: no clock, randomness or process access', () => {
  assert.doesNotMatch(blocksSource, /\bDate\b|Math\.random|\bprocess\b/);
  for (const item of boundRegions()) {
    const a = render(item);
    const b = render(structuredClone(item));
    assert.equal(a, b, `${item.screen.id}/${item.region.id} renders identical bytes`);
  }
});

// ---------------------------------------------------------------- catalog fragment

test('ops fragment is valid and loads beside the legacy catalog', () => {
  assert.deepEqual(library.validateCatalogFragment(fragment, 'ops'), []);
  const ids = catalog.templates.map((t) => t.id);
  for (const t of fragment.templates) assert.ok(ids.includes(t.id), `${t.id} loads`);
  assert.equal(new Set(ids).size, ids.length, 'no template id collides with a legacy pattern');
  assert.equal(fragment.profile, 'ops');
});

test('one renderer per fragment block and no extra renderers', () => {
  assert.deepEqual(Object.keys(OPS_BLOCKS).sort(), fragment.blocks.map((b) => b.id).sort());
  for (const fn of Object.values(OPS_BLOCKS)) assert.equal(typeof fn, 'function');
  assert.ok(Object.isFrozen(OPS_BLOCKS));
});

test('new ops templates cover the AC-007 screens with portal surfaces and meaningful variants', () => {
  const required = ['op-approval-inbox', 'op-workflow', 'op-tasks', 'op-work-queue', 'op-calendar', 'op-kanban', 'op-notifications', 'op-audit-log', 'op-permissions', 'op-records', 'op-record', 'op-record-form'];
  assert.deepEqual(fragment.templates.map((t) => t.id).sort(), [...required].sort());
  const calendar = fragment.templates.find((t) => t.id === 'op-calendar');
  assert.deepEqual(calendar.variants.map((v) => v.id).sort(), ['agenda', 'month', 'week']);
  for (const t of fragment.templates) {
    assert.ok(t.surfaces.includes('enterprise-portal'), `${t.id} is an enterprise portal screen`);
    assert.ok(t.variants.length >= 1 && t.variants.length <= 4, `${t.id} has 1-4 variants`);
    for (const v of t.variants) {
      const regionIds = v.regions.map((r) => r.id);
      assert.ok(regionIds.includes('appbar'), `${t.id}/${v.id} has the application bar`);
      assert.ok(regionIds.includes('header'), `${t.id}/${v.id} has a page header`);
      assert.ok(regionIds.some((r) => !['appbar', 'nav', 'footer', ...PERSISTENT].includes(r)), `${t.id}/${v.id} has a data region`);
    }
    const base = t.states.filter((s) => !MODIFIERS.includes(s));
    assert.ok(base.includes('data') && base.includes('loading') && base.includes('error'), `${t.id} declares loading and error states`);
  }
});

test('legacy CRUD, master-detail, form, wizard, drawer, settings and hierarchy stay legacy patterns', () => {
  for (const id of ['op-list', 'op-detail', 'op-split', 'op-form', 'op-wizard', 'op-drawer', 'op-settings', 'op-hierarchy']) {
    const t = catalog.templates.find((x) => x.id === id);
    assert.ok(t, `${id} is still in the catalog`);
    assert.ok(!fragment.templates.some((x) => x.id === id), `${id} is not redefined by the ops fragment`);
  }
});

test('blocks declare only the modifiers they implement and cite blueprint evidence', () => {
  const cited = new Set();
  for (const b of fragment.blocks) {
    assert.ok(b.modifiers.every((m) => MODIFIERS.includes(m)), `${b.id} modifiers are known`);
    for (const stack of ['angular_core_ui', 'nextjs']) {
      const rows = b.component_refs[stack];
      assert.ok(Array.isArray(rows) && rows.length > 0, `${b.id} has ${stack} candidates`);
      for (const r of rows) {
        assert.equal(r.status, 'candidate');
        assert.ok(r.evidence_refs.length > 0, `${b.id} ${stack} cites evidence`);
        for (const ref of r.evidence_refs) {
          assert.ok(ref.startsWith(BLUEPRINT), `${b.id} ${stack}: ${ref} is pinned to the blueprint commit`);
          assert.ok(BLUEPRINT_PATHS.includes(ref.slice(BLUEPRINT.length)), `${b.id} ${stack}: ${ref} is a known blueprint file`);
          cited.add(ref.slice(BLUEPRINT.length));
        }
      }
    }
    assert.ok(b.component_refs.angular_core_ui.some((r) => r.evidence_refs.includes(`${BLUEPRINT}angular/ui-patterns.md`)), `${b.id} cites angular/ui-patterns.md`);
  }
  assert.deepEqual([...cited].sort(), [...BLUEPRINT_PATHS].sort(), 'every pinned blueprint file is cited and nothing else');
});

test('ops labels do not override shared or preview labels and every label a renderer needs exists', () => {
  for (const key of Object.keys(fragment.labels)) {
    assert.ok(!(key in SHARED_LABELS), `${key} collides with a shared label`);
    // State panel copy is the one deliberate override: ops replaces the generic preview wording.
    assert.ok(!(key in library.PREVIEW_LABELS) || /^state_/.test(key), `${key} collides with a preview label`);
  }
  const used = new Set([...blocksSource.matchAll(/label\(ctx, '([a-z_]+)'/g)].map((m) => m[1]));
  for (const state of ['done', 'current', 'upcoming', 'blocked', 'skipped']) used.add(`stage_${state}`);
  for (const key of used) assert.ok(key in labels, `label ${key} is defined`);
});

// ---------------------------------------------------------------- modifiers

test('each block emits every modifier it declares and none it does not', () => {
  const emitted = new Map(fragment.blocks.map((b) => [b.id, { when: new Set(), unless: new Set() }]));
  for (const item of boundRegions()) {
    const html = render(item);
    const entry = emitted.get(item.region.block);
    for (const m of modifierTokens(html, 'data-when-modifier')) entry.when.add(m);
    for (const m of modifierTokens(html, 'data-unless-modifier')) entry.unless.add(m);
  }
  for (const b of fragment.blocks) {
    const { when, unless } = emitted.get(b.id);
    for (const m of b.modifiers) assert.ok(when.has(m) || unless.has(m), `${b.id} emits markup keyed to ${m} with pack content`);
    for (const m of [...when, ...unless]) assert.ok(b.modifiers.includes(m), `${b.id} references undeclared modifier ${m}`);
  }
});

// ---------------------------------------------------------------- modifier behaviour per screen

const CONTROL_TAGS = new Set(['button', 'input', 'select', 'textarea', 'summary']);
const VOID_TAGS = new Set(['input', 'br', 'img', 'hr', 'meta', 'link', 'col', 'source', 'wbr', 'path']);
/** Every element in renderer markup with its ancestor chain (tags with parsed attributes); `name` is a control's accessible name. */
function elementsOf(html) {
  const stack = [];
  const out = [];
  for (const m of html.matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*?)(\/?)>/g)) {
    const [, closing, name, rawAttrs, selfClosing] = m;
    const tag = name.toLowerCase();
    if (closing) { stack.pop(); continue; }
    const attrs = Object.fromEntries([...rawAttrs.matchAll(/([a-z][a-z-]*)(?:="([^"]*)")?/g)].map((a) => [a[1], a[2] ?? '']));
    const node = { tag, attrs, classes: (attrs.class ?? '').split(/\s+/) };
    const text = tag === 'button' || tag === 'summary' ? html.slice(m.index + m[0].length, html.indexOf(`</${tag}>`, m.index)).replace(/<[^>]*>/g, '') : '';
    out.push({ node, chain: [...stack, node], text, name: attrs['aria-label'] || text.trim() || attrs.value || tag });
    if (!VOID_TAGS.has(tag) && !selfClosing) stack.push(node);
  }
  return out;
}
/** Every form control in renderer markup with its ancestor chain. */
const controlsOf = (html) => elementsOf(html).filter(({ node }) => CONTROL_TAGS.has(node.tag));
const tokens = (node, attr) => (node.attrs[attr] ?? '').split(/\s+/).filter(Boolean);
const hasClass = (chain, ...names) => chain.some((n) => names.some((c) => n.classes.includes(c)));
// dataTable (render-shared) draws row commands, selection and the bulk bar; styles-ops hides them for view-only tables.
const TABLE_READ_ONLY_RULE = '.pp-frame[data-profile="ops"][data-modifiers~="read-only"] .pp-op-table-region :is(.pp-row-actions,.pp-select,.pp-bulk-bar)';
/** Whether a control is hidden when the frame carries exactly the modifiers in `active`. */
function hiddenUnder(chain, active) {
  const byMarkup = chain.some((n) => tokens(n, 'data-when-modifier').some((m) => !active.includes(m)) || tokens(n, 'data-unless-modifier').some((m) => active.includes(m)));
  const byTableRule = hasClass(chain, 'pp-op-table-region') && ((active.includes('read-only') && hasClass(chain, 'pp-row-actions', 'pp-select', 'pp-bulk-bar'))
    || (active.includes('saving') && hasClass(chain, 'pp-row-actions', 'pp-bulk-bar')));
  return byMarkup || byTableRule;
}
// Controls that only change what is shown (search, filters, views, periods, sorting, paging, refresh) or open, export and message.
const VIEW_CONTROLS = ['pp-op-appbar', 'pp-op-nav', 'pp-filters', 'pp-op-toolbar', 'pp-op-period', 'pp-op-segments', 'pp-pagination', 'pp-op-banner', 'pp-sort', 'pp-op-card-open'];
// Page-header actions are view actions unless the pack marks them `restricted` (the mutating ones).
const restrictedHeaderActions = (screen, variant) => new Set(variant.regions.filter((r) => r.block === 'blk-op-page-header')
  .flatMap((r) => (screen.content.regions[r.id]?.actions ?? []).filter((a) => a.restricted === true).map((a) => a.label)));
const isViewControl = ({ chain, name }, restricted) => hasClass(chain, ...VIEW_CONTROLS) || (hasClass(chain, 'pp-op-header-actions') && !restricted.has(name));
const screenRegions = (screen) => {
  const template = fragment.templates.find((t) => t.id === screen.template);
  const variant = template.variants.find((v) => v.id === screen.variant);
  return { template, variant, html: variant.regions.map((region) => render({ region, slots: screen.content.regions[region.id] ?? {} })).join('') };
};
const opsScreens = allScreens.filter((s) => fragment.templates.some((t) => t.id === s.template));

test('view-only screens leave no enabled mutating control, alone or combined with another modifier', () => {
  assert.ok(OPS_STYLES.includes(`${TABLE_READ_ONLY_RULE},`) && /:has\(\.pp-row-actions\) thead tr>:last-child\{display:none\}/.test(OPS_STYLES), 'styles-ops hides dataTable commands and their header for view-only tables');
  let checked = 0;
  let restrictedSeen = 0;
  for (const screen of opsScreens) {
    const { template, variant, html } = screenRegions(screen);
    if (!template.states.includes('read-only')) continue;
    const restricted = restrictedHeaderActions(screen, variant);
    restrictedSeen += controlsOf(html).filter((c) => hasClass(c.chain, 'pp-op-header-actions') && restricted.has(c.name)).length;
    const others = template.states.filter((m) => MODIFIERS.includes(m) && m !== 'read-only');
    for (const active of [['read-only'], ...others.map((m) => ['read-only', m])]) {
      const live = controlsOf(html).filter((c) => !hiddenUnder(c.chain, active) && c.node.attrs.disabled === undefined
        && c.node.attrs.type !== 'search' && !isViewControl(c, restricted));
      assert.deepEqual(live.map((c) => c.name), [], `${screen.id} [${active.join(', ')}] leaves no live mutating control`);
      checked += 1;
    }
  }
  assert.ok(checked >= 30, `checked ${checked} screen and modifier combinations`);
  assert.ok(restrictedSeen > 0, 'the packs exercise restricted page-header actions');
});

test('view-only explains itself once per region', () => {
  let regions = 0;
  for (const item of boundRegions()) {
    const template = fragment.templates.find((x) => x.id === item.screen.template);
    if (!template?.states.includes('read-only')) continue;
    const notes = elementsOf(render(item)).filter(({ node }) => node.classes.includes('pp-op-note'));
    for (const active of [['read-only'], ...template.states.filter((m) => MODIFIERS.includes(m) && m !== 'read-only').map((m) => ['read-only', m])]) {
      assert.ok(notes.filter(({ chain }) => !hiddenUnder(chain, active)).length <= 1, `${item.screen.id}/${item.region.id} [${active.join(', ')}] shows at most one view-only note`);
    }
    if (notes.length) regions += 1;
  }
  assert.ok(regions >= 5, `${regions} regions carry a view-only note`);
});

test('every modifier a screen offers changes that screen, and view-only shows why controls are gone', () => {
  for (const screen of opsScreens) {
    const { template, variant, html } = screenRegions(screen);
    // The preview offers a modifier toggle only when a block of the variant declares it.
    const drawn = new Set(variant.regions.flatMap((r) => blockById.get(r.block).modifiers));
    const seen = new Set([...modifierTokens(html, 'data-when-modifier'), ...modifierTokens(html, 'data-unless-modifier')]);
    for (const m of template.states.filter((x) => MODIFIERS.includes(x) && drawn.has(x))) assert.ok(seen.has(m), `${screen.id} offers ${m} and its markup reacts to it`);
    if (drawn.has('read-only') && template.states.includes('read-only')) assert.ok(modifierTokens(html, 'data-when-modifier').includes('read-only'), `${screen.id} shows a view-only indicator`);
  }
});

test('saving locks the form and matrix: the visible copy is disabled and busy', () => {
  let checked = 0;
  let matrices = 0;
  for (const screen of opsScreens) {
    const { template, html } = screenRegions(screen);
    if (!template.states.includes('saving')) continue;
    const editors = controlsOf(html).filter(({ chain }) => hasClass(chain, 'pp-op-form', 'pp-op-matrix') && !hiddenUnder(chain, ['saving']));
    for (const c of editors) {
      assert.ok(c.node.attrs.disabled !== undefined, `${screen.id}: ${c.name} is disabled while saving`);
      assert.ok(c.chain.some((n) => n.attrs['aria-busy'] === 'true'), `${screen.id}: ${c.name} sits in a busy form or matrix while saving`);
    }
    // Outside saving nothing claims to be busy.
    const busy = elementsOf(html).filter(({ node }) => node.attrs['aria-busy'] === 'true');
    assert.deepEqual(busy.filter(({ chain }) => !hiddenUnder(chain, [])).map(({ node }) => node.attrs.id), [], `${screen.id}: nothing is busy before saving`);
    checked += editors.length;
    if (editors.some(({ chain }) => hasClass(chain, 'pp-op-matrix'))) matrices += 1;
  }
  assert.ok(checked > 0 && matrices > 0, 'saving screens have form and matrix controls');
});

const subsets = (items) => items.reduce((acc, m) => [...acc, ...acc.map((s) => [...s, m])], [[]]);

test('every modifier combination shows exactly one copy of each form, matrix and matrix cell, and busy copies are never invalid', () => {
  let panels = 0;
  for (const screen of opsScreens) {
    const { html } = screenRegions(screen);
    const elements = elementsOf(html);
    const groups = [
      ['pp-op-form-panel', ({ node }) => (node.tag === 'form' && node.classes.includes('pp-op-form')) || node.classes.includes('pp-op-readonly')],
      ['pp-op-matrix-panel', ({ node }) => node.classes.includes('pp-op-matrix-wrap')],
      ['pp-op-perm-cell', ({ node }) => node.classes.includes('pp-op-perm-edit') || node.classes.includes('pp-op-perm-view')],
    ];
    for (const [owner, isCopy] of groups) {
      const copies = elements.filter(isCopy);
      const owners = new Set(copies.map(({ chain }) => chain.findLast((n) => n.classes.includes(owner))));
      if (owner !== 'pp-op-perm-cell') panels += owners.size;
      for (const active of subsets(MODIFIERS)) {
        for (const o of owners) {
          // A cell counts only inside the matrix copy that is showing.
          if (owner === 'pp-op-perm-cell' && hiddenUnder(copies.find(({ chain }) => chain.includes(o)).chain.slice(0, -1), active)) continue;
          const shown = copies.filter(({ chain }) => chain.includes(o) && !hiddenUnder(chain, active));
          assert.equal(shown.length, 1, `${screen.id} [${active.join(', ')}]: one ${owner} copy is visible`);
        }
      }
    }
    for (const { node, chain } of elements.filter(({ chain }) => chain.some((n) => n.attrs['aria-busy'] === 'true'))) {
      assert.ok(node.attrs['aria-invalid'] === undefined && node.attrs['data-invalid'] === undefined && !node.classes.includes('pp-op-error') && !node.classes.includes('pp-op-alert'), `${screen.id}: the busy copy carries no invalid state`);
      assert.ok(!chain.some((n) => n.classes.includes('pp-op-readonly') || n.attrs['data-when-modifier']?.includes('read-only')), `${screen.id}: the busy copy is not a view-only copy`);
    }
  }
  assert.ok(panels >= 4, `${panels} forms and matrices checked`);
});

test('permission checkboxes are described by their scope, unsaved change and row error', () => {
  const item = boundRegions().find((x) => x.region.block === 'blk-op-permission-matrix');
  const html = render(item);
  const idSet = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  const elements = elementsOf(html);
  let changed = 0;
  let invalid = 0;
  let scoped = 0;
  for (const active of [[], ['validation']]) {
    const visible = elements.filter(({ chain }) => !hiddenUnder(chain, active));
    const boxes = visible.filter(({ node }) => node.tag === 'input' && node.attrs.type === 'checkbox');
    assert.ok(boxes.length > 10);
    for (const { node, chain } of boxes) {
      const refs = tokens(node, 'aria-describedby');
      for (const ref of refs) assert.ok(idSet.has(ref), `${node.attrs['aria-label']} describedby ${ref} exists`);
      const cell = chain.find((n) => n.classes.includes('pp-op-perm-cell'));
      if (cell.attrs['data-changed'] !== undefined) { changed += 1; assert.ok(refs.some((r) => r.endsWith('-changed')), `${node.attrs['aria-label']} is described as changed`); }
      if (node.attrs['aria-invalid'] === 'true') { invalid += 1; assert.ok(active.includes('validation') && refs.some((r) => r.endsWith('-error')), `${node.attrs['aria-label']} is invalid only in the validation scenario, described by its row error`); }
    }
    // Every visible scope text in an editable cell describes that cell's checkbox.
    for (const { node } of visible.filter(({ node: n, chain }) => n.classes.includes('pp-op-perm-scope') && hasClass(chain, 'pp-op-perm-edit'))) {
      scoped += 1;
      assert.ok(boxes.some((b) => tokens(b.node, 'aria-describedby').includes(node.attrs.id)), `scope ${node.attrs.id} describes its checkbox`);
    }
  }
  assert.ok(changed > 0 && invalid > 0 && scoped > 0, 'the pack exercises changed, scoped and invalid cells');
  // The change mark is a visible glyph, and the outline does not rely on the cell tint.
  assert.match(html, /<span class="pp-op-perm-changed" id="[^"]+"><svg class="pp-op-icon"/);
  assert.match(OPS_STYLES, /\.pp-op-perm-cell\[data-changed\]\{[^}]*outline:2px solid var\(--pp-accent\)/);
  assert.match(OPS_STYLES, /\.pp-op-item\[data-selected\]\{[^}]*border-inline-start-color:var\(--pp-accent\)/);
});

test('overlapping week events share their rows in side-by-side lanes', () => {
  const block = blockById.get('blk-op-calendar-week');
  const ctx = ctxFor('calendar');
  const ev = (start, end, title) => ({ start, end, title });
  const html = OPS_BLOCKS['blk-op-calendar-week'](block, { hours: ['08:00', '09:00', '10:00', '11:00', '12:00'], days: [{ label: 'Mon 14', events: [
    ev('08:00', '09:30', 'Inbound A'), ev('09:00', '10:00', 'Inbound B'), ev('09:30', '11:00', 'Inbound C'), ev('11:00', '11:10', 'Inbound D'), ev('11:15', '11:25', 'Inbound E'), ev('12:00', '12:30', 'Inbound F'),
  ] }] }, ctx);
  const blocks = [...html.matchAll(/<li class="pp-op-block"[^>]*data-row="(\d+)" data-span="(\d+)"(?: data-lane="(\d)" data-lanes="(\d)")?>.*?pp-op-block-title">([^<]+)/g)]
    .map(([, row, span, lane, lanes, title]) => ({ title, from: Number(row), to: Number(row) + Number(span), lane: lane === undefined ? null : Number(lane), lanes: lanes === undefined ? 1 : Number(lanes) }));
  assert.deepEqual(blocks.map((b) => b.title), ['Inbound A', 'Inbound B', 'Inbound C', 'Inbound D', 'Inbound E', 'Inbound F'], 'events stay in time order');
  for (const a of blocks) for (const b of blocks) {
    if (a === b || a.from >= b.to || b.from >= a.to) continue;
    assert.ok(a.lane !== null && b.lane !== null && a.lane !== b.lane, `${a.title} and ${b.title} overlap in rows and sit in different lanes`);
  }
  assert.equal(blocks.find((b) => b.title === 'Inbound F').lane, null, 'an event that overlaps nothing spans the whole day');
  for (const b of blocks.filter((x) => x.lane !== null)) assert.ok(OPS_STYLES.includes(`.pp-op-block[data-lanes="${b.lanes}"][data-lane="${b.lane}"]{grid-column:`), `lane ${b.lane} of ${b.lanes} is placed`);
  const dock = render(boundRegions().find((x) => x.screen.id === 'inv-dock-schedule' && x.region.block === 'blk-op-calendar-week'));
  assert.match(dock, /data-lane="1" data-lanes="2"/, 'the dock schedule pack exercises overlapping bookings');
});

test('a cluster with more overlapping events than lanes ends in a "+N more" item that lists the rest', () => {
  const block = blockById.get('blk-op-calendar-week');
  const ev = (start, end, title) => ({ start, end, title });
  const titles = ['Booking one', 'Booking two', 'Booking three', 'Booking four', 'Booking five'];
  const html = OPS_BLOCKS['blk-op-calendar-week'](block, { hours: ['08:00', '09:00', '10:00', '11:00'], days: [{ label: 'Fri 18', events: [
    ev('08:00', '10:00', titles[0]), ev('08:30', '09:30', titles[1]), ev('08:30', '10:30', titles[2]), ev('09:00', '10:00', titles[3]), ev('09:00', '11:00', titles[4]), ev('11:00', '11:30', 'Booking after'),
  ] }] }, ctxFor('calendar'));
  const items = [...html.matchAll(/<li class="(pp-op-block(?: pp-op-block-more)?)"[^>]*data-row="(\d+)" data-span="(\d+)"(?: data-lane="(\d)" data-lanes="(\d)")?>([\s\S]*?)<\/li>(?=<li class="pp-op-block|<\/ol>)/g)]
    .map(([, cls, row, span, lane, lanes, body]) => ({ more: cls.includes('more'), from: Number(row), to: Number(row) + Number(span), lane: lane === undefined ? null : Number(lane), lanes: lanes === undefined ? 1 : Number(lanes), body }));
  const more = items.filter((x) => x.more);
  assert.equal(more.length, 1, 'one "+N more" item for the crowded cluster');
  const lanes = items.find((x) => x.lane !== null).lanes;
  assert.ok(items.every((x) => x.lane === null || (x.lanes === lanes && x.lane < lanes)), 'the cluster keeps one lane count');
  // Every lane the renderer draws has a placement rule, so lanes never fall back to full width on top of each other.
  for (const x of items.filter((i) => i.lane !== null)) assert.ok(OPS_STYLES.includes(`.pp-op-block[data-lanes="${x.lanes}"][data-lane="${x.lane}"]{grid-column:`), `lane ${x.lane} of ${x.lanes} is placed`);
  const drawn = items.filter((x) => !x.more && x.lane !== null).map((x) => x.body.match(/pp-op-block-title">([^<]+)/)[1]);
  assert.match(more[0].body, new RegExp(`>\\+${titles.length - drawn.length} more<`), 'the item names how many events it holds, with the more_events label');
  const list = more[0].body.match(/<ul class="pp-sr-only">([\s\S]*)<\/ul>/);
  assert.ok(list, 'the events in "+N more" are listed for screen readers only');
  for (const title of titles) assert.ok(drawn.includes(title) !== list[1].includes(title), `${title} is drawn in a lane or listed in "+N more", not both`);
  // Once the week stacks into one column, the folded events are listed in full instead of the count.
  const overflow = [...html.matchAll(/<li class="pp-op-block pp-op-block-overflow"[^>]*>[\s\S]*?pp-op-block-title">([^<]+)/g)].map((m) => m[1]);
  assert.deepEqual(overflow.sort(), titles.filter((x) => !drawn.includes(x)).sort(), 'each folded event also has a stacked-layout item');
  assert.match(OPS_STYLES, /^\.pp-frame\[data-profile="ops"\] \.pp-op-block-overflow\{display:none\}$/m, 'stacked-layout items stay hidden in the time grid');
  assert.match(OPS_STYLES, /@container pattern \(max-width:56\.25rem\)\{[\s\S]*\.pp-op-week \.pp-op-block-overflow\{display:grid\}\n[^\n]*\.pp-op-week \.pp-op-block-more\{display:none\}/, 'the stacked layout swaps the count for the events');
  for (const a of items) for (const b of items) {
    if (a === b || a.from >= b.to || b.from >= a.to) continue;
    assert.ok(a.lane !== null && b.lane !== null && a.lane !== b.lane, 'nothing is drawn on top of anything else');
  }
  assert.equal(items.find((x) => x.body.includes('Booking after')).lane, null, 'a later event outside the cluster spans the whole day');
  assert.ok(OPS_STYLES.includes('.pp-op-block-more .pp-op-block-title{'), 'the "+N more" item is styled');
});

test('long statuses wrap beside names and titles instead of covering them', () => {
  // An approval step keeps a name column with a real basis; its status takes at most half the row and wraps.
  assert.match(OPS_STYLES, /\.pp-op-chain-text\{[^}]*flex:1 1 \d+rem;[^}]*min-width:0/);
  assert.match(OPS_STYLES, /\.pp-op-chain-status\{[^}]*flex:0 1 auto;[^}]*max-width:50%;min-width:0;[^}]*overflow-wrap:break-word/);
  // An agenda status column is capped, so the title column cannot collapse to nothing.
  assert.match(OPS_STYLES, /\.pp-op-agenda-event\{display:grid;grid-template-columns:5\.5rem minmax\(0,1fr\) fit-content\(\d+rem\);/);
  assert.match(OPS_STYLES, /\.pp-op-agenda-tag\{min-width:0;[^}]*overflow-wrap:break-word\}/);
});

test('add buttons in lanes and columns keep an accessible name within the button limit', () => {
  const add = 'Add a follow-up card for the regional finance controller, the procurement lead and the plant director before the review';
  const ctx = { ...ctxFor('board'), labels: { ...ctxFor('board').labels, add_card: add } };
  const lane = 'Lindqvist Marine Supply, Brightwater Logistics and Okafor Dental Group: renewals';
  assert.ok(`${add}: ${lane}`.length > 200 && add.length <= 120);
  const lanes = OPS_BLOCKS['blk-op-kanban-lanes'](blockById.get('blk-op-kanban-lanes'), { columns: ['Open'], lanes: [{ title: lane, cells: [[{ title: 'Renewal' }]] }] }, ctx);
  assert.ok(lanes.includes(`>${add}</button>`) && !lanes.includes(`aria-label="${add}: `), 'a name that would be too long falls back to the visible label');
  const board = OPS_BLOCKS['blk-op-kanban-board'](blockById.get('blk-op-kanban-board'), { columns: [{ title: 'Open', cards: [{ title: 'Renewal' }] }] }, ctx);
  assert.ok(board.includes(`aria-label="${add}: Open"`), 'a short column keeps the label and column name');
});

test('landmarks and scrolling regions are named, and visible regions never share a name', () => {
  const appbar = boundRegions().find((x) => x.region.block === 'blk-op-appbar' && x.slots.search_scope);
  assert.match(render(appbar), /<div class="pp-op-appbar-search" role="search" aria-label="[^"]+">/, 'the app bar search landmark is named');
  let regions = 0;
  for (const screen of opsScreens) {
    const elements = elementsOf(screenRegions(screen).html).filter(({ node }) => node.attrs.role === 'region');
    for (const active of [[], ...MODIFIERS.map((m) => [m])]) {
      const names = elements.filter(({ chain }) => !hiddenUnder(chain, active)).map(({ node }) => node.attrs['aria-label']);
      regions += names.length;
      assert.equal(new Set(names).size, names.length, `${screen.id} [${active.join(', ')}]: visible regions have distinct names (${names.join(' | ')})`);
    }
  }
  assert.ok(regions > 0);
  const history = screenRegions(allScreens.find((s) => s.id === 'crm-account-history')).html;
  assert.ok((history.match(/class="pp-op-compare-wrap" role="region"/g) ?? []).length >= 2, 'the account history has several change tables');
});

test('swimlane boards keep a minimum width for every column count they render', () => {
  for (let k = 1; k <= 6; k += 1) assert.match(OPS_STYLES, new RegExp(`\\.pp-op-lanes\\[data-columns="${k}"\\]\\{min-width:\\d+rem\\}`), `${k} columns have a minimum width`);
  assert.match(OPS_STYLES, /@container pattern \(max-width:43\.75rem\)\{[\s\S]*\.pp-op-lanes\[data-columns\]\{min-width:0\}/, 'phones drop the minimum width');
  const block = blockById.get('blk-op-kanban-lanes');
  const html = OPS_BLOCKS['blk-op-kanban-lanes'](block, { columns: ['A', 'B', 'C', 'D', 'E', 'F', 'G'], lanes: [{ title: 'Lane', cells: [[{ title: 'Card' }]] }] }, ctxFor('board'));
  assert.match(html, /data-columns="6"/, 'the board renders at most six columns, each with a width rule');
});

test('long status text and malformed pagination do not break a block', () => {
  const statusText = 'Waiting for the regional finance controller to confirm the revised budget line before release';
  assert.ok(statusText.length > 80);
  const detail = OPS_BLOCKS['blk-op-record-detail'](blockById.get('blk-op-record-detail'), { record: { title: 'Requisition PR-2291', fields: [{ label: 'Status', value: statusText, role: 'status' }] } }, ctxFor('request'));
  assert.ok(detail.includes(statusText) && !/pp-badge[^>]*>Waiting for the regional/.test(detail), 'long status text stays plain text');
  const stats = OPS_BLOCKS['blk-op-stat-strip'](blockById.get('blk-op-stat-strip'), { items: [{ label: 'Open', value: '12', note: statusText, tone: 'warning' }] }, ctxFor('summary'));
  assert.ok(stats.includes(statusText));
  // Status objects over the tag limit fall back to plain text instead of disappearing.
  const header = OPS_BLOCKS['blk-op-page-header'](blockById.get('blk-op-page-header'), { title: 'Requisition PR-2291', status: { text: statusText, tone: 'warning' } }, ctxFor('header'));
  assert.ok(header.includes(statusText) && !header.includes(`data-tone="warning">${statusText}`), 'a long status stays visible as plain text');
  const record = OPS_BLOCKS['blk-op-record-detail'](blockById.get('blk-op-record-detail'), { record: { title: 'Requisition PR-2291', code: 'PR-2291', status: statusText } }, ctxFor('request'));
  assert.ok(record.includes(statusText), 'a long status string stays visible');
  // A tag up to its 80-character limit wraps inside the frame instead of overflowing it.
  assert.match(OPS_STYLES, /\.pp-frame\[data-profile="ops"\] \.pp-tag\{max-width:100%;white-space:normal;overflow-wrap:[a-z-]+\}/);
  const tableSlots = { table: { caption: 'Picks', columns: [{ id: 'code', label: 'Pick', role: 'id' }], rows: [['PCK-55120']] } };
  const tableBlock = blockById.get('blk-op-record-table');
  for (const pagination of [{ page: 3, pages: 2 }, { page: 1, pages: 2, total: -4 }, { page: 'one', pages: 2 }]) {
    const out = OPS_BLOCKS['blk-op-record-table'](tableBlock, { ...tableSlots, pagination }, ctxFor('queue'));
    assert.ok(out.includes('PCK-55120') && !out.includes('pp-pagination'), `invalid pagination ${JSON.stringify(pagination)} is dropped`);
  }
});

// Strict rendering needs the whole shipped catalog (themes included), not only the ops fragment.
const shipped = library.loadCatalogV2();

test('strict rendering rejects a malformed required table, and the preview marks it instead of dropping it', () => {
  const screen = allScreens.find((s) => s.id === 'inv-pick-queue');
  const broken = structuredClone(screen);
  broken.content.regions.queue.table.rows[0] = ['PCK-55120'];
  const design = renderTemplate.designForScreen(broken, { catalog: shipped });
  assert.throws(() => renderTemplate.assertDesignRenders(design, { catalog: shipped }), (error) => error instanceof TypeError && /Region queue \(blk-op-record-table\)/.test(error.message) && /Invalid data table rows/.test(error.message));
  const preview = renderTemplate.renderDesignDocument(design, { catalog: shipped });
  assert.match(preview, /<p class="pp-op-invalid" role="note">This content could not be shown: Invalid data table rows<\/p>/, 'the non-strict preview shows the rejected table');
  // Optional pagination drops quietly in a preview but still fails the strict check.
  const pager = structuredClone(screen);
  pager.content.regions.queue.pagination = { page: 9, pages: 7 };
  const pagerDesign = renderTemplate.designForScreen(pager, { catalog: shipped });
  const pagerPreview = renderTemplate.renderDesignDocument(pagerDesign, { catalog: shipped });
  assert.ok(pagerPreview.includes('PCK-55120') && !pagerPreview.includes('class="pp-op-invalid"') && !pagerPreview.includes('class="pp-pagination"'), 'malformed pagination alone keeps the table, drops the pager and adds no note');
  assert.throws(() => renderTemplate.assertDesignRenders(pagerDesign, { catalog: shipped }), (error) => error instanceof TypeError && /Region queue/.test(error.message));
  // Only rejected content is caught: any other error still propagates in a preview.
  const block = blockById.get('blk-op-record-table');
  const trap = { get caption() { throw new RangeError('trap'); } };
  assert.throws(() => OPS_BLOCKS['blk-op-record-table'](block, { table: trap }, ctxFor('queue')), RangeError);
  assert.ok(OPS_STYLES.includes('.pp-op-invalid{'), 'the note is styled');
});

test('labels longer than a button allows drop the button in a preview and fail strict rendering', () => {
  const long = 'L'.repeat(150);
  // The saving label is used only when a screen gives no saving text of its own.
  const savingSlot = (screen) => Object.values(screen.content.regions).some((r) => typeof r.saving === 'string');
  for (const [id, key] of [['sales-pipeline', 'add_card'], ['erp-requisition-approvals', 'refresh'], ['inv-dock-schedule', 'period_today'], ['erp-requisition-approvals', 'saving'], ['hrm-access-matrix', 'saving'], ['erp-approver-role', 'saving']]) {
    const screen = allScreens.find((s) => s.id === id);
    const design = renderTemplate.designForScreen(screen, { catalog: shipped, labels: { [key]: long } });
    const preview = renderTemplate.renderDesignDocument(design, { catalog: shipped });
    assert.ok(!preview.includes(`>${long}</button>`), `${id}: the ${key} button is left out of the preview`);
    if (key === 'saving' && savingSlot(screen)) assert.equal(renderTemplate.assertDesignRenders(design, { catalog: shipped }), true, `${id}: its own saving text is used`);
    else assert.throws(() => renderTemplate.assertDesignRenders(design, { catalog: shipped }), (error) => error instanceof TypeError && /A button label is longer than 120 characters/.test(error.message), `${id}: strict rendering names the long ${key} label`);
  }
  const html = OPS_BLOCKS['blk-op-filter-bar'](blockById.get('blk-op-filter-bar'), { period: { text: 'Week of 14 Dec 2026' } }, { ...ctxFor('toolbar'), labels: { ...ctxFor('toolbar').labels, period_today: long } });
  assert.ok(html.includes('Week of 14 Dec 2026') && !html.includes(long), 'the period keeps its label and drops the Today button');
  const formSlots = { form: { fields: [{ id: 'note', label: 'Note', type: 'text' }] }, actions: [{ label: 'Submit', kind: 'primary' }] };
  const longSaving = { ...ctxFor('form'), labels: { ...ctxFor('form').labels, saving: long } };
  const form = OPS_BLOCKS['blk-op-form-panel'](blockById.get('blk-op-form-panel'), formSlots, longSaving);
  assert.ok(form.includes('>Submit</button>') && !form.includes(long), 'a long saving label drops only the saving button');
  assert.throws(() => OPS_BLOCKS['blk-op-form-panel'](blockById.get('blk-op-form-panel'), formSlots, { ...longSaving, strict: true }), /longer than 120 characters/);
  assert.throws(() => OPS_BLOCKS['blk-op-filter-bar'](blockById.get('blk-op-filter-bar'), { period: { text: 'Week of 14 Dec 2026' } }, { ...ctxFor('toolbar'), strict: true, labels: { ...ctxFor('toolbar').labels, period_today: long } }), /longer than 120 characters/);
});

// ---------------------------------------------------------------- phase 4 review repairs

const docFor = (screen, base = 'data', modifiers = []) => renderTemplate.renderDesignDocument(renderTemplate.designForScreen(screen, { catalog: shipped, state: { base, modifiers } }), { catalog: shipped });
const regionHtml = (html, id) => html.match(new RegExp(`<(?:section|div) class="pp-region" id="${id}"[\\s\\S]*?(?=<(?:section|div) class="pp-region" id=|<section class="pp-state-panel"|</main>)`))?.[0] ?? '';

test('state panels speak to the user: what is missing, the next step and whom to ask (UX-P4-01)', () => {
  const designer = /approved content|adjust your search|replace this sample|sample content|placeholder/i;
  for (const key of ['state_empty_title', 'state_empty', 'state_no_results_title', 'state_no_results', 'state_no_results_action', 'state_error_title', 'state_error', 'state_permission_denied_title', 'state_permission_denied', 'state_permission_denied_action']) {
    assert.ok(typeof fragment.labels[key] === 'string' && !designer.test(fragment.labels[key]), `ops label ${key} is user-facing copy`);
  }
  for (const template of fragment.templates) {
    // A no-results state needs a search or filter bar in every variant that can show it.
    if (template.states.includes('no-results')) for (const v of template.variants) assert.ok(v.regions.some((r) => r.block === 'blk-op-filter-bar'), `${template.id}/${v.id} offers no-results with a filter bar`);
  }
  let actions = 0;
  for (const screen of opsScreens) {
    const template = fragment.templates.find((x) => x.id === screen.template);
    for (const base of template.states.filter((s) => ['empty', 'no-results', 'error', 'permission-denied'].includes(s))) {
      const panel = docFor(screen, base).match(new RegExp(`<section class="pp-state-panel" data-state-panel="${base}"[^>]*>([\\s\\S]*?)</section>`));
      assert.ok(panel && /<h2>[^<]+<\/h2>/.test(panel[1]) && /<p>[^<]+<\/p>/.test(panel[1]), `${screen.id} ${base}: the panel has a title and text`);
      assert.doesNotMatch(panel[1], designer, `${screen.id} ${base}: no designer-facing copy`);
      if (base === 'permission-denied') assert.match(panel[1], /Ask [^<]+/, `${screen.id}: denied says whom to ask`);
      if (/data-state-action/.test(panel[1])) actions += 1;
    }
    if (screen.labels?.state_empty_action) assert.ok(template.states.includes('empty'), `${screen.id}: an empty action needs an empty state`);
    // Each screen names who grants access to its own records instead of the generic fallback.
    if (template.states.includes('permission-denied')) assert.match(screen.labels?.state_permission_denied ?? '', /Ask [^.]+\./, `${screen.id}: its own denied copy says whom to ask`);
  }
  assert.ok(actions >= 20, `${actions} state panels offer a next step`);
});

test('permissioned page actions are restricted, and loading leaves no live page action (UX-P4-02)', () => {
  for (const screen of opsScreens) {
    for (const a of screen.content.regions.header?.actions ?? []) {
      if (a.kind === 'primary' || /^(New|Add|Book|Schedule|Request|Release|Duplicate|Delegate|Message)\b|^Alert settings$/.test(a.label)) assert.equal(a.restricted, true, `${screen.id}: ${a.label} is restricted`);
    }
    const loading = docFor(screen, 'loading');
    for (const id of ['header', 'filters', 'toolbar']) {
      const live = [...regionHtml(loading, id).matchAll(/<(button|input|select|textarea)\b[^>]*>/g)].filter((m) => !/\sdisabled\b/.test(m[0]));
      assert.deepEqual(live.map((m) => m[0]), [], `${screen.id} loading: ${id} controls are disabled`);
    }
  }
});

test('every ops variant keeps the app navigation, and every pack screen marks its own section (UX-P4-03)', () => {
  for (const template of fragment.templates) for (const v of template.variants) assert.ok(v.regions.some((r) => r.id === 'nav' && r.block === 'blk-op-nav'), `${template.id}/${v.id} has the nav region`);
  for (const screen of opsScreens) {
    const items = screen.content.regions.nav?.items ?? [];
    assert.equal(items.filter((i) => i.active === true).length, 1, `${screen.id} marks one current section`);
  }
});

test('task completion and selection are separate controls (UX-P4-14), and view-only tasks say why (UX-P4-24)', () => {
  const item = boundRegions().find((x) => x.screen.id === 'hrm-tasks' && x.region.block === 'blk-op-task-list');
  const controls = controlsOf(render(item));
  const shown = (active) => controls.filter((c) => !hiddenUnder(c.chain, active)).map((c) => c.name);
  assert.ok(shown([]).some((n) => /^Mark HRT-311 complete$/.test(n)) && !shown([]).some((n) => /^Select HRT-311$/.test(n)));
  assert.ok(shown(['bulk-select']).includes('Mark HRT-311 complete') && shown(['bulk-select']).includes('Select HRT-311'), 'bulk-select adds selection next to completion');
  // Completion is a round pressed-state toggle; selection is the square checkbox, so the two never look alike.
  assert.equal(controls.find((c) => c.name === 'Mark HRT-311 complete').node.tag, 'button');
  assert.match(render(item), /<button type="button" class="pp-op-complete" data-unless-modifier="read-only" aria-pressed="false" aria-label="Mark HRT-311 complete">/);
  for (const c of controls.filter((x) => x.node.tag === 'input')) assert.equal(c.chain.at(-2).tag, 'label', `${c.name}: the whole hit area toggles the box`);
  const notes = elementsOf(render(item)).filter(({ node, chain }) => node.classes.includes('pp-op-note') && !hiddenUnder(chain, ['read-only']));
  assert.equal(notes.length, 1);
  assert.match(render(item), /class="pp-op-note"[^>]*>[\s\S]*?HR operations owns these tasks/);
});

test('bulk reject asks for the shared comment a single reject needs and shows the selected total (UX-P4-15)', () => {
  const html = render(boundRegions().find((x) => x.screen.id === 'erp-requisition-approvals' && x.region.id === 'queue'));
  const bar = html.match(/<div class="pp-bulk-bar pp-op-bulk"[\s\S]*?<\/div><\/div>/)[0];
  assert.match(bar, /data-when-modifier="bulk-select"/);
  assert.match(bar, /<span class="pp-op-bulk-total">Total 10,115\.40 USD<\/span>/);
  assert.match(bar, /<textarea[^>]*required aria-describedby="r-queue-bulk-comment-hint"><\/textarea>/);
  assert.match(bar, /Reject selected/);
});

test('pack content stays consistent: legend words, role limits, SLA counts, picker commands and no preselected decision (UX-P4-19, J1)', () => {
  const hrm = packs.hrm.screens.find((s) => s.id === 'hrm-leave-calendar').content.regions.calendar;
  const legendWords = hrm.legend.map((l) => l.text);
  const events = hrm.weeks.flat().flatMap((d) => d?.events ?? []).map((ev) => ev.title.split(' · ')[1]).filter(Boolean);
  for (const kind of new Set(events)) assert.ok(legendWords.some((w) => kind.toLowerCase().includes(w.toLowerCase()) || w.toLowerCase().split(/ or | and /).some((p) => kind.toLowerCase().startsWith(p))), `${kind} is a legend category`);
  const role = packs.erp.screens.find((s) => s.id === 'erp-approver-role').content.regions;
  assert.ok(!role.members.table.rows.some((r) => r[0] === 'Martin Kowalski'), 'the plant director is not in the 10,000 USD role');
  assert.match(role.header.context, new RegExp(`^${role.members.table.rows.length} members`));
  const crm = packs.crm.screens.find((s) => s.id === 'crm-case-queue').content.regions.summary.items;
  assert.ok(crm.some((i) => /breached/i.test(i.note ?? '')), 'the SLA count includes the breached case');
  const pick = packs.inventory.screens.find((s) => s.id === 'inv-pick-queue').content.regions.queue.table;
  assert.deepEqual(pick.columns.slice(0, 4).map((c) => c.id), ['pick', 'status', 'cutoff', 'picker'], 'the decisive columns lead');
  assert.deepEqual(pick.row_actions.map((a) => a.label), ['Set picker']);
  const followUps = packs.crm.screens.find((s) => s.id === 'crm-follow-ups').content.regions.tasks.table;
  assert.deepEqual(followUps.columns.slice(0, 4).map((c) => c.id), ['code', 'title', 'due', 'priority'], 'due and priority lead, ahead of the pinned row command');
  for (const screen of opsScreens) for (const region of Object.values(screen.content.regions)) for (const field of region.form?.fields ?? []) {
    if (field.type === 'radio' && field.id === 'decision') assert.equal(field.value, undefined, `${screen.id}: no decision is preselected`);
  }
});

test('kanban cards open their record and move without dragging (VIS-04)', () => {
  for (const item of boundRegions().filter((x) => ['blk-op-kanban-board', 'blk-op-kanban-lanes'].includes(x.region.block))) {
    const html = render(item);
    const cards = html.split('<li class="pp-op-card">').slice(1);
    assert.ok(cards.length > 4);
    for (const card of cards) {
      assert.match(card, /<button type="button" class="pp-op-card-open">[^<]+<\/button>/);
      assert.match(card, /<button aria-haspopup="menu" type="button" class="pp-btn" data-kind="ghost" aria-label="Move to…, [^"]+" data-unless-modifier="read-only">Move to…<\/button>/);
    }
  }
});

test('calendar events name their category in words, not colour alone (VIS-21)', () => {
  for (const item of boundRegions().filter((x) => ['blk-op-calendar-month', 'blk-op-calendar-week'].includes(x.region.block))) {
    const html = render(item);
    const kinds = new Set((item.slots.legend ?? []).map((l) => l.text.toLowerCase()));
    for (const m of html.matchAll(/<li class="pp-op-(?:event|block)"[\s\S]*?<\/li>/g)) {
      const text = m[0].replace(/<[^>]+>/g, ' ').toLowerCase();
      assert.ok([...kinds].some((k) => k.split(/ or | and /).some((p) => text.includes(p))), `${item.screen.id}: "${text.trim().slice(0, 60)}" names its category`);
    }
  }
});

test('phone and focus rules: control edges, matrix scroll padding and stacking, sticky row commands, wrapping period and nav, touch targets (VIS-02/03/05/06/07/10/11/15, UX-P4-13)', () => {
  const css = OPS_STYLES;
  const phone = css.slice(css.indexOf('@container pattern (max-width:43.75rem){'));
  assert.doesNotMatch(css, /pp-op-appbar-search \.pp-input\{[^}]*transparent/, 'the app bar search has a visible edge');
  assert.match(css, /\.pp-input,[^{]*\.pp-chip:not\(\[aria-pressed=true\]\),[^{]*\.pp-btn\[data-kind=secondary\],[^{]*\.pp-op-choice\{border-color:var\(--pp-control-border\)\}/);
  assert.match(css, /\.pp-op-matrix-wrap\{scroll-padding-inline-start:15rem\}/, 'focus scrolling clears the sticky name column');
  assert.match(css, /\.pp-op-perm-group th>span\{position:sticky;inset-inline-start:/, 'group headings stay in view');
  assert.match(css, /:is\(\.pp-op-board,\.pp-op-lanes-wrap,\.pp-table-wrap,\.pp-op-compare-wrap,\.pp-op-nav\) :focus-visible\{outline-offset:-2px\}/, 'focus rings inside scrollers are not clipped');
  assert.match(css, /\.pp-data-table:has\(\.pp-row-actions\) tbody tr>:last-child\{position:sticky;inset-inline-end:0/, 'the row command stays in view while a wide table scrolls');
  assert.match(phone, /\.pp-data-table:has\(\.pp-row-actions\) :is\(thead,tbody\) tr>:last-child\{position:static\}/, 'phones keep the decisive leading columns uncovered');
  assert.match(phone, /\.pp-op-period\{flex-wrap:wrap\}/);
  assert.match(phone, /\.pp-op-nav,[^{]*\.pp-op-nav-list\{flex-wrap:wrap\}/, 'the phone nav wraps instead of scrolling items off-screen');
  assert.match(phone, /\.pp-op-matrix tbody tr:not\(\.pp-op-perm-group\)\{display:grid/, 'the phone matrix stacks every role under its permission');
  assert.match(phone, /\.pp-op-perm-cell::before\{content:attr\(data-label\)/);
  assert.match(phone, /:is\(\.pp-sort,\.pp-drill,\.pp-op-segment,\.pp-op-choice,\.pp-op-breadcrumb a,\.pp-op-card-open,\.pp-op-alert a\)\{[^}]*min-height:2\.75rem/, 'touch targets reach 44px');
  assert.match(phone, /:is\(\.pp-op-item-select,\.pp-op-task-check,\.pp-op-perm-edit\)\{min-width:2\.75rem;min-height:2\.75rem/);
  const matrix = render(boundRegions().find((x) => x.region.block === 'blk-op-permission-matrix'));
  for (const m of matrix.matchAll(/<td class="pp-op-perm-cell"([^>]*)>/g)) assert.match(m[1], /data-label="[^"]+"/, 'each cell carries its role for the stacked layout');
  assert.match(matrix, /aria-label="Permissions by role, table"/, 'the table region is named apart from its panel (VIS-14)');
});

test('every shipped ops design passes strict rendering in every base state', () => {
  for (const screen of opsScreens) assert.equal(renderTemplate.assertDesignRenders(renderTemplate.designForScreen(screen, { catalog: shipped }), { catalog: shipped }), true, screen.id);
});

test('the record list, detail and form succeed the legacy patterns in the v2 shell, and the legacy patterns stay as they were (UX-P4-04)', () => {
  const successor = { 'op-records': 'op-list', 'op-record': 'op-detail', 'op-record-form': 'op-form' };
  for (const [id, legacyId] of Object.entries(successor)) {
    const t = fragment.templates.find((x) => x.id === id);
    const legacy = catalog.templates.find((x) => x.id === legacyId);
    assert.ok(legacy?.legacy_pattern, `${legacyId} is still a legacy pattern`);
    for (const key of ['jobs', 'data_shapes', 'layout_family', 'surfaces']) assert.deepEqual(t[key], legacy[key], `${id} keeps the ${key} of ${legacyId}`);
    for (const d of legacy.domains) assert.ok(t.domains.includes(d), `${id} keeps domain ${d}`);
    for (const v of t.variants) assert.deepEqual(v.regions.slice(0, 3).map((r) => r.block), ['blk-op-appbar', 'blk-op-nav', 'blk-op-page-header'], `${id}/${v.id} uses the v2 shell`);
  }
  const variantsOf = (id) => fragment.templates.find((x) => x.id === id).variants;
  const blocksOf = (id, v) => variantsOf(id).find((x) => x.id === v).regions.map((r) => r.block);
  assert.deepEqual(variantsOf('op-records').map((v) => v.id), ['standard', 'summary']);
  assert.ok(!blocksOf('op-records', 'standard').includes('blk-op-stat-strip') && blocksOf('op-records', 'summary').includes('blk-op-stat-strip'), 'summary adds the stat strip');
  for (const v of ['standard', 'summary']) assert.ok(blocksOf('op-records', v).includes('blk-op-filter-bar') && blocksOf('op-records', v).includes('blk-op-record-table'));
  assert.deepEqual(variantsOf('op-record').map((v) => v.id), ['overview', 'tabs']);
  for (const v of ['overview', 'tabs']) assert.ok(blocksOf('op-record', v).includes('blk-op-record-detail') && blocksOf('op-record', v).includes('blk-op-activity-timeline'));
  assert.deepEqual(variantsOf('op-record-form').map((v) => v.id), ['sections', 'compact']);
  for (const v of ['sections', 'compact']) assert.ok(blocksOf('op-record-form', v).includes('blk-op-form-panel'));
  // No-results is offered only where every variant can filter.
  for (const x of fragment.templates.filter((y) => y.states.includes('no-results'))) assert.ok(x.variants.every((v) => v.regions.some((r) => r.block === 'blk-op-filter-bar')), `${x.id} offers no results only with a filter bar in every variant`);
  assert.deepEqual(Object.keys(successor).map((id) => fragment.templates.find((x) => x.id === id).states.includes('no-results')), [true, false, false]);
  // The side rail wraps below the main column without a breakpoint, and the visual order stays the DOM order.
  assert.match(OPS_STYLES, /\.pp-layout:is\(\[data-template="op-record"\],\[data-template="op-record-form"\]\[data-variant="sections"\]\)\[data-variant\] \.pp-content\{display:flex;flex-wrap:wrap/, 'record and form sections wrap their side rail');
  assert.match(OPS_STYLES, /:is\(\[data-region="activity"\],\[data-region="route"\]\)\{flex:1 1 18rem\}/, 'the rail keeps 18rem before it wraps');
  assert.doesNotMatch(OPS_STYLES, /[;{]order:/, 'no region is reordered visually');
  // AC-024: the legacy library is unchanged.
  const legacyTemplates = catalog.templates.filter((x) => x.legacy_pattern);
  assert.equal(legacyTemplates.length, 22);
  assert.equal(legacyTemplates.reduce((n, x) => n + x.variants.length, 0), 42);
  assert.deepEqual(['op-list', 'op-detail', 'op-form'].map((id) => catalog.templates.find((x) => x.id === id).variants.map((v) => v.id)), [['standard', 'summary'], ['overview', 'tabs'], ['compact', 'sections', 'line-items']]);
  // The six former legacy screens now use the record templates and mark their own section.
  const moved = {
    'crm-accounts': ['op-records', 'standard', 'Accounts'], 'inv-stock-items': ['op-records', 'standard', 'Stock'], 'sales-orders': ['op-records', 'summary', 'Orders'],
    'erp-requisition-form': ['op-record-form', 'sections', 'Purchase orders'], 'hrm-employee': ['op-record', 'tabs', 'People'], 'sales-order-detail': ['op-record', 'overview', 'Orders'],
  };
  for (const [id, [template, variant, section]] of Object.entries(moved)) {
    const s = allScreens.find((x) => x.id === id);
    assert.deepEqual([s.template, s.variant], [template, variant], `${id} uses ${template}/${variant}`);
    assert.equal(s.content.pattern, undefined, `${id} has no legacy pattern content`);
    assert.deepEqual(s.content.regions.nav.items.filter((i) => i.active).map((i) => i.label), [section], `${id} marks ${section} current`);
    assert.ok(Object.keys(s.labels ?? {}).some((k) => k === 'state_permission_denied'), `${id} says whom to ask for access`);
  }
});

// ---------------------------------------------------------------- phase 5 UX re-review (UX-R)

const DESTRUCTIVE_WORDS = /^(Discard|Remove|Reject|Delete|Archive)\b/;
const textById = (html, id) => {
  const m = new RegExp(`id="${id}"[^>]*>([\\s\\S]*?)</p>`).exec(html);
  return m ? m[1].replace(/<[^>]*>/g, '').trim() : '';
};
test('destructive actions carry the danger kind, the handoff marker and a confirm step or undo note (UX-R-02)', () => {
  let confirms = 0;
  let undos = 0;
  const seen = new Set();
  for (const screen of opsScreens) {
    const { html } = screenRegions(screen);
    const els = elementsOf(html);
    for (const c of els.filter(({ node }) => node.tag === 'button' || node.tag === 'summary')) {
      const inPanel = hasClass(c.chain.slice(0, -1), 'pp-op-confirm-panel');
      const kind = c.node.attrs['data-kind'];
      if (DESTRUCTIVE_WORDS.test(c.name)) assert.equal(kind, 'danger', `${screen.id}: ${c.name} has the danger kind`);
      if (kind !== 'danger' || inPanel) continue;
      const guard = c.node.attrs['data-destructive'];
      assert.ok(['confirm', 'undo'].includes(guard), `${screen.id}: ${c.name} is marked data-destructive`);
      const target = c.node.attrs['aria-describedby'];
      assert.ok(target && textById(html, target).split(/\s+/).length >= 6, `${screen.id}: ${c.name} is described by its consequence`);
      const note = els.find(({ node }) => node.attrs.id === target).node;
      if (guard === 'undo') {
        assert.ok(note.classes.includes('pp-op-undo'), `${screen.id}: ${c.name} says how to undo`);
        undos += 1;
      } else if (c.node.tag === 'summary') {
        const details = c.chain.at(-2);
        assert.ok(details.tag === 'details' && details.classes.includes('pp-op-confirm'), `${screen.id}: ${c.name} opens an inline confirm step`);
        assert.ok(els.some(({ node, chain }) => chain.includes(details) && node.tag === 'button' && node.attrs['data-kind'] === 'danger'), `${screen.id}: the confirm step of ${c.name} commits with a danger button`);
        confirms += 1;
      } else {
        assert.ok(note.classes.includes('pp-op-consequence'), `${screen.id}: ${c.name} names what is lost`);
      }
      seen.add(`${screen.id}|${c.name.split(':')[0]}|${guard}`);
    }
  }
  for (const key of ['erp-requisition-form|Discard draft|confirm', 'erp-requisition-form|Discard my changes|confirm', 'erp-approver-role|Remove|confirm', 'erp-approver-role|Remove from role|confirm',
    'erp-requisition-approvals|Reject selected|confirm', 'hrm-access-matrix|Discard|confirm', 'crm-notifications|Archive|undo']) assert.ok(seen.has(key), `${key} is guarded`);
  assert.ok(confirms >= 5 && undos >= 1, `${confirms} confirm steps and ${undos} undo notes`);
  // Outside the data state there is nothing to act on: the trigger is a disabled danger button that opens nothing.
  const form = allScreens.find((s) => s.id === 'erp-requisition-form');
  const header = { region: { id: 'header', block: 'blk-op-page-header' }, slots: form.content.regions.header };
  for (const state of ['loading', 'error']) {
    const html = render(header, state);
    assert.match(html, /<button type="button" class="pp-btn" data-kind="danger" disabled[^>]*data-destructive="confirm"[^>]*>Discard draft<\/button>/, `${state}: Discard draft is disabled`);
    assert.doesNotMatch(html, /<details/, `${state}: no confirm step opens`);
  }
});

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const sortKey = (cell) => {
  const text = String(typeof cell === 'object' && cell !== null ? cell.text : cell).trim();
  let m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(text);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  m = /^(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)(?: (\d{4}))?$/.exec(text);
  if (m) return Date.UTC(Number(m[3] ?? 2026), MONTHS.indexOf(m[2]), Number(m[1]));
  const n = Number(text.replace(/,/g, ''));
  return Number.isFinite(n) ? n : text.toLowerCase();
};
test('a sorted table lists its rows in the order its sort indicator claims (UX-R-03)', () => {
  let checked = 0;
  const walk = (v, where) => {
    if (Array.isArray(v)) { v.forEach((x) => walk(x, where)); return; }
    if (!v || typeof v !== 'object') return;
    if (v.sortable?.active && Array.isArray(v.rows)) {
      const col = v.columns.findIndex((c) => c.id === v.sortable.active);
      const keys = v.rows.map((r) => sortKey(r[col]));
      const sign = v.sortable.direction === 'descending' ? -1 : 1;
      keys.slice(1).forEach((k, i) => assert.ok(sign * (k > keys[i] ? 1 : k < keys[i] ? -1 : 0) >= 0, `${where}: ${v.columns[col].label} is ${v.sortable.direction ?? 'ascending'} at row ${i + 2}`));
      checked += 1;
    }
    Object.values(v).forEach((x) => walk(x, where));
  };
  for (const screen of opsScreens) walk(screen.content, screen.id);
  assert.ok(checked >= 5, `${checked} sorted tables checked`);
});

test('a single-request screen whose request is gone drops the record and offers the way back (UX-R-04)', () => {
  const focused = opsScreens.filter((s) => s.template === 'op-approval-inbox' && s.variant === 'focused');
  assert.ok(focused.length > 0);
  for (const screen of focused) {
    const h = screen.content.regions.header;
    assert.ok(typeof h.empty_title === 'string' && !h.empty_title.includes(h.breadcrumb.at(-1)), `${screen.id}: the empty title names no record`);
    const doc = docFor(screen, 'empty').replace(/<template\b[^>]*>[\s\S]*?<\/template>/g, '');
    assert.ok(doc.includes(`<h1 class="pp-op-title">${h.empty_title}</h1>`) && !doc.includes(h.title), `${screen.id}: the page no longer names the request`);
    const head = render({ region: { id: 'header', block: 'blk-op-page-header' }, slots: h }, 'empty');
    assert.ok(!head.includes(`>${h.breadcrumb.at(-1)}<`) && !head.includes('pp-op-header-actions'), `${screen.id}: the header drops the request crumb and its record actions`);
    const action = screen.labels?.state_empty_action;
    assert.ok(typeof action === 'string' && /^Back to /.test(action) && doc.includes(`>${action}</`), `${screen.id}: the empty state offers a way back`);
  }
});

test('every breadcrumb starts with the app section, then the current nav item (UX-R-05)', () => {
  for (const screen of allScreens) {
    const { nav, header } = screen.content.regions;
    const current = nav.items.filter((i) => i.active).map((i) => i.label);
    assert.equal(current.length, 1, `${screen.id} marks one nav item`);
    assert.deepEqual(header.breadcrumb.slice(0, 2), [nav.title, current[0]], `${screen.id}: breadcrumb root agrees with the nav`);
  }
});

test('denied and view-only copy never sends the signed-in user to their own role (UX-R-06)', () => {
  const stems = (role) => role.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 3).map((w) => w.slice(0, 6));
  let checked = 0;
  for (const name of PACK_NAMES) {
    const roles = new Set(packs[name].screens.map((s) => s.content.regions.appbar.role));
    assert.equal(roles.size, 1, `${name} has one signed-in persona`);
    const own = stems([...roles][0]);
    for (const screen of packs[name].screens) {
      const texts = [screen.labels?.state_permission_denied, ...Object.values(screen.content.regions).map((r) => r?.read_only_note)].filter(Boolean);
      for (const text of texts) {
        assert.ok(!own.every((st) => text.toLowerCase().includes(st)), `${screen.id}: "${text}" names the viewer's own role`);
        checked += 1;
      }
    }
  }
  assert.ok(checked >= 30, `${checked} messages checked`);
});

test('every view-only screen says why and who can change it (UX-R-07)', () => {
  for (const screen of opsScreens) {
    const { template, html } = screenRegions(screen);
    if (!template.states.includes('read-only')) continue;
    const reasons = [...html.matchAll(/<p class="pp-op-note" data-when-modifier="read-only">([\s\S]*?)<\/p>/g)].map((m) => ({ at: m.index, text: m[1].replace(/<[^>]*>/g, '').trim() }));
    const visible = elementsOf(html).filter(({ node, chain }) => node.tag === 'p' && node.classes.includes('pp-op-note') && tokens(node, 'data-when-modifier').includes('read-only') && !hiddenUnder(chain, ['read-only']));
    assert.ok(visible.length >= 1, `${screen.id}: view only carries a reason`);
    for (const r of reasons) assert.ok(r.text.split(/\s+/).length >= 5 && /\.$/.test(r.text), `${screen.id}: "${r.text}" is a sentence`);
  }
});

test('the leave calendar lists every absence the grid shows from today (UX-R-08)', () => {
  const screen = allScreens.find((s) => s.id === 'hrm-leave-calendar');
  const { calendar, upcoming } = screen.content.regions;
  const cells = calendar.weeks.flat();
  const today = cells.find((c) => c.today).date;
  const names = (c) => (c?.events ?? []).map((ev) => ev.title.split(' · ')[0]);
  const listed = new Map(upcoming.days.map((d) => [d.date, d.events.map((ev) => ev.title)]));
  let checked = 0;
  cells.forEach((c, i) => {
    if (c.date < today) return;
    for (const name of names(c)) {
      if (i > 0 && cells[i - 1].date >= today && names(cells[i - 1]).includes(name)) continue;
      assert.ok(listed.get(c.date)?.includes(name), `${name} on ${c.date} is in Coming up`);
      checked += 1;
    }
  });
  for (const [date, titles] of listed) for (const title of titles) assert.ok(names(cells.find((c) => c.date === date)).includes(title), `${title} on ${date} is in the grid`);
  assert.ok(checked >= 9, `${checked} absences checked`);
});

test('no impossible states: saving submits filled forms, view-only drops editing copy, data actions need data, tables wait for a save (UX-R-09)', () => {
  let busyForms = 0;
  for (const screen of opsScreens) {
    const { template, variant, html } = screenRegions(screen);
    if (template.states.includes('saving')) {
      for (const [, form] of html.matchAll(/<form class="pp-op-form" id="[^"]*form-saving"[^>]*>([\s\S]*?)<\/form>/g)) {
        for (const [field] of form.matchAll(/<fieldset class="pp-op-field"[^>]*data-type="radio"[\s\S]*?<\/fieldset>/g)) if (/ required/.test(field)) assert.match(field, / checked/, `${screen.id}: a required choice is made while saving`);
        for (const [input] of form.matchAll(/<input class="pp-input"[^>]*>/g)) if (/ required/.test(input)) assert.match(input, /value="[^"]+"/, `${screen.id}: ${input.slice(0, 80)} has a value while saving`);
        for (const [, attrs, body] of form.matchAll(/<textarea([^>]*)>([^<]*)<\/textarea>/g)) if (/ required/.test(attrs)) assert.ok(body.trim(), `${screen.id}: a required text has a value while saving`);
        busyForms += 1;
      }
      // Table commands stop while the save is pending.
      const live = controlsOf(html).filter((c) => hasClass(c.chain, 'pp-op-table-region') && !hasClass(c.chain, 'pp-select', ...VIEW_CONTROLS) && !hiddenUnder(c.chain, ['saving']));
      assert.deepEqual(live.map((c) => c.name), [], `${screen.id}: table commands wait for the save`);
    }
    if (template.states.includes('read-only')) {
      const editing = elementsOf(html).filter(({ node, chain }) => hasClass(chain, 'pp-op-form-panel') && (node.classes.includes('pp-section-sub') || node.classes.includes('pp-op-policy')) && !hiddenUnder(chain, ['read-only']));
      assert.deepEqual(editing.map(({ node }) => node.classes[0]), [], `${screen.id}: a view-only form drops editing instructions`);
    }
    // Header actions that work on the loaded data are disabled while there is none.
    const header = variant.regions.find((r) => r.block === 'blk-op-page-header');
    const actions = screen.content.regions[header.id].actions ?? [];
    for (const a of actions) if (/^(Export|Download|Mark all|Open|Update|Duplicate|Message|Discard)\b/.test(a.label)) assert.equal(a.needs_data, true, `${screen.id}: ${a.label} needs data`);
    for (const state of template.states.filter((x) => !MODIFIERS.includes(x) && x !== 'data')) {
      const markup = render({ region: header, slots: screen.content.regions[header.id] }, state);
      for (const a of actions.filter((x) => x.needs_data === true)) {
        const tag = new RegExp(`<button[^>]*>${a.label}</button>`).exec(markup)?.[0];
        if (tag) assert.match(tag, / disabled/, `${screen.id} ${state}: ${a.label} is disabled`);
      }
    }
  }
  assert.ok(busyForms >= 5, `${busyForms} busy forms checked`);
  assert.ok(OPS_STYLES.includes('.pp-frame[data-profile="ops"][data-modifiers~="saving"] .pp-op-table-region :is(.pp-row-actions,.pp-bulk-bar)'), 'styles-ops hides dataTable commands while saving');
});

test('phones keep the matrix save bar in reach, and wide layouts keep the approval decision in view (UX-R-13, J1)', () => {
  const blocks = Object.fromEntries([...OPS_STYLES.matchAll(/@container pattern \(max-width:([\d.]+)rem\)\{([\s\S]*?)\n\}/g)].map((m) => [m[1], m[2]]));
  assert.match(blocks['43.75'], /\.pp-op-matrix-foot\{position:sticky;inset-block-end:0;/, 'the phone save bar sticks to the bottom');
  assert.match(blocks['43.75'], /\.pp-op-matrix-panel>:not\(\.pp-op-matrix-foot\) :is\(a,button,input,summary\),\.pp-frame\[data-profile="ops"\] \.pp-op-matrix-panel>\[tabindex\]\{scroll-margin-block-end:10rem\}/, 'focus scrolling keeps matrix controls clear of the save bar');
  assert.doesNotMatch(blocks['43.75'], /\.pp-op-matrix-foot\{[^}]*margin-inline:calc/, 'the save bar stays inside its panel');
  const wide = OPS_STYLES.replace(/@container[\s\S]*?\n\}/g, '');
  assert.match(wide, /\[data-template="op-approval-inbox"\] \.pp-content>\[data-region="decision"\]\{position:sticky;inset-block-start:var\(--pp-space-4\);align-self:start\}/, 'the decision sticks beside the request');
  assert.match(blocks['56.25'], /\[data-template="op-approval-inbox"\] \.pp-content>\[data-region="decision"\]\{position:static\}/, 'stacked layouts let the decision scroll');
});

test('an accessible name contains the visible label of its control (WCAG 2.5.3, VIS-R-03)', () => {
  let named = 0;
  for (const screen of opsScreens) {
    const { html } = screenRegions(screen);
    for (const c of controlsOf(html).filter(({ node }) => node.tag === 'button' || node.tag === 'summary')) {
      const aria = c.node.attrs['aria-label'];
      // Sort arrows are glyphs, not words; the remaining visible words must appear in the name.
      const visible = c.text.replace(/[\u2190-\u21ff\u25b2-\u25bf]/g, '').replace(/\s+/g, ' ').trim();
      if (!aria || !visible || !/[a-z]{2}/i.test(visible)) continue;
      assert.ok(aria.toLowerCase().includes(visible.toLowerCase()), `${screen.id}: "${aria}" starts with "${visible}"`);
      named += 1;
    }
  }
  assert.ok(named >= 10, `${named} named controls checked`);
});

test('two-column ops layouts never squeeze a panel below its content between the breakpoint and wide screens (VIS-R-01)', () => {
  // Side-by-side regions use a wrapping side rail instead of fixed grid tracks.
  for (const [template, variant, main, side] of [['op-permissions', 'role', 'role', 'members'], ['op-calendar', 'month', 'calendar', 'upcoming'], ['op-workflow', 'stages', 'summary', 'activity'], ['op-workflow', 'checklist', 'stages', 'activity'], ['op-work-queue', 'split', 'item', 'queue']]) {
    const scope = `.pp-frame[data-profile="ops"][data-state="data"] .pp-layout[data-template="${template}"][data-variant="${variant}"] .pp-content`;
    assert.ok(OPS_STYLES.includes(`${scope}{display:flex;flex-wrap:wrap;align-items:flex-start}`), `${template}/${variant} wraps its side rail`);
    assert.match(OPS_STYLES, new RegExp(`${scope.replace(/[[\]().*+?^$|\\]/g, '\\$&')}>:is\\(\\[data-region="${main}"\\]\\)\\{flex:999 1 \\d+rem\\}`), `${template}/${variant}: ${main} keeps its basis`);
    assert.match(OPS_STYLES, new RegExp(`${scope.replace(/[[\]().*+?^$|\\]/g, '\\$&')}>:is\\(\\[data-region="${side}"\\]\\)\\{flex:1 1 \\d+rem\\}`), `${template}/${variant}: ${side} is the rail`);
    assert.ok(!OPS_STYLES.includes(`.pp-layout[data-template="${template}"][data-variant="${variant}"] .pp-content{grid-template-columns`), `${template}/${variant} has no fixed grid tracks`);
  }
  // A rail that spans two rows stays a grid track, but grows only to 40% before the main column gets space.
  assert.match(OPS_STYLES, /\[data-template="op-approval-inbox"\]\[data-variant="split"\] \.pp-content\{grid-template-columns:minmax\(16rem,min\(24rem,40%\)\) minmax\(0,1fr\);/);
  assert.match(OPS_STYLES, /\[data-template="op-approval-inbox"\]\[data-variant="focused"\] \.pp-content\{grid-template-columns:minmax\(0,1fr\) minmax\(16rem,min\(24rem,40%\)\);/);
  // Controls inside a narrow panel shrink and wrap instead of escaping it.
  assert.ok(OPS_STYLES.includes('.pp-op-field[data-type="radio"] .pp-op-choices{grid-template-columns:repeat(auto-fit,minmax(min(10rem,100%),1fr))}'), 'radio choices fit the panel');
  assert.ok(OPS_STYLES.includes('.pp-op-field[data-type="checkbox-group"] .pp-op-choices{grid-template-columns:repeat(auto-fill,minmax(min(15rem,100%),1fr))}'), 'checkbox choices fit the panel');
  assert.ok(OPS_STYLES.includes('.pp-op-input-unit{display:flex;flex-wrap:wrap;'), 'a unit wraps under its input');
  assert.ok(OPS_STYLES.includes(':is(.pp-op-actions,.pp-op-header-actions,.pp-op-confirm-actions)>.pp-btn{max-width:100%;white-space:normal;overflow-wrap:anywhere}'), 'command labels wrap inside their buttons');
  assert.ok(OPS_STYLES.includes('.pp-op-confirm:not([open])>.pp-op-confirm-panel{display:none}'), 'a closed confirm step lays out nothing');
});

test('a pending save keeps focus on its status button and marks the block busy (VIS-20)', () => {
  let checked = 0;
  for (const screen of opsScreens) {
    const { template, html } = screenRegions(screen);
    if (!template.states.includes('saving')) continue;
    const els = elementsOf(html);
    for (const c of els.filter(({ node, chain }) => node.tag === 'button' && tokens(node, 'data-when-modifier').length === 0 && chain.some((n) => n.classes.includes('pp-op-busy')))) {
      assert.equal(c.node.attrs['aria-disabled'], 'true', `${screen.id}: ${c.name} is aria-disabled`);
      assert.ok(!('disabled' in c.node.attrs), `${screen.id}: ${c.name} stays focusable`);
      const wrap = c.chain.at(-2);
      assert.ok(wrap.attrs['aria-busy'] === 'true' && tokens(wrap, 'data-when-modifier').includes('saving'), `${screen.id}: ${c.name} sits in a busy wrapper shown only while saving`);
      checked += 1;
    }
    // No saving status is a disabled button any more.
    assert.doesNotMatch(html, /<button [^>]*disabled[^>]*data-when-modifier="saving"/, `${screen.id}: no disabled saving button`);
  }
  assert.ok(checked >= 6, `${checked} saving status buttons checked`);
});

test('phone touch targets and focus rings in scrolling boards (VIS-06, VIS-11)', () => {
  const phone = [...OPS_STYLES.matchAll(/@container pattern \(max-width:43\.75rem\)\{([\s\S]*?)\n\}/g)].map((m) => m[1]).join('\n');
  assert.match(phone, /\.pp-op-nav-item\{[^}]*min-inline-size:2\.75rem;min-height:2\.75rem/, 'nav links are at least 44px wide and tall');
  assert.match(phone, /\.pp-op-period \.pp-btn\{height:2\.75rem\}/, 'period buttons are 44px tall');
  assert.match(phone, /\.pp-op-period \.pp-btn\[aria-label\]\{min-width:2\.75rem\}/, 'period buttons are 44px wide');
  // Chrome scrolls a focused control into view only when it lies outside the padded scrollport, so the padding is wider than any card control.
  assert.ok(OPS_STYLES.includes('.pp-frame[data-profile="ops"] .pp-op-board{scroll-padding-inline:min(20rem,50%)}'), 'a card cut by a board edge scrolls into view on focus');
  assert.ok(OPS_STYLES.includes('.pp-frame[data-profile="ops"] .pp-op-lanes-wrap{scroll-padding-inline:calc(11rem + min(20rem,50%)) min(20rem,50%)}'), 'a card under the sticky lane head scrolls into view on focus');
});

test('the week grid only uses row and span values the stylesheet places', () => {
  const values = { row: new Set(), span: new Set() };
  for (const item of boundRegions().filter((x) => x.region.block === 'blk-op-calendar-week')) {
    const html = render(item);
    for (const m of html.matchAll(/data-row="(\d+)"/g)) values.row.add(Number(m[1]));
    for (const m of html.matchAll(/data-span="(\d+)"/g)) values.span.add(Number(m[1]));
  }
  assert.ok(values.row.size > 0 && values.span.size > 0);
  for (const n of values.row) assert.ok(OPS_STYLES.includes(`[data-row="${n}"]{grid-row-start:${n}}`), `row ${n} is placed`);
  for (const n of values.span) assert.ok(OPS_STYLES.includes(`[data-span="${n}"]{grid-row-end:span ${n}}`), `span ${n} is placed`);
});

test('ops craft: three font weights, data text at the data floor and collapsed screen-reader boxes (AC-015)', () => {
  assert.doesNotMatch(OPS_STYLES, /--pp-weight-bold/, 'ops text uses regular, medium and semibold only');
  assert.match(OPS_STYLES, /:is\(strong,b\)\{font-weight:var\(--pp-weight-semibold\)\}/, 'strong text does not add a fourth weight');
  assert.doesNotMatch(OPS_STYLES, /\.pp-op-(?:day-more|perm-scope|event)\{[^}]*font-size:var\(--pp-type-1\)/, 'text inside table cells stays at or above the data floor');
  const hidden = OPS_STYLES.split('\n').filter((line) => line.includes('clip-path:inset(50%)'));
  assert.ok(hidden.length >= 2);
  for (const line of hidden) assert.match(line, /width:1px;height:1px;min-width:0;min-height:0;margin:0;padding:0;border:0/, `visually hidden boxes collapse to 1x1: ${line.slice(0, 80)}`);
});

test('ops craft: numbers in cells end-align with tabular figures under end-aligned headers', () => {
  assert.match(OPS_STYLES, /\.pp-data-table :is\(th,td\)\[data-role="date"\]\{text-align:end;font-variant-numeric:tabular-nums\}/);
  assert.match(OPS_STYLES, /\.pp-op-diff td,[^{]*\.pp-op-diff thead th:not\(:first-child\)\{text-align:end;font-variant-numeric:tabular-nums\}/);
  assert.match(OPS_STYLES, /\.pp-op-month th\{[^}]*text-align:end/, 'weekday headers end-align');
  assert.match(OPS_STYLES, /\.pp-op-day-num\{[^}]*text-align:end/, 'day numbers end-align');
  const lanes = boundRegions().find((x) => x.region.block === 'blk-op-kanban-lanes');
  const html = render(lanes);
  const counts = [...html.matchAll(/<th scope="col"><span class="pp-op-lanes-col"><span>[^<]+<\/span><span class="pp-op-column-count">(\d+)<\/span>/g)].map((m) => Number(m[1]));
  assert.equal(counts.length, lanes.slots.columns.length, 'each swimlane column head carries a count');
  assert.equal(counts.reduce((a, b) => a + b, 0), (html.match(/<li class="pp-op-card">/g) ?? []).length, 'column counts add up to the cards on the board');
});

test('ops craft: one surface level for calendars and boards and one sidebar fill (AC-015)', () => {
  assert.doesNotMatch(OPS_STYLES, /\.pp-op-(?:event|block)\[data-tone="[a-z]+"\][^{]*\{background/, 'event tones are bars, not fills');
  for (const cls of ['pp-op-event', 'pp-op-block', 'pp-op-column']) {
    const rule = OPS_STYLES.match(new RegExp(`\\.${cls}\\{[^}]*\\}`))[0];
    assert.doesNotMatch(rule, /border-radius/, `${cls} has no radius`);
    if (cls !== 'pp-op-block') assert.doesNotMatch(rule, /background/, `${cls} has no fill`);
  }
  assert.match(OPS_STYLES, /\.pp-op-block\{[^}]*background:var\(--pp-surface\)/, 'week blocks take the panel colour, not a tinted fill');
  assert.doesNotMatch(OPS_STYLES, /\[data-region="nav"\]\{[^}]*background/, 'the sidebar fill sits on the navigation landmark');
  assert.match(OPS_STYLES, /\.pp-op-nav\{[^}]*background:var\(--pp-surface\)/);
  assert.match(OPS_STYLES, /\.pp-op-period \.pp-btn\{height:2\.25rem;padding-block:0\}/, 'period controls share one height');
});

test('the week grid declares its slot count and the stylesheet sizes rows that grow with content', () => {
  const items = boundRegions().filter((x) => x.region.block === 'blk-op-calendar-week');
  assert.ok(items.length > 0);
  for (const item of items) {
    const html = render(item);
    const slots = Number(html.match(/class="pp-op-week" data-slots="(\d+)"/)?.[1]);
    assert.ok(Number.isInteger(slots), `${item.screen.id} declares data-slots`);
    assert.ok(OPS_STYLES.includes(`.pp-op-week[data-slots="${slots}"]{grid-template-rows:minmax(3rem,auto) repeat(${slots},minmax(2rem,auto))}`), `${slots} slots have growing rows`);
    for (const m of html.matchAll(/data-row="(\d+)" data-span="(\d+)"/g)) assert.ok(Number(m[1]) + Number(m[2]) - 1 <= slots, `${item.screen.id}: an event ends inside the grid`);
  }
});

test('ops styles never truncate text with ellipsis or line clamps (AC-014)', () => {
  assert.doesNotMatch(OPS_STYLES, /text-overflow\s*:\s*ellipsis|line-clamp/, 'text wraps instead of being cut');
  assert.doesNotMatch(OPS_STYLES, /\.pp-op-block[^{]*\{[^}]*overflow\s*:\s*hidden/, 'week events are never clipped');
  assert.match(OPS_STYLES, /\.pp-op-task-title>span:last-child\{[^}]*white-space:normal;overflow-wrap:anywhere/, 'task titles wrap at every width');
  const tablet = OPS_STYLES.slice(OPS_STYLES.indexOf('@container pattern (max-width:56.25rem)'), OPS_STYLES.indexOf('@container pattern (max-width:43.75rem)'));
  assert.match(tablet, /\.pp-op-week\{display:block\}/, 'the week grid stacks by day at tablet width');
});

// ---------------------------------------------------------------- rendering

test('every bound region renders non-empty, well-formed markup from its pack content', () => {
  const items = boundRegions();
  assert.ok(items.length > 80);
  for (const item of items) {
    const html = render(item);
    assert.ok(html.trim().length > 40, `${item.screen.id}/${item.region.id} renders content`);
    assert.ok(balanced(html), `${item.screen.id}/${item.region.id} has balanced tags`);
    assert.doesNotMatch(html, /undefined|null|NaN|\[object Object\]/, `${item.screen.id}/${item.region.id} prints no empty values`);
    assert.doesNotMatch(textOf(html), PLACEHOLDER, `${item.screen.id}/${item.region.id} has no placeholder text`);
  }
});

test('persistent regions keep their controls in every base state and drop data-derived text outside data', () => {
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  let checked = 0;
  for (const item of boundRegions().filter((x) => PERSISTENT.includes(x.region.id))) {
    const s = item.slots;
    for (const state of item.template.states.filter((x) => !MODIFIERS.includes(x))) {
      const html = render(item, state);
      const where = `${item.screen.id}/${item.region.id} in ${state}`;
      assert.ok(balanced(html), `${where} is well formed`);
      const data = state === 'data';
      if (item.region.id === 'header') {
        // A single-record screen whose record is gone (empty) names the collection instead and drops the record crumb and actions (UX-R-04).
        const gone = state === 'empty' && typeof s.empty_title === 'string';
        assert.ok(html.includes(`<h1 class="pp-op-title">${esc(gone ? s.empty_title : s.title)}</h1>`), `${where} keeps the page title`);
        if (gone) assert.ok(!html.includes(esc(s.title)) && !html.includes(`>${esc(s.breadcrumb.at(-1))}<`), `${where} no longer names the record`);
        if (s.breadcrumb) assert.match(html, /class="pp-op-breadcrumb"/, `${where} keeps the breadcrumb`);
        if (s.context) assert.equal(html.includes(esc(s.context)), data, `${where} shows the count-bearing context only with data`);
        const status = typeof s.status === 'string' ? s.status : s.status?.text;
        if (status) assert.equal(html.includes(`>${esc(status)}<`), data, `${where} shows the record status only with data`);
        for (const a of s.actions ?? []) {
          // A destructive action with a confirm step is a disclosure trigger (summary) in the data state.
          const shown = html.includes(`>${esc(a.label)}</button>`) || html.includes(`>${esc(a.label)}</summary>`);
          assert.equal(shown, !gone && !(state === 'permission-denied' && a.restricted === true), `${where}: action ${a.label}`);
        }
      } else {
        assert.ok(html.length > 0, `${where} renders`);
        if (s.summary) assert.equal(html.includes(esc(s.summary)), data, `${where} shows the count-bearing summary only with data`);
        if (s.search || s.filters) assert.match(html, /class="pp-filters"/, `${where} keeps the filter bar`);
        for (const f of s.filters ?? []) assert.ok(html.includes(esc(f.label)), `${where} keeps filter ${f.label}`);
        if (s.period) assert.ok(html.includes(`<h2 class="pp-op-period-label">${esc(s.period.text)}</h2>`), `${where} keeps the period label`);
        for (const v of s.views ?? []) assert.ok(html.includes(`>${esc(v.label)}</button>`), `${where} keeps view ${v.label}`);
        assert.equal(/class="pp-op-summary"/.test(html), data && Boolean(s.summary), `${where} has no summary outside data`);
      }
      checked += 1;
    }
  }
  assert.ok(checked > 100);
});

test('headings follow h1 then h2', () => {
  for (const item of boundRegions()) {
    const html = render(item);
    if (item.region.id === 'header') assert.equal((html.match(/<h1\b/g) ?? []).length, 1, `${item.screen.id} has one h1 in the header`);
    else assert.doesNotMatch(html, /<h1\b/, `${item.screen.id}/${item.region.id} does not repeat the page title`);
  }
});

test('ids come from ctx.ids and stay unique within a screen', () => {
  for (const screen of allScreens.filter((s) => fragment.templates.some((t) => t.id === s.template))) {
    const ids = boundRegions().filter((x) => x.screen === screen || x.screen.id === screen.id).flatMap((item) => [...render(item).matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
    for (const id of ids) assert.match(id, /^r-[a-z]+-/, `${screen.id}: id ${id} comes from ctx.ids`);
    assert.equal(new Set(ids).size, ids.length, `${screen.id}: ids are unique`);
  }
});

test('absent slots drop their elements instead of printing fallbacks', () => {
  for (const b of fragment.blocks) assert.equal(OPS_BLOCKS[b.id](b, {}, ctxFor('empty')), '', `${b.id} renders nothing without its slots`);
  const bulkOnly = { bulk_actions: [{ label: 'Approve' }] };
  for (const id of ['blk-op-inbox-list', 'blk-op-task-list', 'blk-op-notification-feed']) assert.equal(OPS_BLOCKS[id](blockById.get(id), bulkOnly, ctxFor('empty')), '', `${id} prints no bulk bar without items`);
  for (const item of boundRegions().filter((x) => /bulk_actions/.test(JSON.stringify(x.slots)))) {
    assert.match(render(item), /class="pp-bulk-bar[ "]/, `${item.screen.id}/${item.region.id} keeps its bulk bar with items`);
  }
  const noLabels = OPS_BLOCKS['blk-op-page-header'](blockById.get('blk-op-page-header'), { title: 'Orders', breadcrumb: ['Sales', 'Orders'] }, { ...ctxFor('header'), labels: {} });
  assert.doesNotMatch(noLabels, /pp-op-breadcrumb|data-when-modifier="stale"/, 'missing labels drop the elements that need them');
});

test('slot text and attribute values are escaped', () => {
  const evil = '<script>alert("x")</script>';
  const poison = (v) => {
    // Identifiers (ids, tones, kinds, targets) and ISO dates/times keep their shape; all display text is poisoned.
    if (typeof v === 'string') return /^[a-z][a-z0-9-]*$|^\d{4}-\d{2}-\d{2}|^\d{2}:\d{2}$/.test(v) ? v : `${v.slice(0, 20)} ${evil}`;
    if (Array.isArray(v)) return v.map(poison);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, poison(x)]));
    return v;
  };
  let escapedSomewhere = 0;
  for (const item of boundRegions()) {
    const html = OPS_BLOCKS[item.region.block](blockById.get(item.region.block), poison(item.slots), ctxFor(item.region.id));
    assert.doesNotMatch(html, /<script/i, `${item.screen.id}/${item.region.id} escapes text`);
    assert.doesNotMatch(html, /="[^"]*"x"/, `${item.screen.id}/${item.region.id} escapes attribute quotes`);
    if (html.includes('&lt;script&gt;')) escapedSomewhere += 1;
  }
  assert.ok(escapedSomewhere > 50);
});

test('field errors are ids the control references and the validation summary links resolve', () => {
  let errors = 0;
  for (const item of boundRegions().filter((x) => x.region.block === 'blk-op-form-panel')) {
    const html = render(item);
    const ids = new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
    for (const m of html.matchAll(/<p class="pp-op-error" id="([^"]+)"/g)) {
      errors += 1;
      const control = html.match(new RegExp(`<(?:input|select|textarea|fieldset)\\b[^>]*aria-describedby="[^"]*\\b${m[1]}\\b[^"]*"[^>]*>`))?.[0];
      assert.ok(control, `${item.screen.id}: a control is described by ${m[1]}`);
      assert.ok(/aria-invalid="true"/.test(control) || /<fieldset[^>]*data-type="checkbox-group"/.test(control), `${item.screen.id}: the control for ${m[1]} is invalid`);
    }
    for (const m of html.matchAll(/class="pp-op-alert"[\s\S]*?<\/ul>/g)) {
      for (const link of m[0].matchAll(/href="#([^"]+)"/g)) assert.ok(ids.has(link[1]), `${item.screen.id}: summary link #${link[1]} resolves`);
    }
  }
  assert.ok(errors > 0, 'pack content exercises field errors');
  const ctx = ctxFor('form');
  for (const type of ['radio', 'checkbox-group']) {
    const html = OPS_BLOCKS['blk-op-form-panel'](blockById.get('blk-op-form-panel'), { form: { fields: [{ id: 'scope', label: 'Scope', type, options: ['Own team', 'All teams'], error: 'Choose a scope.' }] } }, ctx);
    // The clean form carries no invalid state; the validation copy does, with its own ids.
    assert.match(html, /<fieldset class="pp-op-field" id="r-form-f-scope" data-type="[^"]+"(?: role="radiogroup")?>/, `${type} clean fieldset carries the field id and no invalid state`);
    assert.match(html, /<fieldset class="pp-op-field" id="r-form-invalid-f-scope"/, `${type} validation fieldset carries its own id`);
    assert.match(html, /href="#r-form-invalid-f-scope"/, `${type} summary links to the validation fieldset`);
    assert.match(html, /<fieldset[^>]*aria-describedby="r-form-invalid-f-scope-error"/, `${type} fieldset is described by its error`);
    if (type === 'radio') assert.equal((html.match(/role="radiogroup" aria-invalid="true"/g) ?? []).length, 1);
    else assert.equal((html.match(/type="checkbox"[^>]*aria-invalid="true"/g) ?? []).length, 2);
  }
});

test('fields are invalid only in the validation scenario, and then their visible error describes them', () => {
  let invalidSeen = 0;
  for (const screen of opsScreens) {
    const { template, html } = screenRegions(screen);
    const elements = elementsOf(html);
    const byId = new Map(elements.filter(({ node }) => node.attrs.id).map((x) => [x.node.attrs.id, x]));
    const errorIds = new Set(elements.filter(({ node }) => node.classes.includes('pp-op-error')).map(({ node }) => node.attrs.id));
    const scenarios = [[], ...(template.states.includes('validation') ? [['validation']] : [])];
    for (const active of scenarios) {
      for (const { node, chain, name } of elements.filter((x) => !hiddenUnder(x.chain, active))) {
        const refs = tokens(node, 'aria-describedby');
        // No visible element points at a hidden description.
        for (const ref of refs) assert.ok(byId.has(ref) && !hiddenUnder(byId.get(ref).chain, active), `${screen.id} [${active.join(', ')}]: ${name} is described by visible #${ref}`);
        const invalid = node.attrs['aria-invalid'] === 'true' || (node.attrs['data-invalid'] !== undefined && node.tag !== 'tr');
        if (!active.length) {
          assert.ok(!invalid && !refs.some((r) => errorIds.has(r)), `${screen.id}: ${name} is not invalid outside the validation scenario`);
        } else if (node.attrs['aria-invalid'] === 'true') {
          invalidSeen += 1;
          assert.ok(refs.some((r) => errorIds.has(r)), `${screen.id} [validation]: ${name} is described by its visible error`);
        }
      }
    }
  }
  assert.ok(invalidSeen > 0, 'the packs exercise the validation scenario');
});

test('horizontally scrolling containers are focusable named regions', () => {
  const WRAPS = /<div class="(pp-op-board|pp-op-lanes-wrap|pp-op-compare-wrap|pp-table-wrap pp-op-matrix-wrap)"([^>]*)>/g;
  const seen = new Set();
  for (const item of boundRegions()) {
    for (const m of render(item).matchAll(WRAPS)) {
      seen.add(m[1]);
      assert.match(m[2], /role="region"/, `${item.screen.id}: ${m[1]} is a region`);
      assert.match(m[2], /tabindex="0"/, `${item.screen.id}: ${m[1]} is focusable`);
      assert.match(m[2], /aria-label="[^"]+"|aria-labelledby="[^"]+"/, `${item.screen.id}: ${m[1]} is named`);
    }
  }
  assert.deepEqual([...seen].sort(), ['pp-op-board', 'pp-op-compare-wrap', 'pp-op-lanes-wrap', 'pp-table-wrap pp-op-matrix-wrap']);
  const untitled = OPS_BLOCKS['blk-op-kanban-board'](blockById.get('blk-op-kanban-board'), { columns: [{ title: 'Open', cards: [{ code: 'OPP-1', title: 'Renewal' }] }] }, ctxFor('board'));
  assert.match(untitled, new RegExp(`class="pp-op-board" role="region" tabindex="0" aria-label="${labels.board_label}"`), 'an untitled board falls back to the board label');
});

// ---------------------------------------------------------------- content packs

test('all five domain packs are valid against the merged catalog', () => {
  for (const name of PACK_NAMES) {
    const pack = packs[name];
    assert.equal(pack.id, `pack-${name}`);
    assert.equal(pack.kind, 'content-pack');
    assert.equal(pack.domain, name, `${pack.id} domain matches its file`);
    assert.deepEqual(library.validateContentPack(pack, { catalog }), [], `${pack.id} validates`);
  }
});

test('each pack has at least four screens, all on block-rendered ops templates in the v2 shell', () => {
  const ours = new Set(fragment.templates.map((t) => t.id));
  for (const name of PACK_NAMES) {
    const screens = packs[name].screens;
    assert.ok(screens.length >= 4, `${name} has at least four screens`);
    for (const s of screens) assert.ok(ours.has(s.template) && !s.content.pattern, `${name}/${s.id} uses a block-rendered ops template`);
    assert.equal(new Set(screens.map((s) => s.id)).size, screens.length, `${name} screen ids are unique`);
  }
});

test('together the packs cover every new template variant', () => {
  for (const t of fragment.templates) {
    for (const v of t.variants) assert.ok(allScreens.some((s) => s.template === t.id && s.variant === v.id), `${t.id}/${v.id} has a pack screen`);
  }
});

test('records keep the same names and facts across the screens of a pack', () => {
  const CODE = /^[A-Z]{2,4}-\d{3,5}$/;
  const labelOf = (c) => (typeof c === 'string' ? c : c?.label);
  // Two names for one record agree when equal or when one qualifies the other ("Arlen Foods" / "Arlen Foods, 6 pallets").
  const compatible = (a, b) => a === b || [[a, b], [b, a]].some(([long, short]) => long.startsWith(`${short},`) || long.startsWith(`${short} `));
  for (const name of PACK_NAMES) {
    const facts = new Map();
    const names = new Map();
    let crossScreen = 0;
    const fact = (code, key, value, where) => {
      if (typeof value !== 'string' || !value.trim()) return;
      const k = `${code} ${key}`;
      if (!facts.has(k)) facts.set(k, { value, where });
      else assert.equal(value, facts.get(k).value, `${name}: ${code} ${key} is "${facts.get(k).value}" in ${facts.get(k).where} but "${value}" in ${where}`);
    };
    const named = (code, value, where) => {
      if (typeof value !== 'string' || !value.trim()) return;
      for (const seen of names.get(code) ?? []) {
        assert.ok(compatible(value, seen.value), `${name}: ${code} is "${seen.value}" in ${seen.where} but "${value}" in ${where}`);
        if (seen.where !== where) crossScreen += 1;
      }
      names.set(code, [...(names.get(code) ?? []), { value, where }]);
    };
    const table = (t, where, roles = []) => {
      const cols = t.columns.map(labelOf);
      const role = (i) => t.columns[i]?.role ?? roles[i];
      const key = Math.max(0, t.columns.findIndex((c, i) => role(i) === 'id'));
      const nameAt = t.columns.findIndex((c, i) => i > key && (role(i) === undefined || role(i) === 'text'));
      for (const row of t.rows) {
        if (!Array.isArray(row) || !CODE.test(row[key] ?? '')) continue;
        row.forEach((cell, i) => { if (i !== key && cols[i]) fact(row[key], cols[i], cell, where); });
        if (nameAt > 0) named(row[key], row[nameAt], where);
      }
    };
    const walk = (v, where) => {
      if (Array.isArray(v)) { v.forEach((x) => walk(x, where)); return; }
      if (typeof v === 'string') {
        for (const m of v.matchAll(/([A-Z][a-z]+(?: [A-Z][a-z]+)+) \u00b7 ([A-Z]{2,4}-\d{3,5})\b/g)) named(m[2], m[1], where);
        const lead = v.match(/^([A-Z]{2,4}-\d{3,5}) ([A-Z0-9][^\u00b7]*)$/);
        if (lead) named(lead[1], lead[2], where);
        return;
      }
      if (!v || typeof v !== 'object') return;
      if (Array.isArray(v.columns) && Array.isArray(v.rows)) table(v, where);
      if (typeof v.code === 'string' && CODE.test(v.code)) {
        named(v.code, v.title, where);
        fact(v.code, 'value', v.value, where);
        for (const f of Array.isArray(v.fields) ? v.fields : []) if (f && typeof f.label === 'string') fact(v.code, f.label, f.value, where);
      }
      // "Vendor ID: VEN-0412" next to "Vendor: Arden Industrial Supply" names that record.
      for (const f of Array.isArray(v.fields) ? v.fields : []) {
        const owner = f?.role === 'id' && CODE.test(f.value ?? '') && / ID$/.test(f.label ?? '') ? v.fields.find((x) => x?.label === f.label.slice(0, -3)) : null;
        if (owner) named(f.value, owner.value, where);
      }
      // A page header titled "<View>: <Name>" that leads its context with a record code names that record.
      const ctxCode = typeof v.context === 'string' ? v.context.match(/^([A-Z]{2,4}-\d{3,5}) \u00b7 /)?.[1] : null;
      const titled = typeof v.title === 'string' ? v.title.match(/^[A-Z][a-z]+: (.+)$/)?.[1] : null;
      if (ctxCode && titled) named(ctxCode, titled, where);
      for (const x of Object.values(v)) walk(x, where);
    };
    const brands = new Set();
    const users = new Set();
    const screensOf = new Map();
    for (const screen of packs[name].screens) {
      const p = screen.content.pattern;
      if (p) {
        brands.add(p.brand);
        if (Array.isArray(p.columns) && Array.isArray(p.rows)) table(p, screen.id, p.column_roles ?? []);
      }
      const bar = screen.content.regions?.appbar;
      if (bar) { brands.add(bar.brand); users.add(`${bar.user} / ${bar.role}`); }
      walk(screen.content.regions ?? {}, screen.id);
      for (const m of JSON.stringify(screen.content).matchAll(/\b[A-Z]{2,4}-\d{3,5}\b/g)) screensOf.set(m[0], new Set([...(screensOf.get(m[0]) ?? []), screen.id]));
    }
    assert.equal(brands.size, 1, `${name} uses one brand: ${[...brands].join(', ')}`);
    assert.equal(users.size, 1, `${name} signs in one user: ${[...users].join(', ')}`);
    assert.ok(facts.size >= 5 && names.size >= 10, `${name} has records to compare`);
    const shared = [...screensOf].filter(([, where]) => where.size >= 2).map(([code]) => code);
    assert.ok(shared.length >= 2, `${name} links its screens through shared record codes: ${shared.join(', ')}`);
    assert.ok(crossScreen >= 1, `${name} names at least one shared record on two screens`);
  }
});

test('pack, fragment and module text is English, fictional and free of placeholders', () => {
  const texts = { 'catalog/ops.json': fragmentText, 'blocks-ops.mjs': blocksSource, 'styles-ops.mjs': stylesSource, ...Object.fromEntries(PACK_NAMES.map((n) => [`${n}.json`, packTexts[n]])) };
  for (const [file, text] of Object.entries(texts)) assert.doesNotMatch(text, VIETNAMESE, `${file} stays English-only`);
  for (const [file, text] of [['catalog/ops.json', fragmentText], ...PACK_NAMES.map((n) => [`${n}.json`, packTexts[n]])]) {
    assert.doesNotMatch(text, PLACEHOLDER, `${file} has no placeholder text`);
    assert.doesNotMatch(text, /example\.com|@[a-z]+\.(?:com|org|net)\b|https?:\/\//i, `${file} carries no real-looking addresses or links`);
  }
});
