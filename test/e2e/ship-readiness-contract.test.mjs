import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';

import {
  createApprovedArtifact,
} from '../../_refs/shared/approved-artifact.mjs';
import {
  createConvergenceReceiptArtifact,
  evaluateConvergence,
} from '../../_refs/shared/convergence-contract.mjs';
import {
  evaluateGitArtifactDisposition,
  evaluateShipReadiness,
} from '../../_refs/shared/ship-readiness-contract.mjs';
import { convergenceFixture } from '../../authoring/evals/run-deterministic.mjs';
import { editorSelfReview } from './fixtures/ui-self-review-inputs.mjs';

const SHA = 'a'.repeat(40);
const FINGERPRINT = `sha256:${'b'.repeat(64)}`;
const PORTAL = 'github.com/acme/portal';
const MODULE = 'github.com/acme/module-a';
const MODULE_MAP = { 'module-a': SHA };

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize).sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right), 'en'));
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonicalize(value[key])]));
  return value;
}

function hash(value) {
  return `sha256:v1:${createHash('sha256').update(JSON.stringify(canonicalize(value))).digest('hex')}`;
}

function sealConvergence(projection) {
  const value = structuredClone(projection);
  delete value.provenance;
  return {
    ...value,
    provenance: {
      evaluator: 'sdcorejs-convergence:v1',
      input_hash: hash({ fixture: 'ship-readiness', change_ref: value.change_ref }),
      projection_hash: hash(value),
    },
  };
}

function convergenceInput(moduleRevisionMap = MODULE_MAP) {
  const input = convergenceFixture();
  input.change_ref = 'release-change';
  input.thread = { thread_id: 'thread-release', owner_thread_id: 'thread-release' };
  input.source = {
    repository_id: PORTAL,
    revision: SHA,
    fingerprint: FINGERPRINT,
    portal_revision: SHA,
    module_revision_map: moduleRevisionMap,
    pinned_module_revision_map: moduleRevisionMap,
  };
  for (const item of input.evidence) {
    item.source_revision = SHA;
    item.source_fingerprint = FINGERPRINT;
    item.portal_revision = SHA;
    item.module_revision_map = moduleRevisionMap;
  }
  input.lifecycle.verification_revision = SHA;
  input.lifecycle.artifact_thread_id = 'thread-release';
  return input;
}

function convergenceResult(overrides = {}) {
  const evaluated = evaluateConvergence(convergenceInput());
  return Object.keys(overrides).length === 0
    ? evaluated
    : sealConvergence({ ...evaluated, ...overrides });
}

function artifact() {
  return createApprovedArtifact({
    metadata: {
      schema_version: 1,
      artifact_id: 'plan-release',
      artifact_kind: 'plan',
      contract_id: 'contract-release',
      requirement_id: 'REQ-RELEASE',
      change_ref: 'release-change',
      track: 'workflow',
      stack_profile: 'general',
      owner_repository_id: PORTAL,
      owner_repository_role: 'portal',
      owner_module_id: 'portal',
      approval_source: 'explicit-user-choice',
      approved_at: '2026-07-31T00:00:00.000Z',
      approved_by: 'release-owner',
      repository_relative_path: '.sdcorejs/plans/release.md',
      source_revision: SHA,
      convergence_mode: 'feature',
      parent_repository_id: null,
      parent_references: [],
      supersedes: null,
    },
    body: '# Approved release plan\n',
  });
}

function evidence(evidenceType, evidenceClass, overrides = {}) {
  return {
    evidence_type: evidenceType,
    evidence_class: evidenceClass,
    result: 'PASSED',
    actual_command: ['npm', 'run', evidenceType],
    source_revision: SHA,
    source_fingerprint: FINGERPRINT,
    portal_revision: SHA,
    module_revision_map: MODULE_MAP,
    environment_fingerprint: 'windows-node-24-docker-available',
    finished_at: '2026-07-31T01:00:00.000Z',
    ...overrides,
  };
}

