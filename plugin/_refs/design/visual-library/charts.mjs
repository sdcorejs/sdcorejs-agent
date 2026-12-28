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
export const CHART_LABELS = freeze({ target: 'Target', baseline: 'Baseline', of_previous: 'of previous', total: 'Total', versus: 'vs', points: 'pts' });

const SPEC_KEYS = freeze(['id', 'type', 'title', 'description', 'unit', 'period', 'categories', 'series', 'baseline', 'target', 'better', 'change', 'labels']);
const SERIES_LIMITS = freeze({
  kpi: [1, 1], line: [1, 6], area: [1, 3], bar: [1, 1], 'grouped-bar': [2, 6], 'stacked-bar': [2, 6], histogram: [1, 1], donut: [1, 1], funnel: [1, 1],
});
const CATEGORY_LIMITS = freeze({
  // Named bar categories stop at twelve so every name keeps its label; ordered axes thin theirs.
  kpi: [2, 24], line: [1, 24], area: [2, 24], bar: [1, 12], 'grouped-bar': [1, 12], 'stacked-bar': [1, 12], histogram: [2, 24], donut: [2, 6], funnel: [2, 8],
});
const SIGNED_TYPES = freeze(['kpi', 'line']);
const NAMED_TYPES = freeze(['bar', 'grouped-bar', 'stacked-bar', 'funnel']);

/** Groups thousands with commas and rounds half up to two decimals. */
export function formatChartNumber(value) {
  const rounded = r2(value);
  const negative = rounded < 0;
  const [int, dec] = Math.abs(rounded).toFixed(2).split('.');
  const fraction = dec.replace(/0+$/, '');
  return `${negative ? '-' : ''}${int.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${fraction ? `.${fraction}` : ''}`;
}
/** Groups thousands and keeps exactly `digits` decimals, so shares and deltas in one view share a precision. */
export function formatFixedNumber(value, digits = 1) {
  const rounded = roundTo(value, digits);
  const [int, dec] = Math.abs(rounded).toFixed(digits).split('.');
  return `${rounded < 0 ? '-' : ''}${int.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${dec ? `.${dec}` : ''}`;
}
const fmtShare = (v) => `${formatFixedNumber(v, 1)}%`;
const decimalsOf = (v) => { const text = String(roundTo(v, 2)); const dot = text.indexOf('.'); return dot < 0 ? 0 : text.length - dot - 1; };
/** Every value a chart prints keeps the precision of its most precise value (at most two decimals). */
function fmtValue(spec, value) {
  const values = [...spec.series.flatMap((x) => x.values), spec.target, spec.baseline].filter((v) => v !== undefined);
  return formatFixedNumber(value, Math.min(2, Math.max(0, ...values.map(decimalsOf))));
}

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
  // A bar or stage name gets one line of a 280px figure, so it stays within 32 characters.
  if (NAMED_TYPES.includes(type) && categories.some((c) => c.length > 32)) throw new TypeError(`${type} category names must be at most 32 characters`);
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
  if (spec.change !== undefined && (type !== 'kpi' || !['points', 'percent'].includes(spec.change))) throw new TypeError('change is points or percent, on a kpi only');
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

// Bars and areas encode magnitude from zero. A line may start near its data when every
// value is positive and the smallest is at least 40% of the largest, so a trend stays visible.
function axis(values, { zero = true, unit = '' } = {}) {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const floating = !zero && lo > 0 && lo >= hi * 0.4;
  const max = Math.max(0, hi);
  const min = floating ? lo : Math.min(0, lo);
  const step = niceStep((max - min) / 4 || 1);
  const top = step * Math.max(1, Math.ceil(max / step));
  const bottom = floating ? step * Math.floor(min / step) : min < 0 ? -step * Math.ceil(-min / step) : 0;
  const ticks = [];
  for (let v = bottom; v <= top + step / 2; v += step) ticks.push(Number(v.toPrecision(12)));
  return { top, bottom, ticks, unit };
}

const PLOT = freeze({ top: 28, height: 168, bottom: 196, chartHeight: 228, labelY: 216 });
const yOf = (scale, v) => r2(PLOT.bottom - ((v - scale.bottom) / (scale.top - scale.bottom)) * PLOT.height);
const cat = (i) => `var(--pp-chart-cat-${i + 1})`;

