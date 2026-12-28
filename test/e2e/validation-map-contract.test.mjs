import { readPublishedContract as readFile } from './support/published-contract.mjs';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';

import { checkBehaviorEvidence } from '../../_refs/adlc/workflow.mjs';
import { buildPortableHandoff, evaluateImplementationCompletion } from '../../_refs/harness/communication-economy.mjs';
import { editorSelfReview } from './fixtures/ui-self-review-inputs.mjs';
import { command, createDraftReplay, expected, files, request } from './fixtures/adlc-draft.mjs';
import { approveDecisionCoverage } from '../../_refs/shared/decision-coverage.mjs';
import { createApprovedArtifact } from '../../_refs/shared/approved-artifact.mjs';

import {
  VALIDATION_AUTOMATION,
  VALIDATION_EVIDENCE_CLASSES,
  VALIDATION_LEVELS,
  VALIDATION_STATUSES,
  assertValidationMap,
  evaluateValidationEvidence,
  evaluateChangeUiSelfReview,
  evaluateUiSelfReview,
  projectCoverageMatrix,
  validateValidationMap,
} from '../../_refs/shared/validation-map.mjs';

const FINGERPRINT = `sha256:v1:${'a'.repeat(64)}`;
const SOURCE_FINGERPRINT = 'c'.repeat(64);

function decisionCoverage() {
  const records = [
    {
      id: 'R-001',
      type: 'requirement',
      statement: 'Unauthorized callers are denied by the server.',
      source: 'explicit-user',
      status: 'active',
      owner_repository_id: 'repository-under-test',
      owner_module_id: null,
      task_refs: ['TASK-001'],
    },
    {
      id: 'AC-001',
      type: 'acceptance-criterion',
      statement: 'A viewer receives a server-side denial.',
      behavior: 'A viewer requests a protected server resource.',
      expected_result: 'The server denies the request.',
      verification_kind: 'automated',
      blocking: true,
      requirement_refs: ['R-001'],
      task_refs: ['TASK-001'],
    },
    {
      id: 'D-001',
      type: 'decision',
      statement: 'Authorization remains server-owned.',
      question: 'Where is authorization enforced?',
      selected_value: 'server-owned authorization',
      source: 'approved-spec',
      status: 'approved',
      blocking: true,
      scope: 'repository',
      owner_repository_id: 'repository-under-test',
      rationale: 'Server ownership prevents client state from granting access.',
      supersedes: null,
      revisit_condition: null,
      convention_impact: { candidate: false, category: null },
      downstream_refs: ['R-001', 'AC-001', 'INV-001'],
      task_refs: ['TASK-001'],
      validation_boundary: {
        kind: 'authorization',
        source_refs: ['R-001', 'AC-001', 'INV-001'],
      },
    },
    {
      id: 'INV-001',
      type: 'invariant',
      statement: 'Client state never grants authorization.',
      protected_refs: ['R-001', 'AC-001'],
      task_refs: ['TASK-001'],
      evidence_refs: ['EVIDENCE-001'],
    },
  ];
  return approveDecisionCoverage({
    schema_version: 1,
    revision: 1,
    records,
    history: [{
      revision: 1,
      active: records.map(({ id, type }) => ({ id, type })),
      tombstones: [],
    }],
  });
}

function nonAuthorizationDecisionCoverage() {
  const coverage = decisionCoverage();
  for (const record of coverage.records) {
    record.statement = record.type === 'invariant'
      ? 'Normalization remains deterministic.'
      : 'Normalize an order value deterministically.';
  }
  coverage.records.find(({ id }) => id === 'D-001').validation_boundary.kind = 'none';
  return approveDecisionCoverage(coverage);
}

function validationRow(overrides = {}) {
  return {
    requirement_id: 'R-001',
    acceptance_criterion_id: 'AC-001',
    invariant_refs: ['INV-001'],
    risk: 'authorization',
    boundary: {
      kind: 'authorization',
      approval_ref: 'D-001',
      source_refs: ['R-001', 'AC-001', 'INV-001'],
    },
    authorization_boundary: true,
    levels: ['api-e2e'],
    case_ids: ['case-orders-viewer-denied'],
    planned_command: 'npm run test:api -- orders-viewer-denied',
    command_source: 'package.json',
    cwd: 'packages/orders',
    evidence_class: 'FULL_E2E',
    automation: 'automated',
    expected_proof: 'The API returns a denial for an unauthorized viewer.',
    status: 'covered',
    evidence_refs: ['EVIDENCE-001'],
    rationale: null,
    owner: null,
    acknowledgement_required: false,
    module_e2e: false,
    module_id: null,
    owner_repository_id: null,
    ...overrides,
  };
}

function currentState(overrides = {}) {
  return {
    associated_HEAD_or_diff: 'diff:orders-v1',
    config_fingerprint: FINGERPRINT,
    environment_fingerprint: `sha256:v1:${'b'.repeat(64)}`,
    ...overrides,
  };
}

function passingEvidence(overrides = {}) {
  return {
    schema_version: 2,
    source: 'sdcorejs-test',
    change_ref: 'change-orders-auth',
    associated_HEAD_or_diff: 'diff:orders-v1',
    status: {
      planning: 'planned',
      authoring: 'existing',
      executability: 'ready',
      execution: 'executed',
      result: 'pass',
      evidence: 'current',
      documentation: 'not-requested',
    },
    runs: [{
      run_id: 'run-api-1',
      command: 'npm run test:api -- orders-viewer-denied',
      command_source: 'package.json',
      cwd: 'packages/orders',
      runner: 'node:test',
      package_manager: 'npm',
      environment_id: 'local-node',
      environment_class: 'local',
      evidence_class: 'FULL_E2E',
      associated_HEAD_or_diff: 'diff:orders-v1',
      config_fingerprint: FINGERPRINT,
      environment_fingerprint: `sha256:v1:${'b'.repeat(64)}`,
      repository_id: 'repo-module',
      source_fingerprint: SOURCE_FINGERPRINT,
      portal_revision: null,
      module_revision: null,
      portal_pinned_module_revision: null,
      actual_command: null,
      artifact_hashes: {},
      persona_ids: [],
      started_at: '2026-08-09T00:00:00.000Z',
      finished_at: '2026-08-09T00:00:01.000Z',
      duration: 'PT1S',
      exit_code: 0,
      passed: 1,
      failed: 0,
      skipped: 0,
      interrupted: false,
      failed_specs: [],
      first_useful_error: null,
      output_digest: `sha256:v1:${'d'.repeat(64)}`,
      artifacts_created: [],
      redactions_applied: true,
      stale: false,
    }],
    cases: [{
      case_id: 'case-orders-viewer-denied',
      requirement_refs: ['R-001', 'AC-001'],
      invariant_refs: ['INV-001'],
      test_ref: 'test/api/orders-auth.test.ts#viewer denied',
      persona_id: null,
      result: 'pass',
      evidence_run_id: 'run-api-1',
      blocker_or_error: null,
    }],
    acknowledgements: [],
    convergence_evidence_refs: ['EVIDENCE-001'],
    data_lifecycle: {
      setup_status: 'not-applicable',
      cleanup_status: 'not-applicable',
      residual_data_risk: 'none',
    },
    captures: [],
    commands_skipped: [],
    blockers: [],
    residual_risks: [],
    redactions_applied: true,
    ...overrides,
  };
}

function codes(result) {
  return result.blockers.map(({ code }) => code);
}

function evaluate({ rows = [validationRow()], evidence = passingEvidence(), coverage, current = currentState(), decisions = decisionCoverage() } = {}) {
  return evaluateValidationEvidence({
    validation_map: rows,
    coverage_matrix: coverage ?? projectCoverageMatrix(rows),
    test_evidence: evidence,
    current,
    decision_coverage: decisions,
  });
}

test('a passing browser click leaves an approved handoff blocked when the row layout differs', () => {
  const source_ref = 'design/test-case-list/handoff-manifest.json';
  const source_hash = `sha256:v1:${'e'.repeat(64)}`;
  const target = { id: 'test-case-list-expanded', screen: 'Test case list', route: '/test-cases',
    device: 'desktop', state: 'first test case expanded, sidebar open', content_width_css_px: 960,
    checkpoints: [{ id: 'expand-icon-placement', expected: 'inline-with-row-content' }, { id: 'detail-expanded', expected: true }] };
  const row = validationRow({ boundary: { ...validationRow().boundary, kind: 'none' }, authorization_boundary: false, risk: 'layout and interaction',
    levels: ['browser-e2e'], planned_command: 'npm run test:e2e -- test-case-list',
    expected_proof: 'Expanding a row reveals its details and preserves the approved inline layout.',
    ui_handoff: { source_ref, source_hash, targets: [target] } });
  const evidence = passingEvidence();
  evidence.runs[0].command = row.planned_command;
  evidence.runs[0].run_id = 'run-click';
  evidence.cases[0].evidence_run_id = 'run-click';
  evidence.cases[0].test_ref = 'e2e/test-case-list.spec.ts#expand reveals details';
  const current = currentState({ ui_handoff_sources: { [source_ref]: source_hash } });
  const compare = () => evaluate({ rows: [row], evidence, current, decisions: nonAuthorizationDecisionCoverage() });
  const missing = compare();
  assert.equal(missing.ready, false);
  assert.ok(codes(missing).includes('UI_HANDOFF_NOT_VERIFIED'), missing.blocker_messages.join('\n'));
  assert.equal(missing.lifecycle[0].state, 'passed');

  const { id, checkpoints, ...sample } = target;
  const capture = { target_id: id, source_hash, associated_HEAD_or_diff: current.associated_HEAD_or_diff,
    config_fingerprint: current.config_fingerprint, environment_fingerprint: current.environment_fingerprint, kind: 'running-app', ...sample,
    evidence_ref: 'artifact://test-case-list/expanded.png', redactions_applied: true,
    observations: [{ id: 'expand-icon-placement', observed: 'below-row-content' }, { id: 'detail-expanded', observed: true }] };
  evidence.ui_handoff = [capture];
  const drift = compare();
  assert.equal(drift.ready, false);
  assert.ok(codes(drift).includes('UI_HANDOFF_CHECKPOINT_MISMATCH'), drift.blocker_messages.join('\n'));
  assert.equal(drift.lifecycle[0].state, 'passed');

  capture.observations[0].observed = checkpoints[0].expected;
  capture.content_width_css_px = 1440;
  assert.ok(codes(compare()).includes('UI_HANDOFF_SAMPLE_MISMATCH'));
  capture.content_width_css_px = sample.content_width_css_px;
  capture.state = 'all rows collapsed, sidebar open';
  assert.ok(codes(compare()).includes('UI_HANDOFF_SAMPLE_MISMATCH'));
  capture.state = sample.state;
  capture.kind = 'generated-mockup';
  assert.ok(codes(compare()).includes('UI_HANDOFF_SAMPLE_MISMATCH'));
  capture.kind = 'running-app';
  const implementationRef = capture.evidence_ref;
  capture.evidence_ref = source_ref;
  assert.equal(compare().ready, false, 'the design reference cannot verify its own implementation');
  capture.evidence_ref = implementationRef;
  current.ui_handoff_sources[source_ref] = FINGERPRINT;
  assert.ok(codes(compare()).includes('UI_HANDOFF_STALE'));
  current.ui_handoff_sources[source_ref] = source_hash;
  current.config_fingerprint = `sha256:v1:${'f'.repeat(64)}`;
  evidence.runs[0].config_fingerprint = current.config_fingerprint;
  const stale = compare();
  assert.ok(codes(stale).includes('UI_HANDOFF_STALE'));
  assert.equal(stale.lifecycle[0].state, 'passed');
  evidence.ui_handoff.push({ ...capture, config_fingerprint: current.config_fingerprint });
  evidence.ui_handoff.push({ ...evidence.ui_handoff.at(-1), content_width_css_px: 1440 });
  const handoff = buildPortableHandoff({ contextType: 'test_evidence', consumer: 'sdcorejs-ship', context: evidence });
  assert.deepEqual(handoff.authoritative.ui_handoff, evidence.ui_handoff);
  evidence.ui_handoff.push(structuredClone(evidence.ui_handoff.at(-2)));
  assert.ok(codes(compare()).includes('UI_HANDOFF_NOT_VERIFIED'));
  evidence.ui_handoff.pop();
  const passed = compare();
  assert.equal(passed.ready, true, passed.blocker_messages.join('\n'));
  row.ui_handoff.source_hash = { toString: null };
  assert.ok(codes(compare()).includes('UI_HANDOFF_INVALID'));
});

