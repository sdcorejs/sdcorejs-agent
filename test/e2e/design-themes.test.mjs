import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, readFileSync } from 'node:fs';

import * as tokens from '../../_refs/design/visual-library/tokens.mjs';
import * as library from '../../_refs/design/visual-library/library.mjs';
import { deriveTheme, importTokens } from '../../_refs/design/visual-library/brand-tokens.mjs';

const VL = new URL('../../_refs/design/visual-library/', import.meta.url);
const readJson = (path) => JSON.parse(readFileSync(new URL(path, VL), 'utf8'));

const THEME_IDS = ['enterprise', 'minimal', 'modern-saas', 'premium', 'editorial', 'creative', 'dark', 'high-contrast', 'data-dense'];
const fragment = () => readJson('catalog/themes.json');
const theme = (id) => readJson(`themes/v2/${id}.json`);
const themes = () => THEME_IDS.map(theme);
// Fragment-only catalog: theme checks stay independent of the other authors' fragments.
const themesCatalog = () => library.loadCatalogV2({ fragments: { themes: fragment() } });

const floorOf = (t) => (t.direction === 'high-contrast' ? 7 : 4.5);
const modesOf = (t) => tokens.THEME_MODES.filter((m) => t.color[m]);
const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
// CIE76 colour difference in Lab (D65); enough to catch near-identical neighbours.
function lab(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const xyz = [(0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, 0.2126 * r + 0.7152 * g + 0.0722 * b, (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883];
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const [fx, fy, fz] = xyz.map(f);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
const deltaE = (a, b) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]));
const getPath = (obj, path) => path.split('.').reduce((v, k) => (v === undefined || v === null ? undefined : v[k]), obj);
const tokenGroups = (t) => ({ color: t.color, typography: t.typography, spacing: t.spacing, radius: t.radius, elevation: t.elevation, chart: t.chart });
const withoutProse = (t) => { const { description, adaptation, ...rest } = t; return rest; };

// ---------------------------------------------------------------- directional themes (AC-002)

test('nine directional v2 themes validate and load through loadThemeV2', () => {
  const catalog = themesCatalog();
  for (const id of THEME_IDS) {
    assert.ok(existsSync(new URL(`themes/v2/${id}.json`, VL)), `${id} file`);
    const t = theme(id);
    assert.deepEqual(tokens.validateTheme(t), [], id);
    assert.equal(t.id, id);
    assert.equal(t.direction, id, `${id} direction equals id`);
    assert.ok(tokens.THEME_DIRECTIONS.includes(t.direction), id);
    assert.equal(typeof t.description, 'string', `${id} description`);
    assert.deepEqual(library.loadThemeV2(id, { catalog }), t, `${id} loadThemeV2`);
  }
});

test('theme sources resolve: in-house work cites sdcorejs-agent-in-house', () => {
  const sourceIds = new Set(readJson('sources.json').sources.map((s) => s.id));
  for (const t of themes()) {
    assert.ok(t.source_refs.includes('sdcorejs-agent-in-house'), t.id);
    for (const ref of t.source_refs) assert.ok(sourceIds.has(ref), `${t.id}: ${ref}`);
  }
});

test('every pair of directional themes differs in at least four token groups (themeDistance)', () => {
  const list = themes();
  const close = [];
  for (let i = 0; i < list.length; i += 1) {
    for (let j = i + 1; j < list.length; j += 1) {
      const distance = tokens.themeDistance(list[i], list[j]);
      if (distance < 4) close.push(`${list[i].id}/${list[j].id}=${distance}`);
    }
  }
  assert.deepEqual(close, []);
});

test('every declared mode passes checkThemeContrast (4.5:1 text, 7:1 for high-contrast)', () => {
  for (const t of themes()) {
    const result = tokens.checkThemeContrast(t);
    assert.equal(result.ok, true, `${t.id}: ${JSON.stringify(result.failures)}`);
    const text = result.checks.filter((c) => c.kind === 'text');
    assert.ok(text.every((c) => c.min === floorOf(t)), t.id);
    assert.ok(text.filter((c) => c.pair.startsWith('status-')).length === 5 * modesOf(t).length, `${t.id} status pairs`);
  }
  assert.ok(tokens.checkThemeContrast(theme('high-contrast')).checks.filter((c) => c.kind === 'text').every((c) => c.ratio >= 7));
});

test('chart labels, chips and ghost actions stay readable on every surface of every mode', () => {
  for (const t of themes()) {
    const floor = floorOf(t);
    for (const mode of modesOf(t)) {
      const c = t.color[mode];
      // Chart ticks/labels use text and muted; selected chips and bulk bars use text on soft;
      // ghost buttons use the accent on soft when hovered.
      for (const fg of ['text', 'muted']) {
        for (const bg of ['bg', 'surface', 'surface_alt']) {
          assert.ok(tokens.contrastRatio(c[fg], c[bg]) >= floor, `${t.id} ${mode} ${fg}/${bg} ${tokens.contrastRatio(c[fg], c[bg])}`);
        }
      }
      assert.ok(tokens.contrastRatio(c.text, c.soft) >= floor, `${t.id} ${mode} text/soft`);
      assert.ok(tokens.contrastRatio(c.accent, c.soft) >= floor, `${t.id} ${mode} accent/soft ${tokens.contrastRatio(c.accent, c.soft)}`);
      assert.ok(tokens.contrastRatio(c.accent, c.bg) >= floor, `${t.id} ${mode} accent/bg`);
    }
  }
});

test('dark-capable themes declare a dark mode with dark status badges', () => {
  const darkCapable = themes().filter((t) => t.color.dark);
  assert.ok(darkCapable.some((t) => t.id === 'dark'), 'the dark direction declares color.dark');
  for (const id of ['enterprise', 'modern-saas', 'data-dense', 'high-contrast']) assert.ok(theme(id).color.dark, `${id} dark mode`);
  for (const t of darkCapable) {
    const d = t.color.dark;
    for (const role of ['bg', 'surface', 'surface_alt']) assert.ok(luminance(d[role]) < 0.04, `${t.id} dark ${role} is dark`);
    assert.ok(luminance(d.text) > 0.6, `${t.id} dark text is light`);
    for (const tone of tokens.STATUS_TONE_IDS) {
      const pair = d.status[tone];
      assert.ok(luminance(pair.bg) < 0.06, `${t.id} dark ${tone} badge background is dark`);
      assert.ok(luminance(pair.fg) > 0.3, `${t.id} dark ${tone} badge text is light`);
    }
  }
  for (const t of themes()) {
    for (const tone of tokens.STATUS_TONE_IDS) {
      const pair = t.color.light.status[tone];
      assert.ok(luminance(pair.bg) > luminance(pair.fg), `${t.id} light ${tone} badge is dark text on a light tint`);
    }
  }
});

