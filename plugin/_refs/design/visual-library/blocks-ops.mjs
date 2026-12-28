/**
 * Ops profile blocks (architecture PC-002, PC-011): approvals, workflow,
 * tasks, work queues, calendars, boards, notifications, audit history and
 * access control for enterprise portals.
 *
 * Every renderer is `(block, slots, ctx) -> string`: pure, deterministic, all
 * text escaped, ids from `ctx.ids(name)`, styling only through theme variables
 * (see styles-ops.mjs). An absent slot or label drops the element that needs
 * it. Modifier markup sits inside `[data-when-modifier]` and only for the
 * modifiers the block declares in catalog/ops.json.
 */
import { avatarInitials, badge, button, dataTable, escapeText, filterBar, pagination, sectionHeader, timelineItem } from './render-shared.mjs';

const e = escapeText;
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v, max = 2000) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const list = (v, max = 48) => (Array.isArray(v) ? v.slice(0, max) : []);
const TONES = ['neutral', 'info', 'success', 'warning', 'danger'];
const KINDS = ['primary', 'secondary', 'ghost', 'danger'];
const toneOf = (v) => (TONES.includes(v) ? v : 'neutral');
const kindOf = (v) => (KINDS.includes(v) ? v : 'secondary');
const DATE = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?)?$/;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
const SLUG = /^[a-z][a-z0-9-]{0,47}$/;
const ROLES = ['id', 'number', 'date', 'status', 'person'];

/** Fills `{name}` holes in a label; a missing label returns null so the caller drops the element. */
function label(ctx, key, vars = {}) {
  const value = isObj(ctx?.labels) ? ctx.labels[key] : undefined;
  if (!isText(value, 200)) return null;
  return value.replace(/\{([a-z]+)\}/g, (m, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : m));
}
const ids = (ctx, name) => ctx.ids(name);
/** Persistent regions also render for loading/empty/error states; data-derived counts and statuses only belong to the data state. */
const loaded = (ctx) => (ctx?.state ?? 'data') === 'data';
const slug = (text) => String(text).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'item';

// One stroke family on a 24px grid at 1.75 stroke, matching the legacy previews.
const ICONS = Object.freeze({
  inbox: 'M4 13 6.5 6h11L20 13v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4 13h4l1.5 2h5L16 13h4',
  overview: 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z',
  people: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19c0-3 2.7-5 6-5s6 2 6 5M16 5.5a3 3 0 0 1 0 5.5M17.5 14c2 .5 3.5 2.2 3.5 5',
  reports: 'M4 20h16M7 16v-5M12 16V7M17 16v-8',
  settings: 'M4 7h9M17 7h3M15 5v4M4 17h3M11 17h9M9 15v4',
  files: 'M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM14 3v5h5M9 13h6M9 17h4',
  calendar: 'M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM4 10h16M8 4v4M16 4v4',
  catalog: 'M6 8h12l-1 12H7zM9 8a3 3 0 0 1 6 0',
  tasks: 'M10 6h10M10 12h10M10 18h10M4 6l1.2 1.2L7.5 5M4 12l1.2 1.2L7.5 11M4 18l1.2 1.2L7.5 17',
  board: 'M4 4h5v16H4zM10.5 4h5v10h-5zM17 4h3v7h-3z',
  bell: 'M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0',
  shield: 'M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z',
  history: 'M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4M12 8v4l3 2',
  queue: 'M4 6h16M4 12h16M4 18h10',
  box: 'M4 7.5 12 4l8 3.5v9L12 20l-8-3.5zM4 7.5l8 3.5 8-3.5M12 11v9',
  workflow: 'M4 5h5v5H4zM15 14h5v5h-5zM6.5 10v2.5a2 2 0 0 0 2 2H15',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  check: 'M5 12.5 10 17.5 19 7',
  alert: 'M12 4 21 19H3zM12 10v4M12 17h.01',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  minus: 'M7 12h10',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  'chevron-left': 'M14.5 5.5 8 12l6.5 6.5',
  'chevron-right': 'M9.5 5.5 16 12l-6.5 6.5',
});
const icon = (name) => (Object.hasOwn(ICONS, name)
  ? `<svg class="pp-op-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${ICONS[name]}"/></svg>`
  : '');

/** Badges hold short status text (render-shared caps them at 80 characters); longer text stays plain. */
const tag = (text, tone) => (isText(text, 80) ? badge(text, toneOf(tone)) : isText(text) ? e(text) : '');
const statusTag = (s) => (isObj(s) ? tag(s.text, s.tone) : tag(s, 'neutral'));
const validActions = (v, max = 3) => list(v, max).filter((a) => isObj(a) && isText(a.label, 120));
/** Whether an action removes, rejects or throws away work: it carries the danger kind or a confirm or undo guard. */
const isDestructive = (a) => a.kind === 'danger' || isObj(a.confirm) || isText(a.undo, 300);
const modAttrs = ({ when, unless } = {}) => `${when ? ` data-when-modifier="${when}"` : ''}${unless ? ` data-unless-modifier="${unless}"` : ''}`;
/**
 * A destructive action (UX-R-02): the danger kind, marked `data-destructive` on its trigger for the handoff,
 * with the consequence as the trigger's description. `confirm: {text, action, cancel?}` draws an inline
 * confirm step (a disclosure: no script and no modifier) that names what is lost; `undo: text` acts at
 * once and its note says how to take it back. A disabled trigger (no data loaded) opens nothing.
 */
function destructive(a, ctx, { when, unless, disabled: off = false, key }) {
  // A persistent region outside the data state has nothing to act on yet.
  const disabled = off || (ctx ? !loaded(ctx) : false);
  const c = isObj(a.confirm) && isText(a.confirm.text, 300) && isText(a.confirm.action, 120) ? a.confirm : null;
  if (c && !disabled && ctx) {
    const sid = ids(ctx, `confirm-${key}`);
    const tid = ids(ctx, `confirm-${key}-text`);
    const cancel = isText(c.cancel, 120) ? button(c.cancel, { kind: 'secondary' }) : '';
    return `<details class="pp-op-confirm"${modAttrs({ when, unless })}><summary class="pp-btn" data-kind="danger" data-destructive="confirm" id="${sid}" aria-describedby="${tid}">${e(a.label)}</summary><div class="pp-op-confirm-panel" role="group" aria-labelledby="${sid}"><p class="pp-op-confirm-text" id="${tid}">${icon('alert')}<span>${e(c.text)}</span></p><p class="pp-op-confirm-actions">${button(c.action, { kind: 'danger' })}${cancel}</p></div></details>`;
  }
  const undo = isText(a.undo, 300) && !disabled && ctx ? a.undo : null;
  const nid = undo ? ids(ctx, `undo-${key}`) : '';
  const trigger = button(a.label, { kind: 'danger', disabled, when, unless, data: { destructive: undo ? 'undo' : 'confirm' } });
  return undo ? `${trigger.replace('<button ', `<button aria-describedby="${nid}" `)}<p class="pp-op-undo" id="${nid}"${modAttrs({ when, unless })}>${icon('history')}<span>${e(undo)}</span></p>` : trigger;
}
/** One action of a block: a destructive one goes through `destructive`, the rest are plain buttons. */
const actionControl = (a, ctx, options = {}) => (isDestructive(a) ? destructive(a, ctx, options) : button(a.label, { kind: kindOf(a.kind), ...options, disabled: ctx?.state === 'loading' || options.disabled === true }));
// Region + group + position stays unique even when two translated labels have the same slug.
const actionButtons = (v, ctx, group, extra = {}) => validActions(v)
  .map((a, i) => actionControl(a, ctx, { key: `${group}-${i}`, ...extra })).join('');
const head = (ctx, title, { sub, actions, level = 2, name = 'title' } = {}) => (isText(title, 200)
  ? sectionHeader({ title, level, id: ids(ctx, name), ...(isText(sub, 300) ? { subtitle: sub } : {}), ...(actions ? { actions } : {}) })
  : '');
/** A container that may scroll horizontally is focusable and named so keyboard users can scroll it. */
const scroller = (name) => (isText(name, 200) ? ` role="region" tabindex="0" aria-label="${e(name)}"` : '');
/** A visible marker for required content a shared helper rejected, so a preview never loses it silently. */
function invalidNote(reason, ctx) {
  const text = label(ctx, 'invalid_content', { reason }) ?? reason;
  return `<p class="pp-op-invalid" role="note">${e(text)}</p>`;
}
/**
 * Shared helpers reject malformed input with a TypeError. Strict rendering (the handoff check)
 * rethrows it so render-template can name the region; a preview drops an optional element and marks
 * a required one. Any other error is a defect and always propagates.
 */
function attempt(draw, ctx, { required = false } = {}) {
  try { return draw(); } catch (error) {
    if (!(error instanceof TypeError) || ctx?.strict === true) throw error;
    return required ? invalidNote(String(error.message).slice(0, 120), ctx) : '';
  }
}
const table = (t, ctx, options) => attempt(() => dataTable(t, ctx.labels), ctx, options);
/** A button whose text comes from a label (labels allow 200 characters, buttons 120): a longer label drops the optional button, and strict rendering rejects it. */
/** Accessible name for an add button in a column or lane; falls back to the visible label when the pair would be too long. */
const addName = (add, where) => (`${add}: ${where}`.length <= 200 ? `${add}: ${where}` : undefined);
const labelButton = (text, options, ctx) => attempt(() => {
  if (!isText(text, 120)) throw new TypeError('A button label is longer than 120 characters');
  return button(text, { ...options, disabled: ctx?.state === 'loading' || options.disabled === true });
}, ctx);
/** The note that stands in for a block's actions while the screen is view-only (modifier `read-only`). */
const lockNote = (text) => (isText(text, 300) ? `<p class="pp-op-note" data-when-modifier="read-only">${icon('shield')}<span>${e(text)}</span></p>` : '');
const code = (v) => (isText(v, 40) ? `<span class="pp-op-code">${e(v)}</span>` : '');
const metaLine = (parts, cls = 'pp-op-meta') => {
  const shown = list(parts, 6).filter((p) => isText(p, 200));
  return shown.length ? `<p class="${cls}">${shown.map((p) => `<span>${e(p)}</span>`).join('')}</p>` : '';
};