function frame(spec, body, { height, kind = '', head = '', width = '100%', aside = '', foot = '', refs = [] }) {
  const caption = `<figcaption class="pp-chart-caption"><span class="pp-chart-title">${esc(spec.title)}</span><span class="pp-chart-meta">${esc(spec.unit)} · ${esc(spec.period)}</span></figcaption>`;
  // The first-child <title> names the image once; aria-labelledby to it would also make it the description.
  const svg = `<svg class="pp-chart-svg" role="img" width="${width}" height="${height}"><title>${esc(spec.description)}</title>${seriesTextures(spec)}${body}</svg>`;
  const headRow = `<tr><td></td>${spec.series.map((s) => `<th scope="col">${esc(s.name)}</th>`).join('')}</tr>`;
  const rows = spec.categories.map((c, i) => `<tr><th scope="row">${esc(c)}</th>${spec.series.map((s) => `<td>${fmtValue(spec, s.values[i])}</td>`).join('')}</tr>`).join('');
  const table = `<div class="pp-chart-data"><table class="pp-chart-table"><caption>${esc(spec.title)} (${esc(spec.unit)}, ${esc(spec.period)}${refs.map((r) => `; ${esc(r.text)}`).join('')})</caption><thead>${headRow}</thead><tbody>${rows}</tbody></table></div>`;
  const plot = aside ? `<div class="pp-chart-split">${svg}${aside}</div>` : svg;
  return `<figure class="pp-chart${kind ? ` pp-chart-${kind}` : ''}" data-chart-type="${spec.type}" data-chart-id="${spec.id}">${caption}${head}${plot}${foot}${table}</figure>`;
}

// A unit such as "USD k" or "EUR m" already carries a scale; compacting again would print thousands of thousands.
const SCALED_UNIT = /(?:^|[^A-Za-z])(?:k|K|m|M|bn|thousands?|millions?|billions?)(?:$|[^A-Za-z])/;
const spec_unit_of = (scale) => scale.unit ?? '';

function formatTick(value, scale) {
  const reach = Math.max(Math.abs(scale.top), Math.abs(scale.bottom));
  if (reach < 10000 || value === 0 || SCALED_UNIT.test(spec_unit_of(scale))) return formatChartNumber(value);
  const [unit, suffix] = reach >= 1e6 ? [1e6, 'M'] : [1e3, 'k'];
  return `${formatChartNumber(value / unit)}${suffix}`;
}

// Text widths assume the widest theme glyphs (13px Verdana ticks, 14px labels) and the narrowest
// chart figure, 280px (17.5rem); 1% of that figure is 2.8px.
const TICK_PX = 8.5;
const LABEL_PX = 9;
const MIN_PX = 280;
const PX_PER_PCT = MIN_PX / 100;

// The left gutter holds the y tick labels: the longest one plus a 4px gap, never below 10%.
function tickGutter(scale) {
  const chars = Math.max(...scale.ticks.map((t) => formatTick(t, scale).length));
  return Math.max(10, Math.ceil((chars * TICK_PX + 4) / PX_PER_PCT));
}

function gridAndTicks(scale, left, right) {
  return scale.ticks.map((t) => {
    const y = yOf(scale, t);
    return `<line class="pp-chart-grid" x1="${left}%" x2="${right}%" y1="${y}" y2="${y}"/><text class="pp-chart-tick" x="0" y="${r2(y + 4)}">${formatTick(t, scale)}</text>`;
  }).join('');
}

// Text in the plot must fit the narrowest card that shows it. A label carries the smallest
// container (in rem) with room for it and CSS hides it in that container and narrower ones.
const TIERS = freeze([[0, 280], [20, 320], [22.5, 360], [25, 400], [27.5, 440], [30, 480], [35, 560], [40, 640], [45, 720]]);
const tierAttr = (rem) => (rem ? ` data-min="${rem}"` : '');
function tierFor(needPx, pct) {
  const tier = TIERS.find(([, px]) => needPx <= (pct * px) / 100);
  return tier ? tier[0] : null;
}

// A target and a baseline get a dashed and a dotted line. Labels sit beside their line where one
// fits clear of the data (line charts); otherwise an HTML key above the plot names them, so long
// names wrap instead of clipping. The data table caption states them for assistive technology.
function referencesOf(spec, scale, labels) {
  return [['target', spec.target], ['baseline', spec.baseline]].filter(([, v]) => v !== undefined)
    .map(([name, v]) => ({ name, v, y: scale ? yOf(scale, v) : 0, text: `${labels[name]} ${fmtValue(spec, v)}` }));
}
const referenceLines = (refs, left, right) => refs.map(({ name, v, y }) => `<line class="pp-chart-ref" data-mark="${name}" data-value="${v}" x1="${left}%" x2="${right}%" y1="${y}" y2="${y}"/>`).join('');
const refKey = (refs) => (refs.length ? `<ul class="pp-chart-legend pp-chart-refkey" aria-hidden="true">${refs.map((r) => `<li data-ref="${r.name}"><svg class="pp-chart-key" width="18" height="10" aria-hidden="true"><line class="pp-chart-ref" data-mark="${r.name}" x1="1" x2="17" y1="5" y2="5"/></svg><span>${esc(r.text)}</span></li>`).join('')}</ul>` : '');

