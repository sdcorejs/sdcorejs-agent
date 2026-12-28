// Composes a design.json (PC-005) into a self-contained preview document or a scoped fragment.
// Base states are drawn by the region wrapper, modifiers by blocks (PC-011); theme, state, viewport
// and modifier switches share one fixed, hashed script (B-003).
import { createHash } from 'node:crypto';
import {
  escapeText as e, loadCatalogV2, loadThemeV2, applyTokenOverrides, validateDesign, createPatternPreview,
  PREVIEW_LABELS, BASE_STATES, drawnModifiers, DEFAULT_THEME_BY_PROFILE, libraryRevision, loadContentPacks,
} from './library.mjs';
import { renderPatternDocument, renderPattern } from './render-pattern.mjs';
import { PATTERN_STYLES, CRAFT_RENDER_STATUS_TONES } from './styles.mjs';
import { resolveTheme, themeCssVariables, contrastRatio } from './tokens.mjs';
import { SHARED_STYLES, SHARED_LABELS } from './render-shared.mjs';
import { CHART_STYLES } from './charts.mjs';
import { renderBlock } from './blocks.mjs';
import { OPS_STYLES } from './styles-ops.mjs';
import { DASHBOARD_STYLES } from './styles-dashboard.mjs';
import { WEB_STYLES } from './styles-web.mjs';

export const CHROME_REGION_IDS = Object.freeze(['appbar', 'nav', 'footer']);
export const PERSISTENT_REGION_IDS = Object.freeze(['header', 'filters', 'toolbar']);
export const PROFILE_STYLES = Object.freeze({ ops: OPS_STYLES, dashboard: DASHBOARD_STYLES, web: WEB_STYLES });
const NON_DATA_STATES = BASE_STATES.filter((s) => s !== 'data');
const LEGACY_FONT = Object.freeze({ serif: 'serif', monospace: 'mono', 'sans-serif': 'sans' });

// Frame scaffolding shared by every profile. No colour, font-size or shadow literal (B-002).
export const FRAME_STYLES = `
.pp-frame{background:var(--pp-bg);color:var(--pp-text);margin-inline:auto;width:100%;min-height:100%}
.pp-frame[data-viewport="tablet"]{max-width:768px}
.pp-frame[data-viewport="mobile"]{max-width:390px}
.pp-layout{display:grid;min-height:100%;align-content:start}
.pp-content,.pp-region{min-width:0}
.pp-frame:not([data-state="data"]) [data-data-region]{display:none!important}
.pp-frame[data-state="permission-denied"] :is([data-region="header"],[data-region="toolbar"]) :is(button,.pp-btn),.pp-frame[data-state="permission-denied"] [data-region="filters"]{display:none!important}
.pp-frame ::placeholder{color:var(--pp-muted);opacity:1}
.pp-frame[data-mode="dark"]{color-scheme:dark}
.pp-state-panel{display:none;justify-items:center;gap:var(--pp-space-2);padding:var(--pp-space-8) var(--pp-space-4);text-align:center;color:var(--pp-muted)}
.pp-state-panel h2{margin:0;color:var(--pp-text);font-size:var(--pp-type-5);font-family:var(--pp-font-heading)}
.pp-state-panel p{margin:0;max-width:40ch;font-size:var(--pp-type-3)}
${NON_DATA_STATES.map((s) => `.pp-frame[data-state="${s}"] [data-state-panel="${s}"]{display:grid}`).join('\n')}
`;

const DOC_STYLES = `
html,body{margin:0;min-height:100%;background:Canvas;color:CanvasText}
.pp-doc-controls{display:flex;flex-wrap:wrap;gap:.75rem;align-items:center;padding:.5rem .75rem;font:.8125rem/1.4 system-ui,sans-serif;border-bottom:1px solid GrayText}
.pp-doc-controls label{display:inline-flex;gap:.375rem;align-items:center}
.pp-doc-controls fieldset{display:inline-flex;flex-wrap:wrap;gap:.25rem .5rem;border:0;margin:0;padding:0;min-width:0;max-width:100%}
.pp-doc-controls legend{float:left;margin-inline-end:.375rem}
`;

