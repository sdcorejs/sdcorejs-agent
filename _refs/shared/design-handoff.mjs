import { createHash } from 'node:crypto';
import { createVisualSelection } from '../design/visual-library/selection.mjs';
import {
  CANONICAL_DESIGN_HANDOFF_PREFIX,
  CANONICAL_DESIGN_PNG_EXPORT_PREFIX,
  CANONICAL_DESIGN_REFERENCE_PREFIX,
  CANONICAL_DESIGN_WIREFRAME_PREFIX,
  DESIGN_ARTIFACT_ROOT,
  DESIGN_LEDGER_ROOT,
  isLegacyDesignArtifactPath,
  DESIGN_ASSET_CATEGORIES,
  DESIGN_DOCUMENT_CATEGORIES,
  DESIGN_LOCAL_ONLY_DIRECTORIES,
  LEGACY_DESIGN_ARTIFACT_ROOT,
  planLegacyArtifactMigration,
  requireFileInventory,
  resolveArtifactReadSource,
  resolveDesignArtifactPaths,
  validateCanonicalArtifactMetadataPath,
} from './artifact-paths.mjs';
import { verifyApprovedArtifact, verifyApprovedArtifactGraph } from './approved-artifact.mjs';
import { resolveArtifactOwner } from './repository-contract.mjs';
import { systemRegistry } from './system-registry.mjs';

const GIT_REVISION = /^[a-f0-9]{40}$/u;
const HASH_IDENTITY = /^sha256:v1:[a-f0-9]{64}$/u;
const CONTENT_HASH = /^[a-f0-9]{64}$/u;
const SAFE_FEATURE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const WRITE_STATUSES = new Set(['draft', 'reviewed', 'approved', 'partial']);
const EXPERIENCE_SCOPES = new Set([
  'module',
  'portal-shell',
  'portal-composition',
  'cross-module',
]);

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonicalize(value[key])]),
    );
  }
  return typeof value === 'string'
    ? value.replace(/\r\n?/gu, '\n').normalize('NFC')
    : value;
}

function stableJson(value) {
  return JSON.stringify(canonicalize(value));
}

function contentHash(value) {
  return `sha256:v1:${createHash('sha256').update(stableJson(value), 'utf8').digest('hex')}`;
}

function calculateArtifactHash(handoff) {
  const payload = structuredClone(handoff);
  delete payload.metadata?.artifact_hash;
  return contentHash(payload);
}

/** Present this exact target before asking the user to approve a reviewed candidate. */
export function getDesignApprovalTarget(input) {
  const candidate = structuredClone(input);
  const metadata = candidate.metadata;
  delete metadata.artifact_hash;
  delete metadata.approval_hash;
  delete metadata.approval_ref;
  metadata.track = systemRegistry.aliases[metadata.track] ?? metadata.track;
  candidate.status = 'approved';
  if (Object.hasOwn(metadata, 'status')) metadata.status = candidate.status;
  const kind = 'design-handoff-approval';
  return {
    kind,
    owner_repository_id: metadata.owner_repository_id,
    artifact_id: metadata.artifact_id,
    source_revision: metadata.source_revision,
    candidate_hash: contentHash({ kind, candidate }),
  };
}

function hasText(value) {
  return typeof value === 'string' && value.trim() !== '';
}

function canonicalMember(path, category) {
  const member = validateCanonicalArtifactMetadataPath(path, { track: 'design', category });
  return member.ok && member.path === path ? member : null;
}

function matchesEditablePath(source, feature) {
  const member = canonicalMember(source?.path, 'wireframe');
  return !!member && member.feature === feature && (['figma', 'figjam'].includes(source.format) ||
    (['html', 'svg'].includes(source.format) && source.path.endsWith('.' + source.format)));
}

/** Read the current bounded owner inventory before presenting a candidate, and again before claiming approval. */
export function buildDesignContentManifest(handoff, { readDesignBundle } = {}) {
  const metadata = handoff?.metadata;
  const spec = canonicalMember(metadata?.repository_relative_path, 'spec');
  const source = handoff?.editable_source;
  if (!spec || !hasText(metadata.owner_repository_id) || !GIT_REVISION.test(metadata.source_revision ?? '') ||
      source?.status !== 'available' || !matchesEditablePath(source, spec.feature) || typeof readDesignBundle !== 'function') {
    throw new Error('A canonical Design spec, editable source and trusted owner reader are required.');
  }
  const paths = resolveDesignArtifactPaths(spec.feature);
  const snapshot = readDesignBundle({
    owner_repository_id: metadata.owner_repository_id, source_revision: metadata.source_revision,
    feature: spec.feature, document_paths: paths.document_paths, wireframe_directory: paths.wireframe_directory,
  });
  if (snapshot?.owner_repository_id !== metadata.owner_repository_id || snapshot.source_revision !== metadata.source_revision ||
      !Array.isArray(snapshot.files)) throw new Error('The current owner bundle is unavailable or stale.');
  const hashes = new Map();
  for (const file of snapshot.files) {
    const member = canonicalMember(file?.path);
    if (!member || member.feature !== spec.feature || !['spec', 'flow', 'decisions', 'wireframe'].includes(member.category) ||
        hashes.has(file.path)) throw new Error('Unexpected or duplicate Design source in the owner inventory.');
    const sha256 = file.bytes instanceof Uint8Array ? createHash('sha256').update(file.bytes).digest('hex') : file.sha256;
    if (!CONTENT_HASH.test(sha256 ?? '') || (file.sha256 !== undefined && file.sha256 !== sha256)) {
      throw new Error('The current source bytes or independently verified digest are missing or inconsistent.');
    }
    hashes.set(file.path, sha256);
  }
  if (!hashes.has(spec.path) || !hashes.has(source.path)) throw new Error('The current written spec or editable source is missing.');
  let editableHash = hashes.get(source.path);
  if (['figma', 'figjam'].includes(source.format)) {
    const native = snapshot.editable_surface;
    if (!hasText(source.surface_ref) || native?.surface_ref !== source.surface_ref || native.format !== source.format ||
        !CONTENT_HASH.test(native.sha256 ?? '')) throw new Error('The exact native editable surface is unverified.');
    editableHash = native.sha256;
  }
  if (source.artifact_hash !== 'sha256:v1:' + editableHash) throw new Error('The current editable source has changed.');
  return [...hashes.keys()].sort().map(path => ({ path, sha256: hashes.get(path) }));
}

