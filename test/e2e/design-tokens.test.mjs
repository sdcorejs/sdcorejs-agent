import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';

import * as tokens from '../../_refs/design/visual-library/tokens.mjs';
import { CRAFT_SCALE_FALLBACK } from '../../_refs/shared/visual-craft.mjs';

const VL = new URL('../../_refs/design/visual-library/', import.meta.url);
const readJson = (path) => JSON.parse(readFileSync(new URL(path, VL), 'utf8'));
const LEGACY_IDS = ['arctic-frost', 'forest-canopy', 'golden-hour', 'midnight-galaxy', 'modern-minimalist', 'ocean-depths'];
const legacy = (id) => readJson(`themes/${id}.json`);

const LIGHT_STATUS = {
  neutral: { fg: '#344054', bg: '#f2f4f7' },
  info: { fg: '#1849a9', bg: '#eff8ff' },
  success: { fg: '#067647', bg: '#ecfdf3' },
  warning: { fg: '#b54708', bg: '#fffaeb' },
  danger: { fg: '#b42318', bg: '#fef3f2' },
};
const DARK_STATUS = {
  neutral: { fg: '#d0d5dd', bg: '#1d2939' },
  info: { fg: '#84caff', bg: '#102a56' },
  success: { fg: '#75e0a7', bg: '#053321' },
  warning: { fg: '#fec84b', bg: '#4e1d09' },
  danger: { fg: '#fda29b', bg: '#55160c' },
};

function fixtureTheme(overrides = {}) {
  return {
    schema_version: 2,
    id: 'fixture-enterprise',
    name: 'Fixture Enterprise',
    direction: 'enterprise',
    source_refs: ['sdcorejs-agent-in-house'],
    expressiveness: { gradient: false, multi_accent: false, centered_hero: false },
    color: {
      light: {
        bg: '#f5f7fa', surface: '#ffffff', surface_alt: '#f0f3f7', text: '#101828', muted: '#475467',
        border: '#8792a2', accent: '#1d4ed8', accent_text: '#ffffff', soft: '#e8effc', focus: '#1d4ed8',
        status: structuredClone(LIGHT_STATUS),
      },
      dark: {
        bg: '#0b1220', surface: '#111a2e', surface_alt: '#172238', text: '#e6eaf2', muted: '#a3adbf',
        border: '#6b7894', accent: '#7aa2ff', accent_text: '#0b1220', soft: '#1a2747', focus: '#7aa2ff',
        status: structuredClone(DARK_STATUS),
      },
    },
    typography: {
      family: { body: 'system-ui,"Segoe UI",Roboto,sans-serif', heading: 'system-ui,"Segoe UI",Roboto,sans-serif', mono: 'ui-monospace,Consolas,monospace' },
      scale: [12, 13, 14, 16, 20, 24, 32, 40],
      weight: { regular: 400, medium: 500, semibold: 600, bold: 700 },
      line_height: { tight: 1.25, normal: 1.5, relaxed: 1.7 },
      tracking: { heading: -0.01, body: 0 },
    },
    spacing: { unit: 4, scale: [4, 8, 12, 16, 24, 32, 48] },
    density: 'comfortable',
    radius: { sm: 4, md: 6, lg: 10, pill: 999 },
    elevation: { flat: 'none', raised: '0 1px 2px #1018280f', overlay: '0 12px 32px #10182829', border_width: 1 },
    chart: {
      categorical: ['#3b6fd8', '#e0590f', '#0e8f6e', '#9b5de5', '#c2417a', '#7a7f1a'],
      sequential: ['#dbe6fb', '#a9c2f3', '#7499e6', '#3b6fd8', '#1d4ed8'],
      diverging: ['#b42318', '#e9938a', '#e4e7ec', '#7499e6', '#1d4ed8'],
    },
    ...overrides,
  };
}

const errorsOf = (theme) => tokens.validateTheme(theme);

test('THEME_TOKEN_GROUPS names the eight independent token groups', () => {
  assert.deepEqual([...tokens.THEME_TOKEN_GROUPS], ['typography', 'spacing', 'density', 'radius', 'elevation', 'color', 'status', 'chart']);
  assert.ok(Object.isFrozen(tokens.THEME_TOKEN_GROUPS));
});

test('a complete v2 theme validates with light and dark modes', () => {
  assert.deepEqual(errorsOf(fixtureTheme()), []);
  const lightOnly = fixtureTheme();
  delete lightOnly.color.dark;
  assert.deepEqual(errorsOf(lightOnly), []);
});

