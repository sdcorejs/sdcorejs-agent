// Design review benchmark (architecture PC-010, AC-019). CI never runs git: the
// recorded baseline is checked by its corpus, adapter and runner hashes, and the
// current results are computed again here.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  BENCHMARK_DIR, CASES_DIR, CASE_CLASSES, CASE_PROFILES, corpusSha256, fileSha256, gradeCase, loadCorpus,
  loadCurrentDetectors, runBenchmark, runCase, validateCase,
} from '../../authoring/evals/design-review-benchmark/run.mjs';
import { DESIGN_REVIEW_PROFILES } from '../../_refs/shared/design-review.mjs';
import { evaluateReviewContract, validateFindingV2 } from '../../_refs/shared/review-contract.mjs';
import { buildHandoffPackage } from '../../_refs/design/visual-library/handoff-package.mjs';
import { DEFAULT_THEME_BY_PROFILE } from '../../_refs/design/visual-library/library.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const read = (relative) => readFileSync(path.join(root, relative), 'utf8');
const BASELINE = JSON.parse(readFileSync(path.join(BENCHMARK_DIR, 'baseline-35917d36.json'), 'utf8'));
const corpus = loadCorpus();
const detectors = await loadCurrentDetectors();
const current = runBenchmark(corpus, detectors);

