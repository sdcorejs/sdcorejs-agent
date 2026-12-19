/**
 * Accessible, deterministic SVG charts (architecture PC-003). Pure: no imports,
 * no clock, no randomness. Colours come only from theme chart variables.
 *
 * Horizontal positions are percentages of the chart width and vertical ones are
 * CSS pixels, so label text keeps its theme size at every viewport instead of
 * shrinking with a viewBox. Line and area paths live in a hidden inner svg that
 * stretches horizontally only.
 */

const freeze = (value) => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) freeze(value[key]);
  }
  return value;
};
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v, max) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Round half up at a decimal place through the decimal string, so 12.345 rounds to 12.35. */
const roundTo = (v, places) => Number(`${Math.round(Number(`${v}e${places}`))}e-${places}`);
const r2 = (v) => roundTo(v, 2);
const pct = (v) => `${r2(v)}%`;

export const CHART_TYPES = freeze(['kpi', 'line', 'area', 'bar', 'grouped-bar', 'stacked-bar', 'histogram', 'donut', 'funnel']);
export const CHART_LABELS = freeze({ target: 'Target', baseline: 'Baseline', of_previous: 'of previous', total: 'Total', versus: 'vs' });

const SPEC_KEYS = freeze(['id', 'type', 'title', 'description', 'unit', 'period', 'categories', 'series', 'baseline', 'target', 'better', 'labels']);
const SERIES_LIMITS = freeze({
  kpi: [1, 1], line: [1, 6], area: [1, 3], bar: [1, 1], 'grouped-bar': [2, 6], 'stacked-bar': [2, 6], histogram: [1, 1], donut: [1, 1], funnel: [1, 1],
});
const CATEGORY_LIMITS = freeze({
  kpi: [2, 24], line: [1, 24], area: [2, 24], bar: [1, 24], 'grouped-bar': [1, 12], 'stacked-bar': [1, 24], histogram: [2, 24], donut: [2, 6], funnel: [2, 8],
});
const SIGNED_TYPES = freeze(['kpi', 'line']);

/** Groups thousands with commas and rounds half up to two decimals. */
export function formatChartNumber(value) {
  const rounded = r2(value);
  const negative = rounded < 0;
  const [int, dec] = Math.abs(rounded).toFixed(2).split('.');
  const fraction = dec.replace(/0+$/, '');
  return `${negative ? '-' : ''}${int.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${fraction ? `.${fraction}` : ''}`;
}
const fmtShare = (v) => `${formatChartNumber(roundTo(v, 1))}%`;

function validate(spec) {
  if (!isObject(spec) || !Object.keys(spec).every((k) => SPEC_KEYS.includes(k))) throw new TypeError('Chart spec must use known keys only');
  const { id, type, title, description, unit, period, categories, series, baseline, target, better, labels } = spec;
  if (typeof id !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(id)) throw new TypeError('Chart id must be an identifier');
  if (!CHART_TYPES.includes(type)) throw new TypeError(`Unknown chart type: ${String(type)}`);
  if (!isText(title, 200) || !isText(description, 1000) || !isText(unit, 40) || !isText(period, 120)) {
    throw new TypeError('Chart title, description, unit and period are required text');
  }
  const [minCat, maxCat] = CATEGORY_LIMITS[type];
  if (!Array.isArray(categories) || categories.length < minCat || categories.length > maxCat || !categories.every((c) => isText(c, 60))) {
    throw new TypeError(`${type} needs ${minCat} to ${maxCat} category labels`);
  }
  const [minSeries, maxSeries] = SERIES_LIMITS[type];
  if (!Array.isArray(series) || series.length < minSeries || series.length > maxSeries) throw new TypeError(`${type} needs ${minSeries} to ${maxSeries} series`);
  for (const s of series) {
    if (!isObject(s) || !Object.keys(s).every((k) => k === 'name' || k === 'values') || !isText(s.name, 40) || !Array.isArray(s.values) ||
      s.values.length !== categories.length || !s.values.every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e12)) {
      throw new TypeError('Each series needs a name and one finite value per category');
    }
    if (!SIGNED_TYPES.includes(type) && s.values.some((v) => v < 0)) throw new TypeError(`${type} values must not be negative`);
  }
  for (const [name, value] of [['baseline', baseline], ['target', target]]) {
    if (value !== undefined && (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > 1e12)) throw new TypeError(`${name} must be a finite number`);
  }
  if (better !== undefined && better !== 'up' && better !== 'down') throw new TypeError('better must be up or down');
  if (labels !== undefined && (!isObject(labels) || !Object.entries(labels).every(([k, v]) => Object.hasOwn(CHART_LABELS, k) && isText(v, 40)))) {
    throw new TypeError('Chart labels must be known keys with text values');
  }
  const values = series[0].values;
  if (type === 'donut' && values.reduce((a, b) => a + b, 0) <= 0) throw new TypeError('donut needs a positive total');
  if (type === 'funnel' && (values[0] <= 0 || values.some((v, i) => i > 0 && v > values[i - 1]))) throw new TypeError('funnel stages must start positive and never increase');
}

