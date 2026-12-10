import { isDeepStrictEqual } from 'node:util';
import path from 'node:path';

import {
  parseApprovedFrontmatter,
  validateApprovedWriteScope,
  verifyApprovedArtifact,
  verifyApprovedArtifactGraph,
} from '../shared/approved-artifact.mjs';
import {
  assertDecisionCoverage,
  assertGoalBackwardPlan,
} from '../shared/decision-coverage.mjs';
import { extractContextBlock } from '../shared/context-block.mjs';
import { validateArchitecturePlanHandoff } from '../shared/architecture-contract.mjs';
import { validateRepositoryPlan } from '../shared/repository-contract.mjs';
import { resolveTrack } from '../shared/system-registry.mjs';
import { planWaves, repositoryPathsOverlap } from './parallel-protocol.mjs';

const MUTABLE_ACTIONS = new Set(['CREATE', 'EDIT', 'VERIFY-THEN-EDIT']);
const PARALLEL_CAPABILITIES = new Set(['supported']);

function requiredString(value, field) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new TypeError(`${field} must be a non-empty string`);
  }
}

export function normalizeRepositoryPath(value) {
  requiredString(value, 'repository_relative_path');
  const normalized = value.replaceAll('\\', '/').replace(/^\.\/+/u, '');
  if (
    normalized.includes('\0') || normalized.startsWith('/') ||
    /^[A-Za-z]:\//u.test(normalized) ||
    normalized.split('/').includes('..')
  ) {
    throw new TypeError('repository_relative_path must remain inside the repository');
  }
  return path.posix.normalize(normalized);
}

function escapeRegex(value) {
  return value.replace(/[|\\{}()[\]^$+?.]/gu, '\\$&');
}

function globToRegex(glob) {
  const normalized = normalizeRepositoryPath(glob);
  let expression = '';
  for (let index = 0; index < normalized.length; index += 1) {
    const character = normalized[index];
    if (character !== '*') {
      expression += escapeRegex(character);
      continue;
    }
    if (normalized[index + 1] === '*') {
      expression += '.*';
      index += 1;
    } else {
      expression += '[^/]*';
    }
  }
  return new RegExp(`^${expression}$`, 'u');
}

export function pathMatches(path, patterns) {
  return patterns.some((pattern) => globToRegex(pattern).test(path));
}

function assertArtifactKind(artifact, expectedKind) {
  if (artifact.metadata.artifact_kind !== expectedKind) {
    throw new Error(
      `expected approved ${expectedKind}, received ${artifact.metadata.artifact_kind}`,
    );
  }
}

function resolveApprovedPlanContext(plan, handoff, specHash) {
  const { metadata, approval_hash: hash } = verifyApprovedArtifact(plan);
  assertArtifactKind(plan, 'plan');
  const extracted = extractContextBlock(plan.body, 'plan_context');
  if (!extracted.ok) throw new Error(`approved plan_context: ${extracted.code}`);
  const document = parseApprovedFrontmatter(extracted.block.raw);
  const context = document.plan_context;
  if (Object.keys(document).length !== 1 || !context || typeof context !== 'object' || Array.isArray(context)) {
    throw new TypeError('approved plan_context must be the sole mapping in its document');
  }

  const sharedFields = ['track', 'stack_profile', 'contract_id', 'requirement_id', 'owner_repository_id',
    'owner_repository_role', 'owner_module_id', 'allowed_paths', 'prohibited_paths', 'source_revision'];
  for (const field of sharedFields) {
    if (Object.hasOwn(context, field) && !isDeepStrictEqual(context[field], metadata[field])) {
      throw new Error(`approved plan_context ${field} does not match protected metadata`);
    }
  }
  if (Object.hasOwn(context, 'approved_spec_hash') && context.approved_spec_hash !== specHash) {
    throw new Error('approved plan_context approved_spec_hash does not match verified spec');
  }

  // The draft is hashed before the final path, self hash and approval are
  // projected into the handoff. Only present draft slots can be resolved.
  for (const [field, value] of [['approved_plan_path', metadata.repository_relative_path], ['approved_plan_hash', hash]]) {
    if (!Object.hasOwn(context, field)) continue;
    if (context[field] !== null && context[field] !== '' && context[field] !== value) {
      throw new Error(`approved plan_context ${field} does not match verified plan identity`);
    }
    context[field] = value;
  }
  if (Object.hasOwn(context, 'approval')) {
    const approval = context.approval;
    const draft = approval?.approved === false && approval.approved_at === null;
    const final = approval?.approved === true && approval.approved_at === metadata.approved_at;
    if (!draft && !final) {
      throw new Error('approved plan_context approval does not match verified plan metadata');
    }
    for (const field of ['approval_source', 'approved_by', 'instruction_reference', 'document_review_performed']) {
      if (Object.hasOwn(approval, field) && approval[field] !== metadata[field]) {
        throw new Error(`approved plan_context approval.${field} does not match verified metadata`);
      }
    }
    approval.approved = true;
    approval.approved_at = metadata.approved_at;
  }
  if (!isDeepStrictEqual(context, handoff)) {
    throw new Error('handoff plan_context does not match the verified approved plan_context');
  }
  return context;
}

