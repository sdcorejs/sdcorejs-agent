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

test('the advisor prefers structural alternatives, honours audience and domain samples, and warns about phones', () => {
  const structural = (r) => new Set(r.options.map((o) => `${o.design.template.id}/${o.design.template.variant}`)).size;
  for (const intent of [
    { profile: 'ops', jobs: ['approve-requests'], domain: 'erp', density: 'compact' },
    { profile: 'ops', jobs: ['schedule-work'], domain: 'hrm', tone: 'calm' },
  ]) {
    const r = recommendDesignOptions(intent);
    assert.ok(structural(r) >= 2, `${intent.jobs[0]}: at least two options differ by template or arrangement`);
    for (const o of r.options.filter((x) => x.label.includes('(same layout, other look)'))) assert.match(o.tradeoff, /^Same layout as option-\d/);
  }
  const exec = recommendDesignOptions({ profile: 'dashboard', jobs: ['monitor-kpis'], domain: 'sales', audience: 'executives reviewing monthly' });
  const execBest = exec.options.find((o) => o.id === exec.recommendation.option_id);
  assert.equal(execBest.design.template.id, 'dash-executive', 'executives get the briefing layout');
  assert.match(exec.recommendation.reason, /suited to executives reviewing monthly/);
  const queue = recommendDesignOptions({ profile: 'ops', jobs: ['process-queue'], domain: 'crm' });
  const queueBest = queue.options.find((o) => o.id === queue.recommendation.option_id);
  assert.equal(queueBest.design.template.id, 'op-work-queue', 'a template with sample content in the brief domain wins the tie');
  for (const o of queue.options) {
    const claimsCrm = o.id === queue.recommendation.option_id && /with crm sample content/.test(queue.recommendation.reason);
    if (claimsCrm) assert.match(o.summary, /pack-crm/);
  }
  assert.doesNotMatch(JSON.stringify(queue), / a inbox| a ops| a [aeiou]\w* layout/, 'article agrees with the next word');
  const phone = recommendDesignOptions({ profile: 'ops', jobs: ['manage-access'], domain: 'hrm', audience: 'store managers on phones', constraints: ['mobile-first'] });
  for (const o of phone.options.filter((x) => x.design.template.id === 'op-permissions')) assert.ok(o.cons.some((c) => /phones/.test(c)), 'a wide layout carries a phone warning');
  const thin = recommendDesignOptions({ profile: 'ops' });
  const jobs = thin.questions.find((q) => q.id === 'jobs').options;
  assert.ok(!jobs.includes('capture-leads') && jobs.includes('approve-requests'), 'the job question lists only ops jobs');
  const work = recommendDesignOptions({ profile: 'web', jobs: ['show-work'], tone: 'editorial' });
  assert.doesNotMatch(JSON.stringify(work.options.filter((o) => o.design.template.id === 'web-page-portfolio')), /comparing products/, 'a portfolio is not described as shopping');
  assert.throws(() => recommendDesignOptions({ profile: 'ops', jobs: ['process-queue'], constraints: 'mobile' }), /constraints/);
  const scoreOf = (r, id) => r.options.find((o) => o.design.template.id === id && !o.label.includes('other look')).score;
  assert.ok(scoreOf(queue, 'op-work-queue') > scoreOf(queue, 'op-approval-inbox'), 'domain sample content outscores a declared domain alone');
  assert.match(recommendDesignOptions({ profile: 'ops', jobs: ['approve-requests'], domain: 'erp' }).recommendation.reason, / on an inbox layout\.$/);
  assert.doesNotMatch(recommendDesignOptions({ profile: 'web', jobs: ['sell-products'], domain: 'inventory' }).recommendation.reason, /inventory/, 'no claim of domain content the sample lacks');
  const plans = recommendDesignOptions({ profile: 'web', jobs: ['compare-plans'], domain: 'sales' });
  assert.equal(plans.options.find((o) => o.id === plans.recommendation.option_id).design.template.id, 'web-page-saas', 'equal scores keep catalog order, not alphabetical order');
});