// ---------------------------------------------------------------- scales

function niceStep(raw) {
  if (raw <= 0) return 1;
  const exp = 10 ** Math.floor(Math.log10(raw));
  const f = raw / exp;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return Number((nice * exp).toPrecision(12));
}

function axis(values) {
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  const step = niceStep((max - min) / 4 || 1);
  const top = step * Math.max(1, Math.ceil(max / step));
  const bottom = min < 0 ? -step * Math.ceil(-min / step) : 0;
  const ticks = [];
  for (let v = bottom; v <= top + step / 2; v += step) ticks.push(Number(v.toPrecision(12)));
  return { top, bottom, ticks };
}

const PLOT = freeze({ top: 28, height: 168, bottom: 196, chartHeight: 228, labelY: 216 });
const yOf = (scale, v) => r2(PLOT.bottom - ((v - scale.bottom) / (scale.top - scale.bottom)) * PLOT.height);
const cat = (i) => `var(--pp-chart-cat-${i + 1})`;

function frame(spec, body, { height, kind = '', head = '' }) {
  const caption = `<figcaption class="pp-chart-caption"><span class="pp-chart-title">${esc(spec.title)}</span><span class="pp-chart-meta">${esc(spec.unit)} · ${esc(spec.period)}</span></figcaption>`;
  const svg = `<svg class="pp-chart-svg" role="img" aria-labelledby="${spec.id}-title ${spec.id}-desc" width="100%" height="${height}"><title id="${spec.id}-title">${esc(spec.title)}</title><desc id="${spec.id}-desc">${esc(spec.description)}</desc>${body}</svg>`;
  const headRow = `<tr><td></td>${spec.series.map((s) => `<th scope="col">${esc(s.name)}</th>`).join('')}</tr>`;
  const rows = spec.categories.map((c, i) => `<tr><th scope="row">${esc(c)}</th>${spec.series.map((s) => `<td>${formatChartNumber(s.values[i])}</td>`).join('')}</tr>`).join('');
  const table = `<table class="pp-chart-table"><caption>${esc(spec.title)} (${esc(spec.unit)}, ${esc(spec.period)})</caption><thead>${headRow}</thead><tbody>${rows}</tbody></table>`;
  return `<figure class="pp-chart${kind ? ` pp-chart-${kind}` : ''}" data-chart-type="${spec.type}" data-chart-id="${spec.id}">${caption}${head}${svg}${table}</figure>`;
}

function gridAndTicks(scale, left, right) {
  return scale.ticks.map((t) => {
    const y = yOf(scale, t);
    return `<line class="pp-chart-grid" x1="${left}%" x2="${right}%" y1="${y}" y2="${y}"/><text class="pp-chart-tick" x="${r2(left - 1)}%" y="${r2(y + 4)}" text-anchor="end">${formatChartNumber(t)}</text>`;
  }).join('');
}