// Inert templates hold only distinct alternate renderings of persistent regions.
// Swap the actual nodes so going back restores edits, including filter values.
export function setDesignState(frame, state) {
  for (const slot of frame.querySelectorAll('template[data-for-region]')) {
    if (!slot.dataset.states.split(' ').includes(state)) continue;
    const region = frame.querySelector('[data-region="' + slot.dataset.forRegion + '"]');
    const previous = Array.from(region.childNodes);
    region.replaceChildren(slot.content);
    slot.content.append(...previous);
    const old = region.dataset.states;
    region.dataset.states = slot.dataset.states;
    slot.dataset.states = old;
  }
  frame.dataset.state = state;
}

export const DESIGN_SCRIPT = `(function(){"use strict";
${setDesignState}
document.querySelectorAll("[data-design-root]").forEach(root => {
  const frame = root.querySelector(".pp-frame");
  const mods = Array.from(root.querySelectorAll("[data-set=modifiers]"));
  const initialModifiers = frame.dataset.modifiers;
  function applyModifiers() {
    if (!mods.length) {
      frame.dataset.modifiers = frame.dataset.state === "data" ? initialModifiers : "";
      return;
    }
    for (const mod of mods) mod.disabled = frame.dataset.state !== "data";
    frame.dataset.modifiers = mods.filter(x => !x.disabled && x.checked).map(x => x.value).join(" ");
  }
  applyModifiers();
  root.querySelectorAll("[data-set]").forEach(c => c.addEventListener("change", () => {
    const key = c.dataset.set;
    if (key === "state") setDesignState(frame, c.value);
    else if (key !== "modifiers") frame.dataset[key] = c.value;
    if (key === "theme") {
      const { mode, density, expressive } = c.selectedOptions[0].dataset;
      Object.assign(frame.dataset, { mode, density, expressive });
    }
    applyModifiers();
  }));
});})();`;
const SCRIPT_HASH = createHash('sha256').update(DESIGN_SCRIPT).digest('base64');

const sha = (text) => createHash('sha256').update(text).digest('hex');
const flags = (r) => Object.entries(r.expressiveness).filter(([, on]) => on).map(([k]) => k.replaceAll('_', '-')).join(' ');

function pointer(doc, path) {
  if (path === '') return doc;
  return path.slice(1).split('/').map((s) => s.replaceAll('~1', '/').replaceAll('~0', '~'))
    .reduce((node, key) => (node !== null && typeof node === 'object' && Object.hasOwn(node, key) ? node[key] : undefined), doc);
}

/** The design's own theme with token overrides applied. */
export function designTheme(design, { catalog } = {}) {
  const base = design.theme.id !== undefined ? loadThemeV2(design.theme.id, { catalog }) : design.theme.inline;
  return applyTokenOverrides(base, design.overrides.tokens);
}

/** 13 flat legacy tokens for a legacy_pattern delegate; font maps from the stack's generic family. */
export function legacyTokens(theme, { mode = 'light' } = {}) {
  const r = resolveTheme(theme, { mode });
  const generic = r.typography.family.body.split(',').map((s) => s.trim()).reverse().find((s) => Object.hasOwn(LEGACY_FONT, s));
  return {
    ...Object.fromEntries(['bg', 'surface', 'text', 'muted', 'border', 'accent', 'accent_text', 'soft'].map((k) => [k, r.colors[k]])),
    font: LEGACY_FONT[generic] ?? 'sans',
    // The legacy stylesheet keeps light tone backgrounds in every mode, so a status colour that misses 4.5:1
    // on its tone background (a dark-mode foreground) falls back to the stylesheet's own tone text.
    ...Object.fromEntries(['success', 'warning', 'danger', 'info'].map((k) => {
      const tone = CRAFT_RENDER_STATUS_TONES[k];
      return [k, contrastRatio(r.status[k].fg, tone.background) >= 4.5 ? r.status[k].fg : tone.text];
    })),
  };
}

