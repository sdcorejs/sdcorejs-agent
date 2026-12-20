/**
 * Dashboard blocks (architecture PC-002, PC-011). Each dashboard follows
 * read -> detect -> act: KPIs and charts to read, an attention list to detect
 * what needs work, and next actions plus a drill-down table to act.
 *
 * Renderers are pure: no clock, randomness or I/O. Every text value is escaped,
 * every id comes from `ctx.ids` with a suffix of at most 15 characters, an
 * absent slot drops its element and a missing label drops the element that
 * needs it. Charts come only from `renderChart`.
 *
 * Authored content never vanishes silently. Content a block cannot show (a
 * chart, KPI, table, period, attention item, filter or action that a helper
 * rejects or that exceeds a helper limit) throws a TypeError when `ctx.strict`
 * is true, so handoff checks name the region; a preview shows a visible
 * `pp-dash-invalid` note in its place instead. An unknown button kind falls
 * back to `secondary` and extra primary buttons become secondary.
 *
 * Base states other than data are drawn by the region wrapper; the persistent
 * header and filters regions render for every base state, and the header shows
 * freshness only with data. A header action marked `restricted: true` needs the
 * role the screen checks, so permission-denied leaves it out of the markup.
 */
import { escapeText, button, badge, sectionHeader, filterBar, dateRange, pagination, dataTable, kpiTile } from './render-shared.mjs';
import { renderChart } from './charts.mjs';

const e = escapeText;
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v, max = Infinity) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const list = (v) => (Array.isArray(v) ? v : []);
const DATETIME = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?Z?)?$/;
const BUTTON_KINDS = Object.freeze(['primary', 'secondary', 'ghost', 'danger']);
const LIMITS = Object.freeze({ label: 200, button: 120, aria: 200, tag: 80, chip: 60, chips: 8, actions: 3, kpis: 6, points: 4, rail: 3 });
const SEVERITY_TONES = Object.freeze({ critical: 'danger', warning: 'warning', watch: 'info' });
const SEVERITY_ORDER = Object.freeze(['critical', 'warning', 'watch']);
/** An attention item needs a known severity; any other value, including prototype keys, is invalid. */
const knownSeverity = (item) => typeof item.severity === 'string' && Object.hasOwn(SEVERITY_TONES, item.severity);

/** Reads a label (at most 200 characters, like render-shared) and fills its `{name}` variables; a missing label returns null. */
function label(labels, key, vars = {}) {
  const value = isObject(labels) ? labels[key] : undefined;
  if (!isText(value, LIMITS.label)) return null;
  return value.replace(/\{([a-z]+)\}/g, (m, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : m));
}

/**
 * Content the block cannot show: strict rendering throws; a preview gets a visible note in its
 * place (a <span> when the note sits inside running text).
 */
function invalid(ctx, message, { inline = false } = {}) {
  if (ctx?.strict === true) throw new TypeError(message);
  const intro = label(ctx?.labels, 'invalid_content');
  const el = inline ? 'span' : 'p';
  return `<${el} class="pp-dash-invalid" role="note">${intro ? `${e(intro)} ` : ''}<span>${e(message)}</span></${el}>`;
}

/** Runs a helper that validates its input; rejected content goes through `invalid`. */
function attempt(ctx, what, render) {
  try {
    return render();
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    return invalid(ctx, `${what}: ${error.message}`);
  }
}

const tag = (text, tone) => (isText(text, LIMITS.tag) ? badge(text, tone) : '');

/**
 * A nested text field that the design validator does not type-check. Absent or empty text is
 * omitted; any other non-text value goes through `invalid` instead of vanishing.
 */
function textField(ctx, value, what, render, { inline = false } = {}) {
  if (value === undefined || value === null || value === '') return '';
  return isText(value) ? render(e(value)) : invalid(ctx, `${what} needs text`, { inline });
}

/** A <time> element when the value carries an ISO date, plain text otherwise; a value without text is reported. */
function time(ctx, value, what) {
  if (value === undefined) return '';
  if (!isObject(value) || !isText(value.text)) return invalid(ctx, `${what} needs a text`, { inline: true });
  return isText(value.date) && DATETIME.test(value.date) ? `<time datetime="${e(value.date)}">${e(value.text)}</time>` : `<span>${e(value.text)}</span>`;
}

