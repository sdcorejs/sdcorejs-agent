/**
 * Shared render helpers for template blocks (architecture PC-011). Frozen list:
 * adding a helper goes through the integration owner.
 *
 * Every helper is pure, escapes all text and styles itself only through theme
 * variables. Raw HTML parameters (`actions`, `action`) must be helper output.
 *
 * Labels: helpers take the merged label bag (`ctx.labels`). A missing label
 * drops the element that needs it, matching the optional-label rule.
 *
 * Type scale convention for `--pp-type-<n>`: 1 caption and meta, 2 secondary
 * text, 3 body, 4 emphasis and subheadings, 5 section titles, 6 page titles,
 * 7 and up display sizes.
 *
 * Modifier states: markup inside `[data-when-modifier~="<id>"]` shows only when
 * `.pp-frame[data-modifiers~="<id>"]`; markup inside
 * `[data-unless-modifier~="<id>"]` hides while that modifier is on.
 */
import { renderChart, formatChartNumber } from './charts.mjs';

const freeze = (value) => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) freeze(value[key]);
  }
  return value;
};
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v, max = 1000) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const only = (v, keys) => Object.keys(v).every((k) => keys.includes(k));
const ID = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;
const DATE = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?)?$/;
const fail = (message) => { throw new TypeError(message); };

export const MODIFIER_STATES = freeze(['validation', 'saving', 'read-only', 'conflict', 'stale', 'bulk-select']);
export const BREAKPOINTS = freeze({ tablet: '56.25rem', mobile: '43.75rem' });
const TONES = freeze(['neutral', 'info', 'success', 'warning', 'danger']);
const BUTTON_KINDS = freeze(['primary', 'secondary', 'ghost', 'danger']);
const COLUMN_ROLES = freeze(['id', 'text', 'number', 'date', 'status', 'person']);

/** English defaults for helper text. Keys never shadow preview labels. */
export const SHARED_LABELS = freeze({
  filter_search: 'Search',
  filters: 'Filters',
  date_from: 'From',
  date_to: 'To',
  pagination: 'Pagination',
  page_previous: 'Previous page',
  page_next: 'Next page',
  page_status: 'Page {page} of {pages}',
  result_count: '{count} results',
  row_actions: 'Actions',
  row_action: '{action}: {record}',
  select_all: 'Select all rows',
  select_row: 'Select {record}',
  selected_count: '{count} selected',
  sort_by: 'Sort by {column}',
  open_record: 'Open {record}',
});

export const escapeText = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const e = escapeText;
const label = (labels, key, vars = {}) => {
  const value = isObject(labels) ? labels[key] : undefined;
  if (!isText(value, 200)) return null;
  return value.replace(/\{([a-z]+)\}/g, (m, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : m));
};
const modifierAttr = (name, value) => {
  if (value === undefined) return '';
  const ids = String(value).split(' ');
  if (!ids.every((id) => MODIFIER_STATES.includes(id))) fail(`Unknown modifier: ${value}`);
  return ` data-${name}-modifier="${e(value)}"`;
};

/** A button. `when`/`unless` take modifier ids; `data` adds escaped data-* attributes. */
export function button(text, { kind = 'secondary', type = 'button', disabled = false, aria_label, when, unless, data = {} } = {}) {
  if (!isText(text, 120)) fail('Button needs a label');
  if (!BUTTON_KINDS.includes(kind)) fail(`Unknown button kind: ${kind}`);
  if (type !== 'button' && type !== 'submit') fail(`Unknown button type: ${type}`);
  if (aria_label !== undefined && !isText(aria_label, 200)) fail('Invalid button aria_label');
  if (!isObject(data) || !Object.entries(data).every(([k, v]) => /^[a-z][a-z0-9-]{0,31}$/.test(k) && (typeof v === 'string' || typeof v === 'number'))) fail('Invalid button data');
  const attrs = Object.entries(data).map(([k, v]) => ` data-${k}="${e(v)}"`).join('');
  return `<button type="${type}" class="pp-btn" data-kind="${kind}"${disabled ? ' disabled' : ''}${aria_label ? ` aria-label="${e(aria_label)}"` : ''}${modifierAttr('when', when)}${modifierAttr('unless', unless)}${attrs}>${e(text)}</button>`;
}