/** A definition list of record fields. A field is {label, value, role?, tone?}. */
function fieldList(fields, cls = 'pp-op-fields') {
  const rows = list(fields, 24).filter((f) => isObj(f) && isText(f.label, 80) && isText(f.value, 400));
  if (!rows.length) return '';
  return `<dl class="${cls}">${rows.map((f) => {
    const role = ROLES.includes(f.role) ? ` data-role="${f.role}"` : '';
    const value = f.role === 'status' || f.tone !== undefined ? tag(f.value, f.tone) : e(f.value);
    return `<div class="pp-op-field-row"><dt>${e(f.label)}</dt><dd${role}>${value}</dd></div>`;
  }).join('')}</dl>`;
}

/**
 * A field-by-field comparison: field name, earlier value, later value. Used for a record edited
 * elsewhere (yours against the saved version) and for audit changes (before against after).
 * Rows are {field, from, to}; an absent value shows a dash.
 */
function compareTable(rows, heads, caption) {
  const shown = rows.filter((r) => isText(r.field, 120));
  if (!shown.length || !heads.every((h) => isText(h, 200))) return '';
  const cell = (v) => (isText(v, 300) ? e(v) : '<span class="pp-op-empty-value" aria-hidden="true">—</span>');
  return `<div class="pp-op-compare-wrap"${scroller(caption)}><table class="pp-op-diff">${isText(caption, 200) ? `<caption class="pp-sr-only">${e(caption)}</caption>` : ''}<thead><tr>${heads.map((h) => `<th scope="col">${e(h)}</th>`).join('')}</tr></thead><tbody>${shown.map((r) => `<tr><th scope="row">${e(r.field)}</th><td class="pp-op-diff-before">${cell(r.from)}</td><td class="pp-op-diff-after">${cell(r.to)}</td></tr>`).join('')}</tbody></table></div>`;
}

/** Field-by-field comparison for a record edited elsewhere (modifier `conflict`). A view-only screen has no draft to conflict. */
function conflictPanel(conflict, ctx, prefix) {
  if (!isObj(conflict)) return '';
  const title = isText(conflict.title, 200) ? conflict.title : label(ctx, 'conflict_title');
  if (!title) return '';
  const rows = list(conflict.fields, 12).filter((f) => isObj(f) && isText(f.yours, 200) && isText(f.current, 200)).map((f) => ({ field: f.label, from: f.yours, to: f.current }));
  const table = compareTable(rows, [label(ctx, 'conflict_field'), label(ctx, 'conflict_yours'), label(ctx, 'conflict_current')], title);
  const titleId = ids(ctx, `${prefix}-conflict`);
  return `<section class="pp-op-alert" data-tone="warning" role="alert" aria-labelledby="${titleId}" data-when-modifier="conflict" data-unless-modifier="read-only"><h3 class="pp-op-alert-title" id="${titleId}">${e(title)}</h3>${isText(conflict.message, 400) ? `<p>${e(conflict.message)}</p>` : ''}${table}${validActions(conflict.actions).length ? `<div class="pp-op-actions">${actionButtons(conflict.actions, ctx, 'conflict')}</div>` : ''}</section>`;
}

/**
 * Saving: the regular actions hide and one status button takes their place. It is aria-disabled, not
 * disabled, so focus stays on the pending command (VIS-20); the wrapper, shown only while saving, marks the
 * block busy.
 */
function savingButton(text, ctx) {
  const value = isText(text, 120) ? text : label(ctx, 'saving');
  const status = value ? labelButton(value, { kind: 'primary' }, ctx) : '';
  return status ? `<span class="pp-op-busy" aria-busy="true" data-when-modifier="saving">${status.replace('<button ', '<button aria-disabled="true" ')}</span>` : '';
}

/**
 * A block's own actions. The whole row hides while the screen is view-only and, when the block
 * carries a conflict record, while the conflict panel offers its own choices. With `saving`, the
 * buttons give way to one disabled status button while the write is pending.
 */
function actionRow(actions, ctx, { cls = '', conflict = false, saving = false, savingText } = {}) {
  const acts = validActions(actions);
  if (!acts.length) return '';
  const hide = conflict ? 'read-only conflict' : 'read-only';
  return `<div class="pp-op-actions${cls ? ` ${cls}` : ''}" data-unless-modifier="${hide}">${acts.map((a, i) => actionControl(a, ctx, { key: `row-${i}`, unless: saving ? 'saving' : undefined })).join('')}${saving ? savingButton(savingText, ctx) : ''}</div>`;
}

const FIELD_TYPES = ['text', 'number', 'date', 'select', 'textarea', 'radio', 'checkbox-group'];
const fieldName = (f, index) => (SLUG.test(f.id ?? '') ? f.id : `field-${index}`);
/**
 * One form control. Field: {id, label, type, value?, options?, required?, hint?, error?, unit?}.
 * A form renders up to three copies, each with its ids prefixed by `scope`: the clean editable
 * form, the copy shown with modifier `validation` (`invalid`: the field error shows, marks the
 * control invalid and describes it) and the disabled copy shown while saving (`disabled`).
 */
function control(f, ctx, index, { scope = '', disabled = false, invalid = false } = {}) {
  const type = FIELD_TYPES.includes(f.type) ? f.type : 'text';
  const name = fieldName(f, index);
  const id = ids(ctx, `${scope}f-${name}`);
  const hintId = ids(ctx, `${scope}f-${name}-hint`);
  const errorId = ids(ctx, `${scope}f-${name}-error`);
  const off = disabled ? ' disabled' : '';
  const req = f.required === true;
  const hint = isText(f.hint, 300) ? `<p class="pp-op-hint" id="${hintId}">${e(f.hint)}</p>` : '';
  const error = invalid && isText(f.error, 300) ? `<p class="pp-op-error" id="${errorId}">${e(f.error)}</p>` : '';
  const describedBy = [hint ? hintId : '', error ? errorId : ''].filter(Boolean).join(' ');
  const describe = describedBy ? ` aria-describedby="${describedBy}"` : '';
  const ariaInvalid = error ? ' aria-invalid="true"' : '';
  const star = req ? '<span class="pp-op-req" aria-hidden="true">*</span>' : '';
  // The busy copy (saving) shows the values that were submitted, so a pending save never carries an empty required field (UX-R-09).
  const value = disabled && isText(f.submitted, 1000) ? f.submitted : isText(f.value, 1000) ? f.value : '';
  const options = list(f.options, 24).map((o) => (isObj(o) ? o : { label: o })).filter((o) => isText(o.label, 200));
  const invalidAttr = error ? ' data-invalid' : '';
  if (type === 'radio' || type === 'checkbox-group') {
    const input = type === 'radio' ? 'radio' : 'checkbox';
    const choices = options.map((o, i) => {
      const checked = type === 'radio' ? o.label === value : o.checked === true;
      const optionHint = isText(o.hint, 200) ? `<span class="pp-op-choice-hint">${e(o.hint)}</span>` : '';
      return `<label class="pp-op-choice"><input type="${input}" name="${e(id)}" value="${i}"${checked ? ' checked' : ''}${req && type === 'radio' ? ' required' : ''}${type === 'checkbox-group' ? ariaInvalid : ''}${off}><span class="pp-op-choice-text"><span>${e(o.label)}</span>${optionHint}</span></label>`;
    }).join('');
    // The fieldset carries the field id so the validation summary can link to it; a radio set is a radiogroup and owns aria-invalid.
    const group = type === 'radio' ? ` role="radiogroup"${ariaInvalid}` : '';
    return `<fieldset class="pp-op-field" id="${id}" data-type="${type}"${invalidAttr}${group}${describe}><legend class="pp-op-label">${e(f.label)}${star}</legend><div class="pp-op-choices">${choices}</div>${hint}${error}</fieldset>`;
  }
  let input;
  if (type === 'textarea') input = `<textarea class="pp-input pp-op-textarea" id="${id}" rows="3"${req ? ' required' : ''}${describe}${ariaInvalid}${off}>${e(value)}</textarea>`;
  else if (type === 'select') input = `<select class="pp-input" id="${id}"${req ? ' required' : ''}${describe}${ariaInvalid}${off}>${options.map((o) => `<option${o.label === value ? ' selected' : ''}>${e(o.label)}</option>`).join('')}</select>`;
  else input = `<input class="pp-input" id="${id}" type="text"${type === 'number' ? ' inputmode="decimal"' : ''} value="${e(value)}"${req ? ' required' : ''}${describe}${ariaInvalid}${off}>`;
  const unit = isText(f.unit, 20) ? `<span class="pp-op-unit">${e(f.unit)}</span>` : '';
  return `<div class="pp-op-field" data-type="${type}"${invalidAttr}><label class="pp-op-label" for="${id}">${e(f.label)}${star}</label>${unit ? `<div class="pp-op-input-unit">${input}${unit}</div>` : input}${hint}${error}</div>`;
}

/** Read-only rendering of form values (modifier `read-only`). */
function formValues(fields) {
  const rows = fields.map((f) => {
    if (f.type === 'checkbox-group') {
      const on = list(f.options, 24).filter((o) => isObj(o) && o.checked === true && isText(o.label, 200)).map((o) => o.label);
      return on.length ? { label: f.label, value: on.join(', ') } : null;
    }
    return isText(f.value, 400) ? { label: f.label, value: f.unit ? `${f.value} ${f.unit}` : f.value } : null;
  }).filter(Boolean);
  return fieldList(rows, 'pp-op-fields pp-op-fields-stacked');
}

// ---------------------------------------------------------------- chrome