function prepare(design, catalog) {
  const cat = catalog ?? loadCatalogV2();
  const errors = validateDesign(design, { catalog: cat });
  if (errors.length) throw new TypeError(errors.join('; '));
  const template = cat.templates.find((t) => t.id === design.template.id);
  const variant = template.variants?.find((v) => v.id === design.template.variant);
  return { cat, template, variant, theme: designTheme(design, { catalog: cat }) };
}

function labelsFor(design, cat, profile) {
  const english = /^en(?:-|$)/i.test(design.locale);
  return english ? { ...PREVIEW_LABELS, ...SHARED_LABELS, ...cat.labels[profile], ...design.labels } : { ...design.labels };
}

function themeBlock(selector, theme, mode) {
  const vars = themeCssVariables(theme, { mode });
  return `${selector}{${Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(';')}}`;
}

// A state panel takes its heading from state_<state>_title (else the state name), its text from
// state_<state> and one next step from state_<state>_action: the way out of an empty list, a
// request for access, or (for an error) the retry control.
function copyOf(labels, s) {
  const key = s.replaceAll('-', '_');
  return { title: labels[`state_${key}_title`] ?? labels[s], body: labels[`state_${key}`], next: labels[`state_${key}_action`] ?? (s === 'error' ? labels.retry : undefined) };
}

function hasPanel(labels, state) {
  const { title, body } = copyOf(labels, state);
  return Boolean(title || body);
}

function statePanels(labels, states) {
  return NON_DATA_STATES.filter((s) => states.includes(s) && hasPanel(labels, s)).map((s) => {
    const { title, body, next } = copyOf(labels, s);
    const action = next ? `<button type="button" class="pp-btn" data-kind="secondary" data-state-action="${s === 'error' ? 'retry' : s}">${e(next)}</button>` : '';
    return `<section class="pp-state-panel" data-state-panel="${s}" role="status">${title ? `<h2>${e(title)}</h2>` : ''}${body ? `<p>${e(body)}</p>` : ''}${action}</section>`;
  }).join('');
}

/** The copy each non-data state panel of a block-rendered design shows: heading, text and one next step. */
export function stateCopy(design, { catalog } = {}) {
  const cat = catalog ?? loadCatalogV2();
  const template = cat.templates.find((t) => t.id === design.template.id);
  const labels = labelsFor(design, cat, template.profile);
  return Object.fromEntries(NON_DATA_STATES.filter((s) => template.states.includes(s)).map((s) => {
    const { title, body, next } = copyOf(labels, s);
    return [s, { title: title ?? null, text: body ?? null, action: next ?? null }];
  }));
}

export { drawnModifiers };

// Embedded previews share the host document's main landmark.
export const embeddedDesign = (html, title) => html.replace('<main class="pp-content">', () => `<div class="pp-content" role="region" aria-label="${e(`${title} preview content`)}">`).replace(/<\/main>(?![\s\S]*<\/main>)/, '</div>');