/** A status tag. The text carries the meaning; tone only reinforces it. */
export function badge(text, tone = 'neutral') {
  if (!isText(text, 80)) fail('Badge needs a label');
  if (!TONES.includes(tone)) fail(`Unknown badge tone: ${tone}`);
  return `<span class="pp-tag" data-tone="${tone}">${e(text)}</span>`;
}

export function sectionHeader({ title, subtitle, level = 2, id, actions } = {}) {
  if (!isText(title, 200) || ![2, 3, 4].includes(level) || (id !== undefined && !ID.test(id))) fail('Invalid section header');
  if (subtitle !== undefined && !isText(subtitle, 300)) fail('Invalid section subtitle');
  if (actions !== undefined && typeof actions !== 'string') fail('Section actions must be helper markup');
  const sub = subtitle ? `<p class="pp-section-sub">${e(subtitle)}</p>` : '';
  const act = actions ? `<div class="pp-section-actions">${actions}</div>` : '';
  return `<header class="pp-section-head"><div class="pp-section-text"><h${level} class="pp-section-title"${id ? ` id="${id}"` : ''}>${e(title)}</h${level}>${sub}</div>${act}</header>`;
}

/** A quiet hint for an empty sub-list inside data (base empty states belong to the region wrapper). */
export function emptyHint(text, { action } = {}) {
  if (!isText(text, 300)) fail('Empty hint needs text');
  if (action !== undefined && typeof action !== 'string') fail('Hint action must be helper markup');
  return action ? `<div class="pp-hint"><p>${e(text)}</p>${action}</div>` : `<p class="pp-hint">${e(text)}</p>`;
}

export function filterBar({ id, search, filters = [], actions, disabled = false } = {}, labels = {}) {
  if (search !== undefined && (!isObject(search) || !only(search, ['value']) || (search.value !== undefined && typeof search.value !== 'string'))) fail('Invalid filter search');
  if (search !== undefined && (typeof id !== 'string' || !ID.test(id))) fail('Filter search needs an id');
  if (!Array.isArray(filters) || filters.length > 8 || !filters.every((f) => isObject(f) && only(f, ['label', 'active']) && isText(f.label, 60) && (f.active === undefined || typeof f.active === 'boolean'))) fail('Invalid filters');
  if (actions !== undefined && typeof actions !== 'string') fail('Filter actions must be helper markup');
  const searchLabel = label(labels, 'filter_search');
  const parts = [];
  if (search && searchLabel) {
    parts.push(`<div class="pp-filter-search" role="search" aria-label="${e(searchLabel)}"><label class="pp-sr-only" for="${id}-search">${e(searchLabel)}</label><input class="pp-input" id="${id}-search" type="search"${disabled ? ' disabled' : ''} placeholder="${e(searchLabel)}" value="${e(search.value ?? '')}"></div>`);
  }
  if (filters.length) {
    const group = label(labels, 'filters');
    const chips = filters.map((f) => `<button type="button" class="pp-chip"${disabled ? ' disabled' : ''} aria-pressed="${f.active ? 'true' : 'false'}">${e(f.label)}</button>`).join('');
    parts.push(`<div class="pp-chips"${group ? ` role="group" aria-label="${e(group)}"` : ''}>${chips}</div>`);
  }
  if (actions) parts.push(`<div class="pp-filter-actions">${actions}</div>`);
  return `<div class="pp-filters">${parts.join('')}</div>`;
}

const datePart = (value, what) => {
  const date = typeof value === 'string' ? value : value?.date;
  const text = typeof value === 'string' ? value : value?.text;
  if (!DATE.test(date ?? '') || !isText(text, 60) || (isObject(value) && !only(value, ['date', 'text']))) fail(`Invalid ${what} date`);
  return { date, text };
};

/** A read-only period. Dates are ISO strings or {date, text} pairs; no clock is read. */
export function dateRange({ from, to } = {}, labels = {}) {
  const a = datePart(from, 'from');
  const b = datePart(to, 'to');
  if (a.date > b.date) fail('The range ends before it starts');
  const part = (key, d) => {
    const name = label(labels, key);
    return `<span class="pp-daterange-part">${name ? `<span class="pp-daterange-label">${e(name)}</span> ` : ''}<time datetime="${d.date}">${e(d.text)}</time></span>`;
  };
  return `<p class="pp-daterange">${part('date_from', a)}${part('date_to', b)}</p>`;
}