function appbar(block, s, ctx) {
  const brand = isText(s.brand, 80)
    ? `<p class="pp-op-brand"><span class="pp-op-brand-mark" aria-hidden="true">${e(Array.from(s.brand.trim())[0].toUpperCase())}</span><span class="pp-op-brand-name">${e(s.brand)}</span>${isText(s.workspace, 80) ? `<span class="pp-op-workspace">${e(s.workspace)}</span>` : ''}</p>`
    : '';
  const searchId = ids(ctx, 'search');
  const search = isText(s.search_scope, 80)
    ? `<div class="pp-op-appbar-search" role="search" aria-label="${e(s.search_scope)}"><label class="pp-sr-only" for="${searchId}">${e(s.search_scope)}</label>${icon('search') || ''}<input class="pp-input" id="${searchId}" type="search" placeholder="${e(s.search_scope)}"></div>`
    : '';
  const alertsLabel = isText(s.alerts, 12) ? label(ctx, 'notifications_unread', { count: s.alerts }) : null;
  const alerts = alertsLabel ? `<button type="button" class="pp-op-icon-btn" aria-label="${e(alertsLabel)}">${icon('bell')}<span class="pp-op-badge-count" aria-hidden="true">${e(s.alerts)}</span></button>` : '';
  const user = isText(s.user, 120)
    ? `<p class="pp-op-user">${avatarInitials(s.user)}<span class="pp-op-user-text"><span class="pp-op-user-name">${e(s.user)}</span>${isText(s.role, 120) ? `<span class="pp-op-user-role">${e(s.role)}</span>` : ''}</span></p>`
    : '';
  if (!brand && !search && !alerts && !user) return '';
  return `<header class="pp-op-appbar">${brand}${search}${alerts || user ? `<div class="pp-op-appbar-end">${alerts}${user}</div>` : ''}</header>`;
}

function nav(block, s, ctx) {
  const name = isText(s.title, 80) ? s.title : label(ctx, 'nav_label');
  const entry = (item) => {
    const count = isText(item.count, 12) ? `<span class="pp-op-nav-count">${e(item.count)}</span>` : '';
    return `<li><a class="pp-op-nav-item" href="#${slug(item.label)}"${item.active === true ? ' aria-current="page"' : ''}>${icon(item.icon)}<span class="pp-op-nav-label">${e(item.label)}</span>${count}</a></li>`;
  };
  const main = list(s.items, 12).filter((i) => isObj(i) && isText(i.label, 60));
  const more = list(s.secondary, 6).filter((i) => isObj(i) && isText(i.label, 60));
  if (!main.length) return '';
  return `<nav class="pp-op-nav"${name ? ` aria-label="${e(name)}"` : ''}>${isText(s.title, 80) ? `<p class="pp-op-nav-title" aria-hidden="true">${e(s.title)}</p>` : ''}<ul class="pp-op-nav-list">${main.map(entry).join('')}</ul>${more.length ? `<ul class="pp-op-nav-list pp-op-nav-secondary">${more.map(entry).join('')}</ul>` : ''}</nav>`;
}

// ---------------------------------------------------------------- persistent regions

function pageHeader(block, s, ctx) {
  // A single-record screen whose record is gone (state empty) names the collection, not the record, and offers no record actions (UX-R-04).
  const gone = ctx.state === 'empty' && isText(s.empty_title, 200);
  const allCrumbs = list(s.breadcrumb, 5).filter((c) => isText(c, 80));
  const crumbs = gone ? allCrumbs.slice(0, -1) : allCrumbs;
  const crumbLabel = label(ctx, 'breadcrumb');
  const trail = crumbs.length && crumbLabel
    ? `<nav class="pp-op-breadcrumb" aria-label="${e(crumbLabel)}"><ol>${crumbs.map((c, i) => (i === crumbs.length - 1 ? `<li aria-current="page">${e(c)}</li>` : `<li><a href="#${slug(c)}">${e(c)}</a></li>`)).join('')}</ol></nav>`
    : '';
  const viewOnly = label(ctx, 'view_only');
  const readOnly = viewOnly ? `<span class="pp-op-view-only" data-when-modifier="read-only">${tag(viewOnly, 'neutral')}</span>` : '';
  const heading = gone ? s.empty_title : s.title;
  const title = isText(heading, 200) ? `<h1 class="pp-op-title">${e(heading)}</h1>` : '';
  if (!title && !trail) return '';
  const denied = ctx.state === 'permission-denied';
  // An action that works on the loaded data (export, download, mark all as read, edit) is disabled while there is none (UX-R-09).
  const actions = gone ? '' : validActions(s.actions).filter((a) => !(denied && a.restricted === true)).map((a, i) => actionControl(a, ctx, {
    key: `header-${i}`,
    ...(a.restricted === true ? { unless: 'read-only' } : {}),
    ...(a.needs_data === true && !loaded(ctx) ? { disabled: true } : {}),
  })).join('');
  // View only says why, when the screen's blocks do not (UX-R-07).
  const reason = lockNote(s.read_only_note);
  const staleTitle = label(ctx, 'stale_title');
  const refresh = label(ctx, 'refresh');
  const stale = staleTitle
    ? `<div class="pp-op-banner" data-tone="warning" role="status" data-when-modifier="stale"><p>${icon('clock')}<span><strong>${e(staleTitle)}</strong>${isText(s.updated, 200) ? ` ${e(s.updated)}` : ''}</span></p>${refresh ? labelButton(refresh, { kind: 'secondary' }, ctx) : ''}</div>`
    : '';
  return `<div class="pp-op-header">${trail}<div class="pp-op-header-row"><div class="pp-op-identity"><div class="pp-op-title-row">${title}${loaded(ctx) ? statusTag(s.status) : ''}${readOnly}</div>${loaded(ctx) && isText(s.context, 300) ? `<p class="pp-op-context">${e(s.context)}</p>` : ''}${reason}</div>${actions ? `<div class="pp-op-header-actions">${actions}</div>` : ''}</div>${stale}</div>`;
}

function filterToolbar(block, s, ctx) {
  const parts = [];
  if (isObj(s.period) && isText(s.period.text, 80)) {
    const prev = label(ctx, 'period_previous');
    const next = label(ctx, 'period_next');
    const today = label(ctx, 'period_today');
    parts.push(`<div class="pp-op-period">${prev ? labelButton('‹', { aria_label: prev }, ctx) : ''}${next ? labelButton('›', { aria_label: next }, ctx) : ''}<h2 class="pp-op-period-label">${e(s.period.text)}</h2>${today && s.period.today !== false ? labelButton(today, { kind: 'ghost' }, ctx) : ''}</div>`);
  }
  const views = list(s.views, 6).filter((v) => isObj(v) && isText(v.label, 40));
  const viewLabel = label(ctx, 'view_switch');
  if (views.length) parts.push(`<div class="pp-op-segments" role="group"${viewLabel ? ` aria-label="${e(viewLabel)}"` : ''}>${views.map((v) => `<button type="button" class="pp-op-segment"${ctx.state === 'loading' ? ' disabled' : ''} aria-pressed="${v.active === true ? 'true' : 'false'}">${e(v.label)}</button>`).join('')}</div>`);
  const filters = list(s.filters, 8).filter((f) => isObj(f) && isText(f.label, 60)).map((f) => ({ label: f.label, ...(f.active === true ? { active: true } : {}) }));
  const search = isObj(s.search) ? { ...(isText(s.search.value, 120) ? { value: s.search.value } : {}) } : undefined;
  const acts = actionButtons(s.actions, ctx, 'filter');
  if (search || filters.length || acts) parts.push(filterBar({ id: ids(ctx, 'filter'), disabled: ctx.state === 'loading', ...(search ? { search } : {}), filters, ...(acts ? { actions: acts } : {}) }, ctx.labels));
  if (loaded(ctx) && isText(s.summary, 200)) parts.push(`<p class="pp-op-summary" role="status">${e(s.summary)}</p>`);
  return parts.length ? `<div class="pp-op-toolbar">${parts.join('')}</div>` : '';
}

// ---------------------------------------------------------------- data regions

function statStrip(block, s, ctx) {
  const stats = list(s.items, 6).filter((i) => isObj(i) && isText(i.label, 80) && isText(i.value, 40));
  if (!stats.length) return '';
  const title = isText(s.title, 120) ? `<h2 class="pp-sr-only" id="${ids(ctx, 'title')}">${e(s.title)}</h2>` : '';
  return `<div class="pp-op-stats-block">${title}<dl class="pp-op-stats">${stats.map((i) => `<div class="pp-op-stat"><dt>${e(i.label)}</dt><dd class="pp-op-stat-value">${e(i.value)}${isText(i.unit, 30) ? `<span class="pp-op-stat-unit">${e(i.unit)}</span>` : ''}</dd>${isText(i.note, 120) ? `<dd class="pp-op-stat-note">${i.tone !== undefined ? tag(i.note, i.tone) : e(i.note)}</dd>` : ''}</div>`).join('')}</dl></div>`;
}

/** Bulk bar for a selectable collection; nothing to select means no bar, and a view-only screen selects nothing. */
function bulkBar(s, ctx, selected, total, { lock = false } = {}) {
  if (!total) return '';
  const count = label(ctx, 'selected_count', { count: selected });
  const acts = actionButtons(s.bulk_actions, ctx, 'bulk');
  if (!count && !acts) return '';
  const sum = isText(s.bulk_total, 80) ? `<span class="pp-op-bulk-total">${e(s.bulk_total)}</span>` : '';
  // A bulk decision that needs a reason asks for one shared comment, required like a single decision.
  const c = isObj(s.bulk_comment) && isText(s.bulk_comment.label, 120) ? s.bulk_comment : null;
  const hintId = ids(ctx, 'bulk-comment-hint');
  const comment = c ? `<div class="pp-op-bulk-comment"><label class="pp-op-label" for="${ids(ctx, 'bulk-comment')}">${e(c.label)}<span class="pp-op-req" aria-hidden="true">*</span></label><textarea class="pp-input pp-op-textarea" id="${ids(ctx, 'bulk-comment')}" rows="2" required${isText(c.hint, 200) ? ` aria-describedby="${hintId}"` : ''}></textarea>${isText(c.hint, 200) ? `<p class="pp-op-hint" id="${hintId}">${e(c.hint)}</p>` : ''}</div>` : '';
  return `<div class="pp-bulk-bar pp-op-bulk" data-when-modifier="bulk-select"${lock ? ' data-unless-modifier="read-only"' : ''}>${count || sum ? `<p class="pp-bulk-count">${count ? e(count) : ''}${sum}</p>` : ''}${comment}${acts ? `<div class="pp-bulk-actions">${acts}</div>` : ''}</div>`;
}