function frame(design, prepared, { prefix, strict = false, interactive = false }) {
  const { cat, template, variant, theme } = prepared;
  const r = resolveTheme(theme, { mode: design.mode });
  const labels = labelsFor(design, cat, template.profile);
  const blocks = new Map(cat.blocks.map((b) => [b.id, b]));
  const base = design.state.base;
  const slotsByState = [];
  const regions = variant.regions.map((region) => {
    const slots = pointer(design.content, region.bind ?? `/regions/${region.id}`) ?? {};
    const persistent = PERSISTENT_REGION_IDS.includes(region.id);
    const render = (state) => {
      const ctx = Object.freeze({ labels, locale: design.locale, profile: template.profile, viewport: design.viewport, state, strict, ids: (name) => `${prefix}${region.id}-${name}`, regionId: (id) => `${prefix}${id}` });
      try {
        return renderBlock(blocks.get(region.block), slots, ctx);
      } catch (error) {
        if (strict && error instanceof TypeError) throw new TypeError(`Region ${region.id} (${region.block}): ${error.message}`);
        throw error;
      }
    };
    // Hidden data regions are revealed as-is. Only persistent regions swap state-specific markup.
    const dataOnly = !persistent && !region.persistent && !CHROME_REGION_IDS.includes(region.id);
    const html = render(dataOnly ? 'data' : base);
    let states = '';
    if (interactive && persistent) {
      const groups = new Map([[html, [base]]]);
      for (const state of BASE_STATES) {
        if (state === base || !template.states.includes(state)) continue;
        const alternate = render(state);
        if (!groups.has(alternate)) groups.set(alternate, []);
        groups.get(alternate).push(state);
      }
      if (groups.size > 1) {
        states = ` data-states="${groups.get(html).join(' ')}"`;
        groups.delete(html);
        for (const [alternate, names] of groups) {
          slotsByState.push(`<template data-for-region="${e(region.id)}" data-states="${names.join(' ')}">${alternate}</template>`);
        }
      }
    }
    const attrs = `class="pp-region" id="${e(`${prefix}${region.id}`)}" data-region="${e(region.id)}" data-block="${e(region.block)}"`;
    if (CHROME_REGION_IDS.includes(region.id)) return { chrome: true, html: `<div ${attrs} data-chrome>${html}</div>` };
    // A region the variant marks persistent (static page content) stays in every state.
    const data = dataOnly ? ' data-data-region' : '';
    return { chrome: false, html: `<section ${attrs}${data}${states}>${html}</section>` };
  });
  const first = regions.findIndex((x) => !x.chrome);
  const before = regions.slice(0, first < 0 ? regions.length : first).filter((x) => x.chrome).map((x) => x.html).join('');
  const after = regions.filter((x, i) => first >= 0 && i > first && x.chrome).map((x) => x.html).join('');
  // State panels follow the first data region, so they read where the data was, in document and focus order.
  const content = regions.filter((x) => !x.chrome);
  const panels = statePanels(labels, template.states);
  if (base !== 'data' && !hasPanel(labels, base)) {
    throw new TypeError(`Design state ${base} has no panel content for locale ${design.locale}`);
  }
  const at = content.findIndex((x) => x.html.includes(' data-data-region'));
  const main = `<main class="pp-content">${content.map((x, i) => x.html + (i === at ? panels : '')).join('')}${at < 0 ? panels : ''}</main>`;
  const modifiers = base === 'data' ? design.state.modifiers : [];
  // A preview opened on loading still needs toggles used by its cached data header.
  const available = drawnModifiers(template, variant, cat, main + slotsByState.join(''));
  for (const name of modifiers) {
    if (!available.includes(name)) throw new TypeError(`Design modifier ${name} has no matching content in ${template.id}/${variant.id}`);
  }
  return {
    available,
    r, labels,
    html: `<div class="pp-frame" data-profile="${template.profile}" data-theme="${e(theme.id)}" data-mode="${r.mode}" data-density="${r.density}" data-expressive="${flags(r)}" data-viewport="${design.viewport}" data-state="${base}" data-modifiers="${e(modifiers.join(' '))}">`
      + `<div class="pp-layout" data-layout="${e(template.layout_family)}" data-template="${e(template.id)}" data-variant="${e(variant.id)}">${before}${main}${after}</div>${slotsByState.join('')}</div>`,
  };
}

function legacyPreview(design, prepared) {
  const { template, theme } = prepared;
  return createPatternPreview({
    pattern_id: template.id, variant: design.template.variant, theme_id: 'project', tokens: legacyTokens(theme, { mode: design.mode }),
    content: design.content.pattern, state: design.state.base, viewport: design.viewport, shell: true, locale: design.locale,
    ...(Object.keys(design.labels).length ? { labels: { ...PREVIEW_LABELS, ...design.labels } } : {}),
  });
}