export function pagination({ page, pages, total } = {}, labels = {}) {
  if (!Number.isInteger(pages) || pages < 1 || pages > 100000 || !Number.isInteger(page) || page < 1 || page > pages) fail('Invalid pagination');
  if (total !== undefined && (!Number.isInteger(total) || total < 0)) fail('Invalid pagination total');
  const nav = label(labels, 'pagination');
  const status = label(labels, 'page_status', { page: formatChartNumber(page), pages: formatChartNumber(pages) });
  const prev = label(labels, 'page_previous');
  const next = label(labels, 'page_next');
  if (!nav || !status || !prev || !next) return '';
  const count = total === undefined ? null : label(labels, 'result_count', { count: formatChartNumber(total) });
  return `<nav class="pp-pagination" aria-label="${e(nav)}"><p class="pp-pagination-status">${count ? `${e(count)} · ` : ''}${e(status)}</p><div class="pp-pagination-controls">${button('‹', { aria_label: prev, disabled: page === 1 })}${button('›', { aria_label: next, disabled: page === pages })}</div></nav>`;
}

const TABLE_KEYS = freeze(['caption', 'columns', 'rows', 'drill', 'row_actions', 'sortable', 'selectable']);
const cellText = (cell) => (typeof cell === 'number' ? formatChartNumber(cell) : isObject(cell) ? cell.text : cell);

/**
 * A data table that doubles as the drill-down table. Rows are arrays aligned to
 * columns; a cell is text, a number or {text, tone}. The first column heads
 * each row. `drill` links one column to a detail screen.
 */