test('every case.json follows the PC-010 shape and the corpus meets the AC-019 coverage', () => {
  const names = readdirSync(CASES_DIR).sort();
  assert.deepEqual(corpus.map(({ id }) => id), names, 'every case folder loads');
  for (const entry of corpus) {
    const files = Object.keys(entry.files).filter((name) => name !== 'case.json');
    assert.deepEqual(validateCase(entry.case, files), [], entry.id);
    assert.match(Object.values(entry.files).join('\n'), /^[\x00-\x7F]*$/, `${entry.id} files stay ASCII`);
  }
  const count = (cls, profile) => corpus.filter(({ case: c }) => c.class === cls && (!profile || c.profile === profile)).length;
  assert.ok(corpus.length >= 30, `${corpus.length} cases`);
  assert.ok(count('clean') >= 8, `${count('clean')} clean cases`);
  assert.ok(count('defect') >= 16, `${count('defect')} defect cases`);
  assert.ok(count('insufficient') >= 6, `${count('insufficient')} insufficient cases`);
  for (const cls of CASE_CLASSES) for (const profile of CASE_PROFILES) assert.ok(count(cls, profile) >= 1, `${cls} ${profile}`);
  const labelled = corpus.filter(({ case: c }) => c.labels.length > 0);
  const dimensions = new Set(labelled.flatMap(({ case: c }) => c.labels.map((label) => label.rubric_dimension)));
  assert.ok(dimensions.size >= 8, `labels span ${[...dimensions].join(', ')}`);
  assert.deepEqual(new Set(labelled.map(({ case: c }) => c.profile)), new Set(CASE_PROFILES), 'labels cover every profile');

  const ruleIds = new Set();
  for (const file of ['craft', 'visual', 'states', 'forms', 'navigation', 'tables', 'charts', 'dashboards', 'public-web']) {
    for (const match of read(`_refs/design/uiux/${file}.md`).matchAll(/^### (UX-[A-Z0-9-]+) /gm)) ruleIds.add(match[1]);
  }
  for (const match of read('_refs/shared/review-accessibility.md').matchAll(/^### (UX-[A-Z0-9-]+) /gm)) ruleIds.add(match[1]);
  for (const { id, case: c } of corpus) {
    const profile = DESIGN_REVIEW_PROFILES[c.profile];
    for (const label of c.labels) {
      assert.ok(ruleIds.has(label.rule_id), `${id}: ${label.rule_id} is a catalog rule`);
      assert.ok([...profile.required, ...profile.with_charts].includes(label.rubric_dimension), `${id}: ${label.rubric_dimension} applies to ${c.profile}`);
    }
  }
});

test('validateCase rejects cases that leave the PC-010 shape', () => {
  const good = structuredClone(corpus.find(({ id }) => id === 'defect-ops-missing-state').case);
  const files = ['design.json'];
  assert.deepEqual(validateCase(good, files), []);
  const rows = [
    ['extra field', (c) => { c.notes = 'seeded'; }, /unknown case field notes/],
    ['class', (c) => { c.class = 'regression'; }, /class must be one of/],
    ['profile', (c) => { c.profile = 'landing'; }, /profile must be one of/],
    ['input kind', (c) => { c.input.kind = 'png'; }, /input must be/],
    ['input path outside the folder', (c) => { c.input.path = '../design.json'; }, /input\.path must name a file/],
    ['viewport', (c) => { c.viewports = ['wide']; }, /viewports must list/],
    ['states without data', (c) => { c.states = ['empty']; }, /states must list/],
    ['label field', (c) => { c.labels[0].severity = 'High'; }, /labels\[0\] must be/],
    ['label rule id', (c) => { c.labels[0].rule_id = 'missing-state'; }, /rule_id must be a UX rule id/],
    ['label target', (c) => { c.labels[0].target = 'component:stages'; }, /target does not follow/],
    ['label detectability', (c) => { c.labels[0].detectable = 'visual'; }, /detectable must be/],
    ['defect without a deterministic label', (c) => { c.labels[0].detectable = 'judgement'; }, /needs at least one deterministic label/],
    ['clean with a label', (c) => { c.class = 'clean'; }, /a clean case has no labels/],
  ];
  for (const [label, change, message] of rows) {
    const value = structuredClone(good);
    change(value);
    assert.ok(validateCase(value, files).some((error) => message.test(error)), `${label}: ${validateCase(value, files).join('; ')}`);
  }
  assert.ok(validateCase({ ...good, input: { kind: 'html', path: 'design.json' } }, files).some((e) => /needs capture\.json/.test(e)));
  assert.ok(validateCase({ ...good, input: { kind: 'none', path: 'design.json' } }, files).some((e) => /has no path/.test(e)));
});

test('clean cases are real content pack screens with the default theme', () => {
  const packs = [];
  for (const area of ['domains', 'dashboards', 'web']) {
    const dir = path.join(root, '_refs/design/visual-library/content-packs', area);
    for (const name of readdirSync(dir)) packs.push(...JSON.parse(readFileSync(path.join(dir, name), 'utf8')).screens);
  }
  for (const entry of corpus.filter(({ case: c }) => c.class === 'clean')) {
    assert.equal(entry.case.input.kind, 'design-json', entry.id);
    const design = JSON.parse(entry.files[entry.case.input.path]);
    assert.deepEqual(design.theme, { id: DEFAULT_THEME_BY_PROFILE[entry.case.profile] }, `${entry.id} uses the default theme`);
    assert.deepEqual(design.overrides, { tokens: {} }, `${entry.id} has no token override`);
    const screen = packs.find((s) => s.template === design.template.id && s.variant === design.template.variant &&
      JSON.stringify(s.content) === JSON.stringify(design.content));
    assert.ok(screen, `${entry.id} matches a content pack screen`);
  }
});

test('the recorded baseline is bound to this corpus, adapter and runner', () => {
  assert.equal(BASELINE.schema_version, 1);
  assert.match(BASELINE.commit, /^35917d36[0-9a-f]{32}$/);
  assert.equal(corpusSha256(CASES_DIR), BASELINE.corpus_sha256, 'corpus changed: regenerate the baseline with the adapter');
  assert.equal(fileSha256(path.join(BENCHMARK_DIR, 'baseline-adapter.mjs')), BASELINE.adapter_sha256, 'adapter changed');
  assert.equal(fileSha256(path.join(BENCHMARK_DIR, 'run.mjs')), BASELINE.runner_sha256, 'runner changed');
  assert.equal(BASELINE.results.detectors, 'baseline-35917d36');
  assert.deepEqual(BASELINE.results.cases.map(({ id }) => id), corpus.map(({ id }) => id));
});

test('current detectors are not worse than the baseline in any class', () => {
  const now = current.classes;
  const then = BASELINE.results.classes;
  assert.ok(now.clean.correct >= then.clean.correct, 'clean cases');
  assert.ok(now.clean.false_positives <= then.clean.false_positives, 'clean false positives');
  assert.ok(now.defect.recall >= then.defect.recall, `defect recall ${now.defect.recall} vs ${then.defect.recall}`);
  assert.ok(now.defect.false_positives <= then.defect.false_positives, 'defect false positives');
  assert.ok(now.insufficient.accuracy >= then.insufficient.accuracy, 'insufficient-evidence accuracy');
});

test('current detectors reach recall 0.9 on deterministic labels, no clean false positive, and NOT RUN on insufficient evidence', () => {
  const { clean, defect, insufficient } = current.classes;
  assert.ok(defect.verified_recall >= 0.9, `verified recall ${defect.verified_recall}`);
  assert.deepEqual(clean.unchecked, []);
  assert.ok(defect.recall >= 0.9, `recall ${defect.recall}; misses: ${defect.misses.join('; ')}`);
  assert.equal(clean.false_positives, 0);
  assert.equal(clean.correct, clean.cases);
  assert.equal(insufficient.correct, insufficient.cases);
  assert.deepEqual(current.fixture_errors, [], 'no clean or defect input drifted from the library');
  for (const item of current.cases) {
    assert.deepEqual(item.unmapped_errors, [], `${item.id} has no unmapped detector error`);
    if (item.class !== 'insufficient') {
      assert.deepEqual(item.design_errors, [], `${item.id} validates`);
      assert.deepEqual(item.capture_errors, [], `${item.id} capture is scored`);
    }
    if (item.class === 'insufficient') {
      assert.equal(item.verdict, 'not-verified', item.id);
      assert.equal(item.verified_findings, 0, item.id);
      assert.deepEqual(item.verified_dimensions, [], `${item.id} verifies no dimension`);
    }
  }
  const judgement = corpus.flatMap(({ case: c }) => c.labels).filter((label) => label.detectable === 'judgement').length;
  assert.ok(judgement > 0, 'the corpus carries judgement labels');
  assert.equal(defect.deterministic_labels, corpus.filter(({ case: c }) => c.class === 'defect')
    .flatMap(({ case: c }) => c.labels).filter((label) => label.detectable === 'deterministic').length, 'judgement labels are not scored');
});

test('the runner is deterministic and its findings satisfy finding contract v2', () => {
  assert.deepEqual(runBenchmark(loadCorpus(), detectors), current, 'two runs are deep-equal');
  assert.deepEqual(JSON.parse(JSON.stringify(current)), current, 'plain JSON output');
  const findings = corpus.flatMap((entry) => runCase(entry, detectors).findings);
  assert.ok(findings.length >= 9);
  for (const finding of findings) assert.deepEqual(validateFindingV2(finding), { ok: true, errors: [] }, finding.id);
  const review = evaluateReviewContract({ schema_version: 1, subject_track: 'design', review_profile: 'design', mode: 'read-only',
    dimensions: ['ALL'], write_actions: [], reported_findings: findings });
  assert.equal(review.status, 'reviewed', review.blockers.join('; '));
  assert.ok(review.findings.every((finding) => finding.repairable === false), 'benchmark subjects are external and never repaired');
});

test('the PC-010 match rule needs the same rubric dimension, rule id and target', () => {
  const entry = { case: { id: 'match-rule', class: 'defect', profile: 'ops', labels: [
    { rubric_dimension: 'interaction', rule_id: 'UX-CRAFT-10', target: 'region:queue', detectable: 'deterministic' },
    { rubric_dimension: 'hierarchy', rule_id: 'UX-CRAFT-07', target: 'region:toolbar', detectable: 'judgement' },
  ] } };
  const finding = (rubricDimension, ruleId, target) => ({ rubric_dimension: rubricDimension, target, verification_status: 'verified',
    uiux: { classification: 'functional', rule_id: ruleId } });
  const grade = (findings) => gradeCase(entry, { id: 'match-rule', verdict: 'not-verified', verified_dimensions: [], findings,
    unmapped_errors: [], design_errors: [], capture_errors: [] });
  assert.equal(grade([finding('interaction', 'UX-CRAFT-10', 'region:queue')]).correct, true);
  for (const near of [finding('task', 'UX-CRAFT-10', 'region:queue'), finding('interaction', 'UX-STATE-DATA', 'region:queue'),
    finding('interaction', 'UX-CRAFT-10', 'region:table')]) {
    const graded = grade([near]);
    assert.equal(graded.correct, false, JSON.stringify(near));
    assert.equal(graded.false_positives.length, 1, 'an unmatched objective finding is a false positive');
  }
  const judged = grade([finding('interaction', 'UX-CRAFT-10', 'region:queue'), finding('hierarchy', 'UX-CRAFT-07', 'region:toolbar')]);
  assert.deepEqual(judged.false_positives, [], 'a finding that matches a judgement label is not a false positive');
  assert.equal(judged.deterministic_labels, 1);
  const aesthetic = grade([finding('interaction', 'UX-CRAFT-10', 'region:queue'),
    { ...finding('hierarchy', 'UX-CRAFT-02', 'region:header'), uiux: { classification: 'aesthetic', rule_id: 'UX-CRAFT-02' } }]);
  assert.deepEqual(aesthetic.false_positives, [], 'aesthetic notes are not objective findings');
});

test('a clean or defect input that drifts from the library fails loudly instead of counting as a miss', () => {
  const byId = (id) => structuredClone(corpus.find((entry) => entry.id === id));
  // A region renamed in the catalog leaves the old key in a fixture.
  const clean = byId('clean-dashboard-sales');
  const design = JSON.parse(clean.files['design.json']);
  const [renamed] = Object.keys(design.content.regions).filter((id) => id !== 'header');
  design.content.regions[`${renamed}-old`] = design.content.regions[renamed];
  delete design.content.regions[renamed];
  clean.files['design.json'] = JSON.stringify(design);
  // A capture taken from another page leaves the craft records unscored.
  const defect = byId('defect-ops-accent-hue');
  const capture = JSON.parse(defect.files['capture.json']);
  delete capture.provenance;
  defect.files['capture.json'] = JSON.stringify(capture);
  const drifted = runBenchmark([clean, defect], detectors);
  for (const item of drifted.cases) {
    assert.equal(item.correct, false, item.id);
    assert.ok(item.fixture_errors.length > 0, `${item.id} lists its fixture errors`);
  }
  assert.ok(drifted.cases[0].fixture_errors.every((error) => error.startsWith('design: ')));
  assert.match(drifted.cases[1].fixture_errors.join('\n'), /^capture: craft scoring returned /m);
  assert.equal(drifted.classes.clean.correct, 0, 'a drifted clean case is not a silent pass');
  assert.ok(drifted.fixture_errors.length >= 2 && drifted.fixture_errors.some((error) => error.startsWith('clean-dashboard-sales: ')));
  // Insufficient cases exist to carry inputs that cannot be checked.
  const insufficient = runBenchmark([byId('insufficient-web-unknown-template'), byId('insufficient-ops-mismatched-capture')], detectors);
  assert.deepEqual(insufficient.fixture_errors, []);
  assert.ok(insufficient.cases.every((item) => item.correct && item.design_errors.length + item.capture_errors.length > 0));
});

test('the runner stays offline and model-free (B-004)', () => {
  const runner = read('authoring/evals/design-review-benchmark/run.mjs');
  for (const pattern of [/child_process/, /\bfetch\s*\(/, /node:https?\b/, /node:net\b/, /playwright/i, /chromium/i, /openai|anthropic/i,
    /Math\.random/, /Date\.now|new Date/]) {
    assert.doesNotMatch(runner, pattern);
  }
  const adapter = read('authoring/evals/design-review-benchmark/baseline-adapter.mjs');
  assert.match(adapter, /execFileSync\('git', \['show'/, 'the adapter reads the baseline with git show');
  assert.match(adapter, /os\.tmpdir\(\)/);
  assert.doesNotMatch(adapter, /\bfetch\s*\(|node:https?\b|playwright/i);
  const self = readFileSync(fileURLToPath(import.meta.url), 'utf8');
  assert.doesNotMatch(self, /^import[^;]*baseline-adapter/m, 'CI never imports the adapter');
  assert.doesNotMatch(self, /import\(\s*['"][^'"]*baseline-adapter/, 'CI never imports the adapter');
  assert.doesNotMatch(self, /from ['"]node:child_process['"]|import\(['"]node:child_process/, 'CI never runs git');
});

test('an unverified match and an unchecked clean case cannot pass as reviewed', () => {
  const defect = corpus.find(entry => entry.case.class === 'defect');
  const result = runCase(defect, detectors);
  const downgraded = gradeCase(defect, { ...result, findings: result.findings.map(f => ({ ...f, verification_status: 'not-verified' })) });
  assert.ok(downgraded.detected.length > 0);
  assert.deepEqual(downgraded.verified_detected, []);
  assert.equal(downgraded.correct, false);
  const clean = corpus.find(entry => entry.case.class === 'clean');
  const unchecked = gradeCase(clean, { ...runCase(clean, detectors), verified_dimensions: [], findings: [] });
  assert.equal(unchecked.checked, false);
  assert.equal(unchecked.correct, false);
  const empty = runBenchmark(corpus, { id: 'empty' });
  assert.equal(empty.classes.clean.unchecked.length, empty.classes.clean.cases);
  assert.equal(empty.classes.clean.correct, 0);
  assert.equal(empty.classes.defect.verified_recall, 0);
});

test('a clean case with an undrawable selected modifier is no longer verified', async () => {
  const { catalogDesigns } = await import('../../_refs/design/visual-library/render-template.mjs');
  const entry = structuredClone(corpus.find(e => e.case.class === 'clean' && e.case.input.kind === 'design-json' && e.case.profile === 'ops'));
  const { design } = catalogDesigns().find(d => d.template.id === 'op-approval-inbox');
  delete design.content.regions.decision.actions;
  design.state.modifiers = ['saving'];
  entry.files[entry.case.input.path] = JSON.stringify(design);
  const result = runCase(entry, detectors);
  assert.match(result.design_errors.join(), /modifier saving/i);
  const localized = { ...design, locale: 'fr', labels: {}, state: { base: 'loading', modifiers: [] } };
  entry.files[entry.case.input.path] = JSON.stringify(localized);
  assert.match(runCase(entry, detectors).design_errors.join(), /loading/);
  assert.ok(!result.verified_dimensions.includes('feasibility'));
  assert.equal(gradeCase(entry, result).correct, false);
});

test('clean verdicts respect strict handoff rendering at the hero action length boundary', () => {
  for (const length of [24, 25]) {
    const entry = structuredClone(corpus.find(c => c.id === 'clean-web-saas'));
    const path = entry.case.input.path;
    const design = JSON.parse(entry.files[path]);
    design.library_revision = detectors.design.libraryRevision();
    design.content.regions.header.primary = 'x'.repeat(length);
    entry.files[path] = JSON.stringify(design);
    if (length === 24) assert.doesNotThrow(() => buildHandoffPackage(design));
    else assert.throws(() => buildHandoffPackage(design), /primary must be 1 to 24/);
    const result = runCase(entry, detectors);
    assert.equal(gradeCase(entry, result).correct, length === 24);
    if (length === 25) assert.match(JSON.stringify(result), /primary must be 1 to 24/);
  }
});
