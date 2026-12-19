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
  planRepositoryLocalClosures,
} from '../../_refs/shared/git-closure-contract.mjs';
import { convergenceFixture } from '../../authoring/evals/run-deterministic.mjs';
import { editorSelfReview } from './fixtures/ui-self-review-inputs.mjs';
import { cleanupFingerprint } from '../../_refs/cleanup/cleanup-contract.mjs';

const REVISION = 'a'.repeat(40);
const FINGERPRINT = `sha256:v1:${'b'.repeat(64)}`;
const PORTAL = 'github.com/acme/portal';
const MODULE = 'github.com/acme/module-a';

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
      input_hash: hash({ fixture: 'git-closure', change_ref: value.change_ref }),
      projection_hash: hash(value),
    },
  };
}

function convergenceCurrent() {
  return {
    repository_id: PORTAL,
    revision: REVISION,
    fingerprint: FINGERPRINT,
    portal_revision: REVISION,
    module_revision_map: { 'module-a': REVISION },
    pinned_module_revision_map: { 'module-a': REVISION },
    owner_thread_id: 'thread-1',
  };
}

function convergenceInput({
  moduleRevisionMap = { 'module-a': REVISION },
  pinnedModuleRevisionMap = moduleRevisionMap,
} = {}) {
  const input = convergenceFixture();
  input.change_ref = 'change-42';
  input.thread = { thread_id: 'thread-1', owner_thread_id: 'thread-1' };
  input.source = {
    ...convergenceCurrent(),
    module_revision_map: moduleRevisionMap,
    pinned_module_revision_map: pinnedModuleRevisionMap,
  };
  for (const item of input.evidence) {
    item.source_revision = REVISION;
    item.source_fingerprint = FINGERPRINT;
    item.portal_revision = REVISION;
    item.module_revision_map = moduleRevisionMap;
  }
  input.lifecycle.verification_revision = REVISION;
  input.lifecycle.artifact_thread_id = 'thread-1';
  return input;
}

function convergenceResult(overrides = {}) {
  const evaluated = evaluateConvergence(convergenceInput());
  return Object.keys(overrides).length === 0
    ? evaluated
    : sealConvergence({ ...evaluated, ...overrides });
}

function approvedPlan(repositoryId, path, artifactId) {
  return createApprovedArtifact({
    metadata: {
      schema_version: 1,
      artifact_id: artifactId,
      artifact_kind: 'plan',
      contract_id: 'contract-42',
      requirement_id: 'REQ-42',
      change_ref: 'change-42',
      track: 'workflow',
      stack_profile: 'general',
      owner_repository_id: repositoryId,
      owner_repository_role: repositoryId === PORTAL ? 'portal' : 'module',
      owner_module_id: repositoryId === PORTAL ? 'portal' : 'module-a',
      approval_source: 'explicit-user-choice',
      approved_at: '2026-07-31T00:00:00.000Z',
      approved_by: 'repository-owner',
      repository_relative_path: path,
      source_revision: REVISION,
      convergence_mode: 'feature',
      parent_repository_id: repositoryId === PORTAL ? null : PORTAL,
      parent_references: [],
      supersedes: null,
    },
    body: `# Approved plan for ${repositoryId}\n`,
  });
}

function repository({
  repositoryId = MODULE,
  role = 'module',
  path = 'src/module-a.ts',
  planPath = '.sdcorejs/plans/module-a.md',
  planId = 'plan-module-a',
  entries,
  ...overrides
} = {}) {
  const plan = approvedPlan(repositoryId, planPath, planId);
  return {
    repository_id: repositoryId,
    role,
    git_root: `C:/work/${role}`,
    thread_id: 'thread-1',
    worktree_id: 'worktree-1',
    source_revision: REVISION,
    portal_pinned_revision: role === 'module' ? REVISION : null,
    active_contract_id: 'contract-42',
    active_plan_id: planId,
    plan_exact_paths: [path],
    evidence: { source_revision: REVISION, source_fingerprint: FINGERPRINT, result: 'PASSED' },
    approved_artifacts: [plan],
    changed_entries: entries ?? [
      {
        path,
        kind: 'source',
        classification: 'source',
        owner_repository_id: repositoryId,
        thread_id: 'thread-1',
        worktree_id: 'worktree-1',
        evidence_source_revision: REVISION,
      },
      {
        path: planPath,
        kind: 'artifact',
        classification: 'required_with_change',
        owner_repository_id: repositoryId,
        thread_id: 'thread-1',
        worktree_id: 'worktree-1',
        evidence_source_revision: REVISION,
        artifact_id: plan.metadata.artifact_id,
        approval_hash: plan.metadata.approval_hash,
      },
    ],
    ...overrides,
  };
}