function inboxList(block, s, ctx) {
  const rows = list(s.items, 24).filter((i) => isObj(i) && isText(i.code, 40) && isText(i.title, 200));
  const target = SLUG.test(s.target ?? '') ? s.target : null;
  const titleId = ids(ctx, 'title');
  if (!rows.length) return '';
  const selected = rows.filter((i) => i.checked === true).length;
  const item = (i) => {
    const select = label(ctx, 'select_row', { record: i.code });
    const badges = list(i.badges, 2).map(statusTag).join('');
    const value = isText(i.value, 40) ? `<span class="pp-op-item-value">${e(i.value)}</span>` : '';
    const body = `<span class="pp-op-item-top">${code(i.code)}${badges}${value}</span><span class="pp-op-item-title">${e(i.title)}</span>${list(i.meta, 4).some((m) => isText(m, 120)) ? `<span class="pp-op-item-meta">${list(i.meta, 4).filter((m) => isText(m, 120)).map((m) => `<span>${e(m)}</span>`).join('')}</span>` : ''}`;
    const main = target
      ? `<a class="pp-op-item-main" href="#${target}"${i.selected === true ? ' aria-current="true"' : ''}>${body}</a>`
      : `<div class="pp-op-item-main">${body}</div>`;
    return `<li class="pp-op-item"${i.selected === true ? ' data-selected' : ''}${i.unread === true ? ' data-unread' : ''}>${select ? `<label class="pp-op-item-select" data-when-modifier="bulk-select" data-unless-modifier="read-only"><input type="checkbox" aria-label="${e(select)}"${i.checked === true ? ' checked' : ''}></label>` : ''}${main}</li>`;
  };
  return `<div class="pp-op-inbox">${head(ctx, s.title, { sub: s.summary })}${bulkBar(s, ctx, selected, rows.length, { lock: true })}<ul class="pp-op-items"${isText(s.title, 200) ? ` aria-labelledby="${titleId}"` : ''}>${rows.map(item).join('')}</ul></div>`;
}

function recordDetail(block, s, ctx) {
  const r = isObj(s.record) ? s.record : {};
  const titleId = ids(ctx, 'title');
  const value = isText(r.value, 60) ? `<p class="pp-op-record-value">${isText(r.value_label, 60) ? `<span>${e(r.value_label)}</span>` : ''}<strong>${e(r.value)}</strong></p>` : '';
  const top = isText(r.code, 40) || r.status ? `<p class="pp-op-record-top">${code(r.code)}${statusTag(r.status)}</p>` : '';
  const identity = isText(r.title, 200) ? `<div class="pp-op-record-head"><div class="pp-op-record-id">${top}<h2 class="pp-op-record-title" id="${titleId}">${e(r.title)}</h2>${metaLine(r.meta)}</div>${value}</div>` : '';
  const fields = fieldList(r.fields);
  if (!identity && !fields) return '';
  const parts = [identity, fields];
  if (isText(s.body, 2000)) parts.push(`<section class="pp-op-subsection">${isText(s.body_title, 120) ? `<h3 class="pp-op-subtitle">${e(s.body_title)}</h3>` : ''}<p class="pp-op-body">${e(s.body)}</p></section>`);
  const lines = isObj(s.lines) ? table(s.lines, ctx) : '';
  if (lines) parts.push(`<section class="pp-op-subsection">${isText(s.lines.caption, 200) ? `<h3 class="pp-op-subtitle">${e(s.lines.caption)}</h3>` : ''}${lines}</section>`);
  const files = list(s.attachments, 12).filter((a) => isObj(a) && isText(a.name, 120));
  const filesTitle = label(ctx, 'attachments');
  if (files.length && filesTitle) parts.push(`<section class="pp-op-subsection"><h3 class="pp-op-subtitle">${e(filesTitle)}</h3><ul class="pp-op-files">${files.map((f) => `<li>${icon('files')}<span class="pp-op-file-name">${e(f.name)}</span>${isText(f.meta, 80) ? `<span class="pp-op-file-meta">${e(f.meta)}</span>` : ''}</li>`).join('')}</ul></section>`);
  const chain = list(s.chain, 8).filter((c) => isObj(c) && isText(c.name, 120));
  const chainTitle = label(ctx, 'approval_chain');
  if (chain.length && chainTitle) parts.push(`<section class="pp-op-subsection"><h3 class="pp-op-subtitle">${e(chainTitle)}</h3><ol class="pp-op-chain">${chain.map((c) => `<li class="pp-op-chain-step">${avatarInitials(c.name)}<span class="pp-op-chain-text"><span class="pp-op-chain-name">${e(c.name)}</span>${isText(c.role, 120) ? `<span class="pp-op-chain-role">${e(c.role)}</span>` : ''}</span><span class="pp-op-chain-status">${statusTag(c.status)}${isText(c.date, 60) ? `<span class="pp-op-chain-date">${e(c.date)}</span>` : ''}</span></li>`).join('')}</ol></section>`);
  const actions = actionRow(s.actions, ctx, { cls: 'pp-op-record-actions', conflict: isObj(s.conflict), saving: true, savingText: s.saving });
  if (actions) parts.push(actions, lockNote(isText(s.read_only_note, 300) ? s.read_only_note : label(ctx, 'read_only_note')));
  return `<article class="pp-op-panel pp-op-record"${identity ? ` aria-labelledby="${titleId}"` : ''}>${conflictPanel(s.conflict, ctx, 'record')}${parts.join('')}</article>`;
}

function formPanel(block, s, ctx) {
  const form = isObj(s.form) ? s.form : { fields: [] };
  const fields = list(form.fields, 24).filter((f) => isObj(f) && isText(f.label, 120));
  if (!fields.length) return '';
  const errors = fields.map((f, i) => ({ f, i })).filter(({ f }) => isText(f.error, 300));
  const footer = actionRow(s.actions, ctx, { cls: 'pp-op-form-actions', conflict: isObj(s.conflict), saving: true, savingText: s.saving });
  // While saving, a disabled, busy copy replaces the editable form, so no control takes input or focus.
  const saves = Boolean(footer);
  const hide = (...extra) => ['read-only', ...(saves ? ['saving'] : []), ...extra].join(' ');
  const copy = (options) => fields.map((f, i) => control(f, ctx, i, options)).join('');
  // Field errors exist only in the validation scenario: the clean form carries no invalid state.
  const live = `<form class="pp-op-form" id="${ids(ctx, 'form')}" data-unless-modifier="${hide(...(errors.length ? ['validation'] : []))}" novalidate>${copy({})}</form>`;
  const invalid = errors.length ? `<form class="pp-op-form" id="${ids(ctx, 'form-invalid')}" data-when-modifier="validation" data-unless-modifier="${hide()}" novalidate>${copy({ scope: 'invalid-', invalid: true })}</form>` : '';
  const busy = saves ? `<form class="pp-op-form" id="${ids(ctx, 'form-saving')}" aria-busy="true" data-when-modifier="saving" data-unless-modifier="read-only" novalidate>${copy({ scope: 'saving-', disabled: true })}</form>` : '';
  const title = label(ctx, 'validation_title');
  const summary = errors.length && title
    ? `<div class="pp-op-alert" data-tone="danger" role="alert" data-when-modifier="validation" data-unless-modifier="${hide()}"><p class="pp-op-alert-title">${e(title)}</p><ul>${errors.map(({ f, i }) => `<li><a href="#${ids(ctx, `invalid-f-${fieldName(f, i)}`)}">${e(f.label)}: ${e(f.error)}</a></li>`).join('')}</ul></div>`
    : '';
  const note = isText(s.read_only_note, 300) ? s.read_only_note : label(ctx, 'read_only_note');
  const readOnly = `<div class="pp-op-readonly" data-when-modifier="read-only">${lockNote(note)}${formValues(fields)}</div>`;
  // How to fill in and what submitting does are editing instructions: a view-only form drops them.
  const policy = isText(s.policy, 400) ? `<p class="pp-op-policy" data-unless-modifier="read-only">${e(s.policy)}</p>` : '';
  const heading = head(ctx, s.title, { sub: s.subtitle }).replace('<p class="pp-section-sub">', '<p class="pp-section-sub" data-unless-modifier="read-only">');
  return `<section class="pp-op-panel pp-op-form-panel"${isText(s.title, 200) ? ` aria-labelledby="${ids(ctx, 'title')}"` : ''}>${heading}${conflictPanel(s.conflict, ctx, 'form')}${summary}${live}${invalid}${busy}${readOnly}${policy}${footer}</section>`;
}

const STAGE_STATES = ['done', 'current', 'upcoming', 'blocked', 'skipped'];
const STAGE_ICON = { done: 'check', current: '', upcoming: '', blocked: 'alert', skipped: 'minus' };
function workflowStages(block, s, ctx) {
  const stages = list(s.stages, 12).filter((st) => isObj(st) && isText(st.name, 120));
  if (!stages.length) return '';
  const titleId = ids(ctx, 'title');
  const step = (st, i) => {
    const state = STAGE_STATES.includes(st.status) ? st.status : 'upcoming';
    const text = label(ctx, `stage_${state}`);
    return `<li class="pp-op-step" data-step="${state}"${state === 'current' ? ' aria-current="step"' : ''}><span class="pp-op-step-marker" aria-hidden="true">${icon(STAGE_ICON[state]) || e(String(i + 1))}</span><div class="pp-op-step-body"><p class="pp-op-step-name">${e(st.name)}</p>${text ? `<p class="pp-op-step-state">${e(text)}${isText(st.date, 60) ? ` · ${e(st.date)}` : ''}</p>` : ''}${isText(st.owner, 120) ? `<p class="pp-op-step-owner">${e(st.owner)}</p>` : ''}${isText(st.note, 300) ? `<p class="pp-op-step-note">${e(st.note)}</p>` : ''}</div></li>`;
  };
  const current = stages.find((st) => st.status === 'current' || st.status === 'blocked');
  const actions = actionRow(s.actions, ctx);
  const sla = isText(s.sla, 300) ? `<p class="pp-op-steps-sla">${icon('clock')}<span>${e(s.sla)}</span></p>` : '';
  const footer = sla || actions ? `<div class="pp-op-steps-foot">${sla}${actions}${actions ? lockNote(label(ctx, 'stage_read_only')) : ''}</div>` : '';
  return `<section class="pp-op-panel pp-op-stages" aria-labelledby="${titleId}">${isText(s.title, 200) ? sectionHeader({ title: s.title, level: 2, id: titleId, ...(isText(s.progress, 120) ? { subtitle: s.progress } : {}) }) : `<h2 class="pp-sr-only" id="${titleId}">${e(current?.name ?? stages[0].name)}</h2>`}<ol class="pp-op-steps">${stages.map(step).join('')}</ol>${footer}</section>`;
}

