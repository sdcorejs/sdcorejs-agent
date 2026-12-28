import { uiOpportunities, validUiCapabilities } from './ui-reuse-policy.mjs';
import {
  CONSISTENCY_FINDING_KINDS,
  evaluateConventionContext,
  hasFindingEvidence,
  isConventionCandidate,
  validateConsistencyFinding,
} from './convention-contract.mjs';
import { systemRegistry } from './system-registry.mjs';
import { evaluateRiskAssessment } from './review-risk-contract.mjs';
import {
  DESIGN_REVIEW_CAPTURE_SHA256,
  DESIGN_REVIEW_DIMENSIONS,
  DESIGN_REVIEW_FINDING_STATUSES,
  DESIGN_REVIEW_STATES,
  DESIGN_REVIEW_TEXT_LIMITS,
  DESIGN_REVIEW_VIEWPORTS,
  isDesignReviewText,
  parseDesignReviewTarget,
} from './design-review.mjs';

const SEVERITIES = new Set(['Critical', 'High', 'Important', 'Medium', 'Minor', 'Low', 'Info']);
const UIUX_DIMENSIONS = Object.freeze({ functional: 'code', accessibility: 'accessibility', convention: 'consistency', aesthetic: 'code' });
const V2_EVIDENCE_KEYS = Object.freeze(['ref', 'viewport', 'state', 'capture_sha256']);
const V2_VIEWPORT_KEYS = Object.freeze(['name', 'width_px']);
const V2_STATE_KEYS = Object.freeze(['base', 'modifiers']);
const V2_SUBJECT_KEYS = Object.freeze({ repository: ['kind', 'repository_id'], external: ['kind', 'external_ref'] });
const V2_REPOSITORY_LOCATOR = /^[^\s#]+#\S+$/;
const listWithOr = (items) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} or ${items.at(-1)}`);
const V2_VIEWPORT_TEXT = listWithOr(Object.entries(DESIGN_REVIEW_VIEWPORTS).map(([name, width]) => `${name} ${width}`));

const REVIEW_DIMENSIONS = new Map(
  systemRegistry.review_dimensions.map((dimension) => [dimension.id, dimension]),
);

export function blockingReviewReason(finding) {
  if (isConventionCandidate(finding)) return null;
  const severity = String(finding?.severity).toUpperCase();
  if (['CRITICAL', 'HIGH', 'IMPORTANT'].includes(severity)) return severity;
  const gate = finding?.gate;
  return ['BLOCKER', 'REQUIRED'].includes(gate) ? gate : null;
}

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

/**
 * Finding contract v2 (architecture PC-008): checks the fields a design review
 * finding adds to a complete v1 UI/UX finding. `evaluateReviewContract` runs
 * this first for any finding that carries `finding_version`, then the durable
 * check (an external subject replaces `repository_id` with `external_ref`),
 * then the unchanged UI/UX and consistency paths. Findings without
 * `finding_version` keep the v1 path.
 *
 * Fields: `finding_version: 2`, `kind: 'uiux'`, `id`, `rubric_dimension`,
 * `target` (`block:<id>`, `region:<id>`, `selector:<css>` or
 * `frame:<id>@<x>,<y>,<w>,<h>`), `evidence` `{ref, viewport: {name, width_px},
 * state: {base, modifiers[]}, capture_sha256?}`, `verification_status`
 * (`verified`, `unverified` or `not-run`) and `subject`: either
 * `{kind: 'repository', repository_id}` with a matching top-level
 * `repository_id` and a `path#anchor` locator, or `{kind: 'external',
 * external_ref}` with `repairable: false`, no `repository_id` and the locator
 * `<external_ref>#<target>`.
 *
 * Enum fields accept strings only. `id`, `subject.repository_id` and
 * `subject.external_ref` hold at most DESIGN_REVIEW_TEXT_LIMITS.identifier
 * characters, `evidence.ref` and `locator` at most `.reference`, all without
 * control characters. An `accessibility` rubric dimension cannot carry the
 * `aesthetic` classification. Duplicate ids are checked by
 * `evaluateReviewContract`, which sees every reported finding.
 *
 * @param {unknown} item finding candidate
 * @returns {{ok: boolean, errors: string[]}}
 */
