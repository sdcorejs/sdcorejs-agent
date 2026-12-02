import { createHash } from 'node:crypto';
import {
  CANONICAL_PRODUCT_LEDGER_PREFIX,
  PRODUCT_DOCUMENT_CATEGORIES,
  PRODUCT_DOCUMENT_ROOT,
  PRODUCT_LEDGER_ROOT,
  planLegacyArtifactMigration,
  requireFileInventory,
  resolveArtifactReadSource,
  resolveProductArtifactPaths,
  validateCanonicalArtifactMetadataPath,
} from './artifact-paths.mjs';
import { resolveArtifactOwner } from './repository-contract.mjs';
import { systemRegistry } from './system-registry.mjs';
import { parseApprovedFrontmatter, verifyApprovedArtifact } from './approved-artifact.mjs';
import { extractContextBlock } from './context-block.mjs';
import { validateDecisionCoverage } from './decision-coverage.mjs';
import { checkCompactSeed, eligibleCompactScope, readCompactPrd } from '../product/compact-seed.mjs';
export { planProductCompactExpansion } from '../product/compact-seed.mjs';

const GIT_REVISION = /^[a-f0-9]{40}$/u;
const SHA256_IDENTITY = /^sha256:v1:[a-f0-9]{64}$/u;
const SAFE_FEATURE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const ACCEPTANCE_CRITERION_ID = /^AC-(\d+)$/u;
const DELIVERY_STATUSES = new Set([
  'draft',
  'planned',
  'implemented',
  'verified',
  'partial',
  'stale',
  'blocked',
  'deferred',
  'referenced',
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

function artifactHash(ledger) {
  const payload = structuredClone(ledger);
  delete payload.metadata?.artifact_hash;
  return `sha256:v1:${createHash('sha256')
    .update(stableJson(payload), 'utf8')
    .digest('hex')}`;
}

function requiredString(value, field, errors) {
  if (typeof value !== 'string' || value.trim() === '') {
    errors.push({ code: 'MISSING_LIFECYCLE_FIELD', field });
    return false;
  }
  return true;
}

function normalizeAcceptanceCriterionId(value) {
  const match = ACCEPTANCE_CRITERION_ID.exec(value ?? '');
  if (!match || !/[1-9]/u.test(match[1])) return null;
  const digits = match[1].replace(/^0+/u, '');
  return `AC-${digits.padStart(3, '0')}`;
}

function validRelativePath(value) {
  return (
    typeof value === 'string' &&
    value !== '' &&
    !value.startsWith('/') &&
    !value.startsWith('\\') &&
    !/^[A-Za-z]:[\\/]/u.test(value) &&
    !value.split(/[\\/]/u).includes('..')
  );
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validateArtifactReference(reference, field, errors, {
  approvalHash = false,
  repositoryPath = false,
} = {}) {
  if (!isRecord(reference)) {
    errors.push({ code: 'INVALID_ARTIFACT_REFERENCE', field });
    return;
  }
  for (const key of ['repository_id']) {
    requiredString(reference[key], `${field}.${key}`, errors);
  }
  if (repositoryPath) {
    if (!validRelativePath(reference.path)) {
      errors.push({ code: 'INVALID_REPOSITORY_PATH', field: `${field}.path` });
    }
  } else {
    requiredString(reference.artifact_id, `${field}.artifact_id`, errors);
  }
  if (!GIT_REVISION.test(reference.revision ?? '')) {
    errors.push({ code: 'INVALID_SOURCE_REVISION', field: `${field}.revision` });
  }
  if (approvalHash && !SHA256_IDENTITY.test(reference.approval_hash ?? '')) {
    errors.push({ code: 'INVALID_APPROVAL_HASH', field: `${field}.approval_hash` });
  }
}

function validateMetadata(metadata, errors) {
  if (!metadata || typeof metadata !== 'object') {
    errors.push({ code: 'MISSING_LEDGER_METADATA' });
    return;
  }
  if (metadata.schema_version !== 1) {
    errors.push({ code: 'UNSUPPORTED_LEDGER_SCHEMA' });
  }
  for (const field of [
    'artifact_id',
    'artifact_kind',
    'contract_id',
    'requirement_id',
    'change_ref',
    'track',
    'stack_profile',
    'owner_repository_id',
    'owner_repository_role',
    'ownership_scope',
    'repository_relative_path',
    'source_revision',
  ]) {
    requiredString(metadata[field], field, errors);
  }
  if (metadata.artifact_kind !== 'product-ledger') {
    errors.push({ code: 'INVALID_PRODUCT_ARTIFACT_KIND' });
  }
  const track = systemRegistry.aliases[metadata.track] ?? metadata.track;
  if (!systemRegistry.tracks.some(({ id }) => id === track)) {
    errors.push({ code: 'UNKNOWN_PRODUCT_TRACK', track: metadata.track });
  } else {
    metadata.track = track;
  }
  if (!systemRegistry.stack_profiles.some(({ id }) => id === metadata.stack_profile)) {
    errors.push({
      code: 'UNKNOWN_PRODUCT_STACK_PROFILE',
      stack_profile: metadata.stack_profile,
    });
  }
  if (!systemRegistry.repository_roles.includes(metadata.owner_repository_role)) {
    errors.push({
      code: 'UNKNOWN_PRODUCT_REPOSITORY_ROLE',
      repository_role: metadata.owner_repository_role,
    });
  }
  if (!systemRegistry.ownership_scopes.includes(metadata.ownership_scope)) {
    errors.push({
      code: 'UNKNOWN_PRODUCT_OWNERSHIP_SCOPE',
      ownership_scope: metadata.ownership_scope,
    });
  }
  if (
    !validRelativePath(metadata.repository_relative_path) ||
    !metadata.repository_relative_path.startsWith(CANONICAL_PRODUCT_LEDGER_PREFIX) ||
    !metadata.repository_relative_path.endsWith('.md')
  ) {
    errors.push({
      code: 'INVALID_PRODUCT_LEDGER_PATH',
      path: metadata.repository_relative_path,
    });
  }
  validateProductDocumentPaths(metadata, errors);
  if (!GIT_REVISION.test(metadata.source_revision ?? '')) {
    errors.push({ code: 'INVALID_SOURCE_REVISION', field: 'source_revision' });
  }
  if (metadata.ownership_scope === 'module') {
    requiredString(metadata.owner_module_id, 'owner_module_id', errors);
    if (metadata.owner_repository_role !== 'module') {
      errors.push({ code: 'MODULE_LEDGER_OWNER_ROLE_MISMATCH' });
    }
  } else if (
    metadata.owner_module_id !== null &&
    metadata.owner_module_id !== undefined
  ) {
    errors.push({ code: 'NON_MODULE_LEDGER_HAS_MODULE_OWNER' });
  }
  if (!Array.isArray(metadata.parent_references)) {
    errors.push({ code: 'INVALID_PARENT_REFERENCES' });
  } else {
    const identities = new Set();
    for (const [index, reference] of metadata.parent_references.entries()) {
      validateArtifactReference(
        reference,
        `parent_references[${index}]`,
        errors,
        { approvalHash: true },
      );
      if (
        reference?.artifact_kind &&
        !systemRegistry.artifact_kinds.includes(reference.artifact_kind)
      ) {
        errors.push({
          code: 'UNKNOWN_PARENT_ARTIFACT_KIND',
          artifact_kind: reference.artifact_kind,
        });
      }
      const identity = `${reference?.repository_id}\0${reference?.artifact_id}`;
      if (identities.has(identity)) {
        errors.push({ code: 'DUPLICATE_PARENT_REFERENCE', identity });
      }
      identities.add(identity);
    }
  }
  if (
    metadata.supersedes !== null &&
    (typeof metadata.supersedes !== 'string' || metadata.supersedes.trim() === '')
  ) {
    errors.push({ code: 'INVALID_SUPERSEDES_REFERENCE' });
  }
  if (
    metadata.approval_hash !== null &&
    metadata.approval_hash !== undefined &&
    !SHA256_IDENTITY.test(metadata.approval_hash)
  ) {
    errors.push({ code: 'INVALID_APPROVAL_HASH', field: 'approval_hash' });
  }
}

/**
 * Product document paths are optional metadata, but when present they must name
 * canonical `.sdcorejs/product/**` locations. A root-level legacy path is a
 * read-only compatibility input and is never valid in new metadata.
 */
function validateProductDocumentPaths(metadata, errors) {
  for (const [category, contract] of Object.entries(PRODUCT_DOCUMENT_CATEGORIES)) {
    const field = contract.metadata_field;
    const value = metadata[field];
    if (value === null || value === undefined || value === '') continue;
    if (typeof value !== 'string') {
      errors.push({ code: 'INVALID_PRODUCT_DOCUMENT_PATH', field });
      continue;
    }
    const result = validateCanonicalArtifactMetadataPath(value, {
      track: 'product',
      category,
    });
    if (!result.ok) errors.push({ code: result.code, field, path: result.path });
  }
}

function validateSourceArtifacts(sourceArtifacts, errors) {
  if (!Array.isArray(sourceArtifacts)) {
    errors.push({ code: 'INVALID_PRODUCT_SOURCES' });
    return;
  }
  const identities = new Set();
  for (const [index, source] of sourceArtifacts.entries()) {
    validateArtifactReference(source, `source_artifacts[${index}]`, errors);
    if (source?.artifact_kind !== 'product-ledger') {
      errors.push({
        code: 'INVALID_PRODUCT_SOURCE_KIND',
        index,
      });
    }
    if (!validRelativePath(source?.repository_relative_path)) {
      errors.push({
        code: 'INVALID_REPOSITORY_PATH',
        field: `source_artifacts[${index}].repository_relative_path`,
      });
    }
    if (!SHA256_IDENTITY.test(source?.artifact_hash ?? '')) {
      errors.push({ code: 'INVALID_ARTIFACT_HASH', index });
    }
    const identity = `${source?.repository_id}\0${source?.artifact_id}`;
    if (identities.has(identity)) {
      errors.push({ code: 'DUPLICATE_PRODUCT_SOURCE', identity });
    }
    identities.add(identity);
  }
}

function normalizeTraceability(rows, repositoryRevisions, errors) {
  if (!Array.isArray(rows) || rows.length === 0) {
    errors.push({ code: 'MISSING_TRACEABILITY_ROWS' });
    return [];
  }
  const criteria = new Set();
  return rows.map((input, rowIndex) => {
    if (!isRecord(input)) {
      errors.push({ code: 'INVALID_TRACEABILITY_ROW', field: `traceability[${rowIndex}]` });
      return input;
    }
    const row = structuredClone(input);
    for (const field of ['requirement_id', 'delivery_status']) {
      requiredString(row[field], `traceability[${rowIndex}].${field}`, errors);
    }
    if (requiredString(
      row.acceptance_criterion_id,
      `traceability[${rowIndex}].acceptance_criterion_id`,
      errors,
    )) {
      const canonicalId = normalizeAcceptanceCriterionId(row.acceptance_criterion_id);
      if (canonicalId) row.acceptance_criterion_id = canonicalId;
      else {
        errors.push({
          code: 'INVALID_ACCEPTANCE_CRITERION_ID',
          acceptance_criterion_id: row.acceptance_criterion_id,
        });
      }
    }
    if (criteria.has(row.acceptance_criterion_id)) {
      errors.push({
        code: 'DUPLICATE_ACCEPTANCE_CRITERION_SOURCE',
        acceptance_criterion_id: row.acceptance_criterion_id,
      });
    }
    criteria.add(row.acceptance_criterion_id);
    validateArtifactReference(
      row.requirement_ref,
      `traceability[${rowIndex}].requirement_ref`,
      errors,
    );
    for (const field of [
      'design_refs',
      'plan_refs',
      'implementation_refs',
      'test_refs',
      'evidence_refs',
    ]) {
      if (!Array.isArray(row[field])) {
        errors.push({ code: 'INVALID_TRACEABILITY_REFERENCE_LIST', field, row: rowIndex });
        row[field] = [];
      }
    }
    for (const field of ['design_refs', 'plan_refs']) {
      row[field].forEach((reference, index) =>
        validateArtifactReference(
          reference,
          `traceability[${rowIndex}].${field}[${index}]`,
          errors,
        ));
    }
    for (const field of ['implementation_refs', 'test_refs']) {
      row[field].forEach((reference, index) =>
        validateArtifactReference(
          reference,
          `traceability[${rowIndex}].${field}[${index}]`,
          errors,
          { repositoryPath: true },
        ));
    }
    let stale = false;
    for (const [index, evidence] of row.evidence_refs.entries()) {
      validateArtifactReference(
        evidence,
        `traceability[${rowIndex}].evidence_refs[${index}]`,
        errors,
        { repositoryPath: true },
      );
      if (!isRecord(evidence)) continue;
      requiredString(
        evidence.evidence_id,
        `traceability[${rowIndex}].evidence_refs[${index}].evidence_id`,
        errors,
      );
      if (!systemRegistry.evidence_classes.includes(evidence.evidence_class)) {
        errors.push({
          code: 'UNKNOWN_EVIDENCE_CLASS',
          evidence_class: evidence.evidence_class,
        });
      }
      if (!systemRegistry.evidence_results.includes(evidence.result)) {
        errors.push({ code: 'UNKNOWN_EVIDENCE_RESULT', result: evidence.result });
      }
      const currentRevision = repositoryRevisions?.[evidence.repository_id];
      if (currentRevision && currentRevision !== evidence.revision) {
        evidence.result = 'STALE';
        stale = true;
      }
    }
    if (stale) {
      row.delivery_status = 'stale';
      errors.push({
        code: 'STALE_EVIDENCE',
        acceptance_criterion_id: row.acceptance_criterion_id,
      });
    }
    if (!DELIVERY_STATUSES.has(row.delivery_status)) {
      errors.push({
        code: 'UNKNOWN_DELIVERY_STATUS',
        delivery_status: row.delivery_status,
      });
    }
    if (
      row.delivery_status === 'verified' &&
      (
        row.test_refs.length === 0 ||
        row.evidence_refs.length === 0 ||
        row.evidence_refs.some(evidence => evidence?.result !== 'PASSED')
      )
    ) {
      errors.push({
        code: 'VERIFIED_WITHOUT_TEST_EVIDENCE',
        acceptance_criterion_id: row.acceptance_criterion_id,
      });
    }
    return row;
  });
}

export function validateProductLedger(
  input,
  { repository_revisions: repositoryRevisions = {} } = {},
) {
  const ledger = structuredClone(input ?? {});
  const hasSuppliedArtifactHash = Object.hasOwn(
    ledger.metadata ?? {},
    'artifact_hash',
  );
  const suppliedArtifactHash = ledger.metadata?.artifact_hash;
  const inputArtifactHashMatches =
    !hasSuppliedArtifactHash || suppliedArtifactHash === artifactHash(ledger);
  const errors = [];
  validateMetadata(ledger.metadata, errors);
  validateSourceArtifacts(ledger.source_artifacts, errors);
  ledger.traceability = normalizeTraceability(
    ledger.traceability,
    repositoryRevisions,
    errors,
  );
  if (
    ledger.view_kind === 'cross-module-view' &&
    ledger.editable_requirements !== false
  ) {
    errors.push({ code: 'CROSS_MODULE_EDITABLE_REQUIREMENTS_FORBIDDEN' });
  }
  if (!inputArtifactHashMatches) {
    errors.push({ code: 'ARTIFACT_HASH_MISMATCH' });
  } else if (hasSuppliedArtifactHash) {
    ledger.metadata.artifact_hash = artifactHash(ledger);
  }
  return {
    ok: errors.length === 0,
    metadata: ledger.metadata,
    traceability: ledger.traceability,
    source_artifacts: ledger.source_artifacts,
    errors,
    ledger,
  };
}

function approvedTicketCriteria(artifact, metadata, parseYaml) {
  const { metadata: spec, approval_hash } = verifyApprovedArtifact(artifact);
  const pinned = metadata.parent_references.some(ref => ref.artifact_kind === 'spec' &&
    ref.repository_id === spec.owner_repository_id && ref.artifact_id === spec.artifact_id &&
    ref.revision === spec.source_revision && ref.approval_hash === approval_hash);
  if (!pinned || spec.artifact_kind !== 'spec' || spec.contract_id !== metadata.contract_id ||
      spec.repository_relative_path !== metadata.source_spec || (spec.status !== undefined && spec.status !== 'approved')) {
    throw new Error('The approved Spec does not match the ledger contract, source and parent pin.');
  }
  let coverage = spec.decision_coverage;
  const block = extractContextBlock(artifact.body, 'spec_context');
  if (block.ok) {
    const context = parseYaml(block.block.raw).spec_context;
    const identities = { source: 'sdcorejs-spec', contract_id: spec.contract_id, owner_repository_id: spec.owner_repository_id };
    const conflictingIdentity = Object.entries(identities).some(([key, value]) => Object.hasOwn(context, key) && context[key] !== value);
    const conflictingCoverage = coverage && ['schema_version', 'revision', 'records', 'history'].some(key =>
      stableJson(coverage[key]) !== stableJson(context.decision_coverage?.[key]));
    if (conflictingIdentity || conflictingCoverage ||
        (context.approved_spec_path && context.approved_spec_path !== spec.repository_relative_path) ||
        (context.approved_spec_hash && context.approved_spec_hash !== approval_hash)) {
      throw new Error('The signed Spec context and protected metadata disagree.');
    }
    coverage = context.decision_coverage;
  } else if (block.code !== 'CONTEXT_BLOCK_MISSING') {
    throw new Error('The approved Spec has ambiguous context.');
  }
  const result = validateDecisionCoverage(coverage, { stage: 'spec' });
  if (!result.valid) return new Map();
  const requirements = new Set(result.records.filter(record => record.type === 'requirement' && record.status === 'active' &&
    record.owner_repository_id === metadata.owner_repository_id &&
    (record.owner_module_id === null || record.owner_module_id === metadata.owner_module_id)).map(record => record.id));
  return new Map(result.records.filter(record => record.type === 'acceptance-criterion' && record.verification_kind !== 'deferred')
    .map(record => [record.id, record.requirement_refs.filter(id => requirements.has(id))]));
}

function specDeliveryGaps({ metadata, traceability }, approvedSpec, parseYaml) {
  const claimed = metadata.approval_hash ? traceability : traceability.filter(row => row.delivery_status === 'verified');
  if (!claimed.length) return [];
  const missingContract = [{ code: 'SPEC_CONTRACT_REQUIRED', field: 'contract_id' }];
  const declaredSpec = typeof metadata.source_spec === 'string' ? metadata.source_spec.trim().toLowerCase() : metadata.source_spec;
  if (metadata.contract_id.trim().toLowerCase().startsWith('draft-contract:') ||
      declaredSpec === 'none' || declaredSpec === '' || declaredSpec === null) return missingContract;
  const ticketRows = claimed.filter(({ requirement_ref: source }) =>
    source.artifact_kind === 'ticket-snapshot' || /^ticket(?:-snapshot)?:/iu.test(source.artifact_id.trim()));
  if (!ticketRows.length) return [];
  let criteria;
  try { criteria = approvedTicketCriteria(approvedSpec, metadata, parseYaml); }
  catch { return ticketRows.map(row => ({ ...missingContract[0], acceptance_criterion_id: row.acceptance_criterion_id })); }
  return ticketRows.filter(row => {
    const requirements = criteria.get(row.acceptance_criterion_id);
    return !requirements?.length || (/^R-\d+$/u.test(row.requirement_id) && !requirements.includes(row.requirement_id));
  }).map(row => ({ code: 'SPEC_CRITERION_UNVERIFIED', acceptance_criterion_id: row.acceptance_criterion_id }));
}

/** Assess a persisted ledger against observed revisions without rewriting its history. */
export function assessProductLedger(input, {
  repository_revisions: revisions = {},
  approved_spec: approvedSpec,
  parse_yaml: parseYaml = parseApprovedFrontmatter,
} = {}) {
  const validated = validateProductLedger(input);
  const gaps = [...validated.errors];
  if (!input?.metadata?.artifact_hash) gaps.push({ code: 'ARTIFACT_HASH_REQUIRED' });
  if (gaps.length) return { ready: false, verdict: 'blocked', gaps };
  gaps.push(...specDeliveryGaps(validated, approvedSpec, parseYaml));
  let blocked = gaps.length > 0;
  for (const row of validated.traceability) {
    const id = row.acceptance_criterion_id;
    const verified = row.delivery_status === 'verified';
    if (!verified) {
      gaps.push({ acceptance_criterion_id: id, code: 'DELIVERY_INCOMPLETE', status: row.delivery_status });
      if (['stale', 'blocked'].includes(row.delivery_status)) blocked = true;
      if (!['implemented', 'partial'].includes(row.delivery_status)) continue;
    }
    const beforeProof = gaps.length;
    for (const field of ['implementation_refs', 'test_refs', 'evidence_refs']) {
      if (verified && !row[field].length) gaps.push({ acceptance_criterion_id: id, code: 'REFERENCE_MISSING', field });
      for (const ref of row[field]) {
        const current = revisions && Object.hasOwn(revisions, ref.repository_id) && revisions[ref.repository_id];
        const code = !GIT_REVISION.test(current) ? 'CURRENT_REVISION_MISSING' :
          current !== ref.revision ? 'STALE_REFERENCE' : null;
        if (code) gaps.push({ acceptance_criterion_id: id, code, field, repository_id: ref.repository_id });
      }
    }
    if (verified && gaps.length > beforeProof) blocked = true;
  }
  return { ready: gaps.length === 0, verdict: blocked ? 'blocked' : gaps.length ? 'partial' : 'done', gaps };
}

function bindEarlyDraftContract({ metadata, traceability, view_kind: viewKind }) {
  if (!metadata || viewKind !== 'module-ledger' || (metadata.contract_id != null && metadata.contract_id !== '')) return;
  const hasSpec = metadata.source_spec != null && metadata.source_spec !== 'none';
  const draftRows = Array.isArray(traceability) && traceability.length > 0 && traceability.every(row => row?.delivery_status === 'draft');
  if (hasSpec || metadata.approval_hash != null || !draftRows || !Array.isArray(metadata.parent_references) ||
      metadata.parent_references.some(ref => ref?.artifact_kind === 'spec')) return;
  const prefix = 'product-ledger:';
  if (typeof metadata.artifact_id !== 'string' || !metadata.artifact_id.startsWith(prefix)) return;
  const feature = metadata.artifact_id.slice(prefix.length);
  if (SAFE_FEATURE.test(feature) && metadata.repository_relative_path === `${CANONICAL_PRODUCT_LEDGER_PREFIX}${feature}.md`) {
    metadata.contract_id = 'draft-contract:' + feature;
  }
}

export function createProductLedger(input) {
  const candidate = structuredClone(input ?? {});
  candidate.view_kind ??= 'module-ledger';
  candidate.editable_requirements ??= candidate.view_kind === 'module-ledger';
  bindEarlyDraftContract(candidate);
  delete candidate.metadata?.artifact_hash;
  const validation = validateProductLedger(candidate);
  if (!validation.ok) {
    throw new Error(
      `invalid product ledger:\n${validation.errors
        .map(({ code, field }) => `- ${code}${field ? ` (${field})` : ''}`)
        .join('\n')}`,
    );
  }
  const normalized = validation.ledger;
  normalized.metadata.artifact_hash = artifactHash(normalized);
  return canonicalize(normalized);
}

export function resolveProductLedgerTarget({
  scope,
  feature,
  repository,
  module,
  portal,
  execution_host_repository_id: executionHostRepositoryId,
  files,
  compact,
} = {}) {
  if (!SAFE_FEATURE.test(feature ?? '')) {
    throw new TypeError('feature must be a lowercase kebab-case identifier');
  }
  const owner = resolveArtifactOwner({
    artifact_kind: 'product-ledger',
    scope,
    repository,
    module,
    portal,
    execution_host_repository_id: executionHostRepositoryId,
  });
  const writeOwner = scope === 'repository' ? repository : module;
  if (['module', 'repository'].includes(scope) && (writeOwner?.available !== true || writeOwner?.writable !== true)) {
    return {
      status: 'blocked',
      ...owner,
      repository_relative_path: null,
      ledger_relative_path: null,
      document_root: PRODUCT_DOCUMENT_ROOT,
      ledger_root: PRODUCT_LEDGER_ROOT,
      documents: [],
      document_paths: [],
      metadata_paths: {},
      legacy_read_only_paths: [],
      blockers: [
        writeOwner?.available !== true
          ? `owner repository is unavailable for ${module?.id ?? feature}; portal fallback is forbidden`
          : `owner repository is not writable for ${module?.id ?? feature}; portal fallback is forbidden`,
      ],
    };
  }
  const bundle = resolveProductArtifactPaths(feature);
  let documents = bundle.documents;
  if (files !== undefined || compact !== undefined) {
    const inventory = requireFileInventory(files, 'Product Seed layout selection');
    const current = resolveProductDocumentSources({ files: inventory, feature });
    const occupied = inventory.has(bundle.ledger_relative_path) ||
      bundle.documents.some(doc => inventory.has(doc.path) || inventory.has(doc.legacy_path));
    const eligible = scope !== 'cross-repository-aggregate' && eligibleCompactScope(compact);
    if (current.blockers.length || current.layout === 'mixed' || (current.layout === 'compact' && compact !== undefined && !eligible)) {
      return { ...owner, status: 'blocked', repository_relative_path: null, ledger_relative_path: null,
        document_root: bundle.document_root, ledger_root: bundle.ledger_root, documents: [], document_paths: [], metadata_paths: {},
        legacy_read_only_paths: [], blockers: current.blockers.length ? current.blockers : ['Expand the existing compact Product source for the changed scope.'] };
    }
    if (current.layout === 'compact' || (!occupied && eligible)) documents = [bundle.documents[0]];
  }
  return {
    status: 'resolved',
    layout: documents.length === 1 ? 'compact' : 'full',
    ...owner,
    repository_relative_path: bundle.ledger_relative_path,
    ledger_relative_path: bundle.ledger_relative_path,
    document_root: bundle.document_root,
    ledger_root: bundle.ledger_root,
    documents,
    document_paths: documents.map(doc => doc.path),
    metadata_paths: Object.fromEntries(documents.map(doc => [doc.metadata_field, doc.path])),
    legacy_read_only_paths: documents.map(doc => doc.legacy_path),
    blockers: [],
  };
}

/**
 * Resolve the Product read source for one feature, preferring canonical
 * `.sdcorejs/product/**` and falling back to a legacy root-level document only
 * when no canonical equivalent exists. Conflicting copies block.
 */
export function resolveProductDocumentSources({ files, feature } = {}) {
  const inventory = requireFileInventory(files, 'product document source resolution');
  const bundle = resolveProductArtifactPaths(feature);
  const sources = bundle.documents.map((document) => ({
    category: document.category,
    metadata_field: document.metadata_field,
    ...resolveArtifactReadSource({
      files: inventory,
      canonicalPath: document.path,
      legacyPath: document.legacy_path,
    }),
  }));
  const blockers = sources.flatMap((source) => source.blockers);
  const prd = readCompactPrd(bundle, inventory);
  const hasSplitDocument = sources.slice(1).some(source => source.status !== 'missing');
  if (prd) {
    blockers.push(...prd.blockers);
    if (sources[0].state !== 'canonical-existing') blockers.push('Resolve the existing canonical and legacy PRD before using compact sources.');
    for (const source of sources.slice(1)) {
      const section = prd.sections.get(source.category);
      if (source.status !== 'missing') {
        if (section || prd.ids.has('product-' + source.category.replaceAll('_', '-'))) {
          source.blockers.push('Resolve the separate document and compact PRD section for ' + source.category + ' before writing.');
          source.status = 'blocked';
          blockers.push(...source.blockers);
        }
      } else if (section && !prd.sectionIssues.has(source.category) && !prd.blockers.length && sources[0].state === 'canonical-existing') {
        Object.assign(source, { status: 'canonical', state: 'compact-section', readPath: sources[0].readPath,
          writePath: sources[0].writePath, canonicalPath: sources[0].canonicalPath, legacyPath: null, anchor: section.anchor });
      } else {
        source.status = 'blocked';
        const issue = prd.sectionIssues.get(source.category) ?? ('The compact source for ' + source.category + ' is unavailable.');
        source.blockers.push(issue);
        blockers.push(issue);
      }
    }
  }
  return {
    status: blockers.length > 0 ? 'blocked' : 'resolved',
    layout: prd ? (hasSplitDocument ? 'mixed' : 'compact') : 'full',
    feature: bundle.feature,
    ledger_relative_path: bundle.ledger_relative_path,
    sources,
    legacy_fallback_paths: sources
      .filter((source) => source.status === 'legacy-fallback')
      .map((source) => source.readPath),
    blockers,
  };
}

/**
 * Plan the canonical migration for one Product feature bundle. Only the
 * requested feature moves; unrelated historical artifacts are never rewritten.
 */
export function planProductArtifactMigration({ files, feature } = {}) {
  return planLegacyArtifactMigration({ files, track: 'product', feature });
}

/**
 * Build the `artifact_context.required_with_change` closure entries for a
 * Product run. Every created or updated Product document participates, not just
 * the ledger.
 */
export function buildProductArtifactContext({
  feature,
  change_ref: changeRef,
  source_spec: sourceSpec = 'none',
  source_plan: sourcePlan = 'none',
  mode,
  files,
  compact,
  written_documents: writtenDocuments,
  ledger_written: ledgerWritten,
} = {}) {
  if (typeof changeRef !== 'string' || changeRef.trim() === '') {
    throw new TypeError('change_ref is required to build a product artifact context');
  }
  const bundle = resolveProductArtifactPaths(feature);
  if (compact !== undefined) {
    if (mode !== 'seed' || ledgerWritten !== true || !Array.isArray(writtenDocuments) ||
      writtenDocuments.length !== 1 || writtenDocuments[0] !== 'prd') {
      throw new TypeError('compact Seed requires the observed PRD and ledger');
    }
    const ledger = checkCompactSeed(bundle, files, compact, changeRef);
    if (!validateProductLedger(ledger).ok) throw new TypeError('compact Seed needs a valid observed ledger graph and its original hash');
  }
  if (mode !== undefined) {
    if (mode !== 'seed' && mode !== 'update') throw new TypeError('Product write mode must be seed or update');
    if (!Array.isArray(writtenDocuments) || typeof ledgerWritten !== 'boolean') {
      throw new TypeError('supply the observed written_documents and ledger_written for this run');
    }
    if (new Set(writtenDocuments).size !== writtenDocuments.length) {
      throw new TypeError('duplicate observed Product document category');
    }
    if (mode === 'seed' && compact === undefined && (!ledgerWritten || writtenDocuments.length !== bundle.documents.length)) {
      throw new TypeError('full Product Seed requires all five documents and the ledger');
    }
  }
  const selected =
    writtenDocuments === undefined
      ? bundle.documents.map((document) => document.category)
      : [...writtenDocuments];
  const unknown = selected.filter(
    (category) => !Object.hasOwn(PRODUCT_DOCUMENT_CATEGORIES, category),
  );
  if (unknown.length > 0) {
    throw new TypeError(`unknown product document category: ${unknown.join(', ')}`);
  }
  const required = bundle.documents
    .filter((document) => selected.includes(document.category))
    .map((document) => ({
      path: document.path,
      kind: 'product-doc',
      reason: `product ${document.category.replaceAll('_', ' ')} written for this change`,
    }));
  if (ledgerWritten === undefined || ledgerWritten) {
    required.push({
      path: bundle.ledger_relative_path,
      kind: 'product-ledger',
      reason: 'product traceability ledger written for this change',
    });
  }
  return {
    schema_version: 1,
    change_ref: changeRef,
    source_spec: sourceSpec,
    source_plan: sourcePlan,
    required_with_change: required,
    shared_owned: [],
    conditional: [],
    local_only: [],
    unrelated_observed: [],
  };
}

function requireProductPortal(metadata) {
  if (
    metadata?.ownership_scope !== 'cross-repository-aggregate' ||
    metadata?.owner_repository_role !== 'portal' ||
    metadata?.owner_module_id !== null
  ) {
    throw new Error('cross-module product view must be owned by the portal integration owner');
  }
}

export function buildCrossRepositoryProductView({ metadata, module_ledgers: moduleLedgers } = {}) {
  if (!Array.isArray(moduleLedgers) || moduleLedgers.length === 0) {
    throw new TypeError('module_ledgers must contain at least one module ledger reference');
  }
  const seen = new Set();
  const seenAcceptanceCriteria = new Set();
  for (const source of moduleLedgers) {
    if (source?.editable !== false) {
      throw new Error('editable module requirement source is forbidden in a cross-module view');
    }
    const identity = `${source.repository_id}\0${source.artifact_id}`;
    if (seen.has(identity)) {
      throw new Error(`duplicate product source: ${source.repository_id}:${source.artifact_id}`);
    }
    seen.add(identity);
    const acceptanceCriterionId = normalizeAcceptanceCriterionId(
      source?.acceptance_criterion_id,
    );
    if (
      acceptanceCriterionId === null ||
      acceptanceCriterionId !== source.acceptance_criterion_id
    ) {
      throw new Error(
        'module ledger reference requires a canonical acceptance_criterion_id',
      );
    }
    if (seenAcceptanceCriteria.has(acceptanceCriterionId)) {
      throw new Error(
        `duplicate acceptance_criterion_id: ${acceptanceCriterionId}`,
      );
    }
    seenAcceptanceCriteria.add(acceptanceCriterionId);
  }
  requireProductPortal(metadata);
  const sourceArtifacts = moduleLedgers.map((source) => structuredClone(source));
  const traceability = sourceArtifacts.map((source) => ({
    requirement_id: `requirement:${source.module_id}`,
    acceptance_criterion_id: source.acceptance_criterion_id,
    requirement_ref: {
      repository_id: source.repository_id,
      artifact_id: source.artifact_id,
      revision: source.revision,
    },
    design_refs: [],
    plan_refs: [],
    implementation_refs: [],
    test_refs: [],
    evidence_refs: [],
    delivery_status: 'referenced',
  }));
  const ledger = createProductLedger({
    metadata,
    traceability,
    source_artifacts: sourceArtifacts,
    view_kind: 'cross-module-view',
    editable_requirements: false,
  });
  return { ok: true, ledger };
}

async function readModuleReportSource(reference, readLedger) {
  const location = {
    repository_id: reference.repository_id,
    repository_relative_path: reference.repository_relative_path,
    revision: reference.revision,
  };
  const observed = await readLedger({ ...location });
  if (!observed?.ledger || Object.keys(location).some((key) => observed[key] !== location[key])) {
    throw new Error(`module ledger read does not match the requested Git location for ${reference.artifact_id}`);
  }
  const ledger = observed.ledger;
  const metadata = ledger.metadata;
  const validated = SHA256_IDENTITY.test(metadata?.artifact_hash ?? '') ? validateProductLedger(ledger) : null;
  if (!validated?.ok) {
    throw new Error(`invalid module ledger or stored artifact hash for ${reference.artifact_id}`);
  }
  if ((ledger.view_kind !== undefined && ledger.view_kind !== 'module-ledger') ||
      metadata.ownership_scope !== 'module' || metadata.owner_repository_role !== 'module' ||
      metadata.owner_repository_id !== location.repository_id || metadata.repository_relative_path !== location.repository_relative_path) {
    throw new Error(`module ledger owner or path mismatch for ${reference.artifact_id}`);
  }
  return {
    source: {
      ...location, module_id: metadata.owner_module_id, artifact_id: metadata.artifact_id,
      artifact_kind: metadata.artifact_kind, artifact_hash: metadata.artifact_hash, editable: false,
      ...(metadata.approval_hash ? { approval_hash: metadata.approval_hash } : {}),
    },
    available: new Set(validated.traceability.map((row) => row.acceptance_criterion_id)),
    selected: new Set(),
  };
}

/** Project selected criteria from pinned module ledgers into a transient portal report. */
export async function buildCrossRepositoryProductReport({ metadata, module_ledgers: references, read_ledger: readLedger } = {}) {
  requireProductPortal(metadata);
  const ownerRepositoryId = metadata.owner_repository_id;
  if (typeof ownerRepositoryId !== 'string' || !ownerRepositoryId.trim()) {
    throw new TypeError('the grouped report needs the resolved portal repository ID');
  }
  if (!Array.isArray(references) || !references.length || typeof readLedger !== 'function') {
    throw new TypeError('supply immutable module references and a reader for the exact Git locations');
  }
  const groups = new Map();
  const claimedFields = ['repository_id', 'module_id', 'artifact_id', 'artifact_kind', 'repository_relative_path', 'revision', 'artifact_hash'];
  // Capture the caller's selected scalar identities before awaiting any host read.
  const selectedRows = references.map((row) => Object.fromEntries(
    [...claimedFields, 'approval_hash', 'editable', 'acceptance_criterion_id'].map((key) => [key, row?.[key]]),
  ));
  for (const ref of selectedRows) {
    const errors = [];
    validateSourceArtifacts([ref], errors);
    requiredString(ref?.module_id, 'module_id', errors);
    if (errors.length || ref.editable !== false || !claimedFields.every((key) => typeof ref[key] === 'string') ||
        !ref.repository_relative_path.startsWith(CANONICAL_PRODUCT_LEDGER_PREFIX) ||
        !ref.repository_relative_path.endsWith('.md') || /[\\\u0000-\u001f\u007f]/u.test(ref.repository_relative_path)) {
      throw new TypeError('expected an immutable module ledger reference with its canonical Product path');
    }
    const criterion = ref.acceptance_criterion_id;
    if (typeof criterion !== 'string' || normalizeAcceptanceCriterionId(criterion) !== criterion) {
      throw new TypeError('a module ledger reference needs its canonical acceptance criterion ID');
    }
    const identity = JSON.stringify([ref.repository_id, ref.artifact_id]);
    if (!groups.has(identity)) groups.set(identity, await readModuleReportSource(ref, readLedger));
    const group = groups.get(identity);
    if (claimedFields.some((key) => ref[key] !== group.source[key]) ||
        (ref.approval_hash !== undefined && ref.approval_hash !== (group.source.approval_hash ?? null))) {
      throw new Error(`module ledger provenance conflict or mismatch for ${ref.artifact_id}`);
    }
    if (!group.available.has(criterion)) throw new Error(`criterion ${criterion} is missing from source ledger ${ref.artifact_id}`);
    if (group.selected.has(criterion)) throw new Error(`duplicate criterion ${criterion} in source ledger ${ref.artifact_id}`);
    group.selected.add(criterion);
  }
  const sources = [...groups.keys()].sort().map((identity) => {
    const { source, selected } = groups.get(identity);
    return { ...source, acceptance_criterion_ids: [...selected].sort() };
  });
  return { owner_repository_id: ownerRepositoryId, editable_requirements: false, sources };
}