function verifyRepositoryRevisions(plan, owners, current, legacy) {
  if (current !== undefined && legacy !== undefined && !isDeepStrictEqual(current, legacy)) {
    throw new Error('repository_revision_map and owner_revisions conflict');
  }
  const observed = current === undefined ? legacy : current;
  if (!observed || typeof observed !== 'object' || Array.isArray(observed)) {
    throw new TypeError('repository_revision_map must map repository identities to current Git revisions');
  }

  // Older snapshots pin the plan owner's HEAD via source_revision. This also
  // covers upstream artifacts in that same repository at earlier revisions.
  const rows = Object.hasOwn(plan, 'repository_revision_baseline')
    ? plan.repository_revision_baseline
    : [{ repository_id: plan.owner_repository_id, revision: plan.source_revision }];
  if (!Array.isArray(rows)) throw new TypeError('repository_revision_baseline must be an array');
  const approved = new Map();
  for (const row of rows) {
    requiredString(row?.repository_id, 'repository_revision_baseline repository_id');
    if (typeof row.revision !== 'string' || !/^[a-f0-9]{40}$/u.test(row.revision)) {
      throw new TypeError(`repository_revision_baseline needs a Git revision for ${row.repository_id}`);
    }
    if (approved.has(row.repository_id)) {
      throw new Error(`repository_revision_baseline duplicates owner ${row.repository_id}`);
    }
    approved.set(row.repository_id, row.revision);
  }
  if (approved.get(plan.owner_repository_id) !== plan.source_revision) {
    throw new Error('repository_revision_baseline must pin the plan owner at source_revision');
  }
  for (const owner of owners) {
    if (!approved.has(owner)) throw new Error(`repository_revision_baseline missing owner ${owner}`);
  }
  for (const [owner, revision] of approved) {
    const head = Object.hasOwn(observed, owner) ? observed[owner] : undefined;
    if (revision !== head) {
      throw new Error(`stale source for ${owner}: approved ${revision}, current ${head ?? '<missing>'}`);
    }
  }
  return Object.fromEntries(approved);
}