function controls(design, prepared, labels, switches, mods) {
  const { template } = prepared;
  const opt = (value, text, selected, data = '') => `<option value="${e(value)}"${data}${selected ? ' selected' : ''}>${e(text)}</option>`;
  // A translated panel can stand alone. Only expose a switch when every
  // visible name is available in this locale, including the initial selection.
  const english = /^en(?:-|$)/i.test(design.locale);
  const themeLabel = labels.theme ?? (english ? 'Theme' : '');
  const themeSelect = switches.length > 1 && themeLabel ? `<label>${e(themeLabel)}<select data-set="theme">${switches.map(({ theme, r }) => opt(theme.id, theme.name, theme.id === prepared.theme.id, ` data-mode="${r.mode}" data-density="${r.density}" data-expressive="${flags(r)}"`)).join('')}</select></label>` : '';
  const viewports = ['desktop', 'tablet', 'mobile'];
  const viewport = labels.viewport && viewports.every(v => labels[v]) ? `<label>${e(labels.viewport)}<select data-set="viewport">${viewports.map(v => opt(v, labels[v], v === design.viewport)).join('')}</select></label>` : '';
  const bases = template.states.filter(s => labels[s] && (s === 'data' || (NON_DATA_STATES.includes(s) && hasPanel(labels, s))));
  const state = labels.state && bases.length > 1 && bases.includes(design.state.base) ? `<label>${e(labels.state)}<select data-set="state">${bases.map(s => opt(s, labels[s], s === design.state.base)).join('')}</select></label>` : '';
  const legend = labels.modifiers ?? (english ? 'Modifiers' : '');
  const modifierName = m => labels[`modifier_${m.replaceAll('-', '_')}`] ?? (english ? m : '');
  const modifiers = legend && mods.length && mods.every(modifierName) ? `<fieldset><legend>${e(legend)}</legend>${mods.map(m => `<label><input type="checkbox" data-set="modifiers" value="${m}"${design.state.modifiers.includes(m) ? ' checked' : ''}>${e(modifierName(m))}</label>`).join('')}</fieldset>` : '';
  const bar = themeSelect + viewport + state + modifiers;
  return bar ? `<div class="pp-doc-controls">${bar}</div>` : '';
}

/**
 * Renders every declared base state in strict mode and throws a TypeError naming the region
 * whose content a block helper rejects. A handoff must not ship a preview with silently dropped content.
 */
export function assertDesignRenders(design, { catalog } = {}) {
  const prepared = prepare(design, catalog);
  if (prepared.template.legacy_pattern) return true;
  for (const base of prepared.template.states.filter((s) => BASE_STATES.includes(s))) {
    frame({ ...design, state: { base, modifiers: base === 'data' ? design.state.modifiers : [] } }, prepared, { prefix: '', strict: true });
  }
  return true;
}

/** Self-contained offline preview document (B-003). */
export function renderDesignDocument(design, { catalog } = {}) {
  const prepared = prepare(design, catalog);
  if (prepared.template.legacy_pattern) return renderPatternDocument(legacyPreview(design, prepared));
  const { html, labels, available } = frame(design, prepared, { prefix: '', interactive: true });
  const ids = [prepared.theme.id, ...design.switch_themes.filter((id) => id !== prepared.theme.id)];
  const switches = ids.map((id) => {
    const theme = id === prepared.theme.id ? prepared.theme : loadThemeV2(id, { catalog: prepared.cat });
    const mode = id === prepared.theme.id || preferredMode(theme) !== 'dark' ? design.mode : 'dark';
    return { theme, r: resolveTheme(theme, { mode }) };
  });
  const themeCss = switches.map(({ theme, r }) => themeBlock(`.pp-frame[data-theme="${theme.id}"]`, theme, r.mode)).join('\n');
  const title = labels.title ?? prepared.template.name;
  return `<!doctype html><html lang="${e(design.locale)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">`
    + `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-${SCRIPT_HASH}'; connect-src 'none'; img-src 'none'; base-uri 'none'; form-action 'none'">`
    + `<title>${e(title)}</title><style>${DOC_STYLES}${themeCss}${FRAME_STYLES}${SHARED_STYLES}${CHART_STYLES}${PROFILE_STYLES[prepared.template.profile]}</style></head>`
    + `<body><div data-design-root>${controls(design, prepared, labels, switches, available)}${html}</div><script>${DESIGN_SCRIPT}</script></body></html>`;
}

/**
 * Scoped, script-free markup for the visual companion (PC-012). `css` carries the theme block scoped to the
 * option; `shared_css` is identical for every option of one profile so the caller inlines it once.
 */