function contract(repositories, overrides = {}) {
  const modules = repositories.filter(({ role }) => role === 'module');
  const moduleRevisionMap = Object.fromEntries(modules.map((repository) => [
    repository.approved_artifacts[0].metadata.owner_module_id,
    repository.source_revision,
  ]));
  const pinnedModuleRevisionMap = Object.fromEntries(modules.map((repository) => [
    repository.approved_artifacts[0].metadata.owner_module_id,
    repository.portal_pinned_revision,
  ]));
  const convergenceInputValue = convergenceInput({
    moduleRevisionMap,
    pinnedModuleRevisionMap,
  });
  const convergence = evaluateConvergence(convergenceInputValue);
  return {
    schema_version: 1,
    active_thread_id: 'thread-1',
    active_worktree_id: 'worktree-1',
    source_fingerprint: FINGERPRINT,
    convergence_current: convergenceCurrent(),
    convergence_result: convergence,
    convergence_receipt: createConvergenceReceiptArtifact(convergenceInputValue),
    repositories,
    ...overrides,
  };
}

test('module and portal produce independent complete closures and commit units', () => {
  const moduleRepository = repository();
  const portalRepository = repository({
    repositoryId: PORTAL,
    role: 'portal',
    path: 'src/shell.ts',
    planPath: '.sdcorejs/plans/portal.md',
    planId: 'plan-portal',
  });
  const result = planRepositoryLocalClosures(
    contract([moduleRepository, portalRepository]),
  );
  assert.equal(result.status, 'complete');
  assert.equal(result.closures.length, 2);
  assert.deepEqual(
    result.commit_units.map(({ repository_id: id }) => id),
    [MODULE, PORTAL],
  );
  assert.ok(
    result.closures.every(({ staging_commands: commands }) =>
      commands.every((command) =>
        command[0] === 'git' &&
        command[1] === 'add' &&
        command[2] === '--' &&
        !['.', '-A'].includes(command[3]),
      ),
    ),
  );
});

test('Git closure cannot reuse a clean behavior receipt for dirty work even without a supplied diff', () => {
  for (const identity of [{ dirty: true }, { dirty: true, associated_HEAD_or_diff: REVISION },
    { dirty: true, associated_HEAD_or_diff: FINGERPRINT }]) {
    assert.equal(planRepositoryLocalClosures(contract([repository()], identity)).status, 'blocked');
  }
  assert.equal(planRepositoryLocalClosures(contract([repository()], { dirty: false })).status, 'complete');
});

test('UI self-review in Git closure uses current inputs independently of the old convergence identity', () => {
  const input = convergenceInput();
  const { current, review } = editorSelfReview({ associated_HEAD_or_diff: input.source.fingerprint });
  Object.assign(input.source, current);
  // The behavior check describes the same checkout state as the source.
  input.behavior_check.associated_HEAD_or_diff = input.source.associated_HEAD_or_diff;
  input.test_evidence = { ui_self_review: [review] };
  const value = contract([repository()], {
    ...structuredClone(current),
    convergence_result: evaluateConvergence(input),
    convergence_receipt: createConvergenceReceiptArtifact(input),
  });
  assert.equal(planRepositoryLocalClosures(value).status, 'complete');
  Object.assign(value.convergence_current, current);
  value.ui_self_review.targets[0].state = 'expanded';
  assert.equal(planRepositoryLocalClosures(value).status, 'blocked');
});

