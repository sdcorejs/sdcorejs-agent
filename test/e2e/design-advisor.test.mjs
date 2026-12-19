import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadCatalogV2, loadContentPacks, loadThemeV2, validateDesign } from '../../_refs/design/visual-library/library.mjs';
import { themeDistance, checkThemeContrast } from '../../_refs/design/visual-library/tokens.mjs';
import { recommendDesignOptions, toComparisonScreen } from '../../_refs/design/visual-library/advisor.mjs';
import { renderDesignDocument } from '../../_refs/design/visual-library/render-template.mjs';
import { validateVisualScreen } from '../../_refs/adlc/visual-companion/screen.mjs';

const catalog = loadCatalogV2();
const packs = loadContentPacks({ catalog });
const opts = { catalog, packs };
const template = (id) => catalog.templates.find((t) => t.id === id);
const themeOf = (design) => (design.theme.id ? loadThemeV2(design.theme.id, { catalog }) : design.theme.inline);

// Twelve briefs across the three profiles; `expect` lists templates acceptable as the recommendation.
const BRIEFS = [
  ['CRM approvals inbox', { profile: 'ops', jobs: ['approve-requests'], domain: 'crm' }, ['op-approval-inbox']],
  ['ERP purchase workflow', { profile: 'ops', jobs: ['follow-workflow', 'inspect-record'], domain: 'erp' }, ['op-workflow']],
  ['HRM leave scheduling', { profile: 'ops', jobs: ['schedule-work'], domain: 'hrm', tone: 'calm' }, ['op-calendar']],
  ['Inventory pick queue', { profile: 'ops', jobs: ['process-queue', 'inspect-record'], domain: 'inventory', density: 'compact' }, ['op-work-queue', 'op-split']],
  ['Sales task board', { profile: 'ops', jobs: ['plan-board', 'track-work'], domain: 'sales' }, ['op-kanban']],
  ['Access administration', { profile: 'ops', jobs: ['manage-access'], domain: 'erp', tone: 'accessible' }, ['op-permissions']],
  ['Executive overview', { profile: 'dashboard', jobs: ['monitor-kpis', 'monitor-overview'], domain: 'erp' }, ['dash-executive']],
  ['Sales performance', { profile: 'dashboard', jobs: ['monitor-kpis', 'analyze-trends', 'track-work'], domain: 'sales' }, ['dash-sales']],
  ['Warehouse monitor', { profile: 'dashboard', jobs: ['monitor-overview', 'investigate-anomalies'], domain: 'inventory', tone: 'dark' }, ['dash-inventory', 'dash-operations']],
  ['SaaS launch page', { profile: 'web', jobs: ['convert-visitors', 'promote-product'], tone: 'modern' }, ['web-page-saas', 'web-page-product', 'web-page-campaign']],
  ['Lead capture', { profile: 'web', jobs: ['capture-leads'], domain: 'sales' }, ['web-page-lead-gen', 'web-page-service']],
  ['Agency portfolio', { profile: 'web', jobs: ['show-work', 'present-work'], tone: 'editorial' }, ['web-page-agency', 'web-page-portfolio']],
  ['Branded commerce', { profile: 'web', jobs: ['sell-products', 'browse-catalog'], domain: 'sales', brand: { primary: '#c2410c' } }, ['web-page-ecommerce']],
];

for (const [name, intent, expected] of BRIEFS) {
  test(`advisor brief: ${name}`, () => {
    const before = structuredClone(intent);
    const result = recommendDesignOptions(intent, opts);
    assert.deepEqual(intent, before, 'the brief is not mutated');
    assert.equal(result.status, 'options');
    assert.ok(result.options.length >= 2 && result.options.length <= 3);
    assert.deepEqual(result.options.map((o) => o.id), result.options.map((_, i) => `option-${i + 1}`));
    for (const option of result.options) {
      for (const key of ['label', 'summary', 'best_when', 'tradeoff']) assert.ok(typeof option[key] === 'string' && option[key].length > 0, `${option.id} ${key}`);
      assert.ok(option.pros.length >= 1 && option.cons.length >= 1);
      assert.deepEqual(validateDesign(option.design, { catalog }), [], `${option.id} design is valid`);
      assert.equal(template(option.design.template.id).profile, intent.profile);
      assert.equal(checkThemeContrast(themeOf(option.design)).ok, true);
      assert.match(renderDesignDocument(option.design, { catalog }), /^<!doctype html>/);
    }
    for (let i = 0; i < result.options.length; i += 1) {
      for (let j = i + 1; j < result.options.length; j += 1) {
        const a = result.options[i].design;
        const b = result.options[j].design;
        const familyDiffers = template(a.template.id).layout_family !== template(b.template.id).layout_family;
        assert.ok(familyDiffers || themeDistance(themeOf(a), themeOf(b)) >= 4, `${name}: options ${i + 1} and ${j + 1} are distinct`);
      }
    }
    const recommended = result.options.find((o) => o.id === result.recommendation.option_id);
    assert.ok(recommended, 'the recommendation names an option');
    assert.ok(expected.includes(recommended.design.template.id), `${name}: recommended ${recommended.design.template.id}`);
    assert.ok(result.recommendation.reason.length > 0);
    assert.deepEqual(recommendDesignOptions(structuredClone(intent), opts), result, 'deterministic');
  });
}