export function validateFindingV2(item) {
  const mapping = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
  // Enum lookups take strings only: an array such as ['mobile'] would otherwise
  // pass `Object.hasOwn` and property access through string coercion.
  const oneOf = (value, allowed) => typeof value === 'string' && allowed.includes(value);
  const { identifier, reference } = DESIGN_REVIEW_TEXT_LIMITS;
  if (!mapping(item)) return { ok: false, errors: ['finding must be an object'] };
  const errors = [];
  const unknownFields = (value, allowed, where) => {
    for (const key of Object.keys(value)) {
      if (!allowed.includes(key)) errors.push(`${where} has unknown field ${key}`);
    }
  };
  if (item.finding_version !== 2) errors.push('finding_version must be 2');
  if (item.kind !== 'uiux') errors.push('kind must be uiux');
  if (!isDesignReviewText(item.id, identifier)) {
    errors.push(`id must be a non-empty single-line string of at most ${identifier} characters`);
  }
  if (!oneOf(item.rubric_dimension, DESIGN_REVIEW_DIMENSIONS)) {
    errors.push(`rubric_dimension must be one of ${DESIGN_REVIEW_DIMENSIONS.join(', ')}`);
  } else if (item.rubric_dimension === 'accessibility' && mapping(item.uiux) && item.uiux.classification === 'aesthetic') {
    errors.push('an accessibility rubric_dimension cannot carry the aesthetic classification');
  }
  if (parseDesignReviewTarget(item.target) === null) {
    errors.push('target must use block:<id>, region:<id>, selector:<css> or frame:<id>@<x>,<y>,<w>,<h>');
  }

  const evidence = item.evidence;
  if (!mapping(evidence)) {
    errors.push('evidence must be an object with ref, viewport and state');
  } else {
    unknownFields(evidence, V2_EVIDENCE_KEYS, 'evidence');
    if (!isDesignReviewText(evidence.ref, reference)) {
      errors.push(`evidence.ref must be a non-empty single-line string of at most ${reference} characters`);
    }
    const viewport = evidence.viewport;
    if (mapping(viewport)) unknownFields(viewport, V2_VIEWPORT_KEYS, 'evidence.viewport');
    if (!mapping(viewport) || !oneOf(viewport.name, Object.keys(DESIGN_REVIEW_VIEWPORTS)) ||
      DESIGN_REVIEW_VIEWPORTS[viewport.name] !== viewport.width_px) {
      errors.push(`evidence.viewport must be {name, width_px}: ${V2_VIEWPORT_TEXT}`);
    }
    const state = evidence.state;
    if (!mapping(state)) {
      errors.push('evidence.state must be {base, modifiers}');
    } else {
      unknownFields(state, V2_STATE_KEYS, 'evidence.state');
      if (!oneOf(state.base, DESIGN_REVIEW_STATES.base)) {
        errors.push(`evidence.state.base must be one of ${DESIGN_REVIEW_STATES.base.join(', ')}`);
      }
      const modifiers = state.modifiers;
      if (!Array.isArray(modifiers) || !modifiers.every((modifier) => oneOf(modifier, DESIGN_REVIEW_STATES.modifiers)) ||
        new Set(modifiers).size !== modifiers.length) {
        errors.push(`evidence.state.modifiers must list unique modifier states (${DESIGN_REVIEW_STATES.modifiers.join(', ')})`);
      } else if (modifiers.length > 0 && state.base !== 'data') {
        errors.push('evidence.state modifiers apply only to the data base state');
      }
    }
    if (evidence.capture_sha256 !== undefined &&
      (typeof evidence.capture_sha256 !== 'string' || !DESIGN_REVIEW_CAPTURE_SHA256.test(evidence.capture_sha256))) {
      errors.push('evidence.capture_sha256 must be 64 lowercase hex characters');
    }
  }

  if (!oneOf(item.verification_status, DESIGN_REVIEW_FINDING_STATUSES)) {
    errors.push(`verification_status must be one of ${DESIGN_REVIEW_FINDING_STATUSES.join(', ')}`);
  }

  const subject = item.subject;
  if (!mapping(subject) || !oneOf(subject.kind, Object.keys(V2_SUBJECT_KEYS))) {
    errors.push("subject must be a repository subject {kind: 'repository', repository_id} " +
      "or an external subject {kind: 'external', external_ref}");
  } else {
    unknownFields(subject, V2_SUBJECT_KEYS[subject.kind], 'subject');
    if (typeof item.locator === 'string' && !isDesignReviewText(item.locator, reference)) {
      errors.push(`locator must be a single-line string of at most ${reference} characters without control characters`);
    }
    if (subject.kind === 'repository') {
      if (!isDesignReviewText(subject.repository_id, identifier)) {
        errors.push(`subject.repository_id must be a non-empty single-line string of at most ${identifier} characters`);
      } else if (item.repository_id !== subject.repository_id) {
        errors.push('repository_id must equal subject.repository_id');
      }
      if (typeof item.locator !== 'string' || !V2_REPOSITORY_LOCATOR.test(item.locator)) {
        errors.push('locator must be path#anchor for a repository subject');
      }
      if (item.repairable !== undefined && typeof item.repairable !== 'boolean') {
        errors.push('repairable must be a boolean when present');
      }
    } else {
      const ref = subject.external_ref;
      const refValid = isDesignReviewText(ref, identifier) && !/[\s#]/.test(ref);
      if (!refValid) {
        errors.push(`subject.external_ref must be a non-empty string of at most ${identifier} characters without whitespace or #`);
      }
      if (item.repairable !== false) errors.push('external subject is not repairable: repairable must be false');
      if (item.repository_id !== undefined && item.repository_id !== null) {
        errors.push('external subject must not carry repository_id');
      }
      if (refValid && item.locator !== `${ref}#${item.target}`) {
        errors.push('locator must be <external_ref>#<target> for an external subject');
      }
    }
  }
  return { ok: errors.length === 0, errors };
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

export function evaluateReviewContract(context) {
  const blockers = [];
  const noWrites = context?.write_actions === undefined ||
    (Array.isArray(context.write_actions) && context.write_actions.length === 0);
  context = { ...context };
  for (const field of ['dimensions', 'reported_findings', 'artifacts', 'test_evidence', 'provider_evidence']) {
    const items = context[field];
    if (items === undefined) continue;
    if (!Array.isArray(items) || items.some(item => field === 'dimensions'
      ? typeof item !== 'string' : !item || typeof item !== 'object' || Array.isArray(item))) {
      blockers.push(`review ${field} has an invalid collection or entry`);
      context[field] = [];
    }
  }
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
  if (!noWrites) {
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

  const capabilities = ['complete','applicable'].includes(consistency.scope) ? context?.ui_capabilities : undefined;
  if (capabilities !== undefined && !validUiCapabilities(capabilities)) blockers.push('invalid UI capability scope');
  const findings = [];
  let sequence = 1;
  // A v2 finding id must be unique among every reported finding; v1 findings
  // keep their unchanged rules. Counting first keeps the check order-free.
  const idCounts = new Map();
  for (const item of context?.reported_findings ?? []) {
    if (typeof item?.id === 'string') idCounts.set(item.id, (idCounts.get(item.id) ?? 0) + 1);
  }
  for (const item of context?.reported_findings ?? []) {
    // Finding contract v2 (PC-008): v2 fields first, then the durable check with
    // an external-subject exception, then the unchanged UI/UX and consistency
    // paths. A finding without `finding_version` keeps the v1 path.
    const versioned = item.finding_version !== undefined;
    if (versioned) {
      const v2 = validateFindingV2(item);
      if (idCounts.get(item.id) > 1) {
        v2.errors.push(`id ${item.id} is used by more than one reported finding`);
      }
      if (v2.errors.length > 0) {
        blockers.push(`finding ${item.id ?? sequence} does not satisfy finding contract v2: ${v2.errors.join('; ')}`);
        continue;
      }
    }
    const owner = versioned && item.subject.kind === 'external' ? item.subject.external_ref : item.repository_id;
    if (
      !SEVERITIES.has(item.severity) ||
      !hasFindingEvidence(item) ||
      !item.locator ||
      !owner ||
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
        !['source', 'design-frame', 'rendered', 'interaction'].includes(uiux.evidence_kind) ||
        !text(uiux.rule_id) || !text(uiux.verification) ||
        (['source', 'design-frame'].includes(uiux.evidence_kind) && !text(uiux.limitation))) {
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
      const consistencyValidation = validateConsistencyFinding(item, context.convention_context?.loaded_rules);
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

  const conventionContext = context?.convention_context ?? null;
  const conventionReview = conventionContext == null ? null : evaluateConventionContext(conventionContext);
  if (conventionReview) blockers.push(...conventionReview.blockers);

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
    read_only_proven: context?.mode === 'read-only' && noWrites,
    subject_track: context?.subject_track ?? null,
    review_profile: context?.review_profile ?? null,
    owner_repository_id: context?.owner_repository_id ?? null,
    execution_host_repository_id: context?.execution_host_repository_id ?? null,
    requested_dimensions: [...requestedDimensions],
    consistency_scope: consistency.scope,
    consistency_scope_reason: consistency.reason,
    ...(capabilities && { ui_opportunities: uiOpportunities(capabilities) }),
    risk_coverage: riskAssessment.coverage,
    risk_gaps: riskAssessment.gaps,
    convention_context_read_only: conventionReview?.read_only_proven ?? null,
    findings: findings.map((item) => ({ ...item, blocking: blockingReviewReason(item) !== null })),
    blockers,
  };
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