function requiredString(value, field, errors) {
  if (!hasText(value)) {
    errors.push({ code: 'MISSING_DESIGN_FIELD', field });
    return false;
  }
  return true;
}

function isRelativePath(value) {
  return (
    typeof value === 'string' &&
    value !== '' &&
    !value.startsWith('/') &&
    !value.startsWith('\\') &&
    !/^[A-Za-z]:[\\/]/u.test(value) &&
    !value.split(/[\\/]/u).includes('..')
  );
}

function validateReference(reference, field, errors, {
  artifact = false,
  approval = false,
} = {}) {
  if (!reference || typeof reference !== 'object') {
    errors.push({ code: 'INVALID_DESIGN_REFERENCE', field });
    return;
  }
  requiredString(reference.repository_id, `${field}.repository_id`, errors);
  if (artifact) {
    requiredString(reference.artifact_id, `${field}.artifact_id`, errors);
  } else if (!isRelativePath(reference.path)) {
    errors.push({ code: 'INVALID_DESIGN_REFERENCE_PATH', field: `${field}.path` });
  }
  if (!GIT_REVISION.test(reference.revision ?? '')) {
    errors.push({ code: 'INVALID_DESIGN_REFERENCE_REVISION', field });
  }
  if (approval && !HASH_IDENTITY.test(reference.approval_hash ?? '')) {
    errors.push({ code: 'INVALID_DESIGN_APPROVAL_HASH', field });
  }
}

/**
 * Root-level `design/**` is a read-only compatibility input. New or updated
 * Design metadata must always name a canonical `.sdcorejs/design/**` path.
 */
function rejectLegacyDesignPath(value, field, errors) {
  if (!isLegacyDesignArtifactPath(value)) return false;
  errors.push({ code: 'LEGACY_DESIGN_ARTIFACT_PATH', field, path: value });
  return true;
}

function validateMetadata(metadata, errors, historical) {
  if (!metadata || typeof metadata !== 'object') {
    errors.push({ code: 'MISSING_DESIGN_METADATA' });
    return;
  }
  if (metadata.schema_version !== 1) {
    errors.push({ code: 'UNSUPPORTED_DESIGN_SCHEMA' });
  }
  for (const field of [
    'artifact_id',
    'artifact_kind',
    'contract_id',
    'requirement_id',
    'change_ref',
    'track',
    'stack_profile',
    'experience_scope',
    'owner_repository_id',
    'owner_repository_role',
    'ownership_scope',
    'repository_relative_path',
    'source_revision',
  ]) {
    requiredString(metadata[field], field, errors);
  }
  if (metadata.artifact_kind !== 'design-handoff') {
    errors.push({ code: 'INVALID_DESIGN_ARTIFACT_KIND' });
  }
  const track = systemRegistry.aliases[metadata.track] ?? metadata.track;
  if (!systemRegistry.tracks.some(({ id }) => id === track)) {
    errors.push({ code: 'UNKNOWN_DESIGN_TRACK' });
  }
  if (!systemRegistry.stack_profiles.some(({ id }) => id === metadata.stack_profile)) {
    errors.push({ code: 'UNKNOWN_DESIGN_STACK_PROFILE' });
  }
  if (!systemRegistry.repository_roles.includes(metadata.owner_repository_role)) {
    errors.push({ code: 'UNKNOWN_DESIGN_REPOSITORY_ROLE' });
  }
  if (!systemRegistry.ownership_scopes.includes(metadata.ownership_scope)) {
    errors.push({ code: 'UNKNOWN_DESIGN_OWNERSHIP_SCOPE' });
  }
  if (!EXPERIENCE_SCOPES.has(metadata.experience_scope)) {
    errors.push({ code: 'UNKNOWN_DESIGN_EXPERIENCE_SCOPE' });
  }
  if (
    !isRelativePath(metadata.repository_relative_path) ||
    !metadata.repository_relative_path.startsWith(CANONICAL_DESIGN_HANDOFF_PREFIX) ||
    !metadata.repository_relative_path.endsWith('.md') ||
    (!historical && !canonicalMember(metadata.repository_relative_path, 'spec'))
  ) {
    errors.push({
      code: 'INVALID_DESIGN_HANDOFF_PATH',
      path: metadata.repository_relative_path,
    });
    rejectLegacyDesignPath(
      metadata.repository_relative_path,
      'repository_relative_path',
      errors,
    );
  }
  if (!GIT_REVISION.test(metadata.source_revision ?? '')) {
    errors.push({ code: 'INVALID_DESIGN_SOURCE_REVISION' });
  }
  if (metadata.experience_scope === 'module') {
    requiredString(metadata.owner_module_id, 'owner_module_id', errors);
    if (
      metadata.owner_repository_role !== 'module' ||
      metadata.ownership_scope !== 'module'
    ) {
      errors.push({ code: 'MODULE_DESIGN_OWNER_MISMATCH' });
    }
  } else {
    if (
      metadata.owner_repository_role !== 'portal' ||
      metadata.owner_module_id !== null
    ) {
      errors.push({ code: 'PORTAL_DESIGN_OWNER_MISMATCH' });
    }
    const expectedScope =
      metadata.experience_scope === 'cross-module'
        ? 'cross-repository-aggregate'
        : 'portal-composition';
    if (metadata.ownership_scope !== expectedScope) {
      errors.push({ code: 'PORTAL_DESIGN_SCOPE_MISMATCH' });
    }
  }
  if (!Array.isArray(metadata.parent_references)) {
    errors.push({ code: 'INVALID_DESIGN_PARENT_REFERENCES' });
  } else {
    const parentKinds = new Set();
    for (const [index, reference] of metadata.parent_references.entries()) {
      validateReference(
        reference,
        `parent_references[${index}]`,
        errors,
        { artifact: true, approval: true },
      );
      if (!systemRegistry.artifact_kinds.includes(reference?.artifact_kind)) {
        errors.push({ code: 'UNKNOWN_DESIGN_PARENT_KIND' });
      }
      parentKinds.add(reference?.artifact_kind);
    }
    if (!parentKinds.has('spec') || !parentKinds.has('plan')) {
      errors.push({ code: 'MISSING_APPROVED_SPEC_OR_PLAN' });
    }
  }
  if (
    metadata.supersedes !== null &&
    (typeof metadata.supersedes !== 'string' || metadata.supersedes.trim() === '')
  ) {
    errors.push({ code: 'INVALID_DESIGN_SUPERSEDES' });
  }
  if (
    metadata.approval_hash !== null &&
    metadata.approval_hash !== undefined &&
    !HASH_IDENTITY.test(metadata.approval_hash)
  ) {
    errors.push({ code: 'INVALID_DESIGN_APPROVAL_HASH' });
  }
}