/**
 * Actions within the helper limits: a known kind or secondary, one primary at most. An action
 * without a fitting label, or beyond the limit, is reported through `invalid`.
 */
function normaliseActions(ctx, actions, { limit = LIMITS.actions, what = 'Action' } = {}) {
  const valid = [];
  const notes = [];
  let primary = false;
  list(actions).forEach((a, i) => {
    const name = list(actions).length > 1 ? `${what} ${i + 1}` : what;
    if (!isObject(a) || !isText(a.label, LIMITS.button)) notes.push(invalid(ctx, `${name} needs a label of at most ${LIMITS.button} characters`));
    else if (valid.length >= limit) notes.push(invalid(ctx, `${name}: at most ${limit} actions fit here`));
    else {
      let kind = BUTTON_KINDS.includes(a.kind) ? a.kind : 'secondary';
      if (kind === 'primary') { kind = primary ? 'secondary' : 'primary'; primary = true; }
      valid.push({ label: a.label, kind, restricted: a.restricted === true });
    }
  });
  return { valid, notes: notes.join('') };
}
function actionButtons(ctx, actions, { what, ...options } = {}) {
  const { valid, notes } = normaliseActions(ctx, actions, { what });
  return `${valid.map((a) => button(a.label, { kind: a.kind, ...options })).join('')}${notes}`;
}

function header(block, slots, ctx) {
  const { labels } = ctx;
  const withData = (ctx.state ?? 'data') === 'data';
  const scope = isText(slots.scope) ? `<p class="pp-dash-scope">${e(slots.scope)}</p>` : '';
  const title = isText(slots.title) ? `<h1 class="pp-dash-title" id="${ctx.ids('title')}">${e(slots.title)}</h1>` : '';
  const summary = isText(slots.summary) ? `<p class="pp-dash-summary">${e(slots.summary)}</p>` : '';
  const fresh = withData && isObject(slots.freshness) ? slots.freshness : null;
  const side = [];
  if (fresh) {
    const updated = label(labels, 'updated');
    const current = time(ctx, fresh.updated, 'Last update');
    const cadence = textField(ctx, fresh.cadence, 'Refresh cadence', (text) => `<span class="pp-dash-cadence">${text}</span>`, { inline: true });
    if (current) side.push(`<p class="pp-dash-freshness" data-unless-modifier="stale">${updated ? `<span class="pp-dash-freshness-label">${e(updated)}</span> ` : ''}${current}${cadence}</p>`);
    const staleBadge = tag(label(labels, 'stale_badge'), 'warning');
    const last = time(ctx, fresh.last_success, 'Last successful update') || current;
    if (last) side.push(`<p class="pp-dash-freshness" data-when-modifier="stale">${staleBadge ? `${staleBadge} ` : ''}${updated ? `<span class="pp-dash-freshness-label">${e(updated)}</span> ` : ''}${last}</p>`);
  }
  const denied = ctx.state === 'permission-denied';
  const permitted = denied ? list(slots.actions).filter((a) => !(isObject(a) && a.restricted === true)) : slots.actions;
  const actions = actionButtons(ctx, permitted, { what: 'Header action', disabled: ctx.state === 'loading' });
  if (actions) side.push(`<div class="pp-section-actions">${actions}</div>`);
  let banner = '';
  const staleText = fresh ? textField(ctx, fresh.stale, 'Stale explanation', (text) => text) : '';
  if (staleText.startsWith('<p class="pp-dash-invalid"')) side.push(staleText);
  else if (staleText) {
    const heading = label(labels, 'stale_title');
    const refresh = label(labels, 'refresh');
    banner = `<div class="pp-dash-stale" data-when-modifier="stale"><div class="pp-dash-stale-text">${heading ? `<p class="pp-dash-stale-title">${e(heading)}</p>` : ''}<p>${staleText}</p></div>${isText(refresh, LIMITS.button) ? button(refresh, { kind: 'secondary', disabled: ctx.state === 'loading' }) : ''}</div>`;
  }
  if (!scope && !title && !summary && !side.length && !banner) return '';
  return `<div class="pp-dash-header"><div class="pp-dash-header-text">${scope}${title}${summary}</div>${side.length ? `<div class="pp-dash-header-side">${side.join('')}</div>` : ''}${banner}</div>`;
}

