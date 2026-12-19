import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

import { renderChart, CHART_TYPES, CHART_STYLES, formatChartNumber } from '../../_refs/design/visual-library/charts.mjs';

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
const base = (type, extra = {}) => ({
  id: `chart-${type}`,
  type,
  title: `${type} title`,
  description: `${type} description of the trend.`,
  unit: 'orders',
  period: 'Jan-Jun 2026',
  categories: months,
  series: [{ name: 'Online', values: [120, 135, 128, 150, 162, 171] }],
  ...extra,
});
const SPECS = {
  kpi: base('kpi', { baseline: 150 }),
  line: base('line', { series: [{ name: 'Online', values: [120, 135, 128, 150, 162, 171] }, { name: 'Retail', values: [80, 76, 90, 95, 88, 101] }], target: 160 }),
  area: base('area'),
  bar: base('bar', { baseline: 130 }),
  'grouped-bar': base('grouped-bar', { categories: ['North', 'South', 'West'], series: [{ name: '2025', values: [40, 55, 30] }, { name: '2026', values: [48, 50, 41] }] }),
  'stacked-bar': base('stacked-bar', { categories: ['Q1', 'Q2', 'Q3'], series: [{ name: 'New', values: [20, 25, 30] }, { name: 'Returning', values: [40, 42, 47] }, { name: 'Lapsed', values: [5, 4, 6] }] }),
  histogram: base('histogram', { categories: ['0-1 d', '1-2 d', '2-3 d', '3-5 d', '5+ d'], series: [{ name: 'Tickets', values: [42, 30, 14, 9, 5] }] }),
  donut: base('donut', { categories: ['Card', 'Transfer', 'Wallet', 'Cash'], series: [{ name: 'Share', values: [45, 25, 20, 10] }] }),
  funnel: base('funnel', { categories: ['Visited', 'Signed up', 'Activated', 'Paid'], series: [{ name: 'Accounts', values: [1000, 420, 260, 90] }] }),
};
const attrs = (html, name) => [...html.matchAll(new RegExp(`\\s${name}="([^"]*)"`, 'g'))].map((m) => m[1]);
const marks = (html) => [...html.matchAll(/<(rect|path|circle|polyline|line)\b([^>]*)\bdata-mark="([^"]+)"([^>]*)>/g)].map((m) => {
  const all = `${m[2]} ${m[4]}`;
  const get = (k) => all.match(new RegExp(`\\b${k}="([^"]*)"`))?.[1];
  return { tag: m[1], mark: m[3], value: Number(get('data-value')), height: parseFloat(get('height')), width: parseFloat(get('width')), y: parseFloat(get('y')), start: Number(get('data-start')), end: Number(get('data-end')), cy: parseFloat(get('cy')) };
});

test('CHART_TYPES lists the nine chart types', () => {
  assert.deepEqual([...CHART_TYPES], ['kpi', 'line', 'area', 'bar', 'grouped-bar', 'stacked-bar', 'histogram', 'donut', 'funnel']);
});

test('every chart is an accessible figure with svg title, desc, caption and data table (AC-006)', () => {
  for (const [type, spec] of Object.entries(SPECS)) {
    const html = renderChart(spec);
    assert.match(html, /^<figure class="pp-chart[^"]*" data-chart-type="[a-z-]+"/, type);
    assert.match(html, /<\/figure>$/, type);
    assert.ok(html.includes(`data-chart-type="${type}"`), type);
    assert.ok(html.includes(`<svg class="pp-chart-svg" role="img" aria-labelledby="${spec.id}-title ${spec.id}-desc"`), type);
    assert.ok(html.includes(`<title id="${spec.id}-title">${spec.title}</title>`), type);
    assert.ok(html.includes(`<desc id="${spec.id}-desc">${spec.description}</desc>`), type);
    const caption = html.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/)?.[1] ?? '';
    assert.ok(caption.includes(spec.unit) && caption.includes(spec.period), `${type} caption carries unit and period`);
    const table = html.match(/<table class="pp-chart-table">([\s\S]*?)<\/table>/)?.[1] ?? '';
    assert.ok(table.includes('<caption>'), type);
    assert.equal((table.match(/<th scope="row">/g) ?? []).length, spec.categories.length, `${type} one row per category`);
    for (const s of spec.series) for (const v of s.values) assert.ok(table.includes(`>${formatChartNumber(v)}<`), `${type} table holds ${v}`);
    assert.equal((html.match(/role="img"/g) ?? []).length, 1, `${type} exposes one image`);
    assert.doesNotMatch(html, /<svg(?![^>]*(?:role="img"|aria-hidden="true"))/, `${type} inner svg is hidden`);
  }
});