// Line charts label references inside the plot (their right gutter names series);
// bar charts use the right gutter so labels never sit on bar values.
function referenceLines(spec, scale, left, right, labels, gutter = false) {
  return [['target', spec.target], ['baseline', spec.baseline]].filter(([, v]) => v !== undefined).map(([name, v]) => {
    const y = yOf(scale, v);
    return `<line class="pp-chart-ref" data-mark="${name}" data-value="${v}" x1="${left}%" x2="${right}%" y1="${y}" y2="${y}"/>${gutter ? `<text class="pp-chart-label pp-chart-ref-label" x="${right + 1}%" y="${r2(y - 2)}">${esc(labels[name])}</text><text class="pp-chart-value-label pp-chart-ref-label" x="${right + 1}%" y="${r2(y + 13)}">${formatChartNumber(v)}</text>` : `<text class="pp-chart-label pp-chart-ref-label" x="${left + 1}%" y="${r2(y - 6)}">${esc(labels[name])} ${formatChartNumber(v)}</text>`}`;
  }).join('');
}

function xLabels(categories, xAt) {
  const every = Math.ceil(categories.length / 12);
  return categories.map((c, i) => (i % every === 0 ? `<text class="pp-chart-tick" x="${xAt(i)}%" y="${PLOT.labelY}" text-anchor="middle">${esc(c)}</text>` : '')).join('');
}

function seriesKey(series, left, right) {
  const span = (right - left) / series.length;
  return series.map((s, i) => `<rect class="pp-chart-swatch" x="${r2(left + span * i)}%" y="6" width="10" height="10" fill="${cat(i)}"/><text class="pp-chart-label" x="${r2(left + span * i)}%" dx="14" y="15">${esc(s.name)}</text>`).join('');
}

// ---------------------------------------------------------------- chart types

function lineChart(spec, labels, filled) {
  const left = 10;
  const right = 80;
  const width = right - left;
  const n = spec.categories.length;
  const refs = [spec.target, spec.baseline].filter((v) => v !== undefined);
  const scale = axis([...spec.series.flatMap((s) => s.values), ...refs]);
  const xPct = (i) => r2(n === 1 ? left + width / 2 : left + (width * i) / (n - 1));
  const xInner = (i) => r2(n === 1 ? 500 : (1000 * i) / (n - 1));
  const paths = spec.series.map((s, k) => {
    const pts = s.values.map((v, i) => `${xInner(i)} ${yOf(scale, v)}`);
    const area = filled ? `<path class="pp-chart-area" d="M${pts.join(' L')} L${xInner(n - 1)} ${yOf(scale, Math.max(scale.bottom, 0))} L${xInner(0)} ${yOf(scale, Math.max(scale.bottom, 0))} Z" fill="${cat(k)}"/>` : '';
    return `${area}<path class="pp-chart-line" d="M${pts.join(' L')}" fill="none" stroke="${cat(k)}" vector-effect="non-scaling-stroke"/>`;
  }).join('');
  const inner = `<svg class="pp-chart-plot" x="${left}%" y="0" width="${width}%" height="${PLOT.chartHeight}" viewBox="0 0 1000 ${PLOT.chartHeight}" preserveAspectRatio="none" aria-hidden="true">${paths}</svg>`;
  const points = spec.series.map((s, k) => s.values.map((v, i) => `<circle class="pp-chart-point" data-mark="point" data-series="${k + 1}" data-value="${v}" cx="${xPct(i)}%" cy="${yOf(scale, v)}" r="3" fill="${cat(k)}"/>`).join('')).join('');
  // End labels name each series; ordering by last value keeps them close to their lines.
  const ends = spec.series.map((s, k) => ({ k, y: yOf(scale, s.values[n - 1]), s })).sort((a, b) => a.y - b.y || a.k - b.k);
  let lastY = -Infinity;
  const endLabels = ends.map((e) => {
    const y = r2(Math.max(e.y + 4, lastY + 16));
    lastY = y;
    return `<text class="pp-chart-label pp-chart-series" x="${right + 2}%" y="${y}">${esc(e.s.name)}</text><text class="pp-chart-value-label" x="${right + 2}%" dx="0" y="${r2(y + 14)}">${formatChartNumber(e.s.values[n - 1])}</text>`;
  }).join('');
  const body = `${gridAndTicks(scale, left, right)}${inner}${referenceLines(spec, scale, left, right, labels)}${points}${endLabels}${xLabels(spec.categories, xPct)}`;
  return frame(spec, body, { height: PLOT.chartHeight });
}