function validateEditableSource(handoff, errors, historical) {
  const source = handoff.editable_source;
  if (!source || typeof source !== 'object') {
    errors.push({ code: 'MISSING_EDITABLE_SOURCE' });
    return;
  }
  if (source.status === 'unavailable') {
    requiredString(source.limitation, 'editable_source.limitation', errors);
    if (handoff.status !== 'partial') errors.push({ code: 'EDITABLE_SOURCE_UNAVAILABLE' });
    return;
  }
  if (source.status !== 'available') {
    errors.push({ code: 'INVALID_EDITABLE_SOURCE_STATUS' });
    return;
  }
  if (
    !isRelativePath(source.path) ||
    !source.path.startsWith(CANONICAL_DESIGN_WIREFRAME_PREFIX) ||
    (!historical && !matchesEditablePath(source, canonicalMember(handoff.metadata?.repository_relative_path, 'spec')?.feature))
  ) {
    errors.push({ code: 'INVALID_EDITABLE_SOURCE_PATH', path: source.path });
    rejectLegacyDesignPath(source.path, 'editable_source.path', errors);
  }
  if (!['html', 'svg', 'figma', 'figjam'].includes(source.format)) {
    errors.push({ code: 'INVALID_EDITABLE_SOURCE_FORMAT' });
  }
  if (!HASH_IDENTITY.test(source.artifact_hash ?? '')) {
    errors.push({ code: 'INVALID_EDITABLE_SOURCE_HASH' });
  }
}

function validateVisuals(handoff, errors, historical) {
  const validScreenshotId = historical ? value => typeof value === 'string' : hasText;
  if (!Array.isArray(handoff.static_exports)) {
    errors.push({ code: 'INVALID_STATIC_EXPORTS' });
  } else {
    for (const [index, output] of handoff.static_exports.entries()) {
      if (
        !isRelativePath(output?.path) ||
        !output.path.startsWith(CANONICAL_DESIGN_PNG_EXPORT_PREFIX) ||
        (!historical && !canonicalMember(output.path, 'png_export')) ||
        !['generated-mockup', 'illustration'].includes(output.classification) ||
        !CONTENT_HASH.test(output.sha256 ?? '') ||
        !HASH_IDENTITY.test(output.source_editable_artifact_hash ?? '')
      ) {
        errors.push({ code: 'INVALID_STATIC_DESIGN_PROVENANCE', index });
        rejectLegacyDesignPath(output?.path, `static_exports[${index}].path`, errors);
      }
      if (
        handoff.editable_source?.status === 'available' &&
        output?.source_editable_artifact_hash !==
          handoff.editable_source.artifact_hash
      ) {
        errors.push({ code: 'STATIC_EXPORT_EDITABLE_SOURCE_MISMATCH', index });
      }
    }
  }
  if (!Array.isArray(handoff.product_screenshots)) {
    errors.push({ code: 'INVALID_PRODUCT_SCREENSHOTS' });
  } else {
    for (const [index, screenshot] of handoff.product_screenshots.entries()) {
      if (
        !isRelativePath(screenshot?.path) ||
        !screenshot.path.startsWith(CANONICAL_DESIGN_REFERENCE_PREFIX) ||
        (!historical && !canonicalMember(screenshot.path, 'reference')) ||
        screenshot.classification !== 'real-product-screenshot' ||
        !validScreenshotId(screenshot.repository_id) ||
        !GIT_REVISION.test(screenshot.source_revision ?? '') ||
        !GIT_REVISION.test(screenshot.app_revision ?? '') ||
        !validScreenshotId(screenshot.evidence_id) ||
        Number.isNaN(Date.parse(screenshot.captured_at ?? '')) ||
        !CONTENT_HASH.test(screenshot.sha256 ?? '')
      ) {
        errors.push({ code: 'INVALID_PRODUCT_SCREENSHOT_PROVENANCE', index });
        rejectLegacyDesignPath(
          screenshot?.path,
          `product_screenshots[${index}].path`,
          errors,
        );
      }
    }
  }
}

