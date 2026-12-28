// Foundation contracts for the template system (architecture PC-002, PC-004, PC-005, PC-011).
// Fixture fragments only: nothing here depends on files the author roles create.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as shared from '../../_refs/design/visual-library/render-shared.mjs';
import * as library from '../../_refs/design/visual-library/library.mjs';
import { validateTheme } from '../../_refs/design/visual-library/tokens.mjs';

const source = (name) => readFileSync(new URL(`../../_refs/design/visual-library/${name}`, import.meta.url), 'utf8');
const LEGACY_PATTERNS = library.catalog.patterns.map((p) => p.id);
const BLUEPRINT = 'sdcorejs-blueprint@470802f42f0151232ff3515beb401e3b6cf50692';

const row = (need, component) => ({ need, component, status: 'candidate', evidence_refs: [`${BLUEPRINT}:docs/components.md`] });
function block(id, profile, slots, modifiers = []) {
  return { id, kind: 'block', profile, slots, modifiers, component_refs: { angular_core_ui: [row('table', 'sd-table')], nextjs: [row('table', 'DataTable')] }, source_refs: ['sdcorejs-agent-in-house'] };
}
function template(id, profile, regions, extra = {}) {
  return {
    id, kind: 'template', name: 'Fixture queue', profile,
    surfaces: profile === 'web' ? ['public-website'] : profile === 'dashboard' ? ['dashboard'] : ['enterprise-portal'],
    jobs: ['process-queue'], domains: ['generic'], data_shapes: ['flat'], style_tags: ['dense'],
    layout_family: profile === 'web' ? 'web-long' : profile === 'dashboard' ? 'dash-grid' : 'list',
    variants: [{ id: 'standard', name: 'Standard', regions }],
    states: ['data', 'loading', 'empty', 'error', 'bulk-select'],
    source_refs: ['sdcorejs-agent-in-house'],
    ...extra,
  };
}
function fragments() {
  return {
    ops: {
      schema_version: 1, kind: 'catalog-fragment', profile: 'ops',
      labels: { queue_owner: 'Owner' },
      blocks: [
        block('blk-op-queue', 'ops', { title: 'text', items: 'table' }, ['bulk-select', 'stale']),
        block('blk-op-summary', 'ops', { metrics: 'list', note: 'text' }),
      ],
      templates: [template('op-fixture-queue', 'ops', [{ id: 'summary', block: 'blk-op-summary' }, { id: 'queue', block: 'blk-op-queue' }])],
      themes: [],
    },
    web: {
      schema_version: 1, kind: 'catalog-fragment', profile: 'web',
      blocks: [block('blk-web-hero', 'web', { heading: 'text', media: 'media' })],
      templates: [template('web-page-fixture', 'web', [{ id: 'hero', block: 'blk-web-hero' }], { jobs: ['convert-visitors'], states: ['data', 'loading', 'error'] })],
      themes: [],
    },
  };
}
const catalogV2 = () => library.loadCatalogV2({ fragments: fragments() });

// ---------------------------------------------------------------- render-shared

test('render-shared exports exactly the frozen helper list plus labels, styles and state ids', () => {
  assert.deepEqual(Object.keys(shared).sort(), [
    'BREAKPOINTS', 'MODIFIER_STATES', 'SHARED_LABELS', 'SHARED_STYLES',
    'avatarInitials', 'badge', 'button', 'dataTable', 'dateRange', 'emptyHint', 'escapeText', 'filterBar',
    'kpiTile', 'pagination', 'sectionHeader', 'timelineItem',
  ]);
  assert.deepEqual(shared.MODIFIER_STATES, library.MODIFIER_STATES);
  assert.deepEqual(shared.BREAKPOINTS, { tablet: '56.25rem', mobile: '43.75rem' });
  assert.ok(Object.isFrozen(shared.SHARED_LABELS));
  for (const [key, value] of Object.entries(shared.SHARED_LABELS)) {
    assert.match(key, /^[a-z][a-z0-9_]*$/);
    assert.ok(typeof value === 'string' && value.length > 0 && value.length <= 120, key);
    assert.ok(!Object.hasOwn(library.PREVIEW_LABELS, key) && !Object.hasOwn(library.OPTIONAL_PREVIEW_LABELS, key), `${key} must not shadow a preview label`);
  }
});

