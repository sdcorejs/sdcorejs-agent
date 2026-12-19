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

test('direct labels name series, values, references and comparisons', () => {
  const line = renderChart(SPECS.line);
  assert.match(line, /class="pp-chart-label pp-chart-series pp-chart-end"[^>]*>Online</);
  assert.match(line, /class="pp-chart-label pp-chart-series pp-chart-end"[^>]*>Retail</);
  assert.match(line, /data-mark="target"/);
  assert.match(line, />Target 160</);
  const bar = renderChart(SPECS.bar);
  for (const v of SPECS.bar.series[0].values) assert.ok(bar.includes(`>${v}</text>`));
  assert.match(bar, />Baseline<\/text><text class="pp-chart-value-label pp-chart-ref-label"[^>]*>130</);
  const donut = renderChart(SPECS.donut);
  assert.match(donut, />Card 45\.0%</);
  const funnel = renderChart(SPECS.funnel);
  assert.match(funnel, />42\.0% of previous</);
  const stacked = renderChart(SPECS['stacked-bar']);
  assert.match(stacked, />65</, 'stack total label');
  const localized = renderChart({ ...SPECS.line, labels: { target: 'Objectif' } });
  assert.match(localized, />Objectif 160</);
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

test('bar value labels never touch a target or baseline line', () => {
  for (const type of ['bar', 'grouped-bar', 'stacked-bar']) {
    const series = type === 'bar' ? [{ name: 'On-time rate', values: [86.9, 88.9, 94.2, 95.4] }]
      : [{ name: 'North', values: [40, 46, 47.5, 30] }, { name: 'South', values: [46.9, 42.9, 47.5, 20] }];
    const html = renderChart({ id: 'refs-' + type, type, title: 'On-time delivery', description: 'Weekly on-time rate against target.', unit: '%', period: 'Weeks 1-4', categories: ['W1', 'W2', 'W3', 'W4'], series, target: 95, baseline: 87 });
    const refs = [...html.matchAll(/<line class="pp-chart-ref"[^>]*y1="([\d.]+)"/g)].map((m) => Number(m[1]));
    const labels = [...html.matchAll(/<text class="pp-chart-value-label" x="[\d.]+%" y="([\d.]+)" text-anchor="middle"(?: data-min="\d+")?>/g)].map((m) => Number(m[1]));
    assert.equal(refs.length, 2, type);
    assert.ok(labels.length >= 4, type);
    for (const y of labels) for (const ry of refs) assert.ok(ry < y - 13 || ry > y + 5, `${type}: label at ${y} clears the line at ${ry}`);
  }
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

test('long category names alternate rows and the donut legend is wrapping HTML', () => {
  const categories = ['Outerwear', 'Footwear', 'Accessories', 'Knitwear', 'Swimwear', 'Sleepwear'];
  const html = renderChart({ ...SPECS.bar, categories, series: [{ name: 'Units', values: [612, 618, 540, 380, 290, 210] }] });
  const ys = [...html.matchAll(/<text class="pp-chart-tick" x="[\d.]+%" y="([\d.]+)" text-anchor="middle"(?: data-min="\d+")?>/g)].map((m) => Number(m[1]));
  assert.equal(ys.length, categories.length);
  assert.equal(new Set(ys).size, 2, 'two label rows');
  assert.ok(ys.every((y, i) => i === 0 || y !== ys[i - 1]), 'neighbours alternate');
  const donut = renderChart(SPECS.donut);
  assert.match(donut, /<div class="pp-chart-split"><svg class="pp-chart-svg"[^>]*width="176"[\s\S]*?<\/svg><ul class="pp-chart-legend">/);
  assert.equal((donut.match(/<li><svg class="pp-chart-key"/g) ?? []).length, SPECS.donut.categories.length);
  assert.match(CHART_STYLES, /\.pp-chart-split\{display:flex;flex-wrap:wrap/);
});

test('narrow charts hide alternate categories, grouped values and end labels, and show an HTML key', () => {
  assert.match(CHART_STYLES, /container:pp-chart\/inline-size/);
  const narrow = CHART_STYLES.match(/@container pp-chart \(max-width:30rem\)\{(.*)\}\}/)?.[1] ?? '';
  for (const rule of ['.pp-chart-svg [data-min]', '.pp-chart-svg .pp-chart-end', '.pp-chart[data-chart-type=grouped-bar] .pp-chart-value-label:not(.pp-chart-ref-label)', '.pp-chart-endkey{display:grid']) assert.ok(narrow.includes(rule), rule);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
  const line = renderChart({ ...SPECS.line, categories: months, series: [{ name: 'Online', values: [1, 2, 3, 4, 5, 6] }, { name: 'Store', values: [2, 3, 4, 5, 6, 7] }] });
  // Six short month labels fit every card, so none is thinned.
  assert.doesNotMatch(line, /data-min/);
  assert.match(line, /<ul class="pp-chart-legend pp-chart-endkey" aria-hidden="true"><li>[\s\S]*?Online 6<\/span><\/li><li>[\s\S]*?Store 7<\/span><\/li><\/ul>/);
  const four = renderChart({ ...SPECS.bar, categories: months.slice(0, 4), series: [{ name: 'Units', values: [1, 2, 3, 4] }] });
  assert.doesNotMatch(four, /data-min/);
});

test('a chart prints every value at one precision and ticks compact only from ten thousand', () => {
  const html = renderChart({ ...SPECS.bar, target: 95, series: [{ name: 'Rate', values: [86.9, 88.94, 91, 95, 92.5, 90] }] });
  const labels = [...html.matchAll(/class="pp-chart-value-label"[^>]*>([\d.,]+)</g)].map((m) => m[1]);
  assert.ok(labels.length >= 6 && labels.every((l) => /\.\d{2}$/.test(l)), labels.join(' '));
  assert.match(html, /pp-chart-ref-label" x="[\d.]+%" y="[\d.]+">95\.00</);
  assert.match(html, /<td>91\.00<\/td>/);
  const thousands = renderChart({ ...SPECS.line, series: [{ name: 'Revenue', values: [3960, 4100, 4300, 4500, 4650, 4812] }] });
  assert.doesNotMatch(thousands, /class="pp-chart-tick" x="0" y="[\d.]+">[\d.]+k</);
});

test('a score KPI can report its change in points, and change is a KPI-only option', () => {
  const nps = { id: 'nps', type: 'kpi', title: 'NPS', description: 'Net promoter score', unit: 'score', period: 'Q4', categories: ['Q3', 'Q4'], series: [{ name: 'NPS', values: [46, 42] }] };
  assert.match(renderChart({ ...nps, change: 'points' }), /data-tone="negative">-4\.0 pts</);
  assert.match(renderChart(nps), /data-tone="negative">-8\.7%</);
  assert.match(renderChart({ ...nps, unit: '%', change: 'percent' }), /data-tone="negative">-8\.7%</);
  assert.throws(() => renderChart({ ...SPECS.line, change: 'points' }), TypeError);
  assert.throws(() => renderChart({ ...nps, change: 'ratio' }), TypeError);
});

test('line reference labels sit at the plot end and gutter reference labels keep their lines apart', () => {
  const line = renderChart({ ...SPECS.line, target: 5 });
  assert.match(line, /class="pp-chart-label pp-chart-ref-label" data-ref="target" x="(?:79|1\d)%" y="[\d.]+"/);
  const bar = renderChart({ ...SPECS.bar, target: 50 });
  const [label, value] = [...bar.matchAll(/pp-chart-ref-label" x="[\d.]+%" y="([\d.]+)"/g)].map((m) => Number(m[1]));
  assert.ok(value - label >= 20, `${label} ${value}`);
});

test('the left gutter grows with the longest y tick label', () => {
  const gridStart = (html) => Number(html.match(/<line class="pp-chart-grid" x1="([\d.]+)%"/)[1]);
  const small = renderChart({ ...SPECS.line, series: [{ name: 'Orders', values: [10, 20, 30, 40, 50, 60] }] });
  const wide = renderChart({ ...SPECS.line, series: [{ name: 'Orders', values: [2100, 2400, 2900, 3100, 3300, 3550] }] });
  assert.equal(gridStart(small), 10);
  assert.ok(gridStart(wide) >= 14, `gutter ${gridStart(wide)}% fits a five-character label on a 320px chart`);
  const bar = renderChart({ ...SPECS.bar, series: [{ name: 'Units', values: [2100, 2400, 2900, 3100, 3300, 3550] }] });
  assert.ok(gridStart(bar) >= 14);
});

test('a line reference label avoids the data, and is drawn after the points', () => {
  const ref = (html) => html.match(/<text class="pp-chart-label pp-chart-ref-label" data-ref="target" x="([\d.]+)%" y="([\d.]+)"( text-anchor="end")?>/);
  // Rising data crosses the target near the end: the right end is taken, so the label moves to the start.
  const rising = renderChart({ ...SPECS.line, series: [{ name: 'Orders', values: [100, 200, 300, 400, 500, 600] }], target: 450 });
  const r = ref(rising);
  assert.ok(r, 'labelled');
  assert.equal(r[3], undefined, 'start-anchored at the left end');
  assert.ok(rising.indexOf('pp-chart-ref-label') > rising.lastIndexOf('data-mark="point"'), 'drawn above the points');
  // Falling data: the label still lands above the line inside the plot.
  const falling = renderChart({ ...SPECS.line, series: [{ name: 'Orders', values: [600, 500, 400, 300, 200, 100] }], target: 300 });
  assert.ok(Number(ref(falling)[2]) < Number(falling.match(/data-mark="target" data-value="300"[^>]*y1="([\d.]+)"/)[1]), 'above the line');
  assert.doesNotMatch(falling, /data-ref-place="key"/);
  // Data hugging a long label's line everywhere: the label moves above the plot behind a dashed key.
  const hugging = renderChart({ ...SPECS.line, series: [{ name: 'Rate', values: [66, 72, 67, 73, 66, 72] }], baseline: 69, labels: { baseline: 'Five-sprint rolling average' } });
  assert.match(hugging, /<svg class="pp-chart-ref-key" x="0" y="\d+"[^>]*aria-hidden="true"><line class="pp-chart-ref"[^>]*\/><\/svg><text class="pp-chart-label pp-chart-ref-label" data-ref="baseline" data-ref-place="key"[^>]*>Five-sprint rolling average 69<\/text>/);
});

test('named bar categories keep every label; only ordered axes thin theirs', () => {
  const names = ['Search', 'Email', 'Paid', 'Social', 'Referral'];
  const bar = renderChart({ ...SPECS.bar, categories: names, series: [{ name: 'Sessions', values: [5, 4, 3, 2, 1] }] });
  assert.doesNotMatch(bar, /data-min/);
  for (const n of names) assert.match(bar, new RegExp(`text-anchor="middle"(?: data-stagger)?>${n}</text>`));
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
  const bins = Array.from({ length: 24 }, (_, i) => `${i * 5}-${i * 5 + 5} min`);
  const hist = renderChart({ ...SPECS.histogram, categories: bins, series: [{ name: 'Count', values: bins.map((_, i) => i + 1) }] });
  assert.ok((hist.match(/class="pp-chart-tick" x="[\d.]+%"/g) ?? []).length < bins.length, 'a long ordered axis thins its labels');
  assert.throws(() => renderChart({ ...SPECS.bar, categories: bins.slice(0, 13), series: [{ name: 'Units', values: bins.slice(0, 13).map((_, i) => i) }] }), /categor/i, 'named bars stop at twelve');
  assert.throws(() => renderChart({ ...SPECS['stacked-bar'], categories: bins.slice(0, 13), series: SPECS['stacked-bar'].series.map((x) => ({ ...x, values: bins.slice(0, 13).map(() => 1) })) }), /categor/i);
});

test('the end key is hidden on wide charts by a rule that outranks the legend display', () => {
  const hide = CHART_STYLES.indexOf('.pp-chart-legend.pp-chart-endkey{display:none}');
  assert.ok(hide >= 0, 'two-class selector hides the key');
  assert.ok(CHART_STYLES.includes('.pp-chart-legend.pp-chart-endkey{display:grid}'), 'the narrow container shows it');
  assert.doesNotMatch(CHART_STYLES, /(?:^|[}\s,])\.pp-chart-endkey\{display/, 'no single-class rule the legend rule could override');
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

// Label boxes as the renderer sizes them: 8px a character on a 280px chart, 11px above the baseline, 3px below.
const refBoxes = (html) => [...html.matchAll(/<text class="pp-chart-label pp-chart-ref-label" data-ref="(\w+)" x="([\d.]+)%" y="([\d.]+)"( text-anchor="end")?>([^<]+)<\/text>/g)].map((m) => {
  const w = (m[5].length * 8) / 2.8;
  const x = Number(m[2]);
  return { name: m[1], x0: m[4] ? x - w : x, x1: m[4] ? x : x + w, top: Number(m[3]) - 11, bottom: Number(m[3]) + 3 };
});

test('line reference labels never cover each other or the other reference line', () => {
  const shapes = { rising: [10, 20, 30, 40, 50, 60], flat: [50, 51, 49, 50, 52, 50], falling: [60, 50, 40, 30, 20, 10] };
  let checked = 0;
  for (const [shape, values] of Object.entries(shapes)) {
    for (const target of [20, 35, 50, 55, 60, 81]) {
      for (const gap of [1, 3, 8, 21]) {
        const html = renderChart({ ...SPECS.line, series: [{ name: 'Rate', values }], target, baseline: target - gap });
        const boxes = refBoxes(html);
        const lines = [...html.matchAll(/<line class="pp-chart-ref" data-mark="(\w+)"[^>]*y1="([\d.]+)"/g)].map((m) => ({ name: m[1], y: Number(m[2]) }));
        for (const [i, a] of boxes.entries()) {
          for (const b of boxes.slice(i + 1)) assert.ok(!(a.x0 < b.x1 && b.x0 < a.x1 && a.top < b.bottom && b.top < a.bottom), `${shape} ${target}/${target - gap}: ${a.name} and ${b.name} labels overlap`);
          for (const l of lines) if (l.name !== a.name) assert.ok(l.y < a.top || l.y > a.bottom, `${shape} ${target}/${target - gap}: ${a.name} label crosses the ${l.name} line`);
        }
        const keyed = [...html.matchAll(/data-ref-place="key" x="0" dx="22" y="(\d+)"/g)].map((m) => Number(m[1]));
        assert.equal(boxes.length + keyed.length, 2, `${shape} ${target}/${target - gap}: both references are named`);
        if (keyed.length === 2) {
          assert.equal(keyed[1] - keyed[0], 16, 'key rows are one 16px row apart');
          assert.match(html, /<g transform="translate\(0 16\)">/, 'two key rows push the plot down');
          assert.match(html, /<svg class="pp-chart-svg" role="img" width="100%" height="244">/);
        }
        checked += 1;
      }
    }
  }
  assert.equal(checked, 72);
});

test('bar gutter reference pairs stay apart when their lines are close', () => {
  const html = renderChart({ ...SPECS.bar, series: [{ name: 'Rate', values: [86, 88, 91, 90, 92, 89] }], target: 95, baseline: 93 });
  const ys = [...html.matchAll(/pp-chart-ref-label" x="[\d.]+%" y="([\d.]+)"/g)].map((m) => Number(m[1]));
  assert.equal(ys.length, 4);
  const pairs = [[ys[0] - 11, ys[1] + 3], [ys[2] - 11, ys[3] + 3]].sort((a, b) => a[0] - b[0]);
  assert.ok(pairs[0][1] < pairs[1][0], `pairs ${JSON.stringify(pairs)} do not overlap`);
});

test('value and ordered axis labels show only in cards with room for them', () => {
  assert.ok(CHART_STYLES.includes('@container pp-chart (max-width:45rem){.pp-chart-svg [data-min="45"]{display:none}}'));
  const widths = { 0: 280, 30: 480, 45: 720 };
  const visibleAt = (labels, tier) => labels.filter((l) => l.min <= tier);
  const parse = (html, cls) => [...html.matchAll(new RegExp(`<text class="${cls}" x="([\\d.]+)%" y="[\\d.]+" text-anchor="middle"(?: data-min="(\\d+)")?>([^<]+)</text>`, 'g'))].map((m) => ({ x: Number(m[1]), min: Number(m[2] ?? 0), text: m[3] }));
  for (const [values, expectLabels] of [[[3, 5, 8, 2], true], [Array.from({ length: 12 }, (_, i) => 1200 + i * 11), true], [Array.from({ length: 12 }, (_, i) => 123456 + i), false]]) {
    const categories = values.map((_, i) => `C${i + 1}`);
    const html = renderChart({ ...SPECS.bar, baseline: undefined, categories, series: [{ name: 'Units', values }] });
    const labels = parse(html, 'pp-chart-value-label');
    assert.equal(labels.length > 0, expectLabels, `${values.length} values like ${values[0]}`);
    for (const tier of [0, 30, 45]) {
      const shown = visibleAt(labels, tier);
      for (let i = 1; i < shown.length; i += 1) assert.ok(((shown[i].x - shown[i - 1].x) * widths[tier]) / 100 >= shown[i].text.length * 8, `value labels fit a ${widths[tier]}px card`);
    }
  }
  const weeks = Array.from({ length: 24 }, (_, i) => `Week ${String(i + 1).padStart(2, '0')}`);
  const line = renderChart({ ...SPECS.line, target: undefined, categories: weeks, series: [{ name: 'Orders', values: weeks.map((_, i) => 100 + i) }] });
  const ticks = parse(line, 'pp-chart-tick');
  assert.equal(ticks[0].min, 0, 'the first period is always labelled');
  for (const tier of [0, 30, 45]) {
    const shown = visibleAt(ticks, tier);
    assert.ok(shown.length >= 2, `${widths[tier]}px shows at least two labels`);
    for (let i = 1; i < shown.length; i += 1) assert.ok(((shown[i].x - shown[i - 1].x) * widths[tier]) / 100 >= 'Week 01'.length * 8, `ticks fit a ${widths[tier]}px card`);
  }
  assert.ok(visibleAt(ticks, 45).length > visibleAt(ticks, 0).length, 'wider cards show more periods');
});

test('series keys are wrapping HTML: bars above the plot, five or more lines below it', () => {
  for (const type of ['grouped-bar', 'stacked-bar']) {
    const html = renderChart({ ...SPECS[type], series: SPECS[type].series.map((s, i) => (i ? s : { ...s, name: 'Returned to sender after two attempts' })) });
    assert.match(html, /<\/figcaption><ul class="pp-chart-legend pp-chart-serieskey" aria-hidden="true"><li>[\s\S]*?Returned to sender after two attempts<\/span><\/li>[\s\S]*?<\/ul><svg class="pp-chart-svg"/, type);
    assert.doesNotMatch(html, /pp-chart-swatch/, `${type}: no key inside the SVG`);
  }
  assert.match(CHART_STYLES, /\.pp-chart-legend\.pp-chart-serieskey\{display:flex;flex-wrap:wrap/);
  const five = renderChart({ ...SPECS.line, target: undefined, series: ['North', 'South', 'East', 'West', 'Central'].map((name, k) => ({ name, values: months.map((_, i) => 10 * k + i) })) });
  assert.doesNotMatch(five, /pp-chart-end/, 'no end labels for five series');
  assert.match(five, /<ul class="pp-chart-legend pp-chart-serieskey" aria-hidden="true">(?:<li>[\s\S]*?<\/li>){5}<\/ul>/);
  assert.match(five, /<line class="pp-chart-grid" x1="[\d.]+%" x2="96%"/, 'the plot takes the unused end-label gutter');
  const four = renderChart({ ...SPECS.line, target: undefined, series: ['North', 'South', 'East', 'West'].map((name, k) => ({ name, values: months.map((_, i) => 10 * k + i) })) });
  assert.equal((four.match(/class="pp-chart-label pp-chart-series pp-chart-end"/g) ?? []).length, 4);
});

test('named labels stagger only in cards where they do not fit, and funnel conversions get their own line', () => {
  const bar = (categories) => renderChart({ ...SPECS.bar, baseline: undefined, categories, series: [{ name: 'Units', values: categories.map((_, i) => i + 1) }] });
  const short = bar(['North', 'South', 'West']);
  assert.doesNotMatch(short, /data-stagger/);
  assert.match(short, /<svg class="pp-chart-svg" role="img" width="100%" height="228">/, 'no stagger row reserved');
  const mid = bar(['Search', 'Email', 'Paid', 'Social', 'Referral']);
  const ys = [...mid.matchAll(/<text class="pp-chart-tick" x="[\d.]+%" y="(\d+)" text-anchor="middle"( data-stagger)?>/g)];
  assert.deepEqual(ys.map((m) => Boolean(m[2])), [false, true, false, true, false], 'odd names drop a row only in narrow cards');
  assert.equal(new Set(ys.map((m) => m[1])).size, 1, 'one row in wide cards');
  assert.match(mid, /height="244">/, 'the stagger row is reserved');
  assert.ok(CHART_STYLES.includes('@container pp-chart (max-width:30rem){.pp-chart-svg [data-stagger]{transform:translateY(16px)}'));
  const funnel = renderChart({ ...SPECS.funnel, categories: ['Visited the pricing page', 'Started a free trial', 'Activated', 'Paid'] });
  assert.match(funnel, /text-anchor="end">420<\/text><rect class="pp-chart-bar" data-mark="stage"[^>]*\/><text class="pp-chart-label pp-chart-conv" x="100%" y="\d+" text-anchor="end">42\.0% of previous<\/text>/);
  assert.doesNotMatch(funnel, /<tspan class="pp-chart-conv"/);
});
