// Dashboard profile: blocks, styles, catalog fragment and content packs (spec AC-009,
// architecture PC-002..PC-004 and PC-011, boundaries B-001 and B-002).
// Node built-ins only; no browser and no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as blocksModule from '../../_refs/design/visual-library/blocks-dashboard.mjs';
import * as stylesModule from '../../_refs/design/visual-library/styles-dashboard.mjs';
import { SHARED_LABELS, escapeText } from '../../_refs/design/visual-library/render-shared.mjs';
import { CHART_LABELS, formatChartNumber } from '../../_refs/design/visual-library/charts.mjs';
import * as library from '../../_refs/design/visual-library/library.mjs';
import { designForScreen, renderDesignDocument, renderDesignFragment, assertDesignRenders, FRAME_STYLES } from '../../_refs/design/visual-library/render-template.mjs';
import { buildHandoffPackage } from '../../_refs/design/visual-library/handoff-package.mjs';

const root = new URL('../../', import.meta.url);
const read = (relative) => readFileSync(new URL(relative, root), 'utf8');
const VL = '_refs/design/visual-library/';
const TYPES = ['executive', 'analytics', 'operations', 'sales', 'finance', 'inventory', 'customer', 'project', 'performance'];
const FAMILIES = ['dash-grid', 'dash-narrative', 'dash-monitor'];
const DASH_JOBS = ['monitor-kpis', 'analyze-trends', 'investigate-anomalies', 'monitor-overview', 'track-work'];
const SEVERITIES = ['critical', 'warning', 'watch'];
const CHART_REGIONS = ['trend', 'compare', 'dist', 'funnel'];
const ID = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;
const SCOPE = '.pp-frame[data-profile="dashboard"]';
const { DASHBOARD_BLOCKS } = blocksModule;
const { DASHBOARD_STYLES } = stylesModule;
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const fragment = JSON.parse(read(`${VL}catalog/dashboard.json`));
const packFiles = readdirSync(new URL(`${VL}content-packs/dashboards/`, root)).filter((f) => f.endsWith('.json')).sort();
const packs = Object.fromEntries(packFiles.map((f) => [f.replace(/\.json$/, ''), JSON.parse(read(`${VL}content-packs/dashboards/${f}`))]));
const labels = Object.freeze({ ...SHARED_LABELS, ...fragment.labels });
const blocks = new Map(fragment.blocks.map((b) => [b.id, b]));
const templates = new Map(fragment.templates.map((t) => [t.id, t]));

const deepFreeze = (value) => {
  if (value && typeof value === 'object') { Object.values(value).forEach(deepFreeze); Object.freeze(value); }
  return value;
};
const ctxFor = (region, extra = {}) => ({ labels, locale: 'en', profile: 'dashboard', viewport: 'desktop', state: 'data', ids: (name) => `r-${region}-${name}`, ...extra });
const renderRegion = (region, slots, extra) => DASHBOARD_BLOCKS[region.block](blocks.get(region.block), slots, ctxFor(region.id, extra));

/** Every screen of every pack with its template, variant and rendered regions. */
const screens = Object.entries(packs).flatMap(([type, pack]) => pack.screens.map((screen) => {
  const template = templates.get(screen.template);
  const variant = template?.variants.find((v) => v.id === screen.variant);
  return { type, pack, screen, template, variant, regions: screen.content.regions };
}));
const rendered = screens.map((s) => ({
  ...s,
  html: Object.fromEntries(s.variant.regions.map((region) => [region.id, renderRegion(region, s.regions[region.id])])),
}));