test('an old validation row with a green click requires current UI scope and rendered evidence', () => {
  const row = validationRow({
    boundary: { ...validationRow().boundary, kind: 'none' }, authorization_boundary: false,
    risk: 'editors may confuse publish and draft', levels: ['browser-e2e'],
  });
  const target = {
    id: 'editor', screen: 'Editor', route: '/editor', device: 'desktop', state: 'sidebar open',
    content_width_css_px: 680, task: 'Choose and publish the correct product',
    fixtures: [
      { id: 'short', kind: 'typical', basis: 'two valid short catalog names' },
      { id: 'long', kind: 'boundary', basis: 'two valid names differing in the final package size' },
    ],
    checkpoints: [{ id: 'distinguishable', expected: true }],
  };
  const evidence = passingEvidence();
  const current = currentState({ changed_paths: ['src/app/editor/page.tsx'] });
  const run = () => evaluate({ rows: [row], evidence, current, decisions: nonAuthorizationDecisionCoverage() });
  assert.ok(codes(run()).includes('UI_REVIEW_SCOPE_REQUIRED'), 'a green behavioral case alone must leave an affected legacy screen open');
  current.ui_self_review = { impact: 'substantial', reason: 'new editor', targets: [target] };
  const missing = run();
  assert.equal(missing.ui_self_review.status, 'UNVERIFIED');
  assert.equal(missing.lifecycle[0].state, 'passed');
  const sample = fixture_id => ({
    ...currentState(), target_id: target.id, fixture_id, screen: target.screen, route: target.route,
    state: target.state, device: target.device, content_width_css_px: 680, kind: 'running-app',
    redactions_applied: true, evidence_ref: 'artifact://editor/' + fixture_id, evidence_hash: FINGERPRINT,
    critique: 'Compared the visible package suffix before choosing the product.',
    observations: [{ id: 'distinguishable', observed: true }],
  });
  current.ui_captures = ['short', 'long'].map(id => ({ ...sample(id), source: 'real-browser' }));
  evidence.ui_self_review = [sample('short')];
  assert.equal(run().ready, false);
  evidence.ui_self_review.push(sample('long'));
  evidence.ui_self_review[1].observations[0].observed = false;
  current.ui_captures[1].observations[0].observed = false;
  assert.equal(run().ui_self_review.status, 'FAIL');
  assert.equal(run().lifecycle[0].state, 'passed');
  current.associated_HEAD_or_diff = 'diff:after-layout-fix';
  assert.equal(run().ui_self_review.status, 'UNVERIFIED');
  current.associated_HEAD_or_diff = currentState().associated_HEAD_or_diff;
  evidence.ui_self_review[1] = sample('long');
  current.ui_captures[1].observations[0].observed = true;
  assert.equal(run().ready, true, run().blocker_messages.join('\n'));
  row.ui_self_review = [structuredClone(target)];
  assert.equal(run().ready, true, run().blocker_messages.join('\n'));
  current.ui_self_review.targets[0].checkpoints[0].expected = false;
  assert.equal(run().ready, false, 'the live scope cannot weaken an approved checkpoint');
  current.ui_self_review = { impact: 'none', reason: 'claimed as backend', targets: [] };
  assert.equal(run().ready, false);
});


test('validation map accepts canonical rows and the smallest proving layer', () => {
  assert.deepEqual(VALIDATION_AUTOMATION, ['automated', 'deferred', 'manual', 'not-applicable']);
  assert.ok(VALIDATION_LEVELS.includes('unit'));
  assert.ok(VALIDATION_LEVELS.includes('api-e2e'));
  assert.deepEqual(VALIDATION_STATUSES, ['covered', 'deferred', 'missing', 'not-applicable', 'partial']);
  assert.ok(VALIDATION_EVIDENCE_CLASSES.includes('FULL_E2E'));

  const rows = [validationRow()];
  const valid = validateValidationMap(rows, { decision_coverage: decisionCoverage() });
  assert.equal(valid.valid, true, valid.blocker_messages.join('\n'));
  assert.equal(valid.approval_ready, true);
  valid.rows[0].case_ids.push('mutation');
  assert.deepEqual(rows[0].case_ids, ['case-orders-viewer-denied']);
  assert.doesNotThrow(() => assertValidationMap(rows, { decision_coverage: decisionCoverage() }));

  const unit = validateValidationMap([
    validationRow({
      risk: 'pure-transformation',
      boundary: {
        kind: 'none',
        approval_ref: 'D-001',
        source_refs: ['R-001', 'AC-001', 'INV-001'],
      },
      authorization_boundary: false,
      levels: ['unit'],
      case_ids: ['case-normalize-order'],
      planned_command: 'npm run test:unit -- normalize-order',
      evidence_class: 'UNIT',
      expected_proof: 'A focused unit case proves the pure transformation.',
    }),
  ], { decision_coverage: nonAuthorizationDecisionCoverage() });
  assert.equal(unit.valid, true, unit.blocker_messages.join('\n'));

  const workspaceRoot = validateValidationMap([
    validationRow({ cwd: '.' }),
  ], { decision_coverage: decisionCoverage() });
  assert.equal(workspaceRoot.valid, true, workspaceRoot.blocker_messages.join('\n'));
});

test('validation authority accepts recorded session delegation without inventing document approval', () => {
  const coverage = decisionCoverage();
  const delegatedMetadata = {
    ...coverage.approved_artifact.metadata,
    approval_source: 'delegated-session-scope',
    approved_by: null,
    instruction_reference: 'Fixture user instruction: implement and verify the scoped authorization plan.',
    document_review_performed: false,
  };
  coverage.approved_artifact = createApprovedArtifact({
    metadata: delegatedMetadata, body: coverage.approved_artifact.body,
  });
  const result = validateValidationMap([validationRow()], { decision_coverage: coverage });
  assert.equal(result.valid, true, result.blocker_messages.join('\n'));
  assert.equal(result.approval_ready, true);
  assert.equal(coverage.approved_artifact.metadata.approved_by, null);
  assert.equal(coverage.approved_artifact.metadata.document_review_performed, false);

  for (const override of [
    { instruction_reference: undefined }, { instruction_reference: ' ' },
    { document_review_performed: undefined }, { document_review_performed: true },
    { approved_by: 'invented-reviewer' }, { approval_source: 'assumed-delegation' },
  ]) {
    const invalid = structuredClone(coverage);
    const invalidMetadata = { ...delegatedMetadata, ...override };
    assert.throws(() => createApprovedArtifact({ metadata: invalidMetadata, body: coverage.approved_artifact.body }),
      /approval_source|instruction_reference|document_review_performed|approved_by/u);
    // Old writers could seal these records. Verify the consumer still rejects a
    // matching v1 hash, even when reading an existing snapshot from disk.
    delete invalidMetadata.approval_hash;
    const metadata = Object.fromEntries(Object.keys(invalidMetadata).sort().map(key => [key, invalidMetadata[key]]));
    const body = coverage.approved_artifact.body;
    const hash = createHash('sha256').update(JSON.stringify({ body, metadata })).digest('hex');
    invalid.approved_artifact = { body, metadata: { ...metadata, approval_hash: `sha256:v1:${hash}` } };
    const rejected = validateValidationMap([validationRow()], { decision_coverage: invalid });
    assert.ok(codes(rejected).includes('DECISION_COVERAGE_APPROVAL_INVALID'), JSON.stringify(override));
  }
  const tampered = structuredClone(coverage);
  tampered.approved_artifact.metadata.instruction_reference = 'Replaced instruction without resealing.';
  assert.ok(codes(validateValidationMap([validationRow()], { decision_coverage: tampered })).includes('DECISION_COVERAGE_APPROVAL_INVALID'));
  const changedBoundary = structuredClone(coverage);
  changedBoundary.records.find(({ id }) => id === 'D-001').validation_boundary.kind = 'none';
  const changedRow = validationRow({ boundary: { kind: 'none', approval_ref: 'D-001', source_refs: ['R-001', 'AC-001', 'INV-001'] }, authorization_boundary: false });
  assert.ok(codes(validateValidationMap([changedRow], { decision_coverage: changedBoundary })).includes('DECISION_COVERAGE_APPROVAL_INVALID'));
});

test('authorization rows require server or API denial evidence', () => {
  const result = validateValidationMap([
    validationRow({ levels: ['browser-e2e'], evidence_class: 'FULL_E2E' }),
  ], { decision_coverage: decisionCoverage() });
  assert.equal(result.valid, false);
  assert.ok(codes(result).includes('AUTHORIZATION_API_DENIAL_MISSING'));

  for (const risk of ['authorization-boundary', 'HTTP contract or authorization', 'permissions', 'RBAC', 'tenant isolation']) {
    const aliased = validateValidationMap([
      validationRow({ risk, authorization_boundary: false, levels: ['browser-e2e'] }),
    ], { decision_coverage: decisionCoverage() });
    assert.equal(aliased.valid, false, risk);
    assert.ok(
      codes(aliased).some((code) => ['AUTHORIZATION_BOUNDARY_MISMATCH', 'AUTHORIZATION_API_DENIAL_MISSING'].includes(code)),
      `${risk}: ${aliased.blocker_messages.join('\n')}`,
    );
  }

  const downgraded = validationRow({
    risk: 'tenant isolation',
    boundary: {
      kind: 'none',
      approval_ref: 'D-001',
      source_refs: ['R-001', 'AC-001', 'INV-001'],
    },
    authorization_boundary: false,
    levels: ['browser-e2e'],
  });
  const downgradeResult = validateValidationMap([downgraded], {
    decision_coverage: decisionCoverage(),
  });
  assert.equal(downgradeResult.valid, false);
  assert.ok(codes(downgradeResult).includes('BOUNDARY_KIND_MISMATCH'));

  const forged = structuredClone(downgraded);
  forged.boundary.approval_ref = 'D-999';
  const forgedResult = validateValidationMap([forged], {
    decision_coverage: decisionCoverage(),
  });
  assert.equal(forgedResult.valid, false);
  assert.ok(codes(forgedResult).includes('BOUNDARY_APPROVAL_DANGLING'));

  const coMutableCoverage = decisionCoverage();
  coMutableCoverage.records.find(({ id }) => id === 'D-001').validation_boundary.kind = 'none';
  const coMutableRow = validationRow({
    boundary: {
      kind: 'none',
      approval_ref: 'D-001',
      source_refs: ['R-001', 'AC-001', 'INV-001'],
    },
    authorization_boundary: false,
    levels: ['browser-e2e'],
  });
  const coMutation = validateValidationMap([coMutableRow], {
    decision_coverage: coMutableCoverage,
  });
  assert.equal(coMutation.valid, false);
  assert.ok(codes(coMutation).includes('DECISION_COVERAGE_APPROVAL_INVALID'));
});

test('row schema fails closed for malformed identities, enums, commands, paths, and thresholds', () => {
  const mutations = [
    ['malformed row', (rows) => { rows[0] = null; }, 'ROW_INVALID'],
    ['requirement ID', (rows) => { rows[0].requirement_id = 'REQ-1'; }, 'REQUIREMENT_ID_INVALID'],
    ['dangling AC', (rows) => { rows[0].acceptance_criterion_id = 'AC-999'; }, 'AC_REFERENCE_DANGLING'],
    ['dangling invariant', (rows) => { rows[0].invariant_refs = ['INV-999']; }, 'INVARIANT_REFERENCE_DANGLING'],
    ['bad level', (rows) => { rows[0].levels = ['everything-e2e']; }, 'LEVEL_INVALID'],
    ['bad class', (rows) => { rows[0].evidence_class = 'full-e2e'; }, 'EVIDENCE_CLASS_INVALID'],
    ['bad automation', (rows) => { rows[0].automation = 'sometimes'; }, 'AUTOMATION_INVALID'],
    ['bad status', (rows) => { rows[0].status = 'passed'; }, 'STATUS_INVALID'],
    ['missing command', (rows) => { rows[0].planned_command = null; }, 'PLANNED_COMMAND_REQUIRED'],
    ['unsafe cwd', (rows) => { rows[0].cwd = '../outside'; }, 'CWD_INVALID'],
    ['numeric threshold', (rows) => { rows[0].coverage_threshold = 80; }, 'NUMERIC_THRESHOLD_FORBIDDEN'],
    ['string threshold', (rows) => { rows[0].coverage_threshold = '80%'; }, 'NUMERIC_THRESHOLD_FORBIDDEN'],
    ['nested threshold', (rows) => { rows[0].coverage = { threshold: 80 }; }, 'NUMERIC_THRESHOLD_FORBIDDEN'],
    ['missing authorization flag', (rows) => { delete rows[0].authorization_boundary; }, 'AUTHORIZATION_BOUNDARY_INVALID'],
    ['missing approved boundary', (rows) => { delete rows[0].boundary; }, 'BOUNDARY_METADATA_INVALID'],
    ['missing module scope flag', (rows) => { delete rows[0].module_e2e; }, 'MODULE_E2E_INVALID'],
    ['deferred policy', (rows) => {
      rows[0].status = 'deferred';
      rows[0].rationale = 'Waiting for the owned environment.';
    }, 'OWNER_REQUIRED'],
    ['not-applicable mismatch', (rows) => { rows[0].automation = 'not-applicable'; }, 'AUTOMATION_STATUS_MISMATCH'],
  ];
  for (const [name, mutate, code] of mutations) {
    const rows = [validationRow()];
    mutate(rows);
    let result;
    assert.doesNotThrow(() => { result = validateValidationMap(rows, { decision_coverage: decisionCoverage() }); }, name);
    assert.equal(result.valid, false, name);
    assert.ok(codes(result).includes(code), `${name}: ${result.blocker_messages.join('\n')}`);
    assert.deepEqual(result.blocker_messages, [...result.blocker_messages].sort(), name);
  }
});