// Line charts label a reference inside the plot. Try the right and left ends, then spots along
// the plot, above then below the line, and take the first one inside the plot that no series,
// other reference line or placed label crosses. A reference with no such spot goes to the key.
function lineRefLabels(spec, refs, scale, left, right, xPct) {
  const n = spec.categories.length;
  for (const r of refs) r.w = (r.text.length * LABEL_PX) / PX_PER_PCT;
  // The y span of every series between two x positions (in %), from its polyline.
  const span = (x0, x1) => {
    let lo = Infinity; let hi = -Infinity;
    for (const s of spec.series) {
      const ys = s.values.map((v) => yOf(scale, v));
      const xs = s.values.map((_, i) => xPct(i));
      const at = (x) => { if (n === 1) return ys[0]; for (let i = 0; i < n - 1; i += 1) if (x >= xs[i] && x <= xs[i + 1]) return ys[i] + ((ys[i + 1] - ys[i]) * (x - xs[i])) / (xs[i + 1] - xs[i] || 1); return x < xs[0] ? ys[0] : ys[n - 1]; };
      for (const y of [at(x0), at(x1), ...xs.map((x, i) => (x >= x0 && x <= x1 ? ys[i] : null)).filter((y) => y !== null)]) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
    }
    return [lo - 4, hi + 4];
  };
  const placed = [];
  const spots = new Map();
  for (const r of refs) {
    const free = Math.max(0, right - left - 2 - r.w);
    const xs = [['end', right - 1], ['start', left + 1], ...[0.5, 0.25, 0.75, 0.375, 0.625].map((k) => ['start', r2(left + 1 + free * k)])];
    const box = ([anchor, x, dy]) => ({ x0: anchor === 'end' ? x - r.w : x, x1: anchor === 'end' ? x : x + r.w, top: r.y + dy - 11, bottom: r.y + dy + 3 });
    const fits = (spot) => {
      const b = box(spot);
      if (b.x0 < left || b.x1 > right || b.top < 2 || b.bottom > PLOT.bottom) return false;
      const [lo, hi] = span(b.x0, b.x1);
      if (!(hi < b.top || lo > b.bottom)) return false;
      if (refs.some((o) => o !== r && o.y >= b.top - 2 && o.y <= b.bottom + 2)) return false;
      return !placed.some((p) => p.x0 < b.x1 + 1 && b.x0 < p.x1 + 1 && p.top < b.bottom + 2 && b.top < p.bottom + 2);
    };
    const spot = xs.flatMap(([anchor, x]) => [[anchor, x, -6], [anchor, x, 15]]).find(fits);
    if (spot) { placed.push(box(spot)); spots.set(r.name, spot); }
  }
  const html = refs.filter((r) => spots.has(r.name)).map((r) => {
    const [anchor, x, dy] = spots.get(r.name);
    return `<text class="pp-chart-label pp-chart-ref-label" data-ref="${r.name}" x="${x}%" y="${r2(r.y + dy)}"${anchor === 'end' ? ' text-anchor="end"' : ''}>${esc(r.text)}</text>`;
  }).join('');
  return { html, keyed: refs.filter((r) => !spots.has(r.name)) };
}

const STAGGER_PX = 16;
const nameNeed = (categories) => Math.max(...categories.map((c) => c.length)) * TICK_PX + 6;

// Ordered axes (time, bins) keep every e-th label, where e grows as the card narrows, so the labels
// a card shows never touch. Each narrower tier's step is a multiple of the next wider one's.
function orderedLabels(categories, xAt, pct) {
  const n = categories.length;
  const need = nameNeed(categories);
  const steps = [];
  let step = Math.ceil(n / 12);
  for (let t = TIERS.length - 1; t >= 0; t -= 1) {
    step *= Math.ceil(Math.max(1, Math.ceil((need * n * 100) / (pct * TIERS[t][1]))) / step);
    steps[t] = step;
  }
  return categories.map((c, i) => {
    const t = steps.findIndex((s) => i % s === 0);
    return t < 0 ? '' : `<text class="pp-chart-tick" x="${xAt(i)}%" y="${PLOT.labelY}" text-anchor="middle"${tierAttr(TIERS[t][0])}>${esc(c)}</text>`;
  }).join('');
}