export function renderDesignFragment(design, { scope, catalog, interactive = false } = {}) {
  // A scope of at most 24 characters leaves 39 for block id suffixes, so every id stays within 64.
  if (typeof scope !== 'string' || !/^[a-z][a-z0-9-]{0,23}$/.test(scope)) throw new TypeError('renderDesignFragment needs a scope id');
  const prepared = prepare(design, catalog);
  const sel = `[data-vc-option="${scope}"]`;
  if (prepared.template.legacy_pattern) {
    return { html: renderPattern(legacyPreview(design, prepared)), css: '', shared_css: PATTERN_STYLES };
  }
  const { html, r } = frame(design, prepared, { prefix: `${scope}-`, interactive });
  return { html, css: themeBlock(`${sel} .pp-frame`, prepared.theme, r.mode), shared_css: `${FRAME_STYLES}${SHARED_STYLES}${CHART_STYLES}${PROFILE_STYLES[prepared.template.profile]}` };
}

/** Validate the actual selected preview, including block-specific content and modifier guards. */
export function validateDesignForPreview(design, { catalog } = {}) {
  try {
    renderDesignFragment(design, { scope: 'validation', catalog });
    return [];
  } catch (error) {
    if (error instanceof TypeError) return [error.message];
    throw error;
  }
}

export const designPreviewSha256 = (design, options) => sha(renderDesignDocument(design, options));

/**
 * Variables and frame attributes that move a rendered frame onto another theme in its preferred mode.
 * Used by the gallery theme comparison; `selector` scopes the variable block.
 */
export function themeSwap(theme, selector) {
  const r = resolveTheme(theme, { mode: preferredMode(theme) });
  return { id: theme.id, name: theme.name, mode: r.mode, density: r.density, expressive: flags(r), css: themeBlock(selector, theme, r.mode) };
}

/**
 * One default design per non-legacy template x variant, built from the first content-pack screen
 * that binds it (profile default theme, data state). Gallery, thumbnails and capture share this list.
 */
export function catalogDesigns({ catalog } = {}) {
  const cat = catalog ?? loadCatalogV2();
  const screens = loadContentPacks({ catalog: cat }).flatMap((pack) => pack.screens);
  return cat.templates.filter((t) => !t.legacy_pattern).flatMap((template) => template.variants.map((variant) => {
    const screen = screens.find((s) => s.template === template.id && s.variant === variant.id);
    if (!screen) throw new TypeError(`No content-pack screen for ${template.id}/${variant.id}`);
    return { template, variant, screen, design: designForScreen(screen, { catalog: cat }) };
  }));
}

/** Default mode for a theme: dark-direction themes open in dark mode when they declare one. */
export function preferredMode(theme) {
  return theme.direction === 'dark' && theme.color?.dark ? 'dark' : 'light';
}

/**
 * Builds a design.json for one content-pack screen. Defaults: the profile's default theme,
 * its preferred mode, base state `data`, desktop viewport, English locale and no overrides.
 */
export function designForScreen(screen, { catalog, theme_id, mode, viewport = 'desktop', locale = 'en', state = { base: 'data', modifiers: [] }, switch_themes = [], labels = {}, overrides = {} } = {}) {
  const cat = catalog ?? loadCatalogV2();
  const template = cat.templates.find((t) => t.id === screen.template);
  if (!template) throw new TypeError(`Unknown template ${screen.template}`);
  const themeId = theme_id ?? DEFAULT_THEME_BY_PROFILE[template.profile];
  const theme = loadThemeV2(themeId, { catalog: cat });
  return {
    schema_version: 1, kind: 'sdcorejs-design',
    template: { id: screen.template, variant: screen.variant },
    theme: { id: themeId }, mode: mode ?? preferredMode(theme),
    switch_themes: [...switch_themes], overrides: { tokens: { ...(overrides.tokens ?? {}) } },
    content: structuredClone(screen.content), state: { base: state.base, modifiers: [...state.modifiers] },
    viewport, locale, labels: { ...(screen.labels ?? {}), ...labels }, library_revision: libraryRevision(),
  };
}