function validateResponsiveAndComponents(handoff, errors) {
  if (
    handoff.responsive?.desktop !== true ||
    handoff.responsive?.tablet !== true ||
    handoff.responsive?.mobile !== true ||
    typeof handoff.responsive?.notes !== 'string' ||
    handoff.responsive.notes.trim() === ''
  ) {
    errors.push({ code: 'INCOMPLETE_RESPONSIVE_DESIGN' });
  }
  if (!Array.isArray(handoff.component_mapping)) {
    errors.push({ code: 'INVALID_COMPONENT_MAPPING' });
  } else {
    for (const [rowIndex, row] of handoff.component_mapping.entries()) {
      requiredString(row?.need, `component_mapping[${rowIndex}].need`, errors);
      requiredString(
        row?.component,
        `component_mapping[${rowIndex}].component`,
        errors,
      );
      if (!['confirmed', 'candidate', 'unknown', 'new'].includes(row?.status)) {
        errors.push({ code: 'INVALID_COMPONENT_MAPPING_STATUS', row: rowIndex });
      }
      if (!Array.isArray(row?.evidence_refs)) {
        errors.push({ code: 'INVALID_COMPONENT_EVIDENCE', row: rowIndex });
      } else {
        row.evidence_refs.forEach((reference, index) =>
          validateReference(
            reference,
            `component_mapping[${rowIndex}].evidence_refs[${index}]`,
            errors,
          ));
        if (row.status === 'confirmed' && row.evidence_refs.length === 0) {
          errors.push({
            code: 'CONFIRMED_COMPONENT_WITHOUT_EVIDENCE',
            row: rowIndex,
          });
        }
      }
    }
  }
  if (handoff.design_system_reuse?.inspected !== true) {
    errors.push({ code: 'DESIGN_SYSTEM_NOT_INSPECTED' });
  }
  if (!Array.isArray(handoff.design_system_reuse?.evidence_refs)) {
    errors.push({ code: 'INVALID_DESIGN_SYSTEM_EVIDENCE' });
  } else {
    handoff.design_system_reuse.evidence_refs.forEach((reference, index) =>
      validateReference(
        reference,
        `design_system_reuse.evidence_refs[${index}]`,
        errors,
      ));
  }
}

function validateCrossRepositoryReferences(
  handoff,
  { repository_revisions: repositoryRevisions, resolveModuleHandoff },
  errors,
  historical,
) {
  if (!Array.isArray(handoff.cross_repository_references)) {
    errors.push({ code: 'INVALID_CROSS_REPOSITORY_DESIGN_REFERENCES' });
    return;
  }
  const identities = new Set();
  const modules = new Set();
  const repositories = new Set();
  for (const [index, reference] of handoff.cross_repository_references.entries()) {
    validateReference(
      reference,
      `cross_repository_references[${index}]`,
      errors,
      { artifact: true },
    );
    if (
      reference?.artifact_kind !== 'design-handoff' ||
      !isRelativePath(reference.repository_relative_path) ||
      !reference.repository_relative_path.startsWith(CANONICAL_DESIGN_HANDOFF_PREFIX) ||
      (!historical && (!hasText(reference.module_id) || reference.repository_id === handoff.metadata?.owner_repository_id ||
        !canonicalMember(reference.repository_relative_path, 'spec'))) ||
      !HASH_IDENTITY.test(reference.artifact_hash ?? '') ||
      reference.editable !== false
    ) {
      errors.push({ code: 'INVALID_CROSS_REPOSITORY_DESIGN_REFERENCE', index });
      rejectLegacyDesignPath(
        reference?.repository_relative_path,
        `cross_repository_references[${index}].repository_relative_path`,
        errors,
      );
    }
    const identity = `${reference?.repository_id}\0${reference?.artifact_id}`;
    if (identities.has(identity)) {
      errors.push({ code: 'DUPLICATE_EDITABLE_DESIGN_SOURCE', identity });
    }
    identities.add(identity);
    modules.add(reference?.module_id);
    repositories.add(reference?.repository_id);
    if (!historical && handoff.status === 'approved' && reference) {
      try {
        if (!Object.hasOwn(repositoryRevisions ?? {}, reference.repository_id) ||
            repositoryRevisions[reference.repository_id] !== reference.revision || typeof resolveModuleHandoff !== 'function' ||
            !canonicalMember(reference.repository_relative_path, 'spec')) throw new Error('Current module pin is unavailable.');
        const record = resolveModuleHandoff({
          repository_id: reference.repository_id, module_id: reference.module_id, artifact_id: reference.artifact_id,
          repository_relative_path: reference.repository_relative_path, revision: reference.revision,
        });
        const current = record?.metadata;
        if (!current || current.experience_scope !== 'module' || current.owner_repository_role !== 'module' ||
            current.owner_repository_id !== reference.repository_id || current.owner_module_id !== reference.module_id ||
            current.artifact_id !== reference.artifact_id || current.repository_relative_path !== reference.repository_relative_path ||
            current.source_revision !== reference.revision || current.artifact_hash !== reference.artifact_hash ||
            !readDesignHandoff(record).ok) throw new Error('Current module handoff does not match its immutable reference.');
      } catch (error) {
        errors.push({ code: 'STALE_DESIGN_REFERENCE', index, reason: error.message });
      }
    }
    if (
      repositoryRevisions?.[reference?.repository_id] &&
      repositoryRevisions[reference.repository_id] !== reference.revision
    ) {
      errors.push({
        code: 'STALE_DESIGN_REFERENCE',
        repository_id: reference.repository_id,
        artifact_id: reference.artifact_id,
      });
    }
  }
  if (
    handoff.metadata?.experience_scope === 'cross-module' &&
    (handoff.cross_repository_references.length < 2 || (!historical && (modules.size < 2 || repositories.size < 2)))
  ) {
    errors.push({ code: 'CROSS_MODULE_DESIGN_REQUIRES_MULTIPLE_SOURCES' });
  }
  if (
    handoff.metadata?.experience_scope !== 'cross-module' &&
    handoff.cross_repository_references.length > 0
  ) {
    errors.push({ code: 'UNEXPECTED_CROSS_REPOSITORY_DESIGN_REFERENCES' });
  }
}

