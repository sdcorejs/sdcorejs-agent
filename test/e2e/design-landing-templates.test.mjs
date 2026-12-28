// Website landing and conversion templates (AC-010): section library, page templates,
// content packs, CTA rules and theme-gated expressiveness. Node built-ins only, no browser:
// contrast and the first-viewport CTA are checked here at token level, and the rendered
// fold check (real layout at 1440x900 and 390x844) belongs to the Phase 3 browser test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as blocksModule from '../../_refs/design/visual-library/blocks-web.mjs';
import * as stylesModule from '../../_refs/design/visual-library/styles-web.mjs';
import { SHARED_LABELS, SHARED_STYLES, escapeText } from '../../_refs/design/visual-library/render-shared.mjs';
import * as library from '../../_refs/design/visual-library/library.mjs';
import { resolveTheme, contrastRatio } from '../../_refs/design/visual-library/tokens.mjs';
import { designForScreen, renderDesignDocument, assertDesignRenders } from '../../_refs/design/visual-library/render-template.mjs';

const VL = new URL('../../_refs/design/visual-library/', import.meta.url);
const read = (path) => readFileSync(new URL(path, VL), 'utf8');
const { WEB_BLOCKS } = blocksModule;
const { WEB_STYLES } = stylesModule;
const fragment = JSON.parse(read('catalog/web.json'));
const catalog = library.loadCatalogV2({ fragments: { web: fragment } });
const webTemplates = catalog.templates.filter((t) => t.profile === 'web' && !t.legacy_pattern);
const blockById = new Map(catalog.blocks.map((b) => [b.id, b]));
const packFiles = readdirSync(new URL('content-packs/web/', VL)).filter((f) => f.endsWith('.json')).sort();
const packs = packFiles.map((f) => ({ file: f, pack: JSON.parse(read(`content-packs/web/${f}`)) }));
const labels = { ...SHARED_LABELS, ...fragment.labels };

const PAGE_TYPES = ['saas', 'product', 'corporate', 'agency', 'service', 'ecommerce', 'portfolio', 'campaign', 'lead-gen'];
const WEB_JOBS = ['convert-visitors', 'capture-leads', 'sell-products', 'show-work', 'promote-product', 'promote-service', 'compare-plans', 'contact-team', 'find-answers'];
const WEB_LAYOUTS = ['web-long', 'web-short', 'web-catalog', 'web-form'];
const FRAME = '.pp-frame[data-profile="web"]';
const EXPRESSIVE_FLAGS = ['gradient', 'multi-accent', 'centered-hero'];
const themeCatalog = library.loadCatalogV2(); // all fragments: v2 themes live in the themes fragment
const themes = themeCatalog.themes.map((t) => library.loadThemeV2(t.id, { catalog: themeCatalog }));
const themeModes = themes.flatMap((theme) => ['light', 'dark'].filter((m) => theme.color[m]).map((mode) => ({ theme, mode, r: resolveTheme(theme, { mode }) })));
const flagOn = (r, flag) => r.expressiveness[flag.replace('-', '_')] === true;

const deepFreeze = (value) => {
  if (value && typeof value === 'object') { Object.values(value).forEach(deepFreeze); Object.freeze(value); }
  return value;
};
const ctxFor = (regionId, extra = {}) => ({ labels, locale: 'en', profile: 'web', viewport: 'desktop', state: 'data', ids: (name) => `r-${regionId}-${name}`, ...extra });
const variantOf = (screen) => catalog.templates.find((t) => t.id === screen.template).variants.find((v) => v.id === screen.variant);
const renderScreen = (screen) => variantOf(screen).regions.map((r) => ({
  id: r.id,
  block: r.block,
  html: WEB_BLOCKS[r.block](blockById.get(r.block), screen.content.regions[r.id] ?? {}, ctxFor(r.id)),
}));
const screens = packs.flatMap(({ pack }) => pack.screens);
/** Button-styled controls: every <button>, and links rendered as `<a class="pp-btn">`. */
const buttons = (html) => [...html.matchAll(/<(button|a)\b([^>]*)>([^<]*)<\/\1>/g)]
  .filter((m) => m[1] === 'button' || /\sclass="pp-btn"/.test(m[2]))
  .map((m) => ({ tag: m[1], attrs: m[2], text: m[3] }));
const isPrimary = (b) => b.attrs.includes('data-kind="primary"');
/** The page as it reads with no modifier on: drops the copies only a modifier shows (the sending form). */
const withoutModifierCopies = (html) => html.replace(/<form\b[^>]*\sdata-when-modifier="[^"]+"[^>]*>[\s\S]*?<\/form>/g, '');
const isCta = (b) => b.attrs.includes('data-cta="primary"');
const sampleSlots = new Map();
for (const screen of screens) for (const r of variantOf(screen).regions) if (!sampleSlots.has(r.block)) sampleSlots.set(r.block, screen.content.regions[r.id]);

const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, p) => `#${hexRgb(a).map((v, i) => Math.round(v * p + hexRgb(b)[i] * (1 - p)).toString(16).padStart(2, '0')).join('')}`;
/** CSS custom properties a resolved theme provides to the web styles (colour roles and chart hues). */
const paletteOf = (r) => ({
  bg: r.colors.bg, surface: r.colors.surface, 'surface-alt': r.colors.surface_alt, text: r.colors.text, muted: r.colors.muted,
  border: r.colors.border, accent: r.colors.accent, soft: r.colors.soft,
  ...Object.fromEntries(r.chart.categorical.map((c, i) => [`chart-cat-${i + 1}`, c])),
});
/** Balanced `color-mix(...)` and `var(--pp-...)` tokens in a declaration value. */
function colourTokens(value) {
  const out = [];
  for (let i = 0; i < value.length; i += 1) {
    if (!value.startsWith('color-mix(', i) && !value.startsWith('var(--pp-', i)) continue;
    let depth = 0; let j = i;
    for (; j < value.length; j += 1) { if (value[j] === '(') depth += 1; if (value[j] === ')') { depth -= 1; if (depth === 0) break; } }
    out.push(value.slice(i, j + 1)); i = j;
  }
  return out;
}
/** Resolves a colour token; a mix with `transparent` composites over `base`. Returns {hex, layer}. */
function resolveColour(token, pal, base) {
  const v = token.match(/^var\(--pp-([a-z0-9-]+)\)$/);
  if (v) return pal[v[1]] ? { hex: pal[v[1]], layer: false } : null;
  const m = token.match(/^color-mix\(in srgb,\s*(.+?)\s+(\d+(?:\.\d+)?)%,\s*(.+)\)$/);
  if (!m) return null;
  const a = resolveColour(m[1], pal, base);
  const layer = m[3].trim() === 'transparent';
  const b = layer ? { hex: base } : resolveColour(m[3], pal, base);
  return a && b ? { hex: mix(a.hex, b.hex, Number(m[2]) / 100), layer, over: layer ? { colour: a.hex, p: Number(m[2]) / 100 } : null } : null;
}
const declarations = (body) => body.split(';').map((d) => d.trim()).filter(Boolean).map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()]);

/** Splits CSS into innermost rules: {selectors, body, query}. */
function cssRules(css) {
  const rules = [];
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let depth = 0; let query = null; let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === '{') {
      const prelude = text.slice(start, i).trim();
      if (prelude.startsWith('@')) { query = prelude; depth += 1; start = i + 1; continue; }
      const end = text.indexOf('}', i);
      rules.push({ selectors: prelude.split(/,(?![^(]*\))/).map((s) => s.trim()), body: text.slice(i + 1, end), query });
      i = end; start = end + 1;
    } else if (text[i] === '}') { depth -= 1; if (depth === 0) query = null; start = i + 1; }
  }
  return rules;
}