function activityTimeline(block, s, ctx) {
  const events = list(s.events, 24).filter((ev) => isObj(ev) && DATE.test(ev.time ?? '') && isText(ev.title, 200)).map((ev) => timelineItem({
    time: ev.time, title: ev.title, tone: toneOf(ev.tone),
    ...(isText(ev.time_text, 60) ? { time_text: ev.time_text } : {}), ...(isText(ev.body, 1000) ? { body: ev.body } : {}), ...(isText(ev.actor, 120) ? { actor: ev.actor } : {}),
  }));
  if (!events.length) return '';
  return `<section class="pp-op-panel pp-op-activity"${isText(s.title, 200) ? ` aria-labelledby="${ids(ctx, 'title')}"` : ''}>${head(ctx, s.title)}<ol class="pp-timeline">${events.join('')}</ol>${isText(s.more, 200) ? `<p class="pp-op-more">${e(s.more)}</p>` : ''}</section>`;
}

function taskList(block, s, ctx) {
  const valid = (g) => list(g.items, 24).filter((t) => isObj(t) && isText(t.code, 40) && isText(t.title, 200));
  const groups = list(s.groups, 8).filter((g) => isObj(g) && isText(g.title, 80) && valid(g).length);
  const all = groups.flatMap(valid);
  if (!all.length) return '';
  const selected = all.filter((t) => t.checked === true).length;
  const row = (t) => {
    const select = label(ctx, 'select_row', { record: t.code });
    const done = label(ctx, 'mark_complete', { record: t.code });
    // View-only: the completion box becomes a static mark that still says whether the task is done.
    const state = t.done === true ? label(ctx, 'task_done') : label(ctx, 'task_open');
    const due = isText(t.due, 60) ? (t.due_tone !== undefined ? tag(t.due, t.due_tone) : `<span class="pp-op-task-due-text">${e(t.due)}</span>`) : '';
    return `<li class="pp-op-task"${t.done === true ? ' data-done' : ''}><span class="pp-op-task-controls">${select ? `<label class="pp-op-task-check pp-op-task-select" data-when-modifier="bulk-select" data-unless-modifier="read-only"><input type="checkbox" aria-label="${e(select)}"${t.checked === true ? ' checked' : ''}></label>` : ''}${done ? `<button type="button" class="pp-op-complete" data-unless-modifier="read-only" aria-pressed="${t.done === true}" aria-label="${e(done)}"><span class="pp-op-complete-mark">${icon('check')}</span></button>` : ''}${state ? `<span class="pp-op-task-check pp-op-task-state" data-when-modifier="read-only"${t.done === true ? ' data-done' : ''}>${t.done === true ? icon('check') : ''}<span class="pp-sr-only">${e(state)}</span></span>` : ''}</span><div class="pp-op-task-main"><p class="pp-op-task-title">${code(t.code)}<span>${e(t.title)}</span></p>${metaLine([t.related])}</div><p class="pp-op-task-owner">${isText(t.assignee, 120) ? `${avatarInitials(t.assignee)}<span>${e(t.assignee)}</span>` : ''}</p><p class="pp-op-task-due">${due}</p><p class="pp-op-task-flag">${statusTag(t.priority)}</p></li>`;
  };
  const hl = isText(s.title, 200) ? 'h3' : 'h2';
  const group = (g, gi) => {
    const tasks = valid(g);
    const gid = ids(ctx, `group-${gi}`);
    return `<section class="pp-op-task-group" aria-labelledby="${gid}"><${hl} class="pp-op-group-title" id="${gid}">${e(g.title)}<span class="pp-op-group-count">${tasks.length}</span></${hl}><ul class="pp-op-tasks">${tasks.map(row).join('')}</ul></section>`;
  };
  const note = isText(s.read_only_note, 300) ? s.read_only_note : label(ctx, 'read_only_note');
  return `<div class="pp-op-panel pp-op-task-panel">${head(ctx, s.title, { sub: s.summary })}${lockNote(note)}${bulkBar(s, ctx, selected, all.length, { lock: true })}${groups.map(group).join('')}</div>`;
}

/** Row commands, selection and the bulk bar come from dataTable; styles-ops hides them while the screen is view-only. */
function recordTable(block, s, ctx) {
  const p = isObj(s.pagination) ? s.pagination : null;
  const pager = p ? attempt(() => pagination({ page: p.page, pages: p.pages, ...(p.total !== undefined ? { total: p.total } : {}) }, ctx.labels), ctx) : '';
  // The table is the block's required content: present but malformed, it is marked rather than dropped.
  const grid = s.table !== undefined ? table(s.table, ctx, { required: true }) : '';
  if (!grid) return '';
  const commands = /class="(?:pp-row-actions|pp-bulk-actions)"><button /.test(grid);
  const acts = actionButtons(s.actions, ctx, 'table', { unless: commands ? 'read-only saving' : 'read-only' });
  // dataTable (render-shared) draws row and bulk commands; a danger one is marked for the handoff and described by the consequence note.
  const consequence = isText(s.consequence, 300) && grid.includes('data-kind="danger"') ? s.consequence : null;
  const cid = consequence ? ids(ctx, 'consequence') : '';
  const marked = consequence ? grid.replace(/<button type="button" class="pp-btn" data-kind="danger"/g, (m) => `${m} aria-describedby="${cid}"`) : grid;
  const note = consequence ? `<p class="pp-op-consequence" id="${cid}" data-unless-modifier="read-only saving">${icon('alert')}<span>${e(consequence)}</span></p>` : '';
  // Row and bulk commands hide while a save is pending (styles-ops); the table says why.
  const busyText = commands ? label(ctx, 'table_saving') : null;
  const busy = busyText ? `<p class="pp-op-note" role="status" data-when-modifier="saving" data-unless-modifier="read-only">${icon('clock')}<span>${e(busyText)}</span></p>` : '';
  return `<div class="pp-op-table-region">${head(ctx, s.title, { sub: s.summary, ...(acts ? { actions: acts } : {}) })}${busy}${marked}${note}${pager}</div>`;
}

// ---------------------------------------------------------------- calendars