function filters(block, slots, ctx) {
  const { labels } = ctx;
  const parts = [];
  const notes = [];
  const compare = isText(slots.compare) ? `<span class="pp-dash-compare">${e(slots.compare)}</span>` : '';
  const period = isObject(slots.period) ? slots.period : null;
  const range = period ? attempt(ctx, 'Period', () => dateRange({ from: period.from, to: period.to }, labels)) : '';
  if (range) {
    const name = label(labels, 'period');
    const labelId = ctx.ids('period');
    parts.push(`<div class="pp-dash-period" role="group"${name ? ` aria-labelledby="${labelId}"` : ''}>${name ? `<span class="pp-dash-period-label" id="${labelId}">${e(name)}</span>` : ''}${range}${compare}</div>`);
  } else if (compare) {
    parts.push(`<div class="pp-dash-period">${compare}</div>`);
  }
  const chips = [];
  list(slots.filters).forEach((f, i) => {
    if (!isObject(f) || !isText(f.label, LIMITS.chip)) notes.push(invalid(ctx, `Filter ${i + 1} needs a label of at most ${LIMITS.chip} characters`));
    else if (chips.length >= LIMITS.chips) notes.push(invalid(ctx, `Filter ${i + 1}: at most ${LIMITS.chips} filters fit in the bar`));
    else chips.push({ label: f.label, active: f.active === true });
  });
  const search = isObject(slots.search) ? { value: typeof slots.search.value === 'string' ? slots.search.value : '' } : undefined;
  const { valid, notes: actionNotes } = normaliseActions(ctx, slots.actions, { what: 'Filter action' });
  const actions = valid.map((a) => button(a.label, { kind: a.kind, disabled: ctx.state === 'loading' })).join('');
  if (chips.length || search || actions) {
    // filterBar appends "-search" to its id, and "filters-" already uses 8 of the 15 suffix
    // characters, so the bar takes the bare region prefix: "<scope>-filters--search".
    parts.push(attempt(ctx, 'Filter bar', () => filterBar({ disabled: ctx.state === 'loading', ...(search ? { id: ctx.ids(''), search } : {}), filters: chips, ...(actions ? { actions } : {}) }, labels)));
  }
  parts.push(...notes, actionNotes);
  const body = parts.join('');
  return body ? `<div class="pp-dash-filters">${body}</div>` : '';
}

function kpis(block, slots, ctx) {
  const tiles = list(slots.kpis).map((spec, i) => {
    if (!isObject(spec)) return invalid(ctx, `KPI ${i + 1} needs a KPI spec`);
    if (i >= LIMITS.kpis) return invalid(ctx, `KPI ${i + 1}: at most ${LIMITS.kpis} KPIs fit in the row`);
    return attempt(ctx, `KPI ${i + 1}`, () => kpiTile({ ...spec, type: 'kpi', id: ctx.ids(`k${i + 1}`) }));
  });
  if (!tiles.length) return '';
  const heading = isText(slots.title) ? slots.title : label(ctx.labels, 'key_metrics');
  return `<div class="pp-dash-kpis">${heading ? `<h2 class="pp-sr-only" id="${ctx.ids('h')}">${e(heading)}</h2>` : ''}<div class="pp-dash-kpi-grid" data-count="${tiles.length}">${tiles.join('')}</div></div>`;
}

/** A chart card: one visible h2 names the card; the figure keeps unit and period and its SVG is named by the description. */
function chartCard(block, slots, ctx) {
  if (slots.chart === undefined) return '';
  const spec = isObject(slots.chart) ? slots.chart : null;
  const head = spec ? attempt(ctx, 'Chart title', () => sectionHeader({ title: spec.title, level: 2, id: ctx.ids('h') })) : '';
  const chart = spec ? attempt(ctx, 'Chart', () => renderChart({ ...spec, id: ctx.ids('c') })) : invalid(ctx, 'Chart needs a chart spec');
  const note = isText(slots.note) ? `<p class="pp-dash-note">${e(slots.note)}</p>` : '';
  return `<div class="pp-dash-card pp-dash-chart-card">${head}${chart}${note}</div>`;
}