test('Git closure binds verified cleanup events to independently current and final branch-ready identities', () => {
  const input = convergenceInput();
  const command = ['node', 'fixture-affected-check.mjs'];
  const snapshot = { fingerprint: FINGERPRINT, revision: REVISION, git_state_fingerprint: FINGERPRINT };
  const payload = { schema_version: 1, plan_id: FINGERPRINT, root_id: 'C:/fixture', task_id: 'fixture-task',
    status: 'verified', actions: [{ id: 'cleanup-1', path: '.sdcorejs/tmp/task/render.html', action: 'delete',
      status: 'removed', fingerprint: `sha256:${'a'.repeat(64)}`, bytes: 8, reclaimed_bytes: 4096 }], errors: [],
    source_before: snapshot, source_after: snapshot,
    metrics: { removed_active_bytes: 8, quarantine_bytes: 0, reclaimed_bytes: 4096, archived_bytes: 0 },
    verification: { result: 'PASSED', affected_checks: 'PASSED', checks: [{ result: 'PASSED', actual_command: command, evidence: 'deterministic contract fixture' }] } };
  const receipt = { ...payload, receipt_id: cleanupFingerprint(payload) };
  input.evidence[0].actual_command = command;
  input.evidence[0].cleanup_receipt_ids = [receipt.receipt_id];
  input.evidence[0].path_refs.push(payload.actions[0].path);
  input.cleanup = { receipts: [receipt], current_snapshot: snapshot, evidence_refs: [input.evidence[0].id] };
  const current = contract([repository()], { cleanup: input.cleanup, evidence: input.evidence,
    branch_ready_cleanup_receipt_ids: [receipt.receipt_id],
    convergence_result: evaluateConvergence(input), convergence_receipt: createConvergenceReceiptArtifact(input) });
  assert.equal(planRepositoryLocalClosures(current).status, 'complete');
  for (const mutation of [
    { branch_ready_cleanup_receipt_ids: [] },
    { cleanup: { ...input.cleanup, current_snapshot: { fingerprint: `sha256:v1:${'c'.repeat(64)}` } } },
    { cleanup: undefined },
    { evidence: [] },
  ]) {
    const blocked = planRepositoryLocalClosures({ ...current, ...mutation });
    assert.equal(blocked.status, 'blocked');
    assert.deepEqual(blocked.closures[0].staging_commands, []);
  }
});

test('Git closure refuses missing, blocked, deferred, stale, or source-mismatched convergence', () => {
  const mutations = [
    ['missing', undefined],
    ['blocked', convergenceResult({ status: 'BLOCKED' })],
    ['deferred', convergenceResult({ status: 'DEFERRED' })],
    ['stale', convergenceResult({ fresh: false })],
    ['source mismatch', convergenceResult({
      source_identity: { ...convergenceCurrent(), revision: 'c'.repeat(40) },
    })],
  ];
  for (const [name, convergence_result] of mutations) {
    const result = planRepositoryLocalClosures(
      contract([repository()], { convergence_result }),
    );
    assert.equal(result.status, 'blocked', name);
    assert.match(result.convergence.blockers.join(' '), /convergence/iu, name);
    assert.deepEqual(result.closures[0].staging_commands, [], name);
  }
});

test('Git derives convergence identity and change from repositories and approved plans', () => {
  const input = contract([repository()]);
  const foreignIdentity = {
    repository_id: 'github.com/other/portal',
    revision: 'c'.repeat(40),
    fingerprint: FINGERPRINT,
    portal_revision: 'c'.repeat(40),
    module_revision_map: { other: 'c'.repeat(40) },
    pinned_module_revision_map: { other: 'c'.repeat(40) },
    owner_thread_id: 'thread-1',
  };
  input.convergence_current = { ...foreignIdentity, change_ref: 'foreign-change', mode: 'feature' };
  input.convergence_result = sealConvergence({
    ...input.convergence_result,
    change_ref: 'foreign-change',
    source_identity: foreignIdentity,
  });

  const result = planRepositoryLocalClosures(input);
  assert.equal(result.status, 'blocked');
  assert.match(result.convergence.blockers.join(' '), /convergence.*(?:source|change|mode)/iu);
  assert.deepEqual(result.commit_units, []);
});