function validContract(overrides = {}) {
  const convergenceInputValue = convergenceInput();
  const convergence = evaluateConvergence(convergenceInputValue);
  return {
    schema_version: 1,
    source_identity: {
      source_revision: SHA,
      source_fingerprint: FINGERPRINT,
      portal_repository_id: PORTAL,
      portal_revision: SHA,
      owner_thread_id: 'thread-release',
      modules: [
        {
          module_id: 'module-a',
          repository_id: MODULE,
          revision: SHA,
          pinned_revision: SHA,
          required_for_release: true,
        },
      ],
    },
    approved_artifacts: [{ artifact: artifact(), parent_artifacts: [] }],
    convergence_result: convergence,
    convergence_receipt: createConvergenceReceiptArtifact(convergenceInputValue),
    findings: [],
    evidence: [
      evidence('angular-golden', 'golden-build'),
      evidence('nextjs-production-build', 'production-build'),
      evidence('nestjs-production-auth', 'production-integration', {
        provider_kind: 'oidc-jwks',
        production_provider_exercised: true,
      }),
      evidence('full-e2e', 'full-matrix'),
      evidence('module-e2e', 'module-matrix', { module_id: 'module-a' }),
    ],
    claims: { full_live_agent_coverage: false },
    delivery: {
      branch_ready_result: 'READY',
      branch_ready_source_fingerprint: FINGERPRINT,
      artifact_closure: 'complete',
      protected_branch: false,
      commit_created: true,
      clean_tree: true,
      remote_branch_exists: true,
    },
    release: {
      version_synchronized: true,
      changelog_current: true,
      immutable_tag_exists: false,
      github_release_exists: false,
      published: false,
    },
    ...overrides,
  };
}

test('current full evidence can be release-ready without claiming publication', () => {
  const result = evaluateShipReadiness(validContract());
  assert.equal(result.stages.ready_to_ship.status, 'READY');
  assert.equal(result.stages.commit_ready.status, 'READY');
  assert.equal(result.stages.push_ready.status, 'READY');
  assert.equal(result.stages.pr_ready.status, 'READY');
  assert.equal(result.stages.release_ready.status, 'READY');
  assert.equal(result.stages.actually_published.status, 'NOT_PUBLISHED');
  assert.deepEqual(result.automatic_actions, []);
});

test('Ship rejects a clean behavior receipt after a dirty change with no fresh identity', () => {
  const contract = validContract();
  contract.source_identity.dirty = true;
  const stages = evaluateShipReadiness(contract).stages;
  assert.equal(stages.ready_to_ship.status, 'BLOCKED');
  assert.equal(stages.commit_ready.status, 'BLOCKED');
  assert.equal(stages.release_ready.status, 'BLOCKED');
});

test('UI self-review binds verification and branch readiness to independently current render inputs', () => {
  const input = convergenceInput();
  const { current, review } = editorSelfReview({ associated_HEAD_or_diff: input.source.revision });
  Object.assign(input.source, current, { dirty: false });
  input.test_evidence = { ui_self_review: [review] };
  const contract = validContract({
    convergence_result: evaluateConvergence(input),
    convergence_receipt: createConvergenceReceiptArtifact(input),
  });
  Object.assign(contract.source_identity, structuredClone(current), { dirty: false });
  const stages = evaluateShipReadiness(contract).stages;
  assert.equal(stages.ready_to_ship.status, 'READY');
  assert.equal(stages.commit_ready.status, 'READY');
  contract.source_identity.environment_fingerprint = `sha256:v1:${'9'.repeat(64)}`;
  const stale = evaluateShipReadiness(contract).stages;
  assert.equal(stale.ready_to_ship.status, 'BLOCKED');
  assert.equal(stale.commit_ready.status, 'BLOCKED');
});

test('malformed readiness input fails closed instead of throwing', () => {
  assert.doesNotThrow(() => evaluateShipReadiness({ schema_version: 1 }));
  const result = evaluateShipReadiness({ schema_version: 1 });
  assert.equal(result.stages.ready_to_ship.status, 'BLOCKED');
  assert.match(
    result.stages.ready_to_ship.blockers.join(' '),
    /source identity|source_revision|source_fingerprint/iu,
  );
});

