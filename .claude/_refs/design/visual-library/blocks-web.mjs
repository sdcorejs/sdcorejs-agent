/**
 * Website and landing-page section blocks (architecture PC-002, PC-011; spec AC-010).
 *
 * Every renderer is `render(block, slots, ctx) -> string`: pure, deterministic,
 * escaped, styled only through theme variables (`styles-web.mjs`). An absent
 * slot omits its element. Media slots draw theme-coloured SVG art inside a
 * `role="img"` element named by the slot's `alt`; no external URL is ever used.
 *
 * Primary call to action: the page's conversion control carries
 * `data-cta="primary"`. The hero emits exactly one; the CTA band, the
 * highlighted pricing plan and a contact form with `form.primary_cta: true`
 * repeat it with the same label. Every other action is the secondary or ghost
 * kind, and the site header never carries a primary action.
 *
 * Links and buttons: navigation (every CTA, header, section and plan action)
 * renders as `<a class="pp-btn">`; `<button>` is kept for in-page actions
 * (add to bag) and form submits. A preview never links off the page: the
 * optional `action_href` / `secondary_href` slots and a contact detail's
 * `href` accept only a tel: or mailto: link, and every other link is `#`.
 * Narrow layouts move the header links into a native <details> disclosure.
 *
 * Action labels stay on one line (a wrapped link button stops reading as a
 * control and overflows a 360 px phone), so they are capped: 24 characters for
 * CTA, section, plan and form actions, 20 for the header action and 12 for a
 * product card action. Strict rendering rejects a longer label; a preview shows
 * a visible note in its place. On phones the comparison table becomes one card
 * per plan column.
 *
 * Block-owned item shapes (list and record slots):
 *   site-header    links: [text]
 *   logo-strip     logos: [text]
 *   features       items: [{title, body?, icon?}]
 *   spotlight      points: [text]
 *   steps          steps: [{title, body?, meta?}]
 *   stats          items: [{value, label}]
 *   testimonials   items: [{quote, name, role?, company?}]
 *   team           people: [{name, role, bio?}] (initials avatars only, never photos)
 *   case-study     results: [{value, label}]; quote: {text, name, role?}
 *   pricing        plans: [{name, price, period?, description?, features?: [text], action?, highlighted?, flag?}] (at most one highlighted)
 *   comparison     table: the render-shared dataTable spec
 *   faq            items: [{question, answer, open?}]
 *   contact-form   form: {fields: [field], submit, saving?, privacy?, primary_cta?}; details: [{label, value, icon?, href?}]
 *                  field: {id, label, type: text|email|tel|url|number|select|textarea|checkbox, required?, help?, error?, options?, autocomplete?, width?: half|full, value?}
 *                  A field with an `error` renders twice: the plain field outside the
 *                  validation modifier, and an `aria-invalid` copy that references its
 *                  error only inside it, so assistive technology never meets a hidden error.
 *                  Once any field has an error, every empty required field needs one too
 *                  (strict rendering rejects the gap). The saving modifier swaps in an
 *                  `aria-busy` copy of the form whose submit is `aria-disabled`, not disabled.
 *   product-grid   filters: [{label, active?}]; items: [{name, price, meta?, compare_at?, rating?, reviews?, flag?, media, action?}]
 *   portfolio-grid filters: [{label, active?}]; items: [{title, client?, category?, year?, summary?, media}]
 *   footer         columns: [{title, links: [text]}]; links: [text]
 *   media          {alt, kind?: one of ART_KINDS, tone?: accent|ink|soft|muted}
 *   icon           one of WEB_ICONS
 */
import { escapeText, button, avatarInitials, dataTable, filterBar, sectionHeader } from './render-shared.mjs';
import { formatChartNumber } from './charts.mjs';

const e = escapeText;
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v, max = 2000) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const fail = (message) => { throw new TypeError(message); };
const optText = (v, max) => v === undefined || isText(v, max);
const textList = (value, where, max = 200) => itemsOf(value, where, (x) => isText(x, max));

function itemsOf(value, where, check) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) fail(`${where} must be a list`);
  value.forEach((item, i) => { if (!check(item)) fail(`${where}[${i}] has an invalid shape`); });
  return value;
}

/** Label lookup with {name} substitution. A missing label returns null so the caller omits the element. */
function say(labels, key, vars = {}) {
  const value = isObject(labels) ? labels[key] : undefined;
  if (!isText(value, 200)) return null;
  return value.replace(/\{([a-z_]+)\}/g, (m, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : m));
}

// ---------------------------------------------------------------- icons (one stroke family, 24 px grid)

const ICON_PATHS = Object.freeze({
  alert: 'M12 8v5M12 16.5v.01M10.3 3.9 2.6 17.4A2 2 0 0 0 4.3 20.4h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  bolt: 'M13 3 5 14h6l-1 7 8-11h-6l1-7z',
  card: 'M3 6h18v12H3zM3 10h18M7 15h3',
  chart: 'M5 20V11M11 20V5M17 20v-6M3 20h18',
  chat: 'M4 5h16v11H9l-5 4z',
  check: 'M5 12.5 9.5 17 19 7',
  chevron: 'M6 9l6 6 6-6',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
  doc: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9z',
  layers: 'M12 3 3 8l9 5 9-5zM3 12.5l9 5 9-5M3 16.5l9 5 9-5',
  leaf: 'M5 19c0-8 5-14 15-15 0 10-6 15-14 15zM5 19l7-7',
  lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
  menu: 'M4 7h16M4 12h16M4 17h16',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z',
  pin: 'M12 21s-6-5.5-6-10a6 6 0 0 1 12 0c0 4.5-6 10-6 10zM12 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  return: 'M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3',
  shield: 'M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6z',
  star: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z',
  sync: 'M20 12a8 8 0 0 1-14.5 4.6M4 12a8 8 0 0 1 14.5-4.6M18.5 3v4.6h-4.6M5.5 21v-4.6h4.6',
  truck: 'M3 6h11v10H3zM14 10h4l3 3v3h-7M7.5 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM17.5 19a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
  users: 'M16 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 17.5V19M10 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM20 19v-1.5a3.5 3.5 0 0 0-2.5-3.4M15.5 5.2a3 3 0 0 1 0 5.6',
  wind: 'M3 8h10a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7',
});
const WEB_ICONS = Object.freeze(Object.keys(ICON_PATHS));
const icon = (name) => (Object.hasOwn(ICON_PATHS, name)
  ? `<svg class="pp-web-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${ICON_PATHS[name]}"/></svg>`
  : '');

