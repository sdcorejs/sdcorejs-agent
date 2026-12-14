import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { runCleanupCli } from '../../_refs/cleanup/cli.mjs';
import { createCleanupOfferState, resolveCleanupOffer } from '../../_refs/cleanup/offer-policy.mjs';
import { approvePostMergePlan, planPostMergeCleanup, revalidatePostMergeAction } from '../../_refs/cleanup/post-merge.mjs';
import * as lifecycle from '../../_refs/cleanup/resource-lifecycle.mjs';

const state = () => createCleanupOfferState({ scope_id: 'test' });
async function merged(t, method = 'merge') {
  const root = await realpath(await mkdtemp(path.join(tmpdir(), 'cleanup-provider-')));
  t.after(() => rm(root, { recursive: true }));
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_GLOBAL: path.join(root, 'empty.config'), GIT_AUTHOR_DATE: '2026-01-01T00:00:00Z',
      GIT_COMMITTER_DATE: '2026-01-01T00:00:00Z' } }).trim();
  git('init', '-b', 'develop');
  git('config', 'user.name', 'Fixture');
  git('config', 'user.email', 'fixture@example.invalid');
  git('commit', '--allow-empty', '-m', 'base');
  git('switch', '-c', 'task');
  await writeFile(path.join(root, 'work'), 'result');
  git('add', 'work');
  git('commit', '-m', 'work');
  const source = git('rev-parse', 'HEAD');
  git('switch', 'develop');
  git('commit', '--allow-empty', '-m', 'intervening work');
  if (method === 'squash') {
    git('merge', '--squash', 'task');
    git('commit', '-m', 'squashed');
  } else if (method === 'rebase') git('cherry-pick', source);
  else git('merge', '--no-ff', 'task', '-m', 'merged');
  const result = git('rev-parse', 'HEAD');
  git('commit', '--allow-empty', '-m', 'target advanced');
  const tip = git('rev-parse', 'HEAD');
  git('update-ref', 'refs/remotes/origin/develop', tip);
  const binding = { task_id: 'work', source_sha: source, repository_id: path.join(root, '.git') };
  const passed = { ...binding, result: 'PASSED', evidence: 'receipt' };
  const snapshot = {
    repository: { root, common_dir: binding.repository_id, gitlab_project_id: 42, target_sha: tip,
      target_ref: 'refs/remotes/origin/develop', protected_refs: ['refs/heads/develop'] },
    task: { id: 'work', source_sha: source, merge_request_iid: 7, status: 'completed', durable_finalized: true },
    resources: [{ kind: 'branch', identity: 'refs/heads/task', unknowns: [],
      ownership: { task_id: 'work', created_by_task: true, evidence: 'creation' },
      producer: { state: 'quiescent', evidence: 'closed' },
      recovery: { strategy: 'recreate', evidence: 'retained' },
      state: { sha: source, checked_out_paths: [], is_protected: false, symbolic_target: null } }] };
  const mr = { target_project_id: 42, iid: 7, state: 'merged', sha: source, target_branch: 'develop',
    merge_commit_sha: method === 'squash' ? null : result, squash_commit_sha: method === 'squash' ? result : null,
    head_pipeline: { sha: source, status: 'success' } };
  const input = { snapshot, event: 'merge-observed', state: state(),
    completion: { ...binding, disposition: 'completed', unresolved: [], verification: passed, review: passed,
      durable: { ...binding, finalized: true, evidence: 'closure' } },
    gitlab: { observed_at: Date.now(), mr, target_sha: tip } };
  const assess = async data => {
    const file = path.join(root, '.git', 'fixture.json');
    await writeFile(file, JSON.stringify(data));
    return runCleanupCli(['lifecycle-assess', '--root', root, '--input', file]);
  };
  return { input, result, assess, git };
}

for (const method of ['merge', 'squash', 'rebase']) {
  test('GitLab confirmation and resume use the exact ' + method + ' result once', async t => {
    const { input, result, assess, git } = await merged(t, method);
    const before = git('show-ref');
    const first = await assess({ ...input, event: 'session-resume' });
    assert.equal(first.status, 'offered');
    assert.equal(first.assessment.status, 'assessed');
    assert.equal(first.assessment.merge_sha, result);
    assert.equal(first.assessment.repository_id, input.completion.repository_id);
    assert.equal(first.assessment.target_ref, input.snapshot.repository.target_ref);
    assert.equal(first.assessment.resources[0].identity, 'refs/heads/task');
    assert.ok(first.assessment.evidence);
    assert.deepEqual(first.authorized_action_ids, []);
    const approval = approvePostMergePlan(first.plan, { source: 'conversation', decision: 'approve',
      authority: 'post-merge-resources', action_ids: [first.plan.actions[0].id] });
    const granted = await assess({ ...input, approval });
    assert.equal(granted.status, 'authorized');
    const replay = await assess({ ...input, approval, state: JSON.parse(JSON.stringify(granted.state)) });
    assert.equal(replay.status, 'suppressed');
    assert.equal(replay.assessment.id, first.assessment.id);
    assert.deepEqual(replay.authorized_action_ids, []);
    assert.equal(replay.mutation_authorized, false);
    assert.ok(!replay.offer && !replay.plan);
    assert.equal(git('show-ref'), before);
  });
}