test('missing, blocked, deferred, stale, or source-mismatched convergence blocks ship and branch readiness', () => {
  const mutations = [
    ['missing', undefined],
    ['blocked', convergenceResult({ status: 'BLOCKED' })],
    ['deferred', convergenceResult({ status: 'DEFERRED' })],
    ['stale', convergenceResult({ fresh: false })],
    ['synthetic empty feature', convergenceResult({
      evidence_refs: [],
      summary: { requirements: 0, acceptance_criteria: 0, tasks: 0, changed_paths: 0, evidence: 0 },
    })],
    ['source mismatch', convergenceResult({
      source_identity: {
        ...convergenceResult().source_identity,
        revision: 'd'.repeat(40),
      },
    })],
  ];
  for (const [name, convergence_result] of mutations) {
    const result = evaluateShipReadiness(validContract({ convergence_result }));
    assert.equal(result.stages.ready_to_ship.status, 'BLOCKED', name);
    assert.equal(result.stages.commit_ready.status, 'BLOCKED', name);
    assert.match(result.stages.ready_to_ship.blockers.join(' '), /convergence/iu, name);
  }
});

test('equivalent module revision maps are independent of object insertion order', () => {
  const contract = validContract();
  const moduleBRevision = 'c'.repeat(40);
  contract.source_identity.modules.push({
    module_id: 'module-b',
    repository_id: 'github.com/acme/module-b',
    revision: moduleBRevision,
    pinned_revision: moduleBRevision,
    required_for_release: true,
  });
  const reorderedMap = {
    'module-b': moduleBRevision,
    'module-a': SHA,
  };
  for (const entry of contract.evidence) {
    entry.module_revision_map = reorderedMap;
  }
  const convergenceInputValue = convergenceInput(reorderedMap);
  contract.convergence_result = evaluateConvergence(convergenceInputValue);
  contract.convergence_receipt = createConvergenceReceiptArtifact(convergenceInputValue);
  contract.evidence.push(
    evidence('module-e2e', 'module-matrix', {
      module_id: 'module-b',
      module_revision_map: reorderedMap,
    }),
  );

  const result = evaluateShipReadiness(contract);
  assert.equal(result.stages.ready_to_ship.status, 'READY');
});

test('stale evidence and portal/module revision mismatches block readiness', () => {
  const staleContract = validContract();
  staleContract.evidence[3].source_fingerprint = `sha256:${'c'.repeat(64)}`;
  let result = evaluateShipReadiness(staleContract);
  assert.match(
    result.stages.ready_to_ship.blockers.join(' '),
    /stale source/iu,
  );

  const mismatch = validContract();
  mismatch.source_identity.modules[0].pinned_revision = 'd'.repeat(40);
  result = evaluateShipReadiness(mismatch);
  assert.match(
    result.stages.ready_to_ship.blockers.join(' '),
    /portal\/module revision mismatch/iu,
  );
});

test('mutated approved artifact and unresolved Critical or High findings block', () => {
  const mutated = validContract();
  mutated.approved_artifacts[0].artifact.body += 'mutation\n';
  let result = evaluateShipReadiness(mutated);
  assert.match(
    result.stages.ready_to_ship.blockers.join(' '),
    /approval hash mismatch/iu,
  );

  result = evaluateShipReadiness(
    validContract({
      findings: [
        { id: 'C1', severity: 'Critical', status: 'OPEN' },
        { id: 'H1', severity: 'High', status: 'ACKNOWLEDGED' },
      ],
    }),
  );
  assert.match(
    result.stages.ready_to_ship.blockers.join(' '),
    /unresolved CRITICAL/iu,
  );
  assert.match(
    result.stages.ready_to_ship.blockers.join(' '),
    /unresolved HIGH/iu,
  );
});

test('ship honors unresolved Important findings and explicit blocking gates', () => {
  const cases = [
    { id: 'I1', severity: 'Important', status: 'OPEN' },
    { id: 'G1', severity: 'Minor', gate: 'BLOCKER', status: 'DEFERRED' },
    { id: 'G2', severity: 'Low', gate: 'REQUIRED', status: 'OPEN' },
  ];
  for (const finding of cases) {
    const stage = (row) => evaluateShipReadiness(validContract({ findings: [row] })).stages.ready_to_ship;
    assert.ok(stage(finding).blockers.some((reason) => reason.includes(finding.id)), finding.id);
    assert.deepEqual(stage({ ...finding, status: 'VERIFIED' }).blockers, []);
  }
});