// Named categories keep every label. Where names do not fit side by side, odd names drop a row:
// in cards up to the tier where one row fits (data-stagger), or in every card. Callers turn the
// chart on its side when names do not fit two rows in the narrowest card (fitsTwoRows).
const fitsTwoRows = (categories, band) => nameNeed(categories) <= (2 * band * MIN_PX) / 100;
function namedLabels(categories, xAt, band) {
  const one = categories.length < 2 ? 0 : tierFor(nameNeed(categories), band);
  const labels = categories.map((c, i) => {
    const low = i % 2 === 1 && one !== 0;
    const y = PLOT.labelY + (low && one === null ? STAGGER_PX : 0);
    return `<text class="pp-chart-tick" x="${xAt(i)}%" y="${y}" text-anchor="middle"${low && one !== null ? ` data-stagger="${one}"` : ''}>${esc(c)}</text>`;
  }).join('');
  return { labels, extra: one === 0 ? 0 : STAGGER_PX };
}

// A sighted-only colour key; the data table names every series for assistive technology.
// Keep the legend and both orientations readable when series colours collapse.
// Pure vertical strokes can miss narrow bars entirely between tile repeats.
const hatches = ['M0 6L6 0', 'M0 0L6 6', 'M0 3H6', 'M0 1.5H6M0 4.5H6', 'M0 0L6 6M0 6L6 0'];
const seriesPaint = (spec, j) => spec.type === 'grouped-bar' && j > 0 ? `url(#${spec.id}-p${j + 1})` : cat(j);
function seriesTextures(spec) {
  if (spec.type !== 'grouped-bar') return '';
  return `<defs>${spec.series.slice(1).map((_, i) =>
    `<pattern id="${spec.id}-p${i + 2}" patternUnits="userSpaceOnUse" width="6" height="6"><rect width="6" height="6" fill="${cat(i + 1)}"/><path class="pp-chart-hatch" d="${hatches[i]}"/></pattern>`
  ).join('')}</defs>`;
}

const keyList = (items, cls, attrs = '', paint = cat) => `<ul class="pp-chart-legend ${cls}"${attrs} aria-hidden="true">${items.map(([k, text]) => `<li><svg class="pp-chart-key" width="10" height="10" aria-hidden="true"><rect width="10" height="10" fill="${paint(k)}"/></svg><span>${esc(text)}</span></li>`).join('')}</ul>`;

// ---------------------------------------------------------------- chart types

function lineChart(spec, labels, filled) {
  const n = spec.categories.length;
  const refValues = [spec.target, spec.baseline].filter((v) => v !== undefined);
  const scale = axis([...spec.series.flatMap((s) => s.values), ...refValues], { zero: filled, unit: spec.unit });
  const left = tickGutter(scale);
  // Up to four series are named at their line ends in a right gutter, in cards wide enough for the
  // longest name or value; narrower cards, longer names and more series use the HTML key.
  const endChars = Math.max(...spec.series.map((s) => Math.max(s.name.length, fmtValue(spec, s.values[n - 1]).length)));
  const endTier = spec.series.length <= 4 ? tierFor(endChars * LABEL_PX + 4, 18) : null;
  const endsInPlot = endTier !== null;
  const right = endsInPlot ? 80 : 96;
  const width = right - left;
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
  // Each end label is two lines (name, value); stack them a full block apart and
  // pull the stack up when it would run past the plot bottom.
  const block = 40;
  const ys = [];
  ends.forEach((e, i) => { ys.push(Math.max(e.y + 4, i ? ys[i - 1] + block : -Infinity)); });
  for (let i = ys.length - 1; i >= 0; i -= 1) {
    const cap = i === ys.length - 1 ? PLOT.bottom - 13 : ys[i + 1] - block;
    if (ys[i] > cap) ys[i] = cap;
  }
  const endLabels = endsInPlot ? ends.map((e, i) => {
    const y = r2(Math.max(ys[i], 12));
    return `<text class="pp-chart-label pp-chart-series pp-chart-end" x="${right + 2}%" y="${y}"${tierAttr(endTier)}>${esc(e.s.name)}</text><text class="pp-chart-value-label pp-chart-end" x="${right + 2}%" dx="0" y="${r2(y + 19)}"${tierAttr(endTier)}>${fmtValue(spec, e.s.values[n - 1])}</text>`;
  }).join('') : '';
  const refs = referencesOf(spec, scale, labels);
  const refLabels = lineRefLabels(spec, refs, scale, left, right, xPct);
  const body = `${gridAndTicks(scale, left, right)}${referenceLines(refs, left, right)}${inner}${points}${refLabels.html}${endLabels}${orderedLabels(spec.categories, xPct, width)}`;
  const items = spec.series.map((x, k) => [k, `${x.name} ${fmtValue(spec, x.values[n - 1])}`]);
  const key = endsInPlot ? (endTier ? keyList(items, 'pp-chart-endkey', ` data-upto="${endTier}"`) : '') : keyList(items, 'pp-chart-serieskey');
  return frame(spec, body, { height: PLOT.chartHeight, head: refKey(refLabels.keyed), foot: key, refs });
}

