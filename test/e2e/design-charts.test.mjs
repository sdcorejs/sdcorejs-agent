import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

import { renderChart, CHART_TYPES, CHART_STYLES, formatChartNumber, formatFixedNumber } from '../../_refs/design/visual-library/charts.mjs';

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

test('every chart is an accessible figure named once by its description, with caption and data table (AC-006)', () => {
  for (const [type, spec] of Object.entries(SPECS)) {
    const html = renderChart(spec);
    assert.match(html, /^<figure class="pp-chart[^"]*" data-chart-type="[a-z-]+"/, type);
    assert.match(html, /<\/figure>$/, type);
    assert.ok(html.includes(`data-chart-type="${type}"`), type);
    // The visible title already names the chart; the image is named once, by a first-child <title>.
    // aria-labelledby to that title would also expose it as the description, so it is not used.
    assert.match(html, new RegExp(`<svg class="pp-chart-svg" role="img" width="[^"]+" height="[^"]+"><title>${spec.description.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</title>`), type);
    assert.ok(!/<svg class="pp-chart-svg"[^>]*aria-labelledby/.test(html), `${type}: no aria-labelledby on the image`);
    assert.ok(!html.includes('<desc'), `${type}: no duplicate description`);
    const caption = html.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/)?.[1] ?? '';
    assert.ok(caption.includes(spec.unit) && caption.includes(spec.period), `${type} caption carries unit and period`);
    const table = html.match(/<table class="pp-chart-table">([\s\S]*?)<\/table>/)?.[1] ?? '';
    assert.match(html, /<div class="pp-chart-data"><table class="pp-chart-table">[\s\S]*?<\/table><\/div><\/figure>$/, `${spec.type}: data table sits in the screen-reader-only box`);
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
      if (type === 'grouped-bar' && value.startsWith('url(#')) {
        const id = value.slice(5, -1);
        assert.ok(html.includes(`<pattern id="${id}"`));
        continue;
      }
      assert.match(value, /^(?:none|var\(--pp-chart-(?:cat|seq|div)-\d+\))$/, `${type} paint ${value}`);
    }
  }
  assert.doesNotMatch(CHART_STYLES, /#[0-9a-fA-F]{3,8}\b/);
  assert.doesNotMatch(CHART_STYLES, /font-size:\s*\d/);
  assert.match(CHART_STYLES, /\.pp-chart-table/);
  // A table cannot shrink to 1x1, so the screen-reader-only box is a wrapper around it.
  assert.match(CHART_STYLES, /\.pp-chart-data\{position:absolute;width:1px;height:1px;[^}]*overflow:hidden;clip-path:inset\(50%\)/);
  assert.doesNotMatch(CHART_STYLES, /\.pp-chart-table\{[^}]*(?:position|clip-path)/);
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


test('kpi shows the current value, signed delta and tone without relying on colour', () => {
  const up = renderChart(SPECS.kpi);
  assert.match(up, /class="pp-chart-value"[^>]*>171</);
  assert.match(up, /data-tone="positive"[^>]*>\+14\.0%</);
  const down = renderChart({ ...SPECS.kpi, better: 'down' });
  assert.match(down, /data-tone="negative"[^>]*>\+14\.0%</);
  const flat = renderChart({ ...SPECS.kpi, baseline: undefined, categories: ['May', 'Jun'], series: [{ name: 'Online', values: [100, 100] }] });
  assert.match(flat, /data-tone="neutral"[^>]*>0\.0%</);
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

test('a KPI measured in percent reports its change in points', () => {
  const html = renderChart({ id: 'margin', type: 'kpi', title: 'Gross margin', description: 'Gross margin by month', unit: '%', period: 'Nov 2026', categories: ['Oct', 'Nov'], series: [{ name: 'Margin', values: [38.4, 37.6] }] });
  assert.match(html, /class="pp-chart-delta" data-tone="negative">-0\.8 pts</);
  const relative = renderChart({ id: 'orders', type: 'kpi', title: 'Orders', description: 'Orders by month', unit: 'orders', period: 'Nov 2026', categories: ['Oct', 'Nov'], series: [{ name: 'Orders', values: [200, 210] }] });
  assert.match(relative, /class="pp-chart-delta" data-tone="positive">\+5\.0%</);
});
test('shares and deltas keep one fixed decimal so a view shares one precision', () => {
  assert.equal(formatFixedNumber(50), '50.0');
  assert.equal(formatFixedNumber(27.84), '27.8');
  assert.equal(formatFixedNumber(-0.04), '0.0');
  assert.equal(formatFixedNumber(-12345.67), '-12,345.7');
  const funnel = renderChart({ ...SPECS.funnel, series: [{ name: 'Accounts', values: [1000, 500, 254, 127] }] });
  assert.deepEqual([...funnel.matchAll(/>([\d.]+)% of previous</g)].map((m) => m[1]), ['50.0', '50.8', '50.0']);
});

test('tick labels are compact, start at the left edge and never sit left of the plot', () => {
  const html = renderChart({ ...SPECS.line, series: [{ name: 'Orders', values: [4200, 9800, 15400, 12100, 13800, 14900] }] });
  const ticks = [...html.matchAll(/<text class="pp-chart-tick" x="0" y="[\d.]+">([^<]+)<\/text>/g)].map((m) => m[1]);
  assert.ok(ticks.length >= 3, 'ticks render at x=0');
  assert.ok(ticks.every((t) => t.length <= 5), `compact ticks: ${ticks.join(', ')}`);
  assert.ok(ticks.some((t) => /k$/.test(t)), 'thousands use k');
  assert.doesNotMatch(html, /class="pp-chart-tick"[^>]*text-anchor="end"/);
});

test('a line far from zero starts its axis near the data; bars and areas keep zero', () => {
  const values = [69.8, 71.2, 72.6, 73.1, 74.6, 74.2];
  const tickValues = (html) => [...html.matchAll(/<text class="pp-chart-tick" x="0" y="[\d.]+">([^<]+)<\/text>/g)].map((m) => Number(m[1].replace(/,/g, '')));
  const line = tickValues(renderChart({ ...SPECS.line, series: [{ name: 'Rate', values }] }));
  assert.ok(line[0] > 0 && line[0] <= 69.8, `line axis floor ${line[0]}`);
  for (const type of ['area', 'bar']) assert.equal(tickValues(renderChart({ ...SPECS[type], series: [{ name: 'Rate', values }] }))[0], 0, type);
});
test('a score KPI can report its change in points, and change is a KPI-only option', () => {
  const nps = { id: 'nps', type: 'kpi', title: 'NPS', description: 'Net promoter score', unit: 'score', period: 'Q4', categories: ['Q3', 'Q4'], series: [{ name: 'NPS', values: [46, 42] }] };
  assert.match(renderChart({ ...nps, change: 'points' }), /data-tone="negative">-4\.0 pts</);
  assert.match(renderChart(nps), /data-tone="negative">-8\.7%</);
  assert.match(renderChart({ ...nps, unit: '%', change: 'percent' }), /data-tone="negative">-8\.7%</);
  assert.throws(() => renderChart({ ...SPECS.line, change: 'points' }), TypeError);
  assert.throws(() => renderChart({ ...nps, change: 'ratio' }), TypeError);
});
test('the left gutter grows with the longest y tick label', () => {
  const gridStart = (html) => Number(html.match(/<line class="pp-chart-grid" x1="([\d.]+)%"/)[1]);
  const small = renderChart({ ...SPECS.line, target: undefined, series: [{ name: 'Orders', values: [10, 20, 30, 40, 50, 60] }] });
  const wide = renderChart({ ...SPECS.line, series: [{ name: 'Orders', values: [2100, 2400, 2900, 3100, 3300, 3550] }] });
  assert.equal(gridStart(small), 10);
  assert.ok(gridStart(wide) >= 14, `gutter ${gridStart(wide)}% fits a five-character label on a 320px chart`);
  const bar = renderChart({ ...SPECS.bar, series: [{ name: 'Units', values: [2100, 2400, 2900, 3100, 3300, 3550] }] });
  assert.ok(gridStart(bar) >= 14);
});
test('a KPI point change keeps the value precision, and a scaled unit never compacts its ticks', () => {
  const kpi = { id: 'conv', type: 'kpi', title: 'Conversion', description: 'Checkout conversion', unit: '%', period: 'Nov', categories: ['Oct', 'Nov'], series: [{ name: 'Conversion', values: [2.71, 2.84] }] };
  assert.match(renderChart(kpi), />\+0\.13 pts</);
  const usdk = renderChart({ ...SPECS.line, unit: 'USD k', series: [{ name: 'Revenue', values: [12000, 14000, 16000, 18000, 20000, 22000] }] });
  assert.doesNotMatch(usdk, /class="pp-chart-tick" x="0" y="[\d.]+">[\d.]+k</);
  assert.match(usdk, /class="pp-chart-tick" x="0" y="[\d.]+">20,000</);
  assert.match(renderChart({ ...SPECS.line, unit: 'orders', series: [{ name: 'Orders', values: [12000, 14000, 16000, 18000, 20000, 22000] }] }), /class="pp-chart-tick" x="0" y="[\d.]+">20k</);
});

test('a KPI point change uses the finer of the two precisions', () => {
  const kpi = (values) => renderChart({ id: 'rate', type: 'kpi', title: 'Rate', description: 'Rate', unit: '%', period: 'Nov', categories: ['Oct', 'Nov'], series: [{ name: 'Rate', values }] });
  assert.match(kpi([2.7, 2.84]), />\+0\.14 pts</);
  assert.match(kpi([42, 42.13]), />\+0\.13 pts</);
  assert.match(kpi([70, 70.05]), /data-tone="positive">\+0\.05 pts</);
});

// Tier widths and glyph widths as the renderer sizes text: the narrowest figure is 280px.
const TIERS = [[0, 280], [20, 320], [22.5, 360], [25, 400], [27.5, 440], [30, 480], [35, 560], [40, 640], [45, 720]];
const TICK_PX = 8.5;
const LABEL_PX = 9;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

test('direct labels name series, values, references and comparisons', () => {
  const line = renderChart(SPECS.line);
  assert.match(line, /class="pp-chart-label pp-chart-series pp-chart-end"[^>]*>Online</);
  assert.match(line, /class="pp-chart-label pp-chart-series pp-chart-end"[^>]*>Retail</);
  assert.match(line, /data-mark="target"/);
  assert.match(line, />Target 160</);
  const bar = renderChart(SPECS.bar);
  for (const v of SPECS.bar.series[0].values) assert.ok(bar.includes(`>${v}</text>`));
  assert.match(bar, /<ul class="pp-chart-legend pp-chart-refkey" aria-hidden="true"><li data-ref="baseline"><svg class="pp-chart-key"[^>]*><line class="pp-chart-ref" data-mark="baseline"[^>]*\/><\/svg><span>Baseline 130<\/span><\/li><\/ul>/);
  assert.match(bar, /<caption>bar title \(orders, Jan-Jun 2026; Baseline 130\)<\/caption>/, 'the table states the reference for assistive technology');
  const donut = renderChart(SPECS.donut);
  assert.match(donut, />Card 45\.0%</);
  const funnel = renderChart(SPECS.funnel);
  assert.match(funnel, />42\.0% of previous</);
  const stacked = renderChart(SPECS['stacked-bar']);
  assert.match(stacked, />65</, 'stack total label');
  const localized = renderChart({ ...SPECS.line, labels: { target: 'Objectif' } });
  assert.match(localized, />Objectif 160</);
});

test('bar value labels never touch a reference line, and a value under its target stays under the line', () => {
  for (const type of ['bar', 'grouped-bar', 'stacked-bar']) {
    const series = type === 'bar' ? [{ name: 'On-time rate', values: [86.9, 88.9, 94.2, 95.4, 94.8] }]
      : [{ name: 'North', values: [40, 46, 47.5, 30, 41] }, { name: 'South', values: [46.9, 42.9, 47.5, 20, 44] }];
    // Grouped bars print values only up to eight bars, so that chart keeps four weeks.
    const weeks = type === 'grouped-bar' ? 4 : 5;
    for (const sr of series) sr.values = sr.values.slice(0, weeks);
    const html = renderChart({ id: 'refs-' + type, type, title: 'On-time delivery', description: 'Weekly on-time rate against target.', unit: '%', period: 'Weeks 1-4', categories: ['W1', 'W2', 'W3', 'W4', 'W5'].slice(0, weeks), series, target: 95, baseline: 87 });
    const refs = [...html.matchAll(/<line class="pp-chart-ref" data-mark="\w+" data-value="[\d.]+"[^>]*y1="([\d.]+)"/g)].map((m) => Number(m[1]));
    const labels = [...html.matchAll(/<text class="pp-chart-value-label" x="[\d.]+%" y="([\d.]+)" text-anchor="middle"(?: data-min="[\d.]+")?>([\d.,]+)</g)].map((m) => ({ y: Number(m[1]), v: Number(m[2]) }));
    assert.equal(refs.length, 2, type);
    assert.ok(labels.length >= 4, type);
    // A rendered label, halo included, rises up to 16px above its baseline (re-review UX-R-14).
    for (const { y } of labels) for (const ry of refs) assert.ok(ry < y - 17 || ry > y + 5, `${type}: label at ${y} clears the line at ${ry}`);
    if (type === 'bar') {
      const target = Number(html.match(/data-mark="target" data-value="95"[^>]*y1="([\d.]+)"/)[1]);
      for (const { y, v } of labels) assert.ok(v < 95 ? y - 18 >= target : y + 3 < target, `${v} reads on the right side of the 95 target`);
    }
  }
});

test('a bar exactly at its target keeps its label inside, clear of the line', () => {
  const html = renderChart({ id: 'at-target', type: 'bar', title: 'Review completion', description: 'Completion by department against target.', unit: '%', period: 'Q4', categories: ['Ops', 'Eng', 'Sales', 'Care', 'Finance'], series: [{ name: 'Completion', values: [78.6, 80.9, 86.9, 88.9, 95] }], target: 95 });
  const target = Number(html.match(/data-mark="target" data-value="95"[^>]*y1="([\d.]+)"/)[1]);
  const label = html.match(/<text class="pp-chart-value-label" x="[\d.]+%" y="([\d.]+)"[^>]*>95(?:\.0)?</);
  assert.ok(label, 'the at-target bar prints its value');
  assert.ok(Number(label[1]) - 18 >= target, `label baseline ${label[1]} leaves the 16px rise and 2px clear below the line at ${target}`);
});

test('names too long for two rows turn bar charts on their side, with every name and value in a 280px figure', () => {
  const near = (a, b) => Math.abs(a - b) < 0.05;
  const reps = ['Adaeze Okafor', 'Bruno Lima', 'Chen Wei', 'Dara Nguyen', 'Elif Kaya', 'Farah Aziz', 'Goran Ilic', 'Hana Sato', 'Ivan Petrov', 'Jonas Berg', 'Kofi Mensah', 'Lucia Romero'];
  const bar = renderChart({ ...SPECS.bar, baseline: undefined, target: 900, categories: reps, series: [{ name: 'Deals', values: reps.map((_, i) => 400 + i * 51.5) }] });
  assert.match(bar, /^<figure class="pp-chart pp-chart-side" data-chart-type="bar"/);
  for (const r of reps) assert.ok(bar.includes(`<text class="pp-chart-tick pp-chart-name" x="0" y="`) && bar.includes(`>${r}</text>`), r);
  const bars = [...bar.matchAll(/<rect class="pp-chart-bar" data-mark="bar" data-value="([\d.]+)" x="0" y="[\d.]+" width="([\d.]+)%" height="16"[^>]*\/><text class="pp-chart-value-label" x="([\d.]+)%" dx="4" y="[\d.]+">([\d,.]+)<\/text>/g)]
    .map((m) => ({ v: Number(m[1]), w: Number(m[2]), x: Number(m[3]), text: m[4] }));
  assert.equal(bars.length, reps.length);
  for (const b of bars) {
    assert.ok(near(b.w / b.v, bars[0].w / bars[0].v), 'widths are proportional');
    assert.equal(b.x, b.w, 'the value sits at the bar end');
    assert.ok(((100 - b.w) * 280) / 100 >= b.text.length * LABEL_PX + 4, `${b.text} fits beside its bar in 280px`);
  }
  for (const r of reps) assert.ok(r.length * TICK_PX <= 280, 'each name has a whole 280px line');
  assert.match(bar, /<line class="pp-chart-ref" data-mark="target" data-value="900" x1="([\d.]+)%" x2="\1%" y1="0" y2="\d+"\/>/, 'the target is a vertical line');
  assert.match(bar, /<li data-ref="target">[\s\S]*?<span>Target 900\.0<\/span>/);
  const grouped = renderChart({ ...SPECS['grouped-bar'], categories: ['Northern Europe', 'Southern Europe', 'North America', 'South America', 'Asia Pacific'], series: [{ name: '2025', values: [40, 55, 30, 22, 61] }, { name: '2026', values: [48, 50, 41, 25, 70] }] });
  assert.match(grouped, /pp-chart-side/);
  assert.equal((grouped.match(/data-mark="bar" data-series="2"/g) ?? []).length, 5, 'one bar a series in each row');
  const stacked = renderChart({ ...SPECS['stacked-bar'], categories: ['Enterprise accounts', 'Mid-market accounts', 'Small business'] });
  const segs = [...stacked.matchAll(/data-mark="segment" data-series="(\d)" data-value="[\d.]+" x="([\d.]+)%" y="([\d.]+)" width="([\d.]+)%"/g)].map((m) => ({ s: Number(m[1]), x: Number(m[2]), y: Number(m[3]), w: Number(m[4]) }));
  assert.equal(segs.length, 9);
  for (let i = 1; i < segs.length; i += 1) if (segs[i].s > 1) assert.ok(near(segs[i].x, segs[i - 1].x + segs[i - 1].w), 'segments are contiguous');
  assert.throws(() => renderChart({ ...SPECS.bar, categories: ['A name that is far too long for one line', 'B', 'C', 'D', 'E', 'F'] }), /32 characters/);
  assert.throws(() => renderChart({ ...SPECS.funnel, categories: ['A stage name that is far too long here', 'B', 'C', 'D'] }), /32 characters/);
});

test('named categories stagger only below the card width where one row fits', () => {
  const bar = (categories) => renderChart({ ...SPECS.bar, baseline: undefined, categories, series: [{ name: 'Units', values: categories.map((_, i) => i + 1) }] });
  const short = bar(['North', 'South', 'West']);
  assert.doesNotMatch(short, /data-stagger/);
  assert.match(short, /<svg class="pp-chart-svg" role="img" width="100%" height="228">/, 'no stagger row reserved');
  const mid = bar(['Search', 'Email', 'Paid', 'Social', 'Referral']);
  assert.doesNotMatch(mid, /pp-chart-side/);
  const ticks = [...mid.matchAll(/<text class="pp-chart-tick" x="([\d.]+)%" y="(\d+)" text-anchor="middle"(?: data-stagger="([\d.]+)")?>([^<]+)</g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]), stagger: m[3] && Number(m[3]), text: m[4] }));
  assert.deepEqual(ticks.map((t) => Boolean(t.stagger)), [false, true, false, true, false], 'odd names drop a row only in narrow cards');
  assert.equal(new Set(ticks.map((t) => t.y)).size, 1, 'one row in wide cards');
  assert.match(mid, /height="244">/, 'the stagger row is reserved');
  const tier = ticks[1].stagger;
  const px = TIERS.find(([rem]) => rem === tier)[1];
  const gap = ticks[1].x - ticks[0].x;
  const need = Math.max(...ticks.map((t) => t.text.length)) * TICK_PX + 6;
  assert.ok((gap * px) / 100 >= need, 'one row fits above the stagger tier');
  assert.ok((2 * gap * 280) / 100 >= need, 'two rows fit at 280px');
  assert.ok(CHART_STYLES.includes(`@container pp-chart (max-width:${tier}rem){.pp-chart-svg [data-min="${tier}"]{display:none}.pp-chart-svg [data-stagger="${tier}"]{transform:translateY(16px)}`));
});

