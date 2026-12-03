import { isDeepStrictEqual } from 'node:util';
import {
  CONSISTENCY_FINDING_KINDS,
  evaluateConventionContext,
  validateConsistencyFinding,
} from './convention-contract.mjs';
import { systemRegistry } from './system-registry.mjs';
import { evaluateRiskAssessment } from './review-risk-contract.mjs';

const SEVERITIES = new Set(['Critical', 'High', 'Important', 'Medium', 'Minor', 'Low', 'Info']);
const UIUX_DIMENSIONS = Object.freeze({ functional: 'code', accessibility: 'accessibility', convention: 'consistency', aesthetic: 'code' });

const REVIEW_DIMENSIONS = new Map(
  systemRegistry.review_dimensions.map((dimension) => [dimension.id, dimension]),
);

/**
 * How much of the consistency dimension a requested review actually runs.
 *
 * The distinction matters because a consistency audit is expensive and
 * opinionated. Someone who asked for a security review wants authorization and
 * injection findings, not a naming inventory, so a security-only request may
 * only surface a consistency issue when it changes the security answer - for
 * example a permission code that two layers spell differently.
 */
export function resolveConsistencyScope(dimensions = []) {
  const requested = dimensions.filter((dimension) => REVIEW_DIMENSIONS.has(dimension));
  const scopes = new Set(
    requested.map((dimension) => REVIEW_DIMENSIONS.get(dimension).consistency_scope),
  );
  if (scopes.has('complete')) {
    return { scope: 'complete', reason: 'consistency or ALL was requested directly' };
  }
  if (scopes.has('applicable')) {
    return { scope: 'applicable', reason: 'code review includes applicable consistency checks' };
  }
  if (scopes.has('structural')) {
    return {
      scope: 'structural',
      reason: 'architecture review includes structural and cross-layer consistency checks',
    };
  }
  if (requested.length === 0) {
    return { scope: 'none', reason: 'no recognized review dimension was requested' };
  }
  return {
    scope: 'dimension-affecting-only',
    reason: 'narrow dimension reports consistency only where it affects that dimension',
  };
}

function finding(id, severity, kind, observation, requiredFix) {
  return {
    id,
    severity,
    kind,
    evidence: observation.evidence ?? observation.path ?? observation.logical_id,
    locator: observation.locator ?? observation.path ?? observation.logical_id,
    repository_id: observation.repository_id ?? null,
    module_id: observation.module_id ?? null,
    impact: observation.impact,
    required_fix: requiredFix,
  };
}

function reviewConventionErrors(convention, subject) {
  if (convention == null) return [];
  let result;
  try {
    result = evaluateConventionContext(convention);
  } catch (error) {
    // The convention validator iterates its declared collections. Malformed
    // wire input must produce contract errors in validateRequiredHandoffFields.
    if (!(error instanceof TypeError)) throw error;
    return ['convention_context contains a malformed collection.'];
  }
  const errors = result.blockers.map(blocker => 'convention_context: ' + blocker);
  if (!Array.isArray(convention.write_actions) || (convention.persistence?.performed !== undefined && convention.persistence.performed !== false)) {
    errors.push('convention_context requires a read-only record of actual write actions.');
  }
  const repositories = convention.scope?.repositories;
  const modules = convention.scope?.modules;
  const host = convention.ownership?.execution_host_repository_id;
  if (Array.isArray(repositories) && repositories.length && !repositories.includes(subject.owner_repository_id)) {
    errors.push('convention_context scope does not include the reviewed repository.');
  }
  if (subject.owner_module_id != null && Array.isArray(modules) && modules.length && !modules.includes(subject.owner_module_id)) {
    errors.push('convention_context scope does not include the reviewed module.');
  }
  if (host != null && host !== subject.execution_host_repository_id) {
    errors.push('convention_context execution host disagrees with the review subject.');
  }
  return errors;
}

