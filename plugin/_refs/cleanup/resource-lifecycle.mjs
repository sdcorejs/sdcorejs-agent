import { cleanupFingerprint } from './cleanup-contract.mjs';
import { coordinateCleanupOffer, copyCleanupOfferState } from './offer-policy.mjs';
import { planPostMergeCleanup, revalidatePostMergeAction } from './post-merge.mjs';
import { observeGitTarget } from './resource-audit.mjs';

const text = value => typeof value === 'string' && value.trim().length > 0;
const sha = value => typeof value === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/u.test(value);
const owners = new Set(['sequential-owner', 'integration-owner', 'fan-in-owner']);
const events = new Set(['task-finished', 'merge-observed', 'project-adoption', 'session-resume']);

/** Derive completion from current trusted workflow evidence, never a final-message string. */
export function evaluateTaskCompletion(evidence = {}) {
  if (evidence === null || typeof evidence !== 'object' || Array.isArray(evidence)) evidence = {};
  const blockers = [];
  if (!text(evidence.task_id) || !text(evidence.repository_id) || !sha(evidence.source_sha)) blockers.push('task-identity-unknown');
  if (evidence.disposition !== 'completed') blockers.push('task-not-completed');
  for (const key of ['verification', 'review', 'durable']) {
    const entry = evidence[key];
    if (entry?.source_sha !== evidence.source_sha || entry?.task_id !== evidence.task_id ||
      entry?.repository_id !== evidence.repository_id || !text(entry?.evidence) ||
      (key === 'durable' ? entry.finalized !== true : entry.result !== 'PASSED')) blockers.push(`${key}-missing-or-stale`);
  }
  if (!Array.isArray(evidence.unresolved) || evidence.unresolved.length) blockers.push('unresolved-work');
  return { status: blockers.length ? 'incomplete' : 'completed', task_id: evidence.task_id ?? null,
    source_sha: evidence.source_sha ?? null, blockers };
}

/** One runtime owner coordinates lifecycle and legacy proposals; no native effects or durable queue. */
export function coordinateResourceCleanup(input = {}) {
  if (isGitLabTask(input)) return waitForMerge(input, 'gitlab-observation-required');
  return coordinate(input);
}