// A rendered value label, halo included, rises up to 16px above its baseline in the largest theme
// type and drops 3px below; it is kept clear of every reference line.
// It sits above its bar unless a reference line runs between the label and the bar top; then it
// moves inside the bar, below every line it would touch, so a value under its target never reads
// as past it. Only a bar too short for that lifts the label above the lines.
const LABEL_RISE = 16;
function valueY(top, refYs, barHeight) {
  const crosses = (y, low = y + 5) => refYs.filter((ry) => ry >= y - LABEL_RISE - 1 && ry <= low);
  if (!crosses(top - 6, top).length) return r2(Math.max(top - 6, 11));
  let inside = top + LABEL_RISE + 2;
  for (let hit = crosses(inside); hit.length; hit = crosses(inside)) inside = Math.max(...hit) + LABEL_RISE + 2;
  if (inside + 3 <= top + barHeight - 1) return r2(inside);
  let above = top - 6;
  for (let hit = crosses(above); hit.length; hit = crosses(above)) above = Math.min(...hit) - 6;
  return r2(Math.max(above, 11));
}

function barChart(spec, labels, mode) {
  const n = spec.categories.length;
  const k = spec.series.length;
  const totals = spec.categories.map((_, i) => spec.series.reduce((sum, s) => sum + s.values[i], 0));
  const scale = axis([...(mode === 'stacked' ? totals : spec.series.flatMap((s) => s.values)), ...[spec.target, spec.baseline].filter((v) => v !== undefined)], { unit: spec.unit });
  const left = tickGutter(scale);
  const right = 96;
  const width = right - left;
  const band = width / n;
  // Histograms of up to eight bins keep every bin label, like named categories.
  const named = mode !== 'histogram' || n <= 8;
  if (mode !== 'histogram' && !fitsTwoRows(spec.categories, band)) return sideBarChart(spec, labels, mode, totals);
  const zero = yOf(scale, 0);
  const refs = referencesOf(spec, scale, labels);
  const refYs = refs.map((r) => r.y);
  const heightOf = (v) => r2((v / (scale.top - scale.bottom)) * PLOT.height);
  // Value labels show only in cards wide enough for the longest one over its band.
  const printed = mode === 'stacked' ? totals : spec.series.flatMap((s) => s.values);
  const valueNeed = Math.max(...printed.map((v) => fmtValue(spec, v).length)) * LABEL_PX + 4;
  const valueTier = tierFor(valueNeed, mode === 'grouped' ? (band * 0.8) / k : band);
  const valueLabel = (x, top, v) => (valueTier === null ? '' : `<text class="pp-chart-value-label" x="${r2(x)}%" y="${valueY(top, refYs, zero - top)}" text-anchor="middle"${tierAttr(valueTier)}>${fmtValue(spec, v)}</text>`);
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
        marks.push(`<rect class="pp-chart-bar" data-mark="segment" data-series="${j + 1}" data-value="${s.values[i]}" x="${r2(x0 + band * 0.2)}%" y="${y}" width="${r2(w)}%" height="${h}" fill="${seriesPaint(spec, j)}"/>`);
      });
      marks.push(valueLabel(x0 + band / 2, zero - heightOf(totals[i]), totals[i]));
    } else if (mode === 'grouped') {
      const inner = (band * 0.8) / k;
      spec.series.forEach((s, j) => {
        const h = heightOf(s.values[i]);
        const x = x0 + band * 0.1 + inner * j;
        marks.push(`<rect class="pp-chart-bar" data-mark="bar" data-series="${j + 1}" data-value="${s.values[i]}" x="${r2(x + inner * 0.08)}%" y="${r2(zero - h)}" width="${r2(inner * 0.84)}%" height="${h}" fill="${seriesPaint(spec, j)}"/>`);
        if (n * k <= 8) marks.push(valueLabel(x + inner / 2, zero - h, s.values[i]));
      });
    } else {
      const ratio = mode === 'histogram' ? 0.96 : 0.6;
      const v = spec.series[0].values[i];
      const h = heightOf(v);
      marks.push(`<rect class="pp-chart-bar" data-mark="bar" data-value="${v}" x="${r2(x0 + (band * (1 - ratio)) / 2)}%" y="${r2(zero - h)}" width="${r2(band * ratio)}%" height="${h}" fill="${cat(0)}"/>`);
      marks.push(valueLabel(x0 + band / 2, zero - h, v));
    }
  });
  // Series names sit in an HTML key above the plot, where long names wrap instead of meeting totals.
  const head = k > 1 ? keyList(spec.series.map((s, j) => [j, s.name]), 'pp-chart-serieskey', '', (j) => seriesPaint(spec, j)) : '';
  const xAt = (i) => r2(left + band * i + band / 2);
  const axisLabels = named && fitsTwoRows(spec.categories, band) ? namedLabels(spec.categories, xAt, band) : { labels: orderedLabels(spec.categories, xAt, width), extra: 0 };
  const body = `${gridAndTicks(scale, left, right)}${marks.join('')}${referenceLines(refs, left, right)}${axisLabels.labels}`;
  return frame(spec, body, { height: PLOT.chartHeight + axisLabels.extra, head: `${head}${refKey(refs)}`, refs });
}