function attentionItem(item, number, ctx, selectable, extra) {
  const { labels } = ctx;
  const tone = SEVERITY_TONES[item.severity];
  const severity = tag(label(labels, `severity_${item.severity}`), tone);
  const selectName = selectable ? label(labels, 'select_row', { record: item.title }) : null;
  const select = selectName
    ? `<label class="pp-select-hit pp-dash-attention-select" data-when-modifier="bulk-select"><input type="checkbox" aria-label="${e(selectName)}"${item.selected === true ? ' checked' : ''}></label>`
    : '';
  const ref = textField(ctx, item.ref, `Attention item ${number} reference`, (text) => `<span class="pp-dash-ref">${text}</span>`, { inline: true });
  const meta = (Array.isArray(item.meta) || item.meta === undefined ? list(item.meta) : [item.meta])
    .map((m, i) => textField(ctx, m, `Attention item ${number} detail ${i + 1}`, (text) => `<span>${text}</span>`, { inline: true })).join('');
  const reason = textField(ctx, item.reason, `Attention item ${number} reason`, (text) => `<p class="pp-dash-attention-reason">${text}</p>`);
  const { valid: [action], notes } = item.action === undefined
    ? { valid: [], notes: '' }
    : normaliseActions(ctx, [item.action], { limit: 1, what: `Attention item ${number} action` });
  const aria = action ? label(labels, 'row_action', { action: action.label, record: item.title }) : null;
  const next = action ? `<div class="pp-dash-attention-action">${button(action.label, { kind: action.kind, ...(isText(aria, LIMITS.aria) ? { aria_label: aria } : {}) })}</div>` : '';
  const foot = ref || meta || next || notes ? `<div class="pp-dash-attention-foot">${ref || meta ? `<p class="pp-dash-attention-meta">${ref}${meta}</p>` : ''}${next}${notes}</div>` : '';
  return `<li class="pp-dash-attention-item" data-severity="${e(item.severity)}"${extra ? ' data-rail="extra"' : ''}>${select}<div class="pp-dash-attention-body"><p class="pp-dash-attention-title">${severity}<span>${e(item.title)}</span></p>${reason}${foot}</div></li>`;
}

function attention(block, slots, ctx) {
  const { labels } = ctx;
  const entries = list(slots.items).map((item, i) => {
    if (!isObject(item) || !isText(item.title, LIMITS.label)) return { note: invalid(ctx, `Attention item ${i + 1} needs a title of at most ${LIMITS.label} characters`) };
    if (!knownSeverity(item)) return { note: invalid(ctx, `Attention item ${i + 1} needs a severity of ${SEVERITY_ORDER.join(', ')}`) };
    return { item, number: i + 1 };
  });
  if (!entries.length) return '';
  const items = entries.filter((x) => x.item).map((x) => x.item);
  const title = isText(slots.title) ? slots.title : label(labels, 'attention_title');
  const top = SEVERITY_ORDER.find((s) => items.some((item) => item.severity === s));
  const count = items.length ? tag(label(labels, 'attention_count', { count: items.length }), SEVERITY_TONES[top]) : '';
  const headingId = ctx.ids('h');
  const head = title ? attempt(ctx, 'Attention title', () => sectionHeader({ title, level: 2, id: headingId, ...(count ? { actions: count } : {}) })) : '';
  const labelled = head.startsWith('<header');
  const selectable = isText(label(labels, 'select_row'));
  const selected = items.filter((item) => item.selected === true).length;
  const selectedText = selectable ? label(labels, 'selected_count', { count: selected }) : null;
  const bulk = selectable ? actionButtons(ctx, slots.bulk_actions, { what: 'Bulk action', disabled: selected === 0 }) : '';
  const bulkBar = selectedText || bulk
    ? `<div class="pp-bulk-bar" data-when-modifier="bulk-select">${selectedText ? `<p class="pp-bulk-count">${e(selectedText)}</p>` : ''}<div class="pp-bulk-actions">${bulk}</div></div>`
    : '';
  // A rail shows whole items only: its first LIMITS.rail items, then a footer that says how many are
  // shown and leads to the full list. Other layouts list every item; notes on invalid items always show.
  let valid = 0;
  const rows = entries.map((x) => (x.item ? attentionItem(x.item, x.number, ctx, selectable, valid++ >= LIMITS.rail) : `<li class="pp-dash-attention-invalid">${x.note}</li>`)).join('');
  const shown = items.length > LIMITS.rail ? label(labels, 'attention_shown', { shown: LIMITS.rail, count: items.length }) : null;
  const more = items.length ? label(labels, 'attention_more', { count: items.length }) : null;
  const foot = shown || isText(more, LIMITS.button)
    ? `<div class="pp-dash-attention-more">${shown ? `<p class="pp-dash-attention-shown">${e(shown)}</p>` : ''}${isText(more, LIMITS.button) ? button(more, { kind: 'ghost' }) : ''}</div>`
    : '';
  return `<div class="pp-dash-card pp-dash-attention">${head}${bulkBar}<ol class="pp-dash-attention-list"${labelled ? ` aria-labelledby="${headingId}"` : ''}>${rows}</ol>${foot}</div>`;
}

