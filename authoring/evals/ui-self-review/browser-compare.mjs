import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { legacyBackendControl } from './browser-legacy-backend.mjs';

const args = process.argv.slice(2);
const measureTiming = args.at(-1) === '--timing';
if (measureTiming) args.pop();
const [capturePath, baselinePackage, candidatePackage] = args;
assert.ok(capturePath && baselinePackage, 'Usage: node browser-compare.mjs <browser-output> <installed-1.1.0-package> [installed-candidate-package] [--timing]');
const output = resolve(capturePath);
const installedModule = (directory, name) => pathToFileURL(join(resolve(directory), 'skills', '_refs', 'shared', name + '.mjs')).href;
const baseline = await import(installedModule(baselinePackage, 'validation-map'));
const candidate = await import(candidatePackage ? installedModule(candidatePackage, 'validation-map') : '../../../_refs/shared/validation-map.mjs');
const { approveDecisionCoverage } = await import(installedModule(baselinePackage, 'decision-coverage'));
const pkg = JSON.parse(await readFile(join(baselinePackage, 'package.json'), 'utf8'));
assert.equal(pkg.name, 'sdcorejs-agent');
assert.equal(pkg.version, '1.1.0');
const report = JSON.parse(await readFile(join(output, 'report.json'), 'utf8'));
const manifest = JSON.parse(await readFile(join(output, 'browser-captures.json'), 'utf8'));
assert.ok(manifest.every(c => c.redactions_applied === true), 'Every attached browser capture must be sanitized');
const hash = bytes => 'sha256:v1:' + createHash('sha256').update(bytes).digest('hex');

