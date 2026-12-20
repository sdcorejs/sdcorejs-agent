import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import * as review from '../../_refs/shared/design-review.mjs';
import * as craft from '../../_refs/shared/visual-craft.mjs';
import { evaluateReviewContract, validateFindingV2 } from '../../_refs/shared/review-contract.mjs';
import { BASE_STATES, MODIFIER_STATES } from '../../_refs/design/visual-library/library.mjs';
import * as tokens from '../../_refs/design/visual-library/tokens.mjs';

const {
  DESIGN_REVIEW_DIMENSIONS, DESIGN_REVIEW_PROFILES, DESIGN_REVIEW_VERDICTS, DESIGN_REVIEW_VIEWPORTS,
  DESIGN_REVIEW_STATES, DESIGN_REVIEW_DIMENSION_STATUSES, DESIGN_REVIEW_FINDING_STATUSES, DESIGN_REVIEW_TARGET_KINDS,
  DESIGN_REVIEW_TEXT_LIMITS, DESIGN_REVIEW_CAPTURE_SHA256, isDesignReviewText, isObjectiveFinding, parseDesignReviewTarget,
  scoreDesignReview,
} = review;
const {
  CRAFT_SCALE_FALLBACK, CRAFT_SURFACE_PROFILES, CRAFT_TROPES, CRAFT_CAPTURE_VIEWPORTS, CRAFT_CAPTURE_SHA256, scoreCraft,
  scoreCraftEvidence,
} = craft;

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (relative) => readFile(path.join(root, relative), 'utf8');
const flatten = (text) => text.replace(/\s+/g, ' ');
const RUBRIC = '_refs/shared/review-design-rubric.md';
const SHA = 'c'.repeat(64);
/** "desktop 1440, tablet 768 or mobile 390", built from a viewport map. */
const viewportText = (viewports) => Object.entries(viewports).map(([name, width]) => `${name} ${width}`)
  .join(', ').replace(/, ([^,]*)$/, ' or $1');

function deepFrozen(value, label) {
  assert.ok(Object.isFrozen(value), `${label} is frozen`);
  for (const [key, child] of Object.entries(value)) {
    if (child && typeof child === 'object') deepFrozen(child, `${label}.${key}`);
  }
}

// ---------------------------------------------------------------------------
// PC-007 rubric constants and scoreDesignReview
// ---------------------------------------------------------------------------

const NINE = ['task', 'hierarchy', 'consistency', 'dataviz-ia', 'accessibility', 'responsive', 'interaction',
  'conversion', 'feasibility'];
const without = (id) => NINE.filter((dimension) => dimension !== id);

test('the rubric names the nine dimensions and the frozen surface profiles of PC-007', () => {
  assert.deepEqual(DESIGN_REVIEW_DIMENSIONS, NINE);
  assert.deepEqual(Object.keys(DESIGN_REVIEW_PROFILES), ['ops', 'dashboard', 'web']);
  assert.deepEqual(DESIGN_REVIEW_PROFILES.ops, { required: without('conversion'), not_applicable: ['conversion'], with_charts: [] });
  assert.deepEqual(DESIGN_REVIEW_PROFILES.dashboard, DESIGN_REVIEW_PROFILES.ops);
  assert.deepEqual(DESIGN_REVIEW_PROFILES.web,
    { required: without('dataviz-ia'), not_applicable: ['dataviz-ia'], with_charts: ['dataviz-ia'] });
  for (const profile of Object.values(DESIGN_REVIEW_PROFILES)) assert.equal(profile.required.length, 8);
  assert.deepEqual(DESIGN_REVIEW_VERDICTS, ['not-verified', 'rework', 'polish', 'pass'], 'verdict precedence order');
  assert.deepEqual(DESIGN_REVIEW_VIEWPORTS, { desktop: 1440, tablet: 768, mobile: 390 });
  assert.deepEqual(DESIGN_REVIEW_DIMENSION_STATUSES, ['verified', 'not-run']);
  assert.deepEqual(DESIGN_REVIEW_FINDING_STATUSES, ['verified', 'unverified', 'not-run']);
  assert.deepEqual(DESIGN_REVIEW_TARGET_KINDS, ['block', 'region', 'selector', 'frame']);
  assert.deepEqual(DESIGN_REVIEW_STATES, { base: [...BASE_STATES], modifiers: [...MODIFIER_STATES] },
    'state ids mirror the frozen PC-011 ids');
  assert.deepEqual(DESIGN_REVIEW_TEXT_LIMITS, { identifier: 200, reference: 500 });
  for (const [name, value] of Object.entries({ DESIGN_REVIEW_DIMENSIONS, DESIGN_REVIEW_PROFILES, DESIGN_REVIEW_VERDICTS,
    DESIGN_REVIEW_VIEWPORTS, DESIGN_REVIEW_STATES, DESIGN_REVIEW_DIMENSION_STATUSES, DESIGN_REVIEW_FINDING_STATUSES,
    DESIGN_REVIEW_TARGET_KINDS, DESIGN_REVIEW_TEXT_LIMITS })) {
    deepFrozen(value, name);
  }
});

test('the capture hash pattern is one definition in both leaf modules', () => {
  // visual-craft.mjs keeps no imports, so it holds an equal copy rather than importing it.
  for (const pattern of [DESIGN_REVIEW_CAPTURE_SHA256, CRAFT_CAPTURE_SHA256]) {
    assert.ok(pattern instanceof RegExp);
    assert.ok(Object.isFrozen(pattern));
  }
  assert.equal(CRAFT_CAPTURE_SHA256.source, DESIGN_REVIEW_CAPTURE_SHA256.source);
  assert.equal(CRAFT_CAPTURE_SHA256.flags, DESIGN_REVIEW_CAPTURE_SHA256.flags);
  for (const value of [SHA, '0123456789abcdef'.repeat(4)]) {
    assert.ok(DESIGN_REVIEW_CAPTURE_SHA256.test(value) && CRAFT_CAPTURE_SHA256.test(value), value);
  }
  for (const value of ['C'.repeat(64), 'c'.repeat(63), 'c'.repeat(65), 'g'.repeat(64), ` ${SHA}`]) {
    assert.equal(DESIGN_REVIEW_CAPTURE_SHA256.test(value), false, value);
    assert.equal(CRAFT_CAPTURE_SHA256.test(value), false, value);
  }
});

test('isDesignReviewText bounds length and rejects control characters and line separators', () => {
  const { identifier, reference } = DESIGN_REVIEW_TEXT_LIMITS;
  assert.ok(isDesignReviewText('DR-SALES-3', identifier));
  assert.ok(isDesignReviewText('D'.repeat(identifier), identifier));
  assert.ok(isDesignReviewText('r'.repeat(reference), reference));
  assert.ok(isDesignReviewText('Caf\u00e9 menu', identifier), 'printable non-ASCII text is allowed');
  for (const value of [undefined, null, 7, ['DR-1'], '', '   ', 'D'.repeat(identifier + 1), 'DR\n1', 'DR\t1', 'DR\u007f1',
    'DR\u00851', 'DR\u009f1', 'DR\u20281', 'DR\u20291']) {
    assert.equal(isDesignReviewText(value, identifier), false, JSON.stringify(value));
  }
});

const verified = (score, extra = {}) => ({ score, status: 'verified', evidence_refs: ['capture:orders-1440-data'], ...extra });
const notRun = (extra = {}) => ({ score: null, status: 'not-run', evidence_refs: [],
  reason: 'No browser was available for this capture.', ...extra });
function dims(profile, overrides = {}) {
  const result = {};
  for (const id of DESIGN_REVIEW_PROFILES[profile].required) result[id] = verified(2);
  for (const [id, value] of Object.entries(overrides)) {
    if (value === undefined) delete result[id];
    else result[id] = value;
  }
  return result;
}