export function evaluateReviewContract(context) {
  const blockers = [];
  const riskAssessment = evaluateRiskAssessment(context);
  blockers.push(...riskAssessment.errors);
  const track = systemRegistry.tracks.find(({ id }) => id === context?.subject_track);
  if (context?.schema_version !== 1) blockers.push('review schema_version must be 1');
  if (!track) {
    blockers.push(`unsupported review track: ${context?.subject_track}`);
  } else if (context.review_profile !== track.review_profile) {
    blockers.push(
      `review profile ${context.review_profile} does not match registry profile ${track.review_profile}`,
    );
  }
  if (context?.mode !== 'read-only') blockers.push('review mode must be read-only');
  if ((context?.write_actions ?? []).length > 0) {
    blockers.push('read-only review cannot contain write actions');
  }

  const requestedDimensions = context?.dimensions ?? [];
  for (const dimension of requestedDimensions) {
    if (!REVIEW_DIMENSIONS.has(dimension)) {
      blockers.push(`unsupported review dimension: ${dimension}`);
    }
  }
  const consistency = resolveConsistencyScope(requestedDimensions);
  // The dimensions the user asked for survive verbatim. A consistency issue is
  // reported as `consistency`, never relabelled into generic code style, and a
  // narrow request is never widened into a full audit behind the user's back.
  const consistencyReportingAllowed = consistency.scope !== 'none';

  const findings = [];
  let sequence = 1;
  for (const item of context?.reported_findings ?? []) {
    if (
      !SEVERITIES.has(item.severity) ||
      !item.evidence ||
      !item.locator ||
      !item.repository_id ||
      !item.impact ||
      !item.required_fix
    ) {
      blockers.push(`finding ${item.id ?? sequence} does not satisfy the durable schema`);
      continue;
    }
    // UI/UX observations retain the existing durable finding/report shape.
    // Additional evidence fields apply only to explicitly classified UI work.
    if (item.kind === 'uiux' || item.uiux !== undefined) {
      const uiux = item.uiux;
      const text = (value) => typeof value === 'string' && value.trim().length > 0;
      if (!uiux || !['functional', 'accessibility', 'convention', 'aesthetic'].includes(uiux.classification) ||
        !['source', 'rendered', 'interaction'].includes(uiux.evidence_kind) ||
        !text(uiux.rule_id) || !text(uiux.verification) ||
        (uiux.evidence_kind === 'source' && !text(uiux.limitation))) {
        blockers.push(`finding ${item.id ?? sequence} lacks UI/UX classification, evidence scope, verification, or source-only limitation`);
        continue;
      }
      if (uiux.classification === 'aesthetic' &&
        (!['Minor', 'Low', 'Info'].includes(item.severity) || ['BLOCKER', 'REQUIRED'].includes(item.gate) ||
          item.repair_tier === 'auto' || item.eligible_for_automatic_repair === true)) {
        blockers.push(`finding ${item.id ?? sequence} cannot make an aesthetic preference blocking`);
        continue;
      }
      if (!REVIEW_DIMENSIONS.has(item.dimension) ||
        (uiux.classification !== 'convention' &&
          !requestedDimensions.includes(item.dimension) && !requestedDimensions.includes('ALL') &&
          !(requestedDimensions.includes('site-audit') && ['code', 'accessibility'].includes(item.dimension)))) {
        blockers.push(`finding ${item.id ?? sequence} expands a narrow review into an unrequested UI/UX dimension`);
        continue;
      }
      if (item.dimension !== UIUX_DIMENSIONS[uiux.classification]) {
        blockers.push(`finding ${item.id ?? sequence} has a contradictory UI/UX classification and dimension`);
        continue;
      }
      if (uiux.classification === 'convention' && !CONSISTENCY_FINDING_KINDS.includes(item.finding_kind)) {
        blockers.push(`finding ${item.id ?? sequence} must use the existing consistency finding contract`);
        continue;
      }
      // Convention observations use the existing applicable/structural/narrow
      // consistency scope below, including affects_requested_dimension.
    }
    // Match on a declared consistency kind, not on the mere presence of a
    // `finding_kind` field. A truthy check would drag any finding that happens
    // to carry that field - including a security finding from another producer -
    // into the consistency gate and reject it as an audit that was never asked
    // for.
    const reportsConsistency =
      item.dimension === 'consistency' || CONSISTENCY_FINDING_KINDS.includes(item.finding_kind);
    if (reportsConsistency) {
      if (!consistencyReportingAllowed) {
        blockers.push(
          `finding ${item.id ?? sequence} reports consistency but no requested dimension covers it`,
        );
        continue;
      }
      if (consistency.scope === 'dimension-affecting-only' && item.affects_requested_dimension !== true) {
        blockers.push(
          `finding ${item.id ?? sequence} expands a narrow review into a consistency audit`,
        );
        continue;
      }
      const consistencyValidation = validateConsistencyFinding(item);
      if (!consistencyValidation.ok) {
        blockers.push(
          `finding ${item.id ?? sequence} is not a valid consistency finding: ${consistencyValidation.errors.join('; ')}`,
        );
        continue;
      }
    }
    findings.push({ ...item });
    sequence += 1;
  }

  const conventionContext = context?.convention_context;
  const conventionErrors = reviewConventionErrors(conventionContext, context);
  blockers.push(...conventionErrors);

  const artifacts = context?.artifacts ?? [];
  for (const artifact of artifacts) {
    if (artifact.repository_id !== artifact.owner_repository_id) {
      findings.push(
        finding(
          `R${sequence++}`,
          'High',
          'misplaced-owner-artifact',
          {
            ...artifact,
            impact: 'Module-owned editable artifact is stored in the wrong repository.',
          },
          'Move authoring to the semantic owner and remove the misplaced editable copy.',
        ),
      );
    }
    if (
      artifact.approved_hash &&
      artifact.current_hash &&
      artifact.approved_hash !== artifact.current_hash
    ) {
      findings.push(
        finding(
          `R${sequence++}`,
          'High',
          'mutated-approved-artifact',
          {
            ...artifact,
            impact: 'Approved artifact hash no longer matches its approval.',
          },
          'Restore the approved bytes or return through approval before implementation.',
        ),
      );
    }
  }
  const editableByLogicalId = new Map();
  for (const artifact of artifacts.filter(({ editable }) => editable === true)) {
    const group = editableByLogicalId.get(artifact.logical_id) ?? [];
    group.push(artifact);
    editableByLogicalId.set(artifact.logical_id, group);
  }
  for (const [logicalId, group] of editableByLogicalId) {
    if (new Set(group.map(({ repository_id: repositoryId }) => repositoryId)).size > 1) {
      findings.push(
        finding(
          `R${sequence++}`,
          'High',
          'duplicate-editable-source',
          {
            logical_id: logicalId,
            repository_id: group[0].repository_id,
            module_id: group[0].module_id,
            evidence: group.map(({ repository_id: repositoryId, path }) => `${repositoryId}:${path}`).join(', '),
            impact: 'Portal and module contain competing editable sources.',
          },
          'Keep one editable source in the semantic owner and generate/aggregate elsewhere.',
        ),
      );
    }
  }

  for (const evidence of context?.test_evidence ?? []) {
    const currentRevision = context.current_revision_map?.[evidence.repository_id];
    const pinnedRevision =
      evidence.module_id == null
        ? evidence.source_revision
        : context.portal_pinned_module_revision_map?.[evidence.module_id];
    if (
      evidence.status !== 'current' ||
      evidence.source_revision !== currentRevision ||
      evidence.source_revision !== pinnedRevision
    ) {
      findings.push(
        finding(
          `R${sequence++}`,
          'High',
          'stale-evidence',
          {
            ...evidence,
            locator: evidence.evidence_ref,
            impact: 'Evidence does not prove the reviewed current/pinned source.',
          },
          'Re-run the exact command on the current owner revision and matching portal pin.',
        ),
      );
    }
  }

  for (const provider of context?.provider_evidence ?? []) {
    if (provider.production_required === true && provider.provider_kind === 'fake') {
      findings.push(
        finding(
          `R${sequence++}`,
          'Critical',
          'fake-production-provider',
          {
            ...provider,
            locator: provider.contract_path,
            evidence: provider.evidence_ref,
            impact: 'A fake provider hides an unresolved production boundary.',
          },
          'Validate the real production provider directly; keep doubles test-only.',
        ),
      );
    }
  }

  return {
    schema_version: 1,
    registry_version: systemRegistry.registry_version,
    status: blockers.length === 0 ? 'reviewed' : 'blocked',
    read_only_proven: context?.mode === 'read-only' && (context?.write_actions ?? []).length === 0,
    subject_track: context?.subject_track ?? null,
    review_profile: context?.review_profile ?? null,
    owner_repository_id: context?.owner_repository_id ?? null,
    execution_host_repository_id: context?.execution_host_repository_id ?? null,
    requested_dimensions: [...requestedDimensions],
    consistency_scope: consistency.scope,
    consistency_scope_reason: consistency.reason,
    risk_coverage: riskAssessment.coverage,
    risk_gaps: riskAssessment.gaps,
    convention_context_read_only: conventionContext == null ? null : conventionErrors.length === 0,
    findings,
    blockers,
  };
}