// Names too long for their band turn the chart on its side: each category gets a row with its name
// on its own line, then its bar or bars, each value at its bar end. A reference is a vertical line,
// named in the key. Bars stop where the longest value still fits beside them in a 280px figure.
const SIDE_NAME = 18;
function sideBarChart(spec, labels, mode, totals) {
  const k = spec.series.length;
  const scale = axis([...(mode === 'stacked' ? totals : spec.series.flatMap((s) => s.values)), ...[spec.target, spec.baseline].filter((v) => v !== undefined)], { unit: spec.unit });
  const printed = mode === 'stacked' ? totals : spec.series.flatMap((s) => s.values);
  const end = 100 - Math.ceil((Math.max(...printed.map((v) => fmtValue(spec, v).length)) * LABEL_PX + 8) / PX_PER_PCT);
  const xOf = (v) => r2((v / scale.top) * end);
  const thick = mode === 'grouped' ? 14 : 16;
  const bars = mode === 'grouped' ? k * (thick + 2) - 2 : thick;
  const row = SIDE_NAME + 4 + bars + 12;
  const value = (v, y) => `<text class="pp-chart-value-label" x="${xOf(v)}%" dx="4" y="${y + thick - 3}">${fmtValue(spec, v)}</text>`;
  const rows = spec.categories.map((c, i) => {
    const top = 4 + i * row;
    const y = top + SIDE_NAME + 4;
    const name = `<text class="pp-chart-tick pp-chart-name" x="0" y="${top + 13}">${esc(c)}</text>`;
    if (mode === 'stacked') {
      let acc = 0;
      const segments = spec.series.map((s, j) => {
        const x = xOf(acc);
        acc += s.values[i];
        return `<rect class="pp-chart-bar" data-mark="segment" data-series="${j + 1}" data-value="${s.values[i]}" x="${x}%" y="${y}" width="${r2(xOf(acc) - x)}%" height="${thick}" fill="${seriesPaint(spec, j)}"/>`;
      }).join('');
      return `${name}${segments}${value(totals[i], y)}`;
    }
    return name + spec.series.map((s, j) => {
      const by = y + j * (thick + 2);
      const series = k > 1 ? ` data-series="${j + 1}"` : '';
      return `<rect class="pp-chart-bar" data-mark="bar"${series} data-value="${s.values[i]}" x="0" y="${by}" width="${xOf(s.values[i])}%" height="${thick}" fill="${seriesPaint(spec, j)}"/>${value(s.values[i], by)}`;
    }).join('');
  }).join('');
  const height = 4 + spec.categories.length * row;
  const refs = referencesOf(spec, null, labels);
  const lines = refs.map((r) => `<line class="pp-chart-ref" data-mark="${r.name}" data-value="${r.v}" x1="${xOf(r.v)}%" x2="${xOf(r.v)}%" y1="0" y2="${height}"/>`).join('');
  const head = `${k > 1 ? keyList(spec.series.map((s, j) => [j, s.name]), 'pp-chart-serieskey', '', (j) => seriesPaint(spec, j)) : ''}${refKey(refs)}`;
  return frame(spec, `${rows}${lines}`, { height, kind: 'side', head, refs });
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
  const center = `<text class="pp-chart-value-label pp-chart-center" x="${cx}" y="${cy}" text-anchor="middle">${fmtValue(spec, total)}</text><text class="pp-chart-tick" x="${cx}" y="${cy + 18}" text-anchor="middle">${esc(labels.total)}</text>`;
  const items = spec.categories.map((c, i) => `<li><svg class="pp-chart-key" width="10" height="10" aria-hidden="true"><rect width="10" height="10" fill="${cat(i)}"/></svg><span>${esc(c)} ${fmtShare(total === 0 ? 0 : (values[i] / total) * 100)}</span></li>`).join('');
  return frame(spec, `${slices}${center}`, { height: 176, width: 176, aside: `<ul class="pp-chart-legend">${items}</ul>` });
}