test('validateTheme rejects every missing token group (AC-001)', () => {
  for (const group of ['typography', 'spacing', 'density', 'radius', 'elevation', 'color', 'chart']) {
    const theme = fixtureTheme();
    delete theme[group];
    const errors = errorsOf(theme);
    assert.ok(errors.some((e) => e.includes(group)), `${group}: ${errors.join('; ')}`);
  }
  const noStatus = fixtureTheme();
  delete noStatus.color.light.status;
  assert.ok(errorsOf(noStatus).some((e) => e.includes('status')));
  const noDarkStatusTone = fixtureTheme();
  delete noDarkStatusTone.color.dark.status.warning;
  assert.ok(errorsOf(noDarkStatusTone).some((e) => e.includes('status')));
  const noLight = fixtureTheme();
  delete noLight.color.light;
  assert.ok(errorsOf(noLight).some((e) => e.includes('color')));
  assert.ok(errorsOf(null).length > 0);
});

test('validateTheme rejects invalid values and unknown keys', () => {
  const cases = [
    ['schema version', (t) => { t.schema_version = 1; }],
    ['unknown key', (t) => { t.extra = true; }],
    ['bad hex', (t) => { t.color.light.accent = 'blue'; }],
    ['unknown color role', (t) => { t.color.light.brand = '#123456'; }],
    ['web font url', (t) => { t.typography.family.body = 'url(https://example.com/f.woff2),sans-serif'; }],
    ['stack without generic family', (t) => { t.typography.family.heading = '"Inter","Helvetica"'; }],
    ['non-ascending scale', (t) => { t.typography.scale = [12, 14, 13, 16, 20, 24]; }],
    ['short scale', (t) => { t.typography.scale = [12, 14, 16, 20, 24]; }],
    ['tiny type', (t) => { t.typography.scale = [10, 12, 14, 16, 20, 24]; }],
    ['weight order', (t) => { t.typography.weight.bold = 300; }],
    ['line height order', (t) => { t.typography.line_height.tight = 1.9; }],
    ['spacing off unit', (t) => { t.spacing.scale = [4, 8, 10, 16, 24, 32]; }],
    ['density', (t) => { t.density = 'roomy'; }],
    ['radius order', (t) => { t.radius.sm = 12; }],
    ['shadow literal', (t) => { t.elevation.raised = 'drop-shadow(1px)'; }],
    ['border width', (t) => { t.elevation.border_width = 9; }],
    ['short categorical', (t) => { t.chart.categorical = t.chart.categorical.slice(0, 5); }],
    ['short sequential', (t) => { t.chart.sequential = t.chart.sequential.slice(0, 4); }],
    ['expressiveness type', (t) => { t.expressiveness.gradient = 'yes'; }],
    ['missing expressiveness flag', (t) => { delete t.expressiveness.centered_hero; }],
    ['bad id', (t) => { t.id = 'Bad Id'; }],
    ['source refs', (t) => { t.source_refs = []; }],
  ];
  for (const [name, mutate] of cases) {
    const theme = fixtureTheme();
    mutate(theme);
    assert.ok(errorsOf(theme).length > 0, name);
  }
});

test('upgradeTheme keeps legacy colors and produces valid v2 themes (AC-001)', () => {
  for (const id of LEGACY_IDS) {
    const v1 = legacy(id);
    const v2 = tokens.upgradeTheme(v1);
    assert.deepEqual(errorsOf(v2), [], id);
    assert.equal(v2.schema_version, 2);
    assert.equal(v2.id, v1.id);
    assert.equal(v2.name, v1.name);
    assert.equal(v2.direction, 'legacy');
    assert.deepEqual(v2.source_refs, v1.source_refs);
    for (const role of ['bg', 'surface', 'text', 'muted', 'border', 'accent', 'accent_text', 'soft']) {
      assert.equal(v2.color.light[role], v1.tokens[role].toLowerCase(), `${id} ${role}`);
    }
    assert.equal(v2.chart.categorical[0], v1.tokens.accent.toLowerCase());
    assert.equal(v2.typography.family.body, { sans: 'system-ui,sans-serif', serif: 'Georgia,serif', mono: 'ui-monospace,monospace' }[v1.tokens.font]);
    assert.deepEqual(tokens.themeCraftScale(v2), JSON.parse(JSON.stringify(CRAFT_SCALE_FALLBACK)), `${id} craft scale`);
    const contrast = tokens.checkThemeContrast(v2);
    assert.equal(contrast.ok, true, `${id}: ${JSON.stringify(contrast.failures)}`);
  }
  assert.deepEqual(tokens.upgradeTheme(legacy('midnight-galaxy')).color.light.status, DARK_STATUS);
  assert.deepEqual(tokens.upgradeTheme(legacy('ocean-depths')).color.light.status, LIGHT_STATUS);
});

