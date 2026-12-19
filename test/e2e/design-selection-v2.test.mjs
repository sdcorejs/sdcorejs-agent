import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { loadCatalogV2, loadContentPacks } from '../../_refs/design/visual-library/library.mjs';
import { recommendDesignOptions, toComparisonScreen } from '../../_refs/design/visual-library/advisor.mjs';
import { designForScreen, renderDesignDocument } from '../../_refs/design/visual-library/render-template.mjs';
import { buildHandoffPackage, stableJson } from '../../_refs/design/visual-library/handoff-package.mjs';
import { createVisualSelection, visualScreenDigest } from '../../_refs/design/visual-library/selection.mjs';
import { renderStaticVisualScreen } from '../../_refs/adlc/static-visual-composer.mjs';
import { createExampleScreen } from '../../_refs/design/visual-library/compose-preview.mjs';
import { renderLiveDocument } from '../../_refs/adlc/visual-companion/live-document.mjs';
import { renderMarkdownFallback, screenDesignStyles } from '../../_refs/adlc/visual-companion/renderer.mjs';
import { validateVisualScreen } from '../../_refs/adlc/visual-companion/screen.mjs';

const catalog = loadCatalogV2();
const packs = loadContentPacks({ catalog });
const sha = (text) => createHash('sha256').update(text).digest('hex');
const respond = (screen, ids, feedback = '') => ({ screen_id: screen.screen_id, screen_digest: visualScreenDigest(screen), selected_option_ids: ids, feedback });
const comparison = () => toComparisonScreen(recommendDesignOptions({ profile: 'ops', jobs: ['approve-requests'], domain: 'erp' }, { catalog, packs }));

test('a design preview yields a design entry bound to the rendered document and design.json', () => {
  const screen = comparison();
  const selection = createVisualSelection({ screen, response: respond(screen, ['option-2'], 'Prefer this density') });
  assert.equal(selection.authority, 'design-feedback-only');
  assert.equal(selection.options.length, 1);
  const [entry] = selection.options;
  const { design } = screen.options.find((o) => o.id === 'option-2').preview;
  assert.deepEqual(Object.keys(entry).sort(), ['design_sha256', 'editable_preview_sha256', 'kind', 'library_revision', 'option_id', 'template_id', 'theme_id', 'variant']);
  assert.equal(entry.kind, 'design');
  assert.equal(entry.template_id, design.template.id);
  assert.equal(entry.variant, design.template.variant);
  assert.equal(entry.theme_id, design.theme.id);
  assert.equal(entry.library_revision, design.library_revision);
  assert.equal(entry.editable_preview_sha256, sha(renderDesignDocument(design)));
  const pkg = buildHandoffPackage(design, { catalog });
  assert.equal(entry.editable_preview_sha256, pkg.editable_preview_sha256, 'the selection and the handoff preview hash agree');
  assert.equal(`sha256:v1:${entry.design_sha256}`, pkg.sha256['design.json'], 'design_sha256 is the hash of design.json');
  assert.equal(entry.design_sha256, sha(stableJson(design)));
});

test('a legacy template behind a design preview still yields a design entry (single hash path)', () => {
  // Pack screens are block-rendered; an inline screen on a legacy template keeps this path covered.
  const legacy = { id: 'legacy-list', pack: 'pack-crm', template: 'op-list', variant: 'standard', content: { pattern: {} } };
  assert.ok(catalog.templates.find((t) => t.id === legacy.template)?.legacy_pattern, 'op-list is still a legacy template');
  const base = comparison();
  const design = designForScreen(legacy, { catalog });
  const screen = { ...base, options: base.options.map((o, i) => (i === 0 ? { ...o, preview: { kind: 'design', design } } : o)) };
  assert.deepEqual(validateVisualScreen(screen), []);
  const [entry] = createVisualSelection({ screen, response: respond(screen, [screen.options[0].id]) }).options;
  assert.equal(entry.kind, 'design');
  assert.equal(entry.editable_preview_sha256, sha(renderDesignDocument(design)));
});

test('stale digests, unknown options and multiple picks on a single-select screen are refused', () => {
  const screen = comparison();
  assert.throws(() => createVisualSelection({ screen, response: { ...respond(screen, ['option-1']), screen_digest: 'sha256:' + '0'.repeat(64) } }), /Stale/);
  assert.throws(() => createVisualSelection({ screen, response: respond(screen, ['option-9']) }), /Invalid selected option/);
  assert.throws(() => createVisualSelection({ screen, response: respond(screen, ['option-1', 'option-2']) }), /Invalid selected option/);
});

test('the static companion embeds each design option as a scoped, script-free fragment', () => {
  const screen = comparison();
  const html = renderStaticVisualScreen(screen);
  const scripts = html.match(/<script\b/g) ?? [];
  assert.equal(scripts.length, 1, 'no extra script for design options');
  const csp = html.match(/script-src 'sha256-([^']+)'/g) ?? [];
  assert.equal(csp.length, 1, 'no extra script hash');
  screen.options.forEach((option, index) => {
    const scope = `vc-option-${index + 1}`;
    assert.match(html, new RegExp(`<figure class="vc-preview" data-preview-kind="design" data-vc-option="${scope}"><style>\\[data-vc-option="${scope}"\\] \\.pp-frame\\{`));
    assert.match(html, new RegExp(`data-template="${option.preview.design.template.id}"`));
  });
  assert.equal(html.split('.pp-frame{').length - 1 >= 1, true);
  const shared = screenDesignStyles(screen);
  assert.ok(shared.length > 0);
  assert.equal(html.split(shared).length - 1, 1, 'shared template styles are inlined once');
  assert.doesNotMatch(html, /data-theme-switch|pp-doc-controls/, 'no theme switcher inside the companion');
  // A design fragment carries its own controls, so it must sit outside the option button.
  for (const button of html.match(/<button type="button" class="vc-option"[\s\S]*?<\/button>/g)) {
    assert.doesNotMatch(button, /class="pp-frame"/);
  }
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'element ids stay unique across options');
});

test('the live companion and the markdown fallback describe design options', () => {
  const screen = comparison();
  const live = renderLiveDocument(screen, { sessionId: 'session-1', screenRevision: 1 });
  assert.match(live, /data-preview-kind="design" data-vc-option="vc-option-1"/);
  assert.equal(live.split(screenDesignStyles(screen)).length - 1, 1);
  const markdown = renderMarkdownFallback(screen);
  for (const option of screen.options) assert.ok(markdown.includes(`${option.preview.design.template.id}/${option.preview.design.template.variant}: theme ${option.preview.design.theme.id}`));
});

test('pattern selections keep their original entry shape', () => {
  const screen = createExampleScreen('record-groups', { content: { sections: [{ title: 'Overview', body: 'Account summary' }, { title: 'History', body: 'Recent changes' }] } });
  const [entry] = createVisualSelection({ screen, response: respond(screen, [screen.options[0].id]) }).options;
  assert.deepEqual(Object.keys(entry).sort(), ['editable_preview_sha256', 'library_revision', 'option_id', 'pattern_id', 'theme_id', 'token_refs', 'variant']);
  assert.equal(entry.kind, undefined);
});