const minutes = (t) => { const m = TIME.exec(t ?? ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
const eventChip = (ev, kinds) => `<li class="pp-op-event" data-tone="${toneOf(ev.tone)}">${isText(ev.time, 20) ? `<span class="pp-op-event-time">${e(ev.time)}</span>` : ''}<span class="pp-op-event-title">${e(ev.title)}${kindText(kinds, ev) ? ` <span class="pp-op-event-kind">· ${e(kindText(kinds, ev))}</span>` : ''}</span></li>`;

function calendarMonth(block, s, ctx) {
  const kinds = kindsOf(s.legend);
  const weekdays = list(s.weekdays, 7).filter((d) => isObj(d) ? isText(d.short, 12) : isText(d, 12)).map((d) => (isObj(d) ? d : { short: d }));
  const weeks = list(s.weeks, 6).filter((w) => Array.isArray(w));
  if (weekdays.length !== 7 || !weeks.length) return '';
  const caption = isText(s.title, 200) ? s.title : null;
  const day = (d) => {
    if (!isObj(d) || !isText(d.day, 4)) return '<td class="pp-op-day" data-outside></td>';
    const events = list(d.events, 6).filter((ev) => isObj(ev) && isText(ev.title, 120));
    const shown = events.slice(0, 3);
    const extra = events.length - shown.length + (Number.isInteger(d.more) && d.more > 0 ? d.more : 0);
    const more = extra > 0 ? label(ctx, 'more_events', { count: extra }) : null;
    const date = DATE.test(d.date ?? '') ? ` datetime="${d.date}"` : '';
    return `<td class="pp-op-day"${d.outside === true ? ' data-outside' : ''}${d.today === true ? ' data-today' : ''}${d.today === true ? ' aria-current="date"' : ''}><div class="pp-op-day-inner"><p class="pp-op-day-head"><time class="pp-op-day-num"${date}>${e(d.day)}</time>${events.length ? `<span class="pp-op-day-count" aria-hidden="true">${events.length + (Number.isInteger(d.more) && d.more > 0 ? d.more : 0)}</span>` : ''}</p>${shown.length ? `<ul class="pp-op-events">${shown.map((ev) => eventChip(ev, kinds)).join('')}</ul>` : ''}${more ? `<p class="pp-op-day-more">${e(more)}</p>` : ''}</div></td>`;
  };
  return `<div class="pp-op-panel pp-op-month-panel"><table class="pp-op-month">${caption ? `<caption class="pp-sr-only">${e(caption)}</caption>` : ''}<thead><tr>${weekdays.map((d) => `<th scope="col"${isText(d.long, 20) ? ` abbr="${e(d.long)}"` : ''}>${e(d.short)}</th>`).join('')}</tr></thead><tbody>${weeks.map((w) => `<tr>${Array.from({ length: 7 }, (_, i) => day(w[i])).join('')}</tr>`).join('')}</tbody></table>${legend(s.legend)}</div>`;
}

/** Category word per tone, from a calendar legend, so an event is never told apart by colour alone. */
const kindsOf = (items) => new Map(list(items, 6).filter((l) => isObj(l) && isText(l.text, 60)).map((l) => [toneOf(l.tone), l.text]));
const kindText = (kinds, ev) => {
  const kind = kinds.get(toneOf(ev.tone));
  // A legend entry such as 'Annual or parental leave' is already named when the event says 'Annual leave'.
  const parts = kind ? kind.toLowerCase().split(/ or | and /) : [];
  return kind && ![ev.title, ev.meta].some((x) => typeof x === 'string' && parts.some((p) => x.toLowerCase().includes(p))) ? kind : null;
};
const legend = (items) => {
  const shown = list(items, 6).filter((l) => isObj(l) && isText(l.text, 60));
  return shown.length ? `<ul class="pp-op-legend">${shown.map((l) => `<li>${badge(l.text, toneOf(l.tone))}</li>`).join('')}</ul>` : '';
};

const MAX_LANES = 2;
/**
 * Orders a day's placed events ({from, to} in grid rows) by time. Events whose rows overlap form a
 * cluster that splits the day column into side-by-side lanes (first free lane wins). A cluster shows
 * at most MAX_LANES lanes: when it needs more, the last lane becomes one "+N more" item over the rows
 * of the events it holds ({more: [...]}), so nothing is drawn on top of anything else or lost silently.
 * Those events also come back as {overflow: true} items, which only the stacked (narrow) layout shows.
 * Items are returned in time order, the order the stacked layout lists them in.
 */
function laneEvents(items) {
  const sorted = [...items].sort((a, b) => a.from - b.from || a.to - b.to);
  const placed = [];
  let cluster = [];
  let ends = [];
  let clusterEnd = -1;
  const close = () => {
    if (ends.length <= MAX_LANES) {
      for (const x of cluster) x.lanes = ends.length;
      placed.push(...cluster);
    } else {
      const shown = cluster.filter((x) => x.lane < MAX_LANES - 1);
      const more = cluster.filter((x) => x.lane >= MAX_LANES - 1);
      for (const x of shown) x.lanes = MAX_LANES;
      placed.push(...shown, { more: more.map((x) => x.ev), from: Math.min(...more.map((x) => x.from)), to: Math.max(...more.map((x) => x.to)), lane: MAX_LANES - 1, lanes: MAX_LANES });
      placed.push(...more.map(({ ev, from, to }) => ({ ev, from, to, overflow: true, lane: MAX_LANES })));
    }
    cluster = [];
    ends = [];
  };
  for (const x of sorted) {
    if (cluster.length && x.from >= clusterEnd) close();
    let lane = ends.findIndex((end) => end <= x.from);
    if (lane < 0) lane = ends.length;
    ends[lane] = x.to;
    x.lane = lane;
    clusterEnd = cluster.length ? Math.max(clusterEnd, x.to) : x.to;
    cluster.push(x);
  }
  close();
  return placed.sort((a, b) => a.from - b.from || (a.lane ?? 0) - (b.lane ?? 0));
}

function calendarWeek(block, s, ctx) {
  const kinds = kindsOf(s.legend);
  const hours = list(s.hours, 16).filter((h) => minutes(h) !== null);
  const days = list(s.days, 7).filter((d) => isObj(d) && isText(d.label, 40));
  if (hours.length < 2 || !days.length) return '';
  const start = minutes(hours[0]);
  const slots = hours.length * 2;
  const row = (t) => Math.max(1, Math.min(slots, Math.round((minutes(t) - start) / 30) + 1));
  const titleId = ids(ctx, 'title');
  const lines = Array.from({ length: hours.length }, (_, i) => `<li class="pp-op-slot" data-row="${i * 2 + 1}" data-span="2" aria-hidden="true"></li>`).join('');
  const place = ({ from, to, lane, lanes }) => `data-row="${from}" data-span="${to - from}"${lanes > 1 ? ` data-lane="${lane}" data-lanes="${lanes}"` : ''}`;
  const eventItem = (ev, cls, attrs) => `<li class="pp-op-block${cls}" data-tone="${toneOf(ev.tone)}" ${attrs}><p class="pp-op-block-time">${when(ev)}</p><p class="pp-op-block-title">${e(ev.title)}</p>${isText(ev.meta, 120) ? `<p class="pp-op-block-meta">${e(ev.meta)}</p>` : ''}${kindText(kinds, ev) ? `<p class="pp-op-block-kind">${e(kindText(kinds, ev))}</p>` : ''}</li>`;
  const when = (ev) => `<time>${e(ev.start)}</time>–<time>${e(ev.end)}</time>`;
  const item = (x) => {
    if (x.more) {
      // The visible count names how many events share the slot; screen readers also get each one.
      const count = label(ctx, 'more_events', { count: x.more.length }) ?? `+${x.more.length}`;
      return `<li class="pp-op-block pp-op-block-more" data-tone="neutral" ${place(x)}><p class="pp-op-block-title">${e(count)}</p><ul class="pp-sr-only">${x.more.map((ev) => `<li>${when(ev)} ${e(ev.title)}${isText(ev.meta, 120) ? `, ${e(ev.meta)}` : ''}</li>`).join('')}</ul></li>`;
    }
    // An event folded into "+N more" is listed in full once events stack in one column.
    if (x.overflow) return eventItem(x.ev, ' pp-op-block-overflow', `data-row="${x.from}" data-span="${x.to - x.from}"`);
    return eventItem(x.ev, '', place(x));
  };
  const column = (d, di) => {
    const events = list(d.events, 12).filter((ev) => isObj(ev) && isText(ev.title, 120) && minutes(ev.start) !== null && minutes(ev.end) !== null && minutes(ev.end) > minutes(ev.start));
    const did = ids(ctx, `day-${di}`);
    const placed = laneEvents(events.map((ev) => ({ ev, from: row(ev.start), to: row(ev.start) + Math.max(1, row(ev.end) - row(ev.start)) })));
    return `<section class="pp-op-weekday"${d.today === true ? ' data-today' : ''} aria-labelledby="${did}"><h3 class="pp-op-weekday-head" id="${did}">${d.today === true ? `<span aria-current="date">${e(d.label)}</span>` : e(d.label)}</h3><ol class="pp-op-weekday-grid">${lines}${placed.map(item).join('')}</ol></section>`;
  };
  return `<section class="pp-op-panel pp-op-week-panel" aria-labelledby="${titleId}"><h2 class="pp-sr-only" id="${titleId}">${e(isText(s.title, 200) ? s.title : days[0].label)}</h2><div class="pp-op-week" data-slots="${slots}"><ol class="pp-op-hours" aria-hidden="true">${hours.map((h, i) => `<li data-row="${i * 2 + 1}" data-span="2">${e(h)}</li>`).join('')}</ol>${days.map(column).join('')}</div>${legend(s.legend)}</section>`;
}

function calendarAgenda(block, s, ctx) {
  const days = list(s.days, 14).filter((d) => isObj(d) && isText(d.label, 60));
  if (!days.length) return '';
  const day = (d, di) => {
    const events = list(d.events, 12).filter((ev) => isObj(ev) && isText(ev.title, 200));
    const did = ids(ctx, `day-${di}`);
    const date = DATE.test(d.date ?? '') ? ` datetime="${d.date}"` : '';
    return `<li class="pp-op-agenda-day"${d.today === true ? ' data-today' : ''}><h3 class="pp-op-agenda-date" id="${did}"><time${date}>${e(d.label)}</time></h3>${events.length ? `<ul class="pp-op-agenda-events" aria-labelledby="${did}">${events.map((ev) => `<li class="pp-op-agenda-event"><p class="pp-op-agenda-time">${isText(ev.start, 20) ? `<time>${e(ev.start)}</time>` : ''}${isText(ev.end, 20) ? `<span>${e(ev.end)}</span>` : ''}</p><div class="pp-op-agenda-main"><p class="pp-op-agenda-title">${code(ev.code)}<span>${e(ev.title)}</span></p>${metaLine([ev.meta, ev.location])}</div><p class="pp-op-agenda-tag">${statusTag(ev.status)}</p></li>`).join('')}</ul>` : (isText(d.empty, 200) ? `<p class="pp-op-agenda-free">${e(d.empty)}</p>` : '')}</li>`;
  };
  return `<section class="pp-op-panel pp-op-agenda-panel"${isText(s.title, 200) ? ` aria-labelledby="${ids(ctx, 'title')}"` : ''}>${head(ctx, s.title, { sub: s.summary })}<ol class="pp-op-agenda">${days.map(day).join('')}</ol></section>`;
}

// ---------------------------------------------------------------- boards

function card(c, ctx) {
  const badges = list(c.badges, 2).map(statusTag).join('');
  const value = isText(c.value, 40) ? `<span class="pp-op-card-value">${e(c.value)}</span>` : '';
  const foot = isText(c.assignee, 120) || isText(c.due, 60)
    ? `<p class="pp-op-card-foot">${isText(c.assignee, 120) ? `${avatarInitials(c.assignee)}<span class="pp-op-card-owner">${e(c.assignee)}</span>` : ''}${isText(c.due, 60) ? `<span class="pp-op-card-due">${e(c.due)}</span>` : ''}</p>`
    : '';
  const record = isText(c.code, 40) ? c.code : c.title;
  const moveText = label(ctx, 'move_to');
  const move = moveText ? labelButton(moveText, { kind: 'ghost', unless: 'read-only', aria_label: label(ctx, 'move_card', { record }) ?? undefined }, ctx).replace('<button ', '<button aria-haspopup="menu" ') : '';
  return `<li class="pp-op-card"><p class="pp-op-card-top">${code(c.code)}${value}</p><p class="pp-op-card-title"><button type="button" class="pp-op-card-open">${e(c.title)}</button></p>${metaLine(c.meta, 'pp-op-card-meta')}${badges ? `<p class="pp-op-card-tags">${badges}</p>` : ''}${foot}${move ? `<p class="pp-op-card-actions">${move}</p>` : ''}</li>`;
}

function kanbanBoard(block, s, ctx) {
  const columns = list(s.columns, 6).filter((c) => isObj(c) && isText(c.title, 60));
  if (!columns.length) return '';
  const add = label(ctx, 'add_card');
  const lock = label(ctx, 'board_read_only');
  const col = (c, ci) => {
    const cards = list(c.cards, 12).filter((k) => isObj(k) && isText(k.title, 200));
    const cid = ids(ctx, `col-${ci}`);
    const limit = Number.isInteger(c.limit) ? label(ctx, 'column_limit', { limit: c.limit }) : null;
    const over = Number.isInteger(c.limit) && cards.length > c.limit;
    return `<section class="pp-op-column" aria-labelledby="${cid}"><header class="pp-op-column-head"><h3 class="pp-op-column-title" id="${cid}">${e(c.title)}</h3><span class="pp-op-column-count">${cards.length}</span>${limit ? `<span class="pp-op-column-limit"${over ? ' data-over' : ''}>${e(limit)}</span>` : ''}${isText(c.total, 40) ? `<span class="pp-op-column-total">${e(c.total)}</span>` : ''}</header><ol class="pp-op-cards">${cards.map((k) => card(k, ctx)).join('')}</ol>${add ? labelButton(add, { kind: 'ghost', unless: 'read-only', aria_label: addName(add, c.title) }, ctx) : ''}</section>`;
  };
  return `<div class="pp-op-board-region">${head(ctx, s.title, { sub: s.summary })}${lockNote(lock)}<div class="pp-op-board"${scroller(isText(s.title, 200) ? s.title : label(ctx, 'board_label'))}>${columns.map(col).join('')}</div></div>`;
}

function kanbanLanes(block, s, ctx) {
  const columns = list(s.columns, 6).filter((c) => isText(c, 60));
  const lanes = list(s.lanes, 8).filter((l) => isObj(l) && isText(l.title, 80) && Array.isArray(l.cells));
  if (!columns.length || !lanes.length) return '';
  const lock = label(ctx, 'board_read_only');
  const add = label(ctx, 'add_card');
  const cardsAt = (l, i) => list(l.cells[i], 8).filter((k) => isObj(k) && isText(k.title, 200));
  // Each column head carries its card count across lanes, like the columns variant.
  const colHead = (c, i) => `<th scope="col"><span class="pp-op-lanes-col"><span>${e(c)}</span><span class="pp-op-column-count">${lanes.reduce((n, l) => n + cardsAt(l, i).length, 0)}</span></span></th>`;
  const lane = (l) => `<tr><th scope="row" class="pp-op-lane-head"><span class="pp-op-lane-title">${e(l.title)}</span>${isText(l.meta, 120) ? `<span class="pp-op-lane-meta">${e(l.meta)}</span>` : ''}</th>${columns.map((col, i) => {
    const cards = cardsAt(l, i);
    return `<td data-label="${e(col)}"><ol class="pp-op-cards">${cards.map((k) => card(k, ctx)).join('')}</ol>${add && i === 0 ? labelButton(add, { kind: 'ghost', unless: 'read-only', aria_label: addName(add, l.title) }, ctx) : ''}</td>`;
  }).join('')}</tr>`;
  return `<div class="pp-op-board-region">${head(ctx, s.title, { sub: s.summary })}${lockNote(lock)}<div class="pp-op-lanes-wrap"${scroller(isText(s.title, 200) ? s.title : label(ctx, 'board_label'))}><table class="pp-op-lanes" data-columns="${columns.length}">${isText(s.title, 200) ? `<caption class="pp-sr-only">${e(s.title)}</caption>` : ''}<thead><tr><td></td>${columns.map(colHead).join('')}</tr></thead><tbody>${lanes.map(lane).join('')}</tbody></table></div></div>`;
}

// ---------------------------------------------------------------- notifications

function notificationFeed(block, s, ctx) {
  const valid = (g) => list(g.items, 24).filter((n) => isObj(n) && isText(n.title, 200));
  const groups = list(s.groups, 6).filter((g) => isObj(g) && isText(g.title, 80) && valid(g).length);
  const all = groups.flatMap(valid);
  if (!all.length) return '';
  const selected = all.filter((n) => n.checked === true).length;
  const unread = label(ctx, 'unread');
  const item = (n, key) => {
    const select = label(ctx, 'select_row', { record: n.title });
    const act = isObj(n.action) && isText(n.action.label, 60) ? actionControl({ kind: 'ghost', ...n.action }, ctx, { key }) : '';
    return `<li class="pp-op-note-item"${n.unread === true ? ' data-unread' : ''}>${select ? `<label class="pp-op-item-select" data-when-modifier="bulk-select"><input type="checkbox" aria-label="${e(select)}"${n.checked === true ? ' checked' : ''}></label>` : ''}<span class="pp-op-unread-dot" aria-hidden="true"></span>${isText(n.actor, 120) ? avatarInitials(n.actor) : `<span class="pp-op-note-icon">${icon(n.icon) || icon('bell')}</span>`}<div class="pp-op-note-main"><p class="pp-op-note-title">${n.unread === true && unread ? `<span class="pp-sr-only">${e(unread)}: </span>` : ''}${e(n.title)}</p>${isText(n.body, 400) ? `<p class="pp-op-note-body">${e(n.body)}</p>` : ''}${metaLine([n.source, n.time])}</div>${act ? `<div class="pp-op-note-actions">${act}</div>` : ''}</li>`;
  };
  const hl = isText(s.title, 200) ? 'h3' : 'h2';
  const group = (g, gi) => {
    const gid = ids(ctx, `group-${gi}`);
    const notes = valid(g);
    return `<section class="pp-op-note-group" aria-labelledby="${gid}"><${hl} class="pp-op-group-title" id="${gid}">${e(g.title)}</${hl}><ul class="pp-op-notes">${notes.map((n, i) => item(n, `item-${gi}-${i}`)).join('')}</ul></section>`;
  };
  return `<div class="pp-op-panel pp-op-feed">${head(ctx, s.title, { sub: s.summary })}${bulkBar(s, ctx, selected, all.length)}${groups.map(group).join('')}</div>`;
}

function notificationDigest(block, s, ctx) {
  const groups = list(s.groups, 8).filter((g) => isObj(g) && isText(g.title, 80) && list(g.items, 6).some((i) => isObj(i) && isText(i.title, 200)));
  if (!groups.length) return '';
  const hl = isText(s.title, 200) ? 'h3' : 'h2';
  const group = (g, gi) => {
    const gid = ids(ctx, `group-${gi}`);
    const rows = list(g.items, 6).filter((i) => isObj(i) && isText(i.title, 200));
    const act = isObj(g.action) && isText(g.action.label, 60) ? actionControl(g.action, ctx, { key: `digest-${gi}` }) : '';
    return `<section class="pp-op-panel pp-op-digest-group" aria-labelledby="${gid}"><header class="pp-op-digest-head"><span class="pp-op-digest-icon">${icon(g.icon) || icon('bell')}</span><${hl} class="pp-op-group-title" id="${gid}">${e(g.title)}</${hl}>${statusTag(g.count)}</header>${isText(g.summary, 300) ? `<p class="pp-op-digest-summary">${e(g.summary)}</p>` : ''}<ul class="pp-op-digest-items">${rows.map((i) => `<li><p class="pp-op-digest-title">${code(i.code)}<span>${e(i.title)}</span></p>${isText(i.value, 60) ? `<p class="pp-op-digest-value">${e(i.value)}</p>` : ''}${isText(i.note, 120) ? `<p class="pp-op-digest-note">${e(i.note)}</p>` : ''}</li>`).join('')}</ul>${act ? `<div class="pp-op-actions">${act}</div>` : ''}</section>`;
  };
  return `<div class="pp-op-digest">${head(ctx, s.title, { sub: s.summary })}<div class="pp-op-digest-grid">${groups.map(group).join('')}</div></div>`;
}

// ---------------------------------------------------------------- audit and access

/** Audit changes as a before/after comparison. */
const diffTable = (changes, ctx, caption) => compareTable(
  list(changes, 16).filter((c) => isObj(c)).map((c) => ({ field: c.field, from: c.before, to: c.after })),
  [label(ctx, 'diff_field'), label(ctx, 'diff_before'), label(ctx, 'diff_after')], caption);

function changeDetail(block, s, ctx) {
  const r = isObj(s.record) ? s.record : {};
  const titleId = ids(ctx, 'title');
  const title = isText(r.title, 200) ? r.title : null;
  const diff = diffTable(s.changes, ctx, title ?? label(ctx, 'diff_caption'));
  if (!title && !diff) return '';
  return `<article class="pp-op-panel pp-op-change"${title ? ` aria-labelledby="${titleId}"` : ''}>${title ? `<div class="pp-op-record-head"><div class="pp-op-record-id"><p class="pp-op-record-top">${code(r.code)}${statusTag(r.status)}</p><h2 class="pp-op-record-title" id="${titleId}">${e(title)}</h2>${metaLine(r.meta)}</div></div>` : ''}${fieldList(r.fields)}${diff}${isText(s.note, 400) ? `<p class="pp-op-policy">${e(s.note)}</p>` : ''}</article>`;
}

function auditTrail(block, s, ctx) {
  const entriesOf = (d) => list(d.entries, 16).filter((en) => isObj(en) && isText(en.action, 200));
  const days = list(s.days, 12).filter((d) => isObj(d) && isText(d.label, 60) && entriesOf(d).length);
  if (!days.length) return '';
  const caption = label(ctx, 'diff_caption');
  // Each change table is a scrollable region named by its entry and time, so two regions never share a name.
  const tableName = (en, d) => {
    const when = `${d.label} ${isText(en.time_text, 40) ? en.time_text : ''}`.trim();
    const lead = caption ? `${caption}: ` : '';
    return [`${lead}${en.action}, ${when}`, `${lead}${when}`, en.action].find((n) => n.length <= 200);
  };
  const entry = (en, d) => `<li class="pp-op-trail-entry"><p class="pp-op-trail-time">${DATE.test(en.time ?? '') ? `<time datetime="${en.time}">${e(isText(en.time_text, 40) ? en.time_text : en.time)}</time>` : ''}</p><div class="pp-op-trail-main"><p class="pp-op-trail-what">${isText(en.actor, 120) ? `${avatarInitials(en.actor)}<strong>${e(en.actor)}</strong>` : ''}<span>${e(en.action)}</span>${statusTag(en.status)}</p>${metaLine([en.source])}${diffTable(en.changes, ctx, tableName(en, d))}${isText(en.note, 400) ? `<p class="pp-op-trail-note">${e(en.note)}</p>` : ''}</div></li>`;
  const hl = isText(s.title, 200) ? 'h3' : 'h2';
  const day = (d, di) => {
    const did = ids(ctx, `day-${di}`);
    const entries = entriesOf(d);
    return `<li class="pp-op-trail-day"><${hl} class="pp-op-group-title" id="${did}">${e(d.label)}</${hl}><ol class="pp-op-trail-entries" aria-labelledby="${did}">${entries.map((en) => entry(en, d)).join('')}</ol></li>`;
  };
  return `<section class="pp-op-panel pp-op-trail-panel"${isText(s.title, 200) ? ` aria-labelledby="${ids(ctx, 'title')}"` : ''}>${head(ctx, s.title, { sub: s.summary })}<ol class="pp-op-trail">${days.map(day).join('')}</ol></section>`;
}

function permissionMatrix(block, s, ctx) {
  const roles = list(s.roles, 8).filter((r) => isObj(r) && isText(r.name, 80));
  const groups = list(s.groups, 8).filter((g) => isObj(g) && isText(g.name, 80));
  if (!roles.length || !groups.length) return '';
  const granted = label(ctx, 'granted');
  const denied = label(ctx, 'not_granted');
  const permission = label(ctx, 'permission');
  const changedText = label(ctx, 'changed');
  const permsOf = (g) => list(g.permissions, 16).filter((p) => isObj(p) && isText(p.name, 120));
  const all = groups.flatMap(permsOf);
  const changes = all.reduce((n, p) => n + list(p.changed, 8).filter((i) => Number.isInteger(i)).length, 0);
  const errors = all.filter((p) => isText(p.error, 300));
  const actions = actionRow(s.actions, ctx, { conflict: isObj(s.conflict), saving: true, savingText: s.saving });
  const saves = Boolean(actions);
  /**
   * The matrix renders up to three copies of its table, one visible at a time, like the form panel:
   * `live` (editable), `busy` (all checkboxes disabled, while saving) and `view` (modifier `read-only`).
   * In the live copy a row with an error has a clean checkbox and one shown with modifier `validation`
   * that is invalid and described by the row error. Ids are prefixed per copy.
   */
  const cell = (p, role, ri, rowId, mode) => {
    const value = list(p.cells, 8)[ri];
    const on = value === true || isText(value, 40);
    const scope = isText(value, 40) ? value : null;
    if (mode === 'view') {
      const glyph = on ? icon('check') : '<span class="pp-op-perm-none" aria-hidden="true">—</span>';
      const stateText = on ? granted : denied;
      return `<td class="pp-op-perm-cell" data-label="${e(role.name)}"><span class="pp-op-perm-view" data-on="${on}">${glyph}${scope ? `<span class="pp-op-perm-scope">${e(scope)}</span>` : ''}${stateText ? `<span class="pp-sr-only">${e(stateText)}</span>` : ''}</span></td>`;
    }
    const changed = list(p.changed, 8).includes(ri) && Boolean(changedText);
    const rowError = mode === 'live' && isText(p.error, 300);
    // Each checkbox is described by its scope, its unsaved change and, when invalid, its row error.
    const edit = (prefix, { invalid = false, modifiers = '' } = {}) => {
      const scopeId = ids(ctx, `${prefix}${rowId}-${ri}-scope`);
      const changedId = ids(ctx, `${prefix}${rowId}-${ri}-changed`);
      const refs = [scope ? scopeId : '', changed ? changedId : '', invalid ? ids(ctx, `${rowId}-error`) : ''].filter(Boolean).join(' ');
      // An unsaved change is marked by shape (an edit glyph and an inset outline), not by tint alone.
      const mark = changed ? `<span class="pp-op-perm-changed" id="${changedId}">${icon('edit')}<span class="pp-sr-only">${e(changedText)}</span></span>` : '';
      return `<label class="pp-op-perm-edit"${modifiers}><input type="checkbox" aria-label="${e(`${role.name}: ${p.name}`)}"${refs ? ` aria-describedby="${refs}"` : ''}${invalid ? ' aria-invalid="true"' : ''}${on ? ' checked' : ''}${mode === 'busy' ? ' disabled' : ''}>${scope ? `<span class="pp-op-perm-scope" id="${scopeId}">${e(scope)}</span>` : ''}${mark}</label>`;
    };
    const editable = mode === 'busy'
      ? edit('saving-')
      : rowError
        ? edit('', { modifiers: ' data-unless-modifier="validation"' }) + edit('invalid-', { invalid: true, modifiers: ' data-when-modifier="validation"' })
        : edit('');
    return `<td class="pp-op-perm-cell" data-label="${e(role.name)}"${changed ? ' data-changed' : ''}>${editable}</td>`;
  };
  const row = (p, rowId, mode) => {
    const error = mode === 'live' && isText(p.error, 300);
    return `<tr${error ? ' data-invalid' : ''}><th scope="row" class="pp-op-perm-name"><span>${e(p.name)}</span>${isText(p.description, 200) ? `<span class="pp-op-perm-desc">${e(p.description)}</span>` : ''}${error ? `<span class="pp-op-error" id="${ids(ctx, `${rowId}-error`)}" data-when-modifier="validation">${e(p.error)}</span>` : ''}</th>${roles.map((r, ri) => cell(p, r, ri, rowId, mode)).join('')}</tr>`;
  };
  const caption = isText(s.title, 200) ? s.title : permission;
  const grid = (mode) => `<table class="pp-op-matrix">${caption ? `<caption class="pp-sr-only">${e(caption)}</caption>` : ''}<thead><tr><th scope="col" class="pp-op-perm-name">${permission ? e(permission) : ''}</th>${roles.map((r) => `<th scope="col"><span class="pp-op-role-name">${e(r.name)}</span>${isText(r.meta, 60) ? `<span class="pp-op-role-meta">${e(r.meta)}</span>` : ''}</th>`).join('')}</tr></thead>${groups.map((g, gi) => `<tbody><tr class="pp-op-perm-group"><th scope="rowgroup" colspan="${roles.length + 1}"><span>${e(g.name)}</span></th></tr>${permsOf(g).map((p, pi) => row(p, `perm-${gi}-${pi}`, mode)).join('')}</tbody>`).join('')}</table>`;
    // The panel is already a region named by its title; the scrolling table gets its own name.
  const wrapName = caption ? label(ctx, 'matrix_table', { name: caption }) ?? caption : null;
  const wrap = (mode, attrs) => `<div class="pp-table-wrap pp-op-matrix-wrap" role="region" tabindex="0"${wrapName ? ` aria-label="${e(wrapName)}"` : ''}${attrs}>${grid(mode)}</div>`;
  const live = wrap('live', ` data-unless-modifier="${saves ? 'read-only saving' : 'read-only'}"`);
  // While saving, the busy copy (all checkboxes disabled) replaces the live table and says it is busy.
  const busy = saves ? wrap('busy', ' aria-busy="true" data-when-modifier="saving" data-unless-modifier="read-only"') : '';
  const view = wrap('view', ' data-when-modifier="read-only"');
  const vTitle = label(ctx, 'validation_title');
  const summary = errors.length && vTitle ? `<div class="pp-op-alert" data-tone="danger" role="alert" data-when-modifier="validation" data-unless-modifier="${saves ? 'read-only saving' : 'read-only'}"><p class="pp-op-alert-title">${e(vTitle)}</p><ul>${errors.map((p) => `<li>${e(p.name)}: ${e(p.error)}</li>`).join('')}</ul></div>` : '';
  const pending = changes ? label(ctx, 'unsaved_changes', { count: changes }) : null;
  const lock = isText(s.read_only_note, 300) ? s.read_only_note : label(ctx, 'read_only_note');
  const foot = `<div class="pp-op-matrix-foot">${pending ? `<p class="pp-op-pending" data-unless-modifier="read-only">${icon('edit')}<span>${e(pending)}</span></p>` : ''}${actions}${lockNote(lock)}</div>`;
  return `<section class="pp-op-panel pp-op-matrix-panel"${isText(s.title, 200) ? ` aria-labelledby="${ids(ctx, 'title')}"` : ''}>${head(ctx, s.title, { sub: s.summary })}${conflictPanel(s.conflict, ctx, 'matrix')}${summary}${live}${busy}${view}${foot}</section>`;
}

/** Block renderers keyed by the block ids of catalog/ops.json. */
export const OPS_BLOCKS = Object.freeze({
  'blk-op-appbar': appbar,
  'blk-op-nav': nav,
  'blk-op-page-header': pageHeader,
  'blk-op-filter-bar': filterToolbar,
  'blk-op-stat-strip': statStrip,
  'blk-op-inbox-list': inboxList,
  'blk-op-record-detail': recordDetail,
  'blk-op-form-panel': formPanel,
  'blk-op-workflow-stages': workflowStages,
  'blk-op-activity-timeline': activityTimeline,
  'blk-op-task-list': taskList,
  'blk-op-record-table': recordTable,
  'blk-op-calendar-month': calendarMonth,
  'blk-op-calendar-week': calendarWeek,
  'blk-op-calendar-agenda': calendarAgenda,
  'blk-op-kanban-board': kanbanBoard,
  'blk-op-kanban-lanes': kanbanLanes,
  'blk-op-notification-feed': notificationFeed,
  'blk-op-notification-digest': notificationDigest,
  'blk-op-change-detail': changeDetail,
  'blk-op-audit-trail': auditTrail,
  'blk-op-permission-matrix': permissionMatrix,
});