function coordinate({ event, completion, snapshot, audit, approval, state,
  worker_role: workerRole = 'sequential-owner', capabilities = {}, failed_surfaces: failedSurfaces = [] } = {}) {
  const taskCompletion = completion == null && ['project-adoption', 'session-resume'].includes(event)
    ? { status: 'not-applicable', task_id: null, source_sha: null, blockers: [] } : evaluateTaskCompletion(completion);
  const snapshotMismatch = snapshot && (taskCompletion.task_id !== snapshot.task?.id ||
    taskCompletion.source_sha !== snapshot.task?.source_sha || completion?.repository_id !== snapshot.repository?.common_dir);
  const auditMismatch = audit && completion != null && completion.repository_id !== audit.repository?.common_dir;
  if (snapshotMismatch || auditMismatch) {
    taskCompletion.status = 'incomplete'; taskCompletion.blockers.push('task-result-binding-mismatch');
  }
  const base = { event, completion: taskCompletion, plan: null, resource_report: null, authorized_action_ids: [], mutation_authorized: false };
  const result = (status, reason, extra = {}) => ({ ...base, status, reason, state, ...extra });
  if (!owners.has(workerRole)) return result('findings-only', 'Workers report observations; only the owner offers or retires resources.');
  if (['commit-created', 'push-completed', 'pr-created'].includes(event)) return result('pending-merge', 'Git artifact creation does not prove merge.');
  if (!events.has(event)) return result('deferred', 'Wait for a declared safe lifecycle boundary.');
  let observations, repository, category, observationId;
  if (audit) {
    if (audit.kind !== 'resource-audit' || audit.schema_version !== 1 || audit.mutation_authorized !== false ||
      !text(audit.repository?.root) || !text(audit.repository?.common_dir) || !text(audit.observation_id) || !Array.isArray(audit.findings)) {
      return result('incomplete', 'A current read-only resource observation is required.');
    }
    observations = audit.findings.filter(finding => finding?.status === 'review');
    base.resource_report = structuredClone(audit);
    repository = audit.repository.common_dir; category = 'legacy-resources'; observationId = audit.observation_id;
  } else if (event === 'project-adoption' || event === 'session-resume' && !completion) {
    return result('observation-needed', 'Collect bounded repository/worktree metadata before proposing a detailed legacy audit.');
  } else {
    const finished = taskCompletion;
    if (finished.status !== 'completed' || finished.task_id !== snapshot?.task?.id || finished.source_sha !== snapshot?.task?.source_sha ||
      completion.repository_id !== snapshot?.repository?.common_dir) {
      return result('incomplete', 'Completion evidence must match this exact task result.', { completion: finished });
    }
    try { base.plan = planPostMergeCleanup(snapshot); }
    catch { return result('incomplete', 'Trusted current task-resource observations are incomplete.'); }
    if (base.plan.blockers.length) return result('pending-merge', 'Exact finalized task result is not proven merged.');
    observations = base.plan.actions.filter(action => action.status === 'ready');
    if (approval) {
      for (const action of observations) {
        try {
          revalidatePostMergeAction({ plan: base.plan, action_id: action.id, approval, current: snapshot });
          base.authorized_action_ids.push(action.id);
        } catch { /* An uncovered or stale grant never widens scope. */ }
      }
      observations = observations.filter(action => !base.authorized_action_ids.includes(action.id));
      if (!observations.length && base.authorized_action_ids.length) return result('authorized', 'Reuse the exact grant; reobserve immediately before each native operation.');
    }
    repository = snapshot.repository.common_dir; category = 'post-merge-resources'; observationId = base.plan.plan_id;
  }
  const resourceSignals = observations.map(({ kind, identity }) => ({ source: 'sdcorejs-cleanup', significant: true,
    category, scope: { repository_id: repository, resources: [{ kind, identity }] },
    observed_state: { fingerprint: observationId }, unknowns: category === 'legacy-resources' ? ['original-ownership-and-current-use-require-review'] : [],
    evidence: [{ kind: 'resource-observation', confirmed: true, detail: 'Current bounded resource metadata warrants analysis; no disposal authority is inferred.' }],
    reason_to_offer: category === 'legacy-resources' ? 'Review associated legacy resources and measured storage.' : 'Finalized and merged task has eligible local resources.' }));
  const offer = coordinateCleanupOffer({ resource_signals: resourceSignals, state, boundary: { phase: 'after-primary-result' },
    worker_role: workerRole, capabilities, failed_surfaces: failedSurfaces });
  return { ...base, ...offer, ...(offer.offer && base.resource_report
    ? { offer: { ...offer.offer, resource_report: base.resource_report } } : {}) };
}

function isGitLabTask(input) {
  return Object.hasOwn(input, 'gitlab') || input.snapshot?.repository?.gitlab_project_id !== undefined ||
    input.snapshot?.task?.merge_request_iid !== undefined;
}

function waitForMerge(input, reason, status = 'pending-merge') {
  return { event: input.event, status, reason, completion: evaluateTaskCompletion(input.completion),
    plan: null, resource_report: null, offer: null, state: input.state, authorized_action_ids: [], mutation_authorized: false };
}