// The evaluator uses observation names; the runtime report uses consumer names.
// Keep this binding at the producer so a complete evaluated finding set is carried.
export function buildReviewHandoffContext(report, input) {
  if (!report || !input || (input.source !== undefined && input.source !== 'sdcorejs-review') ||
      (input.findings !== undefined && !isDeepStrictEqual(input.findings, input.reported_findings))) {
    throw new Error('Review handoff requires the review producer and its reported_findings.');
  }
  if (input.review_baseline_version !== undefined && !Array.isArray(input.write_actions)) {
    throw new Error('A versioned Review handoff requires the recorded write_actions.');
  }
  if (report.convention_context != null && input.convention_context == null) {
    throw new Error('The reported convention_context is absent from the review input.');
  }
  const result = evaluateReviewContract(input);
  if (result.status !== 'reviewed') throw new Error('Review handoff blocked: ' + result.blockers.join('; '));

  const identity = { ...report.artifact_identity, owner_repository_id: result.owner_repository_id };
  if (input.owner_module_id !== undefined) identity.owner_module_id = input.owner_module_id;
  if (result.execution_host_repository_id != null) identity.execution_host_repository_id = result.execution_host_repository_id;
  const fields = {
    source: 'sdcorejs-review', track: result.subject_track, review_profile: result.review_profile,
    mode: input.mode, write_actions: input.write_actions ?? [], dimensions: result.requested_dimensions,
    findings: result.findings, finding_ids: result.findings.map(finding => finding.id),
    risk_coverage: result.risk_coverage, risk_gaps: result.risk_gaps,
  };
  if (input.current_revision_map !== undefined) fields.source_revision_map = input.current_revision_map;
  for (const field of ['convention_context', 'portal_pinned_module_revision_map', 'current_diff_hash', 'review_baseline_version', 'risk_assessment', 'reviewed_complete']) {
    if (Object.hasOwn(input, field)) fields[field] = input[field];
  }
  for (const [key, value] of Object.entries(report.artifact_identity ?? {})) {
    if (!isDeepStrictEqual(value, identity[key])) throw new Error('Review handoff owner/host mismatch: ' + key);
  }
  for (const [key, value] of Object.entries(fields)) {
    if (!Object.hasOwn(report, key) || isDeepStrictEqual(report[key], value)) continue;
    // A report may contain its submitted observations before the evaluator adds findings.
    if (key === 'findings' && isDeepStrictEqual(report.findings, input.reported_findings)) continue;
    if (key === 'finding_ids' && isDeepStrictEqual(report.finding_ids, input.reported_findings?.map(f => f.id))) continue;
    throw new Error('Review handoff disagrees with the evaluated ' + key);
  }
  const context = structuredClone({ ...report, ...fields, artifact_identity: identity });
  const risk = evaluateReviewHandoffRisk(context);
  if (risk.errors.length) throw new Error('Review handoff blocked: ' + risk.errors.join('; '));
  return context;
}