export function dataTable(spec, labels = {}) {
  if (!isObject(spec) || !only(spec, TABLE_KEYS)) fail('Unknown data table keys');
  const { caption, columns, rows, drill, row_actions: actions = [], sortable, selectable } = spec;
  if (!isText(caption, 200)) fail('Data table needs a caption');
  if (!Array.isArray(columns) || columns.length < 1 || columns.length > 12 ||
    !columns.every((c) => isObject(c) && only(c, ['id', 'label', 'role']) && ID.test(c.id ?? '') && isText(c.label, 80) && (c.role === undefined || COLUMN_ROLES.includes(c.role)))) fail('Invalid data table columns');
  const ids = columns.map((c) => c.id);
  if (new Set(ids).size !== ids.length) fail('Duplicate data table column');
  if (!Array.isArray(rows) || rows.length > 50 || !rows.every((r) => Array.isArray(r) && r.length === columns.length && r.every((cell) =>
    isText(cell, 300) || (typeof cell === 'number' && Number.isFinite(cell)) || (isObject(cell) && only(cell, ['text', 'tone']) && isText(cell.text, 300))))) fail('Invalid data table rows');
  if (drill !== undefined && (!isObject(drill) || !only(drill, ['column', 'target']) || !ids.includes(drill.column) || !ID.test(drill.target ?? ''))) fail('Invalid data table drill');
  if (!Array.isArray(actions) || actions.length > 3 || !actions.every((a) => isObject(a) && only(a, ['label', 'kind']) && isText(a.label, 40))) fail('Data table allows at most three row actions');
  if (sortable !== undefined && (!isObject(sortable) || !only(sortable, ['columns', 'active', 'direction']) || !Array.isArray(sortable.columns) || !sortable.columns.every((id) => ids.includes(id)) ||
    (sortable.active !== undefined && !sortable.columns.includes(sortable.active)) || (sortable.direction !== undefined && !['ascending', 'descending'].includes(sortable.direction)))) fail('Invalid data table sorting');
  if (selectable !== undefined && (!isObject(selectable) || !only(selectable, ['selected', 'bulk_actions']) ||
    (selectable.selected !== undefined && (!Array.isArray(selectable.selected) || !selectable.selected.every((i) => Number.isInteger(i) && i >= 0 && i < rows.length))) ||
    (selectable.bulk_actions !== undefined && (!Array.isArray(selectable.bulk_actions) || selectable.bulk_actions.length > 3 || !selectable.bulk_actions.every((a) => isObject(a) && only(a, ['label', 'kind']) && isText(a.label, 40)))))) fail('Invalid data table selection');

  const selectAll = selectable ? label(labels, 'select_all') : null;
  const selecting = Boolean(selectable && selectAll && isText(labels.select_row, 200));
  const selected = new Set(selectable?.selected ?? []);
  const roleAttr = (c) => (c.role && c.role !== 'text' ? ` data-role="${c.role}"` : '');

  const head = columns.map((c) => {
    if (!sortable?.columns.includes(c.id)) return `<th scope="col"${roleAttr(c)}>${e(c.label)}</th>`;
    const active = sortable.active === c.id;
    const direction = sortable.direction ?? 'ascending';
    const sortLabel = label(labels, 'sort_by', { column: c.label });
    const icon = active ? (direction === 'ascending' ? '↑' : '↓') : '↕';
    return `<th scope="col"${active ? ` aria-sort="${direction}"` : ''}${roleAttr(c)}><button type="button" class="pp-sort"${sortLabel ? ` aria-label="${e(sortLabel)}"` : ''}>${e(c.label)}<span class="pp-sort-icon" aria-hidden="true">${icon}</span></button></th>`;
  }).join('');
  const actionsHead = actions.length ? (label(labels, 'row_actions') ? `<th scope="col"><span class="pp-sr-only">${e(label(labels, 'row_actions'))}</span></th>` : '<td></td>') : '';
  const selectHead = selecting ? `<th scope="col" class="pp-select" data-when-modifier="bulk-select"><label class="pp-select-hit"><input type="checkbox" aria-label="${e(selectAll)}"></label></th>` : '';

  const body = rows.map((r, index) => {
    const record = String(cellText(r[0]));
    const cells = r.map((cell, i) => {
      const column = columns[i];
      const text = cellText(cell);
      let content = isObject(cell) && cell.tone !== undefined ? badge(cell.text, cell.tone) : e(text);
      if (drill?.column === column.id) {
        const open = label(labels, 'open_record', { record: text });
        content = `<a class="pp-drill" href="#${e(drill.target)}" data-drill-key="${e(text)}"${open ? ` aria-label="${e(open)}"` : ''}>${content}</a>`;
      }
      const tag = i === 0 ? 'th scope="row"' : 'td';
      return `<${tag}${roleAttr(column)}>${content}</${i === 0 ? 'th' : 'td'}>`;
    }).join('');
    const select = selecting ? `<td class="pp-select" data-when-modifier="bulk-select"><label class="pp-select-hit"><input type="checkbox" aria-label="${e(label(labels, 'select_row', { record }))}"${selected.has(index) ? ' checked' : ''}></label></td>` : '';
    const rowActions = actions.length ? `<td class="pp-row-actions">${actions.map((a) => {
      const aria = label(labels, 'row_action', { action: a.label, record });
      return button(a.label, { kind: a.kind ?? 'ghost', ...(a.kind === 'danger' ? { data: { destructive: 'confirm' } } : {}), ...(aria ? { aria_label: aria } : {}) });
    }).join('')}</td>` : '';
    return `<tr>${select}${cells}${rowActions}</tr>`;
  }).join('');

  const count = selecting ? label(labels, 'selected_count', { count: formatChartNumber(selected.size) }) : null;
  const bulk = selecting && (count || selectable.bulk_actions?.length)
    ? `<div class="pp-bulk-bar" data-when-modifier="bulk-select">${count ? `<p class="pp-bulk-count">${e(count)}</p>` : ''}<div class="pp-bulk-actions">${(selectable.bulk_actions ?? []).map((a) => button(a.label, { kind: a.kind ?? 'secondary', ...(a.kind === 'danger' ? { data: { destructive: 'confirm' } } : {}) })).join('')}</div></div>`
    : '';
  return `<div class="pp-table-block">${bulk}<div class="pp-table-wrap" role="region" tabindex="0" aria-label="${e(caption)}"><table class="pp-data-table"><caption class="pp-sr-only">${e(caption)}</caption><thead><tr>${selectHead}${head}${actionsHead}</tr></thead><tbody>${body}</tbody></table></div></div>`;
}

/** A KPI tile: the `kpi` chart in a card. */
export function kpiTile(spec) {
  if (!isObject(spec) || (spec.type !== undefined && spec.type !== 'kpi')) fail('kpiTile renders kpi charts only');
  return `<article class="pp-kpi">${renderChart({ ...spec, type: 'kpi' })}</article>`;
}