export function prepareExecution({
  approved_plan: approvedPlan,
  approved_spec: approvedSpec,
  approved_architecture: approvedArchitecture = null,
  repository_plan: repositoryPlan,
  repository_revision_map: repositoryRevisionMap,
  owner_revisions: ownerRevisions,
  plan_context: handoff,
}) {
  if (handoff === undefined || handoff === null) {
    throw new TypeError('plan_context is required and cannot be omitted or null');
  }
  const specVerification = verifyApprovedArtifactGraph(approvedSpec);
  assertArtifactKind(approvedSpec, 'spec');

  let decisionCoverageMode = 'legacy-schema-v1';
  let decisionCoverageResult = null;
  let goalBackwardResult = null;
  let architectureMode = 'legacy-schema-v1';
  let architectureResult = null;
  let planVerification;
  if (typeof handoff !== 'object' || Array.isArray(handoff)) {
    throw new TypeError('plan_context must be an object');
  }
  const planContext = resolveApprovedPlanContext(approvedPlan, handoff, specVerification.approval_hash);
  if (Object.hasOwn(planContext, 'repository_plan') && !isDeepStrictEqual(planContext.repository_plan, repositoryPlan)) {
    throw new Error('repository_plan does not match the verified approved plan_context');
  }
  const hasDecisionCoverage = Object.hasOwn(planContext, 'decision_coverage');
  const hasGoalBackwardReview = Object.hasOwn(planContext, 'goal_backward_review');
  const hasArchitectureGate = Object.hasOwn(planContext, 'architecture_gate');
  const hasArchitectureContext = Object.hasOwn(planContext, 'architecture_context');
  if (
    planContext.schema_version === 1 &&
    !hasDecisionCoverage &&
    !hasGoalBackwardReview &&
    !hasArchitectureGate &&
    !hasArchitectureContext
  ) {
    planVerification = verifyApprovedArtifactGraph(approvedPlan, [approvedSpec]);
  } else if (planContext.schema_version === 2) {
    if (!hasDecisionCoverage) {
      throw new Error('schema-v2 plan_context decision_coverage is required');
    }
    if (!hasGoalBackwardReview) {
      throw new Error('schema-v2 plan_context goal_backward_review is required');
    }
    if (!hasArchitectureGate) {
      throw new Error('schema-v2 plan_context architecture_gate is required');
    }
    if (!hasArchitectureContext) {
      throw new Error(
        'schema-v2 plan_context architecture_context is required; use null when not applicable',
      );
    }
    if (!isDeepStrictEqual(
      planContext.decision_coverage,
      planContext.goal_backward_review?.decision_coverage,
    )) {
      throw new Error(
        'schema-v2 plan_context decision_coverage must match goal_backward_review decision_coverage',
      );
    }
    decisionCoverageResult = assertDecisionCoverage(planContext.decision_coverage, {
      stage: 'execution',
    });
    goalBackwardResult = assertGoalBackwardPlan(planContext.goal_backward_review);
    decisionCoverageMode = 'strict-v2';
    architectureResult = validateArchitecturePlanHandoff({
      gate: planContext.architecture_gate,
      architecture_context: planContext.architecture_context,
      approved_spec: approvedSpec,
      approved_architecture: approvedArchitecture,
      approved_plan: approvedPlan,
      decision_coverage: planContext.decision_coverage,
      plan_context: planContext,
      repository_topology: repositoryPlan,
    });
    if (!architectureResult.valid) {
      throw new Error(
        `architecture handoff blocked:\n${architectureResult.blocker_messages.join('\n')}`,
      );
    }
    architectureMode = architectureResult.architecture_required
      ? 'required-approved'
      : 'not-applicable';
    planVerification = verifyApprovedArtifactGraph(
      approvedPlan,
      architectureResult.architecture_required ? [approvedArchitecture] : [approvedSpec],
    );
  } else if (
    hasDecisionCoverage ||
    hasGoalBackwardReview ||
    hasArchitectureGate ||
    hasArchitectureContext
  ) {
    throw new Error(
      'decision coverage, goal-backward review, and architecture fields require plan_context schema_version 2',
    );
  } else {
    throw new TypeError(`unsupported plan_context schema version: ${planContext.schema_version}`);
  }
  const planOwner = planVerification.metadata.owner_repository_id;
  const repositoryErrors = validateRepositoryPlan(repositoryPlan);
  if (repositoryErrors.length > 0) {
    throw new Error(
      `invalid repository plan:\n${repositoryErrors.map((error) => `- ${error}`).join('\n')}`,
    );
  }
  if (
    !repositoryPlan.repositories.some(
      ({ repository_id: repositoryId }) => repositoryId === planOwner,
    )
  ) {
    throw new Error(`owner mismatch: approved plan owner ${planOwner} is not in repository plan`);
  }
  const owners = [
    specVerification.metadata.owner_repository_id,
    repositoryPlan.integration_owner_repository_id,
    ...repositoryPlan.steps.map((step) => step.owner_repository_id),
    ...(goalBackwardResult?.coverage.tasks ?? []).map((task) => task.owner_repository_id),
  ];
  if (planVerification.metadata.integration_owner_repository_id) {
    owners.push(planVerification.metadata.integration_owner_repository_id);
  }
  if (architectureMode === 'required-approved') {
    owners.push(approvedArchitecture.metadata.owner_repository_id);
  }
  const verifiedRevisions = verifyRepositoryRevisions(
    planVerification.metadata, owners, repositoryRevisionMap, ownerRevisions,
  );
  for (const step of repositoryPlan.steps.filter(({ action }) => MUTABLE_ACTIONS.has(action))) {
    validateApprovedWriteScope(planVerification.metadata, step);
  }

  return {
    valid: true,
    track: resolveTrack(planVerification.metadata.track),
    stack_profile: planVerification.metadata.stack_profile,
    owner_repository_id: planOwner,
    integration_owner_repository_id: repositoryPlan.integration_owner_repository_id,
    approved_spec_hash: specVerification.approval_hash,
    approved_plan_hash: planVerification.approval_hash,
    decision_coverage_mode: decisionCoverageMode,
    decision_coverage: decisionCoverageResult,
    goal_backward_review: goalBackwardResult,
    architecture_mode: architectureMode,
    architecture_handoff: architectureResult,
    approved_architecture_hash:
      architectureMode === 'required-approved' ? approvedArchitecture.metadata.approval_hash : null,
    repository_revision_map: verifiedRevisions,
    repository_plan: structuredClone(repositoryPlan),
  };
}