function barChart(spec, labels, mode) {
  const hasRefs = spec.target !== undefined || spec.baseline !== undefined;
  const left = 10;
  const right = hasRefs ? 84 : 96;
  const width = right - left;
  const n = spec.categories.length;
  const band = width / n;
  const k = spec.series.length;
  const totals = spec.categories.map((_, i) => spec.series.reduce((sum, s) => sum + s.values[i], 0));
  const refs = [spec.target, spec.baseline].filter((v) => v !== undefined);
  const scale = axis([...(mode === 'stacked' ? totals : spec.series.flatMap((s) => s.values)), ...refs]);
  const zero = yOf(scale, 0);
  const heightOf = (v) => r2((v / (scale.top - scale.bottom)) * PLOT.height);
  const marks = [];
  spec.categories.forEach((_, i) => {
    const x0 = left + band * i;
    if (mode === 'stacked') {
      const w = band * 0.6;
      let acc = 0;
      spec.series.forEach((s, j) => {
        const h = heightOf(s.values[i]);
        const y = r2(zero - heightOf(acc) - h);
        acc += s.values[i];
        marks.push(`<rect class="pp-chart-bar" data-mark="segment" data-series="${j + 1}" data-value="${s.values[i]}" x="${r2(x0 + band * 0.2)}%" y="${y}" width="${r2(w)}%" height="${h}" fill="${cat(j)}"/>`);
      });
      marks.push(`<text class="pp-chart-value-label" x="${r2(x0 + band / 2)}%" y="${r2(zero - heightOf(totals[i]) - 6)}" text-anchor="middle">${formatChartNumber(totals[i])}</text>`);
    } else if (mode === 'grouped') {
      const inner = (band * 0.8) / k;
      spec.series.forEach((s, j) => {
        const h = heightOf(s.values[i]);
        const x = x0 + band * 0.1 + inner * j;
        marks.push(`<rect class="pp-chart-bar" data-mark="bar" data-series="${j + 1}" data-value="${s.values[i]}" x="${r2(x + inner * 0.08)}%" y="${r2(zero - h)}" width="${r2(inner * 0.84)}%" height="${h}" fill="${cat(j)}"/>`);
        marks.push(`<text class="pp-chart-value-label" x="${r2(x + inner / 2)}%" y="${r2(zero - h - 6)}" text-anchor="middle">${formatChartNumber(s.values[i])}</text>`);
      });
    } else {
      const ratio = mode === 'histogram' ? 0.96 : 0.6;
      const v = spec.series[0].values[i];
      const h = heightOf(v);
      marks.push(`<rect class="pp-chart-bar" data-mark="bar" data-value="${v}" x="${r2(x0 + (band * (1 - ratio)) / 2)}%" y="${r2(zero - h)}" width="${r2(band * ratio)}%" height="${h}" fill="${cat(0)}"/>`);
      marks.push(`<text class="pp-chart-value-label" x="${r2(x0 + band / 2)}%" y="${r2(zero - h - 6)}" text-anchor="middle">${formatChartNumber(v)}</text>`);
    }
  });
  const key = k > 1 ? seriesKey(spec.series, left, right) : '';
  const body = `${gridAndTicks(scale, left, right)}${key}${marks.join('')}${referenceLines(spec, scale, left, right, labels, true)}${xLabels(spec.categories, (i) => r2(left + band * i + band / 2))}`;
  return frame(spec, body, { height: PLOT.chartHeight });
}