test('B-001: web modules import only render-shared and charts, export one value each, and stay pure', () => {
  for (const [file, exported] of [['blocks-web.mjs', ['WEB_BLOCKS']], ['styles-web.mjs', ['WEB_STYLES']]]) {
    const text = read(file);
    const imports = [...text.matchAll(/^\s*import\b[^;]*?from\s+'([^']+)'/gm)].map((m) => m[1]);
    for (const spec of imports) assert.ok(['./render-shared.mjs', './charts.mjs'].includes(spec), `${file} imports ${spec}`);
    assert.doesNotMatch(text, /\bimport\s*\(|\brequire\s*\(/, `${file} has no dynamic import`);
    assert.doesNotMatch(text, /\bDate\b|Math\.random|process\.|\bfetch\s*\(|globalThis/, `${file} stays pure`);
    assert.doesNotMatch(text, /https?:\/\//, `${file} references no external URL`);
  }
  assert.deepEqual(Object.keys(blocksModule), ['WEB_BLOCKS']);
  assert.deepEqual(Object.keys(stylesModule), ['WEB_STYLES']);
  assert.ok(Object.isFrozen(WEB_BLOCKS));
});

test('B-002: web styles use theme tokens only, scoped selectors and the two container breakpoints', () => {
  for (const file of ['blocks-web.mjs', 'styles-web.mjs']) assert.doesNotMatch(read(file), /#[0-9a-fA-F]{3,8}\b/, `${file} has no hex colour`);
  assert.doesNotMatch(WEB_STYLES, /font-size:\s*(?!var\(--pp-type-\d+\))/, 'font sizes come from the theme scale');
  assert.doesNotMatch(WEB_STYLES, /box-shadow:\s*(?!var\(--pp-shadow-(?:flat|raised|overlay)\)|none)/, 'shadows come from the theme');
  assert.doesNotMatch(WEB_STYLES, /font-weight:\s*(?!var\(--pp-weight-)/, 'weights come from the theme');
  assert.doesNotMatch(WEB_STYLES, /@media|@import|url\(/);
  const weights = new Set([...WEB_STYLES.matchAll(/var\(--pp-weight-([a-z]+)\)/g)].map((m) => m[1]));
  assert.ok(weights.size <= 3, `at most three weights: ${[...weights]}`);
  const queries = [...WEB_STYLES.matchAll(/@container[^{]*/g)].map((m) => m[0].trim());
  assert.ok(queries.length >= 2);
  for (const q of queries) assert.match(q, /^@container pattern \(max-width:(56\.25|43\.75)rem\)$/);
  const rules = cssRules(WEB_STYLES);
  assert.ok(rules.length > 100);
  for (const { selectors } of rules) {
    for (const sel of selectors) assert.ok(sel.startsWith(FRAME) || sel.startsWith('.pp-web-'), `unscoped selector: ${sel}`);
  }
});

test('expressive treatments appear only under data-expressive frame selectors', () => {
  const rules = cssRules(WEB_STYLES);
  const used = new Set();
  for (const { selectors, body } of rules) {
    const expressive = selectors.map((s) => s.includes('data-expressive'));
    if (expressive.some(Boolean)) {
      assert.ok(expressive.every(Boolean), `mixed expressive selector list: ${selectors.join(', ')}`);
      for (const sel of selectors) {
        assert.ok(sel.startsWith(`${FRAME}[data-expressive~="`), `expressive selector is frame-scoped: ${sel}`);
        for (const m of sel.matchAll(/\[data-expressive~="([^"]+)"\]/g)) { assert.ok(EXPRESSIVE_FLAGS.includes(m[1]), m[1]); used.add(m[1]); }
      }
    } else {
      assert.doesNotMatch(body, /gradient\(/, `gradient outside expressive scope: ${selectors.join(', ')}`);
      assert.doesNotMatch(body, /--pp-chart-cat-/, `extra accent outside expressive scope: ${selectors.join(', ')}`);
    }
  }
  assert.deepEqual([...used].sort(), [...EXPRESSIVE_FLAGS].sort());
});

test('the section library has at least 14 blocks with exactly one renderer each', () => {
  const ids = fragment.blocks.map((b) => b.id);
  assert.ok(ids.length >= 14, `${ids.length} sections`);
  assert.deepEqual(Object.keys(WEB_BLOCKS).sort(), [...ids].sort());
  for (const id of ids) {
    assert.match(id, /^blk-web-[a-z0-9-]+$/);
    assert.equal(typeof WEB_BLOCKS[id], 'function');
    assert.equal(blockById.get(id).profile, 'web');
  }
});

test('the web fragment validates and declares nine page templates across the web vocabulary', () => {
  assert.deepEqual(library.validateCatalogFragment(fragment, 'web'), []);
  assert.deepEqual(webTemplates.map((t) => t.id).sort(), PAGE_TYPES.map((p) => `web-page-${p}`).sort());
  const jobs = new Set(); const layouts = new Set();
  for (const tpl of webTemplates) {
    for (const s of tpl.surfaces) assert.ok(['public-website', 'landing-page'].includes(s), `${tpl.id}: ${s}`);
    for (const j of tpl.jobs) { assert.ok(library.JOBS.includes(j), j); jobs.add(j); }
    for (const d of tpl.domains) assert.ok(library.DOMAINS.includes(d), d);
    assert.ok(WEB_LAYOUTS.includes(tpl.layout_family), tpl.layout_family);
    layouts.add(tpl.layout_family);
  }
  for (const job of WEB_JOBS) assert.ok(jobs.has(job), `job ${job} is used`);
  assert.deepEqual([...layouts].sort(), [...WEB_LAYOUTS].sort());
  // Public pages override the operational state copy (records, roles) for the states a web template lists;
  // every other web label is web_-prefixed and never shadows a shared label.
  const STATE_COPY = /^(?:loading|empty|error|state_(?:loading|empty|error)(?:_title|_action)?)$/;
  for (const [key, value] of Object.entries(fragment.labels)) {
    if (STATE_COPY.test(key)) {
      assert.notEqual(value, library.PREVIEW_LABELS[key], `${key} overrides the operational default`);
      assert.doesNotMatch(value, /\b(?:record|records|role|approved content)\b/i, `${key} reads as public-page copy`);
      continue;
    }
    assert.match(key, /^web_/);
    assert.ok(!Object.hasOwn(SHARED_LABELS, key) && !Object.hasOwn(library.PREVIEW_LABELS, key), `${key} shadows a shared label`);
  }
  const listed = new Set(webTemplates.flatMap((tpl) => tpl.states));
  for (const state of ['empty', 'error']) {
    if (!listed.has(state)) continue;
    assert.ok(Object.hasOwn(fragment.labels, state) && Object.hasOwn(fragment.labels, `state_${state}`), `a web template lists ${state}, so the web profile words it for a public page`);
  }
});

test('pages are built only from web sections, start with header and hero, and end with the footer', () => {
  const blocksUsed = new Set();
  for (const tpl of webTemplates) {
    for (const variant of tpl.variants) {
      const order = variant.regions.map((r) => r.block);
      for (const b of order) { assert.ok(Object.hasOwn(WEB_BLOCKS, b), `${tpl.id}/${variant.id}: ${b}`); blocksUsed.add(b); }
      assert.equal(order[0], 'blk-web-site-header', `${tpl.id}/${variant.id} starts with the site header`);
      assert.equal(order[1], 'blk-web-hero', `${tpl.id}/${variant.id} continues with the hero`);
      assert.equal(order.at(-1), 'blk-web-footer', `${tpl.id}/${variant.id} ends with the footer`);
      assert.equal(order.filter((b) => b === 'blk-web-hero').length, 1);
    }
  }
  for (const section of ['blk-web-pricing', 'blk-web-testimonials', 'blk-web-faq', 'blk-web-contact-form']) assert.ok(blocksUsed.has(section), `${section} appears on a page`);
  for (const id of Object.keys(WEB_BLOCKS)) assert.ok(blocksUsed.has(id), `${id} is used by a page`);
});

test('nine content packs validate, cover every template variant and use realistic copy', () => {
  assert.deepEqual(packFiles, PAGE_TYPES.map((p) => `${p}.json`).sort());
  const covered = new Set();
  for (const { file, pack } of packs) {
    assert.deepEqual(library.validateContentPack(pack, { catalog }), [], file);
    assert.equal(pack.id, `pack-web-${file.replace('.json', '')}`);
    assert.ok(['generic', 'sales'].includes(pack.domain), `${file}: ${pack.domain}`);
    for (const s of pack.screens) covered.add(`${s.template}/${s.variant}`);
  }
  const expected = webTemplates.flatMap((t) => t.variants.map((v) => `${t.id}/${v.id}`));
  assert.deepEqual([...covered].sort(), expected.sort());
});

test('packs, fragment and web modules carry no placeholder or non-English text', () => {
  const texts = [...packs.map(({ file }) => [file, read(`content-packs/web/${file}`)]), ['catalog/web.json', read('catalog/web.json')], ['blocks-web.mjs', read('blocks-web.mjs')], ['styles-web.mjs', read('styles-web.mjs')]];
  for (const [name, text] of texts) {
    assert.doesNotMatch(text, /\b(?:lorem|ipsum|TODO|TBD|xxx+|sample|placeholder)\b/i, `${name} has placeholder text`);
    assert.doesNotMatch(text, /[^\x00-\x7F]/, `${name} is ASCII only`);
    assert.doesNotMatch(text, /[\u0103\u00e2\u0111\u00ea\u00f4\u01a1\u01b0\u0102\u00c2\u0110\u00ca\u00d4\u01a0\u01af\u1ea0-\u1ef9]/u, `${name} has non-English text`);
  }
  for (const { pack } of packs) {
    const json = JSON.stringify(pack);
    assert.doesNotMatch(json, /https?:\/\//, `${pack.id} links no external resource`);
    for (const m of json.matchAll(/[\w.+-]+@([\w-]+(?:\.[\w-]+)+)/g)) assert.match(m[1], /\.example$/, `${pack.id}: ${m[0]} uses a reserved domain`);
  }
});

test('every screen has exactly one primary CTA in the hero and repeats it later', () => {
  for (const screen of screens) {
    const regions = renderScreen(screen);
    const header = regions.find((r) => r.block === 'blk-web-site-header');
    const heroIndex = regions.findIndex((r) => r.block === 'blk-web-hero');
    const hero = buttons(regions[heroIndex].html);
    assert.equal(hero.filter(isCta).length, 1, `${screen.id}: one CTA in the hero`);
    assert.equal(hero.filter(isPrimary).length, 1, `${screen.id}: one primary button in the hero`);
    assert.ok(isPrimary(hero.find(isCta)), `${screen.id}: the hero CTA is a primary button`);
    const label = hero.find(isCta).text;
    assert.equal(buttons(header.html).filter((b) => isPrimary(b) || isCta(b)).length, 0, `${screen.id}: header actions stay secondary`);
    const later = regions.slice(heroIndex + 1).flatMap((r) => buttons(r.html));
    assert.ok(later.filter(isCta).length >= 1, `${screen.id}: the CTA is repeated`);
    const all = regions.flatMap((r) => buttons(r.html));
    for (const b of all.filter(isCta)) assert.equal(b.text, label, `${screen.id}: every CTA repeats "${label}"`);
    for (const b of regions.flatMap((r) => buttons(withoutModifierCopies(r.html))).filter(isPrimary)) {
      if (!b.attrs.includes('data-when-modifier=')) assert.ok(isCta(b), `${screen.id}: primary "${b.text}" must be the page CTA`);
    }
  }
});

test('navigation renders as links, buttons stay for actions and the header menu is a native disclosure', () => {
  const NAVIGATION = ['See pricing', 'View all 42 products', 'Read the full story', 'Download CV', 'Call (415) 555-0136', 'Call (617) 555-0142'];
  const seen = new Set();
  for (const screen of screens) {
    const regions = renderScreen(screen);
    const html = regions.map((r) => r.html).join('\n');
    for (const b of buttons(html)) {
      if (b.tag === 'button') assert.ok(/\stype="submit"|\saria-pressed="/.test(b.attrs), `${screen.id}: "${b.text}" is a <button> but neither submits nor toggles`);
      if (NAVIGATION.includes(b.text)) { assert.equal(b.tag, 'a', `${screen.id}: "${b.text}" is a link`); seen.add(b.text); }
    }
    for (const m of html.matchAll(/<a\b[^>]*\shref="([^"]*)"/g)) {
      assert.match(m[1], /^(?:#[\w-]*|tel:\+\d{7,15}|mailto:[^\s@"]+@[\w-]+(?:\.[\w-]+)+)$/, `${screen.id}: ${m[1]} stays on the page or opens a phone or mail app`);
    }
    const header = regions.find((r) => r.block === 'blk-web-site-header').html;
    if (!header.includes('pp-web-menu-links')) continue;
    assert.match(header, /<details class="pp-web-menu"><summary class="pp-web-menu-toggle">/, `${screen.id}: the menu is a native disclosure`);
    assert.doesNotMatch(header, /aria-expanded|aria-controls/, `${screen.id}: the disclosure reports its own state`);
    const inline = header.match(/<ul class="pp-web-menu-links">([\s\S]*?)<\/ul>/)[1];
    assert.ok(header.match(/<ul class="pp-web-menu-panel-links">([\s\S]*?)<\/ul>/)[1].startsWith(inline), `${screen.id}: the menu panel carries every header link`);
  }
  assert.deepEqual([...seen].sort(), [...NAVIGATION].sort());
  const html = (id, block) => renderScreen(screens.find((s) => s.id === id)).find((r) => r.block === block).html;
  assert.match(html('lead-gen-form-first', 'blk-web-site-header'), /<a class="pp-btn" data-kind="secondary" href="tel:\+14155550136">Call \(415\) 555-0136<\/a>/);
  assert.match(html('corporate-overview', 'blk-web-contact-form'), /<dd><a class="pp-web-detail-link" href="mailto:solutions@halvorsen\.example">/);
  assert.match(html('portfolio-selected-work', 'blk-web-cta-band'), /href="mailto:hello@maralindqvist\.example">Email me<\/a>/);
  assert.match(html('service-standard', 'blk-web-cta-band'), /<a class="pp-btn" data-kind="secondary" href="tel:\+16175550142">Call \(617\) 555-0142<\/a>/, 'the band offers a phone call, not a jump back to pricing');
  const headerBlock = blockById.get('blk-web-site-header');
  for (const bad of ['javascript:alert(1)', 'https://example.com/cv', '#" onclick="x', 'tel:555', 42]) {
    assert.throws(() => WEB_BLOCKS['blk-web-site-header'](headerBlock, { ...sampleSlots.get('blk-web-site-header'), action: 'Call us', action_href: bad }, ctxFor('h')), TypeError, String(bad));
  }
});

test('rendered pages keep ids unique, references resolved and media as labelled theme art', () => {
  for (const screen of screens) {
    const html = renderScreen(screen).map((r) => r.html).join('\n');
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(new Set(ids).size, ids.length, `${screen.id}: duplicate id`);
    for (const m of html.matchAll(/\s(?:aria-describedby|aria-controls|aria-labelledby)="([^"]+)"/g)) {
      for (const ref of m[1].split(' ')) assert.ok(ids.includes(ref), `${screen.id}: missing target ${ref}`);
    }
    for (const m of html.matchAll(/\shref="#([^"]+)"/g)) assert.ok(ids.includes(m[1]), `${screen.id}: missing anchor ${m[1]}`);
    assert.doesNotMatch(html, /<img\b|<script\b|\ssrc=|url\(|https?:\/\//, `${screen.id}: no external media`);
    const media = [...html.matchAll(/<div class="pp-web-media"([^>]*)>/g)].map((m) => m[1]);
    for (const attrs of media) {
      assert.match(attrs, /\srole="img"/);
      assert.match(attrs, /\saria-label="[^"]+"/);
    }
    for (const m of JSON.stringify(screen.content).matchAll(/"alt":"((?:[^"\\]|\\.)*)"/g)) {
      assert.ok(html.includes(`aria-label="${escapeText(JSON.parse(`"${m[1]}"`))}"`), `${screen.id}: media alt becomes the label`);
    }
    assert.equal((html.match(/<h1\b/g) ?? []).length, 1, `${screen.id}: one h1`);
  }
});

test('renderers are pure and deterministic over frozen input', () => {
  for (const screen of screens) {
    const frozen = deepFreeze(structuredClone(screen));
    assert.deepEqual(renderScreen(frozen), renderScreen(structuredClone(screen)), screen.id);
  }
});

test('renderers escape every text slot, attributes included', () => {
  const hostile = `<img src=x>&"'`;
  const textKeys = new Set(['title', 'lead', 'eyebrow', 'brand', 'body', 'quote', 'name', 'role', 'company', 'note', 'summary', 'question', 'answer', 'label', 'value', 'tagline', 'legal', 'text', 'alt', 'description', 'meta', 'client', 'category', 'source', 'action', 'primary', 'secondary', 'submit', 'saving', 'privacy', 'help', 'error', 'flag', 'sign_in']);
  const listKeys = new Set(['links', 'logos', 'points', 'features', 'options']);
  const poison = (value, key) => {
    if (typeof value === 'string') return textKeys.has(key) ? hostile : value;
    if (Array.isArray(value)) return value.map((v) => (typeof v === 'string' ? (listKeys.has(key) ? hostile : v) : poison(v, key)));
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, poison(v, k)]));
    return value;
  };
  for (const [id, slots] of sampleSlots) {
    const html = WEB_BLOCKS[id](blockById.get(id), poison(slots), ctxFor('x'));
    assert.doesNotMatch(html, /<img\b/, `${id} leaks markup`);
    assert.ok(html.includes('&lt;img src=x&gt;&amp;&quot;&#39;'), `${id} renders the escaped text`);
  }
});

test('absent optional slots omit their element and malformed input fails', () => {
  const heroBlock = blockById.get('blk-web-hero');
  const hero = { ...sampleSlots.get('blk-web-hero') };
  delete hero.media; delete hero.secondary; delete hero.note;
  const html = WEB_BLOCKS['blk-web-hero'](heroBlock, hero, ctxFor('h'));
  assert.doesNotMatch(html, /pp-web-media/);
  assert.equal(buttons(html).length, 1);
  const pricing = structuredClone(sampleSlots.get('blk-web-pricing'));
  pricing.plans = pricing.plans.map((p) => ({ ...p, highlighted: true }));
  assert.throws(() => WEB_BLOCKS['blk-web-pricing'](blockById.get('blk-web-pricing'), pricing, ctxFor('p')), TypeError, 'two highlighted plans fail');
  assert.throws(() => WEB_BLOCKS['blk-web-features'](blockById.get('blk-web-features'), { ...sampleSlots.get('blk-web-features'), items: [42] }, ctxFor('f')), TypeError);
});

test('only the contact form declares modifiers and its modifier markup covers both', () => {
  for (const [id, render] of Object.entries(WEB_BLOCKS)) {
    const html = render(blockById.get(id), sampleSlots.get(id), ctxFor('m'));
    const declared = blockById.get(id).modifiers ?? [];
    for (const m of declared) assert.ok(library.MODIFIER_STATES.includes(m), m);
    const used = new Set([...html.matchAll(/data-(?:when|unless)-modifier="([^"]+)"/g)].flatMap((m) => m[1].split(' ')));
    for (const m of used) assert.ok(declared.includes(m), `${id} uses undeclared modifier ${m}`);
    for (const m of declared) assert.ok(used.has(m), `${id} renders markup for ${m}`);
  }
  assert.deepEqual(fragment.blocks.filter((b) => (b.modifiers ?? []).length).map((b) => b.id), ['blk-web-contact-form']);
  const form = WEB_BLOCKS['blk-web-contact-form'](blockById.get('blk-web-contact-form'), sampleSlots.get('blk-web-contact-form'), ctxFor('c'));
  assert.match(form, /role="alert" data-when-modifier="validation"/);
  assert.match(form, /<form class="pp-web-form" novalidate data-unless-modifier="saving">/);
  assert.match(form, /<form class="pp-web-form" novalidate aria-busy="true" data-when-modifier="saving">(?:(?!<\/form>)[\s\S])*role="status"/);
  for (const tpl of webTemplates) {
    const hasForm = tpl.variants.some((v) => v.regions.some((r) => r.block === 'blk-web-contact-form'));
    const states = tpl.states ?? [];
    if (hasForm) for (const m of ['validation', 'saving']) assert.ok(states.includes(m), `${tpl.id} lists ${m} in its states`);
    else for (const m of ['validation', 'saving']) assert.ok(!states.includes(m), `${tpl.id} lists no form modifier`);
  }
});

test('every type and space step the web styles use exists in every catalog theme', () => {
  const types = [...WEB_STYLES.matchAll(/--pp-type-(\d+)/g)].map((m) => Number(m[1]));
  const spaces = [...WEB_STYLES.matchAll(/--pp-space-(\d+)/g)].map((m) => Number(m[1]));
  for (const { theme, r } of themeModes) {
    assert.ok(Math.max(...types) <= r.typography.scale.length, `${theme.id} lacks --pp-type-${Math.max(...types)}`);
    assert.ok(Math.max(...spaces) <= r.spacing.scale.length, `${theme.id} lacks --pp-space-${Math.max(...spaces)}`);
  }
});

test('expressive rules keep text at 4.5:1 and extra hues on non-text marks at 3:1 under every theme carrying the flag', () => {
  const rules = cssRules(WEB_STYLES).filter((rule) => rule.selectors.every((sel) => sel.includes('data-expressive')));
  const checked = new Set();
  for (const rule of rules) {
    const flags = [...new Set(rule.selectors.flatMap((sel) => [...sel.matchAll(/\[data-expressive~="([^"]+)"\]/g)].map((m) => m[1])))];
    const decls = declarations(rule.body);
    const art = rule.selectors.some((sel) => sel.includes('.pp-web-a-'));
    const icon = rule.selectors.every((sel) => /-icon$/.test(sel));
    for (const { theme, mode, r } of themeModes.filter((t) => flags.every((f) => flagOn(t.r, f)))) {
      const pal = paletteOf(r);
      const where = `${theme.id}/${mode} ${rule.selectors[0].slice(FRAME.length)}`;
      // Backgrounds the rule paints: every stop alone, plus all translucent layers stacked over the page.
      const backgrounds = [];
      for (const [, value] of decls.filter(([prop]) => prop.startsWith('background'))) {
        const stops = colourTokens(value).map((t) => resolveColour(t, pal, pal.bg)).filter(Boolean);
        backgrounds.push(...stops.map((t) => t.hex));
        const layers = stops.filter((t) => t.layer);
        if (layers.length > 1) backgrounds.push(layers.reduceRight((acc, l) => mix(l.over.colour, acc, l.over.p), pal.bg));
      }
      // Text set on an expressive background keeps every text role at 4.5:1.
      for (const bgHex of icon ? [] : backgrounds) {
        for (const role of ['text', 'muted', 'accent']) assert.ok(contrastRatio(pal[role], bgHex) >= 4.5, `${where}: ${role} on ${bgHex} is ${contrastRatio(pal[role], bgHex)}`);
      }
      for (const [prop, value] of decls.filter(([p]) => !p.startsWith('background'))) {
        const colours = colourTokens(value).map((t) => resolveColour(t, pal, pal.bg)).filter(Boolean).map((t) => t.hex);
        if (!colours.length) continue;
        if (prop === 'fill' || prop === 'stroke') { assert.ok(art, `${where}: ${prop} is reserved for decorative art inside a labelled image`); continue; }
        const text = prop === 'color' && !icon;
        const against = icon && backgrounds.length ? backgrounds : [pal.bg, pal.surface, pal['surface-alt'], ...(text ? [pal.soft, ...backgrounds] : [])];
        const min = text ? 4.5 : 3;
        for (const fg of colours) for (const bgHex of against) assert.ok(contrastRatio(fg, bgHex) >= min, `${where}: ${prop} ${fg} on ${bgHex} is ${contrastRatio(fg, bgHex)}, needs ${min}`);
      }
      flags.forEach((f) => checked.add(f));
    }
    for (const [prop, value] of decls) {
      if (prop === 'color' && !icon) assert.match(value, /^var\(--pp-(?:text|accent|muted)\)$/, `${rule.selectors[0]}: expressive text keeps a text role`);
      if (/--pp-chart-cat-/.test(value)) assert.ok(icon || art || prop.startsWith('border') || prop.startsWith('background'), `${rule.selectors[0]}: ${prop} uses an extra hue on text`);
    }
  }
  assert.deepEqual([...checked].sort(), [...EXPRESSIVE_FLAGS].sort(), 'a catalog theme exercises every flag');
});

// Token-level estimate of the hero CTA bottom. It guards against regressions that add whole lines or
// uncapped spacing (an undefined type step, a larger title step, spacious-theme padding); it is not exact.
// Calibrated on the Phase 3 sweep (10 screens x 15 themes x 2 viewports) it stays within 12px below the
// rendered layout. The authoritative rendered fold check belongs to the Phase 3 browser test.
// Advance per character in em by face class (wide humanist, heavy display, other) and a 36px allowance
// for the preview chrome above the frame.
const advance = (family, heading) => {
  if (/verdana|tahoma/i.test(family)) return heading ? 0.66 : 0.62;
  if (/black|heavy/i.test(family)) return heading ? 0.6 : 0.56;
  return heading ? 0.56 : 0.52;
};
const PREVIEW_CHROME = 36;
function heroCtaBottom(screen, r, desktop) {
  const hero = screen.content.regions.header;
  const T = (n) => r.typography.scale[n - 1];
  const S = (n) => r.spacing.scale[n - 1];
  const lh = r.typography.line_height;
  const TITLE_GLYPH = advance(r.typography.family.heading, true);
  const BODY_GLYPH = advance(r.typography.family.body, false);
  const lines = (text, size, width, k) => { // greedy word wrap at a fixed advance per character
    if (typeof text !== 'string') return 0;
    const cap = Math.max(1, Math.floor(width / (k * size)));
    let count = 1; let used = 0;
    for (const word of text.split(/\s+/)) {
      if (used && used + 1 + word.length > cap) { count += 1 + Math.floor((word.length - 1) / cap); used = word.length % cap || cap; } else used += (used ? 1 : 0) + word.length;
    }
    return count;
  };
  const inner = Math.min(desktop ? 1440 : 390, 1200) - 2 * (desktop ? S(6) : Math.min(S(4), 16));
  const gap = Math.min(S(8) + S(4), 72);
  const split = desktop && hero.media !== undefined && !flagOn(r, 'centered-hero');
  const copyW = split ? Math.min(640, (inner - gap) / 2.1) : Math.min(flagOn(r, 'centered-hero') ? 800 : 640, inner);
  const titleSize = desktop ? T(8) : T(7);
  const eyebrow = hero.eyebrow ? lines(hero.eyebrow, T(2), copyW, BODY_GLYPH) * T(2) * lh.normal + S(3) : 0;
  const title = lines(hero.title, titleSize, copyW, TITLE_GLYPH) * titleSize * lh.tight;
  const lead = hero.lead ? S(4) + lines(hero.lead, T(4), Math.min(copyW, 576), BODY_GLYPH) * T(4) * lh.relaxed : 0;
  const button = Math.max(44, (desktop ? T(4) : T(3)) * lh.tight + 2 * Math.min(S(3), 12)); // action labels never wrap
  const cta = eyebrow + title + lead + S(6) + button;
  let offset = 0;
  if (split) {
    const [w, h] = renderScreen(screen)[1].html.match(/pp-web-hero-media"[^>]*><svg viewBox="0 0 (\d+) (\d+)"/).slice(1).map(Number);
    const copyH = cta + (hero.note ? S(3) + lines(hero.note, T(2), copyW, BODY_GLYPH) * T(2) * lh.normal : 0);
    offset = Math.max(0, ((((inner - gap) * 1.1) / 2.1) * (h / w) + 2 - copyH) / 2);
  }
  // The phone topbar allows a two-line brand inside its block padding (up to 80px); at 390 its tools never wrap to a second row.
  return PREVIEW_CHROME + (desktop ? 76 : 80) + (desktop ? Math.min(2 * S(8), 96) : Math.min(S(7), 40)) + offset + cta;
}

test('the hero CTA fits the first viewport under every theme (token-level estimate)', () => {
  for (const screen of screens) {
    for (const { theme, r } of themeModes.filter((t) => t.mode === 'light')) {
      assert.ok(heroCtaBottom(screen, r, true) <= 900, `${screen.id}/${theme.id}: CTA ends near ${Math.round(heroCtaBottom(screen, r, true))}px at 1440x900`);
      assert.ok(heroCtaBottom(screen, r, false) <= 844, `${screen.id}/${theme.id}: CTA ends near ${Math.round(heroCtaBottom(screen, r, false))}px at 390x844`);
    }
  }
  const hero = cssRules(WEB_STYLES).filter((rule) => rule.selectors.includes('.pp-web-section.pp-web-hero'));
  for (const rule of hero) assert.match(rule.body, /padding-block:min\(/, 'hero padding is capped for spacious themes');
  const titles = cssRules(WEB_STYLES).filter((rule) => rule.selectors.includes('.pp-web-hero-title'));
  const base = titles.filter((rule) => rule.query === null);
  assert.equal(base.length, 1, 'one base hero title rule');
  assert.equal(Object.fromEntries(declarations(base[0].body))['line-height'], 'var(--pp-lh-tight)', 'the hero title follows the theme line height');
  for (const rule of titles) {
    for (const [prop, value] of declarations(rule.body)) if (prop === 'line-height') assert.equal(value, 'var(--pp-lh-tight)', 'no breakpoint fixes the hero line height');
  }
});

// Minimal HTML walk: every <a> with its own classes and the classes of its ancestors.
const VOID_TAGS = new Set(['area', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
function anchorsOf(html) {
  const stack = []; const out = [];
  for (const [, close, tag, attrs, self] of html.matchAll(/<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>/g)) {
    if (close) { const at = stack.map((s) => s.tag).lastIndexOf(tag); if (at >= 0) stack.length = at; continue; }
    const cls = (attrs.match(/\sclass="([^"]*)"/)?.[1] ?? '').split(/\s+/).filter(Boolean);
    if (tag === 'a') out.push({ cls, ancestors: stack.flatMap((s) => s.cls) });
    if (!self && !VOID_TAGS.has(tag)) stack.push({ tag, cls });
  }
  return out;
}

test('every link the web blocks emit has a theme colour rule that reads in light and dark modes', () => {
  const rules = [...cssRules(SHARED_STYLES).map((r) => ({ ...r, shared: true })), ...cssRules(WEB_STYLES)].filter((r) => r.query === null && /(?:^|;)\s*color:/.test(r.body));
  // The rule's own target: the last compound of a selector without pseudo-classes.
  const targets = (anchor, sel) => {
    if (/:/.test(sel)) return false;
    const parts = sel.replace(/\s*>\s*/g, ' ').trim().split(/\s+/);
    const last = parts.at(-1);
    const own = [...last.matchAll(/\.([\w-]+)/g)].map((m) => m[1]);
    if (own.length) return (last.startsWith('a') || last.startsWith('.')) && own.every((c) => anchor.cls.includes(c));
    if (last !== 'a' || parts.length < 2) return false;
    return [...parts.at(-2).matchAll(/\.([\w-]+)/g)].map((m) => m[1]).every((c) => anchor.ancestors.includes(c));
  };
  const used = new Map();
  for (const screen of screens) {
    for (const anchor of anchorsOf(renderScreen(screen).map((r) => r.html).join(''))) {
      const rule = rules.findLast((r) => r.selectors.some((sel) => targets(anchor, sel)));
      assert.ok(rule, `${screen.id}: <a class="${anchor.cls.join(' ')}"> inside .${anchor.ancestors.slice(-2).join(' .')} has no colour rule`);
      if (!rule.shared) used.set(rule.selectors.join(','), Object.fromEntries(declarations(rule.body)).color);
    }
  }
  assert.ok([...used.keys()].some((k) => k.includes('.pp-web-detail-link')), 'contact detail links are styled');
  for (const [selector, colour] of used) {
    if (colour === 'inherit') continue;
    for (const { theme, mode, r } of themeModes) {
      const pal = paletteOf(r);
      const fg = resolveColour(colour, pal, pal.bg);
      assert.ok(fg, `${selector}: ${colour} is a theme role`);
      for (const bg of ['bg', 'surface', 'surface-alt']) {
        assert.ok(contrastRatio(fg.hex, pal[bg]) >= 4.5, `${theme.id}/${mode} ${selector}: ${colour} on ${bg} is ${contrastRatio(fg.hex, pal[bg])}:1`);
      }
    }
  }
});

test('action labels, the phone header action and logo names stay on one line (UX-CRAFT-08)', () => {
  const rules = cssRules(WEB_STYLES);
  const phone = rules.filter((r) => r.query?.includes('43.75rem'));
  // A link button taller than a control reads as a nested container, so no web rule lets a button wrap.
  for (const r of rules.filter((x) => x.selectors.some((sel) => sel.includes('.pp-btn')))) {
    assert.doesNotMatch(r.body, /white-space:normal|max-inline-size/, `${r.selectors[0]} keeps button labels on one line`);
  }
  const actions = rules.find((r) => r.query === null && r.selectors.includes('.pp-web-plan-action .pp-btn'));
  assert.match(actions.body, /white-space:nowrap/);
  assert.match(actions.body, /padding:min\(var\(--pp-space-3\),\.75rem\)/, 'block padding is capped so the control stays under 56px');
  // The phone header keeps its one action visible; only sign-in moves into the menu.
  for (const r of phone.filter((x) => x.selectors.some((sel) => sel.includes('topbar')))) {
    if (/display:none/.test(r.body)) assert.deepEqual(r.selectors, ['.pp-web-topbar-tools > .pp-web-signin'], `${r.selectors.join(', ')} hides only sign-in`);
  }
  assert.ok(phone.some((r) => r.selectors.includes('.pp-web-topbar-tools > .pp-btn') && /font-size:var\(--pp-type-2\)/.test(r.body)), 'the phone header action is compact');
  // Logo names never wrap; whole logos flow instead.
  const logo = rules.filter((r) => r.selectors.some((sel) => /\.pp-web-logo(?![-\w])/.test(sel)));
  assert.match(logo.find((r) => r.query === null && r.selectors.includes('.pp-web-logo')).body, /white-space:nowrap/);
  for (const r of logo) assert.doesNotMatch(r.body, /white-space:normal/, `${r.selectors[0]} keeps logo names on one line`);
});

test('invalid fields expose aria-invalid and their error only under the validation modifier; submit is a submit button', () => {
  for (const screen of screens.filter((s) => variantOf(s).regions.some((r) => r.block === 'blk-web-contact-form'))) {
    const html = renderScreen(screen).find((r) => r.block === 'blk-web-contact-form').html;
    const fields = [...html.matchAll(/<div class="pp-web-field[^"]*"[^>]*>[\s\S]*?(?=<div class="pp-web-field|<\/div><div class="pp-web-form-foot")/g)].map((m) => m[0]);
    assert.ok(fields.length > 0);
    for (const f of fields) {
      const open = f.slice(0, f.indexOf('>'));
      const inValidation = open.includes('data-when-modifier="validation"');
      assert.equal(/aria-invalid="true"/.test(f), inValidation, `${screen.id}: aria-invalid only inside the validation copy`);
      assert.equal(/class="pp-web-error"/.test(f), inValidation, `${screen.id}: errors live only in the validation copy`);
      if (inValidation) assert.match(f, /aria-describedby="[^"]*-error"/);
    }
    for (const m of html.matchAll(/<a href="#([^"]+)"/g)) assert.match(m[1], /-invalid$/, 'the error summary links to the invalid copy');
    const submits = buttons(html).filter((b) => b.attrs.includes('type="submit"'));
    assert.equal(submits.length, 2, `${screen.id}: submit and its saving state are submit buttons`);
    // UX-P4-07: every empty required field carries an error, and the summary lists exactly those errors.
    const form = screen.content.regions[variantOf(screen).regions.find((r) => r.block === 'blk-web-contact-form').id].form;
    const emptyRequired = form.fields.filter((x) => x.required && (x.type === 'checkbox' ? x.value !== true : !x.value));
    assert.ok(emptyRequired.length > 0);
    for (const x of emptyRequired) {
      assert.ok(x.error, `${screen.id}: required field ${x.id} has error copy`);
      assert.match(html, new RegExp(`id="r-contact-field-${x.id}-invalid"[^>]*aria-invalid="true"`), `${screen.id}: ${x.id} is flagged under validation`);
    }
    const listed = [...html.matchAll(/<li><a href="#r-contact-field-([\w-]+)-invalid">/g)].map((m) => m[1]);
    assert.deepEqual(listed, form.fields.filter((x) => x.error).map((x) => x.id), `${screen.id}: the summary matches the flagged fields`);
    // VIS-20: the sending copy reports aria-busy, and its submit keeps focus (aria-disabled, never disabled).
    const busy = html.match(/<form class="pp-web-form" novalidate aria-busy="true" data-when-modifier="saving">[\s\S]*?<\/form>/)?.[0];
    assert.ok(busy, `${screen.id}: the saving state is a busy form`);
    const sending = buttons(busy).filter((b) => b.attrs.includes('type="submit"'));
    assert.equal(sending.length, 1);
    assert.match(sending[0].attrs, /\saria-disabled="true"/);
    assert.doesNotMatch(busy, /\sdisabled[\s>]|aria-invalid|data-(?:when|unless)-modifier="validation"/, `${screen.id}: the busy copy stays focusable and unflagged`);
    assert.doesNotMatch(withoutModifierCopies(html), /aria-busy|aria-disabled/, `${screen.id}: the idle form is neither busy nor disabled`);
  }
  const strictCtx = ctxFor('c', { strict: true });
  const gap = { ...sampleSlots.get('blk-web-contact-form') };
  gap.form = { ...gap.form, fields: gap.form.fields.map((x) => (x.required && x.error && x.type !== 'select' ? { ...x, error: undefined } : x)) };
  assert.throws(() => WEB_BLOCKS['blk-web-contact-form'](blockById.get('blk-web-contact-form'), gap, strictCtx), /required and empty/);
  assert.match(WEB_BLOCKS['blk-web-contact-form'](blockById.get('blk-web-contact-form'), gap, ctxFor('c')), /class="pp-web-invalid" role="note"/);
  // The saving submit is a disabled primary button. Its colours come from the shared `.pp-btn:disabled`
  // rule, which follows the primary kind in the cascade; no web rule fades or recolours a button.
  const shared = cssRules(SHARED_STYLES);
  const primaryAt = shared.findIndex((rule) => rule.selectors.includes('.pp-btn[data-kind=primary]'));
  const disabledAt = shared.findIndex((rule) => rule.selectors.includes('.pp-btn:is(:disabled,[aria-disabled="true"])'));
  assert.ok(primaryAt >= 0 && disabledAt > primaryAt, 'the disabled style overrides the primary kind');
  assert.doesNotMatch(shared[disabledAt].body, /opacity|filter:/);
  const disabled = Object.fromEntries(declarations(shared[disabledAt].body));
  const webRules = cssRules(WEB_STYLES).filter((rule) => rule.selectors.some((sel) => /\.pp-btn|saving|pp-web-form/.test(sel)));
  assert.ok(webRules.some((rule) => rule.selectors.some((sel) => sel.includes('data-modifiers~="saving"'))));
  // The shared rule styles an aria-disabled submit; the one web button colour rule only keeps that exact
  // look under the pointer, where the shared kind hovers match `:not(:disabled)`.
  const ariaDisabled = webRules.filter((rule) => rule.selectors.some((sel) => sel.includes('[aria-disabled="true"]')));
  assert.equal(ariaDisabled.length, 1);
  assert.deepEqual(ariaDisabled[0].selectors, ['.pp-frame[data-profile="web"] .pp-btn[aria-disabled="true"]:hover']);
  assert.deepEqual(Object.fromEntries(declarations(ariaDisabled[0].body)), disabled, 'aria-disabled wears exactly the shared .pp-btn:disabled look');
  for (const rule of webRules) {
    assert.doesNotMatch(rule.body, /opacity|filter:/, `${rule.selectors[0]} never fades the saving submit`);
    if (rule.selectors.some((sel) => sel.includes('.pp-btn')) && rule !== ariaDisabled[0]) assert.doesNotMatch(rule.body, /(?:^|;)\s*(?:color|background(?:-color)?):/, `${rule.selectors[0]} leaves button colours to the shared kinds`);
  }
  for (const { theme, mode, r } of themeModes) {
    const pal = paletteOf(r);
    const fg = resolveColour(disabled.color, pal, pal.surface);
    const bg = resolveColour(disabled.background, pal, pal.surface);
    assert.ok(fg && bg, 'the disabled colours resolve to theme roles');
    assert.ok(contrastRatio(fg.hex, bg.hex) >= 4.5, `${theme.id}/${mode}: the saving submit text is ${contrastRatio(fg.hex, bg.hex)}:1`);
  }
});

test('states keep their recovery controls, and corporate and agency pages carry a team section', () => {
  // No-results needs filters in a persistent region. The storefront filters live inside the product grid,
  // which a non-data state replaces, so the shop lists empty and error and no web page lists no-results.
  const persistentFilters = (tpl) => tpl.variants.every((v) => v.regions.some((r) => ['filters', 'toolbar'].includes(r.id)));
  for (const tpl of webTemplates) assert.ok(!tpl.states.includes('no-results') || persistentFilters(tpl), `${tpl.id}: no-results needs filters in a persistent region`);
  assert.deepEqual(webTemplates.filter((tpl) => tpl.states.includes('no-results')).map((tpl) => tpl.id), []);
  const shop = webTemplates.find((tpl) => tpl.id === 'web-page-ecommerce');
  assert.deepEqual(shop.states, ['data', 'loading', 'empty', 'error']);
  // UX-P4-09: static sections stay in every state; only the storefront grid gives way to a state panel.
  const STRUCTURE = ['appbar', 'header', 'footer'];
  for (const tpl of webTemplates) {
    for (const v of tpl.variants) {
      for (const r of v.regions) {
        if (STRUCTURE.includes(r.id)) continue;
        assert.equal(r.persistent === true, r.block !== 'blk-web-product-grid', `${tpl.id}/${v.id}: ${r.id} is ${r.persistent ? 'persistent' : 'a data region'}`);
      }
    }
  }
  const shopScreen = screens.find((s) => s.template === shop.id);
  for (const base of ['empty', 'error']) {
    const doc = renderDesignDocument(designForScreen(shopScreen, { catalog: themeCatalog, state: { base, modifiers: [] } }), { catalog: themeCatalog });
    const panel = doc.match(new RegExp(`<section class="pp-state-panel" data-state-panel="${base}"[\\s\\S]*?</section>`))?.[0];
    assert.ok(panel, `the shop renders its ${base} panel`);
    const copy = { ...fragment.labels, ...shopScreen.labels };
    assert.ok(panel.includes(`<h2>${escapeText(copy[`state_${base}_title`])}</h2>`), `the ${base} panel names what happened to the collection`);
    assert.ok(panel.includes(escapeText(copy[`state_${base}`])), `the ${base} panel uses the public-page copy`);
    assert.doesNotMatch(panel, /\brecords?\b|approved content/i, `the ${base} panel shows no operational copy`);
    if (base === 'error') assert.match(panel, /<button type="button" class="pp-btn"[^>]*data-state-action="retry"/, 'the error panel offers a retry control');
    else assert.ok(panel.includes(`data-state-action="empty">${escapeText(copy.state_empty_action)}</button>`), 'the empty panel offers a way to the rest of the shop');
    const data = [...doc.matchAll(/<section class="pp-region"[^>]*data-region="([\w-]+)"[^>]*>/g)].filter((m) => m[0].includes('data-data-region')).map((m) => m[1]);
    assert.deepEqual(data, ['products'], `${base}: only the product grid gives way to the panel`);
  }
  for (const id of ['web-page-corporate', 'web-page-agency']) {
    const tpl = webTemplates.find((t) => t.id === id);
    assert.ok(tpl.variants.every((v) => v.regions.some((r) => r.block === 'blk-web-team')), `${id} has a team section`);
  }
  const team = WEB_BLOCKS['blk-web-team'](blockById.get('blk-web-team'), sampleSlots.get('blk-web-team'), ctxFor('t'));
  assert.match(team, /class="pp-avatar" aria-hidden="true"/);
  assert.doesNotMatch(team, /<img\b|pp-web-media/);
});

test('web text keeps to six sizes and comparison values align as numbers (UX-CRAFT-02, UX-CRAFT-03)', () => {
  // The smallest web text step is --pp-type-2; a page mixing a form, pricing and a portfolio would
  // otherwise reach seven non-display sizes. The rendered craft score runs in the Phase 3 browser probe.
  assert.doesNotMatch(WEB_STYLES, /--pp-type-1\)/);
  const rule = cssRules(WEB_STYLES).find((r) => /text-align:end/.test(r.body) && r.selectors.includes('.pp-web-compare-table .pp-data-table td'));
  assert.ok(rule, 'comparison cells have an end-alignment rule');
  assert.ok(rule.selectors.includes('.pp-web-compare-table .pp-data-table thead th:not(:first-child)'), 'plan headers align with their values');
  assert.match(rule.body, /text-align:end/);
  assert.match(rule.body, /font-variant-numeric:tabular-nums/);
  const tables = screens.flatMap((s) => renderScreen(s)).filter((r) => r.block === 'blk-web-comparison');
  assert.ok(tables.length > 0 && tables.every((r) => r.html.includes('<div class="pp-web-compare-table">')));
});

// Action labels never wrap (UX-CRAFT-08), so blocks-web caps them; these mirror its constants.
const ACTION_MAX = 24;
const HEADER_ACTION_MAX = 20;
const CARD_ACTION_MAX = 12;
const labelOf = (n) => 'Download our warehouse map now '.repeat(3).slice(0, n - 1) + 'x';
const ACTION_CASES = [
  ['hero primary', 'blk-web-hero', (l) => ({ title: 'Title', primary: l }), ACTION_MAX],
  ['hero secondary', 'blk-web-hero', (l) => ({ title: 'Title', secondary: l }), ACTION_MAX],
  ['band primary', 'blk-web-cta-band', (l) => ({ title: 'Title', primary: l }), ACTION_MAX],
  ['plan action', 'blk-web-pricing', (l) => ({ plans: [{ name: 'Team', price: '$10', action: l, highlighted: true }] }), ACTION_MAX],
  ['spotlight action', 'blk-web-spotlight', (l) => ({ title: 'Title', action: l }), ACTION_MAX],
  ['case action', 'blk-web-case-study', (l) => ({ title: 'Title', action: l }), ACTION_MAX],
  ['products action', 'blk-web-product-grid', (l) => ({ title: 'Title', action: l }), ACTION_MAX],
  ['form submit', 'blk-web-contact-form', (l) => ({ form: { fields: [{ id: 'name', label: 'Name', type: 'text' }], submit: l } }), ACTION_MAX],
  ['header action', 'blk-web-site-header', (l) => ({ brand: 'Brand', action: l }), HEADER_ACTION_MAX],
  ['product card action', 'blk-web-product-grid', (l) => ({ items: [{ name: 'Tote', price: '$10', media: { alt: 'Tote' }, action: l }] }), CARD_ACTION_MAX],
];

test('action labels are capped: at the cap they render, over it a preview marks them and strict rendering throws', () => {
  for (const [name, id, slots, max] of ACTION_CASES) {
    const draw = (label, extra) => WEB_BLOCKS[id](blockById.get(id), slots(label), ctxFor('r', extra));
    const fits = draw(labelOf(max));
    assert.match(fits, new RegExp(`class="pp-btn"[^>]*>${labelOf(max)}</(?:a|button)>`), `${name}: a ${max}-character label renders`);
    assert.doesNotMatch(fits, /pp-web-invalid/);
    const over = draw(labelOf(max + 1));
    assert.doesNotMatch(over, new RegExp(`>${labelOf(max + 1)}<`), `${name}: an over-long label never renders as a control`);
    assert.match(over, new RegExp(`<span class="pp-web-invalid" role="note">${escapeText(labels.web_invalid)} [^<]*must be 1 to ${max} characters`), `${name}: the preview marks it`);
    assert.throws(() => draw(labelOf(max + 1), { strict: true }), (error) => error instanceof TypeError && new RegExp(`must be 1 to ${max} characters`).test(error.message), `${name}: strict rendering rejects it`);
  }
  const screen = structuredClone(screens.find((s) => s.id === 'saas-product-led'));
  screen.content.regions.cta.primary = labelOf(ACTION_MAX + 1);
  assert.throws(() => assertDesignRenders(designForScreen(screen, { catalog: themeCatalog }), { catalog: themeCatalog }), /Region cta \(blk-web-cta-band\): primary must be 1 to 24/);
  // Every shipped page passes the strict handoff check.
  for (const s of screens) assert.equal(assertDesignRenders(designForScreen(s, { catalog: themeCatalog }), { catalog: themeCatalog }), true, s.id);
});

test('a label at the cap fits its narrowest container at 1440, 768 and 360 px under every theme (token-level stress)', () => {
  // Widest-case advance: the heading factor of the family the button inherits. The rendered stress
  // (15 themes at 390 and 360) runs with the Phase 3 browser probes. The model reads these rules:
  const rules = cssRules(WEB_STYLES);
  const has = (sel, body, query = null) => assert.ok(rules.some((r) => (query ? r.query?.includes(query) : r.query === null) && r.selectors.includes(sel) && r.body.includes(body)), `${sel} ${query ?? 'base'} keeps ${body}`);
  has('.pp-web-plan-action .pp-btn', 'padding-inline:var(--pp-space-3);font-size:var(--pp-type-3)');
  has('.pp-web-plan', 'padding:min(var(--pp-space-6),2rem)');
  for (const sel of ['.pp-web-actions .pp-btn', '.pp-web-plan-action .pp-btn', '.pp-web-form-foot .pp-btn']) has(sel, 'padding-inline:var(--pp-space-3);font-size:var(--pp-type-3)', '43.75rem');
  has('.pp-web-wrap', 'padding-inline:min(var(--pp-space-4),1rem)', '43.75rem');
  for (const sel of ['.pp-web-band-panel', '.pp-web-form', '.pp-web-plan']) has(sel, 'min(var(--pp-space-5),1.25rem)', '43.75rem');
  has('.pp-web-topbar-tools > .pp-btn', 'padding-inline:var(--pp-space-2);font-size:var(--pp-type-2)', '43.75rem');
  for (const { theme, r } of themeModes.filter((x) => x.mode === 'light')) {
    const T = (n) => r.typography.scale[n - 1];
    const S = (n) => r.spacing.scale[n - 1];
    const k = advance(r.typography.family.body, true);
    const border = 2 * Math.max(1, r.border?.width ?? 1);
    const text = ACTION_MAX * T(3) * k;
    const phone = 360 - 2 * Math.min(S(4), 16);
    // Phone: hero, band panel, form and plan card, compact buttons (padding-inline space-3, type-3).
    for (const [where, inset] of [['hero', 0], ['band', 2 * Math.min(S(5), 20)], ['form', 2 * Math.min(S(5), 20)], ['plan', 2 * Math.min(S(5), 20)]]) {
      assert.ok(text <= phone - inset - 2 * S(3) - border, `${theme.id} ${where} at 360: ${Math.round(text)}px label in ${Math.round(phone - inset - 2 * S(3) - border)}px`);
    }
    // Header at 360: compact action (type-2, space-2 padding), gap, menu toggle; the brand keeps its mark and wraps its name.
    const header = HEADER_ACTION_MAX * T(2) * k + 2 * S(2) + border + S(2) + 44;
    assert.ok(header + S(2) + 24 + S(2) <= phone, `${theme.id} header at 360: ${Math.round(header)}px of tools`);
    // Desktop: three plan cards (type-3, space-3 padding); tablet: the horizontal plan card's action column.
    const desktop = (Math.min(1440, 1200) - 2 * S(6) - 2 * S(5)) / 3 - 2 * Math.min(S(6), 32);
    assert.ok(text <= desktop - 2 * S(3) - border, `${theme.id} plan at 1440`);
    const tablet = (768 - 2 * S(6) - 2 * Math.min(S(6), 32) - S(6)) / 2;
    assert.ok(text <= tablet - 2 * S(3) - border, `${theme.id} plan at 768`);
  }
});

test('the comparison table becomes one card per plan on phones', () => {
  const screen = screens.find((s) => s.id === 'saas-sales-led');
  const table = screen.content.regions.compare.table;
  const html = renderScreen(screen).find((r) => r.block === 'blk-web-comparison').html;
  const cards = [...html.matchAll(/<li class="pp-web-compare-card"><h3 class="pp-web-compare-name">([^<]*)<\/h3><dl class="pp-web-compare-list">(.*?)<\/dl><\/li>/g)];
  assert.deepEqual(cards.map((m) => m[1]), table.columns.slice(1).map((c) => escapeText(c.label)));
  cards.forEach((m, i) => assert.deepEqual(
    [...m[2].matchAll(/<div class="pp-web-compare-row"><dt>([^<]*)<\/dt><dd>([^<]*)<\/dd><\/div>/g)].map((x) => [x[1], x[2]]),
    table.rows.map((row) => [escapeText(String(row[0])), escapeText(String(row[i + 1]))]),
  ));
  const rules = cssRules(WEB_STYLES);
  const base = (sel) => rules.filter((r) => r.query === null && r.selectors.includes(sel)).map((r) => r.body).join(';');
  const phone = (sel) => rules.filter((r) => r.query?.includes('43.75rem') && r.selectors.includes(sel)).map((r) => r.body).join(';');
  assert.match(base('.pp-web-compare-cards'), /display:none/, 'cards stay hidden above phone width');
  assert.match(phone('.pp-web-compare-cards'), /display:grid/, 'phones show the cards');
  assert.match(phone('.pp-web-compare-table'), /display:none/, 'phones drop the sideways-scrolling table');
  assert.ok(!rules.some((r) => r.query?.includes('56.25rem') && r.selectors.some((s) => s.startsWith('.pp-web-compare-')) && /display:/.test(r.body)), 'tablets keep the table');
});

test('detail links, plan lists, the header, outline edges and error links keep their wrap, size and contrast rules', () => {
  const rules = cssRules(WEB_STYLES);
  const decl = (sel, query = null) => rules.filter((r) => (query ? r.query?.includes(query) : r.query === null) && r.selectors.includes(sel)).flatMap((r) => declarations(r.body));
  assert.ok(decl('.pp-web-detail-link').some(([p, v]) => p === 'text-decoration' && v === 'underline'), 'contact links are underlined, not colour-only');
  for (const r of rules.filter((x) => x.selectors.some((s) => s.includes('pp-web-detail-link')))) assert.doesNotMatch(r.body, /text-decoration:none/);
  assert.ok(decl('.pp-web-checks').some(([p, v]) => p === 'align-content' && v === 'start'), 'feature lists do not stretch to the row height');
  // VIS-05: on phones the brand wraps between words, and when its longest word and the header tools
  // cannot share a row the tools wrap under it instead of covering it (flex-basis 0 with the automatic
  // minimum; overflow-wrap:anywhere would erase that minimum and break the name mid-word).
  const brand = Object.fromEntries(decl('.pp-web-brand', '43.75rem'));
  assert.equal(brand['white-space'], 'normal', 'a long brand wraps on phones instead of pushing the header action');
  assert.equal(brand.flex, '1 1 0');
  assert.equal(brand['max-inline-size'], '100%');
  assert.ok(!('min-width' in brand), 'the brand keeps its longest word as its minimum');
  assert.equal(Object.fromEntries(decl('.pp-web-brand span', '43.75rem'))['overflow-wrap'], 'break-word');
  assert.equal(Object.fromEntries(decl('.pp-web-topbar-inner', '43.75rem'))['flex-wrap'], 'wrap');
  // VIS-06: phone footer links are 44px line boxes; VIS-10: control edges use the 3:1 control border.
  const foot = Object.fromEntries(decl('.pp-web-foot-col a', '43.75rem'));
  assert.equal(foot['min-block-size'], '2.75rem');
  assert.deepEqual(rules.find((r) => r.selectors.includes('.pp-web-foot-col a') && r.query?.includes('43.75rem')).selectors, ['.pp-web-foot-col a', '.pp-web-foot-links a']);
  const edge = rules.find((r) => r.selectors.includes('.pp-frame[data-profile="web"] .pp-web-menu-toggle'));
  assert.deepEqual(edge?.selectors, ['.pp-frame[data-profile="web"] .pp-input', '.pp-frame[data-profile="web"] .pp-chip:not([aria-pressed=true])', '.pp-frame[data-profile="web"] .pp-btn[data-kind=secondary]:not(:disabled)', '.pp-frame[data-profile="web"] .pp-web-menu-toggle']);
  assert.equal(edge.body, 'border-color:var(--pp-control-border)');
  // Plain --pp-border edges remain only on the step divider (decoration), the toggle's base rule (overridden
  // above) and the disabled look; hairlines elsewhere are decorative colour mixes.
  const plain = rules.filter((r) => declarations(r.body).some(([p, v]) => p.startsWith('border') && v.includes('var(--pp-border)') && !v.includes('color-mix')));
  assert.deepEqual(plain.map((r) => r.selectors[0]), ['.pp-web-menu-toggle', '.pp-web-step', '.pp-frame[data-profile="web"] .pp-btn[aria-disabled="true"]:hover']);
  // VIS-10 (web): on the tinted band and the gradient hero the outline edge is --pp-muted, which keeps 3:1
  // against every tint those surfaces paint, where the control border can drop to about 2.1:1.
  const tinted = rules.filter((r) => r.body === 'border-color:var(--pp-muted)').flatMap((r) => r.selectors);
  assert.deepEqual(tinted, ['.pp-frame[data-profile="web"] .pp-web-band-panel .pp-btn[data-kind=secondary]:not(:disabled)', '.pp-frame[data-profile="web"][data-expressive~="gradient"] .pp-web-hero .pp-btn[data-kind=secondary]:not(:disabled)']);
  for (const { theme, mode, r } of themeModes) {
    const pal = paletteOf(r);
    const hero = mix(pal.accent, pal.bg, 0.18);
    const multi = mix(pal['chart-cat-2'], mix(pal.accent, pal.bg, 0.14), 0.1);
    for (const [name, surface] of Object.entries({ soft: pal.soft, bandEnd: mix(pal.soft, pal.surface, 0.35), hero, multi })) {
      assert.ok(contrastRatio(pal.muted, surface) >= 3, `${theme.id}/${mode}: the muted edge on ${name} is ${contrastRatio(pal.muted, surface).toFixed(2)}:1`);
    }
  }
  // VIS-R-04: error summary links are 24px targets on their own rows.
  assert.equal(Object.fromEntries(decl('.pp-web-error-summary a'))['min-block-size'], '1.5rem');
  assert.equal(Object.fromEntries(decl('.pp-web-error-summary ul')).display, 'grid');
  // VIS-R-02: the desktop nav wraps between links instead of running under the header tools, its links are
  // 24px targets, and the topbar gaps stay capped so wide theme fonts keep room.
  const links = Object.fromEntries(decl('.pp-web-menu-links'));
  assert.equal(links['flex-wrap'], 'wrap');
  assert.equal(Object.fromEntries(decl('.pp-web-menu-nav'))['min-width'], 'min-content');
  assert.equal(Object.fromEntries(decl('.pp-web-menu-nav .pp-web-menu-link'))['min-block-size'], '1.5rem');
  assert.equal(Object.fromEntries(decl('.pp-web-topbar-tools')).flex, 'none');
  assert.equal(Object.fromEntries(decl('.pp-web-topbar-inner')).gap, 'min(var(--pp-space-7),3rem)');
  assert.match(links.gap, /^var\(--pp-space-1\) min\(var\(--pp-space-6\),2rem\)$/);
});

test('plans, the CTA band and the contact form wrap intrinsically between the tablet breakpoint and wide desktop', () => {
  // No third breakpoint (B-002): a plan column, the band actions and the form never shrink below what a
  // cap-length action needs; they move to the next row instead. The rendered stress runs at 1440, 1024,
  // 960, 920, 768, 390 and 360 px with the Phase 3 browser probes.
  const rules = cssRules(WEB_STYLES);
  assert.deepEqual([...new Set(rules.map((r) => r.query).filter(Boolean))].sort(), ['@container pattern (max-width:43.75rem)', '@container pattern (max-width:56.25rem)']);
  const decl = (sel, query = null) => Object.fromEntries(rules.filter((r) => (query ? r.query?.includes(query) : r.query === null) && r.selectors.includes(sel)).flatMap((r) => declarations(r.body)));
  const minCh = (value, rest) => {
    const m = value?.match(new RegExp(`^calc\\((\\d+)ch \\+ ${rest.replace(/[()*+]/g, '\\$&')} \\+ 4px\\)$`));
    assert.ok(m, `minimum width formula: ${value}`);
    return Number(m[1]);
  };
  const grid = decl('.pp-web-plan-grid');
  assert.ok(minCh(grid['--pp-web-plan-min'], '2 * var(--pp-space-3) + 2 * min(var(--pp-space-6),2rem)') >= ACTION_MAX + 2, 'a plan column keeps room for a cap-length label at type-3');
  assert.equal(grid['grid-template-columns'], 'repeat(auto-fit,minmax(min(100%,var(--pp-web-plan-min)),1fr))');
  for (const r of rules.filter((x) => x.query === null && x.selectors.some((s) => s.startsWith('.pp-web-plan-grid')) && /grid-template-columns/.test(x.body))) {
    assert.match(r.body, /repeat\(auto-fit,minmax\(min\(100%,/, `${r.selectors[0]} wraps instead of fixing a column count`);
  }
  assert.match(decl('.pp-web-plan-grid[data-count="4"]')['grid-template-columns'], /max\(var\(--pp-web-plan-min\),calc\(\(100% - 2 \* var\(--pp-space-5\)\) \/ 3 \+ 1px\)\)/, 'four plans pair up rather than leave one alone');
  const band = decl('.pp-web-band-panel');
  assert.equal(band.display, 'flex');
  assert.equal(band['flex-wrap'], 'wrap');
  assert.equal(decl('.pp-web-band-copy').flex, '1 1 22rem');
  const act = decl('.pp-web-band-act');
  assert.equal(act.flex, '0 1 auto', 'band actions keep their width and move under the copy');
  assert.equal(act['min-width'], undefined, 'band actions never shrink below their widest button');
  const contact = decl('.pp-web-contact-grid');
  assert.equal(contact.display, 'flex');
  assert.equal(contact['flex-wrap'], 'wrap');
  const formCh = minCh(contact['--pp-web-form-min'], '2 * var(--pp-space-5) + 2 * var(--pp-space-7)');
  const ratio = Math.max(...themeModes.map(({ r }) => r.typography.scale[3] / r.typography.scale[2]));
  assert.ok(formCh >= (ACTION_MAX + 2) * ratio, `the form keeps room for a cap-length submit at type-4 (${formCh}ch for ratio ${ratio})`);
  assert.equal(decl('.pp-web-form')['min-width'], 'min(100%,var(--pp-web-form-min))');
  assert.equal(decl('.pp-web-form').flex, '1.3 1 0');
  assert.equal(decl('.pp-web-contact-intro')['min-width'], 'min(100%,16rem)');
  const tablet = rules.find((r) => r.query?.includes('56.25rem') && /flex-basis:100%/.test(r.body));
  assert.deepEqual(tablet?.selectors, ['.pp-web-band-copy', '.pp-web-band-act', '.pp-web-contact-intro', '.pp-web-form'], 'tablets stack the band and the contact form');
});

test('a form-first page opens with its form, store and plan copy agree, and hero art varies', () => {
  // UX-P4-10: the form follows the hero directly, so the hero CTA lands on it.
  const lead = webTemplates.find((tpl) => tpl.id === 'web-page-lead-gen').variants.find((v) => v.id === 'form-first');
  assert.deepEqual(lead.regions.slice(0, 3).map((r) => r.block), ['blk-web-site-header', 'blk-web-hero', 'blk-web-contact-form']);
  // UX-P4-20: one name per category, no "New" item under a bestseller title, and no colour the theme art cannot draw.
  const shop = screens.find((s) => s.template === 'web-page-ecommerce').content.regions;
  const footerShop = shop.footer.columns.find((c) => c.title === 'Shop').links;
  for (const link of shop.appbar.links.filter((l) => !['Repairs', 'Journal'].includes(l))) assert.ok(footerShop.includes(link), `header category "${link}" matches the footer`);
  assert.ok(shop.products.filters.some((f) => f.label === 'Small goods') && footerShop.includes('Small goods'));
  if (shop.products.items.some((x) => x.flag === 'New')) assert.doesNotMatch(shop.products.title, /^Bestsellers\b(?! and new)/, 'new arrivals are not called bestsellers');
  const COLOUR = /\b(?:charcoal|olive|tan|navy|brown|black|grey|gray|green|blue|red|indigo|natural)\b/i;
  for (const x of shop.products.items) {
    assert.doesNotMatch(`${x.meta} ${x.media.alt}`, COLOUR, `${x.name}: theme art draws in theme tones, so the copy names no colour`);
  }
  assert.doesNotMatch(shop.header.media.alt, COLOUR);
  // UX-P4-21: the highlighted plan repeats the page CTA, so its siblings ask for the same kind of next step.
  const service = screens.find((s) => s.id === 'service-standard').content.regions;
  const plans = service.pricing.plans;
  assert.equal(plans.find((p) => p.highlighted).action, service.header.primary);
  for (const p of plans.filter((x) => !x.highlighted)) assert.equal(p.action, `Ask about ${p.name}`);
  // VIS-24: hero art varies across templates; only the two SaaS variants and the service page share a screen view.
  const heroArt = new Map();
  for (const sc of screens) { const m = sc.content.regions.header.media; if (m) heroArt.set(m.kind, [...(heroArt.get(m.kind) ?? []), sc.template]); }
  assert.ok(heroArt.size >= 7, `${heroArt.size} hero compositions`);
  for (const [kind, used] of heroArt) if (kind !== 'window') assert.equal(new Set(used).size, 1, `${kind} hero art is used by ${[...new Set(used)].join(', ')}`);
});