test('chart palettes are complete and their categorical series are distinguishable', () => {
  for (const t of themes()) {
    const { categorical, sequential, diverging } = t.chart;
    assert.ok(categorical.length >= 6, `${t.id} categorical`);
    assert.equal(new Set(categorical.map((c) => c.toLowerCase())).size, categorical.length, `${t.id} categorical unique`);
    for (let i = 1; i < categorical.length; i += 1) {
      assert.ok(deltaE(categorical[i - 1], categorical[i]) >= 20, `${t.id} categorical ${i}/${i + 1} too similar: ${deltaE(categorical[i - 1], categorical[i]).toFixed(1)}`);
    }
    const firstSix = categorical.slice(0, 6);
    for (let i = 0; i < firstSix.length; i += 1) {
      for (let j = i + 1; j < firstSix.length; j += 1) assert.ok(deltaE(firstSix[i], firstSix[j]) >= 12, `${t.id} categorical ${i + 1}/${j + 1}`);
    }
    for (const mode of modesOf(t)) {
      for (const hex of categorical.slice(0, 3)) assert.ok(tokens.contrastRatio(hex, t.color[mode].surface) >= 3, `${t.id} ${mode} series ${hex}`);
    }
    assert.ok(sequential.length >= 5, `${t.id} sequential`);
    const seqLum = sequential.map(luminance);
    assert.ok(seqLum.every((v, i) => i === 0 || v < seqLum[i - 1]), `${t.id} sequential runs light to dark`);
    assert.ok(diverging.length >= 5 && diverging.length % 2 === 1, `${t.id} diverging needs an odd count with a midpoint`);
    const mid = (diverging.length - 1) / 2;
    const divLum = diverging.map(luminance);
    assert.ok(divLum.every((v, i) => i === mid || v < divLum[mid]), `${t.id} diverging midpoint is the lightest step`);
    for (let i = 1; i <= mid; i += 1) {
      assert.ok(divLum[mid - i] < divLum[mid - i + 1] && divLum[mid + i] < divLum[mid + i - 1], `${t.id} diverging arms darken toward both ends`);
    }
    assert.ok(deltaE(diverging[0], diverging.at(-1)) >= 30, `${t.id} diverging ends are distinct hues`);
  }
});

test('every categorical series reaches 3:1 on the surface of every declared mode', () => {
  for (const t of themes()) {
    for (const mode of modesOf(t)) {
      t.chart.categorical.forEach((hex, i) => {
        const ratio = tokens.contrastRatio(hex, t.color[mode].surface);
        assert.ok(ratio >= 3, `${t.id} ${mode} series ${i + 1} ${hex} reaches ${ratio}:1`);
      });
    }
  }
});

test('overlay rings stay visible in every mode, and an accent equal to text carries a non-colour cue', () => {
  for (const t of themes()) {
    for (const mode of modesOf(t)) {
      const c = t.color[mode];
      const ring = /^0 0 0 \d+px (#[0-9a-fA-F]{6})$/.exec(t.elevation.overlay);
      if (ring) {
        for (const ground of [c.bg, c.surface]) assert.ok(tokens.contrastRatio(ring[1], ground) >= 3, `${t.id} ${mode}: overlay ring ${ring[1]} on ${ground}`);
      }
      if (c.accent.toLowerCase() === c.text.toLowerCase()) {
        assert.match(t.adaptation ?? '', /underline/i, `${t.id} ${mode}: the accent equals the text colour, so adaptation must name a non-colour cue`);
      }
    }
  }
});

test('a chromatic accent never shares the danger hue, so primary and destructive actions stay apart', () => {
  const hue = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const max = Math.max(r, g, b);
    const d = max - Math.min(r, g, b);
    if (d < 24) return null;
    const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return (h * 60 + 360) % 360;
  };
  for (const t of themes()) {
    for (const mode of modesOf(t)) {
      const accent = hue(t.color[mode].accent);
      const danger = hue(t.color[mode].status.danger.fg);
      if (accent === null || danger === null) continue;
      const distance = Math.min(Math.abs(accent - danger), 360 - Math.abs(accent - danger));
      assert.ok(distance >= 30, `${t.id} ${mode}: accent and danger hues are ${distance.toFixed(0)} degrees apart`);
    }
  }
});

test('expressiveness flags are on only where the direction intends them', () => {
  const expected = {
    creative: { gradient: true, multi_accent: true, centered_hero: true },
    premium: { gradient: false, multi_accent: false, centered_hero: true },
  };
  const off = { gradient: false, multi_accent: false, centered_hero: false };
  for (const t of themes()) assert.deepEqual(t.expressiveness, expected[t.id] ?? off, t.id);
  for (const profile of ['ops', 'dashboard']) assert.deepEqual(theme(library.DEFAULT_THEME_BY_PROFILE[profile]).expressiveness, off, profile);
});

test('profile defaults exist and carry their direction (ops, dashboard, web)', () => {
  assert.deepEqual({ ...library.DEFAULT_THEME_BY_PROFILE }, { ops: 'enterprise', dashboard: 'data-dense', web: 'modern-saas' });
  const catalog = themesCatalog();
  for (const id of Object.values(library.DEFAULT_THEME_BY_PROFILE)) {
    assert.ok(THEME_IDS.includes(id));
    assert.equal(library.loadThemeV2(id, { catalog }).direction, id);
  }
  const dense = theme('data-dense');
  assert.equal(dense.density, 'compact');
  assert.ok(dense.spacing.scale[3] < theme('enterprise').spacing.scale[3], 'data-dense spacing is tighter');
  assert.ok(dense.chart.categorical.length >= 8, 'data-dense ships a rich categorical palette');
  assert.match(dense.typography.family.mono, /monospace$/);
});

test('directions express their intent in tokens', () => {
  const t = Object.fromEntries(themes().map((x) => [x.id, x]));
  const serif = (stack) => stack.endsWith(',serif');
  assert.ok(serif(t.premium.typography.family.heading) && !serif(t.premium.typography.family.body), 'premium: serif headings on a sans body');
  assert.ok(serif(t.editorial.typography.family.heading) && !serif(t.editorial.typography.family.body), 'editorial: serif headings on a sans body');
  assert.ok(t.editorial.typography.scale[5] >= 32, 'editorial: strong page title step');
  assert.ok(t.editorial.radius.md <= 2 && t.editorial.radius.pill <= 4, 'editorial: tight radius');
  assert.equal(t.minimal.elevation.raised, 'none', 'minimal: no raised shadow');
  assert.equal(t.minimal.density, 'spacious');
  assert.ok(t.premium.density === 'spacious' && t.premium.spacing.scale[5] >= 48, 'premium: generous spacing');
  assert.ok(t['modern-saas'].radius.lg >= 14, 'modern-saas: rounded large radius');
  assert.ok(t.creative.typography.weight.bold >= 800 && t.creative.typography.scale.at(-1) >= 80, 'creative: bold display type');
  assert.ok(t['high-contrast'].elevation.border_width >= 2, 'high-contrast: thick borders');
  assert.ok(luminance(t.dark.color.dark.bg) < 0.01, 'dark: deep dark mode');
  // Minimal is monochrome: the accent and the neutrals carry no hue.
  const chroma = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)); return Math.max(r, g, b) - Math.min(r, g, b); };
  for (const role of ['bg', 'surface', 'text', 'muted', 'border', 'accent']) assert.ok(chroma(t.minimal.color.light[role]) <= 6, `minimal ${role}`);
});