// A funnel row: the stage name on its own line, the bar, then the stage value and the conversion
// from the previous stage.
const FUNNEL_ROW = 58;
function funnelChart(spec, labels) {
  const values = spec.series[0].values;
  const rows = spec.categories.map((c, i) => {
    const top = 8 + i * FUNNEL_ROW;
    const w = (values[i] / values[0]) * 100;
    const conversion = i === 0 || values[i - 1] === 0 ? '' : `<text class="pp-chart-label pp-chart-conv" x="100%" y="${top + 52}" text-anchor="end">${fmtShare((values[i] / values[i - 1]) * 100)} ${esc(labels.of_previous)}</text>`;
    return `<text class="pp-chart-label" x="0%" y="${top + 14}">${esc(c)}</text><rect class="pp-chart-bar" data-mark="stage" data-value="${values[i]}" x="${r2((100 - w) / 2)}%" y="${top + 20}" width="${r2(w)}%" height="16" fill="${cat(0)}"/><text class="pp-chart-value-label" x="0%" y="${top + 52}">${fmtValue(spec, values[i])}</text>${conversion}`;
  }).join('');
  return frame(spec, rows, { height: 8 + spec.categories.length * FUNNEL_ROW });
}

function kpiChart(spec, labels) {
  const values = spec.series[0].values;
  const n = values.length;
  const current = values[n - 1];
  const base = spec.baseline ?? values[n - 2];
  let tone = 'neutral';
  let delta = '';
  // A metric already measured in percent changes by points, not by a relative percentage.
  // A score (NPS, an index) can also change by points: `change: 'points'`; `change: 'percent'` forces a relative change.
  const percentUnit = spec.change ? spec.change === 'points' : spec.unit.trim() === '%';
  if (percentUnit || base !== 0) {
    // The finer of the two printed values sets the delta precision, so [2.7, 2.84] reads +0.14.
    const digits = percentUnit ? Math.max(1, Math.min(2, Math.max(...[current, base].map(decimalsOf)))) : 1;
    const rounded = roundTo(percentUnit ? current - base : ((current - base) / Math.abs(base)) * 100, digits);
    delta = `${rounded > 0 ? '+' : ''}${formatFixedNumber(rounded, digits)}${percentUnit ? ` ${esc(labels.points)}` : '%'}`;
    if (rounded !== 0) tone = (rounded > 0) === (spec.better !== 'down') ? 'positive' : 'negative';
  }
  const kpiHead = `<p class="pp-chart-kpi-body"><strong class="pp-chart-value">${fmtValue(spec, current)}</strong><span class="pp-chart-unit">${esc(spec.unit)}</span>${delta ? `<span class="pp-chart-delta" data-tone="${tone}">${delta}</span>` : ''}<span class="pp-chart-compare">${esc(labels.versus)} ${fmtValue(spec, base)}</span></p>`;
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
.pp-chart{margin:0;display:grid;gap:var(--pp-space-2);min-width:0;position:relative;overflow:clip;overflow-clip-margin:var(--pp-space-2);container:pp-chart/inline-size}
.pp-chart-legend.pp-chart-endkey{display:none}
${TIERS.slice(1).map(([rem]) => `@container pp-chart (max-width:${rem}rem){.pp-chart-svg [data-min="${rem}"]{display:none}.pp-chart-svg [data-stagger="${rem}"]{transform:translateY(${STAGGER_PX}px)}.pp-chart-legend.pp-chart-endkey[data-upto="${rem}"]{display:grid}}`).join('\n')}
.pp-chart-caption{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:baseline;gap:var(--pp-space-1) var(--pp-space-3)}
.pp-chart-title{font-family:var(--pp-font-heading);font-size:var(--pp-type-3);font-weight:var(--pp-weight-semibold);line-height:var(--pp-lh-tight);color:var(--pp-text)}
.pp-chart-meta{font-size:var(--pp-type-1);color:var(--pp-muted)}
.pp-chart-svg{display:block;width:100%;overflow:visible}
.pp-chart-split{display:flex;flex-wrap:wrap;align-items:center;gap:var(--pp-space-3) var(--pp-space-5)}
.pp-chart-split>.pp-chart-svg{width:auto;flex:none}
.pp-chart-legend{margin:0;padding:0;list-style:none;display:grid;gap:var(--pp-space-2);flex:1 1 10rem;min-width:0;font-size:var(--pp-type-2);color:var(--pp-text);font-variant-numeric:tabular-nums}
.pp-chart-legend li{display:flex;align-items:center;gap:var(--pp-space-2);min-width:0;overflow-wrap:anywhere}
.pp-chart-legend:is(.pp-chart-serieskey,.pp-chart-refkey){display:flex;flex-wrap:wrap;gap:var(--pp-space-1) var(--pp-space-3)}
.pp-chart-key{flex:none}
.pp-chart-svg text{font-family:var(--pp-font-body);font-size:var(--pp-type-2);fill:var(--pp-muted);font-variant-numeric:tabular-nums}
.pp-chart-svg .pp-chart-tick{font-size:var(--pp-type-1)}
.pp-chart-svg .pp-chart-label{fill:var(--pp-text)}
.pp-chart-svg .pp-chart-value-label{fill:var(--pp-text);font-weight:var(--pp-weight-medium)}
.pp-chart-svg :is(.pp-chart-ref-label,.pp-chart-value-label){paint-order:stroke;stroke:var(--pp-surface);stroke-width:3px;stroke-linejoin:round}
.pp-chart-svg .pp-chart-conv{fill:var(--pp-muted);font-weight:var(--pp-weight-regular)}
.pp-chart-grid{stroke:var(--pp-border);stroke-opacity:.35;stroke-width:1}
.pp-chart-ref{stroke:var(--pp-text);stroke-width:1;stroke-dasharray:4 3}
.pp-chart-ref[data-mark=baseline]{stroke-dasharray:1 3;stroke-linecap:round;stroke-width:1.5}
.pp-chart-line{stroke-width:2;stroke-linejoin:round;stroke-linecap:round}
.pp-chart-area{fill-opacity:.16}
.pp-chart-point,.pp-chart-slice{stroke:var(--pp-surface);stroke-width:1.5}
.pp-chart-data{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}.pp-chart-table td{text-align:end;font-variant-numeric:tabular-nums}
.pp-chart-kpi-body{margin:0;display:flex;flex-wrap:wrap;align-items:baseline;gap:var(--pp-space-1) var(--pp-space-2)}
.pp-chart-value{font-family:var(--pp-font-heading);font-size:var(--pp-type-6);font-weight:var(--pp-weight-semibold);line-height:var(--pp-lh-tight);color:var(--pp-text);font-variant-numeric:tabular-nums}
.pp-chart-unit,.pp-chart-compare{font-size:var(--pp-type-2);color:var(--pp-muted)}
.pp-chart-delta{font-size:var(--pp-type-2);font-weight:var(--pp-weight-medium);padding:0 var(--pp-space-1);border-radius:var(--pp-radius-sm);font-variant-numeric:tabular-nums}
.pp-chart-delta[data-tone=positive]{color:var(--pp-status-success-fg);background:var(--pp-status-success-bg)}
.pp-chart-delta[data-tone=negative]{color:var(--pp-status-danger-fg);background:var(--pp-status-danger-bg)}
.pp-chart-delta[data-tone=neutral]{color:var(--pp-status-neutral-fg);background:var(--pp-status-neutral-bg)}
/* Forced colours: every chart word uses the system text colour, whatever its class sets; only haloed labels keep a Canvas halo. */
.pp-chart-hatch{fill:none;stroke:var(--pp-surface);stroke-width:1.5}
@media (forced-colors:active){.pp-chart-hatch{stroke:Canvas}.pp-chart-svg text{fill:CanvasText!important}.pp-chart-svg :is(.pp-chart-ref-label,.pp-chart-value-label){stroke:Canvas!important}.pp-chart-grid,.pp-chart-ref,.pp-chart-ref-key line{stroke:CanvasText}}
`;