test('parent closure never stages nested module content', () => {
  const portal = repository({
    repositoryId: PORTAL,
    role: 'portal',
    path: 'src/shell.ts',
    planPath: '.sdcorejs/plans/portal.md',
    planId: 'plan-portal',
  });
  portal.changed_entries.push({
    path: 'modules/module-a/src/module-a.ts',
    kind: 'source',
    nested_repository_id: MODULE,
    classification: 'source',
    owner_repository_id: PORTAL,
    thread_id: 'thread-1',
    worktree_id: 'worktree-1',
    evidence_source_revision: REVISION,
  });
  const [closure] = planRepositoryLocalClosures(contract([portal])).closures;
  assert.equal(closure.status, 'complete');
  assert.ok(!closure.included_paths.includes('modules/module-a/src/module-a.ts'));
  assert.match(
    closure.decisions.find(({ path }) => path.includes('modules/module-a')).reasons.join(' '),
    /nested repository/iu,
  );
});

test('thread, worktree, unrelated, and repository ownership isolate paths', () => {
  const moduleRepository = repository();
  moduleRepository.changed_entries.push(
    {
      path: 'notes/other-thread.md',
      kind: 'source',
      classification: 'source',
      owner_repository_id: MODULE,
      thread_id: 'thread-2',
      worktree_id: 'worktree-1',
      evidence_source_revision: REVISION,
    },
    {
      path: 'notes/other-worktree.md',
      kind: 'source',
      classification: 'source',
      owner_repository_id: MODULE,
      thread_id: 'thread-1',
      worktree_id: 'worktree-2',
      evidence_source_revision: REVISION,
    },
    {
      path: 'notes/unrelated.md',
      kind: 'source',
      classification: 'unrelated',
      owner_repository_id: MODULE,
      thread_id: 'thread-1',
      worktree_id: 'worktree-1',
      evidence_source_revision: REVISION,
    },
    {
      path: 'portal-owned.md',
      kind: 'source',
      classification: 'source',
      owner_repository_id: PORTAL,
      thread_id: 'thread-1',
      worktree_id: 'worktree-1',
      evidence_source_revision: REVISION,
    },
  );
  const [closure] = planRepositoryLocalClosures(
    contract([moduleRepository]),
  ).closures;
  assert.equal(closure.status, 'complete');
  assert.deepEqual(
    closure.included_paths.filter((path) => path.startsWith('notes/')),
    [],
  );
});

test('secret, mutated approval hash, and stale evidence block staging', () => {
  const secretRepository = repository();
  secretRepository.changed_entries.push({
    path: '.env',
    kind: 'source',
    classification: 'source',
    secret: true,
    owner_repository_id: MODULE,
    thread_id: 'thread-1',
    worktree_id: 'worktree-1',
    evidence_source_revision: REVISION,
  });
  const secret = planRepositoryLocalClosures(contract([secretRepository]));
  assert.equal(secret.status, 'blocked');
  assert.match(secret.closures[0].blockers.join(' '), /secret/iu);

  const mutatedRepository = repository();
  mutatedRepository.approved_artifacts[0].body += 'mutated\n';
  const mutated = planRepositoryLocalClosures(contract([mutatedRepository]));
  assert.match(
    mutated.closures[0].blockers.join(' '),
    /approval hash mismatch/iu,
  );

  const stale = planRepositoryLocalClosures(
    contract([
      repository({
        evidence: { source_revision: 'b'.repeat(40), result: 'PASSED' },
      }),
    ]),
  );
  assert.match(stale.closures[0].blockers.join(' '), /stale/iu);
});

test('portal gitlink update is included only with explicit active-plan approval', () => {
  const portal = repository({
    repositoryId: PORTAL,
    role: 'portal',
    path: 'src/shell.ts',
    planPath: '.sdcorejs/plans/portal.md',
    planId: 'plan-portal',
  });
  const gitlink = {
    path: 'modules/module-a',
    kind: 'gitlink',
    nested_repository_id: MODULE,
    classification: 'conditional',
    owner_repository_id: PORTAL,
    thread_id: 'thread-1',
    worktree_id: 'worktree-1',
    evidence_source_revision: REVISION,
    approved_plan_id: 'plan-portal',
    gitlink_update_approved: false,
  };
  portal.changed_entries.push(gitlink);
  let [closure] = planRepositoryLocalClosures(contract([portal])).closures;
  assert.ok(!closure.included_paths.includes('modules/module-a'));

  gitlink.gitlink_update_approved = true;
  [closure] = planRepositoryLocalClosures(contract([portal])).closures;
  assert.ok(closure.included_paths.includes('modules/module-a'));
});