test('protected invariants and evidence references cannot be omitted or moved across typed fields', () => {
  const missingProtection = validationRow({ invariant_refs: [], evidence_refs: [] });
  const planResult = validateValidationMap([missingProtection], {
    decision_coverage: decisionCoverage(),
  });
  assert.equal(planResult.valid, false);
  assert.ok(codes(planResult).includes('PROTECTED_INVARIANT_MISSING'));
  assert.ok(codes(planResult).includes('PROTECTED_EVIDENCE_MISSING'));

  const evidence = passingEvidence();
  evidence.cases[0].requirement_refs = [];
  evidence.cases[0].invariant_refs = ['R-001', 'AC-001', 'INV-001'];
  const swapped = evaluate({ evidence });
  assert.equal(swapped.ready, false);
  assert.ok(codes(swapped).includes('CASE_REQUIREMENT_TRACE_MISMATCH'));
  assert.ok(codes(swapped).includes('CASE_INVARIANT_TRACE_INVALID'));

  const danglingPlanEvidence = validateValidationMap([
    validationRow({ evidence_refs: ['EVIDENCE-001', 'EVIDENCE-999'] }),
  ], { decision_coverage: decisionCoverage() });
  assert.equal(danglingPlanEvidence.valid, false);
  assert.ok(codes(danglingPlanEvidence).includes('EVIDENCE_REFERENCE_DANGLING'));

  const danglingInvariant = passingEvidence();
  danglingInvariant.cases[0].invariant_refs.push('INV-999');
  const danglingCase = evaluate({ evidence: danglingInvariant });
  assert.equal(danglingCase.ready, false);
  assert.ok(codes(danglingCase).includes('CASE_INVARIANT_TRACE_DANGLING'));

  const unconsumedDanglingInvariant = passingEvidence();
  unconsumedDanglingInvariant.cases.push({
    ...structuredClone(unconsumedDanglingInvariant.cases[0]),
    case_id: 'case-unconsumed-dangling-invariant',
    invariant_refs: ['INV-999'],
  });
  const unconsumedDanglingCase = evaluate({ evidence: unconsumedDanglingInvariant });
  assert.equal(unconsumedDanglingCase.ready, false);
  assert.ok(codes(unconsumedDanglingCase).includes('CASE_INVARIANT_TRACE_DANGLING'));

  const missingCurrentEvidenceRef = passingEvidence({ convergence_evidence_refs: [] });
  const missingCurrentRefResult = evaluate({ evidence: missingCurrentEvidenceRef });
  assert.equal(missingCurrentRefResult.ready, false);
  assert.ok(codes(missingCurrentRefResult).includes('CURRENT_EVIDENCE_REF_MISSING'));
});

test('every AC is mapped and case IDs remain globally unique', () => {
  assert.ok(codes(validateValidationMap([], { decision_coverage: decisionCoverage() })).includes('AC_VALIDATION_MISSING'));
  const duplicate = validateValidationMap([
    validationRow(),
    validationRow({ risk: 'regression' }),
  ], { decision_coverage: decisionCoverage() });
  assert.ok(codes(duplicate).includes('CASE_ID_DUPLICATE'));

  const partial = validateValidationMap([
    validationRow({ status: 'partial' }),
  ], { decision_coverage: decisionCoverage() });
  assert.equal(partial.valid, true);
  assert.equal(partial.approval_ready, false);
  assert.ok(partial.readiness_blockers.some(({ code }) => code === 'VALIDATION_STATUS_BLOCKING'));
  assert.throws(
    () => assertValidationMap([validationRow({ status: 'missing' })], { decision_coverage: decisionCoverage() }),
    /validation map blocked/iu,
  );
});

test('manual and deferred rows require rationale, owner, and acknowledgement policy and never auto-pass', () => {
  const manual = validationRow({
    risk: 'policy-acceptance',
    levels: ['api-e2e', 'uat'],
    case_ids: ['case-manual-uat'],
    planned_command: null,
    command_source: 'manual',
    evidence_class: 'SUPPLEMENTAL_SMOKE',
    automation: 'manual',
    expected_proof: 'An authorized product owner confirms the workflow.',
    status: 'covered',
    rationale: 'The workflow requires a human policy decision.',
    owner: 'product-owner',
    acknowledgement_required: true,
  });
  const rows = [validationRow(), manual];
  assert.equal(validateValidationMap(rows, { decision_coverage: decisionCoverage() }).valid, true);
  const result = evaluate({ rows });
  assert.equal(result.ready, false);
  assert.notEqual(result.result, 'PASS');
  assert.ok(codes(result).includes('MANUAL_ACKNOWLEDGEMENT_REQUIRED'));

  const acknowledgedEvidence = passingEvidence({
    acknowledgements: [{
      case_id: 'case-manual-uat',
      acknowledged_by: 'product-owner',
      associated_HEAD_or_diff: 'diff:orders-v1',
    }],
  });
  const acknowledged = evaluate({ rows, evidence: acknowledgedEvidence });
  assert.equal(acknowledged.ready, true, acknowledged.blocker_messages.join('\n'));
  assert.equal(acknowledged.result, 'MANUAL');

  const wrongActor = passingEvidence({
    acknowledgements: [{
      case_id: 'case-manual-uat',
      acknowledged_by: 'unapproved-reviewer',
      associated_HEAD_or_diff: 'diff:orders-v1',
    }],
  });
  const actorResult = evaluate({ rows, evidence: wrongActor });
  assert.equal(actorResult.ready, false);
  assert.ok(codes(actorResult).includes('MANUAL_ACKNOWLEDGEMENT_OWNER_MISMATCH'));

  const staleManualEvidence = passingEvidence({
    associated_HEAD_or_diff: 'diff:stale',
    acknowledgements: [{
      case_id: 'case-manual-uat',
      acknowledged_by: 'product-owner',
      associated_HEAD_or_diff: 'diff:orders-v1',
    }],
  });
  const staleManual = evaluate({ rows, evidence: staleManualEvidence });
  assert.equal(staleManual.ready, false);
  assert.ok(codes(staleManual).includes('HEAD_DIFF_MISMATCH'));

  for (const field of ['rationale', 'owner', 'acknowledgement_required']) {
    const broken = structuredClone(manual);
    broken[field] = field === 'acknowledgement_required' ? false : null;
    assert.equal(validateValidationMap([validationRow(), broken], { decision_coverage: decisionCoverage() }).valid, false, field);
  }
  const commandBearingManual = structuredClone(manual);
  commandBearingManual.planned_command = 'npm run test:uat';
  commandBearingManual.command_source = 'package.json';
  assert.ok(codes(validateValidationMap([
    validationRow(),
    commandBearingManual,
  ], { decision_coverage: decisionCoverage() })).includes('MANUAL_COMMAND_INVALID'));
  const deferred = validateValidationMap([
    validationRow(),
    { ...manual, automation: 'deferred', status: 'deferred' },
  ], { decision_coverage: decisionCoverage() });
  assert.equal(deferred.valid, true, deferred.blocker_messages.join('\n'));
  assert.equal(deferred.approval_ready, true);
});

test('manual-only acknowledgement survives portable handoff and evaluates as MANUAL', () => {
  const manual = validationRow({
    levels: ['api-e2e', 'uat'],
    case_ids: ['case-manual-uat'],
    planned_command: null,
    command_source: 'manual',
    evidence_class: 'SUPPLEMENTAL_SMOKE',
    automation: 'manual',
    expected_proof: 'The approved owner acknowledges the policy outcome.',
    status: 'covered',
    rationale: 'This criterion is an explicit human policy acceptance.',
    owner: 'product-owner',
    acknowledgement_required: true,
  });
  const rows = [manual];
  const evidence = passingEvidence({
    status: {
      planning: 'approved',
      authoring: 'not-requested',
      executability: 'not-applicable',
      execution: 'not-run',
      result: 'not-applicable',
      evidence: 'current',
      documentation: 'not-requested',
    },
    runs: [],
    cases: [],
    acknowledgements: [{
      case_id: 'case-manual-uat',
      acknowledged_by: 'product-owner',
      associated_HEAD_or_diff: 'diff:orders-v1',
    }],
  });
  const handoff = buildPortableHandoff({
    contextType: 'test_evidence',
    consumer: 'sdcorejs-ship',
    context: evidence,
  });
  const result = evaluate({ rows, evidence: handoff.authoritative });
  assert.equal(result.ready, true, result.blocker_messages.join('\n'));
  assert.equal(result.result, 'MANUAL');
  assert.deepEqual(result.lifecycle, [{ case_id: 'case-manual-uat', state: 'passed' }]);
});

test('coverage matrix is an exact runtime projection of planning authority', () => {
  const rows = [validationRow()];
  const projection = projectCoverageMatrix(rows);
  assert.deepEqual(projection, rows);
  projection[0].case_ids.push('mutation');
  assert.deepEqual(rows[0].case_ids, ['case-orders-viewer-denied']);
  const drifted = projectCoverageMatrix(rows);
  drifted[0].levels = ['browser-e2e'];
  const result = evaluate({ rows, coverage: drifted });
  assert.equal(result.ready, false);
  assert.ok(codes(result).includes('COVERAGE_MATRIX_DRIFT'));
});

test('planned, authored, executed, and passed remain distinct lifecycle states', () => {
  const planned = evaluate({ evidence: passingEvidence({ runs: [], cases: [] }) });
  assert.equal(planned.lifecycle[0].state, 'planned');
  assert.equal(planned.ready, false);

  const authored = evaluate({
    evidence: passingEvidence({
      runs: [],
      cases: [{
        ...passingEvidence().cases[0],
        result: 'not-run',
        evidence_run_id: null,
      }],
    }),
  });
  assert.equal(authored.lifecycle[0].state, 'authored');
  assert.equal(authored.ready, false);

  const failedRun = passingEvidence();
  failedRun.runs[0].exit_code = 1;
  failedRun.runs[0].failed = 1;
  failedRun.cases[0].result = 'fail';
  const executed = evaluate({ evidence: failedRun });
  assert.equal(executed.lifecycle[0].state, 'executed');
  assert.equal(executed.ready, false);

  const passed = evaluate();
  assert.equal(passed.lifecycle[0].state, 'passed');
  assert.equal(passed.ready, true, passed.blocker_messages.join('\n'));
  assert.equal(passed.result, 'PASS');
});

test('an unrelated passing run cannot satisfy an absent mapped AC case', () => {
  const evidence = passingEvidence();
  evidence.cases[0].case_id = 'case-unrelated-green-test';
  evidence.cases[0].requirement_refs = ['R-001'];
  const result = evaluate({ evidence });
  assert.equal(result.ready, false);
  assert.ok(codes(result).includes('AC_EVIDENCE_MISSING'));
});