export function avatarInitials(name) {
  if (!isText(name, 120)) fail('Avatar needs a name');
  const words = name.trim().split(/\s+/);
  const first = (w) => Array.from(w)[0].toUpperCase();
  const initials = words.length > 1 ? first(words[0]) + first(words[words.length - 1]) : first(words[0]);
  return `<span class="pp-avatar" aria-hidden="true">${e(initials)}</span>`;
}

/** One event in an activity or audit timeline. Wrap items in `<ol class="pp-timeline">`. */
export function timelineItem({ time, time_text, title, body, actor, tone = 'neutral' } = {}) {
  if (!DATE.test(time ?? '') || (time_text !== undefined && !isText(time_text, 60)) || !isText(title, 200) || !TONES.includes(tone)) fail('Invalid timeline item');
  if ((body !== undefined && !isText(body, 1000)) || (actor !== undefined && !isText(actor, 120))) fail('Invalid timeline item');
  const who = actor ? `<p class="pp-timeline-meta">${avatarInitials(actor)}<span class="pp-timeline-actor">${e(actor)}</span></p>` : '';
  return `<li class="pp-timeline-item" data-tone="${tone}"><span class="pp-timeline-marker" aria-hidden="true"></span><div class="pp-timeline-body"><time datetime="${time}">${e(time_text ?? time)}</time><p class="pp-timeline-title">${e(title)}</p>${body ? `<p class="pp-timeline-text">${e(body)}</p>` : ''}${who}</div></li>`;
}

const modifierRules = MODIFIER_STATES.map((id) =>
  `.pp-frame:not([data-modifiers~="${id}"]) [data-when-modifier~="${id}"]{display:none!important}\n.pp-frame[data-modifiers~="${id}"] [data-unless-modifier~="${id}"]{display:none!important}`).join('\n');
const toneRules = TONES.map((tone) => `.pp-tag[data-tone=${tone}]{color:var(--pp-status-${tone}-fg);background:var(--pp-status-${tone}-bg)}\n.pp-timeline-item[data-tone=${tone}] .pp-timeline-marker{background:var(--pp-status-${tone}-fg)}`).join('\n');