function providerProof({ gitlab, snapshot }) {
  const mr = gitlab?.mr;
  const repo = snapshot?.repository, task = snapshot?.task;
  const mergeSha = mr?.merge_commit_sha ?? mr?.squash_commit_sha;
  const pipeline = mr?.head_pipeline;
  const age = Date.now() - gitlab?.observed_at;
  if (!Number.isSafeInteger(gitlab?.observed_at) || age < 0 || age > 300000 ||
    mr?.state !== 'merged' || !Number.isSafeInteger(mr.target_project_id) || mr.target_project_id <= 0 ||
    !Number.isSafeInteger(mr.iid) || mr.iid <= 0 || !sha(mergeSha) || !sha(mr.sha) ||
    mr.target_project_id !== repo?.gitlab_project_id || mr.iid !== task?.merge_request_iid ||
    mr.sha !== task.source_sha || !text(mr.target_branch) || !text(repo.target_ref) ||
    repo.target_ref?.replace(/^refs\/(?:remotes\/[^/]+|heads)\//u, '') !== mr.target_branch ||
    !sha(gitlab.target_sha) || gitlab.target_sha !== repo.target_sha ||
    pipeline?.status !== 'success' || ![mr.sha, mergeSha].includes(pipeline.sha)) return null;
  const reference = 'GitLab ' + mr.target_project_id + '!' + mr.iid;
  return { kind: 'provider', state: 'merged', merge_sha: mergeSha, target_ref: repo.target_ref,
    source_sha: mr.sha, target_sha: repo.target_sha, merge_is_ancestor: true,
    evidence: reference + ' merged, pipeline success at ' + pipeline.sha + ', result on observed target',
    receipt: { source: 'provider', repository: repo.common_dir, task_id: task.id, source_sha: mr.sha,
      project_id: mr.target_project_id, iid: mr.iid, pipeline_status: pipeline.status, pipeline_sha: pipeline.sha,
      target_ref: repo.target_ref, merge_sha: mergeSha, reference } };
}

/** Rebuild the provider-bound snapshot from fresh inputs for the native owner's revalidation. */
export async function observeGitLabSnapshot(input) {
  if (!owners.has(input.worker_role === undefined ? 'sequential-owner' : input.worker_role)) throw new Error('LIFECYCLE_OWNER_REQUIRED');
  const merge = providerProof(input);
  if (!merge) throw new Error('CURRENT_GITLAB_CONFIRMATION_REQUIRED');
  const { repository: repo, task } = input.snapshot;
  const completion = evaluateTaskCompletion(input.completion);
  if (completion.status !== 'completed' || completion.task_id !== task.id || completion.source_sha !== task.source_sha ||
    input.completion.repository_id !== repo.common_dir || task.status !== 'completed' || task.durable_finalized !== true) {
    throw new Error('CURRENT_BOUND_COMPLETION_REQUIRED');
  }
  const observed = await observeGitTarget({ root: repo.root, target_ref: repo.target_ref, merge_sha: merge.merge_sha,
    deadline: Date.now() + 15000 });
  if (observed.checkout.common !== repo.common_dir || observed.root !== repo.root ||
    observed.targetSha !== repo.target_sha || !await observed.revalidate()) throw new Error('REPOSITORY_OR_TARGET_CHANGED');
  const checked_out_refs = observed.worktrees.map(tree => tree.branch).filter(Boolean);
  return { ...input.snapshot, merge, checked_out_refs };
}

/** Read-only. The owner supplies a fresh API projection, never a raw webhook or repository file. */
export async function assessLifecycle(input) {
  if (!isGitLabTask(input)) return coordinateResourceCleanup(input);
  if (!['task-finished', 'session-resume', 'merge-observed'].includes(input.event) || input.audit) {
    return waitForMerge(input, 'merge-confirmation-required');
  }
  let state;
  try { state = copyCleanupOfferState(input.state); }
  catch { return waitForMerge(input, 'invalid-assessment-handoff', 'blocked'); }
  let snapshot;
  try { snapshot = await observeGitLabSnapshot(input); }
  catch (error) {
    if (error.message === 'LIFECYCLE_OWNER_REQUIRED') return waitForMerge(input, 'owner-required', 'findings-only');
    if (error.message === 'CURRENT_BOUND_COMPLETION_REQUIRED') return waitForMerge(input, 'current-bound-completion-required', 'incomplete');
    if (error.message === 'CURRENT_GITLAB_CONFIRMATION_REQUIRED') return waitForMerge(input, 'current-merged-request-and-successful-pipeline-required');
    if (error.message === 'REPOSITORY_OR_TARGET_CHANGED') return waitForMerge(input, 'repository-or-target-changed', 'blocked');
    return waitForMerge(input, 'local-target-or-merge-result-unverified');
  }
  const { repository: repo, task, merge } = snapshot;
  const id = cleanupFingerprint([repo.common_dir, merge.merge_sha]);
  const records = state?.merge_assessments;
  if (records !== undefined && (!records || typeof records !== 'object' || Array.isArray(records) ||
    Object.entries(records).some(([key, entry]) => entry?.id !== key || entry.status !== 'assessed' ||
      !text(entry.repository_id) || !sha(entry.merge_sha) || cleanupFingerprint([entry.repository_id, entry.merge_sha]) !== key))) {
    return waitForMerge(input, 'invalid-assessment-handoff', 'blocked');
  }
  if (records && Object.hasOwn(records, id)) {
    const prior = records[id];
    if (prior?.id !== id || prior.status !== 'assessed' || prior.repository_id !== repo.common_dir ||
      prior.merge_sha !== merge.merge_sha || prior.target_ref !== repo.target_ref ||
      prior.task_id !== task.id || prior.source_sha !== task.source_sha) {
      return waitForMerge(input, 'conflicting-assessment-handoff', 'blocked');
    }
    // Resume only the unresolved analysis choice by stable offer ID. Never
    // re-issue a grant or an executable plan, even after a lost acknowledgement.
    let resume = state.pending && state.pending.offer_id === prior.offer_id &&
      state.pending.scope.repository_id === repo.common_dir && !state.disabled;
    if (resume) {
      try { resume = planPostMergeCleanup(snapshot).plan_id === prior.plan_id; }
      catch { return waitForMerge(input, 'invalid-resume-observations', 'blocked'); }
    }
    return { ...waitForMerge(input, 'already-assessed', 'suppressed'), assessment: prior,
      ...(resume ? { resume_offer: { ...state.pending, analysis_only: true, mutation_allowed: false } } : {}) };
  }

  const result = coordinate({ ...input, state, event: 'merge-observed', snapshot });
  if (!result.plan || result.plan.blockers.length || !['offered', 'suppressed', 'authorized'].includes(result.status)) {
    // Do not dispatch a partial grant while another offer prevents a full handoff.
    return { ...result, authorized_action_ids: [] };
  }
  const assessment = { id, status: 'assessed', repository_id: repo.common_dir, target_ref: repo.target_ref,
    target_sha: repo.target_sha, source_sha: task.source_sha, task_id: task.id, merge_sha: merge.merge_sha,
    evidence: merge.evidence, observed_at: input.gitlab.observed_at, plan_id: result.plan.plan_id,
    plan_status: result.plan.status, disposition: result.status, offer_id: result.offer?.offer_id ?? null,
    resources: result.plan.actions.map(({ kind, identity, status, blockers }) => ({ kind, identity, status, blockers })) };
  return { ...result, assessment, state: { ...result.state, merge_assessments: { ...records, [id]: assessment } } };
}

/**
 * Sequential owner adapter. save(prior, next) must atomically compare and replace
 * the host's existing trusted handoff. Only the winner may present an offer or
 * forward a grant. A transport failure never replays a native operation.
 */
export async function recoverGitLabMerges(tasks, { observe, load, save }) {
  const results = [];
  for (const task of tasks) {
    try {
      const gitlab = await observe(task);
      const prior = await load();
      const result = await assessLifecycle({ ...task, gitlab, state: prior });
      if (result.assessment && result.reason !== 'already-assessed' && await save(prior, result.state) !== true) {
        results.push(waitForMerge(task, 'handoff-conflict-reload-before-retry', 'incomplete'));
      } else results.push(result);
    } catch {
      results.push(waitForMerge(task, 'observation-or-handoff-interrupted', 'incomplete'));
    }
  }
  return results;
}