test('render-shared stays pure and free of colour, font-size and shadow literals (B-002)', () => {
  const text = source('render-shared.mjs');
  const imports = [...text.matchAll(/^import .* from '([^']+)';$/gm)].map((m) => m[1]);
  assert.deepEqual(imports, ['./charts.mjs'], 'render-shared imports only charts.mjs and never library.mjs');
  assert.doesNotMatch(text, /\bDate\b|Math\.random|process\./);
  assert.doesNotMatch(text, /#[0-9a-fA-F]{3,8}\b/, 'no hex colour literal');
  assert.doesNotMatch(shared.SHARED_STYLES, /font-size:\s*(?!var\(--pp-type-\d\))/, 'font sizes come from the theme scale');
  assert.doesNotMatch(shared.SHARED_STYLES, /box-shadow:\s*(?!var\(--pp-shadow-|none)/, 'shadows come from the theme');
  const breakpoints = [...shared.SHARED_STYLES.matchAll(/@container[^{]*/g)].map((m) => m[0].trim());
  assert.ok(breakpoints.length >= 2);
  for (const query of breakpoints) assert.match(query, /^@container pattern \(max-width:(56\.25|43\.75)rem\)$/);
});

test('modifier markup is hidden unless the frame declares the modifier (PC-011)', () => {
  for (const id of library.MODIFIER_STATES) {
    assert.ok(shared.SHARED_STYLES.includes(`.pp-frame:not([data-modifiers~="${id}"]) [data-when-modifier~="${id}"]{display:none!important}`), id);
    assert.ok(shared.SHARED_STYLES.includes(`.pp-frame[data-modifiers~="${id}"] [data-unless-modifier~="${id}"]{display:none!important}`), id);
  }
});

test('escapeText, button and badge escape text and reject unknown kinds or tones', () => {
  assert.equal(shared.escapeText(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  for (const kind of ['primary', 'secondary', 'ghost', 'danger']) {
    assert.match(shared.button('Save', { kind }), new RegExp(`^<button type="button" class="pp-btn" data-kind="${kind}">Save</button>$`));
  }
  assert.equal(shared.button('<b>Go</b>'), '<button type="button" class="pp-btn" data-kind="secondary">&lt;b&gt;Go&lt;/b&gt;</button>');
  const full = shared.button('Approve', { kind: 'primary', disabled: true, aria_label: 'Approve REQ-1', when: 'bulk-select', data: { record: 'REQ-1' } });
  assert.match(full, / disabled/);
  assert.match(full, / aria-label="Approve REQ-1"/);
  assert.match(full, / data-when-modifier="bulk-select"/);
  assert.match(full, / data-record="REQ-1"/);
  assert.match(shared.button('Edit', { unless: 'read-only' }), / data-unless-modifier="read-only"/);
  assert.throws(() => shared.button('Go', { kind: 'link' }), TypeError);
  assert.match(shared.button('Send', { kind: 'primary', type: 'submit' }), /^<button type="submit" class="pp-btn" data-kind="primary">Send<\/button>$/);
  assert.throws(() => shared.button('Go', { type: 'reset' }), TypeError);
  assert.throws(() => shared.button('', {}), TypeError);
  assert.throws(() => shared.button('Go', { when: 'hover' }), TypeError);
  assert.throws(() => shared.button('Go', { data: { 'bad key': 'x' } }), TypeError);

  for (const tone of ['neutral', 'info', 'success', 'warning', 'danger']) {
    assert.equal(shared.badge('Open', tone), `<span class="pp-tag" data-tone="${tone}">Open</span>`);
  }
  assert.equal(shared.badge('A&B'), '<span class="pp-tag" data-tone="neutral">A&amp;B</span>');
  assert.throws(() => shared.badge('Open', 'red'), TypeError);
});

test('sectionHeader, emptyHint, timelineItem and avatarInitials produce labelled structure', () => {
  const head = shared.sectionHeader({ id: 'q-head', title: 'Queue <1>', subtitle: '12 waiting', level: 3, actions: shared.button('New', { kind: 'primary' }) });
  assert.match(head, /^<header class="pp-section-head"><div class="pp-section-text"><h3 class="pp-section-title" id="q-head">Queue &lt;1&gt;<\/h3><p class="pp-section-sub">12 waiting<\/p><\/div><div class="pp-section-actions"><button/);
  assert.doesNotMatch(shared.sectionHeader({ title: 'Plain' }), /pp-section-sub|pp-section-actions|id=/);
  assert.throws(() => shared.sectionHeader({ title: 'X', level: 1 }), TypeError);
  assert.throws(() => shared.sectionHeader({ title: 'X', actions: 42 }), TypeError);

  assert.equal(shared.emptyHint('Nothing assigned to you.'), '<p class="pp-hint">Nothing assigned to you.</p>');
  assert.match(shared.emptyHint('None yet.', { action: shared.button('Add') }), /^<div class="pp-hint"><p>None yet\.<\/p><button/);

  const item = shared.timelineItem({ time: '2026-06-03T09:30', time_text: '3 Jun, 09:30', title: 'Approved by finance', body: 'Limit raised.', actor: 'Ada Lovelace', tone: 'success' });
  assert.match(item, /^<li class="pp-timeline-item" data-tone="success">/);
  assert.match(item, /<time datetime="2026-06-03T09:30">3 Jun, 09:30<\/time>/);
  assert.match(item, /<span class="pp-avatar" aria-hidden="true">AL<\/span><span class="pp-timeline-actor">Ada Lovelace<\/span>/);
  assert.match(shared.timelineItem({ time: '2026-06-03', title: 'Created' }), /<time datetime="2026-06-03">2026-06-03<\/time>/);
  assert.throws(() => shared.timelineItem({ time: 'yesterday', title: 'X' }), TypeError);

  assert.equal(shared.avatarInitials('Ada Lovelace'), '<span class="pp-avatar" aria-hidden="true">AL</span>');
  assert.equal(shared.avatarInitials('grace brewster hopper'), '<span class="pp-avatar" aria-hidden="true">GH</span>');
  assert.equal(shared.avatarInitials('Cher'), '<span class="pp-avatar" aria-hidden="true">C</span>');
  assert.throws(() => shared.avatarInitials('  '), TypeError);
});

test('filterBar, dateRange and pagination use shared labels and drop elements whose label is missing', () => {
  const labels = shared.SHARED_LABELS;
  const bar = shared.filterBar({ id: 'f1', search: { value: 'acme' }, filters: [{ label: 'Mine', active: true }, { label: 'Overdue' }], actions: shared.button('Export') }, labels);
  assert.match(bar, /^<div class="pp-filters"><div class="pp-filter-search" role="search" aria-label="Search"><label class="pp-sr-only" for="f1-search">Search<\/label><input class="pp-input" id="f1-search" type="search" placeholder="Search" value="acme"><\/div>/);
  assert.match(bar, /<div class="pp-chips" role="group" aria-label="Filters"><button type="button" class="pp-chip" aria-pressed="true">Mine<\/button><button type="button" class="pp-chip" aria-pressed="false">Overdue<\/button><\/div>/);
  assert.match(bar, /<div class="pp-filter-actions"><button[^>]*>Export<\/button><\/div><\/div>$/);
  assert.doesNotMatch(shared.filterBar({ id: 'f2', search: {} }, {}), /<input/, 'search needs its label');
  assert.throws(() => shared.filterBar({ search: {} }, labels), TypeError, 'search needs an id');

  const range = shared.dateRange({ from: '2026-06-01', to: { date: '2026-06-30', text: '30 Jun 2026' } }, labels);
  assert.equal(range, '<p class="pp-daterange"><span class="pp-daterange-part"><span class="pp-daterange-label">From</span> <time datetime="2026-06-01">2026-06-01</time></span><span class="pp-daterange-part"><span class="pp-daterange-label">To</span> <time datetime="2026-06-30">30 Jun 2026</time></span></p>');
  assert.throws(() => shared.dateRange({ from: '2026-07-01', to: '2026-06-01' }, labels), TypeError);

  const page = shared.pagination({ page: 1, pages: 8, total: 184 }, labels);
  assert.match(page, /^<nav class="pp-pagination" aria-label="Pagination">/);
  assert.match(page, /<p class="pp-pagination-status">184 results · Page 1 of 8<\/p>/);
  assert.match(page, /<button type="button" class="pp-btn" data-kind="secondary" disabled aria-label="Previous page">/);
  assert.match(page, /<button type="button" class="pp-btn" data-kind="secondary" aria-label="Next page">/);
  assert.match(shared.pagination({ page: 8, pages: 8 }, labels), /disabled aria-label="Next page"/);
  assert.equal(shared.pagination({ page: 2, pages: 3 }, {}), '', 'no pagination without its labels');
  assert.throws(() => shared.pagination({ page: 0, pages: 3 }, labels), TypeError);
});

test('dataTable renders accessible rows with drill links, row actions, sorting and bulk selection', async () => {
  const labels = shared.SHARED_LABELS;
  const html = shared.dataTable({
    caption: 'Open invoices',
    columns: [{ id: 'ref', label: 'Invoice', role: 'id' }, { id: 'customer', label: 'Customer' }, { id: 'amount', label: 'Amount', role: 'number' }, { id: 'status', label: 'Status', role: 'status' }],
    rows: [['INV-201', 'Northwind <Ltd>', 12840.5, { text: 'Overdue', tone: 'danger' }], ['INV-202', 'Contoso', 920, { text: 'Paid', tone: 'success' }]],
    drill: { column: 'ref', target: 'invoice-detail' },
    row_actions: [{ label: 'Remind' }, { label: 'Void', kind: 'danger' }],
    sortable: { columns: ['amount', 'customer'], active: 'amount', direction: 'descending' },
    selectable: { selected: [0], bulk_actions: [{ label: 'Send reminders' }] },
  }, labels);
  assert.match(html, /^<div class="pp-table-block">/);
  assert.match(html, /<div class="pp-bulk-bar" data-when-modifier~?="bulk-select"/);
  assert.match(html, /<p class="pp-bulk-count">1 selected<\/p>/);
  assert.match(html, /<div class="pp-table-wrap" role="region" tabindex="0" aria-label="Open invoices"><table class="pp-data-table"><caption class="pp-sr-only">Open invoices<\/caption>/);
  assert.match(html, /<th scope="col" class="pp-select" data-when-modifier="bulk-select"><label class="pp-select-hit"><input type="checkbox" aria-label="Select all rows"><\/label><\/th>/);
  assert.match(html, /<th scope="col" aria-sort="descending" data-role="number"><button type="button" class="pp-sort" aria-label="Sort by Amount">Amount<span class="pp-sort-icon" aria-hidden="true">↓<\/span><\/button><\/th>/);
  assert.match(html, /<th scope="col"><button type="button" class="pp-sort" aria-label="Sort by Customer">Customer<span class="pp-sort-icon" aria-hidden="true">↕<\/span><\/button><\/th>/);
  assert.match(html, /<th scope="col"><span class="pp-sr-only">Actions<\/span><\/th>/);
  assert.match(html, /<td class="pp-select" data-when-modifier="bulk-select"><label class="pp-select-hit"><input type="checkbox" aria-label="Select INV-201" checked><\/label><\/td>/);
  assert.match(html, /<th scope="row" data-role="id"><a class="pp-drill" href="#invoice-detail" data-drill-key="INV-201" aria-label="Open INV-201">INV-201<\/a><\/th>/);
  assert.match(html, /<td>Northwind &lt;Ltd&gt;<\/td>/);
  const { SHARED_STYLES: sharedCss } = await import('../../_refs/design/visual-library/render-shared.mjs');
  assert.match(sharedCss, /@container pattern \(max-width:43\.75rem\)\{[^@]*\.pp-select-hit\{min-inline-size:2\.75rem;min-block-size:2\.75rem\}/, 'a row checkbox hit area reaches 44px on phones');
  assert.match(html, /<td data-role="number">12,840.5<\/td>/);
  assert.match(html, /<td data-role="status"><span class="pp-tag" data-tone="danger">Overdue<\/span><\/td>/);
  assert.match(html, /<button type="button" class="pp-btn" data-kind="ghost" aria-label="Remind: INV-201">Remind<\/button><button type="button" class="pp-btn" data-kind="danger" aria-label="Void: INV-201" data-destructive="confirm">Void<\/button>/);
  assert.equal((html.match(/<tr>/g) ?? []).length, 3, 'header row plus two body rows');

  const plain = shared.dataTable({ caption: 'People', columns: [{ id: 'name', label: 'Name' }], rows: [['Ada']] }, {});
  assert.doesNotMatch(plain, /pp-select|pp-sort|pp-bulk|pp-drill|Actions/);
  assert.match(plain, /<th scope="row">Ada<\/th>/);

  const bad = [
    { caption: '', columns: [{ id: 'a', label: 'A' }], rows: [] },
    { caption: 'T', columns: [], rows: [] },
    { caption: 'T', columns: [{ id: 'a', label: 'A' }], rows: [['x', 'y']] },
    { caption: 'T', columns: [{ id: 'a', label: 'A' }], rows: [], row_actions: [{ label: '1' }, { label: '2' }, { label: '3' }, { label: '4' }] },
    { caption: 'T', columns: [{ id: 'a', label: 'A' }], rows: [], drill: { column: 'zzz', target: 'x' } },
    { caption: 'T', columns: [{ id: 'a', label: 'A', role: 'money' }], rows: [] },
    { caption: 'T', columns: [{ id: 'a', label: 'A' }], rows: [[{ text: 'x', tone: 'red' }]] },
    { caption: 'T', columns: [{ id: 'a', label: 'A' }], rows: [], sortable: { columns: ['b'] } },
    { caption: 'T', columns: [{ id: 'a', label: 'A' }], rows: [], extra: true },
  ];
  for (const spec of bad) assert.throws(() => shared.dataTable(spec, labels), TypeError, JSON.stringify(spec));
});

test('kpiTile wraps the kpi chart', () => {
  const html = shared.kpiTile({ id: 'kpi-orders', title: 'Orders', description: 'Daily orders this week.', unit: 'orders', period: 'This week', categories: ['Mon', 'Tue'], series: [{ name: 'Orders', values: [40, 46] }] });
  assert.match(html, /^<article class="pp-kpi"><figure class="pp-chart pp-chart-kpi" data-chart-type="kpi"/);
  assert.match(html, /<\/figure><\/article>$/);
  assert.throws(() => shared.kpiTile({ id: 'x', type: 'line' }), TypeError);
});

// ---------------------------------------------------------------- library vocabulary

test('library freezes the PC-002 vocabulary and maps every legacy pattern to a layout family', () => {
  assert.deepEqual(library.TEMPLATE_PROFILES, ['ops', 'dashboard', 'web']);
  assert.deepEqual(library.PROFILE_SURFACES, { ops: ['enterprise-portal', 'mobile-web'], dashboard: ['dashboard'], web: ['public-website', 'landing-page'] });
  assert.deepEqual(library.DEFAULT_THEME_BY_PROFILE, { ops: 'enterprise', dashboard: 'data-dense', web: 'modern-saas' });
  assert.deepEqual(library.DOMAINS, ['generic', 'crm', 'erp', 'hrm', 'sales', 'inventory']);
  const legacyJobs = [...new Set(library.catalog.patterns.flatMap((p) => p.jobs))];
  assert.equal(legacyJobs.length, 21);
  assert.equal(library.JOBS.length, 36);
  for (const job of legacyJobs) assert.ok(library.JOBS.includes(job), job);
  for (const job of ['approve-requests', 'follow-workflow', 'manage-tasks', 'schedule-work', 'review-notifications', 'audit-changes', 'manage-access', 'plan-board', 'monitor-kpis', 'analyze-trends', 'investigate-anomalies', 'convert-visitors', 'capture-leads', 'sell-products', 'show-work']) {
    assert.ok(library.JOBS.includes(job), job);
  }
  assert.equal(library.LAYOUT_FAMILIES.length, 24);
  assert.deepEqual(Object.keys(library.LEGACY_LAYOUT_FAMILY).sort(), [...LEGACY_PATTERNS].sort());
  for (const family of Object.values(library.LEGACY_LAYOUT_FAMILY)) assert.ok(library.LAYOUT_FAMILIES.includes(family), family);
  assert.equal(library.LEGACY_LAYOUT_FAMILY['op-dashboard'], 'dash-grid');
  assert.equal(library.LEGACY_LAYOUT_FAMILY['web-contact'], 'web-form');
  assert.deepEqual(library.BASE_STATES, ['data', 'loading', 'empty', 'no-results', 'error', 'permission-denied']);
  assert.deepEqual(library.MODIFIER_STATES, ['validation', 'saving', 'read-only', 'conflict', 'stale', 'bulk-select']);
  assert.deepEqual(library.SLOT_TYPES, ['text', 'list', 'table', 'chart', 'record', 'form', 'media']);
  for (const list of [library.DOMAINS, library.JOBS, library.LAYOUT_FAMILIES, library.BASE_STATES, library.MODIFIER_STATES]) assert.ok(Object.isFrozen(list));
});

test('library imports only node built-ins and tokens.mjs, and reads no fragment at import time', () => {
  const text = source('library.mjs');
  const imports = [...text.matchAll(/^import .* from '([^']+)';$/gm)].map((m) => m[1]);
  assert.deepEqual(imports.filter((m) => !m.startsWith('node:')), ['./tokens.mjs']);
  assert.doesNotMatch(text, /blocks(?:-[a-z]+)?\.mjs|render-shared\.mjs|render-template\.mjs/);
  assert.match(text, /export function loadCatalogV2\(/);
  assert.doesNotMatch(text.split('export function loadCatalogV2(')[0], /json\('catalog\/|readdirSync\(new URL\('catalog\//, 'fragments are read lazily');
});

test('validateLibrary accepts hyphenated license files such as sdcorejs-agent.txt', () => {
  assert.deepEqual(library.validateLibrary(), []);
});

// ---------------------------------------------------------------- blocks, templates, fragments

test('validateBlock accepts the block shape and rejects drift', () => {
  const good = block('blk-op-queue', 'ops', { title: 'text', items: 'table' }, ['bulk-select']);
  assert.deepEqual(library.validateBlock(good), []);
  assert.deepEqual(library.validateBlock({ ...good, name: 'Work queue' }), []);
  const cases = [
    [{ ...good, id: 'blk-web-queue' }, /prefix/],
    [{ ...good, id: 'queue' }, /prefix/],
    [{ ...good, kind: 'template' }, /kind/],
    [{ ...good, profile: 'mobile' }, /profile/],
    [{ ...good, slots: { title: 'string' } }, /slot/],
    [{ ...good, slots: {} }, /slot/],
    [{ ...good, modifiers: ['hover'] }, /modifier/],
    [{ ...good, modifiers: ['stale', 'stale'] }, /modifier/],
    [{ ...good, component_refs: { angular_core_ui: [{ ...row('a', 'b'), status: 'confirmed' }], nextjs: [] } }, /component/],
    [{ ...good, component_refs: { angular_core_ui: [{ need: 'a', component: 'b', status: 'candidate', evidence_refs: ['wiki'] }], nextjs: [] } }, /evidence/],
    [{ ...good, component_refs: { vue: [] } }, /component/],
    [{ ...good, source_refs: [] }, /source/],
    [{ ...good, extra: 1 }, /Unknown block/],
  ];
  for (const [input, message] of cases) {
    const errors = library.validateBlock(input);
    assert.ok(errors.some((e) => message.test(e)), `${JSON.stringify(input).slice(0, 80)} -> ${errors.join('; ')}`);
  }
});

test('validateTemplate checks vocabulary, block references, regions and declared states', () => {
  const blocks = new Map(fragments().ops.blocks.map((b) => [b.id, b]));
  const good = fragments().ops.templates[0];
  assert.deepEqual(library.validateTemplate(good, { blocks }), []);
  const variant = (regions) => ({ ...good, variants: [{ id: 'standard', name: 'Standard', regions }] });
  const cases = [
    [{ ...good, id: 'dash-queue' }, /prefix/],
    [{ ...good, id: 'web-page-queue', profile: 'web', surfaces: ['public-website'] }, /layout_family|job/],
    [{ ...good, surfaces: ['dashboard'] }, /surface/],
    [{ ...good, surfaces: ['enterprise-portal', 'smart-tv'] }, /surface/],
    [{ ...good, jobs: ['do-things'] }, /job/],
    [{ ...good, jobs: [] }, /job/],
    [{ ...good, domains: ['retail'] }, /domain/],
    [{ ...good, data_shapes: ['Flat Data'] }, /data_shape/],
    [{ ...good, style_tags: ['x'.repeat(41)] }, /style_tag/],
    [{ ...good, layout_family: 'carousel' }, /layout_family/],
    [variant([{ id: 'queue', block: 'blk-op-missing' }]), /Unknown block/],
    [variant([{ id: 'queue', block: 'blk-op-queue' }, { id: 'queue', block: 'blk-op-summary' }]), /region/],
    [variant([{ id: 'queue', block: 'blk-op-queue', bind: 'regions/queue' }]), /bind/],
    [variant([]), /region/],
    [{ ...good, variants: [] }, /variant/],
    [{ ...good, states: ['loading', 'error'] }, /data/],
    [{ ...good, states: ['data', 'hover'] }, /state/],
    [{ ...good, states: ['data', 'saving'] }, /saving/],
    [{ ...good, source_refs: ['nowhere'] }, /source/],
    [{ ...good, legacy_pattern: true }, /Unknown template/],
  ];
  for (const [input, message] of cases) {
    const errors = library.validateTemplate(input, { blocks });
    assert.ok(errors.some((e) => message.test(e)), `${JSON.stringify(input).slice(0, 90)} -> ${errors.join('; ')}`);
  }
  const bound = variant([{ id: 'queue', block: 'blk-op-queue', bind: '/regions/shared_queue' }]);
  assert.deepEqual(library.validateTemplate(bound, { blocks }), []);
});

test('validateCatalogFragment keeps each fragment within its own profile', () => {
  const f = fragments();
  assert.deepEqual(library.validateCatalogFragment(f.ops, 'ops'), []);
  assert.deepEqual(library.validateCatalogFragment(f.web, 'web'), []);
  const themes = { schema_version: 1, kind: 'catalog-fragment', profile: 'themes', templates: [], blocks: [], themes: [{ id: 'enterprise', name: 'Enterprise', direction: 'enterprise', path: 'themes/v2/enterprise.json' }] };
  assert.deepEqual(library.validateCatalogFragment(themes, 'themes'), []);
  const cases = [
    [f.ops, 'web', /profile/],
    [{ ...f.ops, kind: 'catalog' }, 'ops', /kind/],
    [{ ...f.ops, schema_version: 2 }, 'ops', /schema_version/],
    [{ ...f.ops, themes: themes.themes }, 'ops', /theme/],
    [{ ...f.ops, templates: [{ ...f.ops.templates[0], profile: 'web' }] }, 'ops', /profile/],
    [{ ...f.ops, blocks: [...f.ops.blocks, f.ops.blocks[0]] }, 'ops', /Duplicate/],
    [{ ...f.ops, labels: { 'Bad Key': 'x' } }, 'ops', /label/],
    [{ ...f.ops, labels: { owner: '' } }, 'ops', /label/],
    [{ ...themes, themes: [{ ...themes.themes[0], path: 'themes/enterprise.json' }] }, 'themes', /path/],
    [{ ...themes, themes: [{ ...themes.themes[0], direction: 'retro' }] }, 'themes', /direction/],
    [{ ...themes, templates: f.ops.templates }, 'themes', /template/],
    [{ ...f.ops, extra: [] }, 'ops', /Unknown fragment/],
  ];
  for (const [input, profile, message] of cases) {
    const errors = library.validateCatalogFragment(input, profile);
    assert.ok(errors.some((e) => message.test(e)), `${profile} -> ${errors.join('; ')}`);
  }
});

test('loadCatalogV2 merges legacy patterns and fragments in a fixed order and rejects duplicate ids', () => {
  const merged = catalogV2();
  assert.ok(Object.isFrozen(merged) && Object.isFrozen(merged.templates));
  const ids = merged.templates.map((t) => t.id);
  assert.deepEqual(ids.slice(0, LEGACY_PATTERNS.length), LEGACY_PATTERNS);
  assert.deepEqual(ids.slice(LEGACY_PATTERNS.length), ['op-fixture-queue', 'web-page-fixture']);
  const reversed = library.loadCatalogV2({ fragments: { web: fragments().web, ops: fragments().ops } });
  assert.deepEqual(reversed.templates.map((t) => t.id), ids, 'order is fixed, not input order');
  assert.deepEqual(merged.blocks.map((b) => b.id), ['blk-op-queue', 'blk-op-summary', 'blk-web-hero']);
  assert.deepEqual(merged.fragments, ['ops', 'web']);

  const legacy = merged.templates.find((t) => t.id === 'op-list');
  assert.equal(legacy.legacy_pattern, true);
  assert.equal(legacy.kind, 'template');
  assert.equal(legacy.profile, 'ops');
  assert.equal(legacy.layout_family, 'list');
  assert.deepEqual(legacy.variants.map((v) => v.id), ['standard', 'summary']);
  assert.deepEqual(legacy.domains, ['generic']);
  assert.equal(merged.templates.find((t) => t.id === 'op-dashboard').profile, 'dashboard');
  assert.equal(merged.templates.find((t) => t.id === 'web-faq').profile, 'web');

  const themeIds = merged.themes.map((t) => t.id);
  assert.deepEqual(themeIds, library.catalog.themes.map((t) => t.id));
  assert.ok(merged.themes.every((t) => t.direction === 'legacy' && t.legacy_theme === true));

  assert.deepEqual(merged.labels.ops, { queue_owner: 'Owner' });
  assert.deepEqual(merged.labels.web, {});
  assert.deepEqual(merged.labels.dashboard, {});

  const clash = fragments();
  clash.ops.templates.push({ ...clash.ops.templates[0], id: 'op-list' });
  assert.throws(() => library.loadCatalogV2({ fragments: clash }), /Duplicate catalog id: op-list/);
  const crossBlock = fragments();
  crossBlock.web.blocks.push({ ...crossBlock.ops.blocks[0] });
  assert.throws(() => library.loadCatalogV2({ fragments: crossBlock }), TypeError);
  const missingBlock = fragments();
  missingBlock.web.templates[0].variants[0].regions[0].block = 'blk-op-queue';
  assert.doesNotThrow(() => library.loadCatalogV2({ fragments: missingBlock }), 'templates may use blocks from another fragment');
  assert.throws(() => library.loadCatalogV2({ fragments: { mobile: {} } }), TypeError);
});

test('loadCatalogV2 without fixtures reads the repository fragments that exist', () => {
  const merged = library.loadCatalogV2();
  for (const id of LEGACY_PATTERNS) assert.ok(merged.templates.some((t) => t.id === id && t.legacy_pattern === true), id);
  for (const fragment of merged.fragments) assert.ok(['ops', 'dashboard', 'web', 'themes'].includes(fragment));
  for (const profile of library.TEMPLATE_PROFILES) assert.equal(typeof library.TEMPLATE_LABELS[profile], 'object');
});

// ---------------------------------------------------------------- themes

test('loadThemeV2 upgrades legacy themes and the project fallback', () => {
  for (const id of ['project', ...library.catalog.themes.map((t) => t.id)]) {
    const theme = library.loadThemeV2(id);
    assert.equal(theme.schema_version, 2, id);
    assert.equal(theme.id, id);
    assert.deepEqual(validateTheme(theme), [], id);
  }
  assert.equal(library.loadThemeV2('project').color.light.accent, library.DEFAULT_TOKENS.accent.toLowerCase());
  assert.throws(() => library.loadThemeV2('nope'), TypeError);
  assert.throws(() => library.loadThemeV2('../x'), TypeError);
});

test('applyTokenOverrides edits token groups by dotted path without mutating the theme', () => {
  const base = library.loadThemeV2('project');
  const before = JSON.stringify(base);
  const next = library.applyTokenOverrides(base, { 'color.light.accent': '#0f5132', 'radius.md': 4, 'chart.categorical.0': '#123456', 'expressiveness.gradient': true });
  assert.equal(JSON.stringify(base), before);
  assert.equal(next.color.light.accent, '#0f5132');
  assert.equal(next.radius.md, 4);
  assert.equal(next.chart.categorical[0], '#123456');
  assert.equal(next.expressiveness.gradient, true);
  for (const bad of [{ id: 'x' }, { 'name': 'X' }, { 'color.light.nope': '#000000' }, { 'chart.categorical.99': '#000000' }, { 'radius': 4 }, { 'color.light.accent': { a: 1 } }, { '__proto__.x': 1 }]) {
    assert.throws(() => library.applyTokenOverrides(base, bad), TypeError, JSON.stringify(bad));
  }
});

// ---------------------------------------------------------------- content packs and designs

const queueContent = () => ({ regions: { summary: { metrics: ['12 waiting'], note: 'Updated hourly.' }, queue: { title: 'Queue', items: { columns: [{ id: 'ref', label: 'Ref' }], rows: [['Q-1']] } } } });

test('validateContentPack binds screens to templates, regions and block slots', () => {
  const catalog = catalogV2();
  const pack = { id: 'pack-fixture', kind: 'content-pack', domain: 'crm', screens: [
    { id: 'queue', template: 'op-fixture-queue', variant: 'standard', content: queueContent() },
    { id: 'legacy-list', template: 'op-list', variant: 'summary', content: { pattern: { title: 'Leads', subtitle: '4 open leads.' } } },
  ] };
  assert.deepEqual(library.validateContentPack(pack, { catalog }), []);
  const screen = (patch) => ({ ...pack, screens: [{ ...pack.screens[0], ...patch }] });
  const cases = [
    [{ ...pack, id: 'crm' }, /id/],
    [{ ...pack, domain: 'retail' }, /domain/],
    [{ ...pack, screens: [] }, /screen/],
    [{ ...pack, screens: [pack.screens[0], pack.screens[0]] }, /Duplicate screen/],
    [screen({ template: 'op-missing' }), /Unknown template/],
    [screen({ variant: 'wide' }), /variant/],
    [screen({ content: { pattern: {} } }), /regions/],
    [screen({ content: { regions: { ...queueContent().regions, extra: { title: 'x' } } } }), /extra/],
    [screen({ content: { regions: { summary: queueContent().regions.summary } } }), /region queue/],
    [screen({ content: { regions: { ...queueContent().regions, queue: { title: 'Q', color: 'red' } } } }), /slot color/],
    [screen({ content: { regions: { ...queueContent().regions, queue: { title: 7 } } } }), /slot title/],
    [screen({ content: { regions: { ...queueContent().regions, queue: { items: { rows: [] } } } } }), /slot items/],
    [{ ...pack, screens: [{ ...pack.screens[1], content: { regions: {} } }] }, /pattern/],
    [{ ...pack, screens: [{ ...pack.screens[1], content: { pattern: { rows: 'x' } } }] }, /content rows/],
    [{ ...pack, extra: 1 }, /Unknown content pack/],
  ];
  for (const [input, message] of cases) {
    const errors = library.validateContentPack(input, { catalog });
    assert.ok(errors.some((e) => message.test(e)), `${JSON.stringify(input).slice(0, 100)} -> ${errors.join('; ')}`);
  }
});

function design(patch = {}) {
  return {
    schema_version: 1, kind: 'sdcorejs-design',
    template: { id: 'op-fixture-queue', variant: 'standard' },
    theme: { id: 'project' }, mode: 'light', switch_themes: ['ocean-depths'],
    overrides: { tokens: { 'color.light.accent': '#1d4ed8' } },
    content: queueContent(), state: { base: 'data', modifiers: ['bulk-select'] },
    viewport: 'desktop', locale: 'en', labels: {}, library_revision: library.libraryRevision(),
    ...patch,
  };
}

test('validateDesign accepts new and legacy templates and rejects contract drift (PC-005)', () => {
  const catalog = catalogV2();
  assert.deepEqual(library.validateDesign(design(), { catalog }), []);
  const legacy = design({ template: { id: 'op-list', variant: 'standard' }, content: { pattern: {} }, state: { base: 'empty', modifiers: [] }, switch_themes: [] });
  assert.deepEqual(library.validateDesign(legacy, { catalog }), []);
  const inline = design({ theme: { inline: library.loadThemeV2('ocean-depths') }, overrides: { tokens: {} } });
  assert.deepEqual(library.validateDesign(inline, { catalog }), []);
  const cases = [
    [design({ kind: 'design' }), /kind/],
    [design({ template: { id: 'op-missing', variant: 'standard' } }), /Unknown template/],
    [design({ template: { id: 'op-fixture-queue', variant: 'wide' } }), /variant/],
    [design({ theme: { id: 'nope' } }), /theme/],
    [design({ theme: { inline: { schema_version: 2 } } }), /theme/],
    [design({ theme: { id: 'project', inline: {} } }), /theme/],
    [design({ mode: 'dark' }), /dark/],
    [design({ mode: 'dim' }), /mode/],
    [design({ switch_themes: ['a', 'b', 'c', 'd', 'e'] }), /switch_themes/],
    [design({ switch_themes: ['nope'] }), /switch_themes/],
    [design({ overrides: { tokens: { 'color.light.accent': 'red' } } }), /override/],
    [design({ overrides: { tokens: { 'id': 'x' } } }), /override/],
    [design({ overrides: {} }), /override/],
    [design({ content: { pattern: {} } }), /regions/],
    [design({ state: { base: 'loading', modifiers: ['bulk-select'] } }), /modifier/],
    [design({ state: { base: 'data', modifiers: ['saving'] } }), /modifier/],
    [design({ state: { base: 'no-results', modifiers: [] } }), /state/],
    [design({ viewport: 'watch' }), /viewport/],
    [design({ locale: 'english!' }), /locale/],
    [design({ labels: { 'Bad Key': 'x' } }), /label/],
    [design({ labels: { owner: '' } }), /label/],
    [design({ library_revision: 'sha256:0' }), /Stale library revision/],
    [design({ extra: 1 }), /Unknown design/],
  ];
  for (const [input, message] of cases) {
    const errors = library.validateDesign(input, { catalog });
    assert.ok(errors.some((e) => message.test(e)), `${JSON.stringify(input).slice(0, 120)} -> ${errors.join('; ')}`);
  }
  const darkTheme = design({ theme: { id: 'midnight-galaxy' }, mode: 'light', overrides: { tokens: {} }, switch_themes: [] });
  assert.deepEqual(library.validateDesign(darkTheme, { catalog }), []);
});