test('scoreDesignReview applies not-verified > rework > polish > pass', () => {
  const rows = [
    ['all required verified at 2', {}, 'pass', 16, []],
    ['one dimension at 1', { hierarchy: verified(1) }, 'polish', 15, []],
    ['two dimensions at 1', { hierarchy: verified(1), task: verified(1) }, 'polish', 14, []],
    ['one dimension at 0', { responsive: verified(0) }, 'rework', 14, []],
    ['a 0 beats a 1', { responsive: verified(0), task: verified(1) }, 'rework', 13, []],
    ['NOT RUN beats a 0', { responsive: verified(0), accessibility: notRun() }, 'not-verified', 12, ['accessibility']],
    ['NOT RUN beats a 1', { task: verified(1), interaction: notRun() }, 'not-verified', 13, ['interaction']],
    ['NOT RUN alone', { feasibility: notRun() }, 'not-verified', 14, ['feasibility']],
    ['absent counts as NOT RUN', { consistency: undefined }, 'not-verified', 14, ['consistency']],
  ];
  for (const [label, overrides, verdict, total, missing] of rows) {
    const result = scoreDesignReview({ profile: 'ops', dimensions: dims('ops', overrides) });
    assert.equal(result.verdict, verdict, label);
    assert.equal(result.objective_total, total, label);
    assert.equal(result.max_total, 16, label);
    assert.deepEqual(result.missing, missing, label);
    assert.deepEqual(result.applicable, without('conversion'), label);
  }
  const zeros = scoreDesignReview({ profile: 'dashboard', dimensions: dims('dashboard', { task: verified(0), responsive: verified(0) }) });
  assert.deepEqual(zeros.zero, ['task', 'responsive'], 'zero lists rework dimensions in rubric order');
  const all = scoreDesignReview({ profile: 'web', dimensions: Object.fromEntries(without('dataviz-ia').map((id) => [id, notRun()])) });
  assert.equal(all.verdict, 'not-verified');
  assert.equal(all.objective_total, 0);
  assert.deepEqual(all.missing, without('dataviz-ia'));
});

test('a required dimension marked NOT RUN never yields pass (INV-006)', () => {
  for (const profile of Object.keys(DESIGN_REVIEW_PROFILES)) {
    for (const id of DESIGN_REVIEW_PROFILES[profile].required) {
      const result = scoreDesignReview({ profile, dimensions: dims(profile, { [id]: notRun() }) });
      assert.equal(result.verdict, 'not-verified', `${profile} ${id}`);
      assert.deepEqual(result.missing, [id]);
    }
  }
});

test('aesthetic notes never change the verdict', () => {
  const notes = { aesthetic_notes: ['A warmer accent would suit the brand voice.'] };
  for (const overrides of [{}, { task: verified(1) }, { task: verified(0) }, { task: notRun() }]) {
    const plain = scoreDesignReview({ profile: 'ops', dimensions: dims('ops', overrides) });
    const noted = {};
    for (const [id, value] of Object.entries(dims('ops', overrides))) noted[id] = { ...value, ...notes };
    const withNotes = scoreDesignReview({ profile: 'ops', dimensions: noted });
    assert.equal(withNotes.verdict, plain.verdict);
    assert.equal(withNotes.objective_total, plain.objective_total);
    assert.deepEqual(withNotes.missing, plain.missing);
    assert.equal(withNotes.aesthetic.length, Object.keys(noted).length);
    assert.deepEqual(plain.aesthetic, []);
  }
  const result = scoreDesignReview({ profile: 'ops', dimensions: dims('ops', {
    hierarchy: verified(2, { aesthetic_notes: ['Title weight could be lighter.', 'Section gap feels tight.'] }),
    task: verified(2, { aesthetic_notes: ['Column order is a matter of taste here.'] }),
  }) });
  assert.equal(result.verdict, 'pass');
  assert.deepEqual(result.aesthetic, [
    { dimension: 'task', note: 'Column order is a matter of taste here.' },
    { dimension: 'hierarchy', note: 'Title weight could be lighter.' },
    { dimension: 'hierarchy', note: 'Section gap feels tight.' },
  ]);
});

test('profiles decide applicability: conversion is ignored on ops, dataviz-ia applies on web only with has_charts', () => {
  const ops = scoreDesignReview({ profile: 'ops', dimensions: dims('ops', { conversion: verified(0) }) });
  assert.equal(ops.verdict, 'pass', 'a not-applicable dimension never changes the verdict');
  assert.deepEqual(ops.not_applicable, ['conversion']);
  const web = scoreDesignReview({ profile: 'web', dimensions: dims('web') });
  assert.equal(web.verdict, 'pass');
  assert.deepEqual(web.not_applicable, ['dataviz-ia']);
  assert.equal(web.max_total, 16);
  const charts = scoreDesignReview({ profile: 'web', has_charts: true, dimensions: dims('web') });
  assert.equal(charts.verdict, 'not-verified');
  assert.deepEqual(charts.missing, ['dataviz-ia']);
  assert.equal(charts.max_total, 18);
  assert.deepEqual(charts.applicable, NINE);
});

test('on web without has_charts a supplied dataviz-ia result is validated and ignored', () => {
  for (const hasCharts of [undefined, false]) {
    for (const [label, chart, overrides, verdict] of [
      ['not-run, all others 2', notRun(), {}, 'pass'],
      ['not-run, one other at 1', notRun(), { task: verified(1) }, 'polish'],
      ['not-run, one other at 0', notRun(), { responsive: verified(0) }, 'rework'],
      ['scored 0, all others 2', verified(0), {}, 'pass'],
      ['scored 1, all others 2', verified(1), {}, 'pass'],
    ]) {
      const input = { profile: 'web', dimensions: dims('web', { ...overrides, 'dataviz-ia': chart }) };
      if (hasCharts !== undefined) input.has_charts = hasCharts;
      const result = scoreDesignReview(input);
      const others = scoreDesignReview({ profile: 'web', dimensions: dims('web', overrides) });
      assert.equal(result.verdict, verdict, `${label}, has_charts ${hasCharts}`);
      assert.deepEqual(result, others, `${label}: the verdict comes from the other eight dimensions`);
      assert.deepEqual(result.not_applicable, ['dataviz-ia']);
      assert.deepEqual(result.missing, []);
    }
    const malformed = { profile: 'web', dimensions: dims('web', { 'dataviz-ia': verified(3) }) };
    if (hasCharts !== undefined) malformed.has_charts = hasCharts;
    assert.throws(() => scoreDesignReview(malformed), TypeError, 'an ignored result is still validated');
  }
  const required = scoreDesignReview({ profile: 'web', has_charts: true, dimensions: dims('web', { 'dataviz-ia': notRun() }) });
  assert.equal(required.verdict, 'not-verified', 'with charts, NOT RUN dataviz-ia blocks a pass');
  assert.deepEqual(required.missing, ['dataviz-ia']);
  const scored = scoreDesignReview({ profile: 'web', has_charts: true, dimensions: dims('web', { 'dataviz-ia': verified(0) }) });
  assert.equal(scored.verdict, 'rework');
});

test('scoreDesignReview is deterministic, order independent and does not mutate input', () => {
  const input = { profile: 'dashboard', dimensions: dims('dashboard', { task: verified(1), responsive: notRun() }) };
  const frozen = structuredClone(input);
  deepFreezeInput(frozen);
  const first = scoreDesignReview(frozen);
  assert.deepEqual(scoreDesignReview(frozen), first);
  const reversed = { profile: 'dashboard', dimensions: Object.fromEntries(Object.entries(input.dimensions).reverse()) };
  assert.deepEqual(scoreDesignReview(reversed), first);
  assert.deepEqual(JSON.parse(JSON.stringify(first)), first, 'plain JSON output');
});

function deepFreezeInput(value) {
  if (value && typeof value === 'object') {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreezeInput(child);
  }
}