test('upgradeTheme maps optional legacy status tokens and rejects malformed input', () => {
  const v1 = legacy('ocean-depths');
  v1.tokens.success = '#05603A';
  assert.equal(tokens.upgradeTheme(v1).color.light.status.success.fg, '#05603a');
  assert.equal(tokens.upgradeTheme(v1).color.light.status.success.bg, LIGHT_STATUS.success.bg);
  assert.throws(() => tokens.upgradeTheme({ schema_version: 2 }), TypeError);
  assert.throws(() => tokens.upgradeTheme({ ...legacy('ocean-depths'), tokens: { bg: 'red' } }), TypeError);
  const input = legacy('golden-hour');
  const before = structuredClone(input);
  tokens.upgradeTheme(input);
  assert.deepEqual(input, before, 'upgradeTheme must not mutate its input');
});

test('resolveTheme selects a mode and falls back to light', () => {
  const theme = fixtureTheme();
  const dark = tokens.resolveTheme(theme, { mode: 'dark' });
  assert.equal(dark.mode, 'dark');
  assert.equal(dark.colors.bg, '#0b1220');
  assert.equal(dark.status.info.fg, DARK_STATUS.info.fg);
  assert.equal(tokens.resolveTheme(theme).mode, 'light');
  const lightOnly = fixtureTheme();
  delete lightOnly.color.dark;
  const fallback = tokens.resolveTheme(lightOnly, { mode: 'dark' });
  assert.equal(fallback.mode, 'light');
  assert.equal(fallback.requested_mode, 'dark');
  assert.throws(() => tokens.resolveTheme(theme, { mode: 'sepia' }), TypeError);
  assert.throws(() => tokens.resolveTheme({ id: 'broken' }), TypeError);
});

test('themeCssVariables emits the full PC-001 variable list per mode', () => {
  const theme = fixtureTheme();
  const light = tokens.themeCssVariables(theme, { mode: 'light' });
  const expected = [
    '--pp-bg', '--pp-surface', '--pp-text', '--pp-muted', '--pp-border', '--pp-accent', '--pp-accent_text', '--pp-soft', '--pp-font',
    '--pp-success', '--pp-warning', '--pp-danger', '--pp-info',
    '--pp-fs-12', '--pp-fs-13', '--pp-fs-14', '--pp-fs-16', '--pp-fs-20', '--pp-fs-24', '--pp-fs-32', '--pp-display-40',
    '--pp-radius-4', '--pp-radius-6', '--pp-radius-10',
    '--pp-surface-alt', '--pp-focus', '--pp-control-border',
    ...['neutral', 'info', 'success', 'warning', 'danger'].flatMap((tone) => [`--pp-status-${tone}-fg`, `--pp-status-${tone}-bg`]),
    '--pp-font-body', '--pp-font-heading', '--pp-font-mono',
    ...theme.typography.scale.map((_, i) => `--pp-type-${i + 1}`),
    '--pp-weight-regular', '--pp-weight-medium', '--pp-weight-semibold', '--pp-weight-bold',
    '--pp-lh-tight', '--pp-lh-normal', '--pp-lh-relaxed', '--pp-tracking-heading', '--pp-tracking-body',
    ...theme.spacing.scale.map((_, i) => `--pp-space-${i + 1}`), '--pp-space-8',
    '--pp-radius-sm', '--pp-radius-md', '--pp-radius-lg', '--pp-radius-pill',
    '--pp-shadow-flat', '--pp-shadow-raised', '--pp-shadow-overlay', '--pp-border-width',
    ...theme.chart.categorical.map((_, i) => `--pp-chart-cat-${i + 1}`),
    ...theme.chart.sequential.map((_, i) => `--pp-chart-seq-${i + 1}`),
    ...theme.chart.diverging.map((_, i) => `--pp-chart-div-${i + 1}`),
  ];
  assert.deepEqual(Object.keys(light).sort(), [...new Set(expected)].sort());
  assert.equal(light['--pp-bg'], '#f5f7fa');
  assert.equal(light['--pp-accent_text'], '#ffffff');
  assert.equal(light['--pp-success'], LIGHT_STATUS.success.fg);
  assert.equal(light['--pp-fs-14'], '0.875rem');
  assert.equal(light['--pp-type-3'], '0.875rem');
  assert.equal(light['--pp-display-40'], '2.5rem');
  assert.equal(light['--pp-space-4'], '16px');
  assert.equal(light['--pp-space-8'], 'var(--pp-space-7)');
  assert.equal(light['--pp-radius-md'], '6px');
  assert.equal(light['--pp-radius-6'], '6px');
  assert.equal(light['--pp-tracking-heading'], '-0.01em');
  assert.equal(light['--pp-lh-normal'], '1.5');
  assert.equal(light['--pp-weight-semibold'], '600');
  assert.equal(light['--pp-border-width'], '1px');
  assert.equal(light['--pp-chart-cat-2'], '#e0590f');
  assert.equal(light['--pp-font'], theme.typography.family.body);
  const dark = tokens.themeCssVariables(theme, { mode: 'dark' });
  assert.equal(dark['--pp-bg'], '#0b1220');
  assert.equal(dark['--pp-status-danger-bg'], DARK_STATUS.danger.bg);
  assert.deepEqual(tokens.themeCssVariables(theme, { mode: 'light' }), light, 'deterministic');
});