test('themes use system font stacks only and keep data text at the craft floor', () => {
  const webOnly = /\b(Inter|Poppins|Montserrat|Lato|Open Sans|Source Sans|Source Serif|IBM Plex|JetBrains|Fira|Nunito|Raleway|Playfair|Merriweather|DM Sans|Manrope|Work Sans)\b/;
  for (const t of themes()) {
    for (const [kind, stack] of Object.entries(t.typography.family)) {
      assert.doesNotMatch(stack, webOnly, `${t.id} ${kind}`);
      assert.doesNotMatch(stack, /url\(|@font-face|\.woff/, `${t.id} ${kind}`);
    }
    const craft = tokens.themeCraftScale(t);
    // Tables use type-2 for ids, dates and headers and type-3 for cells.
    assert.ok(t.typography.scale[1] >= craft.min_data_font_px, `${t.id} type-2 >= data floor`);
    assert.ok(t.typography.scale[0] >= craft.min_content_font_px, `${t.id} type-1 >= content floor`);
    assert.ok(craft.font_sizes_px.length >= 6, `${t.id} text steps`);
    assert.equal(craft.max_accent_hues, t.expressiveness.multi_accent ? 3 : 1);
  }
});

test('the themes fragment is valid and merges next to the legacy themes', () => {
  const f = fragment();
  assert.deepEqual(library.validateCatalogFragment(f, 'themes'), []);
  assert.equal(f.profile, 'themes');
  assert.deepEqual(f.templates, []);
  assert.deepEqual(f.blocks, []);
  assert.deepEqual(f.themes.map((e) => e.id), THEME_IDS);
  for (const entry of f.themes) {
    const t = theme(entry.id);
    assert.deepEqual(entry, { id: t.id, name: t.name, direction: t.direction, path: `themes/v2/${t.id}.json` });
  }
  const merged = themesCatalog();
  assert.deepEqual(merged.themes.filter((e) => !e.legacy_theme).map((e) => e.id), THEME_IDS);
  assert.deepEqual(merged.themes.filter((e) => e.legacy_theme).map((e) => e.id), library.catalog.themes.map((e) => e.id));
  assert.deepEqual(merged.fragments, ['themes']);
});

// ---------------------------------------------------------------- deriveTheme (AC-003)

const BRANDS = {
  blue: { name: 'Northwind Logistics', primary: '#1d4ed8' },
  yellow: { name: 'Sunbeam Grocers', primary: '#ffd400' },
  nearWhite: { name: 'Porcelain Studio', primary: '#f7f7f2' },
  navy: { name: 'Harbor Credit', primary: '#0b1f3a', secondary: '#e07a1f', neutral: '#5b6472' },
  coral: { name: 'Coral Health', primary: '#ff6f61', secondary: '#20b2aa', font_body: 'Avenir,"Segoe UI",sans-serif', font_heading: 'Georgia,serif', radius: 12, density: 'spacious' },
};

const assertAdjustmentsApplied = (result, label) => {
  for (const a of result.adjustments) {
    assert.deepEqual(Object.keys(a).sort(), ['from', 'path', 'reason', 'to'], label);
    assert.equal(typeof a.reason, 'string');
    assert.ok(a.reason.length > 10, label);
    assert.notEqual(a.from, a.to, `${label} ${a.path}`);
    assert.equal(getPath(result.theme, a.path), a.to, `${label} ${a.path} holds the adjusted value`);
  }
};

test('deriveTheme builds a valid, contrast-safe v2 theme from brand inputs', () => {
  for (const [label, brand] of Object.entries(BRANDS)) {
    const result = deriveTheme(brand);
    assert.deepEqual(Object.keys(result).sort(), ['adjustments', 'theme']);
    assert.deepEqual(tokens.validateTheme(result.theme), [], label);
    const contrast = tokens.checkThemeContrast(result.theme);
    assert.equal(contrast.ok, true, `${label}: ${JSON.stringify(contrast.failures)}`);
    assert.equal(result.theme.direction, 'brand');
    assert.ok(result.theme.color.dark, `${label}: the built-in base is dark-capable`);
    assertAdjustmentsApplied(result, label);
  }
  const blue = deriveTheme(BRANDS.blue);
  assert.equal(blue.theme.color.light.accent, '#1d4ed8', 'a strong brand colour is kept as the light accent');
  assert.equal(blue.theme.id, 'brand-northwind-logistics');
  assert.equal(blue.theme.name, 'Northwind Logistics');
  assert.ok(!blue.adjustments.some((a) => a.path === 'color.light.accent'));
});

test('deriveTheme adjusts low-contrast brand colours and lists every adjustment', () => {
  for (const label of ['yellow', 'nearWhite']) {
    const { theme: t, adjustments } = deriveTheme(BRANDS[label]);
    const accent = adjustments.find((a) => a.path === 'color.light.accent');
    assert.ok(accent, `${label} light accent adjusted`);
    assert.equal(accent.from, BRANDS[label].primary);
    assert.match(accent.reason, /contrast/i);
    assert.ok(tokens.contrastRatio(t.color.light.accent, t.color.light.surface) >= 4.5);
    assert.ok(tokens.contrastRatio(t.color.light.accent_text, t.color.light.accent) >= 4.5);
    assert.ok(adjustments.some((a) => a.path.startsWith('chart.categorical.')), `${label} chart series adjusted for contrast`);
  }
  const navy = deriveTheme(BRANDS.navy);
  const darkAccent = navy.adjustments.find((a) => a.path === 'color.dark.accent');
  assert.ok(darkAccent, 'a deep brand colour is lightened for dark mode');
  assert.ok(tokens.contrastRatio(navy.theme.color.dark.accent, navy.theme.color.dark.surface) >= 4.5);
});

test('deriveTheme applies typography, radius, density and secondary/neutral inputs', () => {
  const { theme: t } = deriveTheme(BRANDS.coral);
  assert.equal(t.typography.family.body, BRANDS.coral.font_body);
  assert.equal(t.typography.family.heading, BRANDS.coral.font_heading);
  assert.equal(t.radius.md, 12);
  assert.ok(t.radius.sm <= 12 && t.radius.lg >= 12);
  assert.equal(t.density, 'spacious');
  const navy = deriveTheme(BRANDS.navy).theme;
  assert.ok(deltaE(navy.chart.categorical[1], BRANDS.navy.secondary) < 25, 'secondary becomes the second series');
  assert.notEqual(navy.color.light.muted, deriveTheme(BRANDS.blue).theme.color.light.muted, 'neutral tints the neutrals');
});

test('deriveTheme keeps derived chart series distinct after their contrast repair', () => {
  const cases = [
    ['enterprise base, deep navy primary', { name: 'Harbor Credit', primary: '#0b1f3a' }, { base: theme('enterprise') }],
    ['minimal base, white primary', { name: 'Porcelain Studio', primary: '#ffffff' }, { base: theme('minimal') }],
    ['secondary within deltaE 1 of the primary', { name: 'Northwind Logistics', primary: '#1d4ed8', secondary: '#1e4fd8' }, {}],
  ];
  assert.ok(deltaE(cases[2][1].primary, cases[2][1].secondary) < 1, 'the fixture secondary is a near-duplicate');
  for (const [label, brand, options] of cases) {
    const result = deriveTheme(brand, options);
    const series = result.theme.chart.categorical;
    assert.ok(series.length >= 6, `${label}: at least six series`);
    for (let i = 0; i < 3; i += 1) {
      for (let j = i + 1; j < 3; j += 1) {
        assert.ok(deltaE(series[i], series[j]) >= 20, `${label}: series ${i + 1} ${series[i]} and ${j + 1} ${series[j]} are ${deltaE(series[i], series[j]).toFixed(1)} apart`);
      }
    }
    for (const mode of modesOf(result.theme)) {
      for (const hex of series) assert.ok(tokens.contrastRatio(hex, result.theme.color[mode].surface) >= 3, `${label}: ${mode} series ${hex}`);
    }
    assert.equal(tokens.checkThemeContrast(result.theme).ok, true, label);
    assertAdjustmentsApplied(result, label);
  }
  const { adjustments } = deriveTheme(cases[2][1]);
  const dropped = adjustments.find((a) => a.path === 'chart.categorical.1');
  assert.ok(dropped && dropped.from === '#1e4fd8' && /primary/.test(dropped.reason), 'a look-alike secondary is reported, not kept');
});

test('deriveTheme builds on a passed base direction and honours mode', () => {
  const premium = theme('premium');
  const before = structuredClone(premium);
  const onPremium = deriveTheme(BRANDS.blue, { base: premium });
  assert.deepEqual(premium, before, 'base is not mutated');
  assert.equal(onPremium.theme.typography.family.heading, premium.typography.family.heading);
  assert.deepEqual(onPremium.theme.spacing, premium.spacing);
  assert.equal(onPremium.theme.density, premium.density);
  assert.equal(onPremium.theme.color.dark, undefined, 'a light-only base stays light-only');
  const darkOnPremium = deriveTheme(BRANDS.yellow, { base: premium, mode: 'dark' });
  assert.ok(darkOnPremium.theme.color.dark, 'mode dark adds a dark mode');
  assert.equal(tokens.checkThemeContrast(darkOnPremium.theme).ok, true);
  const lightOnly = deriveTheme(BRANDS.blue, { base: theme('enterprise'), mode: 'light' });
  assert.equal(lightOnly.theme.color.dark, undefined, 'mode light drops the dark mode');
  const hc = deriveTheme(BRANDS.coral, { base: theme('high-contrast') });
  assert.equal(hc.theme.direction, 'brand');
  assert.equal(tokens.checkThemeContrast(hc.theme).ok, true);
  // The brand direction checks 4.5:1, but a high-contrast base keeps its 7:1 floor for derived colours too.
  for (const mode of ['light', 'dark']) {
    const c = hc.theme.color[mode];
    assert.ok(tokens.contrastRatio(c.text, c.surface) >= 7, `${mode} text`);
    assert.ok(tokens.contrastRatio(c.accent, c.surface) >= 7, `${mode} accent`);
    assert.ok(tokens.contrastRatio(c.accent_text, c.accent) >= 7, `${mode} accent text`);
  }
});

test('deriveTheme is deterministic and does not mutate its inputs', () => {
  const brand = structuredClone(BRANDS.navy);
  const first = deriveTheme(brand);
  assert.deepEqual(brand, BRANDS.navy);
  assert.equal(JSON.stringify(deriveTheme(brand)), JSON.stringify(first));
  assert.equal(JSON.stringify(deriveTheme(BRANDS.yellow, { base: theme('creative') })), JSON.stringify(deriveTheme(BRANDS.yellow, { base: theme('creative') })));
});

test('deriveTheme rejects malformed brand input with TypeError', () => {
  const bad = [
    undefined, null, 'blue', {}, { primary: 'blue' }, { primary: '#fff' }, { primary: '#12345g' },
    { primary: '#1d4ed8', secondary: 'teal' }, { primary: '#1d4ed8', neutral: 42 },
    { primary: '#1d4ed8', density: 'roomy' }, { primary: '#1d4ed8', radius: -4 }, { primary: '#1d4ed8', radius: 'round' },
    { primary: '#1d4ed8', font_body: 'url(https://example.com/f.woff2),sans-serif' }, { primary: '#1d4ed8', font_heading: '"Brand Sans"' },
    { primary: '#1d4ed8', colour: '#000000' }, { primary: '#1d4ed8', name: '' },
  ];
  for (const brand of bad) assert.throws(() => deriveTheme(brand), TypeError, JSON.stringify(brand));
  assert.throws(() => deriveTheme(BRANDS.blue, { mode: 'sepia' }), TypeError);
  assert.throws(() => deriveTheme(BRANDS.blue, { base: { id: 'broken' } }), TypeError);
  assert.throws(() => deriveTheme(BRANDS.blue, { base: 'enterprise' }), TypeError);
});

// ---------------------------------------------------------------- importTokens (AC-003)

test('importTokens round-trips DTCG exports of every directional theme', () => {
  for (const t of themes()) {
    const base = t.id === 'enterprise' ? theme('editorial') : theme('enterprise');
    const result = importTokens(tokens.exportTokens(t, { format: 'dtcg' }), { format: 'dtcg', base });
    assert.deepEqual(Object.keys(result).sort(), ['adjustments', 'mapped', 'theme', 'unknown']);
    assert.deepEqual(withoutProse(result.theme), withoutProse(t), t.id);
    assert.deepEqual(result.unknown, [], t.id);
    assert.deepEqual(result.adjustments, [], t.id);
    assert.ok(result.mapped.length > 60, `${t.id} mapped ${result.mapped.length}`);
    assert.ok(result.mapped.every((m) => typeof m.token === 'string' && typeof m.path === 'string'));
  }
  const fromString = importTokens(JSON.stringify(tokens.exportTokens(theme('dark'), { format: 'dtcg' })), { format: 'dtcg' });
  assert.deepEqual(withoutProse(fromString.theme), withoutProse(theme('dark')), 'a JSON string input is accepted');
});

test('importTokens round-trips CSS variable exports of every directional theme', () => {
  for (const t of themes()) {
    const base = t.id === 'data-dense' ? theme('premium') : theme('data-dense');
    const result = importTokens(tokens.exportTokens(t, { format: 'css' }), { format: 'css', base });
    assert.deepEqual(tokenGroups(result.theme), tokenGroups(t), t.id);
    assert.deepEqual(result.unknown, [], t.id);
    assert.deepEqual(result.adjustments, [], t.id);
    assert.deepEqual(tokens.validateTheme(result.theme), []);
    assert.equal(result.theme.id, base.id, 'CSS carries no identity: the base keeps it');
    assert.ok(result.mapped.some((m) => m.token === '--pp-accent' && m.path === 'color.light.accent'));
  }
});

test('importTokens maps partial input onto a base, reports unknown tokens and repairs contrast', () => {
  const base = theme('enterprise');
  const dtcg = {
    color: { light: { accent: { $type: 'color', $value: '#ffd400' }, glow: { $type: 'color', $value: '#ffffff' } } },
    motion: { duration: { fast: { $type: 'duration', $value: { value: 120, unit: 'ms' } } } },
    radius: { md: { $type: 'dimension', $value: { value: 0.5, unit: 'rem' } } },
    alias: { $value: '{color.light.accent}' },
  };
  const result = importTokens(dtcg, { format: 'dtcg', base });
  assert.deepEqual(result.unknown.sort(), ['alias', 'color.light.glow', 'motion.duration.fast']);
  assert.deepEqual(result.mapped.map((m) => m.path).sort(), ['color.light.accent', 'radius.md']);
  assert.equal(result.theme.radius.md, 8);
  assert.equal(result.theme.color.dark.accent, base.color.dark.accent, 'untouched tokens keep the base values');
  const accent = result.adjustments.find((a) => a.path === 'color.light.accent');
  assert.ok(accent && accent.from === '#ffd400', 'low-contrast imported accent is adjusted and listed');
  assert.equal(tokens.checkThemeContrast(result.theme).ok, true);
  assertAdjustmentsApplied(result, 'partial dtcg');

  const css = `/* brand */\n:root{--pp-accent:#0F766E;--pp-radius-md:4px;--acme-glow:#ffffff;--pp-sparkle:1;}\n[data-mode="dark"]{--pp-accent:#2dd4bf;}`;
  const fromCss = importTokens(css, { format: 'css', base: theme('premium') });
  assert.equal(fromCss.theme.color.light.accent, '#0f766e');
  assert.equal(fromCss.theme.radius.md, 4);
  assert.deepEqual(fromCss.unknown.sort(), ['--acme-glow', '--pp-sparkle']);
  assert.ok(fromCss.theme.color.dark, 'dark tokens on a light-only base add a dark mode');
  assert.equal(fromCss.theme.color.dark.accent, '#2dd4bf');
  assert.equal(tokens.checkThemeContrast(fromCss.theme).ok, true);
  assertAdjustmentsApplied(fromCss, 'partial css');
});

test('importTokens CSS applies only :root, data-mode blocks and bare declarations; other selectors are reported', () => {
  const base = theme('enterprise');
  const css = [
    ':root{--pp-accent:#0f766e;}',
    '[data-theme="dark"]{--pp-accent:#2dd4bf;--pp-bg:#000000;}',
    '.dark{--pp-accent:#f472b6;}',
    ':root, [data-mode="dark"]{--pp-muted:#123456;}',
    "[data-mode = 'dark']{--pp-accent:#5eead4;}",
  ].join('\n');
  const result = importTokens(css, { format: 'css', base });
  assert.equal(result.theme.color.light.accent, '#0f766e', 'the light accent ignores blocks under other selectors');
  assert.equal(result.theme.color.light.bg, base.color.light.bg);
  assert.equal(result.theme.color.light.muted, base.color.light.muted, 'a block that mixes light and dark selectors is skipped');
  assert.equal(result.theme.color.dark.accent, '#5eead4', 'a data-mode dark block still sets dark tokens');
  assert.deepEqual(result.unknown, [
    '[data-theme="dark"] --pp-accent', '[data-theme="dark"] --pp-bg', '.dark --pp-accent', ':root, [data-mode="dark"] --pp-muted',
  ]);
  assert.ok(result.mapped.every((m) => !['color.light.bg', 'color.light.muted'].includes(m.path)), 'skipped declarations are not mapped');

  const bare = importTokens('--pp-accent:#0f766e;--pp-radius-md:4px;', { format: 'css', base });
  assert.equal(bare.theme.color.light.accent, '#0f766e', 'bare declarations read as light');
  assert.equal(bare.theme.radius.md, 4);
  const lightBlock = importTokens('[data-mode="light"]{--pp-accent:#0f766e;}', { format: 'css', base });
  assert.equal(lightBlock.theme.color.light.accent, '#0f766e');
  assert.throws(() => importTokens('{--pp-accent:#0f766e;}', { format: 'css', base }), TypeError, 'a rule block needs a selector');
});

test('importTokens CSS keeps the last duplicate declaration within a mode, as CSS does', () => {
  const css = [
    ':root{--pp-accent:#1d4ed8;--pp-accent:#0f766e;--pp-radius-md:6px;}',
    '[data-mode="light"]{--pp-radius-md:4px;}',
    '[data-mode="dark"]{--pp-accent:#60a5fa;--pp-accent:#2dd4bf;--pp-radius-lg:12px;--pp-radius-lg:10px;--pp-radius-md:2px;}',
  ].join('\n');
  const { theme: t, mapped } = importTokens(css, { format: 'css', base: theme('enterprise') });
  assert.equal(t.color.light.accent, '#0f766e', 'last light accent wins');
  assert.equal(t.radius.md, 4, 'last light radius wins, and the light copy beats the dark-block copy');
  assert.equal(t.color.dark.accent, '#2dd4bf', 'last dark accent wins');
  assert.equal(t.radius.lg, 10, 'a token set only in the dark block keeps its last value');
  const paths = mapped.map((m) => `${m.token} ${m.path}`);
  assert.equal(new Set(paths).size, paths.length, 'mapped lists each token and path once');
});

test('importTokens resolves DTCG aliases to known tokens', () => {
  const dtcg = {
    brand: { $value: '#0f766e', $type: 'color' },
    color: { light: { accent: { $value: '{brand}' }, focus: { $value: '{color.light.accent}' } } },
  };
  const { theme: t, unknown } = importTokens(dtcg, { format: 'dtcg', base: theme('enterprise') });
  assert.equal(t.color.light.accent, '#0f766e');
  assert.equal(t.color.light.focus, '#0f766e');
  assert.deepEqual(unknown, ['brand']);
});

test('importTokens rejects malformed values and input with TypeError', () => {
  const base = theme('enterprise');
  const dtcgCases = [
    { color: { light: { accent: { $type: 'color', $value: 'red' } } } },
    { color: { light: { accent: { $type: 'color', $value: '#12345g' } } } },
    { color: { light: { accent: { $type: 'dimension', $value: '#123456' } } } },
    { radius: { md: { $type: 'dimension', $value: { value: -4, unit: 'px' } } } },
    { spacing: { scale: { 1: { $type: 'dimension', $value: '-8px' } } } },
    { typography: { weight: { bold: { $type: 'fontWeight', $value: 'very bold' } } } },
    { typography: { line_height: { normal: { $type: 'number', $value: '1.5' } } } },
    { typography: { family: { body: { $type: 'fontFamily', $value: 42 } } } },
    { typography: { scale: { 1: { $type: 'dimension', $value: { value: 12, unit: 'px' } }, 3: { $type: 'dimension', $value: { value: 16, unit: 'px' } } } } },
    { alias: { $value: '{missing.token}' }, color: { light: { accent: { $value: '{missing.token}' } } } },
  ];
  for (const input of dtcgCases) assert.throws(() => importTokens(input, { format: 'dtcg', base }), TypeError, JSON.stringify(input));
  const cssCases = [':root{--pp-accent: red;}', ':root{--pp-radius-md: -4px;}', ':root{--pp-weight-bold: heavy;}', ':root{--pp-space-2: 8vw;}', ':root{--pp-bg: #12345;}'];
  for (const input of cssCases) assert.throws(() => importTokens(input, { format: 'css', base }), TypeError, input);
  for (const input of [null, 42, [], 'not json']) assert.throws(() => importTokens(input, { format: 'dtcg', base }), TypeError, String(input));
  for (const input of [null, {}, 42]) assert.throws(() => importTokens(input, { format: 'css', base }), TypeError, String(input));
  assert.throws(() => importTokens({}, { format: 'scss', base }), TypeError);
  assert.throws(() => importTokens({}, { format: 'dtcg', base: { id: 'broken' } }), TypeError);
  assert.throws(() => importTokens({ typography: { scale: { 1: { $type: 'dimension', $value: { value: 30, unit: 'px' } } } } }, { format: 'dtcg', base }), TypeError, 'a result that fails validateTheme is rejected');
});

test('importTokens does not mutate its input or base', () => {
  const base = theme('modern-saas');
  const input = tokens.exportTokens(theme('creative'), { format: 'dtcg' });
  const [baseBefore, inputBefore] = [structuredClone(base), structuredClone(input)];
  importTokens(input, { format: 'dtcg', base });
  assert.deepEqual(base, baseBefore);
  assert.deepEqual(input, inputBefore);
});

// ---------------------------------------------------------------- hardening (Stage B review)

const BODY_STACK = 'Avenir,"Segoe UI",sans-serif';
const SAMPLE_PRIMARIES = ['#1d4ed8', '#ffd400', '#0b1f3a', '#ff6f61', '#20b2aa', '#7c3aed', '#16a34a', '#f59e0b', '#e11d48', '#64748b'];
const sampleBases = () => [undefined, theme('high-contrast'), theme('dark'), theme('enterprise'), theme('data-dense')];
const lstar = (hex) => lab(hex)[0];

/** Runs fn, expects a TypeError and a time well under a second. */
const rejectsQuickly = (label, fn) => {
  const start = performance.now();
  assert.throws(fn, TypeError, label);
  const ms = performance.now() - start;
  assert.ok(ms < 500, `${label} took ${ms.toFixed(0)} ms`);
};

test('importTokens rejects oversized, deep and adversarial input quickly with TypeError', () => {
  const base = theme('enterprise');
  const css = (text) => () => importTokens(text, { format: 'css', base });
  const dtcg = (input) => () => importTokens(input, { format: 'dtcg', base });
  rejectsQuickly('CSS over the size limit', css(`:root{--pp-accent:#0f766e;}${' '.repeat(70000)}`));
  rejectsQuickly('words then a stray closing brace', css(`${'a '.repeat(30000)}}`));
  rejectsQuickly('long whitespace before a broken !important', css(`:root{--pp-radius-md:4px${' '.repeat(60000)}!importantx}`));
  rejectsQuickly('unterminated comment', css(`/*${' '.repeat(60000)}`));
  rejectsQuickly('many comments then an unterminated one', css(`${'/* note */'.repeat(6000)}/*`));
  rejectsQuickly('too many declarations under other selectors', css(Array.from({ length: 4000 }, (_, i) => `.s${i}{--x:1}`).join('')));
  rejectsQuickly('a value over the length limit', css(`:root{--pp-font-body:${'a'.repeat(2000)},sans-serif;}`));
  let deep = { $value: '#000000' };
  for (let i = 0; i < 5000; i += 1) deep = { g: deep };
  rejectsQuickly('deeply nested groups', dtcg(deep));
  rejectsQuickly('deeply nested JSON text', dtcg(`${'{"g":'.repeat(10000)}{}${'}'.repeat(10000)}`));
  const cyclic = { color: {} };
  cyclic.color.light = cyclic;
  rejectsQuickly('a self-referencing object', dtcg(cyclic));
  rejectsQuickly('too many tokens', dtcg(Object.fromEntries(Array.from({ length: 2000 }, (_, i) => [`t${i}`, { $value: 1 }]))));
  rejectsQuickly('JSON text over the size limit', dtcg(JSON.stringify({ pad: { $value: 'x'.repeat(70000) } })));

  const start = performance.now();
  const many = importTokens(Array.from({ length: 1000 }, (_, i) => `.s${i}{--x:1}`).join(''), { format: 'css', base });
  assert.equal(many.unknown.length, 1000, 'every skipped selector is reported once');
  assert.ok(performance.now() - start < 500, 'a thousand unknown selectors stay fast');
});

test('importTokens CSS names the at-rule or selector that nests blocks, and rejects unterminated comments', () => {
  const base = theme('enterprise');
  assert.throws(() => importTokens('@media (prefers-color-scheme: dark){:root{--pp-accent:#2dd4bf;}}', { format: 'css', base }),
    (error) => error instanceof TypeError && error.message.includes('at-rule "@media (prefers-color-scheme: dark)"'));
  assert.throws(() => importTokens('.panel{.inner{--pp-accent:#2dd4bf;}}', { format: 'css', base }),
    (error) => error instanceof TypeError && error.message.includes('selector ".panel"'));
  assert.throws(() => importTokens(':root{--pp-accent:#0f766e;} /* left open', { format: 'css', base }), /unterminated comment/);
  const commented = importTokens('/* brand */ :root{ /* accent */ --pp-accent:#0f766e !IMPORTANT ; }', { format: 'css', base });
  assert.equal(commented.theme.color.light.accent, '#0f766e', 'comments and a trailing !important are ignored');
  const start = performance.now();
  const spaced = importTokens(`:root{--pp-radius-md:4px${' \t'.repeat(450)}!important;}`, { format: 'css', base }).theme;
  assert.equal(spaced.radius.md, 4);
  assert.throws(() => importTokens(`:root{--pp-radius-md:4px${' '.repeat(900)}!importantly;}`, { format: 'css', base }), TypeError, 'only a trailing !important is stripped');
  assert.ok(performance.now() - start < 500, 'whitespace before !important is stripped in linear time');
});

test('importTokens follows long alias chains, reports cycles with their chain and resolves composite aliases', () => {
  const base = theme('enterprise');
  const chained = { color: { light: { accent: { $value: '{a.l1}' } } }, a: {} };
  for (let i = 1; i <= 10; i += 1) chained.a[`l${i}`] = i < 10 ? { $value: `{a.l${i + 1}}` } : { $type: 'color', $value: '#0f766e' };
  assert.equal(importTokens(chained, { format: 'dtcg', base }).theme.color.light.accent, '#0f766e', 'a ten-link chain is not a cycle');

  const cycle = { a: { x: { $value: '{a.y}' }, y: { $value: '{a.x}' } }, color: { light: { accent: { $value: '{a.x}' } } } };
  assert.throws(() => importTokens(cycle, { format: 'dtcg', base }), (e) => e instanceof TypeError && e.message.includes('alias cycle: color.light.accent -> a.x -> a.y -> a.x'));
  const long = { color: { light: { accent: { $value: '{a.l1}' } } }, a: {} };
  for (let i = 1; i <= 40; i += 1) long.a[`l${i}`] = i < 40 ? { $value: `{a.l${i + 1}}` } : { $type: 'color', $value: '#0f766e' };
  assert.throws(() => importTokens(long, { format: 'dtcg', base }), (e) => e instanceof TypeError && /longer than 32 links/.test(e.message) && !/cycle/.test(e.message));

  const composite = {
    brand: { ink: { $type: 'color', $value: '#1d2939' }, lift: { $type: 'dimension', $value: { value: 0.125, unit: 'rem' } } },
    elevation: { raised: { $type: 'shadow', $value: [{ color: '{brand.ink}', offsetX: { value: 0, unit: 'px' }, offsetY: '{brand.lift}', blur: { value: 4, unit: 'px' }, spread: { value: 0, unit: 'px' } }] } },
  };
  assert.equal(importTokens(composite, { format: 'dtcg', base }).theme.elevation.raised, '0px 2px 4px 0px #1d2939', 'aliases inside a shadow resolve');
  const compositeCycle = { a: { $type: 'shadow', $value: [{ color: '{b}' }] }, b: { $value: '{a}' }, elevation: { raised: { $value: '{a}' } } };
  assert.throws(() => importTokens(compositeCycle, { format: 'dtcg', base }), (e) => e instanceof TypeError && /alias cycle/.test(e.message));

  for (const name of ['brand.ink', 'brand{ink}', 'ink}']) {
    assert.throws(() => importTokens({ [name]: { $type: 'color', $value: '#000000' } }, { format: 'dtcg', base }), (e) => e instanceof TypeError && /must not contain/.test(e.message), name);
  }
});

test('importTokens reads shadow lengths in px or rem and rejects other units and negative blur', () => {
  const base = theme('enterprise');
  const shadow = (layer) => ({ elevation: { raised: { $type: 'shadow', $value: [{ color: '#0000001f', offsetX: { value: 0, unit: 'px' }, offsetY: { value: 1, unit: 'px' }, blur: { value: 2, unit: 'px' }, spread: { value: 0, unit: 'px' }, ...layer }] } } });
  assert.equal(importTokens(shadow({ offsetY: { value: 1, unit: 'rem' }, offsetX: { value: -2, unit: 'px' } }), { format: 'dtcg', base }).theme.elevation.raised, '-2px 16px 2px 0px #0000001f');
  assert.throws(() => importTokens(shadow({ blur: { value: 1, unit: 'em' } }), { format: 'dtcg', base }), (e) => e instanceof TypeError && /px or rem/.test(e.message));
  assert.throws(() => importTokens(shadow({ blur: { value: -2, unit: 'px' } }), { format: 'dtcg', base }), (e) => e instanceof TypeError && /blur must not be negative/.test(e.message));
});

test('importTokens keeps tracking in em: negatives are valid, px and rem convert with a logged adjustment', () => {
  const base = theme('enterprise');
  const fromCss = importTokens(':root{--pp-tracking-heading:-0.02em;--pp-tracking-body:0.16px;}', { format: 'css', base });
  assert.equal(fromCss.theme.typography.tracking.heading, -0.02);
  assert.equal(fromCss.theme.typography.tracking.body, 0.01);
  assert.deepEqual(fromCss.adjustments.map((a) => [a.path, a.from, a.to]), [['typography.tracking.body', '0.16px', 0.01]]);
  assertAdjustmentsApplied(fromCss, 'css tracking');
  assert.equal(importTokens(':root{--pp-tracking-body:0.01rem;}', { format: 'css', base }).theme.typography.tracking.body, 0.01);
  const fromDtcg = importTokens({ typography: { tracking: { heading: { $type: 'dimension', $value: { value: 0.32, unit: 'px' } }, body: { $type: 'number', $value: -0.03 } } } }, { format: 'dtcg', base });
  assert.equal(fromDtcg.theme.typography.tracking.heading, 0.02);
  assert.equal(fromDtcg.theme.typography.tracking.body, -0.03);
  assert.ok(fromDtcg.adjustments.some((a) => a.path === 'typography.tracking.heading' && /converted to 0.02em/.test(a.reason)));
  for (const css of [':root{--pp-tracking-body:2vw;}', ':root{--pp-tracking-body:5%;}']) {
    assert.throws(() => importTokens(css, { format: 'css', base }), TypeError, css);
  }
  assert.throws(() => importTokens({ typography: { tracking: { body: { $type: 'dimension', $value: { value: 1, unit: 'ch' } } } } }, { format: 'dtcg', base }), /tracking must be in em/);
});

test('importTokens prefers an edited DTCG $value over a stale css extension', () => {
  const source = theme('premium');
  const doc = tokens.exportTokens(source, { format: 'dtcg' });
  doc.typography.family.heading.$value = ['Georgia', 'serif'];
  doc.elevation.overlay.$value = [{ color: '#00000033', offsetX: { value: 0, unit: 'px' }, offsetY: { value: 4, unit: 'px' }, blur: { value: 12, unit: 'px' }, spread: { value: 0, unit: 'px' } }];
  const result = importTokens(doc, { format: 'dtcg', base: theme('enterprise') });
  assert.equal(result.theme.typography.family.heading, 'Georgia,serif');
  assert.equal(result.theme.elevation.overlay, '0px 4px 12px 0px #00000033');
  assert.equal(result.theme.typography.family.body, source.typography.family.body, 'an unedited family keeps its css spelling');
  assert.equal(result.theme.elevation.raised, source.elevation.raised, 'an unedited shadow keeps its css spelling');
  const byPath = Object.fromEntries(result.adjustments.map((a) => [a.path, a]));
  assert.equal(byPath['typography.family.heading']?.from, source.typography.family.heading);
  assert.equal(byPath['elevation.overlay']?.from, source.elevation.overlay);
  assert.match(byPath['elevation.overlay'].reason, /\$value/);
  assert.deepEqual(Object.keys(byPath).sort(), ['elevation.overlay', 'typography.family.heading']);
  assertAdjustmentsApplied(result, 'stale css extension');
});

test('deriveTheme accepts the PC-001 spellings and rejects conflicting pairs', () => {
  const brief = deriveTheme({ name: 'Harbor Credit', primary: '#0b1f3a', font_body: BODY_STACK }, { base: theme('enterprise'), mode: 'light' });
  const pc001 = deriveTheme({ name: 'Harbor Credit', brand_color: '#0b1f3a', font_stack: BODY_STACK, base: theme('enterprise'), mode: 'light' });
  assert.deepEqual(pc001, brief);
  const enterprise = theme('enterprise');
  assert.deepEqual(deriveTheme({ primary: '#0b1f3a', brand_color: '#0B1F3A', base: enterprise }, { base: enterprise }), deriveTheme({ primary: '#0b1f3a' }, { base: enterprise }), 'equal spellings agree');
  const conflicts = [
    [{ primary: '#0b1f3a', brand_color: '#1d4ed8' }, {}],
    [{ primary: '#0b1f3a', font_body: BODY_STACK, font_stack: 'Georgia,serif' }, {}],
    [{ primary: '#0b1f3a', base: theme('premium') }, { base: enterprise }],
    [{ primary: '#0b1f3a', mode: 'dark' }, { mode: 'light' }],
  ];
  for (const [brand, options] of conflicts) assert.throws(() => deriveTheme(brand, options), (e) => e instanceof TypeError && /disagree/.test(e.message), JSON.stringify(Object.keys(brand)));
  for (const radius of [{ sm: 8, md: 4, lg: 12 }, { md: 6 }, { sm: 2, md: 4, lg: 40 }, { sm: 2, md: 4, lg: 8, pill: -1 }, 33]) {
    assert.throws(() => deriveTheme({ primary: '#1d4ed8', radius }), (e) => e instanceof TypeError && e.message.startsWith('brand.radius'), JSON.stringify(radius));
  }
  assert.deepEqual(deriveTheme({ primary: '#1d4ed8', radius: { sm: 2, md: 4, lg: 8 } }).theme.radius, { sm: 2, md: 4, lg: 8, pill: 999 });
});

test('deriveTheme places brand neutrals at fixed lightness, so dark, mid and light neutrals stay separated', () => {
  for (const neutral of ['#000000', '#1f2329', '#333333', '#5b6472', '#e5e7eb']) {
    const { theme: t } = deriveTheme({ name: 'Neutral Check', primary: '#1d4ed8', neutral });
    assert.equal(tokens.checkThemeContrast(t).ok, true, neutral);
    for (const mode of ['light', 'dark']) {
      const c = t.color[mode];
      assert.ok(tokens.contrastRatio(c.text, c.muted) >= 1.8, `${neutral} ${mode}: text ${c.text} and muted ${c.muted} are ${tokens.contrastRatio(c.text, c.muted)}:1 apart`);
      for (const [a, b] of [['bg', 'surface'], ['surface', 'surface_alt'], ['bg', 'surface_alt']]) {
        assert.ok(Math.abs(lstar(c[a]) - lstar(c[b])) >= 2, `${neutral} ${mode}: ${a} ${c[a]} and ${b} ${c[b]} need visible separation`);
      }
    }
  }
});

test('deriveTheme keeps a visible soft tint, stepping the accent further when a tint would not read', () => {
  for (const primary of SAMPLE_PRIMARIES) {
    for (const base of sampleBases()) {
      const { theme: t, adjustments } = deriveTheme({ primary }, base ? { base } : {});
      const floor = base?.direction === 'high-contrast' ? 7 : 4.5;
      for (const mode of modesOf(t)) {
        const c = t.color[mode];
        const label = `${primary} on ${base?.id ?? 'built-in base'} ${mode}`;
        assert.notEqual(c.soft, c.surface, `${label}: soft is a visible tint`);
        assert.ok(tokens.contrastRatio(c.text, c.soft) >= floor && tokens.contrastRatio(c.accent, c.soft) >= floor, `${label}: text and accent read on soft`);
        assertAdjustmentsApplied({ theme: t, adjustments }, label);
      }
    }
  }
});

test('derived sequential and diverging ramps are monotonic', () => {
  for (const primary of SAMPLE_PRIMARIES) {
    for (const base of sampleBases()) {
      const { sequential, diverging } = deriveTheme({ primary }, base ? { base } : {}).theme.chart;
      const label = `${primary} on ${base?.id ?? 'built-in base'}`;
      const seq = sequential.map(luminance);
      assert.ok(seq.every((v, i) => i === 0 || v < seq[i - 1]), `${label}: sequential runs light to dark`);
      const mid = (diverging.length - 1) / 2;
      const div = diverging.map(luminance);
      assert.ok(Number.isInteger(mid), `${label}: diverging has a midpoint`);
      for (let i = 1; i <= mid; i += 1) {
        assert.ok(div[mid - i] < div[mid - i + 1] && div[mid + i] < div[mid + i - 1], `${label}: diverging arms darken toward both ends`);
      }
    }
  }
});

// ---------------------------------------------------------------- module boundary

test('brand-tokens.mjs imports only tokens.mjs and stays pure', () => {
  const source = readFileSync(new URL('brand-tokens.mjs', VL), 'utf8');
  const imports = [...source.matchAll(/^\s*import\s[^;]*?from\s+['"]([^'"]+)['"]/gm)].map((m) => m[1]);
  assert.deepEqual([...new Set(imports)], ['./tokens.mjs']);
  assert.doesNotMatch(source, /\bimport\(/);
  assert.doesNotMatch(source, /\brequire\(/);
  assert.doesNotMatch(source, /\bDate\b|Math\.random|\bprocess\.|['"]node:|readFileSync|\bfetch\(/);
});

test('brand accents read on alternate bands and contrast floors use the unrounded ratio', () => {
  const { theme: derived } = deriveTheme({ primary: '#daa66b' });
  for (const c of Object.values(derived.color)) {
    const a = luminance(c.accent), b = luminance(c.surface_alt);
    assert.ok((Math.max(a,b) + .05) / (Math.min(a,b) + .05) >= 4.5);
  }
  assert.ok(tokens.contrastRatio('#9a6426', '#f7f3ee') < 4.5);
  derived.color.light.surface_alt = derived.color.light.accent;
  assert.ok(tokens.checkThemeContrast(derived).failures.some(x => x.pair === 'accent/surface_alt'));
});

test('every catalog theme carries DTCG RGB components and shadow alpha through JSON', () => {
  const catalog = library.loadCatalogV2();
  for (const { id } of catalog.themes) {
    const source = library.loadThemeV2(id, { catalog });
    const doc = tokens.exportTokens(source, { format: 'dtcg' });
    function inspect(node) {
      if (!node || typeof node !== 'object') return;
      if (node.$type === 'color') verify(node.$value);
      else if (node.$type === 'shadow') node.$value.forEach(layer => verify(layer.color));
      else Object.values(node).forEach(inspect);
    }
    function verify(c) {
      assert.equal(c.colorSpace, 'srgb');
      assert.match(c.hex, /^#[0-9a-f]{6}$/);
      assert.deepEqual(c.components, c.hex.slice(1).match(/../g).map(x => parseInt(x, 16) / 255));
      assert.ok(c.alpha === undefined || (c.alpha >= 0 && c.alpha <= 1));
    }
    inspect(doc);
    const imported = importTokens(JSON.stringify(doc), { format: 'dtcg', base: source }).theme;
    assert.deepEqual(imported.elevation, source.elevation);
    assert.deepEqual(imported.color, source.color);
  }
});

test('fractional DTCG shadow opacity survives round trips and stale CSS', () => {
  const base = theme('enterprise');
  const exportDoc = t => tokens.exportTokens(t, { format: 'dtcg' });
  const original = exportDoc(base);
  assert.equal(original.elevation.raised.$value[0].color.alpha, 0.06);
  for (const alpha of [0.059, 0.001, 0.5, 1e-7, 0, 1, 51 / 255]) {
    for (const extension of [false, true]) {
      const doc = structuredClone(original);
      const shadow = doc.elevation.raised;
      if (!extension) delete shadow.$extensions;
      shadow.$value[0].color.alpha = alpha;
      const result = importTokens(doc, { format: 'dtcg', base });
      assert.equal(exportDoc(result.theme).elevation.raised.$value[0].color.alpha, alpha);
      assert.equal(result.adjustments.some(a => a.path === 'elevation.raised'), extension);
    }
  }
});

test('short brand scales supply the layout through step eight and keep their length on reimport', () => {
  const base = theme('enterprise');
  for (const size of [6, 7, 8]) {
    const input = structuredClone(base);
    for (const key of ['spacing', 'typography']) input[key].scale = input[key].scale.slice(0, size);
    const imported = importTokens(tokens.exportTokens(input, { format: 'dtcg' }), { format: 'dtcg', base }).theme;
    const vars = tokens.themeCssVariables(imported);
    for (const prefix of ['--pp-space-', '--pp-type-']) {
      for (const i of [6, 7, 8]) assert.ok(vars[prefix + i], prefix + i);
    }
    const css = tokens.exportTokens(imported, { format: 'css' });
    const roundTrip = importTokens(css, { format: 'css', base }).theme;
    for (const key of ['spacing', 'typography']) assert.deepEqual(roundTrip[key].scale, input[key].scale);
  }
});