// Only the host can supply this resolver. A candidate's embedded evidence is never consulted.
function externalEvidence(ref, resolveEvidence) {
  if (!hasText(ref) || typeof resolveEvidence !== 'function') return null;
  try {
    const record = resolveEvidence(ref);
    return record?.evidence_ref === ref ? record : null;
  } catch {
    return null;
  }
}

function validateInspection(handoff, { agreed_visual_scope: scope, resolveEvidence }, errors) {
  const { visual_inspection: inspection, metadata } = handoff;
  if (inspection === undefined && handoff.status === 'draft') return;
  const observed = inspection?.targets ?? [];
  const partial = inspection?.status === 'unverified' && ['draft', 'partial'].includes(handoff.status)
    && hasText(inspection.limitation);
  if (partial && Array.isArray(observed) && observed.length === 0) return;

  const fail = details => errors.push({ code: 'DESIGN_VISUAL_INSPECTION_REQUIRED', ...details });
  if (!metadata || !hasText(scope?.evidence_ref) || inspection?.scope_ref !== scope.evidence_ref ||
      scope.owner_repository_id !== metadata.owner_repository_id || scope.artifact_id !== metadata.artifact_id ||
      scope.source_revision !== metadata.source_revision || !Array.isArray(scope.targets) ||
      !Array.isArray(metadata.parent_references) || !metadata.parent_references.some(ref =>
        ref?.artifact_kind === 'plan' && ref.approval_hash === scope.plan_hash)) {
    fail({ reason: 'Current host-owned visual scope is missing or does not match this handoff.' });
    return;
  }
  if (inspection.status === 'not-applicable') {
    if (scope.material !== false || scope.targets.length || !hasText(scope.rationale) ||
        !Array.isArray(observed) || observed.length || scope.candidate_hash !== getDesignApprovalTarget(handoff).candidate_hash) {
      fail({ reason: 'A nonvisual change requires a grounded host scope for this exact candidate.' });
    }
    return;
  }
  if (scope.material !== true || !scope.targets.length || !Array.isArray(observed) ||
      (!partial && inspection.status !== 'inspected')) {
    fail({ reason: 'A material visual handoff requires the agreed comparison targets.' });
    return;
  }
  const remaining = new Map();
  for (const target of scope.targets) {
    if (!hasText(target?.id) || remaining.has(target.id) || !hasText(target.viewport) || !hasText(target.state)) {
      fail({ reason: 'The agreed visual scope has a missing or duplicate target.' });
      return;
    }
    remaining.set(target.id, target);
  }
  for (const [index, target] of observed.entries()) {
    const agreed = remaining.get(target?.id);
    const witness = externalEvidence(target?.evidence_ref, resolveEvidence);
    if (!agreed || agreed.viewport !== target.viewport || agreed.state !== target.state ||
        witness?.kind !== 'design-source-inspection' || witness.target_id !== agreed.id ||
        !['editable-preview', 'rendered-preview'].includes(witness.method) ||
        handoff.editable_source?.status !== 'available' ||
        witness.owner_repository_id !== metadata.owner_repository_id || witness.source_revision !== metadata.source_revision ||
        witness.source_path !== handoff.editable_source.path || witness.source_hash !== handoff.editable_source.artifact_hash ||
        witness.viewport !== agreed.viewport || witness.state !== agreed.state || !hasText(witness.observation)) {
      fail({ index, target_id: target?.id });
      continue;
    }
    remaining.delete(agreed.id);
  }
  if (!partial && remaining.size) fail({ missing_target_ids: [...remaining.keys()] });
}

function verifiedParent(ref, parents) {
  const matches = parents.filter(parent => parent?.metadata?.owner_repository_id === ref?.repository_id &&
    parent?.metadata?.artifact_id === ref?.artifact_id);
  if (matches.length !== 1) throw new Error('An approved parent is missing or ambiguous.');
  const { metadata, approval_hash } = verifyApprovedArtifact(matches[0]);
  if (metadata.artifact_kind !== ref.artifact_kind || metadata.source_revision !== ref.revision ||
      approval_hash !== ref.approval_hash) throw new Error('The approved parent identity is stale.');
  return matches[0];
}