test('ship cannot promote a convention candidate or drop a separate required finding', () => {
  const candidate = { id: 'OBS-1', finding_kind: 'CONVENTION_CANDIDATE', severity: 'Info', gate: 'REQUIRED', status: 'OPEN' };
  const violation = { id: 'RULE-2', severity: 'Info', gate: 'REQUIRED', status: 'OPEN' };
  const stage = findings => evaluateShipReadiness(validContract({ findings })).stages.ready_to_ship;
  assert.deepEqual(stage([candidate]).blockers, []);
  assert.deepEqual(stage([candidate, violation]).blockers, ['unresolved REQUIRED finding: RULE-2']);
});

test('required module NOT RUN and fake production auth evidence are rejected', () => {
  const missingModule = validContract();
  missingModule.evidence.find(
    ({ evidence_type: type }) => type === 'module-e2e',
  ).result = 'NOT RUN';
  let result = evaluateShipReadiness(missingModule);
  assert.match(
    result.stages.ready_to_ship.blockers.join(' '),
    /module module-a E2E evidence is NOT RUN/iu,
  );

  const fakeAuth = validContract();
  const auth = fakeAuth.evidence.find(
    ({ evidence_type: type }) => type === 'nestjs-production-auth',
  );
  auth.provider_kind = 'fake';
  auth.production_provider_exercised = false;
  result = evaluateShipReadiness(fakeAuth);
  assert.match(
    result.stages.ready_to_ship.blockers.join(' '),
    /production authentication provider was not exercised/iu,
  );
});

test('supplemental smoke cannot satisfy Full E2E or required evidence class', () => {
  const supplemental = validContract();
  supplemental.evidence.find(
    ({ evidence_type: type }) => type === 'full-e2e',
  ).evidence_class = 'supplemental-smoke';
  const result = evaluateShipReadiness(supplemental);
  assert.match(
    result.stages.ready_to_ship.blockers.join(' '),
    /full-matrix evidence/iu,
  );
});

test('full live-agent claim requires a complete current live matrix', () => {
  const live = validContract();
  live.claims.full_live_agent_coverage = true;
  live.evidence.push(
    evidence('live-agent-matrix', 'live-matrix', {
      coverage: { passed: 0, required: 20 },
      result: 'NOT RUN',
    }),
  );
  let result = evaluateShipReadiness(live);
  assert.match(
    result.stages.ready_to_ship.blockers.join(' '),
    /full live-agent coverage/iu,
  );

  live.evidence.at(-1).coverage.passed = 20;
  live.evidence.at(-1).result = 'PASSED';
  result = evaluateShipReadiness(live);
  assert.equal(result.stages.ready_to_ship.status, 'READY');
});

test('protected or dirty delivery state is distinct from production evidence', () => {
  const result = evaluateShipReadiness(
    validContract({
      delivery: {
        branch_ready_result: 'READY',
        branch_ready_source_fingerprint: FINGERPRINT,
        artifact_closure: 'complete',
        protected_branch: true,
        commit_created: false,
        clean_tree: false,
        remote_branch_exists: false,
      },
    }),
  );
  assert.equal(result.stages.ready_to_ship.status, 'READY');
  assert.equal(result.stages.commit_ready.status, 'BLOCKED');
  assert.equal(result.stages.push_ready.status, 'BLOCKED');
  assert.equal(result.stages.pr_ready.status, 'BLOCKED');
});

test('published is asserted only when immutable tag and release really exist', () => {
  const falseClaim = validContract();
  falseClaim.release.published = true;
  let result = evaluateShipReadiness(falseClaim);
  assert.equal(result.stages.actually_published.status, 'NOT_PUBLISHED');

  const published = validContract();
  published.release = {
    ...published.release,
    immutable_tag_exists: true,
    github_release_exists: true,
    published: true,
  };
  result = evaluateShipReadiness(published);
  assert.equal(result.stages.actually_published.status, 'PUBLISHED');
  assert.ok(result.prohibited_automatic_actions.includes('publish'));
});