test('every tier has a container rule for hidden text, staggered names and the end key', () => {
  assert.match(CHART_STYLES, /container:pp-chart\/inline-size/);
  for (const [rem] of TIERS.slice(1)) {
    assert.ok(CHART_STYLES.includes(`@container pp-chart (max-width:${rem}rem){.pp-chart-svg [data-min="${rem}"]{display:none}.pp-chart-svg [data-stagger="${rem}"]{transform:translateY(16px)}.pp-chart-legend.pp-chart-endkey[data-upto="${rem}"]{display:grid}}`), `${rem}rem`);
  }
  assert.doesNotMatch(CHART_STYLES, /\[data-min\]\{|\[data-min\],/, 'no rule hides every tier at once');
  const hide = CHART_STYLES.indexOf('.pp-chart-legend.pp-chart-endkey{display:none}');
  assert.ok(hide >= 0 && hide < CHART_STYLES.indexOf('@container'), 'two-class selector hides the key before the tier rules');
  assert.doesNotMatch(CHART_STYLES, /(?:^|[}\s,])\.pp-chart-endkey\{display/, 'no single-class rule the legend rule could override');
  assert.match(CHART_STYLES, /\.pp-chart-ref\[data-mark=baseline\]\{stroke-dasharray:1 3/, 'a baseline is dotted, a target dashed');
  // Every class that colours chart text is beaten in forced colours, not just bare text (re-review VIS-08).
  const forced = CHART_STYLES.match(/@media \(forced-colors:active\)\{(.*)\}\s*$/m)?.[1] ?? '';
  assert.match(forced, /\.pp-chart-svg text\{fill:CanvasText!important\}/);
  assert.match(forced, /\.pp-chart-svg :is\(\.pp-chart-ref-label,\.pp-chart-value-label\)\{stroke:Canvas!important\}/);
  assert.doesNotMatch(forced, /\.pp-chart-svg text\{[^}]*stroke:/, 'plain chart text gets no outline that thins its glyphs');
});

test('line end labels show from the tier their longest name fits, with an HTML key below it', () => {
  const two = renderChart({ ...SPECS.line, target: undefined, series: [{ name: 'Online', values: [1, 2, 3, 4, 5, 6] }, { name: 'Store', values: [2, 3, 4, 5, 6, 7] }] });
  const tier = Number(two.match(/class="pp-chart-label pp-chart-series pp-chart-end" x="82%" y="[\d.]+" data-min="([\d.]+)"/)[1]);
  const px = TIERS.find(([rem]) => rem === tier)[1];
  assert.ok((18 * px) / 100 >= 'Online'.length * LABEL_PX + 4, 'the name fits the gutter at its tier');
  const below = TIERS[TIERS.findIndex(([rem]) => rem === tier) - 1][1];
  assert.ok((18 * below) / 100 < 'Online'.length * LABEL_PX + 4, 'and not one tier narrower');
  assert.match(two, new RegExp(`<ul class="pp-chart-legend pp-chart-endkey" data-upto="${esc(String(tier))}" aria-hidden="true"><li>[\\s\\S]*?Online 6</span></li><li>[\\s\\S]*?Store 7</span></li></ul>`));
  const long = renderChart({ ...SPECS.line, target: undefined, series: [{ name: 'Returning customers online', values: [1, 2, 3, 4, 5, 6] }] });
  assert.doesNotMatch(long, /pp-chart-end"/, 'a name too long for any gutter is keyed');
  assert.match(long, /<ul class="pp-chart-legend pp-chart-serieskey" aria-hidden="true">/);
  assert.match(long, /<line class="pp-chart-grid" x1="[\d.]+%" x2="96%"/, 'the plot takes the unused gutter');
  const five = renderChart({ ...SPECS.line, target: undefined, series: ['North', 'South', 'East', 'West', 'Central'].map((name, k) => ({ name, values: months.map((_, i) => 10 * k + i) })) });
  assert.doesNotMatch(five, /pp-chart-end"/, 'no end labels for five series');
  assert.match(five, /<ul class="pp-chart-legend pp-chart-serieskey" aria-hidden="true">(?:<li>[\s\S]*?<\/li>){5}<\/ul>/);
  const four = renderChart({ ...SPECS.line, target: undefined, series: ['North', 'South', 'East', 'West'].map((name, k) => ({ name, values: months.map((_, i) => 10 * k + i) })) });
  assert.equal((four.match(/class="pp-chart-label pp-chart-series pp-chart-end"/g) ?? []).length, 4);
});

test('a chart prints every value at one precision and ticks compact only from ten thousand', () => {
  const html = renderChart({ ...SPECS.bar, target: 95, series: [{ name: 'Rate', values: [86.9, 88.94, 91, 95, 92.5, 90] }] });
  const labels = [...html.matchAll(/class="pp-chart-value-label"[^>]*>([\d.,]+)</g)].map((m) => m[1]);
  assert.ok(labels.length >= 6 && labels.every((l) => /\.\d{2}$/.test(l)), labels.join(' '));
  assert.match(html, /<span>Target 95\.00<\/span>/);
  assert.match(html, /<td>91\.00<\/td>/);
  const thousands = renderChart({ ...SPECS.line, series: [{ name: 'Revenue', values: [3960, 4100, 4300, 4500, 4650, 4812] }] });
  assert.doesNotMatch(thousands, /class="pp-chart-tick" x="0" y="[\d.]+">[\d.]+k</);
});

// Label boxes as the renderer sizes them: 9px a character on a 280px chart, 11px above the baseline, 3px below.
const refBoxes = (html) => [...html.matchAll(/<text class="pp-chart-label pp-chart-ref-label" data-ref="(\w+)" x="([\d.]+)%" y="([\d.]+)"( text-anchor="end")?>([^<]+)<\/text>/g)].map((m) => {
  const w = (m[5].length * LABEL_PX) / 2.8;
  const x = Number(m[2]);
  return { name: m[1], x0: m[4] ? x - w : x, x1: m[4] ? x : x + w, top: Number(m[3]) - 11, bottom: Number(m[3]) + 3 };
});
const keyedRefs = (html) => [...html.matchAll(/<li data-ref="(\w+)"><svg class="pp-chart-key"[^>]*><line class="pp-chart-ref" data-mark="\1"[^>]*\/><\/svg><span>([^<]+)<\/span><\/li>/g)].map((m) => ({ name: m[1], text: m[2] }));

test('a line reference label avoids the data, stays inside the plot and is drawn after the points', () => {
  const ref = (html) => html.match(/<text class="pp-chart-label pp-chart-ref-label" data-ref="target" x="([\d.]+)%" y="([\d.]+)"( text-anchor="end")?>/);
  const line = renderChart({ ...SPECS.line, target: 5 });
  assert.match(line, /class="pp-chart-label pp-chart-ref-label" data-ref="target" x="(?:79|1\d)%" y="[\d.]+"/);
  const rising = renderChart({ ...SPECS.line, series: [{ name: 'Orders', values: [100, 200, 300, 400, 500, 600] }], target: 450 });
  const r = ref(rising);
  assert.ok(r, 'labelled');
  assert.equal(r[3], undefined, 'start-anchored at the left end');
  assert.ok(rising.indexOf('pp-chart-ref-label') > rising.lastIndexOf('data-mark="point"'), 'drawn above the points');
  const falling = renderChart({ ...SPECS.line, series: [{ name: 'Orders', values: [600, 500, 400, 300, 200, 100] }], target: 300 });
  const [fy, ly] = [Number(ref(falling)[2]), Number(falling.match(/data-mark="target" data-value="300"[^>]*y1="([\d.]+)"/)[1])];
  assert.ok(fy + 3 < ly - 1 || fy - 11 > ly + 1, 'clear of its own line, above or below it');
  assert.deepEqual(keyedRefs(falling), []);
  const hugging = renderChart({ ...SPECS.line, series: [{ name: 'Rate', values: [66, 72, 67, 73, 66, 72] }], baseline: 69, labels: { baseline: 'Five-sprint rolling average' } });
  assert.deepEqual(keyedRefs(hugging), [{ name: 'baseline', text: 'Five-sprint rolling average 69' }]);
  assert.match(hugging, /<\/figcaption><ul class="pp-chart-legend pp-chart-refkey"/, 'the key sits above the plot');
  const custom = renderChart({ ...SPECS.line, target: 140, labels: { target: 'Stretch target agreed with sales team' } });
  const clear = { ...SPECS.line, series: [{ name: 'Orders', values: [10, 12, 11, 13, 12, 14] }], target: 90 };
  assert.deepEqual(keyedRefs(renderChart({ ...clear, labels: { target: 'Stretch target agreed with sales team' } })).map((k) => k.name), ['target'], 'clear of the data but wider than the plot');
  const fits = refBoxes(renderChart({ ...clear, labels: { target: 'Agreed target' } }));
  assert.equal(fits.length, 1);
  assert.ok(fits[0].x0 >= 10 && fits[0].x1 <= 80, 'a label that fits stays inside the plot');
  for (const b of refBoxes(custom)) assert.ok(b.x0 >= 10 && b.x1 <= 80, `inside the plot: ${b.x0}-${b.x1}`);
  assert.deepEqual(keyedRefs(custom).map((k) => k.name), ['target'], 'a label wider than the plot goes to the key');
});

test('line reference labels never cover each other or the other reference line', () => {
  const shapes = { rising: [10, 20, 30, 40, 50, 60], flat: [50, 51, 49, 50, 52, 50], falling: [60, 50, 40, 30, 20, 10], zigzag: [40, 60, 40, 60, 40, 60] };
  let checked = 0;
  let bothKeyed = 0;
  for (const [shape, values] of Object.entries(shapes)) {
    for (const target of [20, 33, 35, 50, 55, 60, 81]) {
      for (const gap of [1, 3, 8, 11, 21]) {
        const html = renderChart({ ...SPECS.line, series: [{ name: 'Rate', values }], target, baseline: target - gap });
        const boxes = refBoxes(html);
        const lines = [...html.matchAll(/<line class="pp-chart-ref" data-mark="(\w+)" data-value[^>]*y1="([\d.]+)"/g)].map((m) => ({ name: m[1], y: Number(m[2]) }));
        const left = Number(html.match(/<line class="pp-chart-grid" x1="([\d.]+)%" x2="([\d.]+)%"/)[1]);
        const right = Number(html.match(/<line class="pp-chart-grid" x1="[\d.]+%" x2="([\d.]+)%"/)[1]);
        for (const [i, a] of boxes.entries()) {
          assert.ok(a.x0 >= left && a.x1 <= right, `${shape} ${target}: ${a.name} label inside the plot`);
          for (const b of boxes.slice(i + 1)) assert.ok(!(a.x0 < b.x1 && b.x0 < a.x1 && a.top < b.bottom && b.top < a.bottom), `${shape} ${target}/${target - gap}: ${a.name} and ${b.name} labels overlap`);
          for (const l of lines) if (l.name !== a.name) assert.ok(l.y < a.top || l.y > a.bottom, `${shape} ${target}/${target - gap}: ${a.name} label crosses the ${l.name} line`);
        }
        const keyed = keyedRefs(html);
        assert.equal(boxes.length + keyed.length, 2, `${shape} ${target}/${target - gap}: both references are named`);
        if (keyed.length === 2) bothKeyed += 1;
        checked += 1;
      }
    }
  }
  assert.equal(checked, 140);
  const crowded = renderChart({ ...SPECS.line, series: [{ name: 'Rate', values: [50, 51, 49, 50, 52, 50] }], target: 51, baseline: 50, labels: { target: 'Agreed service level', baseline: 'Previous quarter average' } });
  assert.deepEqual(keyedRefs(crowded).map((k) => k.name), ['target', 'baseline'], 'both references keyed, target first');
  assert.match(crowded, /<caption>[^<]*; Agreed service level 51; Previous quarter average 50\)<\/caption>/);
  assert.match(crowded, /<svg class="pp-chart-svg" role="img" width="100%" height="228">/, 'the key is HTML, so the plot keeps its height');
  assert.ok(bothKeyed >= 0);
});

test('value and ordered axis labels show only in cards with room for them', () => {
  const visibleAt = (labels, rem) => labels.filter((l) => l.min <= rem);
  const parse = (html, cls) => [...html.matchAll(new RegExp(`<text class="${cls}" x="([\\d.]+)%" y="[\\d.]+" text-anchor="middle"(?: data-min="([\\d.]+)")?>([^<]+)</text>`, 'g'))].map((m) => ({ x: Number(m[1]), min: Number(m[2] ?? 0), text: m[3] }));
  for (const [values, expectLabels] of [[[3, 5, 8, 2], true], [Array.from({ length: 12 }, (_, i) => 120 + i * 11), true], [Array.from({ length: 12 }, (_, i) => 123456 + i), false]]) {
    const categories = values.map((_, i) => `C${i + 1}`);
    const html = renderChart({ ...SPECS.bar, baseline: undefined, categories, series: [{ name: 'Units', values }] });
    const labels = parse(html, 'pp-chart-value-label');
    assert.equal(labels.length > 0, expectLabels, `${values.length} values like ${values[0]}`);
    for (const [rem, px] of TIERS) {
      const shown = visibleAt(labels, rem);
      for (let i = 1; i < shown.length; i += 1) assert.ok(((shown[i].x - shown[i - 1].x) * px) / 100 >= shown[i].text.length * LABEL_PX, `value labels fit a ${px}px card`);
    }
  }
  const weeks = Array.from({ length: 24 }, (_, i) => `Week ${String(i + 1).padStart(2, '0')}`);
  const line = renderChart({ ...SPECS.line, target: undefined, categories: weeks, series: [{ name: 'Orders', values: weeks.map((_, i) => 100 + i) }] });
  const ticks = parse(line, 'pp-chart-tick');
  assert.equal(ticks[0].min, 0, 'the first period is always labelled');
  for (const [rem, px] of TIERS) {
    const shown = visibleAt(ticks, rem);
    assert.ok(shown.length >= 2, `${px}px shows at least two labels`);
    for (let i = 1; i < shown.length; i += 1) assert.ok(((shown[i].x - shown[i - 1].x) * px) / 100 >= 'Week 01'.length * TICK_PX, `ticks fit a ${px}px card`);
  }
  assert.ok(visibleAt(ticks, 45).length > visibleAt(ticks, 0).length, 'wider cards show more periods');
  const tiersUsed = new Set(ticks.map((t) => t.min));
  assert.ok(tiersUsed.size >= 3, 'the steps use the finer tiers');
});

test('histograms of up to eight bins keep every bin label; longer ones thin theirs', () => {
  const bins = ['0 d', '1-7 d', '8-30 d', '31-90 d', '90+ d'];
  const hist = renderChart({ ...SPECS.histogram, categories: bins, series: [{ name: 'Items', values: [12, 40, 33, 18, 7] }] });
  const ticks = [...hist.matchAll(/<text class="pp-chart-tick" x="[\d.]+%" y="\d+" text-anchor="middle"([^>]*)>([^<]+)</g)];
  assert.deepEqual(ticks.map((m) => m[2]), bins);
  assert.ok(ticks.every((m) => !m[1].includes('data-min')), 'no bin label is hidden');
  const many = Array.from({ length: 24 }, (_, i) => `${i * 5}-${i * 5 + 5} min`);
  const thin = renderChart({ ...SPECS.histogram, categories: many, series: [{ name: 'Count', values: many.map((_, i) => i + 1) }] });
  assert.ok((thin.match(/class="pp-chart-tick" x="[\d.]+%" y="\d+" text-anchor="middle">/g) ?? []).length < many.length, 'a long ordered axis thins its labels');
  assert.throws(() => renderChart({ ...SPECS.bar, categories: many.slice(0, 13), series: [{ name: 'Units', values: many.slice(0, 13).map((_, i) => i) }] }), /categor/i, 'named bars stop at twelve');
});

test('series keys are wrapping HTML above bar plots', () => {
  for (const type of ['grouped-bar', 'stacked-bar']) {
    const html = renderChart({ ...SPECS[type], series: SPECS[type].series.map((s, i) => (i ? s : { ...s, name: 'Returned to sender after two attempts' })) });
    assert.match(html, /<\/figcaption><ul class="pp-chart-legend pp-chart-serieskey" aria-hidden="true"><li>[\s\S]*?Returned to sender after two attempts<\/span><\/li>[\s\S]*?<\/ul><svg class="pp-chart-svg"/, type);
    assert.doesNotMatch(html, /pp-chart-swatch/, `${type}: no key inside the SVG`);
  }
  assert.match(CHART_STYLES, /\.pp-chart-legend:is\(\.pp-chart-serieskey,\.pp-chart-refkey\)\{display:flex;flex-wrap:wrap/);
});

test('a funnel row puts the stage name on its own line, then the bar, then value and conversion', () => {
  const funnel = renderChart({ ...SPECS.funnel, categories: ['Visited the pricing page', 'Started a free trial', 'Activated', 'Paid'] });
  const rows = [...funnel.matchAll(/<text class="pp-chart-label" x="0%" y="(\d+)">([^<]+)<\/text><rect class="pp-chart-bar" data-mark="stage" data-value="\d+" x="[\d.]+%" y="(\d+)" width="([\d.]+)%" height="16"[^>]*\/><text class="pp-chart-value-label" x="0%" y="(\d+)">([\d,]+)<\/text>(?:<text class="pp-chart-label pp-chart-conv" x="100%" y="(\d+)" text-anchor="end">([^<]+)<\/text>)?/g)]
    .map((m) => ({ nameY: Number(m[1]), name: m[2], barY: Number(m[3]), width: Number(m[4]), valueY: Number(m[5]), value: m[6], convY: m[7] && Number(m[7]), conv: m[8] }));
  assert.equal(rows.length, 4);
  for (const [i, r] of rows.entries()) {
    assert.ok(r.nameY < r.barY, 'the name sits above its bar');
    assert.ok(r.valueY - 11 > r.barY + 16, 'value below the bar');
    if (i) {
      assert.equal(r.convY, r.valueY, 'conversion shares the value line');
      assert.equal(r.nameY - rows[i - 1].nameY, 58, 'rows are 58px apart');
    }
  }
  assert.equal(rows[1].conv, '42.0% of previous');
  assert.equal(rows[0].conv, undefined, 'the first stage has no conversion');
  assert.ok(rows.every((r, i) => i === 0 || Math.abs(r.width - (Number(r.value) / 1000) * 100) < 0.05), 'stage widths share one scale');
  assert.match(funnel, /<svg class="pp-chart-svg" role="img" width="100%" height="240">/);
});

test('KPI point labels remain text and grouped keys identify each bar without hue', () => {
  for (const extra of [{ unit: '%' }, { change: 'points' }]) {
    const html = renderChart({ ...SPECS.kpi, ...extra, labels: { points: '<b>pts</b>' } });
    assert.ok(html.includes('&lt;b&gt;pts&lt;/b&gt;'));
    assert.ok(!html.includes('<b>'));
  }
  for (const categories of [['A', 'B', 'C'], ['First long division', 'Second long division', 'Third long division']]) {
    const html = renderChart({ ...SPECS['grouped-bar'], categories });
    assert.ok(html.includes('<pattern id="chart-grouped-bar-p2"'));
    assert.equal(html.split('fill="url(#chart-grouped-bar-p2)"').length - 1, 4, 'one keyed texture and three bars');
  }
});

test('zero funnel stages keep their counts without a conversion from a zero denominator', () => {
  const html = renderChart(base('funnel', { categories: ['Open', 'Start', 'Pay'], series: [{ name: 'Accounts', values: [100, 0, 0] }] }));
  assert.doesNotMatch(html, /NaN|Infinity/);
  assert.deepEqual(html.match(/[\d.]+% of previous/g), ['0.0% of previous']);
  assert.match(html, /<table[\s\S]+Pay[\s\S]+>0</);
});