test('scoreDesignReview rejects malformed input with TypeError', () => {
  const ok = dims('ops');
  const bad = [
    null,
    'ops',
    {},
    { profile: 'landing', dimensions: ok },
    { profile: 'ops' },
    { profile: 'ops', dimensions: [] },
    { profile: 'ops', dimensions: { ...ok, layout: verified(2) } },
    { profile: 'ops', dimensions: { ...ok, task: verified(3) } },
    { profile: 'ops', dimensions: { ...ok, task: verified(1.5) } },
    { profile: 'ops', dimensions: { ...ok, task: verified(null) } },
    { profile: 'ops', dimensions: { ...ok, task: notRun({ score: 2 }) } },
    { profile: 'ops', dimensions: { ...ok, task: { ...verified(2), status: 'skipped' } } },
    { profile: 'ops', dimensions: { ...ok, task: verified(2, { evidence_refs: [] }) } },
    { profile: 'ops', dimensions: { ...ok, task: verified(2, { evidence_refs: 'capture:one' }) } },
    { profile: 'ops', dimensions: { ...ok, task: verified(2, { evidence_refs: [''] }) } },
    { profile: 'ops', dimensions: { ...ok, task: verified(2, { aesthetic_notes: [' '] }) } },
    { profile: 'ops', dimensions: { ...ok, task: verified(2, { aesthetic_notes: 'warmer' }) } },
    { profile: 'ops', dimensions: { ...ok, task: verified(2, { verdict: 'pass' }) } },
    { profile: 'ops', dimensions: { ...ok, task: null } },
    { profile: 'ops', dimensions: { ...ok, task: { score: null, status: 'not-run', evidence_refs: [] } } },
    { profile: 'ops', dimensions: { ...ok, task: notRun({ reason: '' }) } },
    { profile: 'ops', dimensions: { ...ok, task: notRun({ reason: '  ' }) } },
    { profile: 'ops', dimensions: { ...ok, task: notRun({ reason: ['No browser.'] }) } },
    { profile: 'ops', dimensions: { ...ok, task: notRun({ reason: 'r'.repeat(501) }) } },
    { profile: 'ops', dimensions: { ...ok, task: notRun({ reason: 'No browser.\nNo capture.' }) } },
    { profile: 'ops', dimensions: { ...ok, task: notRun({ reason: 'No browser.\u2028No capture.' }) } },
    { profile: 'ops', dimensions: { ...ok, task: verified(2, { reason: '' }) } },
    { profile: 'ops', dimensions: { ...ok, task: verified(2, { evidence_refs: ['capture:' + 'a'.repeat(493)] }) } },
    { profile: 'ops', dimensions: { ...ok, task: verified(2, { evidence_refs: ['capture:orders\u0085data'] }) } },
    { profile: 'ops', dimensions: ok, has_charts: 'yes' },
    { profile: 'ops', dimensions: ok, extra: true },
  ];
  for (const input of bad) assert.throws(() => scoreDesignReview(input), TypeError, JSON.stringify(input)?.slice(0, 80));
  const reasons = { ...ok, task: verified(2, { reason: 'Checked at all three viewports.' }), responsive: notRun({ reason: 'r'.repeat(500) }) };
  assert.equal(scoreDesignReview({ profile: 'ops', dimensions: reasons }).verdict, 'not-verified',
    'a bounded reason is accepted, and optional on a verified dimension');
  assert.throws(() => scoreDesignReview({ profile: 'ops', dimensions: { ...ok, task: { score: null, status: 'not-run' } } }),
    /is not-run, so it needs a reason/);
});