// ---------------------------------------------------------------- media art (theme-coloured SVG, no external images)

const r = (cls, x, y, w, h, rx = 0) => `<rect class="pp-web-a-${cls}" x="${x}" y="${y}" width="${w}" height="${h}"${rx ? ` rx="${rx}"` : ''}/>`;
const c = (cls, cx, cy, radius) => `<circle class="pp-web-a-${cls}" cx="${cx}" cy="${cy}" r="${radius}"/>`;
const p = (cls, d) => `<path class="pp-web-a-${cls}" d="${d}"/>`;
const grille = () => {
  const rows = [];
  for (let y = 132; y <= 316; y += 16) rows.push(r('grille', 204, y, 72, 6, 3));
  return rows.join('');
};
const dots = () => {
  const out = [];
  for (let row = 0; row < 4; row += 1) for (let col = 0; col < 6; col += 1) out.push(c('dot', 452 + col * 24, 336 + row * 22, 3));
  return out.join('');
};

const ART = Object.freeze({
  window: ['0 0 640 440', [
    r('panel', 24, 24, 592, 392, 14), p('side', 'M25 72h135v343H39a14 14 0 0 1-14-14z'), r('rule', 24, 71, 592, 1.5),
    r('accent', 44, 40, 16, 16, 4), r('line', 68, 44, 72, 8, 4), r('line', 432, 42, 120, 12, 6), c('back', 588, 48, 10),
    r('back', 36, 88, 112, 24, 6), r('accent', 46, 96, 56, 8, 4), r('line', 46, 128, 72, 8, 4), r('line', 46, 156, 64, 8, 4),
    r('line', 46, 184, 80, 8, 4), r('line', 46, 212, 56, 8, 4),
    r('ink', 184, 96, 168, 14, 7), r('line', 184, 120, 240, 8, 4), r('accent', 508, 92, 84, 28, 7),
    r('card', 184, 148, 124, 76, 10), r('line', 200, 164, 64, 8, 4), r('ink', 200, 184, 80, 18, 5),
    r('card', 326, 148, 124, 76, 10), r('line', 342, 164, 72, 8, 4), r('ink', 342, 184, 64, 18, 5),
    r('card', 468, 148, 124, 76, 10), r('line', 484, 164, 56, 8, 4), r('alt', 484, 184, 88, 18, 5),
    r('card', 184, 240, 408, 152, 10), r('line', 200, 256, 96, 8, 4),
    p('area', 'M200 372 244 352 288 358 332 326 376 334 420 302 464 310 508 282 552 290 576 270V376H200z'),
    p('stroke', 'M200 372 244 352 288 358 332 326 376 334 420 302 464 310 508 282 552 290 576 270'),
  ]],
  phone: ['0 0 480 400', [
    c('back', 240, 200, 150), r('ink', 160, 28, 160, 344, 28), r('panel', 168, 36, 144, 328, 21), r('ink', 218, 44, 44, 8, 4),
    r('line', 184, 72, 64, 8, 4), r('ink', 184, 88, 96, 14, 7), r('obj', 184, 116, 112, 88, 12), r('on', 196, 132, 48, 8, 4),
    r('on', 196, 150, 72, 20, 5), c('alt', 196, 232, 10), r('line', 214, 224, 64, 7, 3.5), r('line', 214, 236, 40, 6, 3),
    c('alt2', 196, 268, 10), r('line', 214, 260, 72, 7, 3.5), r('line', 214, 272, 48, 6, 3),
    c('alt', 196, 304, 10), r('line', 214, 296, 56, 7, 3.5), r('line', 214, 308, 36, 6, 3), r('accent', 184, 332, 112, 20, 10),
  ]],
  device: ['0 0 480 400', [
    c('back', 240, 200, 150), p('shadow', 'M156 356a84 10 0 1 0 168 0 84 10 0 1 0-168 0z'), r('obj', 176, 60, 128, 296, 40),
    r('tint', 176, 60, 128, 52, 26), r('on', 212, 82, 56, 6, 3), grille(), c('accent', 240, 338, 5),
  ]],
  tote: ['0 0 480 400', [
    c('back', 240, 210, 150), p('strap', 'M196 152c0-58 88-58 88 0'), p('obj', 'M148 150h184l-16 190q-2 12-14 12H178q-12 0-14-12z'),
    r('tint', 196, 226, 88, 66, 6), c('on', 196, 162, 5), c('on', 284, 162, 5),
  ]],
  backpack: ['0 0 480 400', [
    c('back', 240, 210, 150), p('strap', 'M216 92c0-28 48-28 48 0'), r('obj', 170, 88, 140, 268, 44),
    p('tint', 'M170 164q0-68 70-68t70 68v36H170z'), r('on', 206, 190, 12, 22, 3), r('on', 262, 190, 12, 22, 3),
    r('tint', 196, 256, 88, 74, 14),
  ]],
  duffel: ['0 0 480 400', [
    c('back', 240, 210, 150), p('strap', 'M196 176c0-56 88-56 88 0'), r('obj', 96, 168, 288, 152, 64),
    c('tint', 156, 244, 44), c('tint', 324, 244, 44), r('on', 150, 186, 180, 4, 2), p('shadow', 'M132 334a108 8 0 1 0 216 0 108 8 0 1 0-216 0z'),
  ]],
  pouch: ['0 0 480 400', [
    c('back', 240, 210, 150), r('obj', 128, 150, 224, 136, 28), r('on', 152, 168, 176, 4, 2), r('tint', 128, 238, 224, 48, 24),
    p('strap', 'M352 198h22a14 14 0 0 1 0 28h-22'),
  ]],
  portrait: ['0 0 480 400', [
    c('back', 240, 200, 160), p('obj', 'M120 400c8-100 60-138 120-138s112 38 120 138z'), c('panel', 240, 176, 64),
    p('ink', 'M176 170c0-52 40-68 72-64 44 6 60 36 56 72-12-26-36-36-64-34-30 2-52 10-64 26z'),
  ]],
  abstract: ['0 0 640 440', [
    c('obj', 428, 188, 132), r('alt', 92, 236, 232, 156, 16), r('panel', 116, 92, 256, 152, 14),
    r('ink', 140, 116, 120, 12, 6), r('line', 140, 140, 184, 8, 4), r('line', 140, 158, 148, 8, 4), r('accent', 140, 196, 72, 24, 6),
    p('stroke', 'M40 384c140-80 260 36 560-54'), dots(),
  ]],
  map: ['0 0 640 440', [
    p('land', 'M300 20c60-10 130 20 140 90 8 60-20 120-60 160-30 30-50 60-80 70-30-10-50-40-60-80-12-60-4-140 20-190 10-25 22-44 40-50z'),
    p('land', 'M470 40c50-10 90 20 96 80 6 70-26 130-66 150-30-20-44-70-48-120-4-50-2-90 18-110z'),
    p('land', 'M250 360c30-10 80-8 110 10 40 22 60 50 70 70H210c4-40 16-68 40-80z'),
    p('route', 'M300 240C320 210 340 196 360 180M300 240c-20 50-40 100-50 140M360 180c40-20 100-30 140-40M290 120c20 20 50 40 70 60M250 380c30 6 60 14 80 20'),
    c('pin', 300, 240, 9), c('pin', 360, 180, 9), c('pin', 250, 380, 9), c('pin', 330, 400, 9), c('pin', 500, 140, 9), c('pin', 290, 120, 9),
  ]],
});
const ART_KINDS = Object.freeze(Object.keys(ART));
const ART_TONES = Object.freeze(['accent', 'ink', 'soft', 'muted']);