function donutChart(spec, labels) {
  const values = spec.series[0].values;
  const total = values.reduce((a, b) => a + b, 0);
  const cx = 88;
  const cy = 88;
  const outer = 80;
  const innerR = 50;
  const point = (r, deg) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return `${r2(cx + r * Math.cos(rad))} ${r2(cy + r * Math.sin(rad))}`;
  };
  const sector = (a, b) => {
    const large = b - a > 180 ? 1 : 0;
    return `M${point(outer, a)} A${outer} ${outer} 0 ${large} 1 ${point(outer, b)} L${point(innerR, b)} A${innerR} ${innerR} 0 ${large} 0 ${point(innerR, a)} Z`;
  };
  let acc = 0;
  const slices = values.map((v, i) => {
    const start = (acc / total) * 360;
    acc += v;
    const end = (acc / total) * 360;
    if (v === 0) return '';
    const d = end - start >= 359.99 ? `${sector(start, start + 180)} ${sector(start + 180, end - 0.01)}` : sector(start, end);
    return `<path class="pp-chart-slice" data-mark="slice" data-value="${v}" data-start="${r2(start)}" data-end="${r2(end)}" d="${d}" fill="${cat(i)}"/>`;
  }).join('');
  const center = `<text class="pp-chart-value-label pp-chart-center" x="${cx}" y="${cy}" text-anchor="middle">${formatChartNumber(total)}</text><text class="pp-chart-tick" x="${cx}" y="${cy + 18}" text-anchor="middle">${esc(labels.total)}</text>`;
  const items = spec.categories.map((c, i) => {
    const y = 24 + i * 26;
    return `<rect class="pp-chart-swatch" x="196" y="${y - 10}" width="10" height="10" fill="${cat(i)}"/><text class="pp-chart-label" x="212" y="${y}">${esc(c)} ${fmtShare((values[i] / total) * 100)}</text>`;
  }).join('');
  return frame(spec, `${slices}${center}${items}`, { height: 176 });
}

function funnelChart(spec, labels) {
  const values = spec.series[0].values;
  const rows = spec.categories.map((c, i) => {
    const top = 8 + i * 44;
    const w = (values[i] / values[0]) * 100;
    const conversion = i === 0 ? '' : `<tspan class="pp-chart-conv" dx="8">${fmtShare((values[i] / values[i - 1]) * 100)} ${esc(labels.of_previous)}</tspan>`;
    return `<text class="pp-chart-label" x="0%" y="${top + 14}">${esc(c)}</text><text class="pp-chart-value-label" x="100%" y="${top + 14}" text-anchor="end">${formatChartNumber(values[i])}${conversion}</text><rect class="pp-chart-bar" data-mark="stage" data-value="${values[i]}" x="${r2((100 - w) / 2)}%" y="${top + 20}" width="${r2(w)}%" height="16" fill="${cat(0)}"/>`;
  }).join('');
  return frame(spec, rows, { height: 8 + spec.categories.length * 44 });
}

function kpiChart(spec, labels) {
  const values = spec.series[0].values;
  const n = values.length;
  const current = values[n - 1];
  const base = spec.baseline ?? values[n - 2];
  let tone = 'neutral';
  let delta = '';
  if (base !== 0) {
    const change = ((current - base) / Math.abs(base)) * 100;
    const rounded = roundTo(change, 1);
    delta = `${rounded > 0 ? '+' : ''}${formatChartNumber(rounded)}%`;
    if (rounded !== 0) tone = (rounded > 0) === (spec.better !== 'down') ? 'positive' : 'negative';
  }
  const kpiHead = `<p class="pp-chart-kpi-body"><strong class="pp-chart-value">${formatChartNumber(current)}</strong><span class="pp-chart-unit">${esc(spec.unit)}</span>${delta ? `<span class="pp-chart-delta" data-tone="${tone}">${delta}</span>` : ''}<span class="pp-chart-compare">${esc(labels.versus)} ${formatChartNumber(base)}</span></p>`;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const yAt = (v) => r2(40 - (max === min ? 0.5 : (v - min) / (max - min)) * 32);
  const pts = values.map((v, i) => `${r2((1000 * i) / (n - 1))} ${yAt(v)}`);
  const svg = `<svg class="pp-chart-plot" x="0" y="0" width="100%" height="48" viewBox="0 0 1000 48" preserveAspectRatio="none" aria-hidden="true"><path class="pp-chart-line" d="M${pts.join(' L')}" fill="none" stroke="${cat(0)}" vector-effect="non-scaling-stroke"/></svg><circle class="pp-chart-point" data-mark="point" data-value="${current}" cx="100%" cy="${yAt(current)}" r="3" fill="${cat(0)}"/>`;
  return frame(spec, svg, { height: 48, kind: 'kpi', head: kpiHead });
}