test('exportTokens writes deterministic W3C DTCG JSON and CSS variables', () => {
  const theme = fixtureTheme();
  const dtcg = tokens.exportTokens(theme, { format: 'dtcg' });
  assert.equal(JSON.stringify(dtcg), JSON.stringify(tokens.exportTokens(theme, { format: 'dtcg' })));
  const leaves = [];
  (function walk(node, path) {
    if (node && typeof node === 'object' && '$value' in node) { leaves.push([path, node]); return; }
    for (const [key, value] of Object.entries(node)) if (!key.startsWith('$')) walk(value, [...path, key]);
  }(dtcg, []));
  assert.ok(leaves.length > 60);
  for (const [path, leaf] of leaves) {
    assert.ok(['color', 'dimension', 'fontFamily', 'fontWeight', 'number', 'shadow'].includes(leaf.$type), path.join('.'));
    if (leaf.$type === 'color') assert.match(leaf.$value.hex, /^#[0-9a-f]{6}$/);
    if (leaf.$type === 'dimension') assert.ok(['px', 'rem'].includes(leaf.$value.unit) && Number.isFinite(leaf.$value.value));
  }
  assert.equal(dtcg.color.dark.status.danger.bg.$value.hex, DARK_STATUS.danger.bg);
  assert.deepEqual(dtcg.typography.family.body.$value, ['system-ui', 'Segoe UI', 'Roboto', 'sans-serif']);
  assert.equal(dtcg.typography.family.body.$extensions['dev.sdcorejs'].css, theme.typography.family.body);
  assert.equal(dtcg.elevation.raised.$extensions['dev.sdcorejs'].css, theme.elevation.raised);
  assert.deepEqual(dtcg.elevation.raised.$value[0].offsetY, { value: 1, unit: 'px' });
  const meta = dtcg.$extensions['dev.sdcorejs.theme'];
  assert.equal(meta.id, theme.id);
  assert.equal(meta.density, 'comfortable');
  assert.deepEqual(meta.expressiveness, theme.expressiveness);
  const css = tokens.exportTokens(theme, { format: 'css' });
  assert.equal(typeof css, 'string');
  assert.match(css, /:root,\[data-mode="light"\]\{/);
  assert.match(css, /\[data-mode="dark"\]\{/);
  assert.match(css, /--pp-chart-cat-1: #3b6fd8;/);
  const lightOnly = fixtureTheme();
  delete lightOnly.color.dark;
  assert.doesNotMatch(tokens.exportTokens(lightOnly, { format: 'css' }), /data-mode="dark"/);
  assert.throws(() => tokens.exportTokens(theme, { format: 'scss' }), TypeError);
});

test('contrastRatio follows WCAG relative luminance', () => {
  assert.equal(tokens.contrastRatio('#000000', '#ffffff'), 21);
  assert.equal(tokens.contrastRatio('#ffffff', '#000000'), 21);
  assert.equal(tokens.contrastRatio('#777777', '#777777'), 1);
  assert.ok(Math.abs(tokens.contrastRatio('#767676', '#ffffff') - 4.54) < 0.01);
  assert.throws(() => tokens.contrastRatio('#fff', '#000000'), TypeError);
});

test('checkThemeContrast enforces text, non-text and high-contrast floors', () => {
  const ok = tokens.checkThemeContrast(fixtureTheme());
  assert.equal(ok.ok, true, JSON.stringify(ok.failures));
  assert.ok(ok.checks.length >= 30);
  assert.ok(ok.checks.every((c) => typeof c.ratio === 'number' && typeof c.min === 'number' && ['light', 'dark'].includes(c.mode)));
  const weakMuted = fixtureTheme();
  weakMuted.color.light.muted = '#c0c6d0';
  const failed = tokens.checkThemeContrast(weakMuted);
  assert.equal(failed.ok, false);
  assert.ok(failed.failures.some((f) => f.mode === 'light' && f.pair === 'muted/surface' && f.min === 4.5));
  const weakBorder = fixtureTheme();
  weakBorder.color.dark.border = '#2a3550';
  assert.ok(tokens.checkThemeContrast(weakBorder).failures.some((f) => f.pair === 'border/surface' && f.min === 3));
  const weakSeries = fixtureTheme();
  weakSeries.chart.categorical[1] = '#f5d0a9';
  assert.ok(tokens.checkThemeContrast(weakSeries).failures.some((f) => f.pair === 'chart-cat-2/surface'));
  const highContrast = fixtureTheme({ direction: 'high-contrast' });
  const hc = tokens.checkThemeContrast(highContrast);
  assert.equal(hc.ok, false, 'accent 6.7:1 and success 5.4:1 pass AA but fail the 7:1 floor');
  assert.ok(hc.checks.filter((c) => c.kind === 'text').every((c) => c.min === 7));
});

test('themeDistance counts each token group independently (table 2a)', () => {
  const base = fixtureTheme();
  assert.equal(tokens.themeDistance(base, fixtureTheme()), 0);
  const variants = {
    typography: (t) => { t.typography.scale[4] += 2; },
    spacing: (t) => { t.spacing.unit = 8; t.spacing.scale = [8, 16, 24, 32, 48, 64]; },
    density: (t) => { t.density = 'compact'; },
    radius: (t) => { t.radius.md = 12; t.radius.lg = 16; },
    elevation: (t) => { t.elevation.border_width = 0; },
    color: (t) => { t.color.light.accent = '#0e8f6e'; },
    status: (t) => { t.color.light.status.info.fg = '#175cd3'; },
    chart: (t) => { t.chart.categorical[2] = '#0891b2'; },
  };
  for (const [group, mutate] of Object.entries(variants)) {
    const other = fixtureTheme();
    mutate(other);
    assert.equal(tokens.themeDistance(base, other), 1, group);
    assert.equal(tokens.themeDistance(other, base), 1, `${group} symmetric`);
  }
  const small = fixtureTheme();
  small.typography.scale[2] += 1;
  small.radius.md += 1;
  small.chart.categorical[4] = '#000000';
  assert.equal(tokens.themeDistance(base, small), 0, 'sub-threshold changes do not count');
  const all = fixtureTheme();
  for (const mutate of Object.values(variants)) mutate(all);
  assert.equal(tokens.themeDistance(base, all), 8);
});

test('themeCraftScale maps theme tokens onto the craft scale shape', () => {
  const theme = fixtureTheme();
  const scale = tokens.themeCraftScale(theme);
  assert.deepEqual(Object.keys(scale), Object.keys(CRAFT_SCALE_FALLBACK));
  assert.deepEqual(scale.font_sizes_px, [12, 13, 14, 16, 20, 24, 32]);
  assert.deepEqual(scale.display_sizes_px, [40]);
  assert.deepEqual(scale.radii_px, [4, 6, 10]);
  assert.equal(scale.spacing_step_px, 4);
  assert.equal(scale.max_accent_hues, 1);
  const expressive = fixtureTheme({ expressiveness: { gradient: true, multi_accent: true, centered_hero: true } });
  assert.equal(tokens.themeCraftScale(expressive).max_accent_hues, 3);
  const noDisplay = fixtureTheme();
  noDisplay.typography.scale = [12, 13, 14, 16, 20, 24, 32];
  assert.deepEqual(tokens.themeCraftScale(noDisplay).display_sizes_px, CRAFT_SCALE_FALLBACK.display_sizes_px);
});

test('tokens.mjs stays pure: no imports, no clock, no randomness', () => {
  const source = readFileSync(new URL('tokens.mjs', VL), 'utf8');
  assert.doesNotMatch(source, /^\s*import\s/m);
  assert.doesNotMatch(source, /\bimport\(/);
  assert.doesNotMatch(source, /Date\b|Math\.random|process\./);
});

test('theme.schema.json mirrors the v2 theme contract', () => {
  const schema = readJson('theme.schema.json');
  assert.equal(schema.properties.schema_version.const, 2);
  assert.deepEqual([...schema.required].sort(), ['chart', 'color', 'density', 'direction', 'elevation', 'expressiveness', 'id', 'name', 'schema_version', 'source_refs', 'spacing', 'typography', 'radius'].sort());
  assert.equal(schema.additionalProperties, false);
  assert.ok(schema.$defs.mode.required.includes('status'));
  assert.deepEqual([...schema.properties.density.enum], ['compact', 'comfortable', 'spacious']);
});

test('the in-house theme source is registered with its own license', () => {
  const { sources } = readJson('sources.json');
  const source = sources.find((s) => s.id === 'sdcorejs-agent-in-house');
  assert.ok(source, 'sdcorejs-agent-in-house source entry');
  assert.equal(source.repository, 'sdcorejs/sdcorejs-agent');
  assert.equal(source.revision, '35917d36fa9b67ca56dd0bcf8c1f00a61fabda88');
  assert.match(source.sha256, /^[a-f0-9]{64}$/);
  assert.equal(source.url, `https://github.com/${source.repository}/blob/${source.revision}/${source.path}`);
  assert.equal(source.license_path, 'licenses/sdcorejs-agent.txt');
  const license = readFileSync(new URL(source.license_path, VL), 'utf8');
  assert.ok(license.length >= 500);
  assert.match(license, /^MIT License/);
});

test('the control border reaches 3:1 against page, surface and alternate surface in every theme and mode', async () => {
  const { loadCatalogV2, loadThemeV2 } = await import('../../_refs/design/visual-library/library.mjs');
  const cat = loadCatalogV2();
  let checked = 0;
  for (const { id } of cat.themes) {
    const theme = loadThemeV2(id, { catalog: cat });
    for (const mode of Object.keys(theme.color ?? { light: 1 })) {
      const vars = tokens.themeCssVariables(theme, { mode });
      for (const ground of ['--pp-bg', '--pp-surface', '--pp-surface-alt']) assert.ok(tokens.contrastRatio(vars['--pp-control-border'], vars[ground]) >= 3, `${id} ${mode} control border on ${ground}`);
      checked += 1;
    }
  }
  assert.ok(checked >= 15);
});

test('a brand adjustment reason names the contrast check that actually failed', async () => {
  const { deriveTheme } = await import('../../_refs/design/visual-library/brand-tokens.mjs');
  const { loadThemeV2 } = await import('../../_refs/design/visual-library/library.mjs');
  const base = loadThemeV2('enterprise');
  for (const primary of ['#e11d48', '#facc15', '#22c55e', '#0ea5e9', '#a855f7', '#f97316', '#64748b', '#ffffff', '#111827']) {
    let adjustments;
    try { ({ adjustments } = deriveTheme({ primary, name: 'Probe' }, { base })); } catch { continue; }
    for (const adj of adjustments) {
      const reason = String(adj.reason ?? adj);
      for (const m of reason.matchAll(/reaches ([\d.]+):1[^;]*below ([\d.]+):1/g)) assert.ok(Number(m[1]) < Number(m[2]), `${primary}: ${reason}`);
    }
  }
});

test('shared inputs, chips and secondary buttons draw their edge with the control border', async () => {
  const { SHARED_STYLES } = await import('../../_refs/design/visual-library/render-shared.mjs');
  for (const cls of ['pp-btn', 'pp-input', 'pp-chip']) {
    assert.match(SHARED_STYLES, new RegExp(`\\.${cls}\\{[^}]*solid var\\(--pp-control-border`), cls);
  }
  assert.match(SHARED_STYLES, /\.pp-table-wrap :focus-visible\{outline-offset:-2px\}/, 'focus inside a scrolling table is not clipped');
});