/** Static import statements, single or multi-line: [{ names, from }]. */
const importsOf = (text) => [...text.matchAll(/^\s*import\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"]/gm)]
  .map((m) => ({ names: m[1].replace(/\s+/g, ' ').trim(), from: m[2] }));

const sum = (values) => Math.round(values.reduce((a, v) => a + v, 0) * 100) / 100;
const number = (cell) => (typeof cell === 'number' ? cell : Number(typeof cell === 'string' ? cell.replace(/,/g, '') : cell?.text));

test('each module exports exactly one name', () => {
  assert.deepEqual(Object.keys(blocksModule), ['DASHBOARD_BLOCKS']);
  assert.deepEqual(Object.keys(stylesModule), ['DASHBOARD_STYLES']);
  assert.equal(typeof DASHBOARD_STYLES, 'string');
});

test('the block module imports only the shared helpers and charts and stays pure (B-001)', () => {
  const text = read(`${VL}blocks-dashboard.mjs`);
  const imports = importsOf(text);
  assert.deepEqual(imports.map((i) => i.from).sort(), ['./charts.mjs', './render-shared.mjs']);
  assert.equal((text.match(/^\s*import\b/gm) ?? []).length, imports.length, 'every import statement is accounted for');
  assert.match(imports.find((i) => i.from === './charts.mjs').names, /^\{ renderChart \}$/);
  assert.doesNotMatch(text, /\bimport\s*\(|\brequire\s*\(|node:/, 'no dynamic import, require or node built-in');
  assert.doesNotMatch(text, /\bDate\b|Math\.random|process\.|globalThis|\bfetch\(/);
  assert.doesNotMatch(text, /#[0-9a-fA-F]{3,8}\b/, 'no hex colour literal');
  assert.doesNotMatch(text, /style="/, 'no inline styles');
  const styles = read(`${VL}styles-dashboard.mjs`);
  assert.deepEqual(importsOf(styles), [], 'the style module is a plain string');
  assert.doesNotMatch(styles, /^\s*import\b|\bimport\s*\(|\brequire\s*\(/m, 'no import of any form');
});

test('dashboard styles are scoped and use theme tokens only (B-002)', () => {
  const css = DASHBOARD_STYLES;
  assert.doesNotMatch(read(`${VL}styles-dashboard.mjs`), /#[0-9a-fA-F]{3,8}\b/, 'no hex colour literal');
  assert.doesNotMatch(css, /font-size:\s*(?!var\(--pp-type-\d+\))/, 'font sizes come from the theme scale');
  assert.doesNotMatch(css, /box-shadow:\s*(?!var\(--pp-shadow-(?:flat|raised|overlay)\)|none)/, 'shadows come from the theme');
  assert.doesNotMatch(css, /gradient|rgba?\(|hsla?\(|oklch\(|@media|!important/, 'one accent, no gradients, no colour literals or media queries');
  const queries = [...css.matchAll(/@container[^{]*/g)].map((m) => m[0].trim());
  assert.ok(queries.length >= 2);
  for (const query of queries) assert.match(query, /^@container pattern \(max-width:(56\.25|43\.75)rem\)$/);
  const flat = css.replace(/@container[^{]*\{/g, '');
  const selectors = [...flat.matchAll(/([^{}]+)\{[^{}]*\}/g)].map((m) => m[1].trim()).filter(Boolean);
  assert.ok(selectors.length > 40);
  for (const group of selectors) {
    let depth = 0;
    let current = '';
    const parts = [];
    for (const ch of group) {
      if (ch === '(') depth += 1;
      if (ch === ')') depth -= 1;
      if (ch === ',' && depth === 0) { parts.push(current); current = ''; } else current += ch;
    }
    parts.push(current);
    for (const selector of parts.map((p) => p.trim())) {
      assert.ok(selector.startsWith(SCOPE) || selector.startsWith('.pp-dash-'), `unscoped selector: ${selector}`);
    }
  }
  for (const family of FAMILIES) assert.ok(css.includes(`[data-layout="${family}"]`), `${family} has a layout`);
});

test('there is exactly one renderer per fragment block and every block declares its source', () => {
  assert.ok(Object.isFrozen(DASHBOARD_BLOCKS));
  assert.deepEqual(Object.keys(DASHBOARD_BLOCKS).sort(), fragment.blocks.map((b) => b.id).sort());
  for (const renderer of Object.values(DASHBOARD_BLOCKS)) assert.equal(typeof renderer, 'function');
  for (const block of fragment.blocks) {
    assert.match(block.id, /^blk-dash-[a-z-]+$/);
    assert.equal(block.profile, 'dashboard');
    assert.ok(block.source_refs.length > 0);
  }
});

test('the fragment and every pack pass the library validators', () => {
  assert.deepEqual(library.validateCatalogFragment(fragment, 'dashboard'), []);
  const catalog = library.loadCatalogV2({ fragments: { dashboard: fragment } });
  assert.deepEqual(Object.keys(packs).sort(), [...TYPES].sort());
  for (const [type, pack] of Object.entries(packs)) {
    assert.deepEqual(library.validateContentPack(pack, { catalog }), [], type);
    assert.equal(pack.id, `pack-dash-${type}`);
    assert.ok(library.DOMAINS.includes(pack.domain));
    assert.ok(templates.get(`dash-${type}`).domains.includes(pack.domain), `${type}: pack domain fits the template`);
  }
});

test('the dashboard fragment and packs load into the full merged catalog without id collisions', () => {
  const catalog = library.loadCatalogV2();
  assert.ok(catalog.fragments.includes('dashboard'));
  const ids = [...catalog.templates, ...catalog.blocks, ...catalog.themes].map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length, 'catalog ids are unique across profiles');
  for (const item of [...fragment.templates, ...fragment.blocks]) {
    assert.equal(ids.filter((id) => id === item.id).length, 1, `${item.id} appears once`);
  }
  assert.deepEqual(catalog.labels.dashboard, fragment.labels);
  const loaded = library.loadContentPacks({ catalog });
  const packIds = loaded.map((pack) => pack.id);
  assert.equal(new Set(packIds).size, packIds.length, 'pack ids are unique across areas');
  for (const pack of Object.values(packs)) {
    assert.deepEqual(loaded.find((item) => item.id === pack.id), pack, `${pack.id} is loaded as authored`);
  }
});

test('nine dashboard templates use the three layout families, dashboard jobs and fitting states', () => {
  assert.deepEqual(fragment.templates.map((t) => t.id).sort(), TYPES.map((t) => `dash-${t}`).sort());
  assert.deepEqual([...new Set(fragment.templates.map((t) => t.layout_family))].sort(), [...FAMILIES].sort());
  for (const template of fragment.templates) {
    assert.equal(template.profile, 'dashboard');
    assert.deepEqual(template.surfaces, ['dashboard']);
    assert.ok(template.jobs.length > 0 && template.jobs.every((job) => DASH_JOBS.includes(job)), template.id);
    assert.ok(template.variants.length >= 2, `${template.id} has meaningful variants`);
    for (const state of ['data', 'loading', 'empty', 'no-results', 'error', 'permission-denied', 'stale', 'bulk-select']) {
      assert.ok(template.states.includes(state), `${template.id}: ${state}`);
    }
    for (const variant of template.variants) {
      const ids = variant.regions.map((r) => r.id);
      assert.deepEqual(ids.slice(0, 2), ['header', 'filters'], `${template.id}/${variant.id}: persistent regions lead`);
      for (const region of ['kpis', 'attention', 'trend', 'compare', 'dist', 'table']) assert.ok(ids.includes(region), `${template.id}/${variant.id}: ${region}`);
      assert.ok(ids.indexOf('kpis') < ids.indexOf('attention'), 'read before detect');
      const triage = variant.id === 'compact' && ['dash-grid', 'dash-monitor'].includes(template.layout_family);
      assert.equal(ids.indexOf('table') < ids.indexOf('trend'), triage, `${template.id}/${variant.id}: table placement follows the variant (dashboards.md UX-DASH-LAYOUT)`);
      assert.equal(ids.includes('funnel'), ['dash-sales', 'dash-customer'].includes(template.id), `${template.id}: funnel only where a conversion exists`);
      assert.equal(ids.includes('insight'), template.layout_family === 'dash-narrative', `${template.id}: narrative insight`);
    }
  }
});

test('every template x variant is covered by a pack screen of its own type', () => {
  const covered = new Set(screens.map((s) => `${s.screen.template}/${s.screen.variant}`));
  for (const template of fragment.templates) {
    for (const variant of template.variants) assert.ok(covered.has(`${template.id}/${variant.id}`), `${template.id}/${variant.id}`);
  }
  for (const s of screens) assert.equal(s.screen.template, `dash-${s.type}`);
  for (const pack of Object.values(packs)) {
    const [first, ...rest] = pack.screens;
    for (const other of rest) assert.deepEqual(other.content, first.content, `${pack.id}: screens share one data set`);
  }
});

test('read: KPIs carry unit, period and a comparison with a direction-aware tone', () => {
  for (const { type, regions, html } of rendered) {
    const kpis = regions.kpis.kpis;
    assert.ok(kpis.length >= 3 && kpis.length <= 6, `${type}: three to six KPIs`);
    for (const kpi of kpis) {
      assert.equal(kpi.type, 'kpi');
      assert.ok(kpi.unit && kpi.period && kpi.title && kpi.description, `${type}/${kpi.title}`);
      assert.ok(typeof kpi.baseline === 'number' || kpi.series[0].values.length >= 2, `${type}/${kpi.title}: comparison`);
      if (kpi.better !== undefined) assert.ok(['up', 'down'].includes(kpi.better));
    }
    assert.equal((html.kpis.match(/class="pp-kpi"/g) ?? []).length, kpis.length);
    assert.equal((html.kpis.match(/class="pp-chart-compare"/g) ?? []).length, kpis.length, `${type}: every KPI prints its comparison`);
    assert.ok(kpis.some((k) => k.better === 'down') || type === 'executive' || type === 'sales', `${type}: a lower-is-better KPI where it applies`);
  }
});

test('read: trend, comparison, distribution and funnel charts answer their question', () => {
  const kinds = { trend: ['line', 'area'], compare: ['bar', 'grouped-bar'], dist: ['histogram', 'donut', 'stacked-bar'], funnel: ['funnel'] };
  for (const { type, regions, html } of rendered) {
    for (const [region, allowed] of Object.entries(kinds)) {
      if (!regions[region]) continue;
      const chart = regions[region].chart;
      assert.ok(allowed.includes(chart.type), `${type}/${region}: ${chart.type}`);
      for (const key of ['title', 'description', 'unit', 'period']) assert.ok(typeof chart[key] === 'string' && chart[key].length > 0, `${type}/${region}: ${key}`);
      assert.match(html[region], /<svg class="pp-chart-svg" role="img"(?: [a-z-]+="[^"]*")*><title>/, `${type}/${region}: the SVG's first child is its title`);
      assert.doesNotMatch(html[region], /<svg class="pp-chart-svg"[^>]*aria-labelledby/, `${type}/${region}: the SVG is named by its title alone`);
      assert.ok(html[region].includes(`>${escapeText(chart.description)}</title>`), `${type}/${region}: the SVG is named once, by its description`);
      assert.doesNotMatch(html[region], /<desc[\s>]/, `${type}/${region}: no second description element`);
      const heading = `<h2 class="pp-section-title" id="r-${region}-h">${escapeText(chart.title)}</h2>`;
      assert.ok(html[region].includes(heading), `${type}/${region}: one visible card heading`);
      assert.match(html[region], new RegExp('^<div class="pp-dash-card pp-dash-chart-card"><header class="pp-section-head">.*?</header><figure class="pp-chart'), `${type}/${region}: the visible heading directly precedes the figure`);
      assert.doesNotMatch(html[region], /<figure[^>]*aria-label/, `${type}/${region}: the figure adds no second name for the title`);
      assert.doesNotMatch(html[region], /pp-sr-only/, `${type}/${region}: no hidden duplicate heading`);
      assert.ok(html[region].includes(`${escapeText(chart.unit)} · ${escapeText(chart.period)}`), `${type}/${region}: unit and period shown`);
      for (const mark of ['baseline', 'target']) {
        if (chart[mark] === undefined) continue;
        const text = escapeRegExp(escapeText(chart.labels?.[mark] ?? CHART_LABELS[mark]));
        // The chart prints every value at one precision, so compare the printed reference value numerically.
        const value = '([\\d,]+(?:\\.\\d+)?)';
        const line = `<line class="pp-chart-ref" data-mark="${mark}" data-value="${escapeRegExp(String(chart[mark]))}"[^>]*/>`;
        assert.match(html[region], new RegExp(line), `${type}/${region}: the ${mark} line is drawn`);
        // A line or area chart labels a reference beside its line when the label clears the data;
        // otherwise, and in every bar chart, the reference key above the plot names it with a line sample.
        const key = `<li data-ref="${mark}"><svg class="pp-chart-key"[^>]*><line class="pp-chart-ref" data-mark="${mark}"[^>]*/></svg><span>${text} ${value}</span></li>`;
        const tied = ['line', 'area'].includes(chart.type)
          ? new RegExp(`<text class="pp-chart-label pp-chart-ref-label" data-ref="${mark}"[^>]*>${text} ${value}</text>|${key}`)
          : new RegExp(key);
        const found = html[region].match(tied);
        assert.ok(found, `${type}/${region}: the ${mark} line carries its own label and value`);
        assert.equal(Number((found[1] ?? found[2]).replace(/,/g, '')), chart[mark], `${type}/${region}: the ${mark} label prints its value`);
        assert.ok(['line', 'area'].includes(chart.type) || !html[region].includes(`pp-chart-ref-label" data-ref="${mark}"`), `${type}/${region}: a bar chart keys its references`);
        assert.match(html[region], new RegExp(`<caption>[^<]*; ${text} [\\d,.]+[;)]`), `${type}/${region}: the data table states the ${mark}`);
      }
    }
    const trend = regions.trend.chart;
    assert.ok(trend.baseline !== undefined || trend.target !== undefined, `${type}: the trend has a labelled baseline or target`);
    assert.ok(trend.series.length === 1, `${type}: one series per trend keeps end labels readable`);
    const values = trend.series.flatMap((s) => s.values);
    if (Math.min(...values) > Math.max(...values) / 2) assert.equal(trend.type, 'line', `${type}: a trend far from zero floats its axis as a line, not an area from zero`);
  }
  for (const type of ['sales', 'customer']) {
    const funnel = packs[type].screens[0].content.regions.funnel.chart;
    assert.equal(funnel.type, 'funnel');
    const values = funnel.series[0].values;
    assert.ok(values.every((v, i) => i === 0 || v <= values[i - 1]), `${type}: funnel stages only narrow`);
  }
});

test('detect and act: attention items are prioritised and each carries a reason and a next action', () => {
  for (const { type, regions, html } of rendered) {
    const items = regions.attention.items;
    assert.ok(items.length >= 3 && items.length <= 6, `${type}: three to six items`);
    const order = items.map((item) => SEVERITIES.indexOf(item.severity));
    assert.ok(order.every((rank, i) => rank >= 0 && (i === 0 || rank >= order[i - 1])), `${type}: sorted by severity`);
    assert.ok(items.some((item) => item.severity !== 'watch'), `${type}: something to act on`);
    for (const item of items) {
      assert.ok(item.title && item.reason && item.action?.label, `${type}/${item.title}`);
      assert.doesNotMatch(item.action.label, /^(View|Details|Open|More|Click here)$/, `${type}: the action is named for the work`);
    }
    const count = (pattern) => (html.attention.match(pattern) ?? []).length;
    assert.equal(count(/class="pp-dash-attention-item"/g), items.length);
    assert.equal(count(/class="pp-dash-attention-action"><button /g), items.length, `${type}: every item renders a next action`);
    assert.equal(count(/<span class="pp-tag" data-tone="/g) >= items.length, true, `${type}: severity is a labelled tag`);
    assert.ok(html.attention.includes(`>${items.length} open<`), `${type}: open count in the heading`);
    assert.ok(regions.attention.bulk_actions?.length >= 1, `${type}: bulk action for bulk-select`);
  }
});

test('act: filters keep a date range and the table drills into records with consistent totals', () => {
  for (const { type, regions, html } of rendered) {
    const { period, compare, filters } = regions.filters;
    assert.match(period.from.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(period.to.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(period.from.date <= period.to.date, `${type}: date range runs forward`);
    assert.ok(compare && filters.length >= 2 && filters.filter((f) => f.active).length === 1, `${type}: comparison basis and one active scope`);
    assert.ok(html.filters.includes(`<time datetime="${period.from.date}">`) || html.filters.includes(period.from.text), `${type}: date range rendered`);
    const { table } = regions.table;
    assert.ok(table.drill && table.columns.some((c) => c.id === table.drill.column), `${type}: drill target`);
    assert.ok(table.rows.length >= 3);
    assert.equal((html.table.match(/class="pp-drill" href="#/g) ?? []).length, table.rows.length, `${type}: every row drills`);
    assert.ok(html.table.includes(`href="#${table.drill.target}"`));
    assert.doesNotMatch(html.table, /data-when-modifier/, `${type}: the table declares no modifier`);
    const headerActions = regions.header.actions ?? [];
    assert.ok(headerActions.filter((a) => a.kind === 'primary').length <= 1, `${type}: one primary action`);
  }
});

const kpi = (r, title) => r.kpis.kpis.find((k) => k.title === title).series[0].values.at(-1);
const series = (r, region, name) => (name ? r[region].chart.series.find((s) => s.name === name) : r[region].chart.series[0]).values;
const total = (r, region, name) => sum(series(r, region, name));
const allSeries = (r, region) => sum(r[region].chart.series.flatMap((s) => s.values));
const column = (r, id) => {
  const { columns, rows } = r.table.table;
  const index = columns.findIndex((c) => c.id === id);
  return sum(rows.map((row) => number(row[index])));
};
const cell = (r, key, id) => {
  const { columns, rows } = r.table.table;
  return number(rows.find((row) => row[0] === key)[columns.findIndex((c) => c.id === id)]);
};
const CONSISTENCY = {
  executive: (r) => [[kpi(r, 'Net revenue'), total(r, 'compare'), total(r, 'dist'), column(r, 'revenue'), series(r, 'trend').at(-1)], [kpi(r, 'Orders'), column(r, 'orders')]],
  analytics: (r) => [[kpi(r, 'Sessions'), total(r, 'compare'), total(r, 'dist'), column(r, 'sessions'), series(r, 'trend').at(-1)]],
  operations: (r) => [[kpi(r, 'Orders shipped'), total(r, 'trend'), total(r, 'compare', 'Today'), column(r, 'shipped')], [kpi(r, 'Backlog'), allSeries(r, 'dist'), column(r, 'backlog')]],
  sales: (r) => [[kpi(r, 'Bookings'), total(r, 'compare', 'Nov'), column(r, 'bookings'), series(r, 'trend').at(-1)], [series(r, 'funnel').at(-1), total(r, 'dist'), column(r, 'won')], [r.trend.chart.target, column(r, 'quota')]],
  finance: (r) => [[kpi(r, 'Operating expenses'), total(r, 'compare', 'Actual'), cell(r, 'Operating expenses', 'actual')], [kpi(r, 'Net revenue'), cell(r, 'Net revenue', 'actual')], [kpi(r, 'EBITDA'), cell(r, 'EBITDA', 'actual')]],
  inventory: (r) => [[kpi(r, 'Out-of-stock SKUs'), total(r, 'compare'), series(r, 'dist')[0], r.table.pagination.total, series(r, 'trend').at(-1)]],
  customer: (r) => [[kpi(r, 'Active customers'), total(r, 'dist'), column(r, 'active'), series(r, 'trend').at(-1)], [kpi(r, 'Churned customers'), total(r, 'compare', 'Nov'), column(r, 'churned')]],
  project: (r) => [[kpi(r, 'Points completed'), total(r, 'compare', 'Completed'), series(r, 'trend').at(-1)], [kpi(r, 'Open blockers'), total(r, 'dist', 'Blocked')]],
  performance: (r) => [[kpi(r, 'Goals on track'), series(r, 'trend').at(-1)], [column(r, 'done'), total(r, 'dist')], [kpi(r, 'Reviews completed'), Math.round((column(r, 'done') / column(r, 'headcount')) * 1000) / 10]],
};

test('numbers agree between KPIs, charts and the drill-down table in every pack', () => {
  assert.deepEqual(Object.keys(CONSISTENCY).sort(), Object.keys(packs).sort());
  for (const [type, checks] of Object.entries(CONSISTENCY)) {
    for (const group of checks(packs[type].screens[0].content.regions)) {
      assert.ok(group.every((v) => Number.isFinite(v)), `${type}: ${group}`);
      assert.ok(group.every((v) => v === group[0]), `${type}: ${group.join(' = ')}`);
    }
  }
});

test('renderers are pure: identical bytes twice, frozen input, viewport and state do not branch', () => {
  for (const s of screens) {
    for (const region of s.variant.regions) {
      const slots = deepFreeze(structuredClone(s.regions[region.id]));
      const first = renderRegion(region, slots);
      assert.equal(renderRegion(region, slots), first, `${s.screen.id}/${region.id}`);
      assert.equal(renderRegion(region, slots, { viewport: 'mobile' }), first, 'layout responds through CSS only');
      if (region.id === 'filters') assert.equal(renderRegion(region, slots, { state: 'error' }), first, 'filters render in every state');
    }
  }
});

test('the header shows freshness only with data; other states keep title and actions, permission-denied drops restricted ones', () => {
  for (const s of screens) {
    const region = s.variant.regions[0];
    const slots = s.regions.header;
    const data = renderRegion(region, slots);
    assert.match(data, /class="pp-dash-freshness"/, `${s.screen.id}: data shows freshness`);
    for (const state of ['loading', 'empty', 'no-results', 'error', 'permission-denied']) {
      const out = renderRegion(region, slots, { state });
      assert.doesNotMatch(out, /pp-dash-freshness|pp-dash-stale|<time /, `${s.screen.id}/${state}: no freshness without data`);
      assert.ok(out.includes(`>${escapeText(slots.title)}</h1>`), `${s.screen.id}/${state}: title stays`);
      for (const action of slots.actions ?? []) {
        const dropped = state === 'permission-denied' && action.restricted === true;
        assert.equal(out.includes(`>${escapeText(action.label)}</button>`), !dropped, `${s.screen.id}/${state}: ${action.label} ${dropped ? 'is dropped' : 'stays'}`);
      }
    }
  }
});

test('UX-P4-02: create, update, share and export header actions are restricted; denied and loading offer no live action', () => {
  const catalog = library.loadCatalogV2();
  const PERMISSIONED = /^(Create|Update|Share|Export|Plan) /;
  for (const s of screens) {
    for (const action of s.regions.header.actions ?? []) {
      assert.equal(action.restricted === true, PERMISSIONED.test(action.label), `${s.screen.id}: ${action.label} restricted only when it changes or exports data`);
    }
    const header = (state) => {
      const html = renderDesignDocument(designForScreen(s.screen, { catalog, state: { base: state, modifiers: [] } }), { catalog });
      return /<section class="pp-region"[^>]* data-region="header"[^>]*>(.*?)<\/section>/s.exec(html)[1];
    };
    const denied = header('permission-denied');
    for (const action of (s.regions.header.actions ?? []).filter((a) => a.restricted === true)) assert.ok(!denied.includes(`>${escapeText(action.label)}</button>`), `${s.screen.id}: denied has no ${action.label}`);
    const loading = header('loading');
    const buttons = [...loading.matchAll(/<button\b[^>]*>/g)].map((m) => m[0]);
    assert.ok(buttons.length >= 1 && buttons.every((b) => / disabled\b/.test(b)), `${s.screen.id}: every header button is disabled while loading`);
  }
  // The frame hides whatever header buttons remain in permission-denied.
  assert.match(FRAME_STYLES, /\[data-state="permission-denied"\] :is\(\[data-region="header"\],\[data-region="toolbar"\]\) :is\(button,\.pp-btn\)[^{]*\{display:none!important\}/);
});

test('ids come from ctx.ids and stay unique; headings follow h1 then h2', () => {
  for (const { screen, variant, html } of rendered) {
    const all = [];
    for (const region of variant.regions) {
      const out = html[region.id];
      assert.doesNotMatch(out, /\b(?:undefined|null|NaN)\b|\{[a-z_]+\}/, `${screen.id}/${region.id}: no unfilled value`);
      for (const [, id] of out.matchAll(/\sid="([^"]+)"/g)) {
        assert.ok(id.startsWith(`r-${region.id}-`), `${screen.id}/${region.id}: ${id}`);
        all.push(id);
      }
      for (const [, refs] of out.matchAll(/aria-labelledby="([^"]+)"/g)) {
        for (const ref of refs.split(' ')) assert.ok(out.includes(`id="${ref}"`), `${screen.id}/${region.id}: ${ref} resolves`);
      }
      assert.equal(/<h1[\s>]/.test(out), region.id === 'header', `${screen.id}/${region.id}: only the header has h1`);
    }
    assert.equal(new Set(all).size, all.length, `${screen.id}: ids are unique`);
  }
});

test('absent slots and missing labels drop elements instead of printing gaps', () => {
  for (const block of fragment.blocks) {
    assert.equal(DASHBOARD_BLOCKS[block.id](block, {}, ctxFor('x')), '', `${block.id}: empty slots render nothing`);
    assert.equal(DASHBOARD_BLOCKS[block.id](block, undefined, ctxFor('x')), '', `${block.id}: absent content renders nothing`);
  }
  for (const { screen, variant, regions } of screens) {
    for (const region of variant.regions) {
      const out = renderRegion(region, regions[region.id], { labels: {} });
      assert.doesNotMatch(out, /\b(?:undefined|null)\b|\{[a-z_]+\}|aria-label=""/, `${screen.id}/${region.id}`);
    }
  }
  const header = renderRegion({ id: 'header', block: 'blk-dash-header' }, packs.inventory.screens[0].content.regions.header, { labels: {} });
  assert.doesNotMatch(header, /pp-dash-freshness-label|pp-dash-stale-title|pp-tag/, 'unlabelled elements are omitted');
});

test('declared modifiers are emitted and no undeclared modifier is referenced', () => {
  const seen = new Map(fragment.blocks.map((b) => [b.id, new Set()]));
  for (const { variant, html } of rendered) {
    for (const region of variant.regions) {
      for (const [, , ids] of html[region.id].matchAll(/data-(when|unless)-modifier="([^"]+)"/g)) {
        for (const id of ids.split(' ')) seen.get(region.block).add(id);
      }
    }
  }
  for (const block of fragment.blocks) {
    const used = [...seen.get(block.id)].sort();
    assert.deepEqual(used, [...block.modifiers].sort(), `${block.id}: modifiers`);
    for (const id of used) assert.ok(library.MODIFIER_STATES.includes(id));
  }
  const header = rendered[0].html.header;
  assert.match(header, /<div class="pp-dash-stale" data-when-modifier="stale">/, 'stale banner');
  assert.match(header, /data-unless-modifier="stale"/, 'fresh timestamp hides when stale');
  assert.match(rendered[0].html.attention, /<div class="pp-bulk-bar" data-when-modifier="bulk-select">/);
  assert.match(rendered[0].html.attention, /<label class="pp-select-hit pp-dash-attention-select" data-when-modifier="bulk-select"><input type="checkbox" aria-label="Select /);
  for (const pack of Object.values(packs)) assert.ok(pack.screens[0].content.regions.header.freshness.stale, `${pack.id}: stale explanation`);
});

test('attention items need a known severity: a preview marks invalid items, strict rendering rejects them', () => {
  const block = blocks.get('blk-dash-attention');
  const item = (severity, title) => ({ severity, title, reason: 'Reason text.', action: { label: 'Act now' } });
  const odd = ['__proto__', 'constructor', 'toString', 'hasOwnProperty', '"><script>', 'Critical', '', 7, null, undefined];
  const slots = { items: [...odd.map((s, i) => item(s, `Odd ${i}`)), item('warning', 'Known item')] };
  const out = DASHBOARD_BLOCKS[block.id](block, slots, ctxFor('a'));
  assert.equal((out.match(/class="pp-dash-attention-item"/g) ?? []).length, 1);
  assert.equal((out.match(/<li class="pp-dash-attention-invalid"><p class="pp-dash-invalid" role="note">/g) ?? []).length, odd.length, 'every invalid item leaves a visible note');
  assert.ok(out.includes('<span>Attention item 1 needs a severity of critical, warning, watch</span>'));
  assert.deepEqual([...out.matchAll(/data-severity="([^"]*)"/g)].map((m) => m[1]), ['warning']);
  assert.doesNotMatch(out, /Odd \d|<script|__proto__|constructor/, 'invalid values are never printed');
  assert.ok(out.includes('>1 open<'), 'the count covers valid items only');
  assert.throws(() => DASHBOARD_BLOCKS[block.id](block, slots, ctxFor('a', { strict: true })), { name: 'TypeError', message: 'Attention item 1 needs a severity of critical, warning, watch' });
  assert.match(DASHBOARD_BLOCKS[block.id](block, { items: [item('watch', 'Valid item')] }, ctxFor('a', { strict: true })), /Valid item/, 'valid content passes strict rendering');
});

test('text and attribute values are escaped', () => {
  const bad = '<script>alert("x")</script>';
  const date = (d) => ({ date: d, text: bad });
  const chart = (type) => ({ chart: { type, title: bad, description: bad, unit: bad, period: bad, categories: [bad, 'B'], series: [{ name: bad, values: [3, 2] }] }, note: bad });
  const slots = {
    'blk-dash-header': { scope: bad, title: bad, summary: bad, freshness: { updated: date('2026-12-19'), cadence: bad, last_success: date('2026-12-18'), stale: bad }, actions: [{ label: bad, kind: 'primary' }] },
    'blk-dash-filters': { period: { from: date('2026-12-01'), to: date('2026-12-19') }, compare: bad, filters: [{ label: bad, active: true }], search: { value: bad }, actions: [{ label: bad }] },
    'blk-dash-kpis': { title: bad, kpis: [{ type: 'kpi', title: bad, description: bad, unit: bad, period: bad, categories: ['A', 'B'], series: [{ name: bad, values: [1, 2] }], labels: { versus: bad } }] },
    'blk-dash-insight': { title: bad, lead: bad, points: [{ value: bad, text: bad }], source: bad },
    'blk-dash-attention': { title: bad, items: [{ severity: 'critical', title: bad, reason: bad, ref: bad, meta: [bad], action: { label: bad } }], bulk_actions: [{ label: bad }] },
    'blk-dash-trend': chart('line'),
    'blk-dash-comparison': chart('bar'),
    'blk-dash-distribution': chart('donut'),
    'blk-dash-funnel': chart('funnel'),
    'blk-dash-table': { title: bad, table: { caption: bad, columns: [{ id: 'name', label: bad }, { id: 'value', label: 'Value', role: 'number' }], rows: [[bad, 1]], drill: { column: 'name', target: 'detail' } }, pagination: { page: 1, pages: 2, total: 30 }, actions: [{ label: bad }], note: bad },
  };
  assert.deepEqual(Object.keys(slots).sort(), Object.keys(DASHBOARD_BLOCKS).sort());
  for (const [id, value] of Object.entries(slots)) {
    const out = DASHBOARD_BLOCKS[id](blocks.get(id), value, ctxFor('x'));
    assert.ok(out.length > 0, id);
    assert.doesNotMatch(out, /<script|"x"\)/, `${id}: escaped`);
    assert.ok(out.includes('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;'), `${id}: escaped text kept`);
  }
});

test('authored text is real, English and free of placeholders', () => {
  const placeholder = /lorem|ipsum|\bTODO\b|\bTBD\b|\bxxx\b|\bsample\b|placeholder|\bfoo\b|\bbar baz\b/i;
  const vietnamese = /[\u00C0-\u024F\u1E00-\u1EFF]/;
  const sources = {
    fragment: JSON.stringify(fragment),
    ...Object.fromEntries(Object.entries(packs).map(([type, pack]) => [type, JSON.stringify(pack)])),
    blocks: read(`${VL}blocks-dashboard.mjs`),
    styles: read(`${VL}styles-dashboard.mjs`),
    guide: read('_refs/design/uiux/dashboards.md'),
  };
  for (const [name, text] of Object.entries(sources)) {
    assert.doesNotMatch(text, placeholder, name);
    assert.doesNotMatch(text, vietnamese, `${name}: English source`);
  }
  for (const { screen, html } of rendered) {
    for (const out of Object.values(html)) assert.doesNotMatch(out.replace(/ placeholder="/g, ' data-hint="'), placeholder, screen.id);
  }
  assert.match(read('_refs/design/uiux/dashboards.md'), /^[\x00-\x7F]*$/, 'the guide stays ASCII');
  assert.ok(read('_refs/design/uiux/charts.md').includes('](dashboards.md)'), 'charts.md points to the dashboard guide');
});

test('numbers in one table column share one precision', () => {
  for (const { type, regions } of rendered) {
    const { columns, rows } = regions.table.table;
    columns.forEach((c, index) => {
      if (c.role !== 'number') return;
      const decimals = new Set(rows.map((row) => {
        const text = typeof row[index] === 'number' ? formatChartNumber(row[index]) : String(row[index]);
        return (text.split('.')[1] ?? '').length;
      }));
      assert.equal(decimals.size, 1, `${type}/${c.id}: ${[...decimals]}`);
    });
  }
});

/** Splits a selector list or argument list on top-level commas. */
const splitTop = (text) => {
  const parts = [];
  let depth = 0;
  let current = '';
  for (const ch of text) {
    if (ch === '(' || ch === '[') depth += 1;
    if (ch === ')' || ch === ']') depth -= 1;
    if (ch === ',' && depth === 0) { parts.push(current.trim()); current = ''; } else current += ch;
  }
  return [...parts, current.trim()].filter(Boolean);
};
const compareSpecificity = (x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
/** Specificity [ids, classes, elements]: :where() adds nothing; :is(), :has() and :not() add their most specific argument. */
function specificity(selector) {
  const total = [0, 0, 0];
  let rest = '';
  for (let i = 0; i < selector.length; i += 1) {
    const fn = /^:(where|is|has|not)\(/.exec(selector.slice(i));
    if (!fn) { rest += selector[i]; continue; }
    let depth = 1;
    let j = i + fn[0].length;
    for (; j < selector.length && depth; j += 1) {
      if (selector[j] === '(') depth += 1;
      if (selector[j] === ')') depth -= 1;
    }
    if (fn[1] !== 'where') {
      const best = splitTop(selector.slice(i + fn[0].length, j - 1).replace(/^>/, '')).map(specificity).sort(compareSpecificity).at(-1);
      best.forEach((v, k) => { total[k] += v; });
    }
    rest += ' ';
    i = j - 1;
  }
  const count = (pattern, k) => { rest = rest.replace(pattern, () => { total[k] += 1; return ' '; }); };
  count(/\[[^\]]*\]/g, 1);
  count(/::[a-z-]+/g, 2);
  count(/:[a-z-]+(?:\([^)]*\))?/g, 1);
  count(/#[\w-]+/g, 0);
  count(/\.[\w-]+/g, 1);
  count(/\b[a-z][a-z0-9]*\b/g, 2);
  return total;
}
/** Class and element names of the selector's subject compound, looking through functional pseudo-classes; '*' matches any. */
function subjectKey(selector) {
  const compounds = [];
  let depth = 0;
  let current = '';
  for (const ch of selector.trim()) {
    if (ch === '(' || ch === '[') depth += 1;
    if (ch === ')' || ch === ']') depth -= 1;
    if (depth === 0 && /[\s>+~]/.test(ch)) { if (current) compounds.push(current); current = ''; } else current += ch;
  }
  if (current) compounds.push(current);
  const last = compounds.at(-1) ?? '';
  const key = new Set();
  const inner = [...last.matchAll(/:(?:where|is|has|not)\((.*)\)/g)].flatMap((m) => splitTop(m[1]));
  for (const arg of inner) subjectKey(arg).forEach((k) => key.add(k));
  const own = last.replace(/:(?:where|is|has|not)\(.*\)/g, '').replace(/\[[^\]]*\]/g, '');
  for (const [, name] of own.matchAll(/\.([\w-]+)/g)) key.add(name);
  const element = /^[a-z][a-z0-9]*/.exec(own);
  if (element) key.add(element[0]);
  if (own.startsWith('*')) key.add('*');
  return key;
}
const overlaps = (a, b) => a.has('*') || b.has('*') || (a.size === 0 && b.size === 0) || [...a].some((k) => b.has(k));

test('breakpoint rules win the cascade over every base and theme-density rule (regression: spacious overflow)', () => {
  const css = DASHBOARD_STYLES;
  const first = css.indexOf('@container');
  assert.ok(first > 0);
  const tail = css.slice(first).replace(/@container[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '').trim();
  assert.equal(tail, '', 'the @container blocks come after every base rule');
  assert.doesNotMatch(css, /\[data-(?:theme|mode|expressive)/, 'layout never branches on a theme');
  assert.equal((css.match(/\[data-density=/g) ?? []).length, (css.match(/:where\(\[data-density="[a-z]+"\]\)/g) ?? []).length, 'density adds no specificity');

  const rules = [];
  const read = (text, query) => {
    for (const [, selectors, body] of text.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const props = new Set(body.split(';').map((d) => d.split(':')[0].trim()).filter(Boolean));
      for (const selector of splitTop(selectors.trim())) rules.push({ selector, props, query, spec: specificity(selector), key: subjectKey(selector) });
    }
  };
  read(css.slice(0, first), 0);
  const blocks = [...css.slice(first).matchAll(/@container pattern \(max-width:([\d.]+)rem\)\{((?:[^{}]*\{[^{}]*\})*[^{}]*)\}/g)];
  assert.equal(blocks.length, 2);
  assert.ok(Number(blocks[0][1]) > Number(blocks[1][1]), 'the tablet query precedes the mobile query');
  blocks.forEach(([, , body], i) => read(body, i + 1));
  let compared = 0;
  for (const later of rules.filter((r) => r.query > 0)) {
    for (const earlier of rules.filter((r) => r.query < later.query)) {
      if (![...later.props].some((p) => earlier.props.has(p)) || !overlaps(later.key, earlier.key)) continue;
      compared += 1;
      assert.ok(compareSpecificity(earlier.spec, later.spec) <= 0, `${earlier.selector} [${earlier.spec}] outranks breakpoint ${later.selector} [${later.spec}]`);
    }
  }
  assert.ok(compared > 20, `the check compares real rule pairs (${compared})`);
  assert.deepEqual(specificity('.pp-frame[data-profile="dashboard"]:where([data-density="spacious"]) .pp-content'), [0, 3, 0]);
  assert.deepEqual(specificity('.pp-frame[data-profile="dashboard"][data-density="spacious"] .pp-content'), [0, 4, 0], 'the calculator sees the old regression');
});

test('ids stay valid under the longest fragment scope (suffix budget 15 characters)', () => {
  const catalog = library.loadCatalogV2();
  const scope = `s${'0'.repeat(23)}`;
  assert.equal(scope.length, 24);
  for (const { screen } of screens) {
    const { html } = renderDesignFragment(designForScreen(screen, { catalog }), { scope, catalog });
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(ids.length > 10, screen.id);
    for (const id of ids) assert.match(id, ID, `${screen.id}: ${id}`);
    assert.equal(new Set(ids).size, ids.length, `${screen.id}: unique ids`);
  }
  for (const { screen, html } of rendered) {
    for (const out of Object.values(html)) {
      for (const [, id] of out.matchAll(/\sid="([^"]+)"/g)) assert.ok(id.length - 'r-'.length <= 15, `${screen.id}: ${id} exceeds the suffix budget`);
    }
  }
});

test('rejected content is marked in a preview and names its region in strict handoff checks', () => {
  const catalog = library.loadCatalogV2();
  const text = (n) => 'Regional review label '.repeat(10).slice(0, n);
  const screen = packs.analytics.screens[0];
  const base = designForScreen(screen, { catalog });
  const withRegions = (edit) => {
    const regions = structuredClone(screen.content.regions);
    edit(regions);
    return { ...base, content: { ...base.content, regions } };
  };
  // Invalid entries come first, so each assertion proves the bad entry is reported, not that later ones render.
  const design = withRegions((r) => {
    r.header.actions = [{ label: text(121) }, { label: 'Copy link', kind: 'link' }, { label: 'Share', kind: 'primary' }, { label: 'Export', kind: 'primary' }];
    r.filters = {
      period: { from: { date: '2026-11-01', text: '1 Nov 2026' } }, compare: 'Compared with October 2026',
      filters: [{ label: text(61) }, ...Array.from({ length: 9 }, (_, i) => ({ label: `Market ${i + 1}`, active: i === 0 }))],
      actions: [{ label: 'Download', kind: 'link' }],
    };
    r.attention.items.unshift({ severity: 'urgent', title: 'Unknown severity', reason: 'Not a known severity.', action: { label: 'Act' } });
    r.attention.items[1].action = { label: text(121) };
    r.attention.items[2].action = { label: 'Assign analyst', kind: 'link' };
    r.trend.chart = { ...r.trend.chart, series: [] };
    r.kpis.kpis[0] = { ...r.kpis.kpis[0], series: [{ name: 'Broken', values: [] }] };
    r.table.pagination = { page: 3, pages: 2 };
  });
  assert.deepEqual(library.validateDesign(design, { catalog }), [], 'the crafted content passes validateDesign');
  const page = renderDesignDocument(design, { catalog });
  const doc = page.slice(page.indexOf('<body>'));
  const region = (id) => new RegExp(`<section class="pp-region"[^>]* data-region="${id}"[^>]*>(.*?)</section>`).exec(doc)[1];
  const notes = (id) => [...region(id).matchAll(/<p class="pp-dash-invalid" role="note">Not shown: this content does not fit the block\. <span>([^<]+)<\/span><\/p>/g)].map((m) => m[1]);
  assert.deepEqual(notes('header'), ['Header action 1 needs a label of at most 120 characters']);
  assert.match(region('header'), /data-kind="secondary">Copy link<\/button><button type="button" class="pp-btn" data-kind="primary">Share<\/button><button type="button" class="pp-btn" data-kind="secondary">Export</, 'unknown kind becomes secondary; one primary at most');
  const filterNotes = notes('filters');
  assert.equal(filterNotes.length, 3, filterNotes.join(' | '));
  assert.match(filterNotes[0], /^Period: /, 'a period without an end date is reported');
  assert.deepEqual(filterNotes.slice(1), ['Filter 1 needs a label of at most 60 characters', 'Filter 10: at most 8 filters fit in the bar']);
  assert.doesNotMatch(region('filters'), /pp-daterange/);
  assert.ok(region('filters').includes('Compared with October 2026'), 'the comparison stays');
  assert.deepEqual([...region('filters').matchAll(/class="pp-chip"[^>]*>([^<]+)</g)].map((m) => m[1]), Array.from({ length: 8 }, (_, i) => `Market ${i + 1}`));
  assert.match(region('filters'), /data-kind="secondary">Download</);
  assert.deepEqual(notes('attention'), ['Attention item 1 needs a severity of critical, warning, watch', 'Attention item 2 action needs a label of at most 120 characters']);
  assert.doesNotMatch(region('attention'), /Unknown severity/);
  assert.equal((region('attention').match(/class="pp-dash-attention-item"/g) ?? []).length, screen.content.regions.attention.items.length);
  assert.equal((region('attention').match(/class="pp-dash-attention-action"/g) ?? []).length, screen.content.regions.attention.items.length - 1);
  assert.match(region('attention'), /data-kind="secondary"[^>]*>Assign analyst</);
  assert.equal(notes('trend').length, 1);
  assert.match(notes('trend')[0], /^Chart: /, 'an invalid chart is reported inside its card');
  assert.doesNotMatch(region('trend'), /<figure/);
  assert.match(notes('kpis')[0], /^KPI 1: /, 'the first KPI is reported in its slot');
  assert.equal((region('kpis').match(/class="pp-kpi"/g) ?? []).length, screen.content.regions.kpis.kpis.length - 1);
  assert.match(notes('table')[0], /^Pagination: /);
  assert.match(region('table'), /class="pp-data-table"/, 'the table still renders');

  for (const [id, edit, message] of [
    ['trend', (r) => { r.trend.chart.series[0].values.pop(); }, /^Region trend \(blk-dash-trend\): Chart: /],
    ['kpis', (r) => { r.kpis.kpis[1].series[0].values = ['24.8']; }, /^Region kpis \(blk-dash-kpis\): KPI 2: /],
    ['attention', (r) => { r.attention.items[0].action = { label: text(121) }; }, /^Region attention \(blk-dash-attention\): Attention item 1 action needs a label/],
  ]) {
    const broken = withRegions(edit);
    assert.deepEqual(library.validateDesign(broken, { catalog }), [], `${id}: valid by the schema`);
    assert.throws(() => assertDesignRenders(broken, { catalog }), { name: 'TypeError', message }, `${id}: strict render names the region`);
    assert.throws(() => buildHandoffPackage(broken, { catalog }), { name: 'TypeError', message }, `${id}: the handoff refuses it`);
    assert.match(renderDesignDocument(broken, { catalog }), new RegExp(`data-region="${id}"[^>]*>.*?<p class="pp-dash-invalid" role="note">`), `${id}: the preview marks it`);
  }
});

test('table actions keep their own row without a title; nested attention and freshness text never vanishes', () => {
  const tableBlock = blocks.get('blk-dash-table');
  const { title, ...untitled } = { ...packs.executive.screens[0].content.regions.table, actions: [{ label: 'Export CSV' }] };
  for (const strict of [false, true]) {
    const out = DASHBOARD_BLOCKS['blk-dash-table'](tableBlock, untitled, ctxFor('table', { strict }));
    assert.match(out, /^<div class="pp-dash-card pp-dash-table"><div class="pp-section-actions pp-dash-table-actions"><button [^>]*>Export CSV<\/button><\/div><div class="pp-table-block">/, `strict ${strict}: actions without a title`);
  }
  const attentionBlock = blocks.get('blk-dash-attention');
  const render = (item, strict = false) => DASHBOARD_BLOCKS['blk-dash-attention'](attentionBlock, { items: [{ severity: 'warning', title: 'Carrier delay', action: { label: 'Rebook carrier' }, ...item }] }, ctxFor('attention', { strict }));
  const notes = (out) => [...out.matchAll(/class="pp-dash-invalid" role="note">[^<]*<span>([^<]+)<\/span>/g)].map((m) => m[1]);
  const out = render({ reason: 42, ref: { id: 7 }, meta: ['Owner: Logistics', 5] });
  assert.deepEqual(notes(out), ['Attention item 1 reason needs text', 'Attention item 1 reference needs text', 'Attention item 1 detail 2 needs text']);
  assert.ok(out.includes('<span>Owner: Logistics</span>') && out.includes('>Rebook carrier</button>'), 'valid details and the action stay');
  assert.doesNotMatch(out, /<p [^>]*>(?:(?!<\/p>).)*<p /, 'inline notes never nest a paragraph in a paragraph');
  assert.throws(() => render({ reason: 42 }, true), { name: 'TypeError', message: 'Attention item 1 reason needs text' });
  assert.throws(() => render({ meta: [{}] }, true), { name: 'TypeError', message: 'Attention item 1 detail 1 needs text' });
  assert.match(render({ reason: 'Pickup moved to 16:30.' }, true), /<p class="pp-dash-attention-reason">Pickup moved to 16:30\.<\/p>/, 'valid text passes strict rendering');
  const headerBlock = blocks.get('blk-dash-header');
  const header = (freshness, strict = false) => DASHBOARD_BLOCKS['blk-dash-header'](headerBlock, { title: 'Fulfilment', freshness }, ctxFor('header', { strict }));
  assert.deepEqual(notes(header({ updated: { date: '2026-12-19T13:05Z', text: '13:05 UTC' }, cadence: 5 })), ['Refresh cadence needs text']);
  assert.throws(() => header({ updated: { date: '2026-12-19T13:05Z' } }, true), { name: 'TypeError', message: 'Last update needs a text' });
  assert.throws(() => header({ updated: { date: '2026-12-19T13:05Z', text: '13:05 UTC' }, stale: ['old'] }, true), { name: 'TypeError', message: 'Stale explanation needs text' });
});

test('every shipped dashboard screen renders in strict mode for every base state', () => {
  const catalog = library.loadCatalogV2();
  for (const { screen } of screens) assert.equal(assertDesignRenders(designForScreen(screen, { catalog }), { catalog }), true, screen.id);
  for (const { screen, html } of rendered) {
    for (const out of Object.values(html)) assert.doesNotMatch(out, /pp-dash-invalid/, `${screen.id}: no invalid-content note`);
  }
});

/** Base (pre-breakpoint) rules of one layout family variant, in source order. */
const rulesFor = (layout, variant) => [...DASHBOARD_STYLES.slice(0, DASHBOARD_STYLES.indexOf('@container')).matchAll(/([^{}]+)\{([^{}]*)\}/g)]
  .filter(([, sel]) => sel.includes(`[data-layout="${layout}"][data-variant="${variant}"]`)).map(([, sel, body]) => ({ sel, body }));
/** Evaluates an integer grid formula such as calc(9 - 8 * var(--pp-dash-stack)) for the given layout flags. */
const evalSpan = (expr, { wrap3 = 0, wrap2 = 0, stack = 0 } = {}) => {
  const text = expr.replaceAll('var(--pp-dash-wrap3)', String(wrap3)).replaceAll('var(--pp-dash-wrap2)', String(wrap2)).replaceAll('var(--pp-dash-stack)', String(stack));
  const body = /^calc\(([\d\s+*-]+)\)$/.exec(text)?.[1] ?? text;
  assert.match(body, /^[\d\s+*-]+$/, `grid formula is integer arithmetic of the layout flags: ${expr}`);
  return body.replace(/\s+/g, '').split(/(?=[+-])/).reduce((sum, term) => sum + (term.startsWith('-') ? -1 : 1) * term.replace(/^[+-]/, '').split('*').reduce((product, n) => product * Number(n), 1), 0);
};
/** The value of --pp-dash-<name> the last matching base rule gives a region, evaluated for the flags. */
const gridOf = (rules, regionId, name, flags = {}) => {
  const body = rules.filter((r) => r.sel.includes(`[data-region="${regionId}"]`) && !r.sel.includes(':has(>[data-region="funnel"])'))
    .map((r) => new RegExp(`--pp-dash-${name}:([^;]+)`).exec(r.body)?.[1]).filter(Boolean).at(-1);
  assert.ok(body, `${regionId} sets --pp-dash-${name}`);
  return evalSpan(body, flags);
};
/** The span the last matching base rule gives a region (12 when none); funnel rules only apply when a funnel is present. */
const spanOf = (rules, regionId, { funnel = false, ...flags } = {}) => {
  const body = rules.filter((r) => r.sel.includes(`[data-region="${regionId}"]`) && (funnel || !r.sel.includes(':has(>[data-region="funnel"])')))
    .map((r) => /--pp-dash-span:([^;]+)/.exec(r.body)?.[1]).filter(Boolean).at(-1);
  return body === undefined ? 12 : evalSpan(body, flags);
};

test('rails span only the rows they fill: standard beside KPIs and trend, compact beside table and trend; charts fill a full row', () => {
  const span = (rules, regionId, funnel = false) => spanOf(rules, regionId, { funnel });
  const place = (rules, flags) => ['start', 'span', 'rows'].map((name) => gridOf(rules, 'attention', name, flags));
  for (const layout of FAMILIES) {
    const rules = rulesFor(layout, 'standard');
    assert.deepEqual(place(rules), [9, 4, 2], `${layout}: the rail takes columns 9-12 of two rows`);
    assert.deepEqual(place(rules, { stack: 1 }), [1, 12, 1], `${layout}: a rail narrower than its minimum takes a full row`);
    assert.equal(span(rules, 'kpis'), 8, `${layout}: KPIs beside the rail`);
    assert.equal(span(rules, 'trend'), 8, `${layout}: trend beside the rail`);
    assert.equal(spanOf(rules, 'kpis', { stack: 1 }) + spanOf(rules, 'trend', { stack: 1 }), 24, `${layout}: with a stacked rail KPIs and trend take full rows`);
    assert.equal(span(rules, 'compare') + span(rules, 'dist'), 12, `${layout}: two charts fill a row`);
    assert.equal(span(rules, 'compare', true) + span(rules, 'dist', true) + span(rules, 'funnel', true), 12, `${layout}: three charts fill a row`);
    assert.equal(span(rules, 'table'), 12, `${layout}: the table takes a full row`);
  }
  const compact = rulesFor('dash-grid', 'compact');
  assert.deepEqual(['span', 'rows'].map((name) => gridOf(compact, 'attention', name)), [4, 2]);
  assert.deepEqual(['span', 'rows'].map((name) => gridOf(compact, 'attention', name, { stack: 1 })), [12, 1]);
  assert.equal(span(compact, 'table'), 8);
  assert.equal(span(compact, 'trend'), 8);
  assert.equal(spanOf(compact, 'table', { stack: 1 }) + spanOf(compact, 'trend', { stack: 1 }), 24);
  // UX-R-01: a rail shows whole items only. Nothing in a rail is size-contained or scrolls; the
  // rail card fills its rows, hides the items the block marks extra and shows the shown count.
  assert.doesNotMatch(DASHBOARD_STYLES, /contain:size|attention[^{}]*\{[^}]*overflow/, 'no rail contains its size or clips its list');
  for (const [layout, variant] of [...FAMILIES.map((f) => [f, 'standard']), ['dash-grid', 'compact']]) {
    const rules = rulesFor(layout, variant).filter((r) => r.sel.includes('[data-region="attention"])'));
    assert.ok(rules.some((r) => r.sel.endsWith(' .pp-dash-attention') && r.body === 'height:100%'), `${layout}/${variant}: the rail card fills its rows`);
    assert.ok(rules.some((r) => r.sel.endsWith(' .pp-dash-attention-item[data-rail="extra"]') && r.body === 'display:none'), `${layout}/${variant}: the rail hides items after the third`);
    assert.ok(rules.some((r) => r.sel.endsWith(' .pp-dash-attention-shown') && r.body === 'display:block'), `${layout}/${variant}: the rail says how many it shows`);
  }
  const base = DASHBOARD_STYLES.slice(0, DASHBOARD_STYLES.indexOf('@container'));
  assert.equal([...base.matchAll(/\[data-rail="extra"\]\{display:none\}/g)].length, 4, 'only the four rail variants hide items');
  assert.match(base, /\n\.pp-dash-attention-shown\{display:none;/, 'a full-width list has no shown count');
  const tablet = /@container pattern \(max-width:56\.25rem\)\{([\s\S]*?)\n\}/.exec(DASHBOARD_STYLES)[1];
  assert.ok(tablet.includes(':where(.pp-content>*){--pp-dash-start:auto;--pp-dash-span:12;--pp-dash-rows:1}'), 'below the tablet breakpoint the rail is an ordinary card');
  assert.match(tablet, /\.pp-dash-attention\{height:auto\}/);
  assert.ok(tablet.includes(`${SCOPE} .pp-dash-attention-item[data-rail="extra"]{display:flex}`), 'below the tablet breakpoint every item shows');
  assert.ok(tablet.includes(`${SCOPE} .pp-dash-attention-shown{display:none}`));
});

test('chart rows keep every chart figure at least 17.5rem wide and wrap without empty cells (track formulas)', () => {
  const css = DASHBOARD_STYLES;
  const base = css.slice(0, css.indexOf('@container'));
  assert.match(base, /\.pp-content\{[^}]*--pp-dash-chart-min:17\.5rem;--pp-dash-rail-min:26rem;--pp-dash-wrap3:0;--pp-dash-wrap2:0;--pp-dash-stack:0;container:pp-dash\/inline-size;/, 'flags default to one row beside the rail; .pp-content is the size container');
  assert.match(base, /\.pp-dash-card\{[^}]*padding:var\(--pp-space-4\);border:max\(1px,var\(--pp-border-width\)\) solid/, 'the formula uses the card box');
  const supports = /@supports \(z-index:sign\(1\)\) and \(width:1cqi\)\{\n(\S+ \.pp-content)\{--pp-dash-wrap3:([^;]+);--pp-dash-wrap2:([^;]+);--pp-dash-stack:([^}]+)\}\n\}/.exec(base);
  assert.ok(supports, 'the wrap flags are computed only where sign() and cq units exist');
  assert.equal(supports[1], `${SCOPE} .pp-content`);
  // Evaluate the CSS math with sample tokens: px numbers, rem = 16px, cqi = 1% of the content width.
  const evalFlag = (expr, { content, gap, pad, edge }) => {
    const js = expr
      .replaceAll('var(--pp-dash-chart-min)', '280').replaceAll('var(--pp-dash-rail-min)', '416').replaceAll('var(--pp-space-4)', String(pad))
      .replaceAll('max(1px,var(--pp-border-width))', `Math.max(1, ${edge})`).replaceAll('var(--pp-dash-gap)', String(gap))
      .replaceAll('100cqi', String(content)).replace(/\bsign\(/g, 'Math.sign(').replace(/(^|[^.\w])max\(/g, '$1Math.max(');
    assert.match(js.replace(/Math\.(?:max|sign)\(/g, '('), /^[\d\s.+\-*(),]+$/, `flag formula only uses the documented tokens: ${expr}`);
    return Function(`"use strict"; return (${js});`)();
  };
  const figure = (cards, { content, gap, pad, edge }) => (content - (cards - 1) * gap) / cards - 2 * pad - 2 * Math.max(1, edge);
  let samples = 0;
  for (const gap of [12, 16, 20, 24]) for (const pad of [12, 16, 20]) for (const edge of [0, 1, 2]) for (let content = 300; content <= 1600; content += 1) {
    const tokens = { content, gap, pad, edge };
    const wrap3 = evalFlag(supports[2], tokens);
    const wrap2 = evalFlag(supports[3], tokens);
    assert.equal(wrap3, figure(3, tokens) < 280 ? 1 : 0, `three across at ${content}px (gap ${gap}, pad ${pad}, edge ${edge})`);
    assert.equal(wrap2, figure(2, tokens) < 280 ? 1 : 0, `two across at ${content}px (gap ${gap}, pad ${pad}, edge ${edge})`);
    // The rail is four of twelve columns: (content - 11 gaps) / 3 + 3 gaps, stacked below 26rem.
    assert.equal(evalFlag(supports[4], tokens), (content - 11 * gap) / 3 + 3 * gap < 416 ? 1 : 0, `rail width at ${content}px (gap ${gap})`);
    samples += 1;
  }
  assert.ok(samples > 10000);

  // Every reachable flag state: one row, three charts wrapped, two charts wrapped.
  const STATES = [{ wrap3: 0, wrap2: 0 }, { wrap3: 1, wrap2: 0 }, { wrap3: 1, wrap2: 1 }];
  const variants = new Map();
  for (const template of fragment.templates) {
    for (const variant of template.variants) {
      const layout = template.layout_family;
      const ids = variant.regions.map((r) => r.id);
      variants.set(`${layout}/${variant.id}/${ids.includes('funnel')}`, { layout, variant: variant.id, ids });
    }
  }
  // The monitor compact rule set also covers a funnel no current template uses.
  variants.set('dash-monitor/compact/true', { layout: 'dash-monitor', variant: 'compact', ids: ['header', 'filters', 'kpis', 'attention', 'table', 'trend', 'compare', 'dist', 'funnel'] });
  assert.ok(variants.size >= 8);
  for (const { layout, variant, ids } of variants.values()) {
    const rules = rulesFor(layout, variant);
    const funnel = ids.includes('funnel');
    for (const flags of STATES.flatMap((state) => [{ ...state, stack: 0 }, { ...state, stack: 1 }])) {
      const charts = ids.filter((id) => CHART_REGIONS.includes(id)).map((id) => ({ id, span: spanOf(rules, id, { funnel, ...flags }) }));
      for (const { id, span } of charts) {
        assert.ok([4, 6, 8, 12].includes(span), `${layout}/${variant}/${id}: span ${span}`);
        if (span === 8) assert.equal(flags.stack, 0, `${layout}/${variant}/${id}: eight columns only beside a rail`);
        if (span === 4) assert.equal(flags.wrap3, 0, `${layout}/${variant}/${id}: a third of a row only while three charts fit`);
        if (span === 6) assert.equal(flags.wrap2, 0, `${layout}/${variant}/${id}: half a row only while two charts fit`);
      }
      // Charts beside the rail take 8 columns; the rest pack into full rows in DOM order.
      let row = 0;
      for (const { id, span } of charts.filter((c) => c.span !== 8)) {
        row += span;
        assert.ok(row <= 12, `${layout}/${variant}/${id}: no chart is pushed to a new row past an empty cell (${JSON.stringify(flags)})`);
        if (row === 12) row = 0;
      }
      assert.equal(row, 0, `${layout}/${variant}: the last chart row is full (${JSON.stringify(flags)})`);
    }
  }
  // A pair stays together and the lone chart (funnel or monitor trend) takes the full row when three do not fit.
  assert.equal(spanOf(rulesFor('dash-grid', 'standard'), 'funnel', { funnel: true, wrap3: 1 }), 12);
  assert.equal(spanOf(rulesFor('dash-grid', 'standard'), 'compare', { funnel: true, wrap3: 1 }), 6);
  assert.equal(spanOf(rulesFor('dash-monitor', 'compact'), 'trend', { wrap3: 1 }), 12);
  assert.equal(spanOf(rulesFor('dash-monitor', 'compact'), 'dist', { wrap3: 1 }), 6);
  // Below the tablet breakpoint the pair keeps the same two-across rule.
  const tablet = /@container pattern \(max-width:56\.25rem\)\{([\s\S]*?)\n\}/.exec(css)[1];
  const pair = /:where\(\.pp-content>:is\(\[data-region="compare"\],\[data-region="dist"\]\)\)\{--pp-dash-span:([^}]+)\}/.exec(tablet)[1];
  assert.equal(evalSpan(pair), 6);
  assert.equal(evalSpan(pair, { wrap3: 1, wrap2: 1 }), 12);
  assert.match(tablet + css.slice(css.lastIndexOf('@container')), /--pp-dash-gap:var\(--pp-space-3\)/, 'the mobile gap feeds the same formula');
});

test('bulk-select previews a selection and disables bulk actions until an item is selected', () => {
  for (const { type, regions, html } of rendered) {
    const selected = regions.attention.items.filter((item) => item.selected === true).length;
    assert.ok(selected >= 1 && selected <= 2, `${type}: one or two items preselected`);
    assert.equal((html.attention.match(/<input type="checkbox"[^>]* checked>/g) ?? []).length, selected);
    assert.ok(html.attention.includes(`<p class="pp-bulk-count">${selected} selected</p>`), `${type}: selected count`);
    const bar = /<div class="pp-bulk-actions">(.*?)<\/div><\/div>/.exec(html.attention)[1];
    assert.ok(bar.includes('<button') && !bar.includes(' disabled'), `${type}: bulk actions enabled with a selection`);
  }
  const { variant, regions } = rendered[0];
  const region = variant.regions.find((r) => r.id === 'attention');
  const none = { ...regions.attention, items: regions.attention.items.map(({ selected, ...item }) => item) };
  const out = renderRegion(region, none);
  assert.ok(out.includes('<p class="pp-bulk-count">0 selected</p>'));
  assert.match(/<div class="pp-bulk-actions">(.*?)<\/div><\/div>/.exec(out)[1], /^(?:<button [^>]* disabled>[^<]+<\/button>)+$/, 'bulk actions are disabled with nothing selected');
});

test('wording: actions name the work, status text is not carried by tone alone and percent KPIs stay in points', () => {
  const nps = rendered.find((r) => r.type === 'customer').html.kpis;
  assert.match(nps, /class="pp-chart-delta" data-tone="[a-z]+">-4\.0 pts</, 'NPS reads in points, like the attention item');
  for (const { type, regions } of rendered) {
    for (const item of regions.attention.items) assert.doesNotMatch(item.action.label, /^View\b/, `${type}: ${item.action.label} names the work`);
    const { columns, rows } = regions.table.table;
    const tones = new Map();
    columns.forEach((c, index) => {
      if (c.role !== 'status') return;
      for (const row of rows) {
        const { text, tone } = row[index];
        assert.equal(tones.get(text) ?? tone, tone, `${type}: "${text}" keeps one tone`);
        tones.set(text, tone);
      }
    });
    for (const kpi of regions.kpis.kpis) {
      if (kpi.unit.includes('%')) assert.equal(kpi.unit, '%', `${type}/${kpi.title}: a percent KPI uses the bare unit so its delta reads in points`);
      if (/score|index/i.test(kpi.unit)) assert.equal(kpi.change, 'points', `${type}/${kpi.title}: a score changes by points`);
    }
  }
});

test('UX-P4-01: every state panel names its dashboard, period or access and offers one next step', () => {
  const catalog = library.loadCatalogV2();
  const generic = new Set(Object.values(library.PREVIEW_LABELS));
  const NEXT = { empty: true, 'no-results': true, 'permission-denied': true, error: true, loading: false };
  for (const t of fragment.templates) {
    const variants = screens.filter((s) => s.template.id === t.id);
    const filterable = variants.every((s) => (s.regions.filters?.filters ?? []).length > 0 || s.regions.filters?.search !== undefined);
    assert.equal(t.states.includes('no-results'), filterable, `${t.id}: no-results only with a search or filters`);
  }
  for (const s of screens) {
    assert.ok(s.screen.labels, `${s.screen.id}: per-screen state copy`);
    for (const state of s.template.states.filter((x) => Object.hasOwn(NEXT, x))) {
      const html = renderDesignDocument(designForScreen(s.screen, { catalog, state: { base: state, modifiers: [] } }), { catalog });
      const panel = new RegExp(`<section class="pp-state-panel" data-state-panel="${state}" role="status">(.*?)</section>`, 's').exec(html)?.[1];
      assert.ok(panel, `${s.screen.id}/${state}: a state panel`);
      const title = /<h2>([^<]+)<\/h2>/.exec(panel)?.[1];
      const text = /<p>([^<]+)<\/p>/.exec(panel)?.[1];
      const action = /<button[^>]*>([^<]+)<\/button>/.exec(panel)?.[1];
      assert.ok(title && text, `${s.screen.id}/${state}: title and text`);
      for (const value of [title, text]) assert.ok(!generic.has(value.replaceAll('&#39;', "'")), `${s.screen.id}/${state}: no generic preview copy (${value})`);
      assert.equal(Boolean(action), NEXT[state], `${s.screen.id}/${state}: ${NEXT[state] ? 'one next step' : 'no action while loading'}`);
      const key = state.replaceAll('-', '_');
      assert.equal(title, escapeText(s.screen.labels[`state_${key}_title`]), `${s.screen.id}/${state}: the screen names its own state`);
    }
    const noResults = `${s.screen.labels.state_no_results_title} ${s.screen.labels.state_no_results}`;
    assert.equal(/search/i.test(noResults), s.regions.filters?.search !== undefined, `${s.screen.id}: no-results mentions search only where the page has one`);
    assert.match(s.screen.labels.state_no_results, /filter/, `${s.screen.id}: no-results names the filter`);
    assert.equal(s.screen.labels.state_no_results_action, 'Clear filters');
    assert.equal(s.screen.labels.state_permission_denied_action, 'Request access');
    assert.match(s.screen.labels.state_permission_denied, /^.+ (?:is|are) limited to .+\. Ask .+ for access\.$/, `${s.screen.id}: denied names who has access and who grants it`);
  }
  for (const key of ['state_loading_title', 'state_empty_title', 'state_no_results_title', 'state_error_title', 'state_permission_denied_title', 'state_empty_action', 'state_no_results_action', 'state_permission_denied_action']) {
    assert.ok(typeof fragment.labels[key] === 'string' && fragment.labels[key].length > 0, `profile default ${key}`);
  }
});

test('UX-P4-06/17/18: narrative counts, stale banners and chart notes agree with what the screen shows', () => {
  for (const s of screens) {
    const { header, kpis, insight, attention } = s.regions;
    // A count of decisions in the narrative is the number of items in the decisions list.
    for (const point of insight?.points ?? []) {
      const decisions = /^(\d+) decisions$/.exec(point.value);
      if (decisions) assert.equal(Number(decisions[1]), attention.items.length, `${s.screen.id}: narrative decisions = attention items`);
    }
    // A stale banner on a closed period names the figures of that period it affects.
    const updated = header.freshness.updated.date.slice(0, 10);
    const closed = s.regions.filters.period.to.date < updated;
    const token = kpis.kpis[0].period.split(/[\s,]/)[0].toLowerCase();
    if (closed) assert.ok(header.freshness.stale.toLowerCase().includes(token), `${s.screen.id}: stale copy names the ${token} figures it affects`);
    // A chart note only compares with what the chart draws.
    for (const id of CHART_REGIONS) {
      const region = s.regions[id];
      if (!region?.note) continue;
      const names = region.chart.series.map((x) => x.name.toLowerCase()).join(' ');
      if (/last saturday|same hour|last week|last year/i.test(region.note)) assert.match(names, /last|sat/, `${s.screen.id}/${id}: the note's comparison is drawn`);
      if (/target|plan|quota/i.test(region.note)) assert.ok(region.chart.target !== undefined || region.chart.baseline !== undefined, `${s.screen.id}/${id}: the note's target is drawn`);
    }
  }
  const ops = screens.find((s) => s.screen.id === 'operations-standard').regions.trend;
  assert.doesNotMatch(ops.note, /Saturday/);
  assert.ok(ops.chart.series[0].values.slice(1, 6).every((v) => v >= ops.chart.target) && ops.chart.series[0].values[6] === ops.chart.target - 2, 'the operations note matches the plotted hours');
});

test('F5/F7: KPI track math keeps tiles at least 9.5rem wide, the tablet cap keeps a single KPI whole, and short plots are centred', () => {
  const css = DASHBOARD_STYLES;
  const base = css.slice(0, css.indexOf('@container'));
  const grid = /\.pp-dash-kpi-grid\{--pp-dash-kpi-gap:var\(--pp-space-4\);display:grid;grid-template-columns:repeat\(auto-fill,minmax\((.+?),1fr\)\);gap:var\(--pp-dash-kpi-gap\)\}/.exec(base);
  assert.ok(grid, 'the KPI grid uses one auto-fill track formula');
  const counts = Object.fromEntries([...base.matchAll(/\.pp-dash-kpi-grid\[data-count="(\d)"\](?:,\.pp-dash-kpi-grid\[data-count="(\d)"\])?\{([^}]*)\}/g)]
    .flatMap(([, a, b, body]) => [a, b].filter(Boolean).map((n) => [n, body])));
  const vars = (count, extra) => {
    const body = counts[count] ?? '';
    return { cols: Number(/--pp-dash-kpi-cols:(\d)/.exec(body)?.[1] ?? 4), wrap: Number(/--pp-dash-kpi-wrap:(\d)/.exec(body)?.[1] ?? 2), max: 6, ...extra };
  };
  const track = (width, gap, v) => {
    const js = grid[1]
      .replaceAll('var(--pp-dash-kpi-cols,4)', String(v.cols)).replaceAll('var(--pp-dash-kpi-wrap,2)', String(v.wrap)).replaceAll('var(--pp-dash-kpi-max,6)', String(v.max))
      .replaceAll('var(--pp-dash-kpi-gap)', String(gap)).replaceAll('var(--pp-dash-kpi-min,9.5rem)', '152').replaceAll('100%', String(width))
      .replace(/(\d)px/g, '$1').replace(/\bcalc\(/g, '(').replace(/\bmax\(/g, 'Math.max(').replace(/\bmin\(/g, 'Math.min(');
    assert.match(js.replace(/Math\.(?:max|min)\(/g, '('), /^[\d\s.+\-*/(),]+$/, `KPI track uses only the documented variables: ${grid[1]}`);
    return Function(`"use strict"; return (${js});`)();
  };
  // auto-fill repeats the minimum track while it fits: columns = floor((width + gap) / (track + gap)).
  const columns = (width, gap, v) => Math.max(1, Math.floor((width + gap) / (track(width, gap, v) + gap)));
  let samples = 0;
  for (const count of ['1', '2', '3', '4', '5', '6']) for (const gap of [12, 16]) for (let width = 320; width <= 1400; width += 3) {
    const v = vars(count);
    const n = Math.min(v.cols, v.max);
    const fits = (width - (n - 1) * gap) / n >= 152;
    const expected = fits ? n : Math.min(v.wrap, v.max);
    assert.equal(columns(width, gap, v), expected, `count ${count} at ${width}px (gap ${gap})`);
    const tile = (width - (expected - 1) * gap) / expected;
    if (expected > 1) assert.ok(tile >= 152 || !fits, `count ${count} at ${width}px: tiles stay at least 9.5rem when a row fits`);
    samples += 1;
  }
  assert.ok(samples > 2000);
  // The tablet query caps the count instead of overriding it.
  const tablet = /@container pattern \(max-width:56\.25rem\)\{([\s\S]*?)\n\}/.exec(css)[1];
  assert.match(tablet, /\.pp-dash-kpi-grid\{--pp-dash-kpi-max:2\}/);
  assert.doesNotMatch(tablet, /--pp-dash-kpi-cols/);
  assert.equal(columns(700, 16, vars('1', { max: 2 })), 1, 'a single KPI keeps the whole row on tablets');
  assert.equal(columns(700, 16, vars('4', { max: 2 })), 2, 'four KPIs are two by two on tablets');
  assert.equal(columns(700, 16, vars('3', { max: 2 })), 2);
  // Funnel and donut plots are centred in a card stretched by a taller neighbour.
  assert.match(base, /\.pp-dash-chart-card \.pp-chart:is\(\[data-chart-type="donut"\],\[data-chart-type="funnel"\]\)\{grid-template-rows:auto minmax\(0,1fr\)\}/);
  assert.match(base, /\.pp-dash-chart-card \.pp-chart\[data-chart-type="funnel"\]>\.pp-chart-svg\{align-self:center\}/);
  assert.match(base, /\.pp-dash-chart-card \.pp-chart-split\{align-content:center\}/);
});

test('VIS-13/11 and UX-R-01: a rail shows whole items, says how many it shows and leads to the full list', () => {
  for (const { type, regions, html } of rendered) {
    const count = regions.attention.items.length;
    const shown = count > 3 ? `<p class="pp-dash-attention-shown">Showing 3 of ${count}</p>` : '';
    assert.ok(html.attention.endsWith(`</ol><div class="pp-dash-attention-more">${shown}<button type="button" class="pp-btn" data-kind="ghost">View all ${count}</button></div></div>`), `${type}: the list ends with the shown count and View all ${count}`);
    const marks = [...html.attention.matchAll(/<li class="pp-dash-attention-item" data-severity="[a-z]+"( data-rail="extra")?>/g)].map((m) => Boolean(m[1]));
    assert.deepEqual(marks, regions.attention.items.map((_, i) => i >= 3), `${type}: items after the third are marked for the rail`);
  }
  // The count covers valid items; a note on an invalid item is never hidden.
  const block = blocks.get('blk-dash-attention');
  const item = (title) => ({ severity: 'watch', title, reason: 'Reason text.', action: { label: 'Act now' } });
  const out = DASHBOARD_BLOCKS[block.id](block, { items: [item('One'), { severity: 'odd', title: 'Bad' }, item('Two'), item('Three'), { title: '' }, item('Four')] }, ctxFor('a'));
  assert.ok(out.includes('<p class="pp-dash-attention-shown">Showing 3 of 4</p>'), 'invalid entries do not count');
  assert.equal((out.match(/data-rail="extra"/g) ?? []).length, 1, 'only the fourth valid item is extra');
  assert.match(out, /data-rail="extra">(?:(?!<li).)*Four/);
  assert.doesNotMatch(out, /pp-dash-attention-invalid"[^>]*data-rail/, 'notes on invalid items always show');
  const three = DASHBOARD_BLOCKS[block.id](block, { items: [item('One'), item('Two'), item('Three')] }, ctxFor('a'));
  assert.doesNotMatch(three, /data-rail|pp-dash-attention-shown/, 'three items need no count');
});

test('VIS-R-05 and VIS-06: item checkboxes and drill links have 24px hit areas, 44px on phones', () => {
  for (const { type, html } of rendered) {
    const boxes = [...html.attention.matchAll(/<label class="pp-select-hit pp-dash-attention-select" data-when-modifier="bulk-select"><input type="checkbox" aria-label="Select ([^"]+)"(?: checked)?><\/label>/g)].map((m) => m[1]);
    const titles = [...html.attention.matchAll(/<p class="pp-dash-attention-title"><span class="pp-tag"[^>]*>[\s\S]*?<\/span><span>([^<]+)<\/span><\/p>/g)].map((m) => m[1]);
    assert.ok(boxes.length > 0 && boxes.length === titles.length, `${type}: every item checkbox sits in its hit-area label`);
    assert.deepEqual(boxes, titles, `${type}: each checkbox names the item it selects`);
    assert.doesNotMatch(html.attention, /<span class="pp-dash-attention-select"/, `${type}: no bare checkbox`);
  }
  const base = DASHBOARD_STYLES.slice(0, DASHBOARD_STYLES.indexOf('@container'));
  assert.match(base, /\n\.pp-dash-attention-select\{flex:none;min-inline-size:1\.5rem;min-block-size:1\.5rem\}/, '24px hit area everywhere');
  const phone = /@container pattern \(max-width:43\.75rem\)\{([\s\S]*?)\n\}/.exec(DASHBOARD_STYLES)[1];
  assert.ok(phone.includes(`${SCOPE} .pp-dash-attention-select{min-inline-size:2.75rem;min-block-size:2.75rem;margin:-0.625rem}`), '44px on phones, laid out as 24px');
  assert.ok(phone.includes(`${SCOPE} .pp-dash-table :is(.pp-drill,.pp-sort){display:inline-flex;align-items:center;min-block-size:2.75rem;min-inline-size:2.75rem}`), 'drill links and sort buttons are 44px on phones');
});

test('UX-R-03: a table that declares an active sort lists its rows in that order', () => {
  let tables = 0;
  for (const { type, regions, html } of rendered) {
    const spec = regions.table?.table;
    if (!spec?.sortable?.active) continue;
    tables += 1;
    const index = spec.columns.findIndex((c) => c.id === spec.sortable.active);
    const values = spec.rows.map((row) => Number(String(row[index] !== null && typeof row[index] === 'object' ? row[index].text : row[index]).replace(/,/g, '')));
    assert.ok(values.every(Number.isFinite), `${type}: the sorted column is numeric`);
    const sign = spec.sortable.direction === 'descending' ? -1 : 1;
    values.forEach((v, i) => assert.ok(i === 0 || sign * (v - values[i - 1]) >= 0, `${type}: ${spec.sortable.active} ${spec.sortable.direction} at row ${i + 1}: ${values.join(' | ')}`));
    assert.match(html.table, new RegExp(`aria-sort="${spec.sortable.direction}"`), `${type}: the header states the same direction`);
  }
  assert.ok(tables >= 5, 'the sorted tables are checked');
});

test('F6: dashboards.md documents the 390 px viewport floor and the 17.5rem chart minimum', () => {
  const doc = read('_refs/design/uiux/dashboards.md').replace(/\s+/g, ' ');
  assert.match(doc, /at least 17\.5rem \(280 px\) wide/);
  assert.match(doc, /390 px is the dashboard viewport floor/);
  assert.match(doc, /narrower than 26rem, its items would outgrow those rows/, 'the rail minimum');
  assert.match(doc, /A rail never scrolls or cuts an item: it shows the first three items, says how many it shows \("Showing 3 of 5"\)/, 'UX-R-01');
});