/** Renders one chart spec to a self-contained, accessible <figure>. */
export function renderChart(spec) {
  validate(spec);
  const labels = { ...CHART_LABELS, ...(spec.labels ?? {}) };
  switch (spec.type) {
    case 'kpi': return kpiChart(spec, labels);
    case 'line': return lineChart(spec, labels, false);
    case 'area': return lineChart(spec, labels, true);
    case 'bar': return barChart(spec, labels, 'single');
    case 'histogram': return barChart(spec, labels, 'histogram');
    case 'grouped-bar': return barChart(spec, labels, 'grouped');
    case 'stacked-bar': return barChart(spec, labels, 'stacked');
    case 'donut': return donutChart(spec, labels);
    default: return funnelChart(spec, labels);
  }
}

/** Chart styles. Theme variables only: no colour, font-size or shadow literals. */
export const CHART_STYLES = `
.pp-chart{margin:0;display:grid;gap:var(--pp-space-2);min-width:0;position:relative}
.pp-chart-caption{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:var(--pp-space-1) var(--pp-space-3)}
.pp-chart-title{font-family:var(--pp-font-heading);font-size:var(--pp-type-3);font-weight:var(--pp-weight-semibold);line-height:var(--pp-lh-tight);color:var(--pp-text)}
.pp-chart-meta{font-size:var(--pp-type-1);color:var(--pp-muted)}
.pp-chart-svg{display:block;width:100%;overflow:visible}
.pp-chart-svg text{font-family:var(--pp-font-body);font-size:var(--pp-type-2);fill:var(--pp-muted);font-variant-numeric:tabular-nums}
.pp-chart-svg .pp-chart-tick{font-size:var(--pp-type-1)}
.pp-chart-svg .pp-chart-label{fill:var(--pp-text)}
.pp-chart-svg .pp-chart-value-label{fill:var(--pp-text);font-weight:var(--pp-weight-medium)}
.pp-chart-svg :is(.pp-chart-ref-label,.pp-chart-value-label){paint-order:stroke;stroke:var(--pp-surface);stroke-width:3px;stroke-linejoin:round}
.pp-chart-svg .pp-chart-conv{fill:var(--pp-muted);font-weight:var(--pp-weight-regular)}
.pp-chart-grid{stroke:var(--pp-border);stroke-opacity:.35;stroke-width:1}
.pp-chart-ref{stroke:var(--pp-text);stroke-width:1;stroke-dasharray:4 3}
.pp-chart-line{stroke-width:2;stroke-linejoin:round;stroke-linecap:round}
.pp-chart-area{fill-opacity:.16}
.pp-chart-point,.pp-chart-slice{stroke:var(--pp-surface);stroke-width:1.5}
.pp-chart-table{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}
.pp-chart-kpi-body{margin:0;display:flex;flex-wrap:wrap;align-items:baseline;gap:var(--pp-space-1) var(--pp-space-2)}
.pp-chart-value{font-family:var(--pp-font-heading);font-size:var(--pp-type-6);font-weight:var(--pp-weight-semibold);line-height:var(--pp-lh-tight);color:var(--pp-text);font-variant-numeric:tabular-nums}
.pp-chart-unit,.pp-chart-compare{font-size:var(--pp-type-2);color:var(--pp-muted)}
.pp-chart-delta{font-size:var(--pp-type-2);font-weight:var(--pp-weight-medium);padding:0 var(--pp-space-1);border-radius:var(--pp-radius-sm);font-variant-numeric:tabular-nums}
.pp-chart-delta[data-tone=positive]{color:var(--pp-status-success-fg);background:var(--pp-status-success-bg)}
.pp-chart-delta[data-tone=negative]{color:var(--pp-status-danger-fg);background:var(--pp-status-danger-bg)}
.pp-chart-delta[data-tone=neutral]{color:var(--pp-status-neutral-fg);background:var(--pp-status-neutral-bg)}
`;
