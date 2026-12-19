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
  const required = ['op-approval-inbox', 'op-workflow', 'op-tasks', 'op-work-queue', 'op-calendar', 'op-kanban', 'op-notifications', 'op-audit-log', 'op-permissions'];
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
    assert.ok(!(key in library.PREVIEW_LABELS), `${key} collides with a preview label`);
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

const CONTROL_TAGS = new Set(['button', 'input', 'select', 'textarea']);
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
    const text = tag === 'button' ? html.slice(m.index + m[0].length, html.indexOf('</button>', m.index)).replace(/<[^>]*>/g, '') : '';
    out.push({ node, chain: [...stack, node], name: attrs['aria-label'] || text.trim() || attrs.value || tag });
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
  const byTableRule = active.includes('read-only') && hasClass(chain, 'pp-op-table-region') && hasClass(chain, 'pp-row-actions', 'pp-select', 'pp-bulk-bar');
  return byMarkup || byTableRule;
}
// Controls that only change what is shown (search, filters, views, periods, sorting, paging, refresh) or open, export and message.
const VIEW_CONTROLS = ['pp-op-appbar', 'pp-op-nav', 'pp-filters', 'pp-op-toolbar', 'pp-op-period', 'pp-op-segments', 'pp-pagination', 'pp-op-banner', 'pp-sort'];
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

test('every shipped ops design passes strict rendering in every base state', () => {
  for (const screen of opsScreens) assert.equal(renderTemplate.assertDesignRenders(renderTemplate.designForScreen(screen, { catalog: shipped }), { catalog: shipped }), true, screen.id);
});

test('legacy pattern screens keep the app navigation order and mark their own section current', () => {
  const expected = { 'crm-accounts': 'Accounts', 'erp-requisition-form': 'Approvals', 'hrm-employee': 'People', 'sales-orders': 'Orders', 'sales-order-detail': 'Orders', 'inv-stock-items': 'Stock' };
  const legacy = allScreens.filter((s) => !fragment.templates.some((t) => t.id === s.template));
  assert.deepEqual(legacy.map((s) => s.id).sort(), Object.keys(expected).sort());
  for (const s of legacy) {
    const { navigation, navigation_current: current = 0 } = s.content.pattern;
    assert.equal(navigation[current], expected[s.id], `${s.id} marks its own section current`);
    // The legacy navigation lists the app's sections in the order the ops screens of the same pack use.
    const appNav = allScreens.filter((o) => o.pack === s.pack && o.content.regions?.nav).map((o) => o.content.regions.nav.items.map((i) => i.label));
    assert.ok(appNav.length > 0, `${s.pack} has ops navigation`);
    for (const items of appNav) {
      const order = navigation.map((n) => items.indexOf(n));
      assert.ok(order.every((x, i) => x >= 0 && (i === 0 || x > order[i - 1])), `${s.id} lists ${navigation.join(', ')} in the app order`);
    }
    for (const other of legacy.filter((o) => o.pack === s.pack)) assert.deepEqual(other.content.pattern.navigation, navigation, `${other.id} and ${s.id} share one navigation order`);
    const doc = renderTemplate.renderDesignDocument(renderTemplate.designForScreen(s, { catalog: shipped }), { catalog: shipped });
    assert.equal((doc.match(/aria-current="page"/g) ?? []).length, 1, `${s.id} marks one current item`);
    assert.ok(new RegExp(`<li aria-current="page">(?:(?!</li>).)*${expected[s.id]}`).test(doc), `${s.id} marks ${expected[s.id]} current`);
    const iconOf = new Map();
    for (const other of legacy.filter((o) => o.pack === s.pack)) other.content.pattern.navigation.forEach((n, i) => {
      assert.equal(iconOf.get(n) ?? other.content.pattern.navigation_icons[i], other.content.pattern.navigation_icons[i], `${other.id}: ${n} keeps one icon`);
      iconOf.set(n, other.content.pattern.navigation_icons[i]);
    });
  }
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
        assert.ok(html.includes(`<h1 class="pp-op-title">${esc(s.title)}</h1>`), `${where} keeps the page title`);
        if (s.breadcrumb) assert.match(html, /class="pp-op-breadcrumb"/, `${where} keeps the breadcrumb`);
        if (s.context) assert.equal(html.includes(esc(s.context)), data, `${where} shows the count-bearing context only with data`);
        const status = typeof s.status === 'string' ? s.status : s.status?.text;
        if (status) assert.equal(html.includes(`>${esc(status)}<`), data, `${where} shows the record status only with data`);
        for (const a of s.actions ?? []) {
          const shown = html.includes(`>${esc(a.label)}</button>`);
          assert.equal(shown, !(state === 'permission-denied' && a.restricted === true), `${where}: action ${a.label}`);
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

test('each pack has at least four screens mixing new templates and legacy patterns', () => {
  const ours = new Set(fragment.templates.map((t) => t.id));
  for (const name of PACK_NAMES) {
    const screens = packs[name].screens;
    assert.ok(screens.length >= 4, `${name} has at least four screens`);
    assert.ok(screens.some((s) => ours.has(s.template)), `${name} uses new ops templates`);
    assert.ok(screens.some((s) => !ours.has(s.template) && s.content.pattern), `${name} reuses a legacy pattern`);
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