function table(block, slots, ctx) {
  if (slots.table === undefined) return '';
  if (!isObject(slots.table)) return `<div class="pp-dash-card pp-dash-table">${invalid(ctx, 'Table needs a table spec')}</div>`;
  const { selectable, ...spec } = slots.table;
  // Row selection is not a modifier of this block, so selection content is reported, never rendered.
  const selection = selectable === undefined ? '' : invalid(ctx, 'Table row selection is not available in this block');
  const grid = attempt(ctx, 'Table', () => dataTable(spec, ctx.labels));
  const actions = actionButtons(ctx, slots.actions, { what: 'Table action' });
  // Without a title the actions keep their own row, so they never vanish with the heading.
  const head = isText(slots.title)
    ? attempt(ctx, 'Table title', () => sectionHeader({ title: slots.title, level: 2, id: ctx.ids('h'), ...(actions ? { actions } : {}) }))
    : actions ? `<div class="pp-section-actions pp-dash-table-actions">${actions}</div>` : '';
  const pages = slots.pagination === undefined ? '' : attempt(ctx, 'Pagination', () => pagination(slots.pagination, ctx.labels));
  const note = isText(slots.note) ? `<p class="pp-dash-note">${e(slots.note)}</p>` : '';
  return `<div class="pp-dash-card pp-dash-table">${head}${selection}${grid}${pages}${note}</div>`;
}

function insight(block, slots, ctx) {
  const title = isText(slots.title) ? attempt(ctx, 'Insight title', () => sectionHeader({ title: slots.title, level: 2, id: ctx.ids('h') })) : '';
  const lead = isText(slots.lead) ? `<p class="pp-dash-insight-lead">${e(slots.lead)}</p>` : '';
  const notes = [];
  const points = list(slots.points).map((p, i) => {
    if (!isObject(p) || !isText(p.value) || !isText(p.text)) { notes.push(invalid(ctx, `Insight point ${i + 1} needs a value and a text`)); return ''; }
    if (i >= LIMITS.points) { notes.push(invalid(ctx, `Insight point ${i + 1}: at most ${LIMITS.points} points fit`)); return ''; }
    return `<li><strong class="pp-dash-insight-value">${e(p.value)}</strong><span>${e(p.text)}</span></li>`;
  }).join('');
  const source = isText(slots.source) ? `<p class="pp-dash-insight-source">${e(slots.source)}</p>` : '';
  if (!title && !lead && !points && !notes.length) return '';
  return `<div class="pp-dash-card pp-dash-insight">${title}${lead}${points ? `<ul class="pp-dash-insight-points">${points}</ul>` : ''}${notes.join('')}${source}</div>`;
}

/** Treats absent region content as an empty slot object, so every element is simply omitted. */
const render = (fn) => (block, slots, ctx) => fn(block, isObject(slots) ? slots : {}, ctx);

export const DASHBOARD_BLOCKS = Object.freeze({
  'blk-dash-header': render(header),
  'blk-dash-filters': render(filters),
  'blk-dash-kpis': render(kpis),
  'blk-dash-insight': render(insight),
  'blk-dash-attention': render(attention),
  'blk-dash-trend': render(chartCard),
  'blk-dash-comparison': render(chartCard),
  'blk-dash-distribution': render(chartCard),
  'blk-dash-funnel': render(chartCard),
  'blk-dash-table': render(table),
});