test('charts use only theme chart variables for colour and no literals', () => {
  for (const [type, spec] of Object.entries(SPECS)) {
    const html = renderChart(spec);
    assert.doesNotMatch(html, /#[0-9a-fA-F]{3,8}\b/, `${type} has no hex literal`);
    assert.doesNotMatch(html, /font-size\s*:\s*\d/, `${type} has no font-size literal`);
    assert.doesNotMatch(html, /\sstyle="/, `${type} has no inline style`);
    for (const value of [...attrs(html, 'fill'), ...attrs(html, 'stroke')]) {
      assert.match(value, /^(?:none|var\(--pp-chart-(?:cat|seq|div)-\d+\))$/, `${type} paint ${value}`);
    }
  }
  assert.doesNotMatch(CHART_STYLES, /#[0-9a-fA-F]{3,8}\b/);
  assert.doesNotMatch(CHART_STYLES, /font-size:\s*\d/);
  assert.match(CHART_STYLES, /\.pp-chart-table/);
});

test('rendering is deterministic and the module is pure', () => {
  for (const spec of Object.values(SPECS)) assert.equal(renderChart(spec), renderChart(structuredClone(spec)));
  const source = readFileSync(new URL('../../_refs/design/visual-library/charts.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /^\s*import\s/m);
  assert.doesNotMatch(source, /\bimport\(|Date\b|Math\.random|process\./);
});

test('bar, histogram and funnel geometry is proportional to the data', () => {
  const near = (a, b) => Math.abs(a - b) < 0.02;
  for (const type of ['bar', 'histogram']) {
    const bars = marks(renderChart(SPECS[type])).filter((m) => m.mark === 'bar');
    assert.equal(bars.length, SPECS[type].series[0].values.length);
    const unit = bars[0].height / bars[0].value;
    for (const b of bars) assert.ok(near(b.height / b.value, unit), `${type} ${b.value}`);
  }
  const funnel = marks(renderChart(SPECS.funnel)).filter((m) => m.mark === 'stage');
  const per = funnel[0].width / funnel[0].value;
  for (const s of funnel) assert.ok(near(s.width / s.value, per));
  const stacked = marks(renderChart(SPECS['stacked-bar'])).filter((m) => m.mark === 'segment');
  assert.equal(stacked.length, 9);
  const segUnit = stacked[0].height / stacked[0].value;
  for (const s of stacked) assert.ok(near(s.height / s.value, segUnit));
});

test('line points sit on a linear scale and donut arcs share the full circle', () => {
  const points = marks(renderChart(SPECS.area)).filter((m) => m.mark === 'point');
  assert.equal(points.length, 6);
  const [a, b] = [points[0], points.at(-1)];
  const slope = (b.cy - a.cy) / (b.value - a.value);
  for (const p of points) assert.ok(Math.abs(a.cy + (p.value - a.value) * slope - p.cy) < 0.02);
  const arcs = marks(renderChart(SPECS.donut)).filter((m) => m.mark === 'slice');
  assert.equal(arcs.length, 4);
  assert.ok(Math.abs(arcs.reduce((sum, s) => sum + (s.end - s.start), 0) - 360) < 0.05);
  const total = arcs.reduce((sum, s) => sum + s.value, 0);
  for (const s of arcs) assert.ok(Math.abs((s.end - s.start) - (s.value / total) * 360) < 0.05);
});

test('direct labels name series, values, references and comparisons', () => {
  const line = renderChart(SPECS.line);
  assert.match(line, /class="pp-chart-label pp-chart-series"[^>]*>Online</);
  assert.match(line, /class="pp-chart-label pp-chart-series"[^>]*>Retail</);
  assert.match(line, /data-mark="target"/);
  assert.match(line, />Target 160</);
  const bar = renderChart(SPECS.bar);
  for (const v of SPECS.bar.series[0].values) assert.ok(bar.includes(`>${v}</text>`));
  assert.match(bar, />Baseline<\/text><text class="pp-chart-value-label pp-chart-ref-label"[^>]*>130</);
  const donut = renderChart(SPECS.donut);
  assert.match(donut, />Card 45%</);
  const funnel = renderChart(SPECS.funnel);
  assert.match(funnel, />42% of previous</);
  const stacked = renderChart(SPECS['stacked-bar']);
  assert.match(stacked, />65</, 'stack total label');
  const localized = renderChart({ ...SPECS.line, labels: { target: 'Objectif' } });
  assert.match(localized, />Objectif 160</);
});

test('kpi shows the current value, signed delta and tone without relying on colour', () => {
  const up = renderChart(SPECS.kpi);
  assert.match(up, /class="pp-chart-value"[^>]*>171</);
  assert.match(up, /data-tone="positive"[^>]*>\+14%</);
  const down = renderChart({ ...SPECS.kpi, better: 'down' });
  assert.match(down, /data-tone="negative"[^>]*>\+14%</);
  const flat = renderChart({ ...SPECS.kpi, baseline: undefined, categories: ['May', 'Jun'], series: [{ name: 'Online', values: [100, 100] }] });
  assert.match(flat, /data-tone="neutral"[^>]*>0%</);
});

test('text is escaped', () => {
  const html = renderChart({ ...SPECS.bar, title: '<script>alert(1)</script>', categories: ['A&B', 'C', 'D', 'E', 'F', '"G"'] });
  assert.doesNotMatch(html, /<script>/);
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes('A&amp;B'));
  assert.ok(html.includes('&quot;G&quot;'));
});

test('invalid specs throw TypeError', () => {
  const bad = [
    { ...SPECS.bar, id: '1 bad' },
    { ...SPECS.bar, type: 'pie' },
    { ...SPECS.bar, title: '' },
    { ...SPECS.bar, unit: undefined },
    { ...SPECS.bar, period: '' },
    { ...SPECS.bar, series: [{ name: 'A', values: [1, 2] }] },
    { ...SPECS.bar, series: [{ name: 'A', values: [1, 2, 3, 4, 5, Number.NaN] }] },
    { ...SPECS.bar, series: [{ name: 'A', values: [1, 2, 3, 4, 5, -6] }] },
    { ...SPECS.bar, series: [{ name: 'A', values: [1, 2, 3, 4, 5, 6] }, { name: 'B', values: [1, 2, 3, 4, 5, 6] }] },
    { ...SPECS.line, series: Array.from({ length: 7 }, (_, i) => ({ name: `S${i}`, values: [1, 2, 3, 4, 5, 6] })) },
    { ...SPECS.donut, series: [{ name: 'Share', values: [0, 0, 0, 0] }] },
    { ...SPECS.funnel, series: [{ name: 'Accounts', values: [100, 200, 50, 10] }] },
    { ...SPECS.kpi, series: [{ name: 'Online', values: [5] }] },
    { ...SPECS.kpi, better: 'sideways' },
    { ...SPECS.line, target: 'high' },
    { ...SPECS.bar, labels: { target: 3 } },
    { ...SPECS.bar, extra: true },
    null,
  ];
  for (const spec of bad) assert.throws(() => renderChart(spec), TypeError, JSON.stringify(spec)?.slice(0, 80));
});

test('formatChartNumber groups thousands and rounds to two decimals', () => {
  assert.equal(formatChartNumber(1284500), '1,284,500');
  assert.equal(formatChartNumber(12.345), '12.35');
  assert.equal(formatChartNumber(-0.5), '-0.5');
  assert.equal(formatChartNumber(0), '0');
});