function media(m, extraClass = '') {
  if (!isObject(m) || !isText(m.alt, 300)) fail('Media needs alt text');
  const kind = ART_KINDS.includes(m.kind) ? m.kind : 'abstract';
  const tone = ART_TONES.includes(m.tone) ? m.tone : 'accent';
  const [box, parts] = ART[kind];
  return `<div class="pp-web-media${extraClass ? ` ${extraClass}` : ''}" role="img" aria-label="${e(m.alt)}" data-art="${kind}" data-art-tone="${tone}"><svg viewBox="${box}" aria-hidden="true" focusable="false">${parts.join('')}</svg></div>`;
}

const LOGO_MARKS = Object.freeze([
  '<circle cx="10" cy="10" r="7"/>',
  '<path d="M10 2.5 17.5 10 10 17.5 2.5 10z"/>',
  '<path d="M10 3 17.5 16.5h-15z"/>',
  '<path d="M3 4h4v12H3zM8 7h4v9H8zM13 10h4v6h-4z"/>',
  '<path d="M10 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14zm0 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6z" fill-rule="evenodd"/>',
  '<path d="M3 17a7 7 0 0 1 14 0zM6 8a4 4 0 0 1 8 0z"/>',
]);
const logoMark = (i) => `<svg class="pp-web-logo-mark" viewBox="0 0 20 20" aria-hidden="true" focusable="false">${LOGO_MARKS[i % LOGO_MARKS.length]}</svg>`;

// ---------------------------------------------------------------- shared section pieces

const section = (name, inner, band = false) => `<div class="pp-web-section pp-web-${name}"${band ? ' data-band="alt"' : ''}><div class="pp-web-wrap">${inner}</div></div>`;
const eyebrow = (v) => (isText(v, 120) ? `<p class="pp-web-eyebrow">${e(v)}</p>` : '');

/** Eyebrow + h2 + lead through the shared sectionHeader. No title: no header at all. */
function head(s, actions) {
  if (!isText(s.title, 200)) return '';
  return `<div class="pp-web-head">${eyebrow(s.eyebrow)}${sectionHeader({ title: s.title, level: 2, ...(isText(s.lead, 300) ? { subtitle: s.lead } : {}), ...(actions ? { actions } : {}) })}</div>`;
}

