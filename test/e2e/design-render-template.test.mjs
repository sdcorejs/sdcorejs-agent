import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  loadCatalogV2, loadContentPacks, BASE_STATES, MODIFIER_STATES, drawnModifiers, createPatternPreview, validateDesign,
} from '../../_refs/design/visual-library/library.mjs';
import { renderPatternDocument } from '../../_refs/design/visual-library/render-pattern.mjs';
import { BLOCK_RENDERERS } from '../../_refs/design/visual-library/blocks.mjs';
import {
  renderDesignDocument, renderDesignFragment, designForScreen, designPreviewSha256, legacyTokens, designTheme,
  preferredMode, FRAME_STYLES, PROFILE_STYLES, CHROME_REGION_IDS, assertDesignRenders, catalogDesigns, validateDesignForPreview,
} from '../../_refs/design/visual-library/render-template.mjs';
import { deriveTheme } from '../../_refs/design/visual-library/brand-tokens.mjs';
import { buildHandoffPackage } from '../../_refs/design/visual-library/handoff-package.mjs';
import { loadThemeV2 } from '../../_refs/design/visual-library/library.mjs';

const VL = new URL('../../_refs/design/visual-library/', import.meta.url);
const catalog = loadCatalogV2();
const packs = loadContentPacks({ catalog });
const screens = packs.flatMap((p) => p.screens.map((s) => ({ pack: p.id, ...s })));
const v2Templates = catalog.templates.filter((t) => !t.legacy_pattern);

test('every v2 template variant is covered by a content-pack screen', () => {
  const covered = new Set(screens.map((s) => `${s.template}/${s.variant}`));
  const missing = v2Templates.flatMap((t) => t.variants.map((v) => `${t.id}/${v.id}`)).filter((k) => !covered.has(k));
  assert.deepEqual(missing, []);
});

test('every block in the catalog has a renderer and every renderer is declared', () => {
  const declared = new Set(catalog.blocks.map((b) => b.id));
  assert.deepEqual(catalog.blocks.map((b) => b.id).filter((id) => !BLOCK_RENDERERS[id]), []);
  assert.deepEqual(Object.keys(BLOCK_RENDERERS).filter((id) => !declared.has(id)), []);
});

test('every pack screen renders an offline, deterministic document', () => {
  for (const screen of screens) {
    const design = designForScreen(screen, { catalog });
    assert.deepEqual(validateDesign(design, { catalog }), [], screen.id);
    const a = renderDesignDocument(design, { catalog });
    const b = renderDesignDocument(structuredClone(design), { catalog });
    assert.equal(a, b, `${screen.id} is deterministic`);
    assert.match(a, /^<!doctype html>/);
    assert.match(a, /Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-[A-Za-z0-9+/=]+'; connect-src 'none'; img-src 'none'/);
    assert.doesNotMatch(a, /\b(?:https?:)?\/\/[a-z0-9.-]+\.[a-z]{2,}/i, `${screen.id} has no external URL`);
    assert.doesNotMatch(a, /\son[a-z]+=/i, `${screen.id} has no inline handler`);
    if (!catalog.templates.find((t) => t.id === screen.template).legacy_pattern) {
      assert.match(a, new RegExp(`data-template="${screen.template}" data-variant="${screen.variant}"`));
    }
  }
});

test('the document script hash matches the CSP', () => {
  const design = designForScreen(screens[0], { catalog });
  const html = renderDesignDocument(design, { catalog });
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)[1];
  const hash = createHash('sha256').update(script, 'utf8').digest('base64');
  assert.ok(html.includes(`'sha256-${hash}'`));
  assert.equal((html.match(/<script>/g) ?? []).length, 1);
});

test('non-data base states hide data regions and show one state panel per declared state', () => {
  assert.match(FRAME_STYLES, /\.pp-frame:not\(\[data-state="data"\]\) \[data-data-region\]\{display:none!important\}/);
  for (const t of v2Templates) {
    const screen = screens.find((s) => s.template === t.id);
    for (const base of t.states.filter((s) => BASE_STATES.includes(s))) {
      const html = renderDesignDocument(designForScreen(screen, { catalog, state: { base, modifiers: [] } }), { catalog });
      assert.match(html, new RegExp(`data-state="${base}"`), `${t.id} ${base}`);
      if (base !== 'data') assert.match(html, new RegExp(`data-state-panel="${base}"`), `${t.id} has a ${base} panel`);
      if (base === 'error') assert.match(html, /data-state-panel="error"[^>]*>[\s\S]*?<button type="button" class="pp-btn" data-kind="secondary" data-state-action="retry">Try again<\/button><\/section>/, `${t.id} error panel offers a retry control`);
    }
  }
});