test('unconfirmed or stale provider observations never consume the merge key or a grant', async t => {
  const { input, assess } = await merged(t);
  const change = edit => { const data = structuredClone(input); edit(data.gitlab.mr, data); return data; };
  for (const edit of [
    mr => { mr.state = 'opened'; }, mr => { mr.head_pipeline.status = 'running'; },
    mr => { mr.head_pipeline = null; }, mr => { mr.head_pipeline.sha = 'a'.repeat(40); },
    mr => { mr.target_project_id++; }, mr => { mr.iid++; }, mr => { mr.target_branch = 'main'; },
    mr => { mr.sha = 'bad'; }, mr => { mr.merge_commit_sha = '1234'; },
    mr => { mr.merge_commit_sha = 'f'.repeat(40); }, (_, d) => { d.gitlab.target_sha = 'f'.repeat(40); },
    (_, d) => { d.gitlab.observed_at = 0; }, (_, d) => { d.completion.review.evidence = ''; },
    (_, d) => { d.snapshot.repository.common_dir += '-moved'; }, (_, d) => { d.gitlab = null; },
    (_, d) => { d.event = 'pr-created'; }, (_, d) => { d.snapshot.resources = null; },
  ]) {
    const held = await assess(change(edit));
    assert.ok(['pending-merge', 'incomplete', 'blocked'].includes(held.status), String(edit));
    assert.deepEqual(held.authorized_action_ids, []);
    assert.ok(!held.state?.merge_assessments);
  }
  assert.equal((await assess(input)).status, 'offered');
});

test('owner retries interruption, separates repositories with the same SHA and suppresses lost acknowledgements', async t => {
  const a = await merged(t), b = await merged(t);
  assert.equal(a.result, b.result);
  const saved = state();
  saved.disabled = true;
  let current = saved, fail = true, loseAck = true;
  const owner = {
    observe: async task => {
      if (fail) { fail = false; throw Error('offline'); }
      return task.gitlab;
    },
    load: async () => structuredClone(current),
    save: async (prior, next) => {
      if (JSON.stringify(current) !== JSON.stringify(prior)) return false;
      current = structuredClone(next);
      if (loseAck) { loseAck = false; throw Error('disconnected after commit'); }
      return true;
    },
  };
  const run = tasks => lifecycle.recoverGitLabMerges(tasks, owner);
  const batch = await run([a.input, b.input]);
  assert.deepEqual(batch.map(item => item.status), ['incomplete', 'incomplete']);
  assert.equal(Object.keys(current.merge_assessments).length, 1);
  const resumed = await run([a.input, b.input, a.input]);
  assert.deepEqual(resumed.map(item => item.reason === 'already-assessed'), [false, true, true]);
  assert.equal(Object.keys(current.merge_assessments).length, 2);
  assert.ok(resumed.every(item => !item.mutation_authorized && !item.authorized_action_ids.length));
});

test('two racing owners cannot both publish an offer for a single merge', async t => {
  const { input } = await merged(t);
  let current = state();
  const race = () => lifecycle.recoverGitLabMerges([input], {
    observe: async () => input.gitlab, load: async () => structuredClone(current),
    save: async (prior, next) => {
      if (JSON.stringify(prior) !== JSON.stringify(current)) return false;
      current = next;
      return true;
    },
  });
  const results = (await Promise.all([race(), race()])).flat();
  assert.equal(results.filter(item => item.status === 'offered').length, 1);
  assert.equal(results.filter(item => item.offer).length, 1);
});

test('lost acknowledgement recovers the same pending choice and unblocks the next repository', async t => {
  const a = await merged(t), b = await merged(t);
  let saved = state(), lose = true;
  const owner = {
    observe: async task => task.gitlab, load: async () => structuredClone(saved),
    save: async (prior, next) => {
      assert.deepEqual(prior, saved);
      saved = next;
      if (lose) { lose = false; throw Error('lost'); }
      return true;
    },
  };
  const run = tasks => lifecycle.recoverGitLabMerges(tasks, owner);
  assert.equal((await run([a.input]))[0].status, 'incomplete');
  const [replay, queued] = await run([a.input, b.input]);
  assert.equal(replay.resume_offer.offer_id, saved.pending.offer_id);
  assert.equal(replay.resume_offer.analysis_only, true);
  assert.equal(replay.resume_offer.mutation_allowed, false);
  assert.deepEqual(replay.authorized_action_ids, []);
  assert.equal(queued.status, 'pending');
  saved = resolveCleanupOffer({ state: saved, offer_id: replay.resume_offer.offer_id, response: '2' }).state;
  const [done, next] = await run([a.input, b.input]);
  assert.ok(!done.resume_offer);
  assert.equal(next.status, 'offered');
  assert.equal(Object.keys(saved.merge_assessments).length, 2);
});