// This is a legacy, approved behavioral criterion. Both validators get its original schema.
const refs = ['R-001', 'AC-001', 'INV-001'];
const expectedProof = 'Choosing Save and publish reports Published.';
const boundary = { kind: 'none', source_refs: refs };
const records = [
  { id: 'R-001', type: 'requirement', statement: 'An editor can publish a listing.', source: 'explicit-user',
    status: 'active', owner_repository_id: 'editor-fixture', owner_module_id: null, task_refs: ['TASK-001'] },
  { id: 'AC-001', type: 'acceptance-criterion', statement: expectedProof, behavior: 'The editor chooses Save and publish.',
    expected_result: expectedProof, verification_kind: 'automated', blocking: true, requirement_refs: ['R-001'], task_refs: ['TASK-001'] },
  { id: 'D-001', type: 'decision', statement: 'A listing can be published independently of saving a draft.',
    question: 'How should the editor choose the outcome?', selected_value: 'Separate save actions', source: 'approved-spec',
    status: 'approved', blocking: true, scope: 'repository', owner_repository_id: 'editor-fixture', rationale: 'The editor chooses the intended outcome.',
    supersedes: null, revisit_condition: null, convention_impact: { candidate: false, category: null }, downstream_refs: refs, task_refs: ['TASK-001'], validation_boundary: boundary },
  { id: 'INV-001', type: 'invariant', statement: 'Saving a draft does not publish it.',
    protected_refs: ['R-001', 'AC-001'], task_refs: ['TASK-001'], evidence_refs: ['EVIDENCE-001'] },
];
const decisions = approveDecisionCoverage({
  schema_version: 1, revision: 1, records, history: [{ revision: 1, active: records.map(({ id, type }) => ({ id, type })), tombstones: [] }],
}, { owner_repository_id: 'editor-fixture', change_ref: 'editor-publish' });
const quote = value => /^[\w./-]+$/u.test(value) ? value : "'" + value.replaceAll("'", "'\"'\"'") + "'";
const command = report.invocation.map(quote).join(' ');
const row = {
  requirement_id: 'R-001', acceptance_criterion_id: 'AC-001', invariant_refs: ['INV-001'], risk: 'Publishing the wrong listing state',
  boundary: { ...boundary, approval_ref: 'D-001' }, authorization_boundary: false, levels: ['browser-e2e'], case_ids: ['case-publish'],
  planned_command: command, command_source: 'project-doc', cwd: '.', evidence_class: 'GOLDEN', automation: 'automated', expected_proof: expectedProof,
  status: 'covered', evidence_refs: ['EVIDENCE-001'], rationale: null, owner: null, acknowledgement_required: false, module_e2e: false, module_id: null, owner_repository_id: null,
};
const coverage = baseline.projectCoverageMatrix([row]);
const receipts = report.reviews.filter(r => r.target_id === 'save-actions' && r.screen === 'Edit listing' && r.route === '/editor' && r.state === 'published');
assert.equal(receipts.length, 2, 'Compare exactly one clipped render and one repaired render');
const outcomes = [];
const inputs = [];
for (const receipt of receipts) {
  const origins = manifest.filter(c => c.evidence_ref === receipt.evidence_ref);
  assert.equal(origins.length, 1, receipt.evidence_ref);
  const [capture] = origins;
  assert.equal(capture.evidence_ref, basename(capture.evidence_ref));
  assert.equal(capture.screenshot, basename(capture.screenshot));
  const [bytes, screenshot] = await Promise.all([
    readFile(join(output, capture.evidence_ref)), readFile(join(output, capture.screenshot)),
  ]);
  assert.equal(hash(bytes), capture.evidence_hash);
  assert.equal(hash(screenshot), capture.screenshot_hash);
  assert.equal(receipt.evidence_hash, capture.evidence_hash);
  const proof = JSON.parse(bytes);
  assert.deepEqual(proof.browserCapture.observations, capture.observations);
  assert.deepEqual(receipt.observations, capture.observations);
  assert.equal(proof.measurements.outcome, 'Published');
  const duration = (Date.parse(proof.finished_at) - Date.parse(proof.started_at)) / 1000;
  assert.ok(duration >= 0);
  const { associated_HEAD_or_diff, config_fingerprint, environment_fingerprint } = capture;
  const freshness = { associated_HEAD_or_diff, config_fingerprint, environment_fingerprint };
  const run = {
    ...freshness, run_id: 'publish', command, command_source: row.command_source, cwd: row.cwd, runner: 'Playwright / Chromium ' + report.browser,
    package_manager: 'npm', environment_id: 'fixture-browser', environment_class: 'local', evidence_class: row.evidence_class, repository_id: 'editor-fixture',
    source_fingerprint: associated_HEAD_or_diff.split(':').at(-1), started_at: proof.started_at, finished_at: proof.finished_at, duration: 'PT' + duration + 'S',
    output_digest: capture.evidence_hash, passed: 1, failed: 0, skipped: 0, exit_code: 0, interrupted: false, stale: false, redactions_applied: true,
    artifacts_created: [capture.evidence_ref, capture.screenshot], artifact_hashes: { [capture.evidence_ref]: capture.evidence_hash, [capture.screenshot]: capture.screenshot_hash },
    persona_ids: [capture.persona], failed_specs: [],
  };
  const evidence = {
    schema_version: 2, source: 'sdcorejs-test', change_ref: 'editor-publish', associated_HEAD_or_diff,
    status: { planning: 'planned', authoring: 'existing', executability: 'ready', execution: 'executed', result: 'pass', evidence: 'current', documentation: 'not-requested' },
    runs: [run], cases: [{ case_id: 'case-publish', requirement_refs: ['R-001', 'AC-001'], invariant_refs: ['INV-001'],
      test_ref: 'authoring/evals/ui-self-review/browser-probes.mjs#editorAndAccess', persona_id: capture.persona, result: 'pass', evidence_run_id: 'publish' }],
    acknowledgements: [], convergence_evidence_refs: ['EVIDENCE-001'], captures: [], commands_skipped: [], blockers: [], residual_risks: [], redactions_applied: true,
    data_lifecycle: { setup_status: 'completed', cleanup_status: 'completed', residual_data_risk: 'none' },
  };
  const clipped = proof.build === 'drift';
  const stages = { click: 'UNVERIFIED', capture: clipped ? 'FAIL' : 'UNVERIFIED', review: clipped ? 'FAIL' : 'PASS' };
  for (const [stage, expectedUi] of Object.entries(stages)) {
    const current = { ...freshness, ui_captures: stage === 'click' ? [] : [capture], ui_self_review: {
      impact: 'substantial', reason: 'The editor presents distinct publication outcomes.', targets: [proof.target],
    } };
    const input = { validation_map: [row], coverage_matrix: coverage, decision_coverage: decisions, current,
      test_evidence: { ...evidence, ui_self_review: stage === 'review' ? [receipt] : [] } };
    inputs.push(input);
    const old = baseline.evaluateValidationEvidence(structuredClone(input));
    const updated = candidate.evaluateValidationEvidence(structuredClone(input));
    assert.equal(old.result, 'PASS', JSON.stringify(old.blockers));
    assert.equal(updated.ui_self_review?.status, expectedUi, JSON.stringify(updated.blockers));
    assert.equal(updated.ready, expectedUi === 'PASS');
    outcomes.push({ build: proof.build, capture_present: stage !== 'click', review_present: stage === 'review',
      behavior: proof.measurements.outcome, evidence: stage === 'click' ? null : capture.evidence_ref,
      baseline_result: old.result, candidate_result: updated.result, candidate_ui: updated.ui_self_review.status });
  }
}
assert.deepEqual([...new Set(outcomes.map(c => c.build))].sort(), ['drift', 'fixed']);
const backend_control = await legacyBackendControl(baseline, candidate);
const result = { baseline_package_version: pkg.version, browser: report.browser, outcomes, backend_control };
if (measureTiming) result.timing = compareReadinessTime(inputs, baseline, candidate);
console.log(JSON.stringify(result, null, 2));

function compareReadinessTime(inputs, baseline, candidate) {
  const validators = { baseline, candidate };
  const durations = { baseline: [], candidate: [] };
  const warmup = 100, batches = 500;
  for (let i = 0; i < warmup + batches; i++) {
    for (const arm of i % 2 === 0 ? ['baseline', 'candidate'] : ['candidate', 'baseline']) {
      const start = performance.now();
      for (const input of inputs) validators[arm].evaluateValidationEvidence(input);
      if (i >= warmup) durations[arm].push(performance.now() - start);
    }
  }
  function quantiles(measurements) {
    measurements.sort((a, b) => a - b);
    const ms = percentile => Number(measurements[Math.ceil(measurements.length * percentile) - 1].toFixed(3));
    return { median_ms: ms(0.5), p95_ms: ms(0.95) };
  }
  return { node: process.version, cases_per_batch: inputs.length, warmup_batches: warmup, measured_batches: batches,
    baseline: quantiles(durations.baseline), candidate: quantiles(durations.candidate) };
}
