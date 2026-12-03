import assert from 'node:assert/strict';
import { exec, execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { buildPortableHandoff, projectRuntimeContext, renderUserProjection, validateRequiredHandoffFields } from '../../_refs/harness/runtime-policy.mjs';
import * as review from '../../_refs/shared/review-contract.mjs';
import { evaluateRiskAssessment, requiredRiskCategories } from '../../_refs/shared/review-risk-contract.mjs';
import { projectTestFixture } from './support/test-track-forward-harness.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const fingerprint = bytes => 'sha256:v1:' + hash(bytes);
const testConsumers = ['sdcorejs-review', 'sdcorejs-ship'];
const reviewConsumers = ['sdcorejs-repair-loop', 'sdcorejs-ship'];
const governance = {
  decision_coverage: { schema_version: 1, records: [{ id: 'DEC-1' }] },
  goal_backward_review: { goals: [{ id: 'GOAL-1' }] },
  architecture_gate: { required: false, status: 'not-applicable', rationale: 'Existing unit boundary' },
  architecture_context: null,
  validation_map: [{ case_id: 'denial', decision_refs: ['DEC-1'] }],
};

async function localFixture(t, shouldPass, counts) {
  const cwd = await mkdtemp(path.join(tmpdir(), 'scoped-test-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const owner = 'fixture/unit-tests';
  const script = counts ? 'node --test --test-reporter=tap --test-reporter-destination=fixture.tap --experimental-test-isolation=none fixture.test.mjs' : 'node --test fixture.test.mjs';
  const pkg = JSON.stringify({ name: 'unit-tests', private: true, scripts: { test: script } });
  const source = counts
    ? "import test from 'node:test';\nimport assert from 'node:assert/strict';\n" +
      "test('addition', { skip: " + (counts === 'all-skipped') + " }, () => assert.equal(2 + 2, 4));\n" +
      "test('unavailable fixture', { skip: true }, () => {});\n"
    : "import assert from 'node:assert/strict';\nassert.equal(2 + 2, " + (shouldPass ? '4' : '5') + ');\n';
  await Promise.all([
    writeFile(path.join(cwd, 'package.json'), pkg), writeFile(path.join(cwd, 'package-lock.json'), '{}'),
    writeFile(path.join(cwd, 'fixture.test.mjs'), source),
  ]);
  const current = {
    repository_id: owner,
    associated_HEAD_or_diff: fingerprint(pkg + source),
    source_fingerprint: hash(source),
    config_fingerprint: fingerprint(pkg),
    environment_fingerprint: fingerprint([process.platform, process.arch, process.version].join('/')),
  };
  const projected = await projectTestFixture(cwd, {
    standalone: true, action: 'run-only', level: 'unit', environment: 'local',
    ownerRepositoryId: owner, associatedHeadOrDiff: current.associated_HEAD_or_diff,
  });
  const context = projected.test_context;
  assert.equal(context.classification.evidence_scope, 'local-run');
  assert.equal(context.scope.owner_repository_id, owner);
  assert.equal(context.change.associated_HEAD_or_diff, current.associated_HEAD_or_diff);
  const [command] = context.execution.commands_planned;
  assert.equal(command, 'npm test');
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const actual = await promisify(exec)(command, { cwd: context.execution.working_directory, env })
    .then(output => ({ ...output, exitCode: 0 }), error => ({ ...error, exitCode: error.code }));
  assert.equal(actual.exitCode, shouldPass ? 0 : 1, actual.stdout + actual.stderr);
  context.execution.commands_run = [command];
  const output = counts ? await readFile(path.join(cwd, 'fixture.tap'), 'utf8') : actual.stdout + actual.stderr;
  const run = {
    ...current, run_id: 'run-1', command, cwd, command_source: context.runner.command_sources[0],
    runner: context.runner.runner_name, environment_id: context.environment.environment_id,
    exit_code: actual.exitCode, output_digest: fingerprint(output),
    stale: false, interrupted: false, redactions_applied: true,
  };
  if (counts) {
    for (const [key, label] of [['passed', 'pass'], ['failed', 'fail'], ['skipped', 'skipped']]) {
      const match = output.match(new RegExp('^# ' + label + ' (\\d+)$', 'mu'));
      assert.ok(match, 'Missing TAP summary for ' + label);
      run[key] = Number(match[1]);
    }
  }
  const testEvidence = {
    ...projected.test_evidence, associated_HEAD_or_diff: current.associated_HEAD_or_diff,
    status: { ...projected.test_evidence.status, execution: 'executed', result: shouldPass ? 'pass' : 'fail', evidence: 'current' },
    runs: [run],
  };
  return { contextType: 'test_context', context, current, testEvidence };
}

test('standalone run-only v2 reports the observed command and exit locally on native and portable hosts', async t => {
  for (const shouldPass of [true, false]) {
    const fixture = await localFixture(t, shouldPass);
    for (const consumer of testConsumers) {
      const args = { ...fixture, consumer, stateDelta: { status: 'complete' }, projection: { status: 'accepted' } };
      for (const capabilityStatus of ['supported', 'unsupported', 'unknown']) {
        const result = projectRuntimeContext({ ...args, capabilityStatus });
        assert.equal(result.handoff_mode, 'local-only');
        assert.equal(result.authoritative_context, null);
        assert.equal(result.portable_handoff, null);
        assert.equal(result.user_projection.status, shouldPass ? 'pass' : 'fail');
        assert.match(result.user_projection.outcome, /local.*governed/i);
        assert.deepEqual(result.user_projection.evidence, fixture.testEvidence.runs);
        const rendered = renderUserProjection(result.user_projection);
        for (const field of ['command', 'cwd', 'repository_id', 'associated_HEAD_or_diff', 'output_digest']) {
          assert.ok(rendered.includes(fixture.testEvidence.runs[0][field]), field);
        }
        assert.ok(rendered.includes('exit_code: ' + fixture.testEvidence.runs[0].exit_code));
        assert.equal(result.user_projection.validation_map, undefined);
        assert.equal(result.user_projection.convergence_evidence_refs, undefined);
      }
      assert.match(validateRequiredHandoffFields(args).join(' '), /local.*governed/i);
      assert.throws(() => buildPortableHandoff(args), /local.*governed/i);
    }
  }
});

test('unverified, mismatched, interrupted and historical local runs cannot claim current results', async t => {
  const fixture = await localFixture(t, true);
  const mutants = [
    a => { delete a.current; }, a => { a.current.repository_id = 'other'; },
    a => { a.testEvidence.schema_version = 1; }, a => { a.testEvidence.source = 'other'; },
    a => { a.testEvidence.associated_HEAD_or_diff = 'old'; }, a => { a.currentHeadOrDiff = 'other'; },
    a => { a.testEvidence.status.result = 'fail'; }, a => { a.testEvidence.runs = []; },
    a => { a.testEvidence.runs[0].repository_id = 'other'; }, a => { a.testEvidence.runs[0].cwd += '/other'; },
    a => { a.testEvidence.runs[0].command = 'npm run lint'; }, a => { a.testEvidence.runs[0].exit_code = 1; },
    a => { a.testEvidence.runs[0].stale = true; }, a => { a.testEvidence.runs[0].interrupted = true; },
    a => { a.testEvidence.runs[0].environment_id = 'staging'; }, a => { a.context.execution.commands_run = []; },
    ...['associated_HEAD_or_diff', 'source_fingerprint', 'config_fingerprint', 'environment_fingerprint', 'output_digest']
      .map(field => a => { delete a.testEvidence.runs[0][field]; }),
    a => { a.testEvidence.convergence_evidence_refs = ['accepted']; },
    a => { a.context.execution.commands_skipped = ['npm test']; }, a => { a.testEvidence.status.executability = 'blocked'; },
    a => { a.context.auth.blockers = ['Missing persona']; }, a => { a.testEvidence.redactions_applied = false; },
  ];
  for (const mutate of mutants) {
    const args = { ...structuredClone(fixture), consumer: 'sdcorejs-ship' };
    mutate(args);
    for (const capabilityStatus of ['supported', 'unknown']) {
      const result = projectRuntimeContext({ ...args, capabilityStatus });
      assert.equal(result.handoff_mode, 'local-only');
      assert.equal(result.user_projection.status, 'unverified', String(mutate));
      assert.ok(result.user_projection.blockers.length, String(mutate));
    }
  }
  const planned = structuredClone(fixture);
  planned.context.execution.commands_run = [];
  delete planned.testEvidence;
  assert.equal(projectRuntimeContext({ ...planned, consumer: 'sdcorejs-review' }).user_projection.status, 'not-run');
});

test('local results require an identified runner and a local environment with no required services or data blockers', async t => {
  const fixture = await localFixture(t, true);
  const invalidEvidence = [
    a => { delete a.context.runner.runner_name; delete a.testEvidence.runs[0].runner; },
    a => { a.context.runner.runner_name = 'unknown'; a.testEvidence.runs[0].runner = 'unknown'; },
    a => { a.context.scope.owner_repository_id = 'unknown'; a.current.repository_id = 'unknown'; a.testEvidence.runs[0].repository_id = 'unknown'; },
    a => { a.context.environment.environment_id = 'unknown'; a.testEvidence.runs[0].environment_id = 'unknown'; },
    a => { a.testEvidence.runs[0].environment_class = 'production'; },
    a => { a.testEvidence.runs[0].evidence_class = 'FULL_E2E'; },
    a => { a.context.data.blockers = ['Shared database ownership unresolved']; },
  ];
  const invalidScope = [
    c => { c.environment.required_services = ['postgres:shared']; },
    c => { c.classification.environment_class = 'production'; },
  ];
  for (const consumer of testConsumers) {
    for (const capabilityStatus of ['supported', 'unknown']) {
      for (const change of invalidEvidence) {
        const args = { ...structuredClone(fixture), consumer, capabilityStatus };
        change(args);
        const result = projectRuntimeContext(args);
        assert.equal(result.user_projection.status, 'unverified', String(change));
        assert.ok(result.user_projection.blockers.length);
      }
      for (const change of invalidScope) {
        const args = { ...structuredClone(fixture), consumer, capabilityStatus };
        change(args.context);
        assert.throws(() => projectRuntimeContext(args), /local/i, String(change));
        assert.throws(() => buildPortableHandoff(args), /local/i);
      }
    }
  }
});

test('local v2 renders observed counts, preserves unreported counts, and rejects positive claims for failure or wholly skipped runs', async t => {
  const mixed = await localFixture(t, true, 'mixed');
  const onlySkipped = await localFixture(t, true, 'all-skipped');
  const actual = mixed.testEvidence.runs[0];
  assert.deepEqual([actual.passed, actual.failed, actual.skipped], [1, 0, 1]);
  assert.deepEqual([onlySkipped.testEvidence.runs[0].passed, onlySkipped.testEvidence.runs[0].skipped], [0, 2]);
  for (const capabilityStatus of ['supported', 'unsupported', 'unknown']) {
    const project = (fixture, consumer = 'sdcorejs-ship') => projectRuntimeContext({ ...fixture, consumer, capabilityStatus }).user_projection;
    for (const consumer of testConsumers) {
      const report = project(mixed, consumer);
      assert.equal(report.status, 'pass');
      assert.deepEqual(report.evidence[0], actual);
      assert.ok(renderUserProjection(report).includes('skipped: 1'));
      assert.equal(project(onlySkipped, consumer).status, 'unverified');
    }
    for (const change of [
      e => { e.runs[0].failed = 1; }, e => { e.runs[0].failed_specs = ['fixture.test.mjs']; },
      e => { e.runs[0].skipped = -1; }, e => { e.runs[0].passed = '1'; },
      e => { e.cases = [{ case_id: 'addition', result: 'fail', evidence_run_id: actual.run_id }]; },
    ]) {
      const changed = structuredClone(mixed);
      change(changed.testEvidence);
      assert.equal(project(changed).status, 'unverified', String(change));
    }
    const unknown = structuredClone(mixed);
    delete unknown.testEvidence.runs[0].passed;
    unknown.testEvidence.runs[0].failed = null;
    delete unknown.testEvidence.runs[0].skipped;
    const report = project(unknown);
    assert.equal(report.status, 'pass');
    assert.equal(Object.hasOwn(report.evidence[0], 'passed'), false);
    assert.equal(report.evidence[0].failed, null);
    assert.equal(Object.hasOwn(report.evidence[0], 'skipped'), false);
  }
});

test('governed v2 retains every original prerequisite and a local marker cannot downgrade a different source or mode', async t => {
  const fixture = await localFixture(t, true);
  for (const consumer of testConsumers) {
    const args = { contextType: 'test_context', consumer, context: structuredClone(fixture.context) };
    delete args.context.classification.evidence_scope;
    for (const name of Object.keys(governance)) {
      assert.match(validateRequiredHandoffFields(args).join(' '), new RegExp(name));
    }
    Object.assign(args.context, governance);
    args.context.change.source_plan = 'plan:unit-boundary';
    for (const [field, expected] of Object.entries(governance)) {
      assert.deepEqual(buildPortableHandoff(args).authoritative[field], expected);
      const damaged = structuredClone(args);
      delete damaged.context[field];
      assert.throws(() => projectRuntimeContext({ ...damaged, capabilityStatus: 'supported' }), new RegExp(field));
    }
    for (const mutate of [
      c => { c.source = 'sdcorejs-review'; }, c => { c.schema_version = 1; },
      c => { c.classification.test_action = 'plan'; }, c => { c.environment.class = 'production'; },
      c => { c.change.source_plan = 'approved-plan'; }, c => { c.validation_map = []; },
      c => { c.scope.test_levels = ['browser-e2e']; }, c => { c.auth.required = true; },
    ]) {
      const mixed = { ...fixture, context: structuredClone(fixture.context), consumer };
      mutate(mixed.context);
      assert.throws(() => projectRuntimeContext({ ...mixed, capabilityStatus: 'supported' }), /local/i);
      assert.throws(() => buildPortableHandoff(mixed), /local/i);
    }
  }
});

async function reviewFixture() {
  const subject = 'test/e2e/fixtures/review-behavior/protection-server.mjs';
  const source = await readFile(path.join(root, subject));
  const revision = (await promisify(execFile)('git', ['rev-parse', 'HEAD'], { cwd: root })).stdout.trim();
  const diff = fingerprint(source);
  const dimensions = ['security'];
  const owner = 'sdcorejs/sdcorejs-agent';
  const input = {
    schema_version: 1, subject_track: 'general', review_profile: 'general', mode: 'read-only', write_actions: [],
    owner_repository_id: owner, execution_host_repository_id: owner, current_revision_map: { [owner]: revision },
    current_diff_hash: diff, dimensions, reported_findings: [], review_baseline_version: 1,
    risk_assessment: { schema_version: 1, repository_id: owner, revision, diff_hash: diff, dimensions,
      categories: ['protection', 'test-adequacy'].map(category => ({
        category, status: 'no-evidence', reason: 'Request included no evidence for ' + category, finding_refs: [],
      })) },
  };
  const report = {
    ...structuredClone(governance), source: 'sdcorejs-review', track: 'general', review_profile: 'general',
    track_profile: 'general', dimensions, review_mode: 'table', file_scope: [subject],
    approved_frontend_architecture: { status: 'not-applicable' }, refs_loaded: [], refs_skipped: [],
    package_manager: 'npm', probes_run: [], probes_skipped: [], test_evidence_summary: { status: 'not-run' },
    convergence_findings: { architecture: { status: 'not-applicable' } }, repair_gate_mapping: { confirm: 'semantic' },
    artifact_identity: { owner_repository_id: owner, owner_module_id: null, execution_host_repository_id: owner },
    source_revision_map: { [owner]: revision }, current_diff_hash: diff, findings: [], finding_ids: [],
  };
  const line = source.toString().split('\n').findIndex(text => text.includes('if (enforce)')) + 1;
  assert.ok(line > 0);
  return { input, report, subject, line };
}

test('real Review coverage and both no-evidence reasons survive projection and fresh consumer validation', async () => {
  const { input, report } = await reviewFixture();
  const evaluated = review.evaluateReviewContract(input);
  assert.equal(evaluated.status, 'reviewed');
  assert.equal(evaluated.risk_coverage, 'incomplete');
  assert.equal(evaluated.risk_gaps.length, 2);
  // The ordinary producer already has evaluator inputs and the evaluated outcome.
  const context = { ...report, mode: input.mode, write_actions: input.write_actions, risk_assessment: input.risk_assessment,
    review_baseline_version: 1, risk_coverage: evaluated.risk_coverage, risk_gaps: evaluated.risk_gaps };
  for (const consumer of reviewConsumers) {
    const args = { contextType: 'review_context', consumer, context };
    const portable = buildPortableHandoff(args);
    assert.equal(portable.current_HEAD_or_diff, input.current_diff_hash);
    for (const received of [
      portable.authoritative,
      projectRuntimeContext({ ...args, capabilityStatus: 'supported' }).authoritative_context,
      projectRuntimeContext({ ...args, capabilityStatus: 'unknown' }).portable_handoff.authoritative,
    ]) {
      for (const field of ['source', 'track', 'review_profile', 'dimensions', 'artifact_identity', 'source_revision_map',
        'current_diff_hash', 'review_baseline_version', 'risk_assessment', 'risk_coverage', 'risk_gaps']) {
        assert.deepEqual(received[field], context[field], field);
      }
      assert.deepEqual(validateRequiredHandoffFields({ ...args, context: received }), []);
      assert.deepEqual(buildPortableHandoff({ ...args, context: received }).authoritative, portable.authoritative);
    }
    for (const claim of [{ risk_coverage: 'complete' }, { risk_gaps: [] }, { status: 'reviewed-complete' }]) {
      assert.throws(() => buildPortableHandoff({ ...args, stateDelta: claim }), /risk|coverage/i);
      assert.throws(() => projectRuntimeContext({ ...args, capabilityStatus: 'supported', projection: claim }), /risk|coverage/i);
    }
  }
});

test('evaluated findings and risk links round-trip while forged coverage, identity and freshness fail closed', async () => {
  const { input, report, subject, line } = await reviewFixture();
  input.owner_module_id = 'authorization';
  input.execution_host_repository_id = 'fixture/portal';
  input.portal_pinned_module_revision_map = { authorization: input.risk_assessment.revision };
  report.artifact_identity.owner_module_id = input.owner_module_id;
  report.artifact_identity.execution_host_repository_id = input.execution_host_repository_id;
  const finding = { id: 'R1', kind: 'security', dimension: 'security', severity: 'High', repository_id: input.owner_repository_id,
    locator: subject + ':' + line, evidence: 'Fixture authorization boundary', impact: 'Wrong subject can read data',
    required_fix: 'Validate ownership', risk: { category: 'protection', path: subject, semantic_role: 'ownership',
      trigger: 'Different owner', rule_source: 'Owner contract', test_gap: 'Missing denied assertion', root_cause: 'missing-owner', confidence: 'high' } };
  input.reported_findings = [finding];
  input.risk_assessment.categories[0] = { category: 'protection', status: 'checked', rule_source: 'Owner contract',
    confidence: 'high', evidence: [{ path: subject, line, revision: input.risk_assessment.revision, diff_hash: input.current_diff_hash }],
    finding_refs: [finding.id] };
  input.risk_assessment.categories[1] = { category: 'test-adequacy', status: 'not-applicable', reason: 'Independent test inventory excluded', finding_refs: [] };
  delete report.findings; delete report.finding_ids;
  const context = review.buildReviewHandoffContext(report, input);
  for (const consumer of reviewConsumers) {
    const args = { contextType: 'review_context', consumer, context };
    const received = buildPortableHandoff(args).authoritative;
    assert.equal(received.risk_coverage, 'complete');
    assert.deepEqual(received.artifact_identity, report.artifact_identity);
    assert.deepEqual(received.portal_pinned_module_revision_map, input.portal_pinned_module_revision_map);
    assert.deepEqual(received.risk_assessment.categories[0].finding_refs, ['R1']);
    assert.deepEqual(received.findings, [finding]);
    assert.deepEqual(received.finding_ids, ['R1']);
    for (const mutate of [
      c => { c.source = 'sdcorejs-test'; }, c => { c.mode = 'write'; }, c => { c.write_actions = ['edit']; },
      c => { c.review_profile = 'design'; }, c => { c.artifact_identity.owner_repository_id = 'other'; },
      c => { c.source_revision_map[input.owner_repository_id] = 'stale'; }, c => { c.current_diff_hash = 'stale'; },
      c => { c.portal_pinned_module_revision_map.authorization = 'old'; },
      c => { c.dimensions = ['performance']; }, c => { c.findings = []; }, c => { c.finding_ids = []; },
      c => { c.review_baseline_version = 2; }, c => { delete c.risk_assessment; },
      c => { c.risk_gaps = [{ category: 'unrelated' }]; }, c => { c.risk_coverage = 'incomplete'; },
    ]) {
      const changed = structuredClone(received);
      mutate(changed);
      assert.throws(() => buildPortableHandoff({ ...args, context: changed }), undefined, String(mutate));
      assert.throws(() => projectRuntimeContext({ ...args, context: changed, capabilityStatus: 'supported' }), undefined, String(mutate));
    }
    for (const capabilityStatus of ['supported', 'unknown']) {
      assert.throws(() => projectRuntimeContext({ ...args, capabilityStatus, currentHeadOrDiff: 'stale' }), /diff|revision/i);
    }
    assert.throws(() => buildPortableHandoff({ ...args, currentHeadOrDiff: 'stale' }), /diff|revision/i);
  }
  for (const change of [
    { track: 'design' }, { dimensions: ['performance'] }, { source_revision_map: { [input.owner_repository_id]: 'stale' } },
    { artifact_identity: { owner_repository_id: 'other' } }, { artifact_identity: { owner_module_id: 'other' } },
    { portal_pinned_module_revision_map: { authorization: 'old' } }, { findings: [] }, { risk_coverage: 'incomplete' },
  ]) assert.throws(() => review.buildReviewHandoffContext({ ...report, ...change }, input));
  assert.throws(() => review.buildReviewHandoffContext(report, { ...input, mode: 'write' }));
  assert.throws(() => review.buildReviewHandoffContext(report, { ...input, write_actions: undefined }));
  const withoutPlan = review.buildReviewHandoffContext({}, input);
  for (const field of Object.keys(governance)) assert.equal(Object.hasOwn(withoutPlan, field), false);
  assert.throws(() => buildPortableHandoff({
    contextType: 'review_context', consumer: 'sdcorejs-ship', context: withoutPlan,
  }), /validation_map/);
});

test('a historical review passes through both channels as unknown, and a new baseline cannot borrow that fallback', async () => {
  const { report } = await reviewFixture();
  for (const consumer of reviewConsumers) {
    const args = { contextType: 'review_context', consumer, context: report };
    assert.equal(buildPortableHandoff(args).authoritative.risk_coverage, 'unknown');
    assert.equal(projectRuntimeContext({ ...args, capabilityStatus: 'supported' }).authoritative_context.risk_coverage, 'unknown');
    for (const fragment of [{ reviewed_complete: true }, { risk_coverage: 'complete' }, { review_baseline_version: 1 }]) {
      assert.throws(() => buildPortableHandoff({ ...args, context: { ...report, ...fragment } }));
    }
  }
});

test('the evaluated read-only convention context reaches Ship and Repair with its exact policy, scope and provenance', async () => {
  const { input, report, subject } = await reviewFixture();
  const owner = input.owner_repository_id;
  const convention = {
    schema_version: 1, mode: 'read-only', write_actions: [], redaction: { applied: true },
    scope: { repositories: [owner], modules: [], files: [subject], boundaries: ['server'], change_ref: null },
    policy: { status: 'valid', path: '.sdcorejs/conventions/policy.yaml', capture_mode: 'after-review' },
    loaded_rules: { accepted: [], observed: [], conflicted: [], stale: [], deprecated: [], invalid: [] },
    findings: {}, candidates: [], ownership: { execution_host_repository_id: owner, target_owner_repository_ids: [owner] },
    persistence: { authorized: false, performed: false, target_paths: [] },
  };
  const withConventions = { ...input, convention_context: convention };
  assert.equal(review.evaluateReviewContract(withConventions).status, 'reviewed');
  const projected = review.buildReviewHandoffContext(report, withConventions);
  assert.deepEqual(projected.convention_context, convention);
  assert.deepEqual(review.buildReviewHandoffContext({ ...report, convention_context: structuredClone(convention) }, withConventions), projected);
  assert.throws(() => review.buildReviewHandoffContext({ ...report, convention_context: convention }, input), /convention/i);

  for (const consumer of reviewConsumers) {
    const args = { contextType: 'review_context', consumer, context: projected };
    for (const received of [
      projectRuntimeContext({ ...args, capabilityStatus: 'supported' }).authoritative_context,
      projectRuntimeContext({ ...args, capabilityStatus: 'unknown' }).portable_handoff.authoritative,
      buildPortableHandoff(args).authoritative,
    ]) {
      assert.deepEqual(received.convention_context, convention);
      assert.deepEqual(validateRequiredHandoffFields({ ...args, context: received }), []);
    }
    for (const mutate of [
      c => { c.mode = 'write'; }, c => { c.write_actions = ['persist']; }, c => { c.persistence.performed = true; },
      c => { c.redaction.applied = false; }, c => { c.ownership.execution_host_repository_id = 'other/host'; },
      c => { c.scope.repositories = ['other/subject']; }, c => { c.loaded_rules.accepted = {}; },
    ]) {
      const dirty = structuredClone(convention);
      mutate(dirty);
      assert.throws(() => review.buildReviewHandoffContext({ ...report, convention_context: dirty }, withConventions), /convention/i);
      assert.throws(() => review.buildReviewHandoffContext(report, { ...input, convention_context: dirty }), /convention/i);
      const context = { ...projected, convention_context: dirty };
      for (const receipt of [context, { ...report, convention_context: dirty }]) {
        const bad = { ...args, context: receipt };
        assert.match(validateRequiredHandoffFields(bad).join(' '), /convention/i);
        assert.throws(() => buildPortableHandoff(bad), /convention/i);
        assert.throws(() => projectRuntimeContext({ ...bad, capabilityStatus: 'supported' }), /convention/i);
      }
    }
    for (const declaration of [{ source: 'sdcorejs-execute-plan' }, { mode: 'write' }, { write_actions: ['persist'] }]) {
      const bad = { ...args, context: { ...report, ...declaration, convention_context: convention } };
      assert.throws(() => buildPortableHandoff(bad), /convention/i);
      assert.throws(() => projectRuntimeContext({ ...bad, capabilityStatus: 'supported' }), /convention/i);
    }
    const different = structuredClone(convention);
    different.scope.files = [];
    assert.throws(() => review.buildReviewHandoffContext({ ...report, convention_context: different }, withConventions), /convention/i);
    assert.equal(Object.hasOwn(buildPortableHandoff({ ...args, context: report }).authoritative, 'convention_context'), false);
  }
});

test('the captured bounded Review cannot reuse visitor.py line 9 to complete seven different risk checks', async () => {
  const revision = 'f24f04be6ab3025f3f3fd9cbbe8529a0c9a418ab';
  const diff = 'e4388b95c7b2b3495a54dac0e9d62c2a5bd8cce5ac7260b1ba1bcdd28c82a1b9';
  const path = 'jmespath/visitor.py';
  const dimensions = ['code'];
  const categories = requiredRiskCategories(dimensions);
  const rows = categories.map(category => ({
    category, status: 'checked', finding_refs: [],
    rule_source: 'sdcorejs-review shared code checklist; inspected changed visitor.py and bounded semantic references',
    confidence: 'medium', evidence: [{ path, line: 9, revision, diff_hash: diff }],
  }));
  const wire = {
    review_baseline_version: 1, dimensions, owner_repository_id: 'repo', current_revision_map: { repo: revision },
    current_diff_hash: diff, reported_findings: [], risk_assessment: {
      schema_version: 1, repository_id: 'repo', revision, diff_hash: diff, dimensions, categories: rows,
    },
  };
  const assessment = evaluateRiskAssessment(wire);
  assert.equal(assessment.valid, true);
  assert.equal(assessment.coverage, 'incomplete');
  assert.deepEqual(assessment.gaps.map(gap => gap.category), categories);
  assert.equal(evaluateRiskAssessment({ ...wire, reviewed_complete: true }).valid, false);

  const { report } = await reviewFixture();
  const input = { ...wire, schema_version: 1, subject_track: 'general', review_profile: 'general', mode: 'read-only', write_actions: [] };
  const context = review.buildReviewHandoffContext({
    ...report, dimensions, file_scope: [path], artifact_identity: { owner_repository_id: 'repo' },
    source_revision_map: wire.current_revision_map, current_diff_hash: diff,
  }, input);
  for (const consumer of reviewConsumers) {
    const args = { contextType: 'review_context', context, consumer, currentHeadOrDiff: diff };
    for (const received of [
      projectRuntimeContext({ ...args, capabilityStatus: 'supported' }).authoritative_context,
      projectRuntimeContext({ ...args, capabilityStatus: 'unknown' }).portable_handoff.authoritative,
      buildPortableHandoff(args).authoritative,
    ]) {
      assert.equal(received.risk_coverage, 'incomplete');
      assert.deepEqual(received.risk_gaps, assessment.gaps);
      assert.deepEqual(received.risk_assessment.categories, rows);
    }
    const forged = { ...context, risk_coverage: 'complete' };
    assert.throws(() => buildPortableHandoff({ ...args, context: forged }), /coverage/i);
    assert.throws(() => projectRuntimeContext({ ...args, context: forged, capabilityStatus: 'supported' }), /coverage/i);
  }
});