test('invalid handoff never dispatches a grant, fresh public revalidation binds the GitLab result', async t => {
  const { input, assess } = await merged(t);
  const { plan } = await assess(input);
  const action_id = plan.actions[0].id;
  const approval = approvePostMergePlan(plan, { source: 'conversation', decision: 'approve',
    authority: 'post-merge-resources', action_ids: [action_id] });
  for (const bad of [null, { broken: true }, { ...state(), merge_assessments: [] },
    { ...state(), merge_assessments: { other: 'broken' } }]) {
    const result = await assess({ ...input, approval, state: bad });
    assert.equal(result.status, 'blocked');
    assert.deepEqual(result.authorized_action_ids, []);
  }
  const current = await lifecycle.observeGitLabSnapshot(input);
  assert.deepEqual(revalidatePostMergeAction({ plan, approval, current, action_id }), plan.actions[0].command);
  input.gitlab.mr.head_pipeline.status = 'failed';
  await assert.rejects(lifecycle.observeGitLabSnapshot(input));
  const merge = { ...current.merge, kind: 'ancestry', source_is_ancestor: true };
  assert.equal(planPostMergeCleanup({ ...current, merge }).status, 'blocked');
});

test('native revalidation and pending choices require the current owner and bound completion', async t => {
  const { input, assess } = await merged(t);
  const first = await assess(input);
  for (const edit of [
    d => { d.worker_role = 'worker'; }, d => { d.completion.review.result = 'FAILED'; },
    d => { d.completion.verification.source_sha = 'c'.repeat(40); },
    d => { d.completion.durable.finalized = false; }, d => { d.completion.unresolved.push('new blocker'); },
    d => { d.snapshot.task.id = 'other'; }, d => { d.snapshot.task.durable_finalized = false; },
    d => { d.snapshot.repository.common_dir += '-other'; }, d => { d.completion = null; },
  ]) {
    const changed = structuredClone({ ...input, state: first.state });
    edit(changed);
    await assert.rejects(lifecycle.observeGitLabSnapshot(changed), /OWNER|COMPLETION/u, String(edit));
    const replay = await assess(changed);
    assert.ok(!replay.resume_offer && !replay.plan);
    assert.deepEqual(replay.authorized_action_ids, []);
  }
});

test('an alias cannot hide a shared branch and a fresh checkout overrides stale resource evidence', async t => {
  const { input, assess, git } = await merged(t);
  const { plan, state: saved } = await assess(input);
  const action_id = plan.actions[0].id;
  const approval = approvePostMergePlan(plan, { source: 'conversation', decision: 'approve',
    authority: 'post-merge-resources', action_ids: [action_id] });
  const copy = structuredClone(input.snapshot);
  const alias = structuredClone(copy.resources[0]);
  alias.identity = 'refs/heads/TASK';
  alias.state.shared = true;
  copy.resources.push(alias);
  assert.throws(() => planPostMergeCleanup(copy), /DUPLICATE_RESOURCE/u);
  git('switch', 'task');
  assert.ok(!(await assess({ ...input, state: saved })).resume_offer);
  const current = await lifecycle.observeGitLabSnapshot(input);
  assert.throws(() => revalidatePostMergeAction({ plan, approval, current, action_id }), /STATE_CHANGED/u);
  const held = await assess({ ...input, approval });
  assert.deepEqual(held.authorized_action_ids, []);
  assert.ok(held.plan.actions[0].blockers.includes('branch-protected-moved-or-checked-out'));
});

test('a missing merge object never starts a lazy promisor fetch', async t => {
  const { input, git } = await merged(t);
  const root = input.snapshot.repository.root;
  git('config', 'remote.fixture.url', path.join(root, 'absent'));
  git('config', 'remote.fixture.promisor', 'true');
  const trace = path.join(root, '.git', 'trace');
  const env = { ...process.env, GIT_ALLOW_PROTOCOL: 'none', GIT_TRACE2_EVENT: trace };
  const result = execFileSync(process.execPath, ['--input-type=module', '-e',
    "import {assessLifecycle} from './_refs/cleanup/resource-lifecycle.mjs';" +
    'console.log((await assessLifecycle(JSON.parse(process.argv[1]))).status)',
    JSON.stringify({ ...input, gitlab: { ...input.gitlab, mr: { ...input.gitlab.mr, merge_commit_sha: 'a'.repeat(40) } } })],
  { env, encoding: 'utf8' });
  assert.equal(result.trim(), 'pending-merge');
  const records = (await readFile(trace, 'utf8')).trim().split(/\r?\n/u).map(line => JSON.parse(line));
  assert.ok(!records.some(row => row.event === 'child_start' && row.argv?.includes('fetch')));
});