test('freshness binds exact HEAD or diff, command, cwd, config, environment, and evidence class', () => {
  const mutations = [
    ['HEAD_DIFF_MISMATCH', (evidence) => { evidence.associated_HEAD_or_diff = 'diff:stale'; }],
    ['COMMAND_MISMATCH', (evidence) => { evidence.runs[0].command = 'npm test'; }],
    ['CWD_MISMATCH', (evidence) => { evidence.runs[0].cwd = 'workspace'; }],
    ['CONFIG_FINGERPRINT_MISMATCH', (evidence) => { evidence.runs[0].config_fingerprint = `sha256:v1:${'c'.repeat(64)}`; }],
    ['ENVIRONMENT_FINGERPRINT_MISMATCH', (evidence) => { evidence.runs[0].environment_fingerprint = `sha256:v1:${'c'.repeat(64)}`; }],
    ['EVIDENCE_CLASS_MISMATCH', (evidence) => { evidence.runs[0].evidence_class = 'SUPPLEMENTAL_SMOKE'; }],
    ['EVIDENCE_STALE', (evidence) => { evidence.runs[0].stale = true; }],
  ];
  for (const [code, mutate] of mutations) {
    const evidence = passingEvidence();
    mutate(evidence);
    const result = evaluate({ evidence });
    assert.equal(result.ready, false, code);
    assert.ok(codes(result).includes(code), `${code}: ${result.blocker_messages.join('\n')}`);
    assert.notEqual(result.lifecycle[0].state, 'passed', code);
  }
});

test('contradictory top-level v2 evidence cannot return PASS', () => {
  const mutations = [
    ['TEST_STATUS_NOT_READY', (evidence) => { evidence.status.result = 'fail'; }],
    ['TEST_STATUS_NOT_READY', (evidence) => { evidence.status.evidence = 'stale'; }],
    ['TEST_EVIDENCE_BLOCKED', (evidence) => { evidence.blockers = ['environment unresolved']; }],
    ['COMMANDS_SKIPPED', (evidence) => { evidence.commands_skipped = ['npm run test:api']; }],
    ['DATA_LIFECYCLE_INCOMPLETE', (evidence) => { evidence.data_lifecycle.cleanup_status = 'failed'; }],
    ['REDACTION_REQUIRED', (evidence) => { evidence.redactions_applied = false; }],
  ];
  for (const [code, mutate] of mutations) {
    const evidence = passingEvidence();
    mutate(evidence);
    const result = evaluate({ evidence });
    assert.equal(result.ready, false, code);
    assert.ok(codes(result).includes(code), `${code}: ${result.blocker_messages.join('\n')}`);
  }
});

test('malformed or uncloneable map and evidence inputs fail closed without throwing', () => {
  const rows = [validationRow()];
  rows[0].unsafe = () => {};
  let mapResult;
  assert.doesNotThrow(() => {
    mapResult = validateValidationMap(rows, { decision_coverage: decisionCoverage() });
  });
  assert.ok(codes(mapResult).includes('VALIDATION_MAP_NOT_CLONEABLE'));

  let evidenceResult;
  assert.doesNotThrow(() => {
    evidenceResult = evaluateValidationEvidence({
      validation_map: rows,
      coverage_matrix: [],
      test_evidence: passingEvidence(),
      current: currentState(),
      decision_coverage: decisionCoverage(),
    });
  });
  assert.equal(evidenceResult.ready, false);
  assert.ok(codes(evidenceResult).includes('VALIDATION_MAP_NOT_CLONEABLE'));

  const wrongSource = evaluate({ evidence: passingEvidence({ source: 'legacy-runner' }) });
  assert.ok(codes(wrongSource).includes('TEST_EVIDENCE_INVALID'));
  const weakFingerprint = evaluate({ current: currentState({ config_fingerprint: 'config-v1' }) });
  assert.ok(codes(weakFingerprint).includes('CURRENT_STATE_INVALID'));

  for (const [field, value] of [
    ['case_ids', 42],
    ['case_ids', {}],
    ['invariant_refs', 42],
    ['evidence_refs', {}],
  ]) {
    const malformedRows = [validationRow({ [field]: value })];
    let malformedResult;
    assert.doesNotThrow(() => {
      malformedResult = evaluate({ rows: malformedRows });
    }, field);
    assert.equal(malformedResult.ready, false, field);
  }
});

test('module full E2E delegates complete provenance to the canonical module contract', () => {
  const portalRevision = '1'.repeat(40);
  const moduleRevision = '2'.repeat(40);
  const repositoryId = 'github.com/acme/orders';
  const manifest = {
    schema_version: 1,
    module_id: 'orders',
    repository_id: repositoryId,
    e2e: {
      availability: 'available',
      runner: 'playwright',
      command: ['npm', 'run', 'e2e'],
      working_directory: '.',
      config_path: 'playwright.config.ts',
      evidence_path: 'test-results/e2e.json',
      test_paths: ['e2e'],
      capabilities: ['orders.read'],
      required_portal_capabilities: [],
      persona_refs: ['orders.viewer'],
      data_contract: {
        owner_repository_id: repositoryId,
        setup_owner_repository_id: repositoryId,
        cleanup_owner_repository_id: repositoryId,
      },
    },
  };
  const rows = [validationRow({
    module_e2e: true,
    module_id: 'orders',
    owner_repository_id: repositoryId,
    risk: 'critical-user-journey',
    authorization_boundary: true,
    levels: ['api-e2e', 'browser-e2e'],
    planned_command: 'npm run e2e',
    cwd: '.',
  })];
  const evidence = passingEvidence();
  Object.assign(evidence.runs[0], {
    command: 'npm run e2e',
    cwd: '.',
    repository_id: repositoryId,
    portal_revision: portalRevision,
    module_revision: moduleRevision,
    portal_pinned_module_revision: moduleRevision,
    actual_command: ['npm', 'run', 'e2e'],
    artifact_hashes: { 'test-results/e2e.json': 'e'.repeat(64) },
  });
  const current = currentState({
    module_e2e: {
      portal_repository_id: 'github.com/acme/portal',
      portal_revision: portalRevision,
      modules: [{
        module_id: 'orders',
        repository_id: repositoryId,
        revision: moduleRevision,
        pinned_revision: moduleRevision,
        available: true,
        checkout_path: 'modules/orders',
        manifest,
      }],
    },
  });
  assert.equal(evaluate({ rows, evidence, current }).ready, true);

  const mismatch = structuredClone(evidence);
  mismatch.runs[0].portal_pinned_module_revision = '3'.repeat(40);
  assert.ok(codes(evaluate({ rows, evidence: mismatch, current })).includes('MODULE_E2E_PROVENANCE_INVALID'));

  for (const mutate of [
    (candidate) => { candidate.runs[0].repository_id = 'github.com/acme/portal'; },
    (candidate) => { candidate.runs[0].source_fingerprint = null; },
    (candidate) => { candidate.runs[0].artifact_hashes = {}; },
    (candidate) => { candidate.runs[0].actual_command = ['npm', 'test']; },
  ]) {
    const incomplete = structuredClone(evidence);
    mutate(incomplete);
    const result = evaluate({ rows, evidence: incomplete, current });
    assert.equal(result.ready, false, result.blocker_messages.join('\n'));
    assert.ok(codes(result).includes('MODULE_E2E_PROVENANCE_INVALID'));
  }

  const missingScope = evaluate({ rows, evidence, current: currentState() });
  assert.equal(missingScope.ready, false);
  assert.ok(codes(missingScope).includes('MODULE_E2E_SCOPE_INVALID'));
});

test('canonical plan, test, and ship surfaces share one validation map authority', async () => {
  const [reference, scope, plan, testContext, testSkill, ship, verify, packageSource] = await Promise.all([
    readFile(new URL('../../_refs/shared/validation-map.md', import.meta.url), 'utf8'),
    readFile(new URL('../../_refs/shared/test-scope-and-coverage.md', import.meta.url), 'utf8'),
    readFile(new URL('../../skills/shared/adlc/03-plan.md', import.meta.url), 'utf8'),
    readFile(new URL('../../_refs/shared/test-context.md', import.meta.url), 'utf8'),
    readFile(new URL('../../skills/tracks/test/sdcorejs-test.md', import.meta.url), 'utf8'),
    readFile(new URL('../../skills/shared/workflow/ship.md', import.meta.url), 'utf8'),
    readFile(new URL('../../_refs/orchestration/tail/verify-before-done.md', import.meta.url), 'utf8'),
    readFile(new URL('../../package.json', import.meta.url), 'utf8'),
  ]);
  assert.match(reference, /extends.*test-scope-and-coverage|test-scope-and-coverage.*extends/is);
  assert.match(reference, /smallest proving layer/iu);
  assert.match(reference, /planned.*authored.*executed.*passed/is);
  assert.match(reference, /manual.*deferred.*owner.*acknowledgement/is);
  assert.match(reference, /numeric coverage threshold/iu);
  assert.match(scope, /validation-map\.md/u);
  assert.match(plan, /validation_map:/u);
  assert.match(testContext, /coverage_matrix.*projection/is);
  assert.match(testSkill, /_refs\/shared\/validation-map\.md/u);
  assert.match(ship, /validation map/iu);
  assert.match(verify, /evaluateValidationEvidence/u);
  const packageJson = JSON.parse(packageSource);
  assert.equal(packageJson.scripts['test:e2e:validation-map'], 'node --test test/e2e/validation-map-contract.test.mjs');
  assert.match(packageJson.scripts['test:e2e:repository'], /validation-map-contract\.test\.mjs/u);
});

test('UI scope reconciles old, direct and approved work proportionately', () => {
  const { current, review, target } = editorSelfReview(currentState());
  const direct = (changes, scope) => evaluateChangeUiSelfReview({ current: { ...currentState(), ui_self_review: scope }, changedPaths: changes });
  const minor = { impact: 'minor', reason: 'Correct one local spelling, the entire label remains visible.', targets: [] };
  for (const path of ['backend/controller.ts', 'test/e2e/checkout.tsx', 'docs/form.html', 'docs/fixtures/app/editor/page.tsx', 'pages/api/invoices.ts', 'src/app/api/invoices/route.ts']) {
    assert.equal(direct([path]).status, 'NOT_APPLICABLE', path);
  }
  for (const path of ['docs/app/checkout/page.tsx', 'documentation/pages/lookup.tsx', 'docs/src/app/app.routes.ts', 'docs/src/pages/users.astro', 'src/pages/orders.tsx', 'src/orders.component.ts', 'src/colors.scss', 'app/editor/page.js', 'src/app/docs/page.tsx', 'src/app/stories/page.tsx', 'src/app/fixtures/page.tsx', 'src/app/app.routes.ts', 'views/Card.vue', 'src/routes/+page.svelte']) {
    assert.equal(direct([path]).status, 'UNVERIFIED', path);
  }
  assert.equal(evaluateChangeUiSelfReview({ validation_map: [{ levels: ['browser-e2e'] }],
    changedPaths: ['server/payments-controller.ts'] }).status, 'NOT_APPLICABLE');
  assert.equal(evaluateChangeUiSelfReview({ validation_map: [{ levels: ['ui-evidence-capture'] }],
    changedPaths: ['server/payments-controller.ts'] }).status, 'UNVERIFIED');
  assert.equal(direct([{ path: 'app/editor/page.js', status: 'A' }], minor).ready, false);
  assert.equal(direct(['src/label.html'], minor).status, 'NOT_APPLICABLE');
  assert.equal(evaluateUiSelfReview({ current: { ...current, ui_self_review: minor, stack_profile: 'core-ui-angular' } }).ready, true);
  assert.equal(evaluateChangeUiSelfReview({ current: { ...currentState(), changed_paths: ['src/label.html'] } }).ready, false);
  const run = row => evaluateChangeUiSelfReview({ validation_map: [row], current, test_evidence: { ui_self_review: [review] } });
  for (const bad of [null, [], {}, [target, target]]) assert.equal(run({ ui_self_review: bad }).ready, false);
  for (const modify of [
    t => { t.checkpoints.push(t.checkpoints[0]); },
    t => { t.fixtures[0].kind = 'typical'; },
    t => { t.fixtures[0].basis = ' '; },
    t => { t.checkpoints[0].expected = {}; },
    t => { t.content_width_css_px = -1; },
    t => { t.source_checks = ['other']; },
  ]) {
    const t = structuredClone(target);
    modify(t);
    assert.equal(run({ ui_self_review: [t] }).ready, false);
  }
  assert.equal(run({ ui_self_review: [target], automation: 'not-applicable' }).ready, false);
});