export function evaluateReviewHandoffRisk(context, currentHeadOrDiff) {
  const errors = reviewConventionErrors(context.convention_context, context.artifact_identity ?? {});
  if (context.convention_context != null && (
    (context.source !== undefined && context.source !== 'sdcorejs-review') ||
    (context.mode !== undefined && context.mode !== 'read-only') ||
    (context.write_actions !== undefined && !isDeepStrictEqual(context.write_actions, []))
  )) errors.push('convention_context contradicts the declared source or read-only Review mode.');
  let coverage = 'unknown';
  let gaps = [];
  const assessed = Object.hasOwn(context, 'review_baseline_version') || Object.hasOwn(context, 'risk_assessment') ||
    context.reviewed_complete === true;
  if (assessed) {
    if (context.source !== 'sdcorejs-review' || context.review_baseline_version !== 1 ||
        !Array.isArray(context.write_actions) || !Array.isArray(context.dimensions) || !context.dimensions.length ||
        !Array.isArray(context.findings) || context.findings.some(f => !f || typeof f !== 'object')) {
      errors.push('Risk coverage requires the versioned read-only review producer, dimensions and findings.');
    } else {
      const result = evaluateReviewContract({
        schema_version: 1, mode: context.mode, write_actions: context.write_actions,
        subject_track: context.track, review_profile: context.review_profile, dimensions: context.dimensions,
        owner_repository_id: context.artifact_identity?.owner_repository_id, current_revision_map: context.source_revision_map,
        current_diff_hash: context.current_diff_hash, reported_findings: context.findings,
        review_baseline_version: context.review_baseline_version, risk_assessment: context.risk_assessment,
        reviewed_complete: context.reviewed_complete,
      });
      coverage = result.risk_coverage;
      gaps = result.risk_gaps;
      errors.push(...result.blockers);
      if (!isDeepStrictEqual(context.finding_ids, result.findings.map(f => f.id))) {
        errors.push('Review finding_ids disagree with the evaluated findings.');
      }
    }
    const { owner_module_id: moduleId, owner_repository_id: owner } = context.artifact_identity ?? {};
    const pins = context.portal_pinned_module_revision_map;
    if (moduleId != null && pins && Object.hasOwn(pins, moduleId) && pins[moduleId] !== context.source_revision_map?.[owner]) {
      errors.push('The portal-pinned module revision disagrees with the assessed owner revision.');
    }
    for (const current of [currentHeadOrDiff, context.current_HEAD_or_diff]) {
      if (current != null && current !== context.current_diff_hash) errors.push('Review diff disagrees with the current checkout.');
    }
  }
  if (Object.hasOwn(context, 'risk_coverage') && context.risk_coverage !== coverage) {
    errors.push('Declared risk_coverage disagrees with the evaluated assessment.');
  }
  if (Object.hasOwn(context, 'risk_gaps') && !isDeepStrictEqual(context.risk_gaps, gaps)) {
    errors.push('Declared risk_gaps disagree with the evaluated assessment.');
  }
  return { coverage, gaps, errors };
}

export const firstClassReviewProfiles = Object.freeze(
  Object.fromEntries(
    systemRegistry.tracks.map(({ id, review_profile: reviewProfile }) => [
      id,
      reviewProfile,
    ]),
  ),
);

export const reviewDimensions = Object.freeze(
  systemRegistry.review_dimensions.map(({ id }) => id),
);