function tagInput(action) {
  const scope = {
    repository_id: PORTAL,
    name: 'v1.4.0',
    kind: 'annotated',
    target_sha: SHA,
    remote: action === 'push-tag' ? 'https://example.test/acme/portal.git' : null,
  };
  const release = evaluateShipReadiness(validContract());
  return {
    action, authorized_actions: [action], current_identity: SHA,
    hygiene: { status: 'READY', associated_identity: SHA, artifact_closure: 'complete', writes_after_check: false, blockers: [] },
    acceptance: { status: 'PASS', associated_identity: SHA },
    tag: scope, tag_approval: { ...scope, action },
    tag_state: {
      repository_id: PORTAL, checked_ref: 'refs/tags/v1.4.0', clean_tree: true,
      release_readiness: { repository_id: PORTAL, source_revision: release.source_identity.source_revision, stages: release.stages },
      local: action === 'local-tag' ? null : { kind: scope.kind, target_sha: SHA, object_id: 'c'.repeat(40) },
      remote: action === 'local-tag' ? null : { destination: scope.remote, object_id: null },
    },
  };
}

test('tag creation and publication require exact, separate grants and current release evidence', () => {
  for (const action of ['local-tag', 'push-tag']) {
    const input = tagInput(action);
    const assess = (patch) => evaluateGitArtifactDisposition({ ...input, ...patch }).allowed;
    assert.equal(assess({}), true, action);
    for (const field of ['action', 'repository_id', 'name', 'kind', 'target_sha', 'remote']) {
      assert.equal(assess({ tag_approval: { ...input.tag_approval, [field]: 'different' } }), false, field);
    }
    for (const patch of [
      { authorized_actions: ['push'] }, { tag_approval: null }, { current_identity: 'd'.repeat(40) },
      { hygiene: { ...input.hygiene, writes_after_check: true } },
      { tag_state: { ...input.tag_state, checked_ref: 'refs/tags/other' } },
      { tag_state: { ...input.tag_state, repository_id: 'another-repository' } },
      { tag_state: { ...input.tag_state, release_readiness: null } },
      { tag_state: { ...input.tag_state, release_readiness: { ...input.tag_state.release_readiness, source_revision: 'old' } } },
      { tag_state: { ...input.tag_state, release_readiness: { source_revision: SHA, stages: { release_ready: { status: 'BLOCKED' } } } } },
    ]) assert.equal(assess(patch), false);
  }
});

test('local tag refuses existing or unknown refs and publication requires the exact immutable local tag and absent remote ref', () => {
  const local = tagInput('local-tag');
  for (const existing of [{ target_sha: SHA }, undefined]) {
    assert.equal(evaluateGitArtifactDisposition({ ...local, tag_state: { ...local.tag_state, local: existing } }).allowed, false);
  }
  const input = tagInput('push-tag');
  assert.equal(evaluateGitArtifactDisposition(input).allowed, true);
  for (const state of [
    { local: null }, { local: { ...input.tag_state.local, kind: 'lightweight' } },
    { local: { ...input.tag_state.local, target_sha: 'b'.repeat(40) } },
    { local: { ...input.tag_state.local, object_id: 'HEAD' } },
    { remote: null }, { remote: { destination: input.tag.remote } },
    { remote: { destination: 'elsewhere', object_id: null } },
    { remote: { destination: input.tag.remote, object_id: input.tag_state.local.object_id } },
  ]) assert.equal(evaluateGitArtifactDisposition({ ...input, tag_state: { ...input.tag_state, ...state } }).allowed, false);
  const lightweight = { ...input.tag, kind: 'lightweight' };
  const lightweightInput = { ...input, tag: lightweight, tag_approval: { ...lightweight, action: input.action } };
  assert.equal(evaluateGitArtifactDisposition({ ...lightweightInput, tag_state: { ...input.tag_state, local: { kind: 'lightweight', target_sha: SHA, object_id: SHA } } }).allowed, true);
});


test('tag freshness requires a clean target and release evidence from the same repository', () => {
  const input = tagInput('local-tag');
  for (const changed of [
    { clean_tree: false }, { clean_tree: undefined },
    { release_readiness: { ...input.tag_state.release_readiness, repository_id: MODULE } },
  ]) assert.equal(evaluateGitArtifactDisposition({ ...input, tag_state: { ...input.tag_state, ...changed } }).allowed, false);
});