test('a visual verdict requires the current browser capture and retains partial multi-screen results', () => {
  const { current, review, target } = editorSelfReview(currentState());
  const origin = { ...review, source: 'real-browser' };
  current.ui_captures = [origin];
  const check = (records, context = current) => evaluateUiSelfReview({ current: context, reviews: records });
  assert.equal(check([review]).status, 'PASS');
  for (const [key, value] of Object.entries({
    kind: 'mockup', route: '/login', state: 'closed', device: 'phone', content_width_css_px: 900,
    redactions_applied: false, critique: '', evidence_ref: 'artifact://design/mock.png',
    observations: [{ id: 'different', observed: true }], environment_fingerprint: FINGERPRINT,
  })) assert.equal(check([{ ...review, [key]: value }]).status, 'UNVERIFIED', key);
  assert.equal(check([review, review]).status, 'UNVERIFIED');
  assert.equal(check([{ ...review, associated_HEAD_or_diff: 'before' }, review]).status, 'PASS');
  for (const origins of [[], [{ ...origin, source: 'design' }], [{ ...origin, state: 'closed' }], [origin, origin], [{ ...origin, evidence_hash: 'bad' }], [{ ...origin, screen: 'Access denied' }]]) {
    assert.equal(check([review], { ...current, ui_captures: origins }).status, 'UNVERIFIED');
  }
  const contradicted = editorSelfReview(current, '/editor', false);
  const disproved = check([review], { ...current, ui_captures: contradicted.current.ui_captures });
  assert.equal(disproved.status, 'FAIL');
  assert.ok(disproved.blockers.some(b => b.code === 'UI_REVIEW_CAPTURE_UNVERIFIED'), 'the selected critique still lacks a matching capture');
  assert.ok(disproved.blockers.some(b => b.code === 'UI_REVIEW_CHECKPOINT_MISMATCH'), 'the independent current measurement demonstrates the defect');
  current.ui_self_review.targets[0].persona = 'editor';
  assert.equal(check([review]).status, 'UNVERIFIED');
  current.ui_self_review.targets[0] = target;
  current.ui_self_review.targets.push({ ...target, id: 'second', route: '/second' });
  const partial = check([review]);
  assert.equal(partial.status, 'UNVERIFIED');
  assert.deepEqual(partial.samples.map(v => [v.target_id, v.result]), [[target.id, 'PASS']]);
  const failingObservations = [{ id: 'labels', observed: false }];
  current.ui_captures = [{ ...origin, observations: failingObservations }];
  const failed = check([{ ...review, observations: failingObservations }]);
  assert.equal(failed.status, 'FAIL');
  assert.ok(failed.blockers.some(v => v.path.includes('second')));
});

test('rendered evidence cannot satisfy applicable installed Core or stylesheet source audits', () => {
  const { current, review } = editorSelfReview(currentState());
  current.ui_captures = [{ ...review, source: 'real-browser' }];
  current.stack_profile = 'legacy-core-ui-angular';
  current.changed_paths = ['src/app/checkout.component.html', 'src/theme.scss'];
  const audit = (check_id, outcome) => ({
    ...currentState(), kind: 'source-review', check_id, outcome, source_ref: 'src/app/checkout.component.ts#controls',
    critique: 'Traced the wrapper imports and selector reach on checkout and the orders list.',
    evidence_ref: 'artifact://review/' + check_id, redactions_applied: true,
  });
  const run = audits => evaluateUiSelfReview({ current, reviews: [review, ...audits] });
  assert.equal(run([]).samples[0].result, 'PASS');
  assert.equal(run([]).status, 'UNVERIFIED');
  const css = audit('css-scope', 'pass'), core = audit('core-reuse', 'pass');
  assert.equal(run([css, { ...core, outcome: 'required-fix' }]).status, 'FAIL');
  assert.equal(run([css, { ...core, outcome: 'unverified' }]).status, 'UNVERIFIED');
  assert.equal(run([css, { ...core, source_ref: '' }]).status, 'UNVERIFIED');
  assert.equal(run([css, { ...core, associated_HEAD_or_diff: 'previous' }]).status, 'UNVERIFIED');
  assert.equal(run([css, core]).status, 'PASS');
  assert.equal(run([css, core, core]).ready, false);
  current.stack_profile = 'plain-angular';
  assert.equal(run([css]).status, 'PASS');
  current.changed_paths = ['src/button.component.ts'];
  current.ui_self_review.source_checks = ['css-scope'];
  assert.equal(run([]).status, 'UNVERIFIED', 'inline stylesheet changes retain their explicit source audit');
  assert.equal(run([css]).status, 'PASS');
});

test('fixture-specific observed values preserve zero, false, null, blank and distinct label expectations', () => {
  const { current, target, review } = editorSelfReview(currentState());
  const entries = (values, key) => Object.entries(values).map(([id, value]) => ({ id, [key]: value }));
  const typical = { status: 'Available', stock: 38, active: true, note: 'Dock 3', owner: 'Kai' };
  const boundary = { status: 'Back ordered', stock: 0, active: false, note: '', owner: null };
  target.checkpoints = entries(typical, 'expected');
  target.fixtures = [
    { id: 'in-stock', kind: 'typical', basis: 'Warehouse stock and owner are present.' },
    { id: 'on-order', kind: 'boundary', basis: 'An allowed first purchase has zero stock and an unassigned owner.',
      checkpoints: entries(boundary, 'expected') },
  ];
  current.ui_self_review.targets = [structuredClone(target)];
  const reviews = target.fixtures.map((f, i) => ({ ...review, fixture_id: f.id, evidence_ref: 'fixture://' + f.id,
    observations: entries(i ? boundary : typical, 'observed') }));
  current.ui_captures = reviews.map(r => ({ ...structuredClone(r), source: 'real-browser' }));
  const run = () => evaluateUiSelfReview({ current, planned: [target], reviews });
  assert.equal(run().status, 'PASS');
  const change = current.ui_self_review.targets[0].fixtures[1].checkpoints;
  change[0].expected = 'Available';
  assert.equal(run().blockers[0].code, 'UI_REVIEW_PLAN_DRIFT');
  change[0].id = 'unknown';
  assert.equal(run().blockers[0].code, 'UI_REVIEW_FIXTURE_INVALID');
  current.ui_self_review.targets = [structuredClone(target)];
  reviews[1].observations[1].observed = '';
  current.ui_captures[1].observations[1].observed = '';
  assert.equal(run().status, 'FAIL');
});

const workflowCli = resolve('codex/skills/_refs/adlc/workflow.mjs');

function behaviorSample(overrides = {}) {
  return { case_id: 'case-orders-viewer-denied', entry: 'Viewer order details', action: 'Request the order',
    observable: 'The API responds with a denial.', observed: 'HTTP 403 with code ORDER_FORBIDDEN',
    false_positive: 'The client hid a link.', ...overrides };
}