function validateParentSnapshots(metadata, parents, errors) {
  if (!Array.isArray(metadata.parent_references)) return; // Reported by the structural validator.
  try {
    if (!Array.isArray(parents)) throw new Error('The approved parent snapshots are unavailable.');
    const declared = metadata.parent_references.map(ref => verifiedParent(ref, parents));
    const specs = declared.filter(parent => parent.metadata.artifact_kind === 'spec');
    const coveredSpecs = new Set();
    for (const plan of declared.filter(parent => parent.metadata.artifact_kind === 'plan')) {
      let child = plan;
      const planRefs = plan.metadata.parent_references;
      if (plan.metadata.contract_id !== metadata.contract_id || planRefs.length !== 1) {
        throw new Error('The approved plan must belong to this contract and identify its immutable parent.');
      }
      if (planRefs[0].artifact_kind === 'architecture') {
        child = verifiedParent(planRefs[0], parents);
        verifyApprovedArtifactGraph(plan, [child]);
        if (child.metadata.contract_id !== metadata.contract_id) throw new Error('Architecture belongs to another contract.');
      }
      const specRefs = child.metadata.parent_references;
      if (specRefs.length !== 1 || specRefs[0].artifact_kind !== 'spec') {
        throw new Error('The approved plan or its architecture must identify the approved spec.');
      }
      const spec = verifiedParent(specRefs[0], specs);
      if (spec.metadata.contract_id !== metadata.contract_id) throw new Error('The spec belongs to another contract.');
      verifyApprovedArtifactGraph(child, [spec]);
      coveredSpecs.add(spec);
    }
    if (coveredSpecs.size !== specs.length) throw new Error('An approved spec is unrelated to the plan.');
  } catch (error) {
    errors.push({ code: 'DESIGN_PARENT_UNVERIFIED', reason: error.message });
  }
}

function validateNewClaims(handoff, options, errors) {
  const { resolveEvidence, approved_parents: parents, repository_revisions: revisions } = options;
  const { status, metadata } = handoff;
  if (!WRITE_STATUSES.has(status) || (metadata && Object.hasOwn(metadata, 'status') && metadata.status !== status)) {
    errors.push({ code: 'INVALID_DESIGN_STATUS' });
  }
  if (!HASH_IDENTITY.test(metadata?.artifact_hash ?? '')) {
    errors.push({ code: 'DESIGN_ARTIFACT_HASH_REQUIRED' });
  }
  validateInspection(handoff, options, errors);
  if (!metadata) return;
  const sourceOwner = handoff.editable_source?.repository_id;
  if (sourceOwner !== undefined && sourceOwner !== metadata.owner_repository_id) {
    errors.push({ code: 'EDITABLE_SOURCE_OWNER_MISMATCH' });
  }
  validateParentSnapshots(metadata, parents, errors);
  if (status !== 'approved') {
    if (metadata.approval_hash != null || metadata.approval_ref != null) {
      errors.push({ code: 'UNEXPECTED_DESIGN_APPROVAL' });
    }
    return;
  }
  if (revisions && (!Object.hasOwn(revisions, metadata.owner_repository_id) ||
      revisions[metadata.owner_repository_id] !== metadata.source_revision)) {
    errors.push({ code: 'STALE_DESIGN_SOURCE_REVISION' });
  }
  try {
    const current = buildDesignContentManifest(handoff, options);
    if (stableJson(current) !== stableJson(handoff.content_manifest)) throw new Error('The approved bundle manifest is stale or incomplete.');
  } catch (error) {
    errors.push({ code: 'DESIGN_CONTENT_UNVERIFIED', reason: error.message });
  }
  const decision = externalEvidence(metadata.approval_ref, resolveEvidence);
  const target = getDesignApprovalTarget(handoff);
  if (decision?.actor_role !== 'user' || decision.decision !== 'approved' ||
      (Object.hasOwn(decision, 'actor_id') && !hasText(decision.actor_id)) ||
      metadata.approval_hash !== target.candidate_hash ||
      !Object.entries(target).every(([field, value]) => decision[field] === value)) {
    errors.push({ code: 'DESIGN_USER_APPROVAL_REQUIRED' });
  }
}

function inspectHandoff(input, options, historical) {
  const handoff = structuredClone(input ?? {});
  const errors = [];
  if (handoff.visual_selection !== undefined) {
    try {
      const evidence = handoff.visual_selection;
      if (!evidence || Object.keys(evidence).some(key => !['screen', 'response', 'result'].includes(key))) throw new Error('Invalid selection evidence');
      const expected = createVisualSelection({ screen: evidence.screen, response: evidence.response });
      if (stableJson(expected) !== stableJson(evidence.result)) throw new Error('Selection result differs from the current screen');
      if (expected.options.length !== 1 || handoff.editable_source?.status !== 'available' || handoff.editable_source?.format !== 'html' || handoff.editable_source?.artifact_hash !== `sha256:v1:${expected.options[0].editable_preview_sha256}`) {
        errors.push({ code: 'VISUAL_SELECTION_SOURCE_MISMATCH', reason: 'The final handoff must identify the exact single selected editable HTML artifact.' });
      }
    } catch (error) {
      errors.push({ code: 'INVALID_VISUAL_SELECTION', reason: error.message });
    }
  }
  validateMetadata(handoff.metadata, errors, historical);
  validateEditableSource(handoff, errors, historical);
  validateVisuals(handoff, errors, historical);
  validateResponsiveAndComponents(handoff, errors);
  validateCrossRepositoryReferences(handoff, options, errors, historical);
  if (
    !Array.isArray(handoff.production_code_paths) ||
    handoff.production_code_paths.length > 0
  ) {
    errors.push({ code: 'PRODUCTION_CODE_AUTHORITY_FORBIDDEN' });
  }
  if (
    handoff.metadata?.artifact_hash &&
    handoff.metadata.artifact_hash !== calculateArtifactHash(input)
  ) {
    errors.push({ code: 'DESIGN_ARTIFACT_HASH_MISMATCH' });
  }
  if (!historical) validateNewClaims(handoff, options, errors);
  const ok = errors.length === 0;
  const approved = !historical && ok && handoff.status === 'approved';
  return {
    ok, handoff, errors,
    verification: approved ? 'approved' : 'unverified',
    completion_authorized: approved,
  };
}