test('legacy singleton session artifacts and missing plan paths are rejected', () => {
  const singletonRepository = repository();
  singletonRepository.changed_entries.push({
    path: '.sdcorejs/current-session.md',
    kind: 'artifact',
    classification: 'required_with_change',
    owner_repository_id: MODULE,
    thread_id: 'thread-1',
    worktree_id: 'worktree-1',
    evidence_source_revision: REVISION,
  });
  const singleton = planRepositoryLocalClosures(contract([singletonRepository]));
  assert.match(
    singleton.closures[0].blockers.join(' '),
    /singleton session/iu,
  );

  const missing = repository({ plan_exact_paths: ['src/missing.ts'] });
  const missingResult = planRepositoryLocalClosures(contract([missing]));
  assert.match(
    missingResult.closures[0].blockers.join(' '),
    /active plan path is missing/iu,
  );
});

test('Git secret gate binds the staged blob, screens names and returns only categories', async t => {
  const { execFileSync } = await import('node:child_process');
  const { mkdtemp, writeFile, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const path = await import('node:path');
  const root = await mkdtemp(path.join(tmpdir(), 'staged-screen-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'pipe' });
  git('init', '-q');
  const cli = new URL('../../_refs/shared/git-secret-screening.mjs', import.meta.url);
  const { screenStagedChanges } = await import(cli);
  const fakeValue = ['fixture', 'value'].join('-');
  const file = path.join(root, 'picture.png');
  await writeFile(file, 'token=' + fakeValue);
  git('add', 'picture.png');
  await writeFile(file, 'clean working copy');
  const blocked = screenStagedChanges(root);
  assert.equal(blocked.status, 'blocked');
  assert.deepEqual(blocked.findings, [{ path: 'picture.png', categories: ['secret-like-assignment'] }]);
  assert.ok(!JSON.stringify(blocked).includes(fakeValue));
  git('add', 'picture.png');
  const clean = screenStagedChanges(root);
  assert.equal(clean.status, 'clear');
  assert.notEqual(clean.snapshot, blocked.snapshot);
  git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'clean');
  git('mv', 'picture.png', '.env');
  assert.equal(screenStagedChanges(root).findings[0].categories[0], 'environment-secret-file');
  git('rm', '-qf', '.env');
  assert.equal(screenStagedChanges(root).status, 'clear');
  assert.equal(screenStagedChanges(path.join(root, 'absent')).status, 'blocked');
});

test('PR screening reads the exact base and committed head independently of the index', async t => {
  const { execFileSync } = await import('node:child_process');
  const { mkdtemp, writeFile, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const cli = new URL('../../_refs/shared/git-secret-screening.mjs', import.meta.url);
  const { screenStagedChanges } = await import(cli);
  const root = await mkdtemp(join(tmpdir(), 'pr-screen-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', ...args], { cwd: root, encoding: 'utf8' }).trim();
  git('init', '-q');
  git('commit', '-qm', 'base', '--allow-empty');
  const base = git('rev-parse', 'HEAD');
  await writeFile(join(root, 'guide.md'), 'Guide\n');
  git('add', 'guide.md');
  git('commit', '-qm', 'guide');
  const cleanHead = git('rev-parse', 'HEAD');
  const cleanRange = screenStagedChanges(root, base, cleanHead);
  assert.equal(cleanRange.status, 'clear');
  await writeFile(join(root, '.env'), 'EXAMPLE=demo\n');
  git('add', '.env');
  assert.equal(screenStagedChanges(root).status, 'blocked');
  assert.deepEqual(screenStagedChanges(root, base, cleanHead), cleanRange);
  git('commit', '-qm', 'environment file fixture');
  const head = git('rev-parse', 'HEAD');
  git('rm', '-q', '.env');
  assert.equal(screenStagedChanges(root).status, 'clear');
  assert.equal(screenStagedChanges(root, base).status, 'blocked');
  assert.equal(screenStagedChanges(root, base, head).status, 'blocked');
  assert.deepEqual(screenStagedChanges(root, base, cleanHead), cleanRange);
  assert.equal(screenStagedChanges(root, base, 'missing').status, 'blocked');
  const { spawnSync } = await import('node:child_process');
  const { fileURLToPath } = await import('node:url');
  const output = spawnSync(process.execPath, [fileURLToPath(cli), base, head], { cwd: root, encoding: 'utf8' });
  assert.equal(output.status, 1);
  assert.deepEqual(JSON.parse(output.stdout).findings, [{ path: '.env', categories: ['environment-secret-file'] }]);
});

test('runtime memory evidence binds the exact shared note to its task and local checkout', () => {
  const base = repository({ task_id:'change-42' });
  const path = '.sdcorejs/memories/general/fact.md';
  const entry = { ...base.changed_entries[0], path, kind:'memory', classification:'shared_owned',
    content_hash:'sha256:'+'a'.repeat(64), sensitive_categories:[], commit_policy:'conditional' };
  const receipt = { path, content_hash:entry.content_hash, repository_id:MODULE, task_id:base.task_id,
    thread_id:base.thread_id, worktree_id:base.worktree_id, source_revision:REVISION, read_back:true };
  function check(change={}, proof=receipt, entries=[{...entry,...change}]) {
    return planRepositoryLocalClosures(contract([{...base, memory_receipts:proof?[proof]:[],
      changed_entries:[...base.changed_entries,...entries]}]));
  }
  const ready=check();
  assert.equal(ready.status,'complete');
  assert.ok(ready.commit_units[0].included_paths.includes(path));
  for (const change of [{kind:'artifact'}, {kind:'source'}, {classification:'local_only'},
    {classification:'unrelated'}, {commit_policy:'never'}, {content_hash:'sha256:'+'b'.repeat(64)},
    {thread_id:'other'}, {worktree_id:'other'}, {sensitive_categories:['provider-token']}]) {
    assert.equal(check(change).status,'blocked');
  }
  for (const proof of [null,{...receipt,read_back:false},{...receipt,repository_id:PORTAL},
    {...receipt,task_id:'other'}, {...receipt,source_revision:'a'}, {...receipt,path:'src/main.mjs'}]) {
    assert.equal(check({},proof).status,'blocked');
  }
  assert.equal(check({},receipt,[]).status,'blocked');
  assert.equal(check({},receipt,[entry,entry]).status,'blocked');
  const other={...entry,path:'.sdcorejs/memories/general/other.md',classification:'unrelated'};
  const isolated=check({},receipt,[entry,other]);
  assert.equal(isolated.status,'complete');
  assert.deepEqual(isolated.closures[0].excluded_paths,[other.path]);
});

test('verified deletion requires independently observed prior bytes and absence in the checkout',()=>{
  const repo=repository({task_id:'change-42'});
  const path='.sdcorejs/memories/general/drop.md';
  const entry={...repo.changed_entries[0],path,kind:'memory',classification:'shared_owned',sensitive_categories:[],
    commit_policy:'conditional',deleted:true,content_hash:'absent',previous_hash:'sha256:'+'2'.repeat(64)};
  const receipt={path,task_id:repo.task_id,repository_id:repo.repository_id,thread_id:repo.thread_id,
    worktree_id:repo.worktree_id,source_revision:REVISION,deleted:true,read_back:true,
    content_hash:'absent',previous_hash:entry.previous_hash};
  function check(override) {
    return planRepositoryLocalClosures(contract([{...repo,changed_entries:[...repo.changed_entries,{...entry,...override}],
      memory_receipts:[receipt]}])).status;
  }
  assert.equal(check({}),'complete');
  for (const override of [{previous_hash:'old'},{deleted:false},{content_hash:entry.previous_hash}]) {
    assert.equal(check(override),'blocked');
  }
});