/** Helper and state styles. Theme variables only; breakpoints are the PC-011 thresholds. */
export const SHARED_STYLES = `
.pp-frame{container-type:inline-size;container-name:pattern;background:var(--pp-bg);color:var(--pp-text);font-family:var(--pp-font-body);font-size:var(--pp-type-3);line-height:var(--pp-lh-normal);letter-spacing:var(--pp-tracking-body)}
.pp-frame *,.pp-frame *::before,.pp-frame *::after{box-sizing:border-box}
.pp-frame :focus-visible{outline:2px solid var(--pp-focus);outline-offset:2px}
.pp-sr-only{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}
${modifierRules}
.pp-btn{display:inline-flex;align-items:center;justify-content:center;gap:var(--pp-space-1);padding:var(--pp-space-2) var(--pp-space-3);border:max(1px,var(--pp-border-width)) solid var(--pp-control-border,var(--pp-border));border-radius:var(--pp-radius-md);background:var(--pp-surface);color:var(--pp-text);font:inherit;font-size:var(--pp-type-3);font-weight:var(--pp-weight-medium);line-height:var(--pp-lh-tight);white-space:nowrap;cursor:pointer}
.pp-btn[data-kind=primary]{background:var(--pp-accent);border-color:var(--pp-accent);color:var(--pp-accent_text)}
.pp-btn[data-kind=primary]:hover:not(:disabled,[aria-disabled="true"]){background:color-mix(in srgb,var(--pp-accent) 86%,var(--pp-text))}
.pp-btn[data-kind=secondary]:hover:not(:disabled,[aria-disabled="true"]){background:var(--pp-surface-alt)}
.pp-btn[data-kind=ghost]{background:transparent;border-color:transparent;color:var(--pp-accent)}
.pp-btn[data-kind=ghost]:hover:not(:disabled,[aria-disabled="true"]){background:var(--pp-soft)}
.pp-btn[data-kind=danger]{color:var(--pp-status-danger-fg);border-color:var(--pp-status-danger-fg)}
.pp-btn[data-kind=danger]:hover:not(:disabled,[aria-disabled="true"]){background:var(--pp-status-danger-bg)}
.pp-btn:is(:disabled,[aria-disabled="true"]){cursor:not-allowed;background:var(--pp-surface);border-color:var(--pp-border);border-style:dashed;color:var(--pp-muted)}
.pp-tag{display:inline-flex;align-items:center;gap:var(--pp-space-1);padding:0 var(--pp-space-2);border-radius:var(--pp-radius-pill);font-size:var(--pp-type-1);font-weight:var(--pp-weight-medium);line-height:var(--pp-lh-normal);white-space:nowrap}
.pp-tag::before{content:"";width:.5em;height:.5em;border-radius:50%;background:currentColor;flex:none}
${toneRules}
.pp-section-head{display:flex;align-items:flex-end;justify-content:space-between;gap:var(--pp-space-3);margin:0 0 var(--pp-space-3)}
.pp-section-text{min-width:0}
.pp-section-title{margin:0;font-family:var(--pp-font-heading);font-size:var(--pp-type-5);font-weight:var(--pp-weight-semibold);line-height:var(--pp-lh-tight);letter-spacing:var(--pp-tracking-heading)}
h3.pp-section-title{font-size:var(--pp-type-4)}
h4.pp-section-title{font-size:var(--pp-type-3)}
.pp-section-sub{margin:var(--pp-space-1) 0 0;color:var(--pp-muted);font-size:var(--pp-type-2)}
.pp-section-actions,.pp-filter-actions,.pp-bulk-actions,.pp-pagination-controls,.pp-row-actions{display:flex;flex-wrap:wrap;align-items:center;gap:var(--pp-space-2)}
.pp-hint{margin:0;padding:var(--pp-space-4);border:max(1px,var(--pp-border-width)) dashed var(--pp-border);border-radius:var(--pp-radius-md);color:var(--pp-muted);text-align:center}
div.pp-hint{display:grid;justify-items:center;gap:var(--pp-space-2)}
div.pp-hint p{margin:0}
.pp-filters{display:flex;flex-wrap:wrap;align-items:center;gap:var(--pp-space-2);margin:0 0 var(--pp-space-3)}
.pp-filter-search{flex:1 1 16rem;min-width:0}
.pp-filter-actions{margin-inline-start:auto}
.pp-input{width:100%;padding:var(--pp-space-2) var(--pp-space-3);border:max(1px,var(--pp-border-width)) solid var(--pp-control-border,var(--pp-border));border-radius:var(--pp-radius-md);background:var(--pp-surface);color:var(--pp-text);font:inherit}
.pp-chips{display:flex;flex-wrap:wrap;gap:var(--pp-space-1)}
.pp-chip{padding:var(--pp-space-1) var(--pp-space-3);border:max(1px,var(--pp-border-width)) solid var(--pp-control-border,var(--pp-border));border-radius:var(--pp-radius-pill);background:var(--pp-surface);color:var(--pp-text);font:inherit;font-size:var(--pp-type-2);cursor:pointer}
.pp-chip[aria-pressed=true]{background:var(--pp-soft);border-color:var(--pp-accent);color:var(--pp-text);font-weight:var(--pp-weight-medium)}
.pp-daterange{display:flex;flex-wrap:wrap;gap:var(--pp-space-3);margin:0;font-size:var(--pp-type-2);font-variant-numeric:tabular-nums}
.pp-daterange-label{color:var(--pp-muted)}
.pp-pagination{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--pp-space-2);margin-top:var(--pp-space-3)}
.pp-pagination-controls .pp-btn{min-width:2.5rem;padding-block:var(--pp-space-1);font-size:var(--pp-type-4)}
.pp-pagination-status{margin:0;color:var(--pp-muted);font-size:var(--pp-type-2);font-variant-numeric:tabular-nums}
.pp-table-block{display:grid;gap:var(--pp-space-2);min-width:0}
.pp-bulk-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--pp-space-2);padding:var(--pp-space-2) var(--pp-space-3);border-radius:var(--pp-radius-md);background:var(--pp-soft)}
.pp-bulk-count{margin:0;font-weight:var(--pp-weight-semibold)}
.pp-table-wrap{position:relative;overflow-x:auto;border:var(--pp-border-width) solid var(--pp-border);border-radius:var(--pp-radius-md);background:var(--pp-surface)}
.pp-table-wrap :focus-visible{outline-offset:-2px}
.pp-data-table{width:100%;border-collapse:collapse;font-size:var(--pp-type-3)}
.pp-data-table th,.pp-data-table td{padding:var(--pp-space-2) var(--pp-space-3);text-align:start;vertical-align:middle;border-top:1px solid color-mix(in srgb,var(--pp-border) 40%,transparent)}
.pp-data-table thead th,.pp-data-table thead td{border-top:0;background:var(--pp-surface-alt);color:var(--pp-muted);font-size:var(--pp-type-2);font-weight:var(--pp-weight-semibold);white-space:nowrap}
.pp-data-table tbody th{font-weight:var(--pp-weight-medium)}
.pp-data-table tbody tr:hover{background:var(--pp-surface-alt)}
.pp-data-table [data-role=number]{text-align:end;font-variant-numeric:tabular-nums}
.pp-data-table :is(td,th[scope=row]):is([data-role=id],[data-role=date]){font-family:var(--pp-font-mono);font-size:var(--pp-type-2);white-space:nowrap}
.pp-data-table .pp-select{width:1%}
/* The label around a row checkbox is its hit area; on phones it reaches 44px without enlarging the box. */
.pp-select-hit{display:inline-grid;place-items:center;cursor:pointer}
.pp-data-table td.pp-row-actions{display:table-cell;text-align:end;white-space:nowrap}
.pp-data-table td.pp-row-actions .pp-btn+.pp-btn{margin-inline-start:var(--pp-space-2)}
.pp-data-table .pp-row-actions .pp-btn{padding:var(--pp-space-1) var(--pp-space-2)}
.pp-sort{display:inline-flex;align-items:center;gap:var(--pp-space-1);padding:0;border:0;background:none;color:inherit;font:inherit;cursor:pointer}
.pp-sort-icon{color:var(--pp-muted)}
[aria-sort] .pp-sort{color:var(--pp-text)}
.pp-drill{color:var(--pp-accent);font-weight:var(--pp-weight-medium);text-decoration:underline;text-underline-offset:.2em}
.pp-kpi{padding:var(--pp-space-4);border:var(--pp-border-width) solid var(--pp-border);border-radius:var(--pp-radius-lg);background:var(--pp-surface);box-shadow:var(--pp-shadow-raised);min-width:0}
.pp-avatar{display:inline-grid;place-items:center;width:2em;height:2em;border-radius:var(--pp-radius-pill);background:var(--pp-soft);color:var(--pp-text);font-size:var(--pp-type-1);font-weight:var(--pp-weight-semibold);flex:none}
.pp-timeline{list-style:none;margin:0;padding:0;display:grid;gap:var(--pp-space-3)}
.pp-timeline-item{position:relative;display:grid;grid-template-columns:auto 1fr;gap:var(--pp-space-3)}
.pp-timeline-item:not(:last-child)::after{content:"";position:absolute;inset-block:var(--pp-space-4) calc(-1 * var(--pp-space-3));inset-inline-start:calc(var(--pp-space-2) / 2 - .5px);width:1px;background:var(--pp-border)}
.pp-timeline-marker{width:var(--pp-space-2);height:var(--pp-space-2);margin-top:var(--pp-space-2);border-radius:50%}
.pp-timeline-body time{color:var(--pp-muted);font-size:var(--pp-type-1);font-variant-numeric:tabular-nums}
.pp-timeline-title{margin:0;font-weight:var(--pp-weight-medium)}
.pp-timeline-text{margin:var(--pp-space-1) 0 0;color:var(--pp-muted)}
.pp-timeline-meta{display:flex;align-items:center;gap:var(--pp-space-2);margin:var(--pp-space-1) 0 0;font-size:var(--pp-type-2)}
@container pattern (max-width:56.25rem){
.pp-filter-search{flex-basis:100%}
.pp-filter-actions{margin-inline-start:0}
}
@container pattern (max-width:43.75rem){
.pp-section-head{flex-direction:column;align-items:flex-start}
.pp-btn,.pp-chip,.pp-input{min-height:2.75rem}
.pp-select-hit{min-inline-size:2.75rem;min-block-size:2.75rem}
.pp-pagination-status{flex-basis:100%}
.pp-bulk-bar{flex-direction:column;align-items:stretch}
}
`;