test('tone and density pick the theme direction', () => {
  const dark = recommendDesignOptions({ profile: 'dashboard', jobs: ['monitor-overview'], tone: 'dark' }, opts);
  assert.equal(dark.options[0].design.theme.id, 'dark');
  assert.equal(dark.options[0].design.mode, 'dark');
  const dense = recommendDesignOptions({ profile: 'ops', jobs: ['browse-records'], density: 'compact' }, opts);
  assert.equal(dense.options[0].design.theme.id, 'data-dense');
});

test('a brand colour derives an inline theme and reports its adjustments', () => {
  const result = recommendDesignOptions({ profile: 'web', jobs: ['convert-visitors'], brand: { primary: '#fde047' } }, opts);
  const inline = result.options[0].design.theme.inline;
  assert.ok(inline, 'the first option carries the derived theme inline');
  assert.equal(checkThemeContrast(inline).ok, true);
  assert.ok(Array.isArray(result.brand_adjustments) && result.brand_adjustments.length > 0, 'a pale yellow needs contrast repair');
});

test('missing profile or jobs asks clarification questions instead of guessing', () => {
  const none = recommendDesignOptions({}, opts);
  assert.equal(none.status, 'needs-clarification');
  assert.deepEqual(none.questions.map((q) => q.id), ['profile', 'jobs']);
  const jobs = recommendDesignOptions({ profile: 'web' }, opts);
  assert.deepEqual(jobs.questions.map((q) => q.id), ['jobs']);
  const unsupported = recommendDesignOptions({ profile: 'web', jobs: ['audit-changes'] }, opts);
  assert.equal(unsupported.status, 'needs-clarification');
  assert.ok(unsupported.questions[0].options.length > 0);
});

test('unknown vocabulary and malformed briefs fail closed', () => {
  for (const intent of [null, [], { profile: 'kiosk', jobs: ['browse-records'] }, { profile: 'ops', jobs: ['fly'] }, { profile: 'ops', jobs: ['browse-records'], domain: 'banking' },
    { profile: 'ops', jobs: ['browse-records'], tone: 'loud' }, { profile: 'ops', jobs: ['browse-records'], density: 'tiny' }, { profile: 'ops', jobs: 'browse-records' }, { profile: 'ops', jobs: ['browse-records'], extra: true }]) {
    assert.throws(() => recommendDesignOptions(intent, opts), TypeError, JSON.stringify(intent));
  }
  assert.throws(() => recommendDesignOptions({ profile: 'ops', jobs: ['browse-records'] }, { ...opts, limit: 5 }), TypeError);
});

test('the comparison screen is a valid screen v2 with live design previews', () => {
  const result = recommendDesignOptions({ profile: 'dashboard', jobs: ['monitor-kpis'], domain: 'sales' }, opts);
  const screen = toComparisonScreen(result);
  assert.deepEqual(validateVisualScreen(screen), []);
  assert.equal(screen.schema_version, 2);
  assert.equal(screen.recommendation, result.recommendation.option_id);
  for (const option of screen.options) {
    assert.equal(option.preview.kind, 'design');
    assert.ok(option.pros.length && option.cons.length && option.distinctness.length);
  }
  assert.throws(() => toComparisonScreen({ status: 'needs-clarification', questions: [] }), TypeError);
});

test('the advisor makes no model or network call and never approves (B-004, B-005)', () => {
  const src = readFileSync(new URL('../../_refs/design/visual-library/advisor.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /fetch\(|https?:\/\/|child_process|process\.env|Date\.now|Math\.random|approv(?:ed|al)_(?:source|hash)/);
});