test('design-review.mjs is a pure leaf module', async () => {
  const source = await read('_refs/shared/design-review.mjs');
  assert.doesNotMatch(source, /^\s*import\b/m, 'no static imports');
  assert.doesNotMatch(source, /\bimport\s*\(|\brequire\s*\(/);
  for (const token of [/\bDate\b/, /Math\.random/, /\bprocess\b/, /\bglobalThis\b/, /\bfetch\b/, /\bsetTimeout\b/]) {
    assert.doesNotMatch(source, token);
  }
  assert.match(source, /^[\x00-\x7F]*$/, 'ASCII source');
});

test('targets follow the PC-008 grammar and objective findings exclude aesthetic notes', () => {
  assert.deepEqual(parseDesignReviewTarget('block:blk-op-approval-list'), { kind: 'block', id: 'blk-op-approval-list' });
  assert.deepEqual(parseDesignReviewTarget('region:kpis'), { kind: 'region', id: 'kpis' });
  assert.deepEqual(parseDesignReviewTarget('selector:.pp-dash-kpi > dd'), { kind: 'selector', selector: '.pp-dash-kpi > dd' });
  assert.deepEqual(parseDesignReviewTarget('frame:F-02@0,96,1440,320'),
    { kind: 'frame', id: 'F-02', x: 0, y: 96, width: 1440, height: 320 });
  for (const target of [undefined, null, 7, '', 'blk-op-approval-list', 'component:button', 'block:', 'region:a b',
    'selector:', 'selector: .x', 'frame:F-02', 'frame:F-02@0,96,1440', 'frame:F-02@0,96,0,320', 'frame:F-02@-1,96,10,10',
    'frame:F-02@01,96,10,10', 'block:blk@1', 'selector:.a\n.b', 'selector:.a\u0085.b', 'selector:.a\u2028.b',
    'selector:.a\u2029.b', 'selector:.a\u009f.b', `selector:${'a'.repeat(201)}`, `block:${'b'.repeat(201)}`]) {
    assert.equal(parseDesignReviewTarget(target), null, String(target));
  }
  assert.deepEqual(parseDesignReviewTarget(`selector:${'a'.repeat(200)}`), { kind: 'selector', selector: 'a'.repeat(200) });
  assert.deepEqual(parseDesignReviewTarget(`block:${'b'.repeat(200)}`), { kind: 'block', id: 'b'.repeat(200) });
  assert.equal(isObjectiveFinding({ uiux: { classification: 'accessibility' } }), true);
  assert.equal(isObjectiveFinding({ uiux: { classification: 'functional' } }), true);
  assert.equal(isObjectiveFinding({ uiux: { classification: 'convention' } }), true);
  assert.equal(isObjectiveFinding({ uiux: { classification: 'aesthetic' } }), false);
  assert.equal(isObjectiveFinding(null), false);
});

// ---------------------------------------------------------------------------
// PC-008 finding contract v2
// ---------------------------------------------------------------------------

const REPO = 'github.com/example/sales-portal';
const V2 = Object.freeze({
  finding_version: 2,
  id: 'DR-SALES-3',
  kind: 'uiux',
  rubric_dimension: 'accessibility',
  target: 'block:blk-dash-kpi-row',
  evidence: {
    ref: 'capture:sales-overview-mobile-data',
    viewport: { name: 'mobile', width_px: 390 },
    state: { base: 'data', modifiers: [] },
    capture_sha256: SHA,
  },
  severity: 'High',
  dimension: 'accessibility',
  impact: 'Period labels under the KPI values measure 3.1:1, so low-vision users cannot tell which month a value covers.',
  required_fix: 'Render period labels with the theme muted role so they reach 4.5:1 on the surface.',
  verification_status: 'verified',
  subject: { kind: 'repository', repository_id: REPO },
  repository_id: REPO,
  locator: '.sdcorejs/design/packages/sales/overview/design.json#/regions/kpis',
  uiux: {
    classification: 'accessibility', evidence_kind: 'rendered', rule_id: 'UX-A11Y-CONTRAST',
    verification: 'Re-capture the data state at 390 px and measure every period label against the surface.',
  },
});
const EXTERNAL_REF = 'https://shop.example.com/pricing';
const { repository_id: _repositoryId, ...V2_WITHOUT_REPOSITORY } = structuredClone(V2);
const EXTERNAL = Object.freeze({
  ...V2_WITHOUT_REPOSITORY,
  id: 'DR-EXT-1',
  rubric_dimension: 'conversion',
  target: 'region:pricing',
  dimension: 'code',
  severity: 'Important',
  impact: 'The pricing page shows two primary calls to action in the first viewport at 1440 px.',
  required_fix: 'Keep one primary call to action in the first viewport and style the other as secondary.',
  subject: { kind: 'external', external_ref: EXTERNAL_REF },
  repairable: false,
  locator: `${EXTERNAL_REF}#region:pricing`,
  evidence: { ref: 'capture:pricing-desktop-data', viewport: { name: 'desktop', width_px: 1440 },
    state: { base: 'data', modifiers: [] } },
  uiux: { classification: 'functional', evidence_kind: 'design-frame', rule_id: 'UX-WEB-ACTION',
    verification: 'Re-capture the first viewport at 1440 px and count primary-styled actions.',
    limitation: 'Supplied screenshot only; keyboard order and live behavior NOT RUN.' },
});

const contextFor = (findings, dimensions = ['ALL']) => ({
  schema_version: 1, subject_track: 'design', review_profile: 'design', mode: 'read-only',
  dimensions, write_actions: [], reported_findings: findings,
});
const mutate = (base, change) => {
  const copy = structuredClone(base);
  change(copy);
  return copy;
};

test('a complete v2 finding passes for repository and external subjects at every viewport', () => {
  for (const [label, finding, dimensions] of [['repository', V2, ['accessibility']], ['external', EXTERNAL, ['code']]]) {
    assert.deepEqual(validateFindingV2(finding), { ok: true, errors: [] }, label);
    const result = evaluateReviewContract(contextFor([finding], dimensions));
    assert.equal(result.status, 'reviewed', `${label}: ${result.blockers.join('; ')}`);
    assert.equal(result.findings.length, 1);
  }
  assert.equal(evaluateReviewContract(contextFor([EXTERNAL], ['code'])).findings[0].repairable, false);
  for (const [name, width] of Object.entries(DESIGN_REVIEW_VIEWPORTS)) {
    const finding = mutate(V2, (f) => { f.evidence.viewport = { name, width_px: width }; });
    assert.equal(evaluateReviewContract(contextFor([finding])).status, 'reviewed', name);
  }
  for (const target of ['region:kpis', 'selector:.pp-dash-kpi dd', 'frame:F-02@0,96,1440,320']) {
    assert.ok(validateFindingV2({ ...V2, target }).ok, target);
  }
  const modified = mutate(V2, (f) => { f.evidence.state = { base: 'data', modifiers: ['bulk-select', 'stale'] }; });
  assert.ok(validateFindingV2(modified).ok);
  for (const status of DESIGN_REVIEW_FINDING_STATUSES) assert.ok(validateFindingV2({ ...V2, verification_status: status }).ok, status);
  const noCapture = mutate(V2, (f) => { delete f.evidence.capture_sha256; });
  assert.ok(validateFindingV2(noCapture).ok, 'capture_sha256 is optional on a finding');
  const convention = mutate(V2, (f) => {
    Object.assign(f, { id: 'DR-SALES-4', rubric_dimension: 'consistency', dimension: 'consistency', severity: 'Medium',
      confidence: 'high', finding_kind: 'CONVENTION_VIOLATION', category: 'ui', rule_id: 'ui.spacing.scale',
      concept_id: 'spacing-token', semantic_role: 'region-gap', source_boundary: 'sales-ui', module_id: null,
      repair_tier: 'confirm', compatibility_requirement: 'none', migration_requirement: 'none',
      user_decision_required: false, specification_required: false, eligible_for_automatic_repair: false });
    f.uiux = { ...f.uiux, classification: 'convention', rule_id: 'UX-CRAFT-04' };
  });
  const mixed = evaluateReviewContract(contextFor([V2, convention, EXTERNAL]));
  assert.equal(mixed.status, 'reviewed', mixed.blockers.join('; '));
  assert.deepEqual(mixed.findings.map(({ blocking }) => blocking), [true, false, true]);
});

const SUBJECT_SHAPES = /^subject must be a repository subject \{kind: 'repository', repository_id\} or an external subject \{kind: 'external', external_ref\}$/;
const LOCATOR_TEXT = /^locator must be a single-line string of at most 500 characters without control characters$/;
const V2_REJECTIONS = [
  ['finding_version 3', (f) => { f.finding_version = 3; }, /finding_version must be 2/],
  ['kind is not uiux', (f) => { f.kind = 'design'; }, /kind must be uiux/],
  ['id missing', (f) => { delete f.id; }, /^id must be a non-empty single-line string of at most 200 characters$/],
  ['id as an array', (f) => { f.id = ['DR-SALES-3']; }, /^id must be a non-empty single-line string/],
  ['id over 200 characters', (f) => { f.id = `DR-${'9'.repeat(198)}`; }, /^id must be .* at most 200 characters$/],
  ['id with a C1 control character', (f) => { f.id = 'DR-SALES-3\u0085'; }, /^id must be a non-empty single-line string/],
  ['id with a line separator', (f) => { f.id = 'DR-SALES\u20283'; }, /^id must be a non-empty single-line string/],
  ['rubric_dimension missing', (f) => { delete f.rubric_dimension; }, /rubric_dimension must be one of/],
  ['rubric_dimension unknown', (f) => { f.rubric_dimension = 'layout'; }, /rubric_dimension must be one of/],
  ['rubric_dimension as an array', (f) => { f.rubric_dimension = ['accessibility']; }, /rubric_dimension must be one of/],
  ['accessibility dimension with an aesthetic classification',
    (f) => { f.uiux.classification = 'aesthetic'; f.dimension = 'code'; f.severity = 'Minor'; },
    /^an accessibility rubric_dimension cannot carry the aesthetic classification$/],
  ['target missing', (f) => { delete f.target; }, /target must use/],
  ['target grammar', (f) => { f.target = 'component:kpi'; }, /target must use/],
  ['evidence missing', (f) => { delete f.evidence; }, /evidence must be an object/],
  ['evidence as text', (f) => { f.evidence = 'Captured at 390 px.'; }, /evidence must be an object/],
  ['evidence ref missing', (f) => { delete f.evidence.ref; },
    /^evidence\.ref must be a non-empty single-line string of at most 500 characters$/],
  ['evidence ref over 500 characters', (f) => { f.evidence.ref = `capture:${'a'.repeat(493)}`; }, /^evidence\.ref must be/],
  ['evidence ref with a newline', (f) => { f.evidence.ref = 'capture:sales\noverview'; }, /^evidence\.ref must be/],
  ['evidence unknown field', (f) => { f.evidence.note = 'seen'; }, /evidence has unknown field note/],
  ['viewport missing', (f) => { delete f.evidence.viewport; }, /evidence\.viewport must be/],
  ['viewport name', (f) => { f.evidence.viewport = { name: 'wide', width_px: 1920 }; }, /evidence\.viewport must be/],
  ['viewport width', (f) => { f.evidence.viewport = { name: 'desktop', width_px: 1280 }; }, /evidence\.viewport must be/],
  ['viewport as text', (f) => { f.evidence.viewport = 'mobile'; }, /evidence\.viewport must be/],
  ['viewport name as an array', (f) => { f.evidence.viewport = { name: ['mobile'], width_px: 390 }; },
    /evidence\.viewport must be/],
  ['viewport extra key', (f) => { f.evidence.viewport.device_pixel_ratio = 2; },
    /^evidence\.viewport has unknown field device_pixel_ratio$/],
  ['state missing', (f) => { delete f.evidence.state; }, /evidence\.state must be/],
  ['state base', (f) => { f.evidence.state.base = 'hover'; }, /evidence\.state\.base must be one of/],
  ['state base as an array', (f) => { f.evidence.state.base = ['data']; }, /evidence\.state\.base must be one of/],
  ['state as text', (f) => { f.evidence.state = 'data'; }, /^evidence\.state must be \{base, modifiers\}$/],
  ['state extra key', (f) => { f.evidence.state.hover = true; }, /^evidence\.state has unknown field hover$/],
  ['state modifier as an array', (f) => { f.evidence.state.modifiers = [['stale']]; }, /evidence\.state\.modifiers must list/],
  ['state modifiers missing', (f) => { delete f.evidence.state.modifiers; }, /evidence\.state\.modifiers must list/],
  ['state modifier unknown', (f) => { f.evidence.state.modifiers = ['dragging']; }, /evidence\.state\.modifiers must list/],
  ['state modifier repeated', (f) => { f.evidence.state.modifiers = ['stale', 'stale']; }, /evidence\.state\.modifiers must list/],
  ['modifier on a non-data base', (f) => { f.evidence.state = { base: 'error', modifiers: ['stale'] }; },
    /modifiers apply only to the data base state/],
  ['capture hash', (f) => { f.evidence.capture_sha256 = 'abc'; }, /evidence\.capture_sha256 must be 64 lowercase hex/],
  ['capture hash in uppercase', (f) => { f.evidence.capture_sha256 = 'C'.repeat(64); },
    /evidence\.capture_sha256 must be 64 lowercase hex/],
  ['verification_status missing', (f) => { delete f.verification_status; }, /verification_status must be one of/],
  ['verification_status unknown', (f) => { f.verification_status = 'passed'; }, /verification_status must be one of/],
  ['verification_status as an array', (f) => { f.verification_status = ['verified']; }, /verification_status must be one of/],
  ['subject missing', (f) => { delete f.subject; }, SUBJECT_SHAPES],
  ['subject kind', (f) => { f.subject = { kind: 'package', repository_id: REPO }; }, SUBJECT_SHAPES],
  ['subject kind as an array', (f) => { f.subject.kind = ['repository']; }, SUBJECT_SHAPES],
  ['subject unknown field', (f) => { f.subject.branch = 'main'; }, /^subject has unknown field branch$/],
  ['subject repository_id empty', (f) => { f.subject.repository_id = ''; },
    /^subject\.repository_id must be a non-empty single-line string of at most 200 characters$/],
  ['subject repository_id over 200 characters', (f) => { f.subject.repository_id = f.repository_id = `github.com/${'r'.repeat(190)}`; },
    /^subject\.repository_id must be/],
  ['repository id mismatch', (f) => { f.repository_id = 'github.com/example/other'; }, /repository_id must equal subject\.repository_id/],
  ['repository locator', (f) => { f.locator = 'design.json'; }, /locator must be path#anchor/],
  ['locator over 500 characters', (f) => { f.locator = `design.json#/${'r'.repeat(488)}`; }, LOCATOR_TEXT],
  ['locator with a C0 control character', (f) => { f.locator = 'a/design.json#/r\u0001x'; }, LOCATOR_TEXT],
  ['locator with a C1 control character', (f) => { f.locator = 'a/design.json#/r\u0085x'; }, LOCATOR_TEXT],
  ['locator with a line separator', (f) => { f.locator = 'a/design.json#/r\u2028x'; }, LOCATOR_TEXT],
  ['repairable not boolean', (f) => { f.repairable = 'no'; }, /repairable must be a boolean/],
];
const EXTERNAL_REJECTIONS = [
  ['external repairable missing', (f) => { delete f.repairable; }, /external subject is not repairable/],
  ['external repairable true', (f) => { f.repairable = true; }, /external subject is not repairable/],
  ['external carries repository', (f) => { f.repository_id = REPO; }, /external subject must not carry repository_id/],
  ['external ref', (f) => { f.subject.external_ref = 'https://shop.example.com/pricing#plans'; }, /subject\.external_ref must be/],
  ['external ref with whitespace', (f) => { f.subject.external_ref = 'https://shop.example.com/pricing plans'; },
    /^subject\.external_ref must be a non-empty string of at most 200 characters without whitespace or #$/],
  ['external ref empty', (f) => { f.subject.external_ref = ''; }, /subject\.external_ref must be/],
  ['external ref with a C1 control character', (f) => { f.subject.external_ref = 'https://shop.example.com/pricing\u0085'; },
    /subject\.external_ref must be/],
  ['external ref over 200 characters', (f) => { f.subject.external_ref = `https://shop.example.com/${'p'.repeat(176)}`; },
    /subject\.external_ref must be/],
  ['external kind as an array', (f) => { f.subject.kind = ['external']; }, SUBJECT_SHAPES],
  ['external subject with a repository_id field', (f) => { f.subject.repository_id = REPO; },
    /^subject has unknown field repository_id$/],
  ['external locator', (f) => { f.locator = `${EXTERNAL_REF}#region:hero`; }, /locator must be <external_ref>#<target>/],
];

test('the v2 validator rejects each missing or malformed v2 field before the durable check', () => {
  for (const [base, rows, dimensions] of [[V2, V2_REJECTIONS, ['accessibility']], [EXTERNAL, EXTERNAL_REJECTIONS, ['code']]]) {
    for (const [label, change, message] of rows) {
      const finding = mutate(base, change);
      const verdict = validateFindingV2(finding);
      assert.equal(verdict.ok, false, label);
      const error = verdict.errors.find((candidate) => message.test(candidate));
      assert.ok(error, `${label}: ${verdict.errors.join('; ')}`);
      const result = evaluateReviewContract(contextFor([finding], dimensions));
      assert.equal(result.status, 'blocked', label);
      assert.equal(result.findings.length, 0, label);
      assert.equal(result.blockers.length, 1, `${label}: one blocker per finding`);
      assert.match(result.blockers[0], /^finding .+ does not satisfy finding contract v2: /s, label);
      assert.ok(result.blockers[0].includes(error), label);
    }
  }
  assert.deepEqual(validateFindingV2(null).ok, false);
  assert.deepEqual(validateFindingV2('finding').ok, false);
});

test('v2 findings then run the durable check and the unchanged UI/UX and consistency paths, in that order', () => {
  const rows = [
    ['severity missing', (f) => { delete f.severity; }, /^finding DR-SALES-3 does not satisfy the durable schema$/],
    ['severity unknown', (f) => { f.severity = 'Severe'; }, /does not satisfy the durable schema/],
    ['impact missing', (f) => { delete f.impact; }, /does not satisfy the durable schema/],
    ['fix missing', (f) => { delete f.required_fix; }, /does not satisfy the durable schema/],
    ['locator missing', (f) => { delete f.locator; }, /locator must be path#anchor/],
    ['re-verify missing', (f) => { delete f.uiux.verification; },
      /^finding DR-SALES-3 lacks UI\/UX classification, evidence scope, verification, or source-only limitation$/],
    ['classification missing', (f) => { delete f.uiux.classification; }, /lacks UI\/UX classification/],
    ['classification unknown', (f) => { f.uiux.classification = 'objective'; }, /lacks UI\/UX classification/],
    ['uiux missing', (f) => { delete f.uiux; }, /lacks UI\/UX classification/],
    ['source evidence without limitation', (f) => { f.uiux.evidence_kind = 'source'; }, /source-only limitation/],
    ['classification as an array', (f) => { f.uiux.classification = ['accessibility']; }, /lacks UI\/UX classification/],
    ['dimension contradicts classification', (f) => { f.dimension = 'code'; },
      /^finding DR-SALES-3 has a contradictory UI\/UX classification and dimension$/],
    ['aesthetic made blocking',
      (f) => { f.rubric_dimension = 'hierarchy'; f.dimension = 'code'; f.uiux.classification = 'aesthetic'; },
      /^finding DR-SALES-3 cannot make an aesthetic preference blocking$/],
  ];
  for (const [label, change, message] of rows) {
    const result = evaluateReviewContract(contextFor([mutate(V2, change)], ['ALL']));
    assert.equal(result.status, 'blocked', label);
    assert.equal(result.blockers.length, 1, `${label}: ${result.blockers.join('; ')}`);
    assert.match(result.blockers[0], message, label);
  }
  // Both a v2 field and a durable field are missing: the v2 check reports first and alone.
  const both = evaluateReviewContract(contextFor([mutate(V2, (f) => { delete f.verification_status; delete f.severity; })]));
  assert.equal(both.blockers.length, 1);
  assert.match(both.blockers[0], /finding contract v2: verification_status/);
  // Durable and UI/UX both fail: the durable message wins.
  const durableFirst = evaluateReviewContract(contextFor([mutate(V2, (f) => { delete f.impact; delete f.uiux.verification; })]));
  assert.deepEqual(durableFirst.blockers, ['finding DR-SALES-3 does not satisfy the durable schema']);
  // External subjects replace the repository_id durable check with external_ref.
  const external = evaluateReviewContract(contextFor([EXTERNAL], ['code']));
  assert.equal(external.status, 'reviewed', external.blockers.join('; '));
  // Narrow scope is unchanged: an accessibility finding is not reported by a security-only review.
  assert.equal(evaluateReviewContract(contextFor([V2], ['security'])).status, 'blocked');
  // An external convention finding cannot satisfy the repository-bound consistency contract.
  const externalConvention = mutate(EXTERNAL, (f) => {
    Object.assign(f, { dimension: 'consistency', finding_kind: 'CONVENTION_VIOLATION', confidence: 'high', category: 'ui',
      concept_id: 'spacing', semantic_role: 'gap', source_boundary: 'pricing', severity: 'Medium' });
    f.uiux.classification = 'convention';
  });
  const conventionResult = evaluateReviewContract(contextFor([externalConvention]));
  assert.equal(conventionResult.status, 'blocked');
  assert.match(conventionResult.blockers[0], /is not a valid consistency finding: .*repository_id/);
});

test('findings without finding_version keep the unchanged v1 path', () => {
  const v1 = {
    id: 'CRAFT-2', kind: 'uiux', severity: 'High', dimension: 'accessibility', repository_id: 'github.com/example/orders',
    locator: 'src/orders/list.html:12', evidence: 'Captured /orders at 1280px; data cells render at 10px.',
    impact: 'Data cells render at 10px.', required_fix: 'Apply the accepted project token.',
    uiux: { classification: 'accessibility', rule_id: 'UX-CRAFT-02', evidence_kind: 'rendered',
      verification: 'Measure the smallest data text after the fix.' },
  };
  assert.equal(evaluateReviewContract(contextFor([v1], ['accessibility'])).status, 'reviewed');
  // v2-looking fields without finding_version are ignored by the v1 path.
  const stray = { ...v1, target: 'component:grid', evidence: 'Captured /orders at 1280px.', verification_status: 'done' };
  assert.equal(evaluateReviewContract(contextFor([stray], ['accessibility'])).status, 'reviewed');
  const missingRepository = { ...v1 };
  delete missingRepository.repository_id;
  assert.deepEqual(evaluateReviewContract(contextFor([missingRepository], ['accessibility'])).blockers,
    ['finding CRAFT-2 does not satisfy the durable schema']);
  const generic = { id: 'R7', severity: 'Medium', kind: 'logic', dimension: 'code', evidence: 'orders.service.ts:40',
    locator: 'src/orders/orders.service.ts:40', repository_id: 'github.com/example/orders',
    impact: 'Totals ignore discounts.', required_fix: 'Apply the discount before tax.' };
  assert.equal(evaluateReviewContract(contextFor([generic], ['code'])).status, 'reviewed');
});

test('a v2 finding id must be unique among the reported findings', () => {
  const duplicate = (id) => `finding ${id} does not satisfy finding contract v2: id ${id} is used by more than one reported finding`;
  const twice = evaluateReviewContract(contextFor([V2, structuredClone(V2)]));
  assert.equal(twice.status, 'blocked');
  assert.equal(twice.findings.length, 0);
  assert.deepEqual(twice.blockers, [duplicate('DR-SALES-3'), duplicate('DR-SALES-3')]);
  // A v1 finding that reuses a v2 id blocks the v2 finding; the v1 finding keeps its unchanged path.
  const v1 = { id: 'DR-SALES-3', severity: 'Medium', kind: 'logic', dimension: 'code', evidence: 'orders.service.ts:40',
    locator: 'src/orders/orders.service.ts:40', repository_id: REPO, impact: 'Totals ignore discounts.',
    required_fix: 'Apply the discount before tax.' };
  const mixed = evaluateReviewContract(contextFor([v1, V2]));
  assert.deepEqual(mixed.blockers, [duplicate('DR-SALES-3')]);
  assert.deepEqual(mixed.findings.map(({ id }) => id), ['DR-SALES-3']);
  assert.equal(mixed.findings[0].kind, 'logic');
  // Another malformed field and the duplicate id are reported in the same blocker.
  const broken = mutate(V2, (f) => { delete f.verification_status; });
  const both = evaluateReviewContract(contextFor([broken, V2]));
  assert.equal(both.blockers.length, 2);
  assert.match(both.blockers[0], /verification_status must be one of .*; id DR-SALES-3 is used by more than one reported finding$/);
  // Distinct ids pass, and v1 findings that share an id keep their unchanged rules.
  assert.equal(evaluateReviewContract(contextFor([V2, { ...structuredClone(V2), id: 'DR-SALES-5' }])).status, 'reviewed');
  assert.equal(evaluateReviewContract(contextFor([v1, { ...v1 }])).status, 'reviewed');
});

test('viewport error text is built from the viewport constants', () => {
  const expected = viewportText(DESIGN_REVIEW_VIEWPORTS);
  assert.equal(expected, 'desktop 1440, tablet 768 or mobile 390');
  const verdict = validateFindingV2(mutate(V2, (f) => { f.evidence.viewport = { name: 'wide', width_px: 1920 }; }));
  assert.deepEqual(verdict.errors, [`evidence.viewport must be {name, width_px}: ${expected}`]);
  assert.throws(() => scoreCraftEvidence({ records: [], profile: 'ops', provenance: { capture_sha256: SHA, viewport: 'wide' } }),
    { name: 'TypeError', message: `provenance.viewport must be ${viewportText(CRAFT_CAPTURE_VIEWPORTS)}` });
});

// ---------------------------------------------------------------------------
// PC-009 craft surface profiles and scoreCraftEvidence
// ---------------------------------------------------------------------------

function record(recordPath, overrides = {}) {
  return {
    path: recordPath, tag: 'div', role: null, text_length: 0, font_size_px: 14, font_weight: 400, line_height_px: 20,
    color: 'rgb(16, 24, 40)', background_color: 'rgba(0, 0, 0, 0)', padding_px: [0, 0, 0, 0], margin_px: [0, 0, 0, 0],
    gap_px: [0, 0], border_radius_px: 0, height_px: 20, left_px: 0, right_px: 100, text_align: 'start',
    tabular_nums: false, numeric_text: false, control: null, primary_action: false, icon: false, region: 'main',
    ...overrides,
  };
}

/** A small region with a blue primary action and a second, purple emphasis hue. */
function twoAccentScreen({ textPx = 14 } = {}) {
  const header = 'main > header:nth-of-type(1)';
  return [
    record('main', { tag: 'main', role: 'main', padding_px: [24, 24, 24, 24], gap_px: [16, 16], height_px: 600, right_px: 1200 }),
    record(header, { tag: 'header', gap_px: [8, 8], height_px: 40, region: header }),
    record(`${header} > h1:nth-of-type(1)`, { tag: 'h1', role: 'heading', text_length: 14, font_size_px: 24, font_weight: 600,
      height_px: 32, region: header }),
    record(`${header} > button:nth-of-type(1)`, { tag: 'button', role: 'button', text_length: 7, font_weight: 500,
      color: 'rgb(255, 255, 255)', background_color: '#1570EF', padding_px: [8, 12, 8, 12], border_radius_px: 6,
      height_px: 36, text_align: 'center', control: 'button', primary_action: true, region: header }),
    record('main > p:nth-of-type(1)', { tag: 'p', text_length: 32, font_size_px: textPx, color: 'rgb(127, 86, 217)' }),
  ];
}

const PROVENANCE = Object.freeze({ capture_sha256: SHA, viewport: { name: 'desktop', width_px: 1440 } });
const MULTI = Object.freeze({ gradient: false, multi_accent: true, centered_hero: false });
const scale3 = Object.freeze({ ...CRAFT_SCALE_FALLBACK, max_accent_hues: 3 });

test('craft surface profiles freeze the PC-009 flag mapping', () => {
  assert.deepEqual(Object.keys(CRAFT_SURFACE_PROFILES), ['ops', 'dashboard', 'web']);
  const floors = { min_content_font_px: CRAFT_SCALE_FALLBACK.min_content_font_px, min_data_font_px: CRAFT_SCALE_FALLBACK.min_data_font_px };
  for (const id of ['ops', 'dashboard']) {
    assert.deepEqual(CRAFT_SURFACE_PROFILES[id],
      { id, max_accent_hues: 1, expressive_flags: {}, a11y_floors: floors, contrast_policy: 'never-relaxed' });
  }
  assert.deepEqual(CRAFT_SURFACE_PROFILES.web, {
    id: 'web', max_accent_hues: 1, a11y_floors: floors, contrast_policy: 'never-relaxed',
    expressive_flags: {
      gradient: { allows_trope: 'gradient-glass' },
      centered_hero: { allows_trope: 'centered-hero-portal' },
      multi_accent: { max_accent_hues: 'scale' },
    },
  });
  const tropeIds = CRAFT_TROPES.map(({ id }) => id);
  for (const flag of Object.values(CRAFT_SURFACE_PROFILES.web.expressive_flags)) {
    if (flag.allows_trope) assert.ok(tropeIds.includes(flag.allows_trope));
  }
  deepFrozen(CRAFT_SURFACE_PROFILES, 'CRAFT_SURFACE_PROFILES');
  assert.deepEqual(CRAFT_CAPTURE_VIEWPORTS, DESIGN_REVIEW_VIEWPORTS, 'craft capture viewports match the review viewports');
});

test('scoreCraftEvidence returns not-run without capture provenance', () => {
  const records = twoAccentScreen();
  for (const provenance of [undefined, null, {}, { capture_sha256: SHA }, { viewport: 'desktop' },
    { capture_sha256: '', viewport: 'desktop' }, { capture_sha256: SHA, viewport: null }]) {
    for (const profile of ['ops', 'dashboard', 'web']) {
      const result = scoreCraftEvidence({ records, profile, scale: CRAFT_SCALE_FALLBACK, provenance });
      assert.equal(result.status, 'not-run', JSON.stringify(provenance));
      assert.equal(result.scores, undefined, 'no score without provenance');
    }
  }
  assert.equal(scoreCraftEvidence({ profile: 'ops' }).status, 'not-run', 'records are not needed to report not-run');
  assert.deepEqual(scoreCraftEvidence({ profile: 'web', provenance: { viewport: 'mobile' } }).missing, ['capture_sha256']);
});

test('ops and dashboard keep one accent hue whatever the theme declares; web relaxes only declared flags', () => {
  const records = twoAccentScreen();
  const color = (profile, scale, expressiveness) =>
    scoreCraftEvidence({ records, profile, scale, expressiveness, provenance: PROVENANCE });
  for (const profile of ['ops', 'dashboard']) {
    for (const expressiveness of [undefined, MULTI, { gradient: true, multi_accent: true, centered_hero: true }]) {
      const result = color(profile, scale3, expressiveness);
      assert.equal(result.status, 'verified');
      assert.equal(result.scale.max_accent_hues, 1, `${profile} caps accents`);
      assert.equal(result.scores.color, 1, `${profile} scores the second hue as a miss`);
    }
  }
  assert.equal(color('web', scale3, undefined).scale.max_accent_hues, 1, 'web without the flag keeps one accent');
  assert.equal(color('web', scale3, undefined).scores.color, 1);
  const expressive = color('web', scale3, MULTI);
  assert.equal(expressive.scale.max_accent_hues, 3, 'web with multi_accent takes the scale value');
  assert.equal(expressive.scores.color, 2);
  assert.equal(color('web', CRAFT_SCALE_FALLBACK, MULTI).scale.max_accent_hues, 1, 'the flag never exceeds the scale');
  const scale0 = { ...CRAFT_SCALE_FALLBACK, max_accent_hues: 0 };
  for (const profile of ['ops', 'dashboard']) {
    for (const expressiveness of [undefined, MULTI]) {
      assert.equal(color(profile, scale0, expressiveness).scale.max_accent_hues, 1,
        `${profile} uses the profile value 1 even when the scale says 0`);
    }
  }
  assert.equal(color('web', scale0, undefined).scale.max_accent_hues, 1, 'web without the flag uses the profile value');
  assert.equal(color('web', scale0, MULTI).scale.max_accent_hues, 0, 'web with multi_accent takes the scale value');
  const verifiedResult = color('ops', scale3, MULTI);
  assert.deepEqual(
    { scores: verifiedResult.scores, issues: verifiedResult.issues, judgement: verifiedResult.judgement, metrics: verifiedResult.metrics },
    scoreCraft(records, { scale: { ...scale3, max_accent_hues: 1 } }),
    'verified results are scoreCraft on the effective scale',
  );
  assert.deepEqual(verifiedResult.provenance, PROVENANCE);
  assert.deepEqual(color('ops', scale3).provenance.viewport, { name: 'desktop', width_px: 1440 });
  const named = scoreCraftEvidence({ records, profile: 'ops', provenance: { capture_sha256: SHA, viewport: 'mobile' } });
  assert.deepEqual(named.provenance.viewport, { name: 'mobile', width_px: 390 });
});

test('theme scales from themeCraftScale feed the profiles unchanged', () => {
  const v1 = JSON.parse(readFileSync(path.join(root, '_refs/design/visual-library/themes/ocean-depths.json'), 'utf8'));
  const legacy = structuredClone(tokens.upgradeTheme(v1));
  legacy.expressiveness = { gradient: true, multi_accent: true, centered_hero: true };
  const scale = tokens.themeCraftScale(legacy);
  assert.equal(scale.max_accent_hues, 3);
  const records = twoAccentScreen();
  const input = (profile) => ({ records, profile, scale, expressiveness: legacy.expressiveness, provenance: PROVENANCE });
  assert.equal(scoreCraftEvidence(input('web')).scale.max_accent_hues, 3);
  assert.equal(scoreCraftEvidence(input('dashboard')).scale.max_accent_hues, 1);
  assert.equal(scoreCraftEvidence(input('ops')).scale.max_accent_hues, 1);
});

test('expressive tropes are allowed only on web with the declared flag; other tropes always count', () => {
  const records = twoAccentScreen();
  const all = CRAFT_TROPES.map(({ id }) => id);
  const run = (profile, expressiveness) =>
    scoreCraftEvidence({ records, profile, expressiveness, provenance: PROVENANCE, tropes: all });
  for (const profile of ['ops', 'dashboard']) {
    const result = run(profile, { gradient: true, multi_accent: true, centered_hero: true });
    assert.deepEqual(result.tropes, all, `${profile} keeps every trope`);
    assert.deepEqual(result.allowed_tropes, []);
  }
  assert.deepEqual(run('web', undefined).tropes, all);
  const gradient = run('web', { gradient: true, multi_accent: false, centered_hero: false });
  assert.deepEqual(gradient.allowed_tropes, ['gradient-glass']);
  assert.deepEqual(gradient.tropes, all.filter((id) => id !== 'gradient-glass'));
  const both = run('web', { gradient: true, multi_accent: false, centered_hero: true });
  assert.deepEqual(both.allowed_tropes, ['gradient-glass', 'centered-hero-portal']);
  assert.deepEqual(both.tropes, all.filter((id) => !['gradient-glass', 'centered-hero-portal'].includes(id)));
  assert.deepEqual(scoreCraftEvidence({ records, profile: 'web', provenance: PROVENANCE }).tropes, []);
});

test('allowed_tropes lists only observed tropes that a declared web flag allows', () => {
  const records = twoAccentScreen();
  const flags = { gradient: true, multi_accent: false, centered_hero: true };
  const run = (tropes) => scoreCraftEvidence({ records, profile: 'web', expressiveness: flags, provenance: PROVENANCE, tropes });
  for (const [observed, allowed, remaining] of [
    [undefined, [], []],
    [[], [], []],
    [['off-scale-values'], [], ['off-scale-values']],
    [['gradient-glass'], ['gradient-glass'], []],
    [['centered-hero-portal', 'badge-rainbow'], ['centered-hero-portal'], ['badge-rainbow']],
    [['badge-rainbow', 'gradient-glass', 'centered-hero-portal'], ['gradient-glass', 'centered-hero-portal'], ['badge-rainbow']],
  ]) {
    const result = run(observed);
    assert.deepEqual(result.allowed_tropes, allowed, JSON.stringify(observed));
    assert.deepEqual(result.tropes, remaining, JSON.stringify(observed));
  }
});

test('contrast and accessibility floors never relax on any profile', () => {
  const records = twoAccentScreen({ textPx: 10 });
  const relaxed = { ...CRAFT_SCALE_FALLBACK, min_content_font_px: 8, min_data_font_px: 8 };
  for (const profile of ['ops', 'dashboard', 'web']) {
    const result = scoreCraftEvidence({ records, profile, scale: relaxed, provenance: PROVENANCE,
      expressiveness: { gradient: true, multi_accent: true, centered_hero: true } });
    assert.equal(result.scale.min_content_font_px, CRAFT_SCALE_FALLBACK.min_content_font_px, profile);
    assert.equal(result.scale.min_data_font_px, CRAFT_SCALE_FALLBACK.min_data_font_px, profile);
    assert.ok(result.scores.typography < scoreCraft(records, { scale: relaxed }).scores.typography, `${profile} keeps the floor`);
    assert.equal(result.contrast_policy, 'never-relaxed', 'a policy label; contrast is measured elsewhere');
    assert.equal(Object.hasOwn(result, 'contrast'), false);
  }
  const stricter = { ...CRAFT_SCALE_FALLBACK, min_content_font_px: 14 };
  assert.equal(scoreCraftEvidence({ records, profile: 'ops', scale: stricter, provenance: PROVENANCE }).scale.min_content_font_px, 14,
    'a stricter project floor stays');
});

test('scoreCraftEvidence rejects malformed input with TypeError', () => {
  const records = twoAccentScreen();
  const ok = { records, profile: 'ops', provenance: PROVENANCE };
  for (const input of [
    null,
    [],
    { ...ok, profile: 'landing' },
    { ...ok, profile: undefined },
    { ...ok, expressiveness: { low_contrast: true } },
    { ...ok, expressiveness: { gradient: 'yes' } },
    { ...ok, expressiveness: [] },
    { ...ok, scale: { ...CRAFT_SCALE_FALLBACK, max_accent_hues: -1 } },
    { ...ok, provenance: 'capture' },
    { ...ok, provenance: { capture_sha256: 'abc', viewport: 'desktop' } },
    { ...ok, provenance: { capture_sha256: SHA, viewport: 'wide' } },
    { ...ok, provenance: { capture_sha256: SHA, viewport: { name: 'desktop', width_px: 1280 } } },
    { ...ok, tropes: ['glow'] },
    { ...ok, tropes: 'gradient-glass' },
    { ...ok, records: [] },
    { ...ok, extra: 1 },
  ]) {
    assert.throws(() => scoreCraftEvidence(input), TypeError, JSON.stringify(input)?.slice(0, 120));
  }
});

test('scoreCraft and the existing craft constants keep their shape', () => {
  assert.equal(typeof scoreCraft, 'function');
  assert.equal(typeof craft.combineCraftScore, 'function');
  assert.equal(CRAFT_SCALE_FALLBACK.max_accent_hues, 1);
  const records = twoAccentScreen();
  assert.deepEqual(scoreCraft(records), scoreCraft(records, { scale: CRAFT_SCALE_FALLBACK }));
  assert.equal(scoreCraft(records).scores.color, 1, 'the fallback scale still allows one accent hue');
});

// ---------------------------------------------------------------------------
// Rubric document and pointers (AC-016, AC-017)
// ---------------------------------------------------------------------------

const PROFILE_CELL = (profile, id) => {
  const entry = DESIGN_REVIEW_PROFILES[profile];
  if (entry.required.includes(id)) return 'required';
  return entry.with_charts.includes(id) ? 'with charts' : 'n/a';
};

function fencedJson(text, info) {
  const pattern = new RegExp('^```' + info.replace(/ /g, '[ ]') + '\\r?\\n([\\s\\S]*?)\\r?\\n```', 'gm');
  const blocks = [...text.matchAll(pattern)];
  assert.equal(blocks.length, 1, `exactly one ${info} block`);
  return JSON.parse(blocks[0][1]);
}

test('the design review rubric documents nine dimensions with criteria, evidence, anchors and the taste split', async () => {
  const rubric = await read(RUBRIC);
  const lines = rubric.split(/\r?\n/);
  assert.match(rubric, /^[\x00-\x7F]*$/, 'rubric stays ASCII');
  assert.deepEqual(lines.filter((line) => line.length > 100), [], 'rubric lines wrap at 100 columns');
  assert.doesNotMatch(rubric, /\]\([^)]*\.mjs\)/, 'modules are named by path, never linked');
  assert.ok(rubric.includes('`_refs/shared/design-review.mjs`'));
  for (const id of NINE) {
    const section = rubric.split(`\n### ${id}\n`)[1]?.split(/\n#{2,3} /)[0];
    assert.ok(section, `section for ${id}`);
    for (const field of ['Criteria', 'Evidence', '0', '1', '2', 'Objective', 'Aesthetic']) {
      assert.match(section, new RegExp(`^- ${field}: \\S`, 'm'), `${id} ${field}`);
    }
  }
  const header = lines.indexOf('| Dimension | ops | dashboard | web |');
  assert.ok(header > 0, 'profile table');
  const table = {};
  for (const line of lines.slice(header + 2)) {
    if (!line.startsWith('|')) break;
    const [id, ...cells] = line.split('|').slice(1, -1).map((cell) => cell.trim().replaceAll('`', ''));
    table[id] = cells;
  }
  assert.deepEqual(Object.keys(table), NINE);
  for (const id of NINE) {
    assert.deepEqual(table[id], ['ops', 'dashboard', 'web'].map((profile) => PROFILE_CELL(profile, id)), id);
  }
  const flat = flatten(rubric);
  for (const phrase of [/`not-verified` > `rework` > `polish` > `pass`/, /`NOT RUN`/, /Aesthetic notes never change the verdict/,
    /desktop 1440, tablet 768 and mobile 390/, /Review stays read-only/, /never approval/, /`scoreCraftEvidence`/,
    /Contrast and accessibility floors never relax/, /`max_accent_hues`/, /`contrast_policy: 'never-relaxed'`/,
    /Contrast is verified by `checkThemeContrast` in `_refs\/design\/visual-library\/tokens\.mjs`/,
    /evidence ID of a redacted capture/, /`functional` and `aesthetic` map to `code`, `accessibility` to `accessibility` and `convention` to `consistency`/,
    /An `accessibility` `rubric_dimension` never carries the `aesthetic` classification/,
    /`unverified` means/, /`not-run` means/, /Severity decides blocking/]) {
    assert.match(flat, phrase);
  }
  assert.equal(typeof tokens.checkThemeContrast, 'function', 'the rubric names an existing contrast check');
  assert.doesNotMatch(rubric, /"ref": "\.sdcorejs\/tmp\//, 'examples cite evidence ids, not temporary capture paths');
  for (const field of ['evidence.ref', 'evidence.viewport', 'evidence.state', 'evidence.capture_sha256', 'severity', 'impact',
    'required_fix', 'uiux.verification', 'uiux.classification', 'verification_status', 'rubric_dimension', 'target', 'subject',
    'repository_id', 'subject.external_ref', 'locator', 'repairable']) {
    assert.ok(rubric.includes('| `' + field + '`'), `evidence template has a row for ${field}`);
  }
  // The dimension result table lists exactly the fields scoreDesignReview accepts, and its example validates.
  const resultTable = lines.indexOf('Each dimension result holds these fields and no others:');
  assert.ok(resultTable > 0, 'dimension result fields');
  const resultFields = [];
  for (const line of lines.slice(resultTable + 4)) {
    if (!line.startsWith('|')) break;
    resultFields.push(line.split('|')[1].trim().replaceAll('`', ''));
  }
  assert.deepEqual(resultFields, ['status', 'score', 'evidence_refs', 'aesthetic_notes', 'reason']);
  const example = JSON.parse(lines.find((line) => line.startsWith('`{"status": "not-run"')).slice(1, -1));
  const exampleResult = scoreDesignReview({ profile: 'ops', dimensions: dims('ops', { responsive: example }) });
  assert.deepEqual(exampleResult.missing, ['responsive']);
  assert.throws(() => scoreDesignReview({ profile: 'ops', dimensions: dims('ops', { responsive: { ...example, extra: 1 } }) }),
    TypeError, 'no other field is accepted');
  const ruleHeadings = new Set();
  for (const file of ['_refs/design/uiux/craft.md', '_refs/design/uiux/visual.md', '_refs/design/uiux/states.md',
    '_refs/design/uiux/forms.md', '_refs/design/uiux/navigation.md', '_refs/design/uiux/tables.md',
    '_refs/design/uiux/charts.md', '_refs/design/uiux/public-web.md', '_refs/shared/review-accessibility.md']) {
    const text = await read(file);
    for (const match of text.matchAll(/^### (UX-[A-Z0-9-]+) /gm)) ruleHeadings.add(match[1]);
  }
  for (const [ruleId] of rubric.matchAll(/UX-[A-Z0-9]+(?:-[A-Z0-9]+)+/g)) {
    assert.ok(ruleHeadings.has(ruleId), `${ruleId} exists in the UI/UX catalog`);
  }
  for (const [, link] of rubric.matchAll(/\]\((?![a-z]+:)([^)#\s]+)(?:#[^)\s]*)?\)/gi)) {
    await read(path.join(path.dirname(RUBRIC), link));
  }
});

test('the rubric examples pass and fail the finding contract exactly as documented', async () => {
  const rubric = await read(RUBRIC);
  const good = fencedJson(rubric, 'json design-finding-pass');
  const rejected = fencedJson(rubric, 'json design-finding-rejected');
  assert.equal(good.finding_version, 2);
  for (const example of [good, rejected]) assert.match(example.evidence.ref, /^capture:[a-z0-9-]+$/, 'a redacted capture id');
  assert.deepEqual(validateFindingV2(good), { ok: true, errors: [] });
  const goodResult = evaluateReviewContract(contextFor([good], [good.dimension]));
  assert.equal(goodResult.status, 'reviewed', goodResult.blockers.join('; '));
  const verdict = validateFindingV2(rejected);
  assert.equal(verdict.ok, false);
  for (const error of verdict.errors) assert.ok(flatten(rubric).includes(error), `the rubric states the rejection: ${error}`);
  assert.equal(evaluateReviewContract(contextFor([rejected])).status, 'blocked');
});

test('review guides point to the rubric and keep their budgets', async () => {
  const visual = await read('_refs/shared/review-visual-craft.md');
  assert.ok(flatten(visual).split(' ').length < 1300, 'visual craft rubric stays under 1300 words');
  // Simplify bundles this rubric and follows its Markdown links; name the design rubric by path
  // so that bundle does not grow.
  assert.ok(visual.includes('`_refs/shared/review-design-rubric.md`'));
  assert.doesNotMatch(visual, /\]\([^)]*review-design-rubric\.md\)/);
  assert.match(flatten(visual), /`scoreCraftEvidence`/);
  const design = await read('_refs/shared/review-design.md');
  assert.ok(design.includes('](review-design-rubric.md)'));
  assert.match(flatten(design), /finding contract v2/);
  assert.match(flatten(design), /`NOT RUN`/);
  const workflow = await read('_refs/shared/review-workflow.md');
  assert.ok(workflow.includes('](review-design-rubric.md)'));
  const craftRules = await read('_refs/design/uiux/craft.md');
  const section = craftRules.split('\n## Surface profiles\n')[1]?.split('\n## ')[0];
  assert.ok(section, 'craft.md has one surface profile section');
  assert.equal(craftRules.match(/^## Surface profiles$/gm).length, 1);
  assert.equal(craftRules.match(/^```json craft-constants$/gm).length, 1, 'no second constants fence');
  const flatSection = flatten(section);
  assert.ok(flatSection.includes('`_refs/shared/review-design-rubric.md`'), 'named by pack path, not linked');
  for (const phrase of [/one accent hue/, /`gradient`/, /`centered_hero`/, /`multi_accent`/, /Contrast and accessibility floors never relax/]) {
    assert.match(flatSection, phrase);
  }
  assert.ok(flatSection.split(' ').length < 120, 'the craft section stays short');
});