/** Read an existing v1 record, including pre-approval statuses and absent integrity hashes. */
export function readDesignHandoff(input, options = {}) {
  return inspectHandoff(input, options, true);
}

/** Validate a sealed record for a new write or claim with current evidence from the host. */
export function validateDesignHandoff(input, options = {}) {
  return inspectHandoff(input, options, false);
}

export function createDesignHandoff(input, options = {}) {
  const handoff = structuredClone(input ?? {});
  if (handoff.metadata && typeof handoff.metadata === 'object') {
    handoff.metadata.track = systemRegistry.aliases[handoff.metadata.track] ?? handoff.metadata.track;
    handoff.metadata.artifact_hash = calculateArtifactHash(handoff);
  }
  const validation = validateDesignHandoff(handoff, options);
  if (!validation.ok) {
    const message = validation.errors
      .map(({ code }) => {
        if (code === 'PRODUCTION_CODE_AUTHORITY_FORBIDDEN') {
          return 'production code authority is forbidden';
        }
        if (code === 'MISSING_APPROVED_SPEC_OR_PLAN') {
          return 'design handoff requires approved spec and plan parents';
        }
        return code;
      })
      .join(', ');
    throw new Error(`invalid design handoff: ${message}`);
  }
  return canonicalize(validation.handoff);
}

export function resolveDesignHandoffTarget({
  experience_scope: experienceScope,
  feature,
  module,
  portal,
  screens = [],
  execution_host_repository_id: executionHostRepositoryId,
} = {}) {
  if (!EXPERIENCE_SCOPES.has(experienceScope)) {
    throw new TypeError(`unsupported design experience scope: ${experienceScope}`);
  }
  if (!SAFE_FEATURE.test(feature ?? '')) {
    throw new TypeError('feature must be a lowercase kebab-case identifier');
  }
  const scope =
    experienceScope === 'module'
      ? 'module'
      : experienceScope === 'cross-module'
        ? 'cross-repository-aggregate'
        : 'portal-composition';
  const owner = resolveArtifactOwner({
    artifact_kind: 'design-handoff',
    scope,
    module,
    portal,
    execution_host_repository_id: executionHostRepositoryId,
  });
  if (
    experienceScope === 'module' &&
    (module?.available !== true || module?.writable !== true)
  ) {
    return {
      status: 'blocked',
      experience_scope: experienceScope,
      ...owner,
      repository_relative_path: null,
      ledger_relative_path: null,
      artifact_root: DESIGN_ARTIFACT_ROOT,
      ledger_root: DESIGN_LEDGER_ROOT,
      flow_path: null,
      decisions_path: null,
      wireframe_directory: null,
      png_export_directory: null,
      reference_directory: null,
      screens: [],
      legacy_read_only_root: `${LEGACY_DESIGN_ARTIFACT_ROOT}/`,
      blockers: [
        module?.available !== true
          ? `module design owner is unavailable; portal fallback is forbidden`
          : `module design owner is not writable; portal fallback is forbidden`,
      ],
    };
  }
  const bundle = resolveDesignArtifactPaths(feature, { screens });
  return {
    status: 'resolved',
    experience_scope: experienceScope,
    ...owner,
    repository_relative_path: bundle.spec_path,
    ledger_relative_path: bundle.ledger_relative_path,
    artifact_root: bundle.artifact_root,
    ledger_root: bundle.ledger_root,
    flow_path: bundle.flow_path,
    decisions_path: bundle.decisions_path,
    wireframe_directory: bundle.wireframe_directory,
    png_export_directory: bundle.png_export_directory,
    reference_directory: bundle.reference_directory,
    screens: bundle.screens,
    legacy_read_only_root: `${LEGACY_DESIGN_ARTIFACT_ROOT}/`,
    blockers: [],
  };
}

/**
 * Resolve Design read sources for one feature, preferring canonical
 * `.sdcorejs/design/**` and falling back to a legacy root-level artifact only
 * when no canonical equivalent exists. Conflicting copies block.
 */