export function resolveExecutionTarget({ step, repositories }) {
  if (!step || typeof step !== 'object') throw new TypeError('step must be an object');
  if (!Array.isArray(repositories)) throw new TypeError('repositories must be an array');
  const owner = repositories.find(
    ({ repository_id: repositoryId }) => repositoryId === step.owner_repository_id,
  );
  if (!owner) {
    throw new Error(
      `missing owner repository ${step.owner_repository_id}; portal fallback is forbidden`,
    );
  }
  if (owner.available !== true || owner.writable !== true) {
    throw new Error(`owner repository ${owner.repository_id} is unavailable or not writable`);
  }
  return {
    owner_repository_id: owner.repository_id,
    owner_repository_role: owner.role,
    owner_module_id: owner.module_id ?? null,
    execute_in_repository_id: owner.repository_id,
  };
}

export function authorizePlanWrite({
  step,
  current_repository_id: currentRepositoryId,
  repository_relative_path: repositoryRelativePath,
  final_branch_ready: finalBranchReady,
  review_finding_selected: reviewFindingSelected = true,
}) {
  if (!step || typeof step !== 'object') throw new TypeError('step must be an object');
  if (!MUTABLE_ACTIONS.has(step.action)) {
    throw new Error(`plan step ${step.id ?? '<unknown>'} does not authorize a write`);
  }
  if (finalBranchReady === true) {
    throw new Error('writes are forbidden after final branch-ready until the finish gate is rerun');
  }
  if (reviewFindingSelected !== true) {
    throw new Error('an unselected review finding is not an authorized write');
  }
  requiredString(currentRepositoryId, 'current_repository_id');
  if (
    !Array.isArray(step.git_roots) ||
    step.git_roots.length !== 1 ||
    step.git_roots[0] !== step.owner_repository_id ||
    currentRepositoryId !== step.owner_repository_id
  ) {
    throw new Error(
      `wrong Git root for ${step.id ?? '<unknown>'}: expected ${step.owner_repository_id}, received ${currentRepositoryId}`,
    );
  }
  if (!Array.isArray(step.allowed_paths) || step.allowed_paths.length === 0) {
    throw new Error(`step ${step.id ?? '<unknown>'} has no allowed_paths`);
  }
  if (!Array.isArray(step.prohibited_paths)) {
    throw new Error(`step ${step.id ?? '<unknown>'} has no prohibited_paths`);
  }
  const normalizedPath = normalizeRepositoryPath(repositoryRelativePath);
  if (pathMatches(normalizedPath, step.prohibited_paths)) {
    throw new Error(`${normalizedPath} matches prohibited_paths`);
  }
  if (!pathMatches(normalizedPath, step.allowed_paths)) {
    throw new Error(`${normalizedPath} is outside allowed_paths`);
  }
  return {
    authorized: true,
    step_id: step.id,
    owner_repository_id: step.owner_repository_id,
    repository_relative_path: normalizedPath,
  };
}