test('re-review: ties are reported as ties, brief words and a single action steer the pick', () => {
  const event = recommendDesignOptions({ profile: 'web', jobs: ['convert-visitors'], tone: 'bold', constraints: ['single ticket CTA'] }, opts);
  const rec = event.options.find((o) => o.id === event.recommendation.option_id);
  assert.equal(rec.design.template.id, 'web-page-campaign', 'an event brief with one ticket action gets the event page');
  assert.ok(rec.pros.includes("Matches the brief's event focus") && rec.pros.includes('Keeps the page to one call to action'));
  assert.ok(event.options.every((o) => o === rec || o.score < rec.score), 'naming the event outranks the other single-action page, not a catalog-order tie');
  assert.match(event.recommendation.reason, /^Best fit for /);
  const plans = recommendDesignOptions({ profile: 'web', jobs: ['compare-plans'], domain: 'sales' }, opts);
  const best = plans.options.find((o) => o.id === plans.recommendation.option_id);
  const tied = plans.options.filter((o) => o !== best && o.score === best.score);
  assert.ok(tied.length > 0, 'this brief has a tie to report');
  assert.match(plans.recommendation.reason, /^Fit for /, 'a tie is not called best fit');
  assert.match(plans.recommendation.reason, new RegExp(`ties with ${tied.map((o) => o.id).join(' and ')} on fit; it is listed first because it comes first in the catalog\\.$`));
  const clear = recommendDesignOptions({ profile: 'ops', jobs: ['approve-requests'], domain: 'erp' }, opts);
  assert.match(clear.recommendation.reason, /^Best fit for /);
  assert.doesNotMatch(clear.recommendation.reason, /ties with/);
});

test('re-review: variant options describe their own arrangement and what they add or leave out', () => {
  const settings = recommendDesignOptions({ profile: 'ops', jobs: ['configure-preferences'], domain: 'erp' }, opts);
  const role = settings.options.find((o) => o.design.template.id === 'op-permissions' && o.design.template.variant === 'role');
  assert.ok(role, 'the role editor is offered for a settings brief');
  {
    assert.ok(role.pros.includes('One role with its permissions and members together'));
    assert.ok(!role.pros.includes('Compact cross-tab of two dimensions'), 'the role editor is not described as the matrix');
  }
  const calendar = recommendDesignOptions({ profile: 'ops', jobs: ['schedule-work'], domain: 'hrm', tone: 'calm' }, opts);
  const variants = calendar.options.filter((o) => o.design.template.id === 'op-calendar');
  assert.ok(variants.length >= 2);
  const signatures = new Set(variants.map((o) => JSON.stringify([o.pros, o.cons, o.best_when])));
  assert.equal(signatures.size, variants.length, 'each arrangement has its own pros, cons and best_when');
  const alternate = variants.find((o) => o.tradeoff.startsWith('Same template as'));
  assert.ok(alternate.pros.some((p) => /compared with option-\d$/.test(p)) || alternate.cons.some((c) => /shown in option-\d$/.test(c)), 'an alternate names its difference');
});

test('re-review: a domain brief never offers an earlier pattern with generic sample content', () => {
  for (const intent of [
    { profile: 'ops', jobs: ['configure-preferences'], domain: 'erp' },
    { profile: 'ops', jobs: ['manage-access'], domain: 'hrm' },
    { profile: 'ops', jobs: ['browse-records'], domain: 'crm' },
    { profile: 'ops', jobs: ['edit-record'], domain: 'erp' },
    { profile: 'dashboard', jobs: ['monitor-kpis'], domain: 'inventory' },
  ]) {
    const result = recommendDesignOptions(intent, opts);
    assert.equal(result.status, 'options');
    for (const o of result.options) {
      assert.ok(!template(o.design.template.id).legacy_pattern, `${intent.jobs}: ${o.id} is a current template`);
      assert.doesNotMatch(o.summary, /legacy defaults/);
    }
  }
  const docs = recommendDesignOptions({ profile: 'web', jobs: ['read-documentation'] }, opts);
  assert.equal(docs.status, 'options');
  assert.ok(docs.options.every((o) => template(o.design.template.id).legacy_pattern), 'with no current template for the job, the earlier pattern still answers');
});

test('recommendations keep the sample copy, including state actions', () => {
  let labelled = 0;
  for (const [, intent] of BRIEFS) {
    for (const { design } of recommendDesignOptions(intent, opts).options) {
      const match = packs.flatMap(p => p.screens).find(s => s.template === design.template.id &&
        s.variant === design.template.variant && JSON.stringify(s.content) === JSON.stringify(design.content));
      if (!match?.labels) continue;
      labelled++;
      assert.deepEqual(design.labels, match.labels);
    }
  }
  assert.ok(labelled > 0);
});