test('modifiers are attributes only and apply only on the data state', () => {
  for (const t of v2Templates) {
    const screen = screens.find((s) => s.template === t.id);
    const mods = drawnModifiers(t, t.variants.find((v) => v.id === screen.variant), catalog);
    if (!mods.length) continue;
    const html = renderDesignDocument(designForScreen(screen, { catalog, state: { base: 'data', modifiers: mods } }), { catalog });
    assert.match(html, new RegExp(`data-modifiers="${mods.join(' ')}"`), t.id);
  }
});

test('chrome regions sit outside main and persistent regions are not data regions', () => {
  const screen = screens.find((s) => catalog.templates.find((t) => t.id === s.template)?.profile === 'ops');
  const html = renderDesignDocument(designForScreen(screen, { catalog }), { catalog });
  const main = /<main class="pp-content">([\s\S]*)<\/main>/.exec(html)[1];
  for (const id of CHROME_REGION_IDS) assert.doesNotMatch(main, new RegExp(`data-region="${id}"`));
  assert.doesNotMatch(html, /data-region="(?:header|filters|toolbar)"[^>]*data-data-region/);
});

test('fragments are scoped, script-free and id-prefixed', () => {
  for (const profile of ['ops', 'dashboard', 'web']) {
    const screen = screens.find((s) => catalog.templates.find((t) => t.id === s.template)?.profile === profile);
    const frag = renderDesignFragment(designForScreen(screen, { catalog }), { scope: 'option-1', catalog });
    assert.doesNotMatch(frag.html, /<script|<style|<!doctype/i);
    assert.match(frag.css, /^\[data-vc-option="option-1"\] \.pp-frame\{--pp-/);
    for (const m of frag.html.matchAll(/\sid="([^"]+)"/g)) assert.ok(m[1].startsWith('option-1-'), `${profile} id ${m[1]}`);
    assert.equal(frag.shared_css, renderDesignFragment(designForScreen(screen, { catalog }), { scope: 'option-2', catalog }).shared_css);
  }
  assert.throws(() => renderDesignFragment(designForScreen(screens[0], { catalog }), { scope: 'Bad Scope' }), TypeError);
});

test('theme switching only changes attributes and ships one variable block per theme', () => {
  const screen = screens.find((s) => catalog.templates.find((t) => t.id === s.template)?.profile === 'dashboard');
  const design = designForScreen(screen, { catalog, switch_themes: ['enterprise', 'dark', 'editorial'] });
  const html = renderDesignDocument(design, { catalog });
  for (const id of ['data-dense', 'enterprise', 'dark', 'editorial']) assert.match(html, new RegExp(`\\.pp-frame\\[data-theme="${id}"\\]\\{--pp-`));
  assert.match(html, /<select data-set="theme">/);
  assert.match(html, /<option value="dark" data-mode="dark"/);
});

test('token overrides change the theme variables and nothing else', () => {
  const screen = screens[0];
  const base = designForScreen(screen, { catalog });
  const theme = designTheme(base, { catalog });
  const over = designForScreen(screen, { catalog, overrides: { tokens: { 'radius.md': theme.radius.md + 2 } } });
  assert.notEqual(designPreviewSha256(base, { catalog }), designPreviewSha256(over, { catalog }));
  assert.equal(designTheme(over, { catalog }).radius.md, theme.radius.md + 2);
});

test('non-English locales use only the design labels', () => {
  const screen = screens[0];
  const html = renderDesignDocument(designForScreen(screen, { catalog, locale: 'fr', labels: { theme: '<theme label>' } }), { catalog });
  assert.match(html, /lang="fr"/);
  assert.doesNotMatch(html, />Viewport</);
});

test('the dark direction opens in dark mode', () => {
  assert.equal(preferredMode(loadThemeV2('dark', { catalog })), 'dark');
  assert.equal(preferredMode(loadThemeV2('enterprise', { catalog })), 'light');
});

test('legacy pattern templates delegate to the pattern renderer', () => {
  const legacy = catalog.templates.find((t) => t.legacy_pattern);
  const design = {
    schema_version: 1, kind: 'sdcorejs-design', template: { id: legacy.id, variant: legacy.variants[0].id },
    theme: { id: 'enterprise' }, mode: 'light', switch_themes: [], overrides: { tokens: {} }, content: { pattern: {} },
    state: { base: 'data', modifiers: [] }, viewport: 'desktop', locale: 'en', labels: {}, library_revision: designForScreen(screens[0], { catalog }).library_revision,
  };
  const expected = renderPatternDocument(createPatternPreview({
    pattern_id: legacy.id, variant: legacy.variants[0].id, theme_id: 'project',
    tokens: legacyTokens(designTheme(design, { catalog }), { mode: 'light' }), content: {}, state: 'data', viewport: 'desktop', locale: 'en',
  }));
  assert.equal(renderDesignDocument(design, { catalog }), expected);
  const editorial = loadThemeV2('editorial', { catalog });
  assert.equal(legacyTokens(editorial).font, 'sans');
  const serif = structuredClone(editorial);
  serif.typography.family.body = 'Charter, Georgia, serif';
  assert.equal(legacyTokens(serif).font, 'serif');
  serif.typography.family.body = 'Consolas, ui-monospace, monospace';
  assert.equal(legacyTokens(serif).font, 'mono');
});

test('only blocks.mjs imports blocks-* modules (B-001)', () => {
  for (const file of readdirSync(VL).filter((f) => f.endsWith('.mjs') && f !== 'blocks.mjs')) {
    assert.doesNotMatch(readFileSync(new URL(file, VL), 'utf8'), /from '\.\/blocks-[a-z]+\.mjs'/, file);
  }
});

test('new modules carry no hex, px font-size or literal shadow (B-002)', () => {
  const files = ['render-template.mjs', 'blocks.mjs', 'blocks-ops.mjs', 'blocks-dashboard.mjs', 'blocks-web.mjs', 'styles-ops.mjs', 'styles-dashboard.mjs', 'styles-web.mjs', 'advisor.mjs', 'handoff-package.mjs'];
  for (const file of files) {
    const src = readFileSync(new URL(file, VL), 'utf8');
    assert.doesNotMatch(src, /#[0-9a-fA-F]{3,8}\b(?![-\w])/, `${file} hex`);
    assert.doesNotMatch(src, /font(?:-size)?:\s*[\d.]+px/, `${file} px font`);
    assert.doesNotMatch(src, /box-shadow:\s*(?!var\(--pp-shadow-|none)/, `${file} shadow`);
  }
  for (const css of Object.values(PROFILE_STYLES)) assert.doesNotMatch(css, /@media[^{]*\d+px/);
});

test('legacy delegates keep status text readable on the legacy tone backgrounds in every mode', async () => {
  const { CRAFT_RENDER_STATUS_TONES } = await import('../../_refs/design/visual-library/styles.mjs');
  const { contrastRatio } = await import('../../_refs/design/visual-library/tokens.mjs');
  for (const theme of catalog.themes.map((t) => loadThemeV2(t.id, { catalog }))) {
    for (const mode of ['light', 'dark'].filter((m) => theme.color[m])) {
      const tokens = legacyTokens(theme, { mode });
      for (const tone of ['success', 'warning', 'danger', 'info']) {
        assert.ok(contrastRatio(tokens[tone], CRAFT_RENDER_STATUS_TONES[tone].background) >= 4.5, `${theme.id} ${mode} ${tone}`);
      }
    }
  }
});

test('preview controls offer only the modifiers the active variant draws', () => {
  const blockMods = new Map(catalog.blocks.map((b) => [b.id, b.modifiers]));
  for (const t of v2Templates) {
    for (const variant of t.variants) {
      const screen = screens.find((s) => s.template === t.id && s.variant === variant.id) ?? screens.find((s) => s.template === t.id);
      const html = renderDesignDocument(designForScreen({ ...screen, variant: variant.id }, { catalog }), { catalog });
      const offered = [...html.matchAll(/data-set="modifiers" value="([a-z-]+)"/g)].map((m) => m[1]);
      const drawn = new Set(variant.regions.flatMap((r) => blockMods.get(r.block) ?? []));
      const expected = t.states.filter((s) => MODIFIER_STATES.includes(s) && drawn.has(s));
      assert.deepEqual(offered, expected, `${t.id}/${variant.id}`);
    }
  }
});

test('a disabled button keeps its text at full opacity', async () => {
  const { SHARED_STYLES } = await import('../../_refs/design/visual-library/render-shared.mjs');
  const rule = SHARED_STYLES.match(/\.pp-btn:is\(:disabled,\[aria-disabled="true"\]\)\{[^}]*\}/)?.[0] ?? '';
  assert.match(rule, /color:var\(--pp-muted\)/);
  assert.match(rule, /background:var\(--pp-surface\)/);
  assert.doesNotMatch(SHARED_STYLES, /\.pp-btn:is\(:disabled[^{]*\{[^}]*opacity/);
  assert.ok(rule.length > 0, 'one rule styles disabled and aria-disabled buttons alike');
  // A busy submit keeps focus through aria-disabled; hover must not repaint it as active.
  const hovers = [...SHARED_STYLES.matchAll(/\.pp-btn\[data-kind=\w+\]:hover[^{]*\{/g)].map((m) => m[0]);
  assert.equal(hovers.length, 4);
  for (const h of hovers) assert.ok(h.includes(':not(:disabled,[aria-disabled="true"])'), h);
});

test('every design keeps ids within 64 characters under the longest fragment scope', () => {
  const scope = `s${'0'.repeat(23)}`;
  assert.throws(() => renderDesignFragment(designForScreen(screens[0], { catalog }), { scope: `${scope}0`, catalog }), /scope id/);
  for (const t of v2Templates) {
    for (const variant of t.variants) {
      const mods = drawnModifiers(t, variant, catalog);
      const screen = screens.find((s) => s.template === t.id && s.variant === variant.id) ?? screens.find((s) => s.template === t.id);
      for (const base of t.states.filter((s) => BASE_STATES.includes(s))) {
        const design = designForScreen({ ...screen, variant: variant.id }, { catalog, state: { base, modifiers: base === 'data' ? mods : [] } });
        const { html } = renderDesignFragment(design, { scope, catalog });
        const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
        for (const id of ids) assert.ok(id.length <= 64, `${t.id}/${variant.id} ${base}: ${id}`);
        assert.equal(new Set(ids).size, ids.length, `${t.id}/${variant.id} ${base}: unique ids`);
      }
    }
  }
});

test('every shipped design renders strictly, and a handoff refuses content a block rejects', () => {
  const cat = loadCatalogV2();
  const designs = catalogDesigns({ catalog: cat });
  assert.ok(designs.length >= 27);
  for (const { template, variant, design } of designs) assert.equal(assertDesignRenders(design, { catalog: cat }), true, `${template.id}/${variant.id}`);
  const queue = designs.find((d) => d.template.id === 'op-work-queue' && d.design.content?.regions?.queue?.table);
  assert.ok(queue, 'an op-work-queue design with a queue table');
  const broken = structuredClone(queue.design);
  broken.content.regions.queue.table.rows[0] = ['only one cell'];
  assert.deepEqual(validateDesign(broken, { catalog: cat }), [], 'slot-level validation alone accepts the malformed rows');
  assert.throws(() => assertDesignRenders(broken, { catalog: cat }), (error) => error instanceof TypeError && /^Region queue \(/.test(error.message));
  assert.throws(() => buildHandoffPackage(broken, { catalog: cat }), (error) => error instanceof TypeError && /Region queue/.test(error.message));
  assert.doesNotThrow(() => renderDesignDocument(broken, { catalog: cat }), 'the preview still renders and marks the rejected content');
});

test('a handoff lists only modifiers a block draws, and regions are link targets with unique ids', () => {
  const cat = loadCatalogV2();
  let linked = 0;
  for (const { template, variant, design } of catalogDesigns({ catalog: cat })) {
    const where = `${template.id}/${variant.id}`;
    const drawn = new Set(variant.regions.flatMap((r) => cat.blocks.find((b) => b.id === r.block)?.modifiers ?? []));
    const states = JSON.parse(buildHandoffPackage(design, { catalog: cat }).files['states.json']);
    assert.deepEqual(states.modifiers, template.states.filter((s) => MODIFIER_STATES.includes(s) && drawn.has(s)), `${where}: states.json promises only drawn modifiers`);
    // Inert template contents have their own document. The browser gate checks live IDs after swaps.
    const html = renderDesignDocument(design, { catalog: cat }).replace(/<template\b[^>]*>[\s\S]*?<\/template>/g, '');
    const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(new Set(ids).size, ids.length, `${where}: unique ids`);
    const regionIds = new Set(variant.regions.map((r) => r.id));
    for (const r of regionIds) assert.ok(ids.includes(r), `${where}: region ${r} has an id`);
    for (const [, target] of html.matchAll(/href="#([^"]+)"/g)) if (regionIds.has(target)) linked += 1;
  }
  assert.ok(linked > 0, 'some in-page links target a region, and those resolve');
});

test('state panels follow the first data region, so they read where the data was', async () => {
  const lib = await import('../../_refs/design/visual-library/library.mjs');
  const rt = await import('../../_refs/design/visual-library/render-template.mjs');
  const catalog = lib.loadCatalogV2();
  const screens = lib.loadContentPacks({ catalog }).flatMap((p) => p.screens);
  let checked = 0;
  for (const id of ['web-page-ecommerce', 'op-approval-inbox', 'dash-sales']) {
    const screen = screens.find((s) => s.template === id);
    const html = rt.renderDesignDocument(rt.designForScreen(screen, { catalog, state: { base: 'empty', modifiers: [] } }), { catalog });
    const main = html.slice(html.indexOf('<main class="pp-content">'), html.indexOf('</main>'));
    const firstData = main.search(/<[a-z]+[^>]* data-data-region/);
    const panel = main.indexOf('data-state-panel=');
    assert.ok(firstData >= 0 && panel > firstData, `${id}: the panel comes after the first data region`);
    const between = main.slice(main.indexOf('>', firstData), panel);
    assert.equal((between.match(/ data-region="/g) ?? []).length, 0, `${id}: no other region sits between the data region and its panel`);
    checked += 1;
  }
  assert.equal(checked, 3);
});

test('every exported design reconstructs the package and describes only actions of this variant', () => {
  const cat = loadCatalogV2();
  let rejected = 0;
  for (const { template, variant, design } of catalogDesigns({ catalog: cat })) {
    const pkg = buildHandoffPackage(design, { catalog: cat });
    const rebuilt = buildHandoffPackage(JSON.parse(pkg.files['design.json']), { catalog: cat });
    assert.equal(Object.keys(pkg.sha256).length, 6);
    assert.deepEqual(rebuilt.sha256, pkg.sha256);
    for (const name of Object.keys(pkg.files)) assert.equal(rebuilt.files[name], pkg.files[name], name);
    const states = JSON.parse(pkg.files['states.json']);
    if (states.modifiers.includes('saving')) {
      const form = /<form\b/.test(pkg.files['preview.html']);
      assert.equal(Boolean(states.form_outcomes), form, variant.id);
      assert.equal(/form/i.test(states.behaviour.saving), form);
      if (variant.id === 'table') assert.match(states.behaviour.saving, /row/i);
      if (variant.id === 'matrix') assert.match(states.behaviour.saving, /checkbox/i);
      if (/<p class="pp-op-note" role="status" data-when-modifier="saving"/.test(pkg.files['preview.html'])) {
        assert.match(states.behaviour.saving, /announce the update/, variant.id);
      }
    }
    for (const mod of template.states.filter(s => MODIFIER_STATES.includes(s) && !states.modifiers.includes(s))) {
      const unsupported = { ...design, state: { base: 'data', modifiers: [mod] } };
      assert.ok(validateDesign(unsupported, { catalog: cat }).length);
      assert.throws(() => buildHandoffPackage(unsupported, { catalog: cat }), /modifier/i);
      rejected++;
    }
  }
  assert.ok(rejected >= 4);
});

test('KPI point copy is inert in embedded, standalone and packaged previews', () => {
  const cat = loadCatalogV2();
  const { design } = catalogDesigns({ catalog: cat }).find(d => d.template.id === 'dash-sales');
  design.content.regions.kpis.kpis[1].labels = { points: '<b>pts</b>' };
  for (const html of [
    renderDesignFragment(design, { scope: 'test', catalog: cat }).html,
    renderDesignDocument(design, { catalog: cat }),
    buildHandoffPackage(design, { catalog: cat }).files['preview.html'],
  ]) {
    assert.match(html, /&lt;b&gt;pts&lt;\/b&gt;/);
    assert.ok(!html.includes('<b>pts</b>'));
  }
});

test('edited form content cannot advertise or select an absent busy or validation panel', () => {
  const cat = loadCatalogV2();
  const { design } = catalogDesigns({ catalog: cat }).find(d => d.template.id === 'op-record-form' && d.variant.id === 'compact');
  delete design.content.regions.form.actions;
  for (const field of design.content.regions.form.form.fields) delete field.error;
  const pkg = buildHandoffPackage(design, { catalog: cat });
  const states = JSON.parse(pkg.files['states.json']);
  assert.ok(!states.form_outcomes);
  for (const mod of ['saving', 'validation']) {
    assert.ok(!states.modifiers.includes(mod));
    assert.ok(!pkg.files['preview.html'].includes(`data-set="modifiers" value="${mod}"`));
    design.state.modifiers = [mod];
    assert.match(validateDesignForPreview(design, { catalog: cat }).join(), /modifier/i);
    assert.throws(() => buildHandoffPackage(design, { catalog: cat }), /modifier/i);
  }
});

test('opening a dashboard during loading retains the data header modifiers', () => {
  const cat = loadCatalogV2();
  for (const { template, design } of catalogDesigns({ catalog: cat })) {
    if (template.profile !== 'dashboard') continue;
    const loading = { ...design, state: { base: 'loading', modifiers: [] } };
    const toggles = d => [...renderDesignDocument(d, { catalog: cat }).matchAll(/data-set="modifiers" value="([^"]+)"/g)].map(m => m[1]);
    assert.ok(toggles(design).includes('stale'));
    assert.deepEqual(toggles(loading), toggles(design));
  }
});

test('serialized inline brand themes reproduce CSS and preview bytes after key sorting', () => {
  const cat = loadCatalogV2();
  const { design } = catalogDesigns({ catalog: cat }).find(d => d.template.id === 'op-record-form' && d.variant.id === 'compact');
  const { theme } = deriveTheme({ primary: '#daa66b' });
  const inline = { ...theme, expressiveness: { gradient: true, multi_accent: true, centered_hero: true } };
  const pkg = buildHandoffPackage({ ...design, theme: { inline } }, { catalog: cat });
  const rebuilt = buildHandoffPackage(JSON.parse(pkg.files['design.json']), { catalog: cat });
  assert.deepEqual(rebuilt.sha256, pkg.sha256);
  assert.deepEqual(rebuilt.files, pkg.files);
});

test('comparison validation rejects an edited option with no saving action before publication', async () => {
  const { recommendDesignOptions, toComparisonScreen } = await import('../../_refs/design/visual-library/advisor.mjs');
  const { validateVisualScreen, assertValidScreen } = await import('../../_refs/adlc/visual-companion/screen.mjs');
  const screen = structuredClone(toComparisonScreen(recommendDesignOptions({ profile: 'ops', jobs: ['approve-requests'], domain: 'erp' })));
  const { design } = screen.options[0].preview;
  design.state.modifiers = ['saving'];
  assert.deepEqual(validateVisualScreen(screen), []);
  delete design.content.regions.decision.actions;
  assert.match(validateDesignForPreview(design).join(), /modifier saving/i);
  assert.match(validateVisualScreen(screen).join(), /modifier saving/i);
  assert.throws(() => assertValidScreen(screen), /modifier saving/i);
});

test('a hidden feed retains the same undo contract as a direct data render', () => {
  const { design } = catalogDesigns().find(d => d.template.id === 'op-notifications' && d.variant.id === 'feed');
  const archive = d => renderDesignDocument(d).match(/<button [^>]*data-destructive="undo"[^>]*>Archive<\/button>/)?.[0];
  assert.match(archive(design), /aria-describedby/);
  for (const base of ['loading', 'error', 'empty']) {
    assert.equal(archive({ ...design, state: { base, modifiers: [] } }), archive(design), base);
  }
});

test('disabled inside a label or search value cannot bypass loading', () => {
  const { design } = catalogDesigns().find(d => d.template.id === 'op-work-queue' && d.variant.id === 'table');
  design.state.base = 'loading';
  design.labels.filter_search = 'Show disabled accounts';
  design.content.regions.filters.search.value = 'Show disabled accounts';
  const input = renderDesignDocument(design).match(/<input [^>]*type="search"[^>]*value="Show disabled accounts"[^>]*>/)[0];
  assert.match(input.replace(/"[^"]*"/g, ''), / disabled(?: |>)/);
  assert.match(input, /value="Show disabled accounts"/);
});

test('a table with only a toolbar export does not promise a pending row update', () => {
  const { design } = catalogDesigns().find(d => d.template.id === 'op-work-queue' && d.variant.id === 'table');
  const queue = design.content.regions.queue;
  const actions = queue.table.row_actions;
  const saving = () => JSON.parse(buildHandoffPackage(design).files['states.json']).behaviour.saving;
  assert.match(saving(), /row and bulk actions/);
  delete queue.table.row_actions;
  assert.match(saving(), /Hide bulk actions/);
  assert.match(renderDesignDocument(design), /Table commands come back/);
  assert.doesNotMatch(renderDesignDocument(design), /Row commands come back/);
  delete queue.table.selectable;
  queue.table.row_actions = actions;
  assert.match(saving(), /Hide row actions/);
  delete queue.table.row_actions;
  queue.actions = [{ label: 'Export' }];
  const { files } = buildHandoffPackage(design);
  const states = JSON.parse(files['states.json']);
  assert.ok(!states.modifiers.includes('saving'));
  assert.ok(!JSON.stringify(states).includes('Hide row and bulk actions'));
  assert.ok(!files['preview.html'].includes('data-set="modifiers" value="saving"'));
  design.state.modifiers = ['saving'];
  assert.match(validateDesignForPreview(design).join(), /modifier saving/i);
});

test('destructive controls without consequence copy remain visible to handoff', () => {
  const designs = catalogDesigns();
  const sample = (id, variant) => designs.find(d => d.template.id === id && d.variant.id === variant).design;
  const table = sample('op-work-queue', 'table');
  const queue = table.content.regions.queue;
  delete queue.consequence;
  queue.table.row_actions = [{ label: 'Delete row', kind: 'danger' }];
  queue.table.selectable.bulk_actions = [{ label: 'Delete all', kind: 'danger' }];
  const feed = sample('op-notifications', 'feed');
  const items = feed.content.regions.feed.groups[0].items;
  const longLabel = 'Delete the selected notification from the inbox';
  for (const item of items) item.action = { label: longLabel, kind: 'danger', confirm: { text: 'Remove this item?', action: 'Remove' } };
  const digest = sample('op-notifications', 'digest');
  digest.content.regions.digest.groups[0].action = { label: 'Delete digest', kind: 'danger' };
  for (const [design, name, count, drawn] of [
    [table, 'Delete row', queue.table.rows.length, false], [table, 'Delete all', 1, false],
    [feed, longLabel, items.length, true], [digest, 'Delete digest', 1, false],
  ]) {
    const { files } = buildHandoffPackage(design);
    const trigger = JSON.parse(files['states.json']).destructive_actions.find(a => a.label === name);
    assert.equal(trigger?.count, count, name);
    assert.equal(trigger.confirm_step, drawn ? 'drawn' : 'to-design');
    assert.equal(trigger.consequence, drawn ? 'Remove this item?' : '');
    const { html } = renderDesignFragment(design, { scope: 'a'.repeat(24) });
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(ids.filter(id => id.includes('-confirm-')).every(id => id.length <= 64));
  }
});

test('localized previews cannot select a blank non-data panel', () => {
  const { design } = catalogDesigns().find(d => d.template.id === 'op-work-queue' && d.variant.id === 'table');
  design.locale = 'fr';
  design.labels = {};
  assert.doesNotMatch(renderDesignDocument(design), /<option value="loading"/);
  design.state.base = 'loading';
  assert.match(validateDesignForPreview(design).join(), /loading/);
  design.labels.state_loading = 'Chargement';
  assert.deepEqual(validateDesignForPreview(design), []);
  const partial = renderDesignDocument(design);
  assert.doesNotMatch(partial, /undefined|<select data-set="(?:state|viewport)"|>Theme<|>Modifiers</);
  assert.match(partial, />Chargement</);
  Object.assign(design.labels, { state: 'Etat', data: 'Contenu', loading: 'Chargement', viewport: 'Ecran', desktop: 'Bureau', tablet: 'Tablette', mobile: 'Mobile' });
  const localized = renderDesignDocument(design);
  assert.match(localized, /<option value="loading" selected>Chargement</);
  assert.match(localized, /Ecran<select data-set="viewport">/);
  assert.doesNotMatch(localized, /undefined|<option value="error"/);
});