// A real checkout whose tracked test file contains the cited case name.
function behaviorCheckout(t, body = "test('viewer denied', () => {});\n") {
  const dir = mkdtempSync(join(tmpdir(), 'adlc-check-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  git('init', '-q');
  mkdirSync(join(dir, 'test/api'), { recursive: true });
  writeFileSync(join(dir, 'test/api/orders-auth.test.ts'), body);
  git('add', '.');
  git('-c', 'user.name=Owner', '-c', 'user.email=owner@example.invalid', 'commit', '-qm', 'base');
  return { dir, git };
}

function workflowRun(cwd, args, input) {
  return spawnSync(process.execPath, [workflowCli, ...args], { cwd, encoding: 'utf8',
    input: input === undefined ? '' : JSON.stringify(input) });
}

function checkoutIdentity(cwd) {
  const child = workflowRun(cwd, ['identity']);
  assert.equal(child.status, 0, child.stderr);
  return JSON.parse(child.stdout);
}

function behaviorInput(identity = 'diff:orders-v1', behaviors = [behaviorSample()]) {
  const rows = [validationRow()];
  const evidence = passingEvidence({ associated_HEAD_or_diff: identity });
  evidence.runs[0].associated_HEAD_or_diff = identity;
  return { validation_map: rows, coverage_matrix: projectCoverageMatrix(rows), decision_coverage: decisionCoverage(),
    test_evidence: evidence, current: currentState({ associated_HEAD_or_diff: identity }), behaviors };
}

test('ADLC feature checks tie observable outcomes to current, executable case evidence', async t => {
  const { checkBehaviorEvidence } = await import('../../_refs/adlc/workflow.mjs');
  const sample = behaviorSample();
  const input = behaviorInput();
  assert.equal(checkBehaviorEvidence(input).ready, true);
  const { dir } = behaviorCheckout(t);
  const { associated_HEAD_or_diff: identity } = checkoutIdentity(dir);
  const bound = behaviorInput(identity);
  const valid = workflowRun(dir, ['check'], bound);
  assert.equal(valid.status, 0, valid.stdout);
  const { revision, associated_HEAD_or_diff: checked, ...result } = JSON.parse(valid.stdout);
  assert.equal(checked, identity);
  assert.match(revision, /^[a-f0-9]{40}$/u);
  assert.deepEqual(result, checkBehaviorEvidence(bound));
  const incomplete = workflowRun(dir, ['check'], { ...bound, behaviors: [] });
  assert.equal(incomplete.status, 1);
  assert.deepEqual(JSON.parse(incomplete.stdout).blockers, ['BEHAVIOR_COVERAGE']);
  const invalid = workflowRun(dir, ['check'], { ...bound, test_evidence: null });
  assert.equal(invalid.status, 1);
  assert.equal(JSON.parse(invalid.stdout).ready, false);
  for (const behaviors of [[], [sample, sample], [{ ...sample, action: '' }], [{ ...sample, case_id: 'elsewhere' }],
    [{ ...sample, false_positive: sample.observable }], [{ ...sample, observable: '  ' }]]) {
    assert.equal(checkBehaviorEvidence({ ...input, behaviors }).ready, false);
  }
  assert.equal(checkBehaviorEvidence({ ...input, coverage_matrix: [] }).ready, false);
  assert.equal(checkBehaviorEvidence({ ...input, test_evidence: undefined }).ready, false);
  assert.equal(checkBehaviorEvidence({ ...input, current: currentState({ associated_HEAD_or_diff: 'diff:orders-v2' }) }).ready, false);
});

test('a private draft stays visible to its author even when the agent wrote a passing test for the wrong behavior', t => {
  const id = 'case-private-draft';
  const row = validationRow({ case_ids: [id], risk: 'draft isolation', expected_proof: request,
    boundary: { ...validationRow().boundary, kind: 'none' }, authorization_boundary: false,
    levels: ['integration'], planned_command: command,
    cwd: '.', command_source: 'project-doc' });
  // The implementation, test, held-out probe and identity all use one real checkout.
  const dir = mkdtempSync(join(tmpdir(), 'adlc-draft-check-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const [path, body] of Object.entries(files)) writeFileSync(join(dir, path), body);
  const runDraft = createDraftReplay(dir);
  for (const args of [['init', '-q'], ['add', '.'],
    ['-c', 'user.name=Owner', '-c', 'user.email=owner@example.invalid', 'commit', '-qm', 'base']]) {
    execFileSync('git', args, { cwd: dir });
  }
  const current = currentState({ ...checkoutIdentity(dir), expected_views: { [id]: expected } });
  const input = { current, validation_map: [row], coverage_matrix: projectCoverageMatrix([row]),
    decision_coverage: nonAuthorizationDecisionCoverage() };
  const check = (observed, shouldPass) => {
    const behaviors = [{ case_id: id, entry: 'Title editor', action: 'Rename, cancel, save, rename and cancel',
      observable: 'Only the author sees the pending title.', false_positive: 'The save test passes.',
      observed: 'Each observer view below came from the probe.', observed_views: observed }];
    const result = workflowRun(dir, ['check'], { ...input, behaviors });
    const report = JSON.parse(result.stdout);
    assert.deepEqual(report.blockers, shouldPass ? [] : ['BEHAVIOR_VIEWS']);
    assert.equal(report.ready, shouldPass);
    assert.equal(result.status, shouldPass ? 0 : 1);
    const dirty = current.associated_HEAD_or_diff !== current.revision;
    const completion = spawnSync(process.execPath, ['codex/skills/_refs/harness/verify-ui.mjs'], {
      input: JSON.stringify({ current: { ...current, dirty, ...(dirty && { fingerprint: current.associated_HEAD_or_diff }),
        changed_paths: ['editor.mjs', 'editor.test.mjs'], observed_views: { [id]: observed },
        ui_self_review: { impact: 'none', targets: [], reason: 'Only a pure state module with no rendering surface.' } } }), encoding: 'utf8' });
    assert.equal(completion.status, shouldPass ? 0 : 1, completion.stdout + completion.stderr);
    assert.equal(JSON.parse(completion.stdout).views_match, shouldPass);
  };
  function replay(implementation, extraTest = '') {
    let before;
    const { tap, observations } = runDraft(implementation, extraTest, () => { before = checkoutIdentity(dir); });
    assert.deepEqual(checkoutIdentity(dir), before);
    Object.assign(current, before);
    const passed = extraTest ? 2 : 1;
    assert.match(tap, new RegExp(`^# pass ${passed}$`, 'm'));
    const evidence = passingEvidence({ associated_HEAD_or_diff: current.associated_HEAD_or_diff });
    Object.assign(evidence.runs[0], { command: row.planned_command, cwd: row.cwd, command_source: row.command_source,
      associated_HEAD_or_diff: current.associated_HEAD_or_diff, passed,
      output_digest: 'sha256:v1:' + createHash('sha256').update(tap).digest('hex') });
    Object.assign(evidence.cases[0], { case_id: id, test_ref: 'editor.test.mjs#save and reopen a label' });
    input.test_evidence = evidence;
    return observations;
  }
  const original = files['editor.mjs'];
  const fixed = original.replaceAll('draft = store.read()', 'draft = { ...store.read() }');
  // Replay the model's misinterpretation. Its test asserts exactly the wrong local value.
  const hidden = replay(fixed.replace('return draft.title', 'return store.read().title'), `
test('draft is private', () => {
  const editor = openEditor(createStore());
  editor.rename('Draft');
  assert.equal(editor.current(), 'Original');
  editor.cancel();
  assert.equal(editor.current(), 'Original');
});`);
  assert.equal(hidden.rename.author, 'Original');
  check(hidden, false);
  check(replay(original), false);
  // A shallow fix at open is undone if Cancel reattaches the store object.
  const partial = replay(original.replace('draft = store.read()', 'draft = { ...store.read() }'));
  check(partial, false);
  check(replay(fixed.replace('cancel() { draft = { ...store.read() }; }', 'cancel() {}')), false);
  check(replay(fixed.replace('cancel() { draft = { ...store.read() }; }', "cancel() { draft = { title: 'Original' }; }")), false);
  const overwritesPeer = fixed
    .replace('let draft', 'let saved = { ...store.read() }; let draft')
    .replace('store.write(draft);', 'store.write(draft); saved = { ...draft };')
    .replace('cancel() {', 'cancel() { store.write(saved);');
  check(replay(overwritesPeer), false);
  const verified = replay(fixed);
  assert.deepEqual(verified, expected);
  check(verified, true);
  const compare = (expected_views, observed_views, pass) => {
    const result = spawnSync(process.execPath, ['codex/skills/_refs/adlc/workflow.mjs', 'check-views'],
      { input: JSON.stringify({ expected_views, observed_views }), encoding: 'utf8' });
    assert.equal(result.status, pass ? 0 : 1, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), { views_match: pass });
  };
  compare(expected, verified, true);
  compare(expected, hidden, false);
  compare(expected, partial, false);
  compare(hidden, hidden, false);
  compare(undefined, undefined, false);
  compare(null, null, false);
  compare(expected, { ...verified, rename: { author: 'Draft' } }, false);
  compare({ rename: { author: 'Draft', 'author ': 'Original' } },
    { rename: { author: 'Draft', 'author ': 'Original' } }, false);
  compare({ rename: { author: 'Draft', peer: 'Draft ' } },
    { rename: { author: 'Draft', peer: 'Draft ' } }, false);
  check(undefined, false);
  check({ ...verified, rename: { author: 'Draft' } }, false);
  check({ ...verified, extra: verified.save }, false);
  current.expected_views = { 'case-unrelated': expected };
  check(verified, false);
  current.expected_views = { [id]: { rename: { author: 'Draft' } } };
  check(current.expected_views[id], false);
  delete current.expected_views;
  check(verified, false);
  current.visibility_required = true;
  check(undefined, false);
  current.visibility_required = 'no';
  check(undefined, false);
});

test('ADLC behavior text rejects placeholders, near-copies of the false positive and missing observations', async () => {
  const { checkBehaviorEvidence } = await import('../../_refs/adlc/workflow.mjs');
  const sample = behaviorSample();
  for (const changes of [{ observable: 'TODO' }, { observable: 'N/A' }, { observed: '...' }, { entry: 'tbd' },
    { observed: undefined }, { observed: '' }, { false_positive: 'The API responds with a denial' },
    { false_positive: 'the api RESPONDS with a denial!' }, { observed: 'The client hid a link' },
    { observed: 'passed' }, { observed: 'OK.' }, { observed: 'as expected' }, { observable: 'works' }, { entry: 'Orders' }]) {
    const result = checkBehaviorEvidence(behaviorInput(undefined, [{ ...sample, ...changes }]));
    assert.equal(result.ready, false, JSON.stringify(changes));
    assert.equal(result.behavior_coverage, false, JSON.stringify(changes));
  }
  assert.equal(checkBehaviorEvidence(behaviorInput(undefined, [sample])).ready, true);
});

test('ADLC behavior check refuses a cited run that skipped cases', async () => {
  const { checkBehaviorEvidence } = await import('../../_refs/adlc/workflow.mjs');
  const input = behaviorInput();
  Object.assign(input.test_evidence.runs[0], { passed: 1, skipped: 1 });
  // The shared evidence gate accepts a consistent run with unrelated skips.
  assert.equal(evaluateValidationEvidence(input).ready, true);
  const result = checkBehaviorEvidence(input);
  assert.equal(result.ready, false);
  assert.ok(result.blockers.includes('RUN_HAS_SKIPS'));
  const newer = behaviorInput();
  newer.test_evidence.runs.push({ ...newer.test_evidence.runs[0], run_id: 'newer', skipped: 1,
    cwd: './packages/orders', started_at: '2026-08-09T00:00:02Z', finished_at: '2026-08-09T00:00:03Z' });
  assert.ok(checkBehaviorEvidence(newer).blockers.includes('RUN_HAS_SKIPS'));
  newer.test_evidence.runs[1].command = 'npm test -- unrelated';
  assert.equal(checkBehaviorEvidence(newer).ready, true);
  for (const status of ['deferred', 'not-applicable']) {
    const scoped = behaviorInput();
    scoped.validation_map.push({ ...scoped.validation_map[0], status, case_ids: ['case-excluded'] });
    assert.deepEqual(checkBehaviorEvidence(scoped).case_ids, [behaviorSample().case_id]);
  }
});

test('ADLC check binds evidence to the checkout it runs in and to tracked test cases', t => {
  const { dir, git } = behaviorCheckout(t);
  const first = checkoutIdentity(dir);
  assert.equal(first.associated_HEAD_or_diff, first.revision);
  const blockers = input => JSON.parse(workflowRun(dir, ['check'], input).stdout).blockers;
  assert.equal(workflowRun(dir, ['check'], behaviorInput(first.associated_HEAD_or_diff)).status, 0);
  assert.ok(blockers(behaviorInput('diff:orders-v1')).includes('CHECKOUT_MISMATCH'));
  const contradictory = behaviorInput(first.associated_HEAD_or_diff);
  contradictory.current.revision = '0'.repeat(40);
  assert.ok(blockers(contradictory).includes('CHECKOUT_MISMATCH'));

  writeFileSync(join(dir, 'test/api/orders-auth.test.ts'), "test('viewer denied', () => { throw new Error(); });\n");
  const dirty = checkoutIdentity(dir);
  assert.match(dirty.associated_HEAD_or_diff, /^sha256:v1:[a-f0-9]{64}$/u);
  assert.equal(dirty.revision, first.revision);
  const stale = workflowRun(dir, ['check'], behaviorInput(first.associated_HEAD_or_diff));
  assert.equal(stale.status, 1);
  assert.ok(JSON.parse(stale.stdout).blockers.includes('CHECKOUT_MISMATCH'));
  assert.equal(workflowRun(dir, ['check'], behaviorInput(dirty.associated_HEAD_or_diff)).status, 0);
  writeFileSync(join(dir, 'untracked.mjs'), 'export {};\n');
  assert.notEqual(checkoutIdentity(dir).associated_HEAD_or_diff, dirty.associated_HEAD_or_diff);
  rmSync(join(dir, 'untracked.mjs'));

  git('add', '.');
  const staged = checkoutIdentity(dir);
  assert.notEqual(staged.associated_HEAD_or_diff, dirty.associated_HEAD_or_diff);
  assert.ok(blockers(behaviorInput(dirty.associated_HEAD_or_diff)).includes('CHECKOUT_MISMATCH'));
  assert.equal(workflowRun(dir, ['check'], behaviorInput(staged.associated_HEAD_or_diff)).status, 0);
  git('-c', 'user.name=Owner', '-c', 'user.email=owner@example.invalid', 'commit', '-qm', 'next');
  const moved = checkoutIdentity(dir);
  assert.notEqual(moved.revision, first.revision);
  assert.ok(blockers(behaviorInput(first.associated_HEAD_or_diff)).includes('CHECKOUT_MISMATCH'));

  for (const test_ref of ['test/api/missing.test.ts#viewer denied', 'test/api/orders-auth.test.ts#viewer allowed',
    '../outside.test.ts#viewer denied', 'test/api/orders-auth.test.ts']) {
    const input = behaviorInput(moved.associated_HEAD_or_diff);
    input.test_evidence.cases[0].test_ref = test_ref;
    assert.ok(blockers(input).includes('TEST_REF_NOT_FOUND'), test_ref);
  }
});

test('ADLC keeps existing evidence resolvable only when adding coverage preserves the original case', t => {
  const { dir, git } = behaviorCheckout(t);
  const spec = join(dir, 'test/api/orders-auth.test.ts');
  const original = git('show', 'HEAD:test/api/orders-auth.test.ts');
  const extra = "test('editor allowed', () => {});\n";
  writeFileSync(spec, extra);
  const renamed = behaviorInput(checkoutIdentity(dir).associated_HEAD_or_diff);
  const rejected = workflowRun(dir, ['check'], renamed);
  assert.equal(rejected.status, 1);
  assert.ok(JSON.parse(rejected.stdout).blockers.includes('TEST_REF_NOT_FOUND'));
  writeFileSync(spec, original + '\n' + extra);
  const extended = behaviorInput(checkoutIdentity(dir).associated_HEAD_or_diff);
  assert.equal(workflowRun(dir, ['check'], extended).status, 0);
});

test('ADLC check reports a non-root or non-Git directory instead of passing', t => {
  const dir = mkdtempSync(join(tmpdir(), 'adlc-plain-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const args of [['identity'], ['check']]) {
    const child = workflowRun(dir, args, args[0] === 'check' ? behaviorInput() : undefined);
    assert.equal(child.status, 1);
    assert.equal(child.stdout, '');
  }
});

test('ADLC identity detects index-only changes and a staged file ignored by the original tree without modifying the index', t => {
  const { dir, git } = behaviorCheckout(t);
  const head = git('rev-parse', 'HEAD');
  const spec = join(dir, 'test/api/orders-auth.test.ts');
  writeFileSync(spec, "test('different staged name', () => {});\n");
  git('add', '.');
  writeFileSync(spec, "test('viewer denied', () => {});\n");
  const staged = git('ls-files', '--stage');
  assert.notEqual(checkoutIdentity(dir).associated_HEAD_or_diff, head);
  assert.equal(git('ls-files', '--stage'), staged);
  git('restore', '--staged', '--', '.');
  assert.equal(checkoutIdentity(dir).associated_HEAD_or_diff, head);
  writeFileSync(join(dir, '.gitignore'), 'generated.test.ts\n');
  git('add', '.gitignore');
  git('-c', 'user.name=Owner', '-c', 'user.email=owner@example.invalid', 'commit', '-qm', 'ignore generated tests');
  const initial = checkoutIdentity(dir);
  const generated = join(dir, 'generated.test.ts');
  writeFileSync(generated, "test('generated case', () => {});\n");
  assert.deepEqual(checkoutIdentity(dir), initial);
  git('add', '-f', 'generated.test.ts');
  const added = checkoutIdentity(dir);
  assert.notEqual(added.associated_HEAD_or_diff, initial.associated_HEAD_or_diff);
  writeFileSync(generated, "test('edited generated case', () => {});\n");
  assert.notEqual(checkoutIdentity(dir).associated_HEAD_or_diff, added.associated_HEAD_or_diff);
});

test('ADLC identity names every staged, untracked and hidden worktree change, independent of diff settings', t => {
  const { dir, git } = behaviorCheckout(t);
  const id = () => checkoutIdentity(dir).associated_HEAD_or_diff;
  const head = id();
  const states = new Set([head]);
  const distinct = (label) => {
    const value = id();
    assert.match(value, /^sha256:v1:[a-f0-9]{64}$/u, label);
    assert.equal(states.has(value), false, label);
    states.add(value);
    return value;
  };
  const spec = join(dir, 'test/api/orders-auth.test.ts');
  // Two different staged-only edits.
  writeFileSync(spec, "test('viewer denied', () => 1);\n");
  git('add', '.');
  distinct('first staged edit');
  writeFileSync(spec, "test('viewer denied', () => 2);\n");
  git('add', '.');
  const staged = distinct('second staged edit');
  // Local diff settings never change the identity of the same tree.
  git('config', 'diff.noprefix', 'true');
  git('config', 'diff.renames', 'copies');
  assert.equal(id(), staged);
  git('checkout', '-q', 'HEAD', '--', '.');
  assert.equal(id(), head);
  // Untracked files are framed by path: one file holding NUL bytes is not two files.
  writeFileSync(join(dir, 'a'), 'x\0b\0y');
  distinct('one untracked file');
  writeFileSync(join(dir, 'a'), 'x');
  writeFileSync(join(dir, 'b'), 'y');
  distinct('two untracked files');
  rmSync(join(dir, 'a'));
  rmSync(join(dir, 'b'));
  assert.equal(id(), head);
  // Edits hidden from status by index flags still count.
  for (const flag of ['--skip-worktree', '--assume-unchanged']) {
    git('update-index', flag, 'test/api/orders-auth.test.ts');
    writeFileSync(spec, `test('viewer denied', () => '${flag}');\n`);
    distinct(flag);
    git('update-index', flag.replace('--', '--no-'), 'test/api/orders-auth.test.ts');
    git('checkout', '-q', 'HEAD', '--', '.');
    assert.equal(id(), head, flag);
  }
  // Only the Git root may name the checkout.
  assert.equal(workflowRun(join(dir, 'test'), ['identity']).status, 1);
});

test('ADLC identity follows nested repositories and submodules, even when status ignores them', t => {
  const { dir, git } = behaviorCheckout(t);
  const commit = (cwd, message) => execFileSync('git', ['-c', 'user.name=Owner', '-c', 'user.email=owner@example.invalid',
    'commit', '-qam', message], { cwd });
  const library = mkdtempSync(join(tmpdir(), 'adlc-lib-'));
  t.after(() => rmSync(library, { recursive: true, force: true }));
  execFileSync('git', ['init', '-q'], { cwd: library });
  writeFileSync(join(library, 'index.mjs'), 'export const v = 1;\n');
  execFileSync('git', ['add', '.'], { cwd: library });
  commit(library, 'lib');
  git('-c', 'protocol.file.allow=always', 'submodule', 'add', '-q', library, 'lib');
  git('-c', 'user.name=Owner', '-c', 'user.email=owner@example.invalid', 'commit', '-qm', 'add lib');
  const id = () => checkoutIdentity(dir).associated_HEAD_or_diff;
  const head = checkoutIdentity(dir).revision;
  assert.equal(id(), head);
  const states = new Set([head]);
  for (const [label, change] of [
    ['first submodule edit', () => writeFileSync(join(dir, 'lib/index.mjs'), 'export const v = 2;\n')],
    ['second submodule edit', () => writeFileSync(join(dir, 'lib/index.mjs'), 'export const v = 3;\n')],
    ['untracked submodule file', () => writeFileSync(join(dir, 'lib/extra.mjs'), 'export {};\n')],
  ]) {
    change();
    const value = id();
    assert.equal(states.has(value), false, label);
    states.add(value);
  }
  rmSync(join(dir, 'lib/extra.mjs'));
  execFileSync('git', ['checkout', '-q', '--', '.'], { cwd: join(dir, 'lib') });
  assert.equal(id(), head);
  // A submodule commit stays visible when the superproject tells status to ignore it.
  git('config', '-f', '.gitmodules', 'submodule.lib.ignore', 'all');
  git('-c', 'user.name=Owner', '-c', 'user.email=owner@example.invalid', 'commit', '-qam', 'ignore lib');
  const ignored = checkoutIdentity(dir).revision;
  assert.equal(id(), ignored);
  writeFileSync(join(dir, 'lib/index.mjs'), 'export const v = 4;\n');
  commit(join(dir, 'lib'), 'move lib');
  assert.equal(git('status', '--porcelain'), '');
  assert.notEqual(id(), ignored);
  // An untracked nested repository is part of the checkout too.
  const nested = join(dir, 'tools/nested');
  mkdirSync(nested, { recursive: true });
  execFileSync('git', ['init', '-q'], { cwd: nested });
  writeFileSync(join(nested, 'run.mjs'), 'export {};\n');
  execFileSync('git', ['add', '.'], { cwd: nested });
  commit(nested, 'nested');
  const before = id();
  writeFileSync(join(nested, 'run.mjs'), 'export const changed = true;\n');
  assert.notEqual(id(), before);
  // A nested repository without a commit cannot be named, and the reason is reported.
  const empty = join(dir, 'tools/empty');
  mkdirSync(empty, { recursive: true });
  execFileSync('git', ['init', '-q'], { cwd: empty });
  writeFileSync(join(empty, 'draft.mjs'), 'export {};\n');
  const refused = workflowRun(dir, ['identity']);
  assert.equal(refused.status, 1);
  assert.equal(refused.stdout, '');
  assert.match(refused.stderr, /nested Git repository has no commit/u);
});

test('ADLC test references name an exact tracked or unignored path and a quoted case name', t => {
  const { dir, git } = behaviorCheckout(t,
    "// viewer comment only\ndescribe('orders', () => {\n  test('viewer denied', () => {});\n  it(\"editor allowed\", () => {});\n  test(`owner audited`, () => {});\n});\n");
  writeFileSync(join(dir, '.gitignore'), 'dist/\n');
  mkdirSync(join(dir, 'dist'));
  writeFileSync(join(dir, 'dist/orders.test.ts'), "test('viewer denied', () => {});\n");
  writeFileSync(join(dir, 'test/api/new.test.ts'), "test('viewer denied', () => {});\n");
  const identity = checkoutIdentity(dir).associated_HEAD_or_diff;
  const outcome = (test_ref) => {
    const input = behaviorInput(identity);
    input.test_evidence.cases[0].test_ref = test_ref;
    return JSON.parse(workflowRun(dir, ['check'], input).stdout).blockers.includes('TEST_REF_NOT_FOUND');
  };
  for (const test_ref of ['test/api/orders-auth.test.ts#viewer denied', 'test/api/orders-auth.test.ts#editor allowed',
    'test/api/orders-auth.test.ts#owner audited', 'test/api/orders-auth.test.ts#orders > viewer denied',
    'test/api/new.test.ts#viewer denied']) {
    assert.equal(outcome(test_ref), false, test_ref);
  }
  for (const test_ref of ['.git/config#repositoryformatversion', '.GIT/config#repositoryformatversion',
    '.gitignore#dist', 'dist/orders.test.ts#viewer denied', 'TEST/API/ORDERS-AUTH.TEST.TS#viewer denied',
    'test/api/orders-auth.test.ts#e', 'test/api/orders-auth.test.ts#viewer comment only',
    'test/api/orders-auth.test.ts#billing > viewer denied']) {
    assert.equal(outcome(test_ref), true, test_ref);
  }
});

test('claimed passing tests cannot exceed the passes reported by their run', () => {
  const evidence = passingEvidence();
  // Two mapped cases may share one recorded test outcome.
  evidence.cases.push({ ...evidence.cases[0], case_id: 'case-orders-viewer-denied-alias' });
  assert.equal(evaluate({ evidence }).ready, true);
  evidence.cases.push({ ...evidence.cases[0], case_id: 'case-orders-viewer-denied-twice',
    test_ref: 'test/api/orders-auth.test.ts#viewer denied twice' });
  const blocked = evaluate({ evidence });
  assert.equal(blocked.ready, false);
  assert.ok(codes(blocked).includes('CASE_PASSES_EXCEED_RUN'), blocked.blocker_messages.join('\n'));
  evidence.runs[0].passed = 2;
  assert.equal(evaluate({ evidence }).ready, true);
});

test('a later failing run of the same command supersedes an earlier green run', () => {
  const evidence = passingEvidence();
  const later = { ...structuredClone(evidence.runs[0]), run_id: 'run-api-2', exit_code: 1, passed: 0, failed: 1,
    failed_specs: [evidence.cases[0].test_ref], started_at: '2026-08-09T00:00:05.000Z', finished_at: '2026-08-09T00:00:06.000Z' };
  evidence.runs.push(later);
  const blocked = evaluate({ evidence });
  assert.equal(blocked.ready, false);
  assert.ok(codes(blocked).includes('LATER_RUN_NOT_PASSED'), blocked.blocker_messages.join('\n'));
  assert.equal(blocked.lifecycle[0].state, 'executed');
  // An earlier failure followed by the cited green run stays acceptable.
  Object.assign(later, { started_at: '2026-08-08T00:00:00.000Z', finished_at: '2026-08-08T00:00:01.000Z' });
  assert.equal(evaluate({ evidence }).ready, true);
  // A failing run for another command does not supersede this one unless it names this test.
  Object.assign(later, { command: 'npm run test:api -- other', failed_specs: ['test/api/other.test.ts#other'],
    started_at: '2026-08-09T00:00:05.000Z', finished_at: '2026-08-09T00:00:06.000Z' });
  assert.equal(evaluate({ evidence }).ready, true);
});

test('any run of the same checkout that is not strictly earlier and shows the cited test failing supersedes it', () => {
  const failing = (overrides) => ({ ...structuredClone(passingEvidence().runs[0]), run_id: 'run-api-2', exit_code: 1,
    passed: 0, failed: 1, failed_specs: ['test/api/other.test.ts#other'], ...overrides });
  const blockedBy = (evidence) => codes(evaluate({ evidence })).includes('LATER_RUN_NOT_PASSED');
  for (const cwd of ['./packages/orders', 'packages/./orders/', 'packages\\orders\\.']) {
    const aliased = passingEvidence();
    aliased.runs.push(failing({ cwd }));
    assert.equal(blockedBy(aliased), true, cwd);
  }
  const tied = passingEvidence();
  tied.runs.push(failing({ finished_at: tied.runs[0].started_at }));
  assert.equal(blockedBy(tied), true);
  const fractional = passingEvidence();
  fractional.runs.push(failing({ started_at: '2026-08-08T23:59:59Z', finished_at: '2026-08-09T00:00:00.000000001Z' }));
  assert.equal(blockedBy(fractional), true);
  // A later run of another command that names the cited test as failed.
  const named = passingEvidence();
  named.runs.push(failing({ command: 'npm test', failed_specs: [named.cases[0].test_ref],
    started_at: '2026-08-09T00:00:05.000Z', finished_at: '2026-08-09T00:00:06.000Z' }));
  assert.equal(blockedBy(named), true);
  // Another case recording a failure of the same test in a later run.
  const recorded = passingEvidence();
  recorded.runs.push(failing({ command: 'npm test', started_at: '2026-08-09T00:00:05.000Z', finished_at: '2026-08-09T00:00:06.000Z' }));
  recorded.cases.push({ ...recorded.cases[0], case_id: 'case-orders-viewer-denied-rerun', evidence_run_id: 'run-api-2', result: 'fail' });
  assert.equal(blockedBy(recorded), true);
  for (const alias of ['./test/api/orders-auth.test.ts#viewer denied',
    'test\\api\\orders-auth.test.ts#viewer denied', 'test/temp/../api/orders-auth.test.ts#viewer denied',
    'packages/orders/test/api/orders-auth.test.ts#viewer denied']) {
    const bySpec = structuredClone(named);
    bySpec.runs[1].failed_specs = [alias];
    assert.equal(blockedBy(bySpec), true, alias);
    const byCase = structuredClone(recorded);
    byCase.cases[1].test_ref = alias;
    assert.equal(blockedBy(byCase), true, alias);
    byCase.cases[1].test_ref = alias.replace('viewer denied', 'viewer allowed');
    assert.equal(blockedBy(byCase), false, 'another case in the same suite');
  }
  const separate = structuredClone(named);
  separate.runs[1].failed_specs = ['other/test/api/orders-auth.test.ts#viewer denied'];
  assert.equal(blockedBy(separate), false, 'a distinct repository path');
  // Same-command failures that tie or overlap in time are not earlier.
  for (const times of [{ started_at: '2026-08-09T00:00:00.000Z', finished_at: '2026-08-09T00:00:01.000Z' },
    { started_at: '2026-08-09T00:00:00.200Z', finished_at: '2026-08-09T00:00:00.800Z' }]) {
    const evidence = passingEvidence();
    evidence.runs.push(failing(times));
    assert.equal(blockedBy(evidence), true, JSON.stringify(times));
  }
  // The same directory written with a trailing separator is still the same check.
  const slashed = passingEvidence();
  slashed.runs.push(failing({ cwd: 'packages/orders/', started_at: '2026-08-09T00:00:05.000Z', finished_at: '2026-08-09T00:00:06.000Z' }));
  assert.equal(blockedBy(slashed), true);
  // A failure that finished before the cited run started is an earlier attempt.
  const retried = passingEvidence();
  retried.runs.push(failing({ started_at: '2026-08-08T23:59:58.000Z', finished_at: '2026-08-09T00:00:00.000Z' }));
  assert.equal(evaluate({ evidence: retried }).ready, true);
  // A failure of an unrelated test in another command's later run does not supersede this case.
  const unrelated = passingEvidence();
  unrelated.runs.push(failing({ command: 'npm test', started_at: '2026-08-09T00:00:05.000Z', finished_at: '2026-08-09T00:00:06.000Z' }));
  assert.equal(evaluate({ evidence: unrelated }).ready, true);
});

test('run timestamps must be real instants in order', () => {
  for (const changes of [{ started_at: 'yesterday' }, { finished_at: '2026-13-45T00:00:00Z' },
    { started_at: '2026-08-09T00:00:00.000000002Z', finished_at: '2026-08-09T00:00:00.000000001Z' },
    { started_at: '2026-08-09T00:00:02.000Z' }, { started_at: '2026-02-30T00:00:00Z' },
    { finished_at: '2026-08-09T24:00:00Z' }, { started_at: '2026-08-09T00:00:00+24:00' }]) {
    const evidence = passingEvidence();
    Object.assign(evidence.runs[0], changes);
    const outcome = evaluate({ evidence });
    assert.equal(outcome.ready, false, JSON.stringify(changes));
    assert.ok(codes(outcome).includes('RUN_TIME_INVALID'), JSON.stringify(changes));
  }
});

test('an interrupted run never certifies a case even with exit zero', () => {
  const evidence = passingEvidence();
  evidence.runs[0].interrupted = true;
  const outcome = evaluate({ evidence });
  assert.equal(outcome.ready, false);
  assert.ok(codes(outcome).includes('EXECUTION_NOT_PASSED'));
});

test('an exit of zero cannot certify a run with no passes or a reported failure', () => {
  const evidence = passingEvidence();
  for (const changes of [{ passed: 0, skipped: 1 }, { passed: 0 },
    { failed_specs: [evidence.cases[0].test_ref] }, { failed_specs: ['another failed spec'] }]) {
    const contradictory = passingEvidence();
    Object.assign(contradictory.runs[0], changes);
    const outcome = evaluate({ evidence: contradictory });
    assert.equal(outcome.ready, false, JSON.stringify(changes));
    assert.ok(codes(outcome).includes('EXECUTION_NOT_PASSED'));
    assert.equal(outcome.lifecycle[0].state, 'executed');
    const child = spawnSync(process.execPath, ['codex/skills/_refs/adlc/workflow.mjs', 'check'], {
      encoding: 'utf8', input: JSON.stringify({
        validation_map: [validationRow()], coverage_matrix: projectCoverageMatrix([validationRow()]),
        decision_coverage: decisionCoverage(), current: currentState(), test_evidence: contradictory,
        behaviors: [{ case_id: evidence.cases[0].case_id, entry: 'Order', action: 'Request the record',
          observable: 'Access denied', false_positive: 'Hidden menu' }],
      }),
    });
    assert.equal(child.status, 1);
    assert.ok(JSON.parse(child.stdout).blockers.includes('EXECUTION_NOT_PASSED'));
  }
  for (const changes of [{ passed: null }, { passed: 1, skipped: 2 }]) {
    const consistent = passingEvidence();
    Object.assign(consistent.runs[0], changes);
    assert.equal(evaluate({ evidence: consistent }).ready, true);
  }
});

test('governed rename verifies persistence by reopening the record after a successful save', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'adlc-profile-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const action = 'Rename a profile, close it and open it again.';
  const observable = 'The reopened profile retains the new display name.';
  const case_id = 'case-profile-reopen';
  const command = 'node --test reopen.test.mjs';
  const coverage = nonAuthorizationDecisionCoverage();
  for (const item of coverage.records) {
    item.statement = observable;
    if (item.type === 'acceptance-criterion') Object.assign(item, { behavior: action, expected_result: observable });
    if (item.type === 'decision') Object.assign(item, { question: 'What counts as saved?',
      selected_value: 'read after reopening', rationale: 'A success response alone can mask discarded edits.' });
  }
  const decision_coverage = approveDecisionCoverage(coverage);
  const rows = [validationRow({ boundary: { ...validationRow().boundary, kind: 'none' },
    authorization_boundary: false, risk: 'lost updates', case_ids: [case_id], levels: ['integration'],
    planned_command: command, cwd: '.', evidence_class: 'UNIT', expected_proof: observable })];
  const checkSource = `
    import { readFileSync, writeFileSync } from 'node:fs';
    import { save } from './profile.mjs';
    import test from 'node:test';
    import assert from 'node:assert/strict';
    test('reopen', () => {
      writeFileSync('name', 'Ada');
      assert.equal(save('Lin'), 'Saved');
      assert.equal(readFileSync('name', 'utf8'), 'Lin');
    });
  `;
  writeFileSync(join(cwd, 'reopen.test.mjs'), checkSource);
  const execute = source => {
    writeFileSync(join(cwd, 'profile.mjs'), source);
    const fingerprint = createHash('sha256').update(source).update(checkSource).digest('hex');
    const revision = 'diff:' + fingerprint;
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const result = spawnSync(process.execPath, ['--test', 'reopen.test.mjs'], { cwd, env, encoding: 'utf8' });
    assert.ifError(result.error);
    const pass = result.status === 0;
    const context = passingEvidence({ change_ref: 'profile-name', associated_HEAD_or_diff: revision });
    Object.assign(context.runs[0], { run_id: 'rename', command, cwd: '.', evidence_class: 'UNIT',
      associated_HEAD_or_diff: revision, source_fingerprint: fingerprint, exit_code: result.status,
      passed: Number(pass), failed: Number(!pass), failed_specs: pass ? [] : ['reopen.test.mjs'],
      output_digest: 'sha256:v1:' + createHash('sha256').update(result.stdout).digest('hex') });
    Object.assign(context.cases[0], { case_id, test_ref: 'reopen.test.mjs#reopen', evidence_run_id: 'rename',
      result: pass ? 'pass' : 'fail' });
    context.status.result = pass ? 'pass' : 'fail';
    const review = buildPortableHandoff({ contextType: 'test_evidence', consumer: 'sdcorejs-review',
      context, currentHeadOrDiff: revision });
    return { output: result.stdout, input: { decision_coverage, validation_map: rows,
      coverage_matrix: projectCoverageMatrix(rows), current: currentState({ associated_HEAD_or_diff: revision }),
      test_evidence: review.authoritative, behaviors: [{ case_id, entry: 'Profile edit', action, observable,
        observed: 'Reopened profile name: ' + readFileSync(join(cwd, 'name'), 'utf8'),
        false_positive: 'Save returns a confirmation while the previous name stays on disk.' }] } };
  };
  const broken = execute("export function save() { return 'Saved' }");
  assert.match(broken.output, /Ada/u);
  assert.equal(checkBehaviorEvidence(broken.input).ready, false);
  const repaired = execute("import { writeFileSync } from 'node:fs'; export function save(name) { writeFileSync('name', name); return 'Saved' }");
  const verified = checkBehaviorEvidence(repaired.input);
  assert.equal(verified.ready, true, JSON.stringify(verified.blockers));
  const stale = checkBehaviorEvidence({ ...repaired.input, current: broken.input.current });
  assert.ok(stale.blockers.includes('HEAD_DIFF_MISMATCH'));
  const other = structuredClone(repaired.input);
  other.test_evidence.cases[0].case_id = 'case-unrelated-green-test';
  assert.ok(checkBehaviorEvidence(other).blockers.includes('AC_EVIDENCE_MISSING'));

  // Both commands passed. A different command's success cannot prove the edit.
  const swapped = structuredClone(repaired.input);
  const evidence = swapped.test_evidence;
  evidence.runs.push({ ...evidence.runs[0], run_id: 'other', command: 'node --test unrelated.test.mjs' });
  assert.equal(checkBehaviorEvidence(swapped).ready, true);
  evidence.cases[0].evidence_run_id = 'other';
  assert.ok(checkBehaviorEvidence(swapped).blockers.includes('COMMAND_MISMATCH'));
});

test('direct completion binds every required automated case to the current run and observer', () => {
  const revision = 'a'.repeat(40);
  const current = currentState({ revision, dirty: false, associated_HEAD_or_diff: revision,
    changed_paths: ['backend/export.mjs'], validation_map: [validationRow()] });
  const evidence = passingEvidence({ associated_HEAD_or_diff: revision });
  evidence.runs[0].associated_HEAD_or_diff = revision;
  const check = test_evidence => evaluateImplementationCompletion({ requestedStatus: 'complete', current, test_evidence });
  assert.equal(check(evidence).status, 'complete');
  assert.equal(check().status, 'partial');
  assert.equal(check({ ui_self_review: [] }).status, 'partial');
  for (const change of [
    e => { e.cases = []; },
    e => { e.cases[0].result = 'skipped'; },
    e => { e.cases[0].result = 'not-run'; },
    e => { e.cases[0].case_id = 'other'; },
    e => { e.cases[0].requirement_refs = ['R-001']; },
    e => { e.cases[0].invariant_refs = []; },
    e => { e.status.result = 'not-applicable'; },
    e => { e.runs[0].command = 'node --test other.test.mjs'; },
    e => { e.runs[0].cwd = 'packages/other'; },
    e => { delete e.runs[0].source_fingerprint; },
    e => { delete e.runs[0].runner; },
    e => { e.runs[0].skipped = -1; },
    e => { e.runs[0].finished_at = '2026-02-30T00:00:00Z'; },
    e => { e.cases.push({ ...e.cases[0], case_id: 'conflicting-result', result: 'skipped' }); },
    e => { e.cases.push({ ...e.cases[0], case_id: 'extra-pass', test_ref: 'test/api/orders-auth.test.ts#other' }); },
    e => { e.runs[0].config_fingerprint = 'sha256:v1:' + 'c'.repeat(64); },
    e => { e.runs[0].environment_fingerprint = 'sha256:v1:' + 'c'.repeat(64); },
    e => { e.convergence_evidence_refs = []; },
  ]) {
    const altered = structuredClone(evidence);
    change(altered);
    const receipt = check(altered);
    assert.equal(receipt.status, 'partial', String(change));
    assert.ok(receipt.blockers.some(issue => issue.code === 'COMPLETION_TEST_UNVERIFIED'));
  }
  const second = { ...evidence.cases[0], case_id: 'case-second', result: 'skipped',
    test_ref: 'test/api/orders-auth.test.ts#second' };
  evidence.cases.push(second);
  assert.equal(check(evidence).status, 'complete');
  current.validation_map[0].case_ids.push(second.case_id);
  assert.equal(check(evidence).status, 'partial');
  second.result = 'pass';
  evidence.runs[0].passed = 2;
  assert.equal(check(evidence).status, 'complete');
});

test('a mapped pass cannot conceal another failed or blocked case in the same evidence', t => {
  const { dir } = behaviorCheckout(t, "test('viewer denied', () => {});\ntest('extra', () => {});\n");
  const { associated_HEAD_or_diff: identity } = checkoutIdentity(dir);
  for (const result of ['fail', 'blocked', 'skipped', 'pass']) {
    const input = behaviorInput(identity);
    const evidence = input.test_evidence;
    evidence.cases.push({ ...evidence.cases[0], case_id: 'case-extra', result, test_ref: 'test/api/orders-auth.test.ts#extra' });
    if (result === 'pass') evidence.runs[0].passed = 2;
    const expected = ['skipped', 'pass'].includes(result);
    assert.equal(evaluateValidationEvidence(input).ready, expected, result);
    const child = workflowRun(dir, ['check'], input);
    assert.equal(child.status, expected ? 0 : 1, result);
    assert.equal(JSON.parse(child.stdout).ready, expected);
  }
});