export function resolveDesignArtifactSources({ files, feature, screens = [] } = {}) {
  requireFileInventory(files, 'design artifact source resolution');
  const bundle = resolveDesignArtifactPaths(feature, { screens });
  const candidates = [
    ...bundle.documents.map((document) => ({
      category: document.category,
      canonicalPath: document.path,
      legacyPath: document.legacy_path,
    })),
    ...bundle.screens.flatMap((screen) => [
      {
        category: 'wireframe',
        canonicalPath: screen.wireframe_html_path,
        legacyPath: screen.legacy_wireframe_html_path,
      },
      {
        category: 'wireframe',
        canonicalPath: screen.wireframe_svg_path,
        legacyPath: screen.legacy_wireframe_svg_path,
      },
      {
        category: 'png_export',
        canonicalPath: screen.png_export_path,
        legacyPath: screen.legacy_png_export_path,
      },
      {
        category: 'reference',
        canonicalPath: screen.reference_path,
        legacyPath: screen.legacy_reference_path,
      },
    ]),
  ];
  const sources = candidates.map((candidate) => ({
    category: candidate.category,
    ...resolveArtifactReadSource({
      files,
      canonicalPath: candidate.canonicalPath,
      legacyPath: candidate.legacyPath,
    }),
  }));
  const blockers = sources.flatMap((source) => source.blockers);
  return {
    status: blockers.length > 0 ? 'blocked' : 'resolved',
    feature: bundle.feature,
    spec_path: bundle.spec_path,
    ledger_relative_path: bundle.ledger_relative_path,
    sources,
    legacy_fallback_paths: sources
      .filter((source) => source.status === 'legacy-fallback')
      .map((source) => source.readPath),
    blockers,
  };
}

/**
 * Plan the canonical migration for one Design feature bundle. Only the requested
 * feature moves; unrelated historical artifacts are never rewritten.
 */
export function planDesignArtifactMigration({ files, feature, screens = [] } = {}) {
  return planLegacyArtifactMigration({ files, track: 'design', feature, screens });
}

/**
 * Build the `artifact_context.required_with_change` closure entries for a Design
 * run. Specs, flows, decision logs, editable wireframes, durable exports,
 * approved screenshot references, and the ledger all participate.
 * Generated diagnostics that are not part of an approved handoff stay
 * `local_only`.
 */
export function buildDesignArtifactContext({
  feature,
  change_ref: changeRef,
  source_spec: sourceSpec = 'none',
  source_plan: sourcePlan = 'none',
  documents = ['spec', 'flow', 'decisions'],
  editable_sources: editableSources = [],
  static_exports: staticExports = [],
  product_screenshots: productScreenshots = [],
  diagnostics = [],
  ledger_written: ledgerWritten = true,
} = {}) {
  if (typeof changeRef !== 'string' || changeRef.trim() === '') {
    throw new TypeError('change_ref is required to build a design artifact context');
  }
  // A typo in `documents` used to silently drop an approved handoff document
  // from closure, so an unknown category fails loudly the way the Product side
  // already does.
  const unknownDocuments = [...documents].filter(
    (category) => !Object.hasOwn(DESIGN_DOCUMENT_CATEGORIES, category),
  );
  if (unknownDocuments.length > 0) {
    throw new TypeError(`unknown design document category: ${unknownDocuments.join(', ')}`);
  }
  const bundle = resolveDesignArtifactPaths(feature);
  const required = [];
  for (const document of bundle.documents) {
    if (!documents.includes(document.category)) continue;
    required.push({
      path: document.path,
      kind: 'design-asset',
      reason: `design ${document.category} written for this change`,
    });
  }
  // Validate through the shared path contract rather than a prefix check, so the
  // declared extension and `<feature>/<screen>` depth are gates too.
  const addAll = (paths, category, reason) => {
    for (const candidate of paths) {
      const normalized = String(candidate ?? '').replaceAll('\\', '/');
      const result = validateCanonicalArtifactMetadataPath(normalized, {
        track: 'design',
        category,
      });
      if (!result.ok) {
        throw new TypeError(
          `design ${category} path is not a canonical ${DESIGN_ASSET_CATEGORIES[category].directory} artifact (${result.code}): ${normalized}`,
        );
      }
      required.push({ path: normalized, kind: 'design-asset', reason });
    }
  };
  addAll(editableSources, 'wireframe', 'editable wireframe source for this change');
  addAll(
    staticExports,
    'png_export',
    'durable generated export bound to the editable source hash',
  );
  addAll(
    productScreenshots,
    'reference',
    'approved real product screenshot reference with provenance',
  );
  if (ledgerWritten) {
    required.push({
      path: bundle.ledger_relative_path,
      kind: 'design-handoff',
      reason: 'design traceability ledger written for this change',
    });
  }
  // Diagnostics were unvalidated, which is the inverse hazard: it could mark a
  // durable export never-commit.
  const localOnly = diagnostics.map((candidate) => {
    const normalized = String(candidate ?? '').replaceAll('\\', '/');
    const allowed = DESIGN_LOCAL_ONLY_DIRECTORIES.some((directory) =>
      normalized.startsWith(`${DESIGN_ARTIFACT_ROOT}/${directory}/`),
    );
    if (!allowed) {
      throw new TypeError(
        `design diagnostic must live under ${DESIGN_ARTIFACT_ROOT}/{${DESIGN_LOCAL_ONLY_DIRECTORIES.join(
          ',',
        )}}/: ${normalized}`,
      );
    }
    return {
      path: normalized,
      kind: 'diagnostic',
      reason: 'generated design diagnostic outside an approved durable handoff',
    };
  });
  return {
    schema_version: 1,
    change_ref: changeRef,
    source_spec: sourceSpec,
    source_plan: sourcePlan,
    required_with_change: required,
    shared_owned: [],
    conditional: [],
    local_only: localOnly,
    unrelated_observed: [],
  };
}