// Navigation is a link styled as a button; <button> stays for in-page actions and form submits.
// A preview never links off the page: an `*_href` slot is a tel: or mailto: link, otherwise `#`.
const LINK_HREF = /^(?:tel:\+[0-9]{7,15}|mailto:[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)$/;
function hrefOf(value, where) {
  if (value === undefined) return '#';
  if (typeof value !== 'string' || !LINK_HREF.test(value)) fail(`${where} must be a tel: or mailto: link`);
  return value;
}
const linkButton = (text, { kind = 'secondary', href = '#', cta = false } = {}) =>
  `<a class="pp-btn" data-kind="${kind}" href="${e(href)}"${cta ? ' data-cta="primary"' : ''}>${e(text)}</a>`;
const primaryCta = (text) => linkButton(text, { kind: 'primary', cta: true });

// Action labels never wrap (see the header comment), so each one is capped.
const ACTION_MAX = 24;
const HEADER_ACTION_MAX = 20;
const CARD_ACTION_MAX = 12;
/** An optional action: absent renders nothing; a label over the cap throws in strict rendering and is marked in a preview. */
function capped(value, where, ctx, draw, max = ACTION_MAX) {
  if (value === undefined) return '';
  if (isText(value, max)) return draw(value);
  const message = `${where} must be 1 to ${max} characters so it stays on one line`;
  if (ctx?.strict === true) fail(message);
  const intro = say(ctx?.labels, 'web_invalid');
  return `<span class="pp-web-invalid" role="note">${intro ? `${e(intro)} ` : ''}${e(message)}</span>`;
}
function actionRow(s, ctx) {
  const parts = [
    capped(s.primary, 'primary', ctx, primaryCta),
    capped(s.secondary, 'secondary', ctx, (text) => linkButton(text, { href: hrefOf(s.secondary_href, 'secondary_href') })),
  ].filter(Boolean);
  return parts.length ? `<div class="pp-web-actions">${parts.join('')}</div>` : '';
}
const ghostAction = (s, ctx) => {
  const html = capped(s.action, 'action', ctx, (text) => linkButton(text, { kind: 'ghost' }));
  return html ? `<div class="pp-web-actions">${html}</div>` : '';
};
const note = (v, cls = 'pp-web-note') => (isText(v, 300) ? `<p class="${cls}">${e(v)}</p>` : '');
const checks = (items) => (items.length ? `<ul class="pp-web-checks">${items.map((x) => `<li>${icon('check')}<span>${e(x)}</span></li>`).join('')}</ul>` : '');
const brandMark = (brand) => `<span class="pp-web-brand-mark" aria-hidden="true">${e(Array.from(brand.trim())[0].toUpperCase())}</span>`;
const filterItems = (v) => itemsOf(v, 'filters', (f) => isObject(f) && isText(f.label, 60) && (f.active === undefined || typeof f.active === 'boolean'))
  .map((f) => ({ label: f.label, ...(f.active === undefined ? {} : { active: f.active }) }));

// ---------------------------------------------------------------- form fields

const FIELD_TYPES = Object.freeze(['text', 'email', 'tel', 'url', 'number', 'select', 'textarea', 'checkbox']);
const FIELD_ID = /^[a-z][a-z0-9-]{0,31}$/;
const isField = (f) => isObject(f) && FIELD_ID.test(f.id ?? '') && isText(f.label, 160) && FIELD_TYPES.includes(f.type) &&
  (f.required === undefined || typeof f.required === 'boolean') && optText(f.help, 300) && optText(f.error, 200) &&
  optText(f.autocomplete, 40) && (f.width === undefined || ['half', 'full'].includes(f.width)) &&
  (f.options === undefined || (Array.isArray(f.options) && f.options.length <= 24 && f.options.every((o) => isText(o, 120)))) &&
  (f.type !== 'select' || (Array.isArray(f.options) && f.options.length > 0)) &&
  (f.value === undefined || (f.type === 'checkbox' ? typeof f.value === 'boolean' : isText(f.value, 2000)));

function fieldMarkup(f, ctx, { key, invalid, scoped = true }) {
  const id = ctx.ids(`field-${key}`);
  const helpId = f.help ? ctx.ids(`field-${key}-help`) : null;
  const errorId = invalid ? ctx.ids(`field-${key}-error`) : null;
  const described = [helpId, errorId].filter(Boolean).join(' ');
  const attrs = `id="${e(id)}" name="${e(f.id)}"${f.required ? ' required' : ''}${invalid ? ' aria-invalid="true"' : ''}${described ? ` aria-describedby="${e(described)}"` : ''}${f.autocomplete ? ` autocomplete="${e(f.autocomplete)}"` : ''}`;
  const required = f.required ? say(ctx.labels, 'web_required') : null;
  const req = required ? `<span class="pp-web-req">${e(required)}</span>` : '';
  const help = helpId ? `<p class="pp-web-help" id="${e(helpId)}">${e(f.help)}</p>` : '';
  const error = errorId ? `<p class="pp-web-error" id="${e(errorId)}">${icon('alert')}<span>${e(f.error)}</span></p>` : '';
  const scope = f.error && scoped ? (invalid ? ' data-invalid data-when-modifier="validation"' : ' data-unless-modifier="validation"') : '';
  if (f.type === 'checkbox') {
    return `<div class="pp-web-field pp-web-check-field" data-width="full"${scope}><input class="pp-web-checkbox" type="checkbox" ${attrs}${f.value === true ? ' checked' : ''}><label class="pp-web-check-label" for="${e(id)}">${e(f.label)}${req}</label>${help}${error}</div>`;
  }
  let control;
  if (f.type === 'select') {
    const prompt = say(ctx.labels, 'web_select_prompt');
    control = `<select class="pp-input pp-web-select" ${attrs}>${prompt ? `<option value=""${f.value === undefined ? ' selected' : ''}>${e(prompt)}</option>` : ''}${f.options.map((o) => `<option${o === f.value ? ' selected' : ''}>${e(o)}</option>`).join('')}</select>`;
  } else if (f.type === 'textarea') {
    control = `<textarea class="pp-input pp-web-textarea" rows="4" ${attrs}>${e(f.value ?? '')}</textarea>`;
  } else {
    control = `<input class="pp-input" type="${f.type}" ${attrs}${f.value === undefined ? '' : ` value="${e(f.value)}"`}>`;
  }
  return `<div class="pp-web-field" data-width="${f.width === 'half' ? 'half' : 'full'}"${scope}><label class="pp-web-label" for="${e(id)}">${e(f.label)}${req}</label>${control}${help}${error}</div>`;
}

/** A field; one with an error adds its invalid copy, shown only under the validation modifier. */
const field = (f, ctx) => fieldMarkup(f, ctx, { key: f.id, invalid: false })
  + (f.error ? fieldMarkup(f, ctx, { key: `${f.id}-invalid`, invalid: true }) : '');

/** A required field the visitor has not filled in: the validation state must flag it. */
const isEmptyRequired = (f) => f.required === true && (f.type === 'checkbox' ? f.value !== true : f.value === undefined || f.value === '');

// ---------------------------------------------------------------- blocks

export const WEB_BLOCKS = Object.freeze({
  'blk-web-site-header': (block, s, ctx) => {
    const links = textList(s.links, 'links', 60);
    const brand = isText(s.brand, 80) ? `<a class="pp-web-brand" href="#">${brandMark(s.brand)}<span>${e(s.brand)}</span></a>` : '';
    const navName = say(ctx.labels, 'web_nav_primary');
    const navLabel = navName ? ` aria-label="${e(navName)}"` : '';
    const menu = say(ctx.labels, 'web_menu');
    const items = links.map((l) => `<li><a class="pp-web-menu-link" href="#">${e(l)}</a></li>`).join('');
    const nav = links.length ? `<nav class="pp-web-menu-nav"${navLabel}><ul class="pp-web-menu-links">${items}</ul></nav>` : '';
    const signIn = isText(s.sign_in, 60) ? `<a class="pp-web-signin" href="#">${e(s.sign_in)}</a>` : '';
    // Narrow layouts move the links (and, on phones, sign-in) into a native disclosure: it opens
    // without script and exposes its expanded state itself. Only one of the two navs is ever displayed.
    const panelSignIn = signIn ? `<li class="pp-web-menu-signin"><a class="pp-web-menu-link" href="#">${e(s.sign_in)}</a></li>` : '';
    const toggle = links.length && menu
      ? `<details class="pp-web-menu"><summary class="pp-web-menu-toggle">${icon('menu')}<span class="pp-web-menu-label">${e(menu)}</span></summary><div class="pp-web-menu-panel"><nav${navLabel}><ul class="pp-web-menu-panel-links">${items}${panelSignIn}</ul></nav></div></details>`
      : '';
    const action = capped(s.action, 'action', ctx, (text) => linkButton(text, { href: hrefOf(s.action_href, 'action_href') }), HEADER_ACTION_MAX);
    const tools = signIn || action || toggle ? `<div class="pp-web-topbar-tools">${signIn}${action}${toggle}</div>` : '';
    return `<header class="pp-web-topbar"><div class="pp-web-wrap pp-web-topbar-inner">${brand}${nav}${tools}</div></header>`;
  },

  'blk-web-hero': (block, s, ctx) => {
    const art = s.media === undefined ? '' : media(s.media, 'pp-web-hero-media');
    const copy = `${eyebrow(s.eyebrow)}${isText(s.title, 200) ? `<h1 class="pp-web-hero-title">${e(s.title)}</h1>` : ''}${note(s.lead, 'pp-web-lead')}${actionRow(s, ctx)}${note(s.note)}`;
    return `<div class="pp-web-section pp-web-hero" data-media="${art ? 'yes' : 'no'}"><div class="pp-web-wrap pp-web-hero-grid"><div class="pp-web-hero-copy">${copy}</div>${art}</div></div>`;
  },

  'blk-web-logo-strip': (block, s) => {
    const logos = textList(s.logos, 'logos', 60);
    if (!logos.length) return '';
    const title = note(s.title, 'pp-web-logos-title');
    return section('logos', `${title}<ul class="pp-web-logo-list" data-count="${logos.length}">${logos.map((name, i) => `<li class="pp-web-logo">${logoMark(i)}<span>${e(name)}</span></li>`).join('')}</ul>`);
  },

  'blk-web-features': (block, s) => {
    const items = itemsOf(s.items, 'items', (x) => isObject(x) && isText(x.title, 120) && optText(x.body, 400) && (x.icon === undefined || WEB_ICONS.includes(x.icon)));
    const grid = items.length
      ? `<ul class="pp-web-feature-grid" data-count="${items.length}">${items.map((x) => `<li class="pp-web-feature">${x.icon ? `<span class="pp-web-feature-icon">${icon(x.icon)}</span>` : ''}<h3 class="pp-web-feature-title">${e(x.title)}</h3>${note(x.body, 'pp-web-feature-body')}</li>`).join('')}</ul>`
      : '';
    return section('features', `${head(s)}${grid}`);
  },

  'blk-web-spotlight': (block, s, ctx) => {
    const points = textList(s.points, 'points', 160);
    const art = s.media === undefined ? '' : media(s.media);
    const copy = `${eyebrow(s.eyebrow)}${isText(s.title, 200) ? `<h2 class="pp-web-title">${e(s.title)}</h2>` : ''}${note(s.body, 'pp-web-lead')}${checks(points)}${ghostAction(s, ctx)}`;
    return section('spotlight', `<div class="pp-web-split" data-media="${art ? 'yes' : 'no'}"><div class="pp-web-split-copy">${copy}</div>${art}</div>`);
  },

  'blk-web-steps': (block, s) => {
    const steps = itemsOf(s.steps, 'steps', (x) => isObject(x) && isText(x.title, 120) && optText(x.body, 400) && optText(x.meta, 60));
    const list = steps.length
      ? `<ol class="pp-web-step-list" data-count="${steps.length}">${steps.map((x, i) => `<li class="pp-web-step"><span class="pp-web-step-num" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span><h3 class="pp-web-step-title">${e(x.title)}</h3>${note(x.body, 'pp-web-step-body')}${note(x.meta, 'pp-web-step-meta')}</li>`).join('')}</ol>`
      : '';
    return section('steps', `${head(s)}${list}`, true);
  },

  'blk-web-stats': (block, s) => {
    const items = itemsOf(s.items, 'items', (x) => isObject(x) && isText(x.value, 24) && isText(x.label, 160));
    const list = items.length ? `<ul class="pp-web-stat-list" data-count="${items.length}">${items.map((x) => `<li class="pp-web-stat"><p class="pp-web-stat-value">${e(x.value)}</p><p class="pp-web-stat-label">${e(x.label)}</p></li>`).join('')}</ul>` : '';
    return section('stats', `${head(s)}${list}${note(s.source, 'pp-web-source')}`);
  },

  'blk-web-testimonials': (block, s) => {
    const items = itemsOf(s.items, 'items', (x) => isObject(x) && isText(x.quote, 600) && isText(x.name, 120) && optText(x.role, 120) && optText(x.company, 120));
    const who = (x) => [x.role, x.company].filter((v) => isText(v)).join(', ');
    const grid = items.length
      ? `<ul class="pp-web-quote-grid" data-count="${items.length}">${items.map((x) => `<li><figure class="pp-web-quote"><blockquote class="pp-web-quote-text"><p>${e(x.quote)}</p></blockquote><figcaption class="pp-web-quote-by">${avatarInitials(x.name)}<span class="pp-web-quote-who"><span class="pp-web-quote-name">${e(x.name)}</span>${who(x) ? `<span class="pp-web-quote-role">${e(who(x))}</span>` : ''}</span></figcaption></figure></li>`).join('')}</ul>`
      : '';
    return section('testimonials', `${head(s)}${grid}`, true);
  },

  'blk-web-team': (block, s) => {
    const people = itemsOf(s.people, 'people', (x) => isObject(x) && isText(x.name, 120) && isText(x.role, 120) && optText(x.bio, 300));
    const grid = people.length
      ? `<ul class="pp-web-team-grid" data-count="${people.length}">${people.map((x) => `<li class="pp-web-person">${avatarInitials(x.name)}<div class="pp-web-person-who"><h3 class="pp-web-person-name">${e(x.name)}</h3><p class="pp-web-person-role">${e(x.role)}</p></div>${note(x.bio, 'pp-web-person-bio')}</li>`).join('')}</ul>`
      : '';
    return section('team', `${head(s)}${grid}`);
  },

  'blk-web-case-study': (block, s, ctx) => {
    const results = itemsOf(s.results, 'results', (x) => isObject(x) && isText(x.value, 24) && isText(x.label, 160));
    const q = s.quote;
    if (q !== undefined && !(isObject(q) && isText(q.text, 600) && isText(q.name, 120) && optText(q.role, 160))) fail('quote has an invalid shape');
    const art = s.media === undefined ? '' : media(s.media, 'pp-web-case-media');
    const resultList = results.length ? `<ul class="pp-web-results">${results.map((x) => `<li class="pp-web-result"><p class="pp-web-result-value">${e(x.value)}</p><p class="pp-web-result-label">${e(x.label)}</p></li>`).join('')}</ul>` : '';
    const quote = q ? `<figure class="pp-web-case-quote"><blockquote><p>${e(q.text)}</p></blockquote><figcaption>${avatarInitials(q.name)}<span class="pp-web-quote-who"><span class="pp-web-quote-name">${e(q.name)}</span>${q.role ? `<span class="pp-web-quote-role">${e(q.role)}</span>` : ''}</span></figcaption></figure>` : '';
    const copy = `${eyebrow(s.eyebrow)}${isText(s.title, 200) ? `<h2 class="pp-web-title">${e(s.title)}</h2>` : ''}${note(s.summary, 'pp-web-lead')}${resultList}${quote}${ghostAction(s, ctx)}`;
    return section('case', `<div class="pp-web-case-panel" data-media="${art ? 'yes' : 'no'}">${art}<div class="pp-web-case-copy">${copy}</div></div>`);
  },

  'blk-web-pricing': (block, s, ctx) => {
    const plans = itemsOf(s.plans, 'plans', (x) => isObject(x) && isText(x.name, 60) && isText(x.price, 24) && optText(x.period, 60) && optText(x.description, 200) &&
      optText(x.action, 120) && optText(x.flag, 40) && (x.highlighted === undefined || typeof x.highlighted === 'boolean') &&
      (x.features === undefined || (Array.isArray(x.features) && x.features.length <= 12 && x.features.every((f) => isText(f, 120)))));
    if (plans.filter((x) => x.highlighted).length > 1) fail('pricing highlights at most one plan');
    const card = (x, i) => {
      const flag = isText(x.flag, 40) ? `<span class="pp-web-plan-flag">${e(x.flag)}</span>` : '';
      const link = capped(x.action, `plans[${i}].action`, ctx, (text) => (x.highlighted ? primaryCta(text) : linkButton(text)));
      const action = link ? `<div class="pp-web-plan-action">${link}</div>` : '';
      return `<li class="pp-web-plan"${x.highlighted ? ' data-highlighted="true"' : ''}><div class="pp-web-plan-head"><h3 class="pp-web-plan-name">${e(x.name)}</h3>${flag}</div>${note(x.description, 'pp-web-plan-desc')}<p class="pp-web-price"><span class="pp-web-price-value">${e(x.price)}</span>${isText(x.period, 60) ? `<span class="pp-web-price-period">${e(x.period)}</span>` : ''}</p>${action}${checks(x.features ?? [])}</li>`;
    };
    const grid = plans.length ? `<ul class="pp-web-plan-grid" data-count="${plans.length}">${plans.map((x, i) => card(x, i)).join('')}</ul>` : '';
    return section('pricing', `${head(s)}${grid}${note(s.note, 'pp-web-source')}`);
  },

  'blk-web-comparison': (block, s, ctx) => {
    const table = s.table === undefined ? '' : `<div class="pp-web-compare-table">${dataTable(s.table, ctx.labels)}</div>`;
    // Phones show one card per plan column instead of a table that scrolls sideways (dataTable has validated the spec).
    const value = (cell) => (typeof cell === 'number' ? formatChartNumber(cell) : isObject(cell) ? cell.text : cell);
    const plans = table && s.table.rows.length ? s.table.columns.slice(1) : [];
    const cards = plans.length
      ? `<ul class="pp-web-compare-cards">${plans.map((c, i) => `<li class="pp-web-compare-card"><h3 class="pp-web-compare-name">${e(c.label)}</h3><dl class="pp-web-compare-list">${s.table.rows.map((r) => `<div class="pp-web-compare-row"><dt>${e(value(r[0]))}</dt><dd>${e(value(r[i + 1]))}</dd></div>`).join('')}</dl></li>`).join('')}</ul>`
      : '';
    return section('compare', `${head(s)}${table}${cards}${note(s.note, 'pp-web-source')}`);
  },

  'blk-web-faq': (block, s) => {
    const items = itemsOf(s.items, 'items', (x) => isObject(x) && isText(x.question, 200) && isText(x.answer, 1000) && (x.open === undefined || typeof x.open === 'boolean'));
    const list = items.length
      ? `<div class="pp-web-faq-list">${items.map((x) => `<details class="pp-web-faq-item"${x.open ? ' open' : ''}><summary class="pp-web-faq-q"><span>${e(x.question)}</span>${icon('chevron')}</summary><p class="pp-web-faq-a">${e(x.answer)}</p></details>`).join('')}</div>`
      : '';
    return section('faq', `<div class="pp-web-faq-grid"><div class="pp-web-faq-intro">${head(s)}${note(s.note)}</div>${list}</div>`);
  },

  'blk-web-cta-band': (block, s, ctx) => {
    const copy = `${isText(s.title, 200) ? `<h2 class="pp-web-title">${e(s.title)}</h2>` : ''}${note(s.lead, 'pp-web-lead')}`;
    const act = `${actionRow(s, ctx)}${note(s.note)}`;
    return section('band', `<div class="pp-web-band-panel"><div class="pp-web-band-copy">${copy}</div>${act ? `<div class="pp-web-band-act">${act}</div>` : ''}</div>`);
  },

  'blk-web-contact-form': (block, s, ctx) => {
    const details = itemsOf(s.details, 'details', (x) => isObject(x) && isText(x.label, 80) && isText(x.value, 200) && (x.icon === undefined || WEB_ICONS.includes(x.icon)));
    const detailValue = (x) => (x.href === undefined ? e(x.value) : `<a class="pp-web-detail-link" href="${e(hrefOf(x.href, 'details[].href'))}">${e(x.value)}</a>`);
    const f = s.form;
    if (f !== undefined && !(isObject(f) && Array.isArray(f.fields) && f.fields.length <= 16 && f.fields.every(isField) && isText(f.submit, 120) &&
      optText(f.saving, 120) && optText(f.privacy, 300) && (f.primary_cta === undefined || typeof f.primary_cta === 'boolean') &&
      new Set(f.fields.map((x) => x.id)).size === f.fields.length)) fail('form has an invalid shape');
    const detailList = details.length
      ? `<dl class="pp-web-details">${details.map((x) => `<div class="pp-web-detail"><dt>${x.icon ? icon(x.icon) : ''}<span>${e(x.label)}</span></dt><dd>${detailValue(x)}</dd></div>`).join('')}</dl>`
      : '';
    let form = '';
    if (f) {
      const invalid = f.fields.filter((x) => x.error);
      // A validation state flags every empty required field, so the summary and the fields agree.
      const unflagged = invalid.length ? f.fields.filter((x) => isEmptyRequired(x) && !x.error).map((x) => x.id) : [];
      let gap = '';
      if (unflagged.length) {
        const message = `form.fields ${unflagged.join(', ')} are required and empty, so each needs error copy`;
        if (ctx?.strict === true) fail(message);
        const intro = say(ctx.labels, 'web_invalid');
        gap = `<span class="pp-web-invalid" role="note">${intro ? `${e(intro)} ` : ''}${e(message)}</span>`;
      }
      const summaryText = say(ctx.labels, 'web_error_summary');
      const summary = invalid.length && summaryText
        ? `<div class="pp-web-error-summary" role="alert" data-when-modifier="validation">${icon('alert')}<div><p class="pp-web-error-title">${e(summaryText)}</p><ul>${invalid.map((x) => `<li><a href="#${e(ctx.ids(`field-${x.id}-invalid`))}">${e(x.error)}</a></li>`).join('')}</ul></div></div>`
        : '';
      const submit = capped(f.submit, 'form.submit', ctx, (text) => button(text, { kind: 'primary', type: 'submit', ...(f.primary_cta ? { data: { cta: 'primary' } } : {}) }));
      // While sending, the form copy reports aria-busy and its submit stays focusable: aria-disabled, never disabled.
      const saving = capped(f.saving ?? f.submit, f.saving === undefined ? 'form.submit' : 'form.saving', ctx, (text) => `<button type="submit" class="pp-btn" data-kind="primary" aria-disabled="true">${e(text)}</button>`);
      const status = say(ctx.labels, 'web_saving_status');
      const statusLine = status ? `<p class="pp-web-saving" role="status">${e(status)}</p>` : '';
      const privacy = note(f.privacy, 'pp-web-privacy');
      const idle = `<form class="pp-web-form" novalidate data-unless-modifier="saving">${gap}${summary}<div class="pp-web-form-grid">${f.fields.map((x) => field(x, ctx)).join('')}</div><div class="pp-web-form-foot">${submit}${privacy}</div></form>`;
      const busy = `<form class="pp-web-form" novalidate aria-busy="true" data-when-modifier="saving"><div class="pp-web-form-grid">${f.fields.map((x) => fieldMarkup(x, ctx, { key: `${x.id}-saving`, invalid: false, scoped: false })).join('')}</div><div class="pp-web-form-foot">${saving}${statusLine}${privacy}</div></form>`;
      form = idle + busy;
    }
    return section('contact', `<div class="pp-web-contact-grid"><div class="pp-web-contact-intro">${head(s)}${detailList}</div>${form}</div>`);
  },

  'blk-web-product-grid': (block, s, ctx) => {
    const items = itemsOf(s.items, 'items', (x) => isObject(x) && isText(x.name, 120) && isText(x.price, 24) && optText(x.meta, 120) && optText(x.compare_at, 24) &&
      optText(x.rating, 8) && optText(x.reviews, 12) && optText(x.flag, 40) && optText(x.action, 60) && isObject(x.media));
    const filters = filterItems(s.filters);
    const all = capped(s.action, 'action', ctx, (text) => linkButton(text, { kind: 'ghost' })) || undefined;
    const card = (x, i) => {
      const was = isText(x.compare_at, 24) ? say(ctx.labels, 'web_price_was', { price: x.compare_at }) : null;
      const rating = isText(x.rating, 8) && isText(x.reviews, 12) ? say(ctx.labels, 'web_rating', { rating: x.rating, count: x.reviews }) : null;
      return `<li class="pp-web-product"><div class="pp-web-product-media">${media(x.media)}${isText(x.flag, 40) ? `<span class="pp-web-flag">${e(x.flag)}</span>` : ''}</div>`
        + `<div class="pp-web-product-body"><h3 class="pp-web-product-name"><a href="#">${e(x.name)}</a></h3>${note(x.meta, 'pp-web-product-meta')}`
        + `<p class="pp-web-product-price"><span>${e(x.price)}</span>${was ? `<s class="pp-web-was"><span class="pp-sr-only">${e(was)}</span><span aria-hidden="true">${e(x.compare_at)}</span></s>` : ''}</p>`
        + `${rating ? `<p class="pp-web-rating">${icon('star')}<span>${e(rating)}</span></p>` : ''}${capped(x.action, `items[${i}].action`, ctx, (text) => button(text, { kind: 'secondary' }), CARD_ACTION_MAX)}</div></li>`;
    };
    const grid = items.length ? `<ul class="pp-web-product-grid">${items.map((x, i) => card(x, i)).join('')}</ul>` : '';
    return section('products', `${head(s, all)}${filters.length ? filterBar({ filters }, ctx.labels) : ''}${grid}`);
  },

  'blk-web-portfolio-grid': (block, s, ctx) => {
    const items = itemsOf(s.items, 'items', (x) => isObject(x) && isText(x.title, 120) && optText(x.client, 120) && optText(x.category, 60) && optText(x.year, 12) && optText(x.summary, 400) && isObject(x.media));
    const filters = filterItems(s.filters);
    const card = (x) => {
      const meta = [x.client, x.category, x.year].filter((v) => isText(v)).join(' / ');
      return `<li class="pp-web-work">${media(x.media)}${meta ? `<p class="pp-web-work-meta">${e(meta)}</p>` : ''}<h3 class="pp-web-work-title"><a href="#">${e(x.title)}</a></h3>${note(x.summary, 'pp-web-work-summary')}</li>`;
    };
    const grid = items.length ? `<ul class="pp-web-work-grid">${items.map(card).join('')}</ul>` : '';
    return section('portfolio', `${head(s)}${filters.length ? filterBar({ filters }, ctx.labels) : ''}${grid}`);
  },

  'blk-web-footer': (block, s, ctx) => {
    const columns = itemsOf(s.columns, 'columns', (x) => isObject(x) && isText(x.title, 60) && Array.isArray(x.links) && x.links.length <= 12 && x.links.every((l) => isText(l, 60)));
    const links = textList(s.links, 'links', 60);
    const navName = say(ctx.labels, 'web_nav_footer');
    const brand = isText(s.brand, 80) ? `<p class="pp-web-brand">${brandMark(s.brand)}<span>${e(s.brand)}</span></p>` : '';
    const intro = brand || isText(s.tagline, 300) ? `<div class="pp-web-foot-brand">${brand}${note(s.tagline, 'pp-web-foot-tagline')}</div>` : '';
    const nav = columns.length
      ? `<nav class="pp-web-foot-nav"${navName ? ` aria-label="${e(navName)}"` : ''}>${columns.map((col) => `<div class="pp-web-foot-col"><h2 class="pp-web-foot-title">${e(col.title)}</h2><ul>${col.links.map((l) => `<li><a href="#">${e(l)}</a></li>`).join('')}</ul></div>`).join('')}</nav>`
      : '';
    const bottom = isText(s.legal, 300) || links.length
      ? `<div class="pp-web-foot-bottom">${note(s.legal, 'pp-web-foot-legal')}${links.length ? `<ul class="pp-web-foot-links">${links.map((l) => `<li><a href="#">${e(l)}</a></li>`).join('')}</ul>` : ''}</div>`
      : '';
    return `<footer class="pp-web-foot"><div class="pp-web-wrap">${intro || nav ? `<div class="pp-web-foot-grid">${intro}${nav}</div>` : ''}${bottom}</div></footer>`;
  },
});