export function evaluateWorkingTree({
  unrelated_dirty_paths: unrelatedDirtyPaths = [],
  intended_output_paths: intendedOutputPaths = [],
}, { caseInsensitive = process.platform === 'win32' } = {}) {
  if (!Array.isArray(unrelatedDirtyPaths) || !Array.isArray(intendedOutputPaths)) {
    throw new TypeError('working-tree path collections must be arrays');
  }
  const dirty = unrelatedDirtyPaths.map(normalizeRepositoryPath);
  const intended = intendedOutputPaths.map(normalizeRepositoryPath);
  const overlaps = intended.filter(candidate => dirty.some(entry =>
    repositoryPathsOverlap(candidate, entry, caseInsensitive)));
  return {
    status: overlaps.length > 0 || (dirty.length > 0 && intended.length === 0) ? 'decision-required' : dirty.length > 0 ? 'dirty-disjoint' : 'clear',
    unrelated_dirty_paths: dirty,
    intended_dirty_overlaps: overlaps,
    write_authorized: overlaps.length === 0 && !(dirty.length > 0 && intended.length === 0),
  };
}

export function selectExecutionMode({
  units,
  delegation_capability: delegationCapability,
  parallel_capability: parallelCapability,
  isolation_safe: isolationSafe,
  ownership_disjoint: ownershipDisjoint,
  execution_policy: executionPolicy,
}) {
  if (!Array.isArray(units) || units.length === 0) {
    throw new TypeError('units must be a non-empty array');
  }
  if (
    executionPolicy !== undefined &&
    !['auto', 'sequential', 'parallel-preferred'].includes(executionPolicy)
  ) throw new TypeError('execution_policy must be auto, sequential, or parallel-preferred');
  const waves = planWaves(units);
  if (units.length === 1) {
    return {
      mode: 'sequential',
      executor: delegationCapability === 'supported' ? 'fresh-workers' : 'parent',
      reason: 'single executable unit',
      waves,
    };
  }
  const effectiveDelegation = delegationCapability ?? parallelCapability;
  if (!PARALLEL_CAPABILITIES.has(effectiveDelegation)) {
    return {
      mode: 'sequential',
      executor: 'parent',
      reason: `delegation capability is ${effectiveDelegation ?? 'unknown'}`,
      waves,
    };
  }
  if (
    !PARALLEL_CAPABILITIES.has(parallelCapability) ||
    isolationSafe !== true ||
    ownershipDisjoint !== true
  ) {
    return {
      mode: 'sequential',
      executor: 'fresh-workers',
      reason: !PARALLEL_CAPABILITIES.has(parallelCapability)
        ? `parallel capability is ${parallelCapability ?? 'unknown'}`
        : 'parallel isolation or ownership safety is not satisfied',
      waves,
    };
  }
  if (!waves.some((wave) => wave.length >= 2)) {
    return {
      mode: 'sequential',
      executor: 'fresh-workers',
      reason: 'dependency graph has no wave with concurrent ready units',
      waves,
    };
  }
  if (executionPolicy === 'sequential') {
    return {
      mode: 'sequential',
      executor: 'fresh-workers',
      reason: 'approved execution policy requires sequential fresh workers',
      waves,
    };
  }
  if (executionPolicy === 'parallel-preferred' || executionPolicy === 'auto') {
    return {
      mode: 'parallel',
      executor: 'fresh-workers',
      reason: `approved execution policy ${executionPolicy} selected safe dependency waves`,
      waves,
    };
  }
  return {
    mode: 'choice-required',
    executor: 'fresh-workers',
    reason: 'sequential and parallel execution are both feasible',
    waves,
  };
}

// Consume only the canonical plan producer shape; never fall back to a flat alias.
export function resolveVerificationCommands(planContext) {
  const commands = planContext?.verification_strategy?.commands_planned;
  if (!Array.isArray(commands)) throw new TypeError('verification_strategy.commands_planned must be an array');
  if (commands.some((command) => typeof command !== 'string' || command.trim() === '')) {
    throw new TypeError('each planned command must be a non-empty string');
  }
  return [...commands];
}
