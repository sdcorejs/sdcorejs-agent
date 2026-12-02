import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { parse as parseYaml } from 'yaml';
import { createApprovedArtifact } from '../../_refs/shared/approved-artifact.mjs';
import {
  buildCrossRepositoryProductView,
  buildProductArtifactContext,
  createProductLedger,
  resolveProductLedgerTarget,
  validateProductLedger,
} from '../../_refs/shared/product-ledger.mjs';
import { systemRegistry } from '../../_refs/shared/system-registry.mjs';

const root = path.resolve('.');
async function readProductModeGuide(name) {
  const entry = await readFile(path.join(root, 'skills/tracks/product/sdcorejs-product.md'), 'utf8');
  const ref = '_refs/product/' + name + '.md';
  assert.ok(entry.includes(ref), 'the Product entry must route to ' + ref);
  return readFile(path.join(root, ref), 'utf8');
}

const SHA_A = 'a'.repeat(40);
const SHA_B = 'b'.repeat(40);
const APPROVAL_A = `sha256:v1:${'a'.repeat(64)}`;

function fixtureArtifactHash(ledger) {
  const canonicalize = (value) => {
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
  };
  const payload = structuredClone(ledger);
  delete payload.metadata?.artifact_hash;
  return `sha256:v1:${createHash('sha256')
    .update(JSON.stringify(canonicalize(payload)), 'utf8')
    .digest('hex')}`;
}

function ledgerMetadata(overrides = {}) {
  return {
    schema_version: 1,
    artifact_id: 'product-ledger:orders',
    artifact_kind: 'product-ledger',
    contract_id: 'contract:orders',
    requirement_id: 'requirement:orders',
    change_ref: 'orders-change',
    track: 'product',
    stack_profile: 'product',
    owner_repository_id: 'github.com/sdcorejs/orders',
    owner_repository_role: 'module',
    owner_module_id: 'orders',
    ownership_scope: 'module',
    repository_relative_path:
      '.sdcorejs/docs/product/orders.md',
    source_revision: SHA_A,
    parent_references: [
      {
        repository_id: 'github.com/sdcorejs/orders',
        artifact_id: 'spec:orders',
        artifact_kind: 'spec',
        revision: SHA_A,
        approval_hash: APPROVAL_A,
      },
    ],
    supersedes: null,
    approval_hash: null,
    prd_path: '.sdcorejs/product/prds/orders.md',
    user_stories_path: '.sdcorejs/product/user-stories/orders.md',
    acceptance_criteria_path: '.sdcorejs/product/acceptance-criteria/orders.md',
    uat_checklist_path: '.sdcorejs/product/uat-checklists/orders.md',
    decisions_path: '.sdcorejs/product/decisions/orders.md',
    ...overrides,
  };
}

function traceability(overrides = {}) {
  return [
    {
      requirement_id: 'requirement:orders',
      acceptance_criterion_id: 'AC-1',
      requirement_ref: {
        repository_id: 'github.com/sdcorejs/orders',
        artifact_id: 'spec:orders',
        revision: SHA_A,
      },
      design_refs: [],
      plan_refs: [
        {
          repository_id: 'github.com/sdcorejs/orders',
          artifact_id: 'plan:orders',
          revision: SHA_A,
        },
      ],
      implementation_refs: [
        {
          repository_id: 'github.com/sdcorejs/orders',
          path: 'src/orders.ts',
          revision: SHA_A,
        },
      ],
      test_refs: [
        {
          repository_id: 'github.com/sdcorejs/orders',
          path: 'test/orders.test.ts',
          revision: SHA_A,
        },
      ],
      evidence_refs: [
        {
          evidence_id: 'evidence:orders-unit',
          repository_id: 'github.com/sdcorejs/orders',
          path: '.sdcorejs/evidence/orders-unit.json',
          revision: SHA_A,
          evidence_class: 'UNIT',
          result: 'PASSED',
        },
      ],
      delivery_status: 'verified',
      ...overrides,
    },
  ];
}

test('pre-Spec Seed assigns a stable provisional contract only to a scoped new draft', async () => {
  const metadata = ledgerMetadata({ parent_references: [], source_spec: 'none' });
  delete metadata.contract_id;
  const rows = traceability({delivery_status: 'draft', plan_refs: [], implementation_refs: [], test_refs: [], evidence_refs: [],
    requirement_ref: { repository_id: metadata.owner_repository_id, artifact_id: 'ticket:orders', revision: SHA_A }});
  const draft = { metadata, traceability: rows, source_artifacts: [] };
  const written = createProductLedger(draft);
  assert.equal(written.metadata.contract_id, 'draft-contract:orders');
  assert.equal(written.metadata.approval_hash, null);
  assert.deepEqual(written.metadata.parent_references, []);
  assert.equal(createProductLedger(draft).metadata.artifact_hash, written.metadata.artifact_hash);
  assert.equal(validateProductLedger(written).ok, true);
  assert.equal(Object.hasOwn(metadata, 'contract_id'), false);
  for (const fields of [
    { approval_hash: APPROVAL_A }, { parent_references: ledgerMetadata().parent_references },
    { source_spec: '.sdcorejs/specs/orders.md' }, { repository_relative_path: '.sdcorejs/docs/product/other.md' },
  ]) {
    assert.throws(() => createProductLedger({ ...draft, metadata: { ...metadata, ...fields } }), /contract_id/u);
  }
  assert.throws(() => createProductLedger({ ...draft, traceability: traceability() }), /contract_id/u);
  assert.throws(() => createProductLedger({ ...draft, metadata: { ...metadata, contract_id: false } }), /contract_id/u);

  const { assessProductLedger } = await import('../../_refs/shared/product-ledger.mjs');
  const revisions = { repository_revisions: { [metadata.owner_repository_id]: SHA_A } };
  const historic = { ...written, traceability: traceability() };
  historic.metadata = { ...written.metadata, artifact_hash: undefined };
  historic.metadata.artifact_hash = fixtureArtifactHash(historic);
  assert.equal(validateProductLedger(historic).ok, true);
  assert.ok(assessProductLedger(historic, revisions).gaps.some(gap => gap.code === 'SPEC_CONTRACT_REQUIRED'));
  assert.equal(assessProductLedger(historic, revisions).ready, false);

  const linked = createProductLedger({ metadata: ledgerMetadata(), traceability: traceability(), source_artifacts: [] });
  assert.equal(linked.metadata.artifact_id, written.metadata.artifact_id);
  assert.equal(linked.metadata.contract_id, 'contract:orders');
  assert.equal(assessProductLedger(linked, revisions).verdict, 'done');
  assert.equal(validateProductLedger(written).ok, true);
});

test('ticket-only readiness requires approved Spec provenance even when delivery evidence is current', async () => {
  const { assessProductLedger } = await import('../../_refs/shared/product-ledger.mjs');
  const base = ledgerMetadata({ parent_references: [], source_spec: 'none' });
  const repo = base.owner_repository_id;
  const heads = { repository_revisions: { [repo]: SHA_A } };
  const req = { repository_id: repo, artifact_id: 'ticket:orders', revision: SHA_A };
  const pinnedSpec = ledgerMetadata().parent_references[0];
  const doc = (fields, source = req) => createProductLedger({
    metadata: { ...base, ...fields }, traceability: traceability({ requirement_ref: source }), source_artifacts: [],
  });
  const assertPending = ledger => {
    const original = JSON.stringify(ledger);
    assert.equal(validateProductLedger(ledger).ok, true);
    const result = assessProductLedger(ledger, heads);
    assert.equal(result.ready, false);
    assert.equal(result.verdict, 'blocked');
    assert.ok(result.gaps.some(gap => gap.code === 'SPEC_CONTRACT_REQUIRED'));
    assert.equal(JSON.stringify(ledger), original);
  };
  for (const fields of [
    {}, { contract_id: ' draft-contract:orders ' }, { source_spec: undefined },
    { source_spec: '.sdcorejs/specs/orders.md' },
    { parent_references: [{ ...pinnedSpec, artifact_id: 'plan:orders', artifact_kind: 'plan' }] },
    { source_spec: '.sdcorejs/specs/orders.md', parent_references: [pinnedSpec], contract_id: ' Draft-Contract:orders ' },
  ]) assertPending(doc(fields));
  assertPending(doc({ source_spec: undefined }, { ...req, artifact_id: 'ticket-snapshot:example' }));
  assertPending(doc({ source_spec: undefined }, { ...req, artifact_id: 'orders-42', artifact_kind: 'ticket-snapshot' }));
  assertPending(doc({ parent_references: [pinnedSpec] }));
  assertPending(doc({ source_spec: '.sdcorejs/specs/orders.md', parent_references: [pinnedSpec] }));
  const mixed = createProductLedger({
    metadata: ledgerMetadata({parent_references: []}),
    traceability: [...traceability(), ...traceability({acceptance_criterion_id: 'AC-002', requirement_ref: req, delivery_status: 'draft'})],
    source_artifacts: [],
  });
  assert.equal(assessProductLedger(mixed, heads).verdict, 'partial');
});

test('ticket readiness binds the specific accepted criterion to the reopened approved Spec and its pinned scope', async () => {
  const { assessProductLedger } = await import('../../_refs/shared/product-ledger.mjs');
  const { validation } = await import('./fixtures/ticket-intake-inputs.mjs');
  const repo = 'github.com/acme/orders';
  const specPath = '.sdcorejs/specs/product/orders.md';
  const owner = ledgerMetadata({ owner_repository_id: repo, source_spec: specPath, requirement_id: 'R-001' });
  const records = validation().decision_coverage;
  delete records.approved_artifact;
  const specMetadata = { ...owner, artifact_id: 'reviewed-orders-v3', artifact_kind: 'spec', repository_relative_path: specPath,
    parent_repository_id: null, parent_references: [], approval_source: 'explicit-user-choice', approved_by: 'reviewer',
    approved_at: '2026-11-29T00:00:00.000Z' };
  function makeSpec(overrides = {}, body = 'Reviewed order totals.') {
    return createApprovedArtifact({metadata: {...specMetadata, decision_coverage: records, ...overrides}, body});
  }
  function makeLedger(spec, overrides = {}) {
    const pin = {repository_id: spec.metadata.owner_repository_id, artifact_id: spec.metadata.artifact_id, artifact_kind: 'spec',
      revision: spec.metadata.source_revision, approval_hash: spec.metadata.approval_hash};
    const row = traceability({requirement_id: 'R-001', requirement_ref: { repository_id: repo, artifact_kind: 'ticket-snapshot',
      artifact_id: 'ticket:42', revision: SHA_A }, ...overrides})[0];
    return createProductLedger({metadata: {...owner, parent_references: [pin]}, traceability: [row], source_artifacts: []});
  }
  const spec = makeSpec();
  const assess = (ledger, approved_spec, extra = {}) => assessProductLedger(ledger, {
    repository_revisions: { [ledgerMetadata().owner_repository_id]: SHA_A }, approved_spec, ...extra,
  });
  assert.equal(assess(makeLedger(spec), spec).verdict, 'done');
  for (const foreign of [
    makeSpec({ contract_id: 'registration' }),
    makeSpec({ repository_relative_path: '.sdcorejs/specs/product/registration.md' }),
  ]) assert.equal(assess(makeLedger(foreign), foreign).verdict, 'blocked');
  const other = makeSpec({ owner_repository_id: 'github.com/acme/marketing', artifact_id: 'marketing',
    repository_relative_path: '.sdcorejs/specs/product/marketing.md', contract_id: 'marketing' });
  assert.equal(assess(makeLedger(other), spec).verdict, 'blocked');
  assert.equal(assess(makeLedger(spec), {...spec, body: 'Changed after approval.'}).verdict, 'blocked');
  assert.equal(assess(makeLedger(spec, {acceptance_criterion_id:'AC-002'}), spec).verdict, 'blocked');
  assert.equal(assess(makeLedger(spec, {requirement_id:'R-007'}), spec).verdict, 'blocked');
  const otherOwner = structuredClone(records);
  otherOwner.records.find(record => record.type === 'requirement').owner_repository_id = 'github.com/acme/marketing';
  const marketing = makeSpec({decision_coverage: otherOwner});
  assert.equal(assess(makeLedger(marketing), marketing).verdict, 'blocked');
  const deferred = structuredClone(records);
  deferred.records.find(record => record.type === 'acceptance-criterion').verification_kind = 'deferred';
  const deferredSpec = makeSpec({decision_coverage: deferred});
  assert.equal(assess(makeLedger(deferredSpec), deferredSpec).verdict, 'blocked');
  const untyped = createApprovedArtifact({metadata: specMetadata, body: 'AC-001 is proposed in the ticket.'});
  assert.equal(assess(makeLedger(untyped), untyped).verdict, 'blocked');
  // Current Spec snapshots embed their typed records in the signed body. Their deferred self-path
  // is not a source of authority. The caller can use its installed YAML parser for the full schema.
  const body = ['# Approved orders', '', '~~~yaml', 'spec_context:', '  decision_coverage: ' + JSON.stringify(records), '~~~'].join('\n');
  const embedded = createApprovedArtifact({metadata: specMetadata, body});
  assert.equal(assess(makeLedger(embedded), embedded, {parse_yaml: parseYaml}).verdict, 'done');
  const both = makeSpec({}, body.replace('"AC-001"', '"AC-009"'));
  assert.equal(assess(makeLedger(both), both, {parse_yaml: parseYaml}).verdict, 'blocked');
});

test('every central registry track is representable in a product ledger', () => {
  for (const { id: track } of systemRegistry.tracks) {
    const ledger = createProductLedger({
      metadata: ledgerMetadata({
        artifact_id: `product-ledger:${track}`,
        contract_id: `contract:${track}`,
        requirement_id: `requirement:${track}`,
        track,
        stack_profile: 'general',
      }),
      traceability: traceability({
        requirement_id: `requirement:${track}`,
      }),
      source_artifacts: [],
    });
    assert.equal(ledger.metadata.track, track);
    assert.equal(
      ledger.traceability[0].acceptance_criterion_id,
      'AC-001',
      'legacy AC-1 input is normalized at the product-ledger boundary',
    );
    assert.match(ledger.metadata.artifact_hash, /^sha256:v1:[a-f0-9]{64}$/);
  }
});

test('product ledger emits canonical acceptance IDs and rejects invalid or duplicate normalized IDs', () => {
  const legacy = validateProductLedger({
    metadata: ledgerMetadata(),
    traceability: traceability({ acceptance_criterion_id: 'AC-1' }),
    source_artifacts: [],
  });
  assert.equal(legacy.ok, true);
  assert.equal(legacy.traceability[0].acceptance_criterion_id, 'AC-001');

  const duplicate = validateProductLedger({
    metadata: ledgerMetadata(),
    traceability: [
      ...traceability({ acceptance_criterion_id: 'AC-1' }),
      ...traceability({ acceptance_criterion_id: 'AC-001' }),
    ],
    source_artifacts: [],
  });
  assert.equal(duplicate.ok, false);
  assert.ok(
    duplicate.errors.some(({ code }) => code === 'DUPLICATE_ACCEPTANCE_CRITERION_SOURCE'),
  );

  const invalid = validateProductLedger({
    metadata: ledgerMetadata(),
    traceability: traceability({ acceptance_criterion_id: 'criterion-one' }),
    source_artifacts: [],
  });
  assert.equal(invalid.ok, false);
  assert.ok(invalid.errors.some(({ code }) => code === 'INVALID_ACCEPTANCE_CRITERION_ID'));
});

test('malformed v1 traceability rows and evidence report the offending index', async () => {
  const { assessProductLedger } = await import('../../_refs/shared/product-ledger.mjs');
  const validRow = traceability()[0];
  for (const malformed of [null, true, 'row', 1, []]) {
    const input = { metadata: ledgerMetadata(), traceability: [validRow, malformed], source_artifacts: [] };
    input.metadata.artifact_hash = fixtureArtifactHash(input);
    const original = structuredClone(input);
    const result = validateProductLedger(input);
    assert.equal(result.ok, false);
    assert.deepEqual(result.errors, [{ code: 'INVALID_TRACEABILITY_ROW', field: 'traceability[1]' }]);
    assert.equal(result.traceability[0].acceptance_criterion_id, 'AC-001');
    assert.equal(assessProductLedger(input).verdict, 'blocked');
    assert.throws(() => createProductLedger(input), /INVALID_TRACEABILITY_ROW \(traceability\[1\]\)/u);
    assert.deepEqual(input, original);
  }

  const input = { metadata: ledgerMetadata(), traceability: traceability({ evidence_refs: [null] }), source_artifacts: [] };
  const validation = validateProductLedger(input);
  assert.equal(validation.ok, false);
  assert.ok(validation.errors.some(error =>
    error.code === 'INVALID_ARTIFACT_REFERENCE' && error.field === 'traceability[0].evidence_refs[0]'));
  assert.ok(validation.errors.some(error => error.code === 'VERIFIED_WITHOUT_TEST_EVIDENCE'));
});

test('legacy acceptance IDs verify their input hash before canonical hash emission', () => {
  const legacyPayload = {
    metadata: ledgerMetadata(),
    traceability: traceability({ acceptance_criterion_id: 'AC-1' }),
    source_artifacts: [],
  };
  const legacyHash = fixtureArtifactHash(legacyPayload);
  legacyPayload.metadata.artifact_hash = legacyHash;

  const validated = validateProductLedger(legacyPayload);
  assert.equal(validated.ok, true);
  assert.equal(validated.ledger.traceability[0].acceptance_criterion_id, 'AC-001');
  assert.notEqual(validated.ledger.metadata.artifact_hash, legacyHash);
  assert.equal(
    validated.ledger.metadata.artifact_hash,
    fixtureArtifactHash(validated.ledger),
    'canonical output carries a hash over the normalized payload',
  );

  const tampered = structuredClone(legacyPayload);
  tampered.metadata.artifact_hash = `sha256:v1:${'0'.repeat(64)}`;
  const rejected = validateProductLedger(tampered);
  assert.equal(rejected.ok, false);
  assert.ok(rejected.errors.some(({ code }) => code === 'ARTIFACT_HASH_MISMATCH'));
});

test('AI-agent, design, documentation, workflow, and general fixtures preserve lifecycle identity', () => {
  for (const [track, stackProfile] of [
    ['ai-agent', 'ai-agent'],
    ['design', 'design'],
    ['documentation', 'documentation'],
    ['workflow', 'general'],
    ['general', 'general'],
  ]) {
    const ledger = createProductLedger({
      metadata: ledgerMetadata({
        artifact_id: `product-ledger:${track}`,
        contract_id: `contract:${track}`,
        requirement_id: `requirement:${track}`,
        track,
        stack_profile: stackProfile,
      }),
      traceability: traceability({
        requirement_id: `requirement:${track}`,
      }),
      source_artifacts: [],
    });
    for (const field of [
      'schema_version',
      'artifact_id',
      'artifact_kind',
      'contract_id',
      'requirement_id',
      'track',
      'stack_profile',
      'owner_repository_id',
      'owner_repository_role',
      'owner_module_id',
      'repository_relative_path',
      'source_revision',
      'parent_references',
      'supersedes',
      'artifact_hash',
    ]) {
      assert.ok(field in ledger.metadata, `${track} fixture has ${field}`);
    }
  }
});

test('module-owned ledgers route to the module and never fall back to the portal', () => {
  const portal = { repository_id: 'github.com/sdcorejs/portal' };
  const module = {
    id: 'orders',
    repository_id: 'github.com/sdcorejs/orders',
    available: true,
    writable: true,
  };
  const target = resolveProductLedgerTarget({
    scope: 'module',
    feature: 'orders',
    module,
    portal,
    execution_host_repository_id: portal.repository_id,
  });
  assert.equal(target.status, 'resolved');
  assert.equal(target.owner_repository_id, module.repository_id);
  assert.equal(
    target.repository_relative_path,
    '.sdcorejs/docs/product/orders.md',
  );
  assert.equal(target.ledger_relative_path, '.sdcorejs/docs/product/orders.md');
  assert.equal(target.document_root, '.sdcorejs/product');
  assert.equal(target.ledger_root, '.sdcorejs/docs/product');
  assert.deepEqual(target.document_paths, [
    '.sdcorejs/product/prds/orders.md',
    '.sdcorejs/product/user-stories/orders.md',
    '.sdcorejs/product/acceptance-criteria/orders.md',
    '.sdcorejs/product/uat-checklists/orders.md',
    '.sdcorejs/product/decisions/orders.md',
  ]);
  assert.deepEqual(target.metadata_paths, {
    prd_path: '.sdcorejs/product/prds/orders.md',
    user_stories_path: '.sdcorejs/product/user-stories/orders.md',
    acceptance_criteria_path: '.sdcorejs/product/acceptance-criteria/orders.md',
    uat_checklist_path: '.sdcorejs/product/uat-checklists/orders.md',
    decisions_path: '.sdcorejs/product/decisions/orders.md',
  });

  const blocked = resolveProductLedgerTarget({
    scope: 'module',
    feature: 'orders',
    module: { ...module, writable: false },
    portal,
    execution_host_repository_id: portal.repository_id,
  });
  assert.equal(blocked.status, 'blocked');
  assert.equal(blocked.repository_relative_path, null);
  assert.match(blocked.blockers.join(' '), /not writable/i);
});

test('cross-repository product view keeps provenance and rejects editable or duplicate module sources', () => {
  const source = {
    repository_id: 'github.com/sdcorejs/orders',
    module_id: 'orders',
    acceptance_criterion_id: 'AC-010',
    artifact_id: 'product-ledger:orders',
    artifact_kind: 'product-ledger',
    repository_relative_path: '.sdcorejs/docs/product/orders.md',
    revision: SHA_A,
    artifact_hash: `sha256:v1:${'b'.repeat(64)}`,
    editable: false,
  };
  const result = buildCrossRepositoryProductView({
    metadata: ledgerMetadata({
      artifact_id: 'product-ledger:portal-view',
      contract_id: 'contract:portal-view',
      requirement_id: 'requirement:portal-view',
      owner_repository_id: 'github.com/sdcorejs/portal',
      owner_repository_role: 'portal',
      owner_module_id: null,
      ownership_scope: 'cross-repository-aggregate',
      repository_relative_path:
        '.sdcorejs/docs/product/portal-view.md',
      source_revision: SHA_B,
      parent_references: [],
    }),
    module_ledgers: [
      source,
      {
        ...source,
        repository_id: 'github.com/sdcorejs/users',
        module_id: 'users',
        acceptance_criterion_id: 'AC-020',
        artifact_id: 'product-ledger:users',
        repository_relative_path: '.sdcorejs/docs/product/users.md',
        revision: SHA_B,
        artifact_hash: `sha256:v1:${'c'.repeat(64)}`,
      },
    ],
  });
  assert.equal(result.ok, true);
  assert.equal(result.ledger.view_kind, 'cross-module-view');
  assert.equal(result.ledger.editable_requirements, false);
  assert.equal(result.ledger.source_artifacts.length, 2);
  assert.deepEqual(
    result.ledger.traceability.map(({ acceptance_criterion_id: id }) => id),
    ['AC-010', 'AC-020'],
  );

  assert.throws(
    () =>
      buildCrossRepositoryProductView({
        metadata: result.ledger.metadata,
        module_ledgers: [{ ...source, editable: true }],
      }),
    /editable module requirement source/i,
  );
  assert.throws(
    () =>
      buildCrossRepositoryProductView({
        metadata: result.ledger.metadata,
        module_ledgers: [source, source],
      }),
    /duplicate product source/i,
  );
});

test('cross-repository acceptance identities survive reorder and insertion and fail closed', () => {
  const metadata = ledgerMetadata({
    artifact_id: 'product-ledger:portal-view',
    contract_id: 'contract:portal-view',
    requirement_id: 'requirement:portal-view',
    owner_repository_id: 'github.com/sdcorejs/portal',
    owner_repository_role: 'portal',
    owner_module_id: null,
    ownership_scope: 'cross-repository-aggregate',
    repository_relative_path: '.sdcorejs/docs/product/portal-view.md',
    source_revision: SHA_B,
    parent_references: [],
  });
  const source = (moduleId, acceptanceCriterionId, revision = SHA_A) => ({
    repository_id: `github.com/sdcorejs/${moduleId}`,
    module_id: moduleId,
    acceptance_criterion_id: acceptanceCriterionId,
    artifact_id: `product-ledger:${moduleId}`,
    artifact_kind: 'product-ledger',
    repository_relative_path: `.sdcorejs/docs/product/${moduleId}.md`,
    revision,
    artifact_hash: `sha256:v1:${(moduleId === 'orders' ? 'b' : 'c').repeat(64)}`,
    editable: false,
  });
  const orders = source('orders', 'AC-010');
  const users = source('users', 'AC-020', SHA_B);
  const billing = source('billing', 'AC-015');
  const identityMap = (moduleLedgers) =>
    Object.fromEntries(
      buildCrossRepositoryProductView({ metadata, module_ledgers: moduleLedgers })
        .ledger.traceability.map((row) => [
          row.requirement_ref.artifact_id,
          row.acceptance_criterion_id,
        ]),
    );

  const original = identityMap([orders, users]);
  assert.deepEqual(identityMap([users, orders]), original);
  const inserted = identityMap([orders, billing, users]);
  assert.equal(inserted['product-ledger:orders'], original['product-ledger:orders']);
  assert.equal(inserted['product-ledger:users'], original['product-ledger:users']);
  assert.equal(inserted['product-ledger:billing'], 'AC-015');

  assert.throws(
    () => identityMap([{ ...orders, acceptance_criterion_id: undefined }]),
    /canonical acceptance_criterion_id/i,
  );
  assert.throws(
    () => identityMap([{ ...orders, acceptance_criterion_id: 'AC-1' }]),
    /canonical acceptance_criterion_id/i,
  );
  assert.throws(
    () => identityMap([{ ...orders, acceptance_criterion_id: 'criterion-one' }]),
    /canonical acceptance_criterion_id/i,
  );
  assert.throws(
    () => identityMap([orders, { ...users, acceptance_criterion_id: 'AC-010' }]),
    /duplicate acceptance_criterion_id/i,
  );
});

test('stale or missing test evidence cannot produce a verified delivery status', () => {
  const stale = validateProductLedger(
    {
      metadata: ledgerMetadata(),
      traceability: traceability(),
      source_artifacts: [],
    },
    {
      repository_revisions: {
        'github.com/sdcorejs/orders': SHA_B,
      },
    },
  );
  assert.equal(stale.ok, false);
  assert.equal(stale.traceability[0].delivery_status, 'stale');
  assert.equal(stale.traceability[0].evidence_refs[0].result, 'STALE');
  assert.ok(stale.errors.some(({ code }) => code === 'STALE_EVIDENCE'));

  const missing = validateProductLedger({
    metadata: ledgerMetadata(),
    traceability: traceability({
      test_refs: [],
      evidence_refs: [],
      delivery_status: 'verified',
    }),
    source_artifacts: [],
  });
  assert.equal(missing.ok, false);
  assert.ok(
    missing.errors.some(
      ({ code }) => code === 'VERIFIED_WITHOUT_TEST_EVIDENCE',
    ),
  );
});

test('product ledger metadata accepts only canonical document paths', () => {
  const canonical = validateProductLedger({
    metadata: ledgerMetadata(),
    traceability: traceability(),
    source_artifacts: [],
  });
  assert.deepEqual(canonical.errors, []);

  for (const [field, legacyPath] of [
    ['prd_path', 'product/prds/orders.md'],
    ['user_stories_path', 'product/user-stories/orders.md'],
    ['acceptance_criteria_path', 'product/acceptance-criteria/orders.md'],
    ['uat_checklist_path', 'product/uat-checklists/orders.md'],
    ['decisions_path', 'product/decisions/orders.md'],
  ]) {
    const rejected = validateProductLedger({
      metadata: ledgerMetadata({ [field]: legacyPath }),
      traceability: traceability(),
      source_artifacts: [],
    });
    assert.equal(rejected.ok, false, `${field} must reject ${legacyPath}`);
    assert.ok(
      rejected.errors.some(
        (error) => error.code === 'LEGACY_PRODUCT_DOCUMENT_PATH' && error.field === field,
      ),
      `${field} must report LEGACY_PRODUCT_DOCUMENT_PATH`,
    );
  }

  const wrongCategory = validateProductLedger({
    metadata: ledgerMetadata({ prd_path: '.sdcorejs/product/user-stories/orders.md' }),
    traceability: traceability(),
    source_artifacts: [],
  });
  assert.ok(
    wrongCategory.errors.some(
      ({ code }) => code === 'PRODUCT_DOCUMENT_CATEGORY_MISMATCH',
    ),
  );

  const legacyLedgerRoot = validateProductLedger({
    metadata: ledgerMetadata({ repository_relative_path: 'product/ledgers/orders.md' }),
    traceability: traceability(),
    source_artifacts: [],
  });
  assert.ok(
    legacyLedgerRoot.errors.some(({ code }) => code === 'INVALID_PRODUCT_LEDGER_PATH'),
  );
});

test('product artifact context covers every written document plus the ledger', () => {
  const full = buildProductArtifactContext({
    feature: 'orders',
    change_ref: 'orders-change',
    source_spec: '.sdcorejs/specs/product/orders.md',
    source_plan: '.sdcorejs/plans/product/orders.md',
  });
  assert.equal(full.change_ref, 'orders-change');
  assert.deepEqual(full.required_with_change.map(({ path: item }) => item), [
    '.sdcorejs/product/prds/orders.md',
    '.sdcorejs/product/user-stories/orders.md',
    '.sdcorejs/product/acceptance-criteria/orders.md',
    '.sdcorejs/product/uat-checklists/orders.md',
    '.sdcorejs/product/decisions/orders.md',
    '.sdcorejs/docs/product/orders.md',
  ]);
  assert.deepEqual(
    [...new Set(full.required_with_change.map(({ kind }) => kind))].sort(),
    ['product-doc', 'product-ledger'],
  );

  const partial = buildProductArtifactContext({
    feature: 'orders',
    change_ref: 'orders-change',
    written_documents: ['prd', 'acceptance_criteria'],
  });
  assert.deepEqual(partial.required_with_change.map(({ path: item }) => item), [
    '.sdcorejs/product/prds/orders.md',
    '.sdcorejs/product/acceptance-criteria/orders.md',
    '.sdcorejs/docs/product/orders.md',
  ]);
  assert.throws(
    () => buildProductArtifactContext({ feature: 'orders' }),
    /change_ref is required/,
  );
  assert.throws(
    () =>
      buildProductArtifactContext({
        feature: 'orders',
        change_ref: 'orders-change',
        written_documents: ['roadmap'],
      }),
    /unknown product document category/,
  );
});

test('product prose consumes the registry and does not compete with spec, plan, test, or code owners', async () => {
  const [entry, contract, feature] = await Promise.all([
    readFile(path.join(root, 'skills/tracks/product/sdcorejs-product.md'), 'utf8'),
    readFile(path.join(root, '_refs/shared/product-ledger.md'), 'utf8'),
    readProductModeGuide('feature-sources'),
  ]);
  const skill = entry + '\n' + feature;
  assert.match(skill, /system-registry\.json/);
  assert.doesNotMatch(skill, /tracks:\s*\[angular, nestjs, nextjs, test, generic\]/);
  assert.match(skill + contract, /AI-agent/i);
  assert.match(skill + contract, /documentation/i);
  assert.match(skill + contract, /workflow/i);
  assert.match(skill + contract, /portal fallback is forbidden/i);
  assert.match(skill + contract, /reference module artifacts/i);
  assert.match(skill + contract, /does not write application code/i);
  assert.match(skill + contract, /not a competing spec or plan/i);
  assert.match(skill + contract, /missing[\s\S]*evidence[\s\S]*not[\s\S]*pass/i);
  assert.match(skill, /\.sdcorejs\/product\/prds\/</);
  assert.match(skill, /\.sdcorejs\/product\/user-stories\/</);
  assert.match(skill, /\.sdcorejs\/product\/acceptance-criteria\/</);
  assert.match(skill, /\.sdcorejs\/product\/uat-checklists\/</);
  assert.match(skill, /\.sdcorejs\/product\/decisions\/</);
  assert.match(skill, /\.sdcorejs\/docs\/product\/</);
  assert.match(skill + contract, /read-only compatibility/i);
  assert.match(skill + contract, /artifact-paths\.mjs/);
  assert.match(contract, /LEGACY_PRODUCT_DOCUMENT_PATH/);
  for (const legacyWrite of [
    /Write[^\n]*`product\/prds\//i,
    /prd_path: product\//,
    /user_stories_path: product\//,
    /acceptance_criteria_path: product\//,
    /uat_checklist_path: product\//,
  ]) {
    assert.doesNotMatch(skill, legacyWrite);
    assert.doesNotMatch(contract, legacyWrite);
  }
});

test('cross-repository prose matches the runtime acceptance identity contract', async () => {
  const [contract, skill, runtime] = await Promise.all([
    readFile(path.join(root, '_refs/shared/product-ledger.md'), 'utf8'),
    readProductModeGuide('feature-sources'),
    readFile(path.join(root, '_refs/shared/product-ledger.mjs'), 'utf8'),
  ]);
  assert.match(runtime, /acceptance_criterion_id: source\.acceptance_criterion_id/u);
  assert.match(runtime, /duplicate acceptance_criterion_id/u);

  const proseContracts = [
    [
      '_refs/shared/product-ledger.md',
      contract.match(/## Cross-Repository View[\s\S]*?(?=\n## |$)/u)?.[0] ?? '',
    ],
    [
      '_refs/product/feature-sources.md',
      skill.match(/A cross-module Product view[\s\S]*?(?=\n## |$)/u)?.[0] ?? '',
    ],
  ];
  for (const [file, section] of proseContracts) {
    assert.match(section, /acceptance_criterion_id:\s*AC-001/u, file);
    assert.match(section, /source-(?:owned|provided)/iu, file);
    assert.match(section, /reorder/iu, file);
    assert.match(section, /insert/iu, file);
    assert.match(section, /duplicate[^.\n]*acceptance_criterion_id/iu, file);
    assert.match(section, /(?:fail closed|block generation)/iu, file);
  }
});

// Read the actual published producer table, then feed its identifier to the ledger.
test('F-008: published acceptance table survives ledger normalization and aggregation', async () => {
  const source = await readProductModeGuide('full-seed');
  const id = source.match(/\| (AC[-0-9]+) \| US1 \|/)?.[1];
  assert.ok(id);
  const ledger = createProductLedger({metadata: ledgerMetadata(), traceability: traceability({acceptance_criterion_id:id}), source_artifacts:[]});
  assert.equal(ledger.traceability[0].acceptance_criterion_id, 'AC-001');
  assert.throws(() => createProductLedger({metadata:ledgerMetadata(), traceability:traceability({acceptance_criterion_id:'AC0'}), source_artifacts:[]}), /INVALID_ACCEPTANCE_CRITERION_ID/);
});

test('standalone Seed and G0 preserve the remote identity of a project with encoded spaces', async () => {
  const { stableRepositoryId, resolveArtifactOwner } = await import('../../_refs/shared/repository-contract.mjs');
  const id = stableRepositoryId({ remote_url: 'https://dev.azure.com/Acme/Order%20Entry/_git/Sales%20Orders' });
  assert.equal(id, 'dev.azure.com/acme/order%20entry/_git/sales%20orders');
  const args = { feature: 'orders', scope: 'repository', repository: { repository_id: id, available: true, writable: true },
    execution_host_repository_id: 'github.com/tools/runner' };
  const target = resolveProductLedgerTarget(args);
  assert.equal(target.status, 'resolved');
  assert.equal(target.owner_repository_id, id);
  assert.equal(resolveArtifactOwner({ ...args, artifact_kind: 'project-config' }).owner_repository_id, id);
  for (const bad of ['order entry', '%20', '..%20', 'order%2fentry', 'order%5centry', '%2e%2e', 'order%2520entry', 'order%00entry', 'order%2']) {
    const repository = { ...args.repository, repository_id: `dev.azure.com/acme/${bad}/_git/orders` };
    assert.throws(() => resolveProductLedgerTarget({ ...args, repository }), /explicit stable repository identity/u, bad);
    assert.throws(() => resolveArtifactOwner({ ...args, repository, artifact_kind: 'project-config' }), /explicit stable repository identity/u, bad);
  }
});

test('standalone Seed and project G0 resolve an explicit repository across execution hosts', async () => {
  const { resolveArtifactOwner, assertOwnerWriteTarget } = await import('../../_refs/shared/repository-contract.mjs');
  const id = 'git.example.com/team/subgroup/orders';
  const repository = { repository_id: id, available: true, writable: true };
  const args = { feature: 'orders', scope: 'repository', repository, execution_host_repository_id: 'github.com/tools/runner' };
  const projectOwner = resolveArtifactOwner({ ...args, artifact_kind: 'project-config' });
  const target = resolveProductLedgerTarget(args);
  assert.equal(projectOwner.owner_repository_id, id);
  assert.equal(target.owner_repository_role, 'standalone');
  assert.equal(target.owner_module_id, null);
  assert.equal(target.status, 'resolved');
  assert.equal(target.document_paths.length, 5);
  assert.equal(target.owner_repository_id, projectOwner.owner_repository_id);
  assert.throws(() => assertOwnerWriteTarget({ owner_repository_id: id, current_repository_id: args.execution_host_repository_id, repository_relative_path: target.ledger_relative_path }));
  for (const repository of [undefined, {}, { repository_id: '../orders' }, { repository_id: 'https://host/team/orders' }, { repository_id: 'git.example/team/../orders' }]) {
    assert.throws(() => resolveProductLedgerTarget({ ...args, repository }));
  }
  for (const state of [{ available: false }, { writable: false }, { writable: undefined }]) {
    const denied = resolveProductLedgerTarget({ ...args, repository: { ...repository, ...state } });
    assert.equal(denied.status, 'blocked');
    assert.deepEqual(denied.document_paths, []);
    assert.equal(denied.ledger_relative_path, null);
  }
});

test('current Product readiness requires each implementation, test and passing evidence on its own observed HEAD', async () => {
  const { assessProductLedger } = await import('../../_refs/shared/product-ledger.mjs');
  const repo = 'github.com/sdcorejs/orders';
  const tests = 'github.com/example/test';
  const row = traceability()[0];
  row.test_refs[0].repository_id = tests;
  row.test_refs[0].revision = SHA_B;
  const ledger = createProductLedger({ metadata: ledgerMetadata(), traceability: [row], source_artifacts: [] });
  const revisions = { [repo]: SHA_A, [tests]: SHA_B };
  const assess = (value, heads) => assessProductLedger(value, { repository_revisions: heads });
  assert.equal(assess(ledger, revisions).verdict, 'done');
  const bytes = JSON.stringify(ledger);
  for (const [heads, code] of [[{}, 'CURRENT_REVISION_MISSING'], [{ [repo]: SHA_A }, 'CURRENT_REVISION_MISSING'], [{ ...revisions, [tests]: SHA_A }, 'STALE_REFERENCE']]) {
    const result = assess(ledger, heads);
    assert.equal(result.ready, false);
    assert.ok(result.gaps.some(gap => gap.code === code && gap.acceptance_criterion_id === 'AC-001'));
  }
  assert.equal(JSON.stringify(ledger), bytes);
  const missingImpl = createProductLedger({ metadata: ledgerMetadata(), traceability: traceability({ implementation_refs: [] }), source_artifacts: [] });
  assert.equal(validateProductLedger(missingImpl).ok, true);
  assert.equal(assess(missingImpl, revisions).verdict, 'blocked');
  for (const status of ['partial', 'deferred', 'referenced', 'stale']) {
    const other = createProductLedger({ metadata: ledgerMetadata(), traceability: traceability({ delivery_status: status }), source_artifacts: [] });
    assert.equal(assess(other, revisions).ready, false, status);
  }
  const damaged = structuredClone(ledger);
  damaged.metadata.artifact_hash = APPROVAL_A;
  assert.equal(assess(damaged, revisions).verdict, 'blocked');
});

test('current Product Audit reports stale references on incomplete delivery without advancing the row', async () => {
  const { assessProductLedger } = await import('../../_refs/shared/product-ledger.mjs');
  const owner = 'github.com/sdcorejs/orders';
  const tests = 'github.com/example/test';
  const fields = ['implementation_refs', 'test_refs', 'evidence_refs'];
  for (const status of ['implemented', 'partial']) {
    const row = traceability({ delivery_status: status })[0];
    row.test_refs[0].repository_id = tests;
    const ledger = createProductLedger({ metadata: ledgerMetadata(), traceability: [row], source_artifacts: [] });
    const storedBytes = JSON.stringify(ledger);
    const assess = (revisions) => assessProductLedger(ledger, { repository_revisions: revisions });
    const incomplete = { acceptance_criterion_id: 'AC-001', code: 'DELIVERY_INCOMPLETE', status };
    const fresh = assess({ [owner]: SHA_A, [tests]: SHA_A });
    assert.deepEqual(fresh, { ready: false, verdict: 'partial', gaps: [incomplete] });
    const stale = assess({ [owner]: SHA_B, [tests]: SHA_B });
    assert.deepEqual(stale, { ready: false, verdict: 'partial', gaps: [incomplete, ...fields.map(field => ({
      acceptance_criterion_id: 'AC-001', code: 'STALE_REFERENCE', field, repository_id: field === 'test_refs' ? tests : owner,
    }))] });
    const unknown = assess({ [owner]: SHA_A });
    assert.deepEqual(unknown.gaps, [incomplete, {
      acceptance_criterion_id: 'AC-001', code: 'CURRENT_REVISION_MISSING', field: 'test_refs', repository_id: tests,
    }]);
    assert.equal(JSON.stringify(ledger), storedBytes);
    const incompleteOnly = createProductLedger({ metadata: ledgerMetadata(),
      traceability: traceability({ delivery_status: status, implementation_refs: [], test_refs: [], evidence_refs: [] }), source_artifacts: [] });
    assert.deepEqual(assessProductLedger(incompleteOnly).gaps, [incomplete]);
  }
});

test('Product content review selects a scoped, evidenced decision for a disputed order code', async () => {
  const { BLUEPRINT_AREAS, selectConfirmedBlueprintDecision } = await import('../../_refs/shared/project-blueprint.mjs');
  const owner = 'github.com/example/orders';
  const source = 'docs/order-codes.md';
  const glossary = Buffer.from('The displayed order code is distinct from the internal identifier.');
  const evidence = { kind: 'approved-specification', path: source, sha256: createHash('sha256').update(glossary).digest('hex') };
  const areas = Object.fromEntries(BLUEPRINT_AREAS.map(id => [id, { status: 'gap', reason: 'Outside this review', next_action: 'Ask the owner when in scope' }]));
  areas['api-data'] = { status: 'confirmed', decision: 'Search by display code.', evidence: [evidence] };
  const blueprint = { schema_version: 1, artifact_kind: 'project-blueprint', artifact_id: 'blueprint-orders',
    owner: 'sdcorejs-explore', owner_repository_id: owner, source_revision: SHA_A, project_state: 'existing',
    migration_policy: 'no-automatic-migration', redaction_applied: true, areas };
  const request = { owner_repository_id: owner, path: '.sdcorejs/blueprints/orders.json', area: 'api-data', evidence_bytes: new Map([[source, glossary]]) };
  assert.equal(selectConfirmedBlueprintDecision(blueprint, request)?.decision, 'Search by display code.');
  assert.equal(selectConfirmedBlueprintDecision(blueprint, { ...request, owner_repository_id: 'github.com/example/warehouse' }), null);
  assert.equal(selectConfirmedBlueprintDecision(blueprint, { ...request, evidence_bytes: new Map([[source, Buffer.from('Changed rule')]]) }), null);
  assert.equal(selectConfirmedBlueprintDecision(blueprint, { ...request, area: 'permissions' }), null);
  const observed = structuredClone(blueprint);
  Object.assign(observed.areas['api-data'], { status: 'observed', next_action: 'Confirm with the owner' });
  assert.equal(selectConfirmedBlueprintDecision(observed, request), null);
});

test('Product content review has one reachable rubric for an ambiguous brief and a bounded edit', async () => {
  const ref = '_refs/product/requirements-quality.md';
  for (const file of ['skills/tracks/product/sdcorejs-product.md', 'skills/shared/workflow/review.md']) {
    assert.ok((await readFile(path.join(root, file), 'utf8')).includes(ref), file);
  }
  const guide = await readFile(path.join(root, ref), 'utf8');
  for (const contract of ['user outcome', 'vertical slice', 'observable', 'boundary', 'glossary',
    'selectConfirmedBlueprintDecision', 'independent review', 'self-review', 'Spec']) assert.ok(guide.includes(contract), contract);
  assert.match(guide, /wording.only|editorial/iu);
});

test('Product closure uses observed Seed and Update writes and reads historical v1 partial callers', () => {
  const base = { feature: 'orders', change_ref: 'orders-change' };
  const all = ['prd', 'user_stories', 'acceptance_criteria', 'uat_checklist', 'decisions'];
  const observed = { ...base, mode: 'seed', written_documents: all, ledger_written: true };
  const entries = (args) => buildProductArtifactContext(args).required_with_change.map(({ path }) => path);
  for (const input of [
    { ...observed, written_documents: all.slice(0, 4) },
    { ...observed, written_documents: [...all, 'prd'] },
    { ...observed, written_documents: ['roadmap', ...all.slice(1)] },
    { ...observed, ledger_written: false },
    { ...observed, ledger_written: undefined },
    { ...observed, written_documents: undefined },
    { ...observed, mode: 'audit' },
    { ...observed, mode: 'update', ledger_written: 'yes' },
  ]) assert.throws(() => entries(input), TypeError);
  assert.equal(entries(observed).length, 6);
  assert.deepEqual(entries({ ...observed, mode: 'update', written_documents: ['prd'], ledger_written: false }),
    ['.sdcorejs/product/prds/orders.md']);
  assert.deepEqual(entries({ ...observed, mode: 'update', written_documents: [] }), ['.sdcorejs/docs/product/orders.md']);
  assert.deepEqual(entries({ ...observed, mode: 'update', written_documents: [], ledger_written: false }), []);
  assert.deepEqual(entries({ ...base, written_documents: ['prd'] }),
    ['.sdcorejs/product/prds/orders.md', '.sdcorejs/docs/product/orders.md']);
});

test('Product relationship ledger directs edits to the source and preserves historical unique text', async () => {
  const skill = await readProductModeGuide('full-seed');
  const body = skill.split('## Ledger Template')[1];
  assert.doesNotMatch(body, /^## (?:Requirement Contract|UAT Checklist|Business Goal|Users And Scenarios|Decisions)$/mu);
  assert.match(body, /Traceability Map/u);
  assert.match(body, /AC-001/u);
  assert.match(body, /UAT[^\n]*ref/iu);
  assert.match(skill, /preserve[^\n]*unique historical text/iu);
  assert.match(skill, /conflict[^.\n]*Spec/iu);
  assert.doesNotMatch(skill, /Resolve every Product read through/u);
});

test('Product mode entry loads one ledger metadata example and refers to the shared closure contract', async () => {
  const skill = await readProductModeGuide('full-seed');
  const contract = await readFile(path.join(root, '_refs/shared/product-ledger.md'), 'utf8');
  const outputRules = (await readProductModeGuide('feature-sources')).split('## Output Path')[1].split('## Legacy Layout Compatibility')[0];
  assert.equal((skill.match(/^artifact_kind: product-ledger$/gmu) ?? []).length, 1);
  assert.doesNotMatch(outputRules, /^(?:artifact_context:|  required_with_change:)/mu);
  assert.match(outputRules, /_refs\/shared\/product-ledger\.md#lifecycle-metadata/u);
  assert.match(contract, /^## Lifecycle Metadata$/mu);
  assert.match(outputRules, /buildProductArtifactContext/u);
  assert.match(outputRules, /observed|successful write/iu);
});

const compactScope = { story_ids: ['US1'], scope_confirmed: true, risk: 'low', conflicts: [] };
const compactOwner = { scope: 'repository', feature: 'orders', repository: { repository_id: 'github.com/acme/orders', available: true, writable: true }, execution_host_repository_id: 'github.com/tools/runner' };
const fullPaths = resolveProductLedgerTarget(compactOwner);
const compactPrdPath = fullPaths.metadata_paths.prd_path;
const compactMarker = '<!-- sdcorejs-product:compact-v1 -->';
const compactSections = {
  user_stories: '| US1 | Find an order by its display code. |',
  acceptance_criteria: '| AC-001 | Match the display code. |\n| AC-002 | Ignore the internal row ID. |\n| AC-003 | Keep the current visibility scope. |',
  uat_checklist: 'UAT-1. Search for a known display code and check the visible row.',
  decisions: 'D-014. Keep the current visibility scope.',
};
const compactAnchor = key => 'product-' + key.replaceAll('_', '-');
function compactPrd() {
  const header = ['---', 'artifact_id: product-doc:prd:orders', 'artifact_kind: product-doc', 'change_ref: totals',
    'source_spec: .sdcorejs/specs/product/orders.md', 'source_plan: none', 'commit_policy: with-change', 'owner: sdcorejs-product', '---'];
  return [...header, '', compactMarker, '# Orders', 'Only search orders visible to this customer.',
    ...Object.entries(compactSections).flatMap(([category, body]) => ['', '## Search ' + category + ' <a id="' + compactAnchor(category) + '"></a>', '', body]), ''].join('\n');
}
function compactLedger() {
  const metadata = ledgerMetadata({ change_ref: 'totals', owner_repository_id: compactOwner.repository.repository_id });
  for (const field of Object.keys(fullPaths.metadata_paths)) if (field !== 'prd_path') delete metadata[field];
  return createProductLedger({ metadata, traceability: ['AC-001','AC-002','AC-003'].map(id => traceability({ acceptance_criterion_id: id })[0]), source_artifacts: [] });
}
const compactLedgerMarkdown = ledger => [
  '---', ...Object.entries(ledger.metadata).map(([key, value]) => key + ': ' + JSON.stringify(value)),
  '---', '# Orders ledger', '', 'Traceability and evidence', JSON.stringify(ledger.traceability), '',
].join('\n');
const compactFiles = () => new Map([[compactPrdPath, Buffer.from(compactPrd())], [fullPaths.ledger_relative_path, Buffer.from(compactLedgerMarkdown(compactLedger()))]]);

test('compact Seed selects one physical document only with an opted-in single low-risk story and an observed owner inventory', () => {
  const target = (files, compact) => resolveProductLedgerTarget({ ...compactOwner, files, compact });
  const selected = target({}, compactScope);
  assert.deepEqual(selected.document_paths, [compactPrdPath]);
  assert.deepEqual(selected.metadata_paths, { prd_path: compactPrdPath });
  assert.equal(selected.layout, 'compact');
  assert.throws(() => target(undefined, compactScope), /inventory/i);
  for (const facts of [undefined, {}, { ...compactScope, story_ids: [] }, { ...compactScope, story_ids: ['US1', 'US2'] },
    { ...compactScope, scope_confirmed: false }, { ...compactScope, risk: 'unknown' }, { ...compactScope, conflicts: ['visibility disputed'] }]) {
    assert.deepEqual(target({}, facts).document_paths, fullPaths.document_paths);
  }
  for (const existing of [compactPrdPath, fullPaths.ledger_relative_path, fullPaths.metadata_paths.decisions_path, 'product/user-stories/orders.md']) {
    assert.deepEqual(target({ [existing]: '# Existing owner text' }, compactScope).document_paths, fullPaths.document_paths, existing);
  }
  assert.equal(target(compactFiles(), undefined).layout, 'compact', 'Update keeps the existing representation');
  assert.equal(target(compactFiles(), { ...compactScope, risk: 'high' }).status, 'blocked', 'expand the existing compact source before changing scope');
});

test('compact Seed closes two real Product files for three criteria and supplies Design with reopenable references', async () => {
  const { resolveProductDocumentSources } = await import('../../_refs/shared/product-ledger.mjs');
  const files = compactFiles();
  const resolved = resolveProductDocumentSources({ feature: 'orders', files: Array.from(files, ([path, content]) => ({ path, content })) });
  for (const [category, body] of Object.entries(compactSections)) {
    const source = resolved.sources.find(s => s.category === category);
    assert.equal(source.readPath, compactPrdPath, category);
    assert.equal(source.writePath, compactPrdPath);
    assert.equal(source.anchor, compactAnchor(category));
    assert.ok(files.get(source.readPath).includes(Buffer.from(body)));
  }
  const ledger = compactLedger();
  assert.equal(ledger.metadata.schema_version, 1);
  assert.equal(validateProductLedger(ledger).ok, true);
  assert.equal(fixtureArtifactHash(ledger), ledger.metadata.artifact_hash);
  const request = { mode: 'seed', feature: 'orders', change_ref: 'totals', compact: compactScope, files, ledger_written: true, written_documents: ['prd'] };
  assert.deepEqual(buildProductArtifactContext(request).required_with_change.map(row => row.path), [...files.keys()]);
  for (const invalid of [{ files: new Map([[compactPrdPath, compactPrd()]]) }, { ledger_written: false }, { written_documents: ['prd','decisions'] },
    { compact: { ...compactScope, story_ids: ['US2'] } }, { files: new Map([[compactPrdPath, compactPrd()], [fullPaths.ledger_relative_path, '# Wrong ledger']]) }]) {
    assert.throws(() => buildProductArtifactContext({ ...request, ...invalid }), /compact|observed|ledger/i);
  }
});

test('compact Seed refuses empty, hidden, duplicate and conflicting editable section sources', async () => {
  const { resolveProductDocumentSources } = await import('../../_refs/shared/product-ledger.mjs');
  const candidate = compactPrd();
  const uat = '## Search uat_checklist <a id="product-uat-checklist"></a>';
  for (const [label, change] of [
    ['empty', candidate.replace(compactSections.uat_checklist, '')],
    ['quoted', candidate.replace(uat, '> ' + uat)],
    ['fenced', candidate.replace(uat, '~~~~markdown\n' + uat + '\n~~~\n' + uat + '\n~~~~')],
    ['duplicate', candidate + '\n' + uat + '\nmanual review\n'],
    ['comment', candidate.replace(uat, '<!--\n' + uat + '\n-->')],
  ]) {
    const result = resolveProductDocumentSources({ feature: 'orders', files: { [compactPrdPath]: change } });
    assert.equal(result.status, 'blocked', label);
  }
  const files = compactFiles();
  files.set(fullPaths.metadata_paths.acceptance_criteria_path, '# Separate requirements\nAC-001. Search all rows.');
  const mixed = resolveProductDocumentSources({ feature: 'orders', files });
  assert.equal(mixed.status, 'blocked');
  assert.equal(mixed.sources.find(s => s.category === 'acceptance_criteria').readPath, fullPaths.metadata_paths.acceptance_criteria_path);
  assert.equal(resolveProductLedgerTarget({ ...compactOwner, files, compact: compactScope }).status, 'blocked');
});

test('compact sources, Seed closure and expansion exclude raw HTML example sections', async () => {
  const { resolveProductDocumentSources, planProductCompactExpansion } = await import('../../_refs/shared/product-ledger.mjs');
  const heading = '## Search uat_checklist <a id="product-uat-checklist"></a>';
  const sample = heading + '\n\n' + compactSections.uat_checklist;
  const files = compactFiles();
  const close = () => buildProductArtifactContext({feature:'orders',change_ref:'totals',mode:'seed',compact:compactScope,
    files,ledger_written:true,written_documents:['prd']});
  for (const tag of ['textarea','pre','style']) {
    const literal = '<' + tag + '>\n' + sample + '\n</' + tag + '>';
    files.set(compactPrdPath, compactPrd().replace(sample, literal));
    const sources = resolveProductDocumentSources({feature:'orders', files});
    assert.equal(sources.sources.find(source => source.category === 'uat_checklist').status, 'blocked', tag);
    assert.throws(close, /compact/iu, tag);
    assert.equal(planProductCompactExpansion({feature:'orders',files}).status, 'blocked');
    // An actual tag in <pre> still supplies an HTML ID. The raw-text elements expose only literal text.
    const exampleHeading = tag === 'pre' ? heading.replace('id="product-uat-checklist"', 'id="sample-uat"') : heading;
    const inside = '<' + tag + '>\n[sample](manual.md)\n' + exampleHeading + '\n</' + tag + '>';
    files.set(compactPrdPath, compactPrd().replace(compactSections.user_stories, compactSections.user_stories + '\n\n' + inside));
    assert.equal(close().required_with_change.length, 2);
    const plan = planProductCompactExpansion({feature:'orders',files});
    assert.equal(plan.status, 'ready');
    assert.ok(plan.writes.find(row => row.path === fullPaths.metadata_paths.user_stories_path).bytes.includes(Buffer.from(inside)));
  }
  files.set(compactPrdPath, compactPrd().replace(heading, '<strong>Manual verification</strong>\n' + heading));
  assert.equal(close().required_with_change.length, 2);
});

test('compact inputs exclude list-fenced examples through source lookup, closure and expansion', async () => {
  const { resolveProductDocumentSources, planProductCompactExpansion } = await import('../../_refs/shared/product-ledger.mjs');
  const uat = '## Search uat_checklist <a id="product-uat-checklist"></a>\n\n' + compactSections.uat_checklist;
  const files = compactFiles();
  const close = () => buildProductArtifactContext({feature:'orders',change_ref:'totals',mode:'seed',compact:compactScope,
    files,ledger_written:true,written_documents:['prd']});
  for (const [open, indent] of [['- ~~~~markdown', '  '], ['1. ~~~~markdown', '   '], ['- Example\n  ~~~~markdown', '  '],
    ['- - ~~~~markdown', '    '], ['> - ~~~~markdown', '>   '], ['- > ~~~~markdown', '  > ']]) {
    const sample = open + '\n' + uat.split('\n').map(line => indent + line).join('\n') + '\n' + indent + '~~~~\n';
    files.set(compactPrdPath, compactPrd().replace(uat, '') + '\n' + sample);
    assert.equal(resolveProductDocumentSources({feature:'orders',files}).status, 'blocked', open);
    assert.throws(close, /compact/iu, open);
    assert.deepEqual(planProductCompactExpansion({feature:'orders',files}).writes, [], open);
    // An example in a real section moves verbatim. Both explicit close and leaving the list end a fence.
    for (const end of [indent + '~~~~\n', '']) {
      const literal = open + '\n' + indent + '[literal](leave.md)\n' + end;
      files.set(compactPrdPath, compactPrd().replace(compactSections.user_stories, compactSections.user_stories + '\n\n' + literal + '\nOpen [guide](guide.md).'));
      assert.equal(close().required_with_change.length, 2, open);
      const plan = planProductCompactExpansion({feature:'orders',files});
      assert.equal(plan.status, 'ready', open);
      const moved = plan.writes.find(row => row.path === fullPaths.metadata_paths.user_stories_path).bytes.toString();
      assert.ok(moved.includes(literal) && moved.includes('[guide](../prds/guide.md)'), open);
    }
  }
  const mixed = compactPrd().replace(uat, '') + '\n- ~~~markdown\n  Example\n<textarea>\n' + uat + '\n</textarea>\n';
  files.set(compactPrdPath, mixed);
  assert.equal(resolveProductDocumentSources({feature:'orders',files}).status, 'blocked', 'a dedent begins a real raw HTML block');
  files.set(compactPrdPath, compactPrd());
  const {metadata, ...graph} = compactLedger();
  const header = compactLedgerMarkdown({metadata, ...graph}).split('\n---\n')[0] + '\n---\n';
  const graphBlock = '~~~json\n' + JSON.stringify(graph) + '\n~~~\n';
  const literalGraph = '- ````markdown\n' + graphBlock.trimEnd().split('\n').map(line => '  ' + line).join('\n') + '\n  ````\n';
  files.set(fullPaths.ledger_relative_path, header + literalGraph);
  assert.throws(close, /ledger/iu);
  files.set(fullPaths.ledger_relative_path, header + literalGraph + '\n' + graphBlock);
  assert.equal(close().required_with_change.length, 2);
});

test('compact Seed verifies the visible criterion declarations against the persisted v1 graph', () => {
  const files = compactFiles();
  const close = () => buildProductArtifactContext({feature:'orders',change_ref:'totals',mode:'seed',compact:compactScope,
    files,ledger_written:true,written_documents:['prd']});
  for (const text of [
    'AC-023. Another feature.',
    '| AC-001 | See AC-002 and AC-003 for related work. |',
    compactSections.acceptance_criteria + '\n- AC-004. One more condition.',
    compactSections.acceptance_criteria.replace('AC-003', 'AC-002'),
    'AC-001. Match the code.\n<!--\nAC-002. Example.\n-->\n~~~md\nAC-003. Example.\n~~~',
  ]) {
    files.set(compactPrdPath, compactPrd().replace(compactSections.acceptance_criteria, text));
    assert.throws(close, /criteri/iu, text);
  }
  files.set(compactPrdPath, compactPrd().replace(compactSections.acceptance_criteria,
    '- **AC-001**. Link AC-002.\n2. `AC-002` Observable result.\n### AC-003. Client boundary'));
  assert.equal(close().required_with_change.length, 2);
});

test('compact repair reopens moved Markdown links at their original content and keeps literal examples intact', async () => {
  const { planProductCompactExpansion } = await import('../../_refs/shared/product-ledger.mjs');
  const files = compactFiles();
  const section = [
    'US1. [criteria](#product-acceptance-criteria) and [terms](./order-glossary.md#codes "Glossary").',
    '![sample](<images/order (v2).png>) and [external](https://example.org/a).',
    'See `[literal](./leave.md)`.',
    '~~~markdown', '[snippet](./stay.md)', '~~~',
  ].join('\r\n');
  const content = compactPrd().replaceAll('\n', '\r\n').replace(compactSections.user_stories, section);
  files.set(compactPrdPath, content);
  const getPlan = () => planProductCompactExpansion({feature: 'orders', files});
  const plan = getPlan();
  assert.equal(plan.status, 'ready', JSON.stringify(plan.blockers));
  const story = plan.writes.find(row => row.path === fullPaths.metadata_paths.user_stories_path);
  const base = 'https://repo.invalid/' + story.path;
  const text = story.bytes.toString();
  const acURL = new URL(text.match(/\[criteria\]\(([^)]+)\)/u)[1], base);
  const acPage = plan.writes.find(row => '/' + row.path === acURL.pathname);
  assert.ok(acPage?.bytes.includes(Buffer.from(compactSections.acceptance_criteria.replaceAll('\n', '\r\n'))), 'the link opens the acceptance criteria');
  if (acURL.hash) assert.ok(acPage.bytes.includes(Buffer.from('id="' + acURL.hash.slice(1) + '"')));
  assert.equal(new URL(text.match(/\[terms\]\(([^ ]+) "Glossary"\)/u)[1], base).href,
    new URL('./order-glossary.md#codes', 'https://repo.invalid/' + compactPrdPath).href);
  assert.equal(new URL(text.match(/!\[sample\]\(<([^>]+)>\)/u)[1], base).href,
    new URL('images/order (v2).png', 'https://repo.invalid/' + compactPrdPath).href);
  for (const literal of ['[external](https://example.org/a)', '`[literal](./leave.md)`', '~~~markdown\r\n[snippet](./stay.md)\r\n~~~']) assert.ok(text.includes(literal), literal);
  files.set(story.path, story.bytes);
  assert.equal(getPlan().status, 'ready');
  assert.ok(!getPlan().writes.some(row => row.path === story.path));
});

test('compact repair returns an empty plan for links whose relocated meaning is unresolved', async () => {
  const { planProductCompactExpansion } = await import('../../_refs/shared/product-ledger.mjs');
  for (const [story, extra] of [
    ['US1. Read the [terms][words].', '[words]: ./glossary.md'],
    ['US1. Read the [notes](#some-local-heading).', ''],
    ['US1. [Read terms](\n./glossary.md\n)', ''],
  ]) {
    const files = compactFiles();
    files.set(compactPrdPath, compactPrd().replace(compactSections.user_stories, story) + extra);
    const plan = planProductCompactExpansion({feature: 'orders', files});
    assert.equal(plan.status, 'blocked', story);
    assert.deepEqual(plan.writes, []);
    assert.match(plan.blockers.join(' '), /link|reference|fragment/iu);
  }
});

test('compact repair checks links left in the PRD and ordinary indented list items in a moved story', async () => {
  const { planProductCompactExpansion } = await import('../../_refs/shared/product-ledger.mjs');
  const withStory = compactPrd().replace(compactSections.user_stories, [
    'US1. Find the order.', '### Eligibility', '- Rules',
    '    - Open the [glossary](./glossary.md).', '    - Then read the [policy](./policy.md).', '',
    '<!-- retained example [see](./literal.md) -->',
  ].join('\n'));
  const files = compactFiles();
  const getPlan = () => planProductCompactExpansion({feature: 'orders', files});
  files.set(compactPrdPath, withStory.replace('# Orders', '# Orders\nRead the [eligibility rule](#eligibility).'));
  const unsafe = getPlan();
  assert.equal(unsafe.status, 'blocked', 'a retained PRD link would lose its implicit heading');
  assert.deepEqual(unsafe.writes, []);
  files.set(compactPrdPath, withStory.replace('# Orders', '# Orders\nBack to [orders](#orders).'));
  const plan = getPlan();
  assert.equal(plan.status, 'ready', JSON.stringify(plan.blockers));
  const story = plan.writes.find(row => row.path === fullPaths.metadata_paths.user_stories_path);
  const text = story.bytes.toString();
  const target = text.match(/\[glossary\]\(([^)]+)\)/u)[1];
  assert.equal(new URL(target, 'https://repo.invalid/' + story.path).href, new URL('./glossary.md', 'https://repo.invalid/' + compactPrdPath).href);
  assert.ok(text.includes('[policy](../prds/policy.md)'));
  assert.ok(text.includes('<!-- retained example [see](./literal.md) -->'));
});

function compactExpansionWith(story, lead = '') {
  const files = compactFiles();
  files.set(compactPrdPath, compactPrd().replace('# Orders', '# Orders\n\n' + lead)
    .replace(compactSections.user_stories, compactSections.user_stories + '\n\n' + story));
  return import('../../_refs/shared/product-ledger.mjs').then(({planProductCompactExpansion}) =>
    planProductCompactExpansion({feature:'orders', files}));
}

for (const [name, story, lead] of [
  ['paragraph indentation', 'Read the printed documentation.\n    Then [manual](manual.md).', ''],
  ['wrapped reference definition', 'Read [guide][the manual].', '[the\nmanual]: manual.md'],
  ['escaped reference definition', String.raw`Read [guide][the\]manual].`, String.raw`[the\]manual]: manual.md`],
  ['multiline inline code', 'Use `a multi-line\n[example](sample.md)` then [read](manual.md).', ''],
]) {
  test('compact Markdown boundaries withhold uncertain expansion for ' + name, async () => {
    const result = await compactExpansionWith(story, lead);
    assert.equal(result.status, 'blocked');
    assert.deepEqual(result.writes, []);
    assert.match(result.blockers.join(' '), /link|reference|code/iu);
  });
}

for (const [name, closing] of [['implicit', ''], ['explicit', '> ~~~\n']]) {
  test('compact Markdown boundaries preserve literal quoted code and reopen links after an ' + name + ' fence end', async () => {
    const story = '> ~~~markdown\n> [literal](sample.md)\n' + closing + '\nOpen [manual](manual.md).';
    const result = await compactExpansionWith(story);
    assert.equal(result.status, 'ready', JSON.stringify(result.blockers));
    const page = result.writes.find(row => row.path === fullPaths.metadata_paths.user_stories_path);
    const body = page.bytes.toString();
    assert.ok(body.includes('> [literal](sample.md)'));
    const link = body.match(/\[manual\]\(([^)]+)\)/u)[1];
    assert.equal(new URL(link, 'https://repo.invalid/' + page.path).href,
      new URL('manual.md', 'https://repo.invalid/' + compactPrdPath).href);
  });
}

for (const format of ['fenced', 'historical']) {
  test('compact Markdown boundaries require a visible signed ' + format + ' ledger graph', () => {
    const ledger = compactLedger();
    const text = compactLedgerMarkdown(ledger);
    const header = text.slice(0, text.indexOf('\n---\n') + 5);
    const {metadata, ...graph} = ledger;
    const body = format === 'fenced' ? '~~~json\n' + JSON.stringify(graph) + '\n~~~\n' :
      'Traceability and evidence\n' + JSON.stringify(graph.traceability) + '\n';
    const files = compactFiles();
    const close = bodyText => {
      files.set(fullPaths.ledger_relative_path, header + bodyText);
      return buildProductArtifactContext({feature:'orders',change_ref:'totals',mode:'seed',compact:compactScope,
        files,ledger_written:true,written_documents:['prd']});
    };
    const hidden = '<!-- previous draft\n' + body + '-->\n';
    assert.throws(() => close(hidden), /ledger/iu);
    for (const current of [body, hidden + body, '~~~~example\n<!--\n~~~~\n' + body, 'Use `<!--` in an example.\n\n' + body]) {
      assert.equal(close(current).required_with_change.length, 2);
    }
    const rawExamples = ['pre','textarea','script','style'].map(tag => '<' + tag + '>\n\n' + body + '\n</' + tag + '>\n');
    for (const example of [...rawExamples, '<div>\n' + body + '</div>\n', '<widget>\n' + body + '</widget>\n', '<?example\n' + body + '?>\n']) {
      assert.throws(() => close(example), /ledger/iu);
      assert.equal(close(example + '\n' + body).required_with_change.length, 2);
    }
  });
}

test('compact Markdown boundaries rebase a unique retained explicit heading and block duplicate anchors', async () => {
  const {planProductCompactExpansion} = await import('../../_refs/shared/product-ledger.mjs');
  const content = compactPrd().replace(compactSections.user_stories, compactSections.user_stories +
    '\nRead [requirements](#requirements) and the [glossary](./glossary.md).') +
    '\n## Requirements <a id="requirements"></a>\nLocal requirements.\n';
  const plan = text => planProductCompactExpansion({feature:'orders',files:new Map([[compactPrdPath,text]])});
  const result = plan(content);
  assert.equal(result.status, 'ready', JSON.stringify(result.blockers));
  const story = result.writes.find(row => row.path === fullPaths.metadata_paths.user_stories_path);
  const prd = result.writes.find(row => row.path === compactPrdPath);
  for (const [label, dest] of [['requirements', '#requirements'], ['glossary', './glossary.md']]) {
    const target = story.bytes.toString().split('[' + label + '](')[1].split(')')[0];
    assert.equal(new URL(target, 'https://repo.invalid/' + story.path).href, new URL(dest, 'https://repo.invalid/' + prd.path).href);
  }
  assert.ok(prd.bytes.includes(Buffer.from('<a id="requirements"></a>\nLocal requirements.')));
  for (const anchor of ['<a id="requirements"></a>', "<span id='requirements'>Again</span>", '<a name=requirements>Again</a>']) {
    const duplicate = plan(content.replace(compactSections.decisions, compactSections.decisions + '\n' + anchor));
    assert.equal(duplicate.status, 'blocked', anchor);
    assert.deepEqual(duplicate.writes, []);
  }
});

test('compact repair verifies the persisted ledger graph and its original hash before closing writes', () => {
  const ledger = compactLedger();
  const text = compactLedgerMarkdown(ledger);
  const header = text.slice(0, text.indexOf('\n---\n') + 5);
  const {metadata, ...graph} = ledger;
  const fenced = (graph, fm = header) => fm + '\n# Orders\n\n~~~json\n' + JSON.stringify(graph, null, 2) + '\n~~~\n';
  function close(bytes) {
    const files = compactFiles();
    files.set(fullPaths.ledger_relative_path, Buffer.from(bytes));
    return buildProductArtifactContext({mode: 'seed', feature:'orders', change_ref:'totals', compact:compactScope, files, written_documents:['prd'], ledger_written:true});
  }
  assert.equal(close(fenced(graph)).required_with_change.length, 2);
  assert.equal(close(fenced(ledger)).required_with_change.length, 2, 'matching embedded metadata');
  assert.equal(close(text).required_with_change.length, 2, 'historical inline row encoding');
  const oldRows = structuredClone(graph);
  oldRows.traceability[0].acceptance_criterion_id = 'AC-1';
  const oldHash = fixtureArtifactHash({metadata, ...oldRows});
  assert.equal(close(fenced(oldRows, header.replace(metadata.artifact_hash, oldHash))).required_with_change.length, 2, 'historical identity hashes the original v1 bytes');
  const emptyGraph = {...graph, traceability:[]};
  for (const [name, bytes] of [
    ['header only', header], ['hash-shaped string', header.replace(metadata.artifact_hash, 'sha256:v1:' + '0'.repeat(64))],
    ['stale body', fenced(oldRows)], ['hash-correct invalid graph', fenced(emptyGraph, header.replace(metadata.artifact_hash, fixtureArtifactHash({metadata, ...emptyGraph})))],
    ['metadata override', fenced({...graph, metadata:{...metadata, owner_repository_id:'wrong'}})], ['unclosed payload', fenced(graph).replace(/~~~\n$/u, '')],
    ['duplicate payload', fenced(graph) + '\n~~~json\n' + JSON.stringify(graph) + '\n~~~\n'],
  ]) {
    assert.throws(() => close(bytes), /ledger/iu, name);
  }
});

test('compact proof at a Markdown block boundary excludes legacy markers inside a multiline code span', () => {
  const ledger = compactLedger();
  const {metadata, ...graph} = ledger;
  const source = compactLedgerMarkdown(ledger);
  const header = source.slice(0, source.indexOf('\n---\n') + 5);
  const rows = 'Traceability and evidence\n' + JSON.stringify(ledger.traceability) + '\n';
  const fence = '~~~json\n' + JSON.stringify(graph) + '\n~~~\n';
  const inventory = compactFiles();
  function close(body) {
    inventory.set(fullPaths.ledger_relative_path, header + body);
    return buildProductArtifactContext({feature:'orders',change_ref:'totals',mode:'seed',compact:compactScope,
      files:inventory,ledger_written:true,written_documents:['prd']});
  }
  const hidden = 'A literal ``sample\n' + rows + 'ends`` here.\n';
  const inlineComment = 'A literal ``sample\nwords <!-- old --> here\n' + rows + 'ends`` here.\n';
  const firstLineComment = 'A literal ``sample <!-- inline --> here\n' + rows + 'ends`` here.\n';
  for (const sample of [hidden, inlineComment, firstLineComment, 'Prior paragraph\n' + rows]) assert.throws(() => close(sample), /ledger/iu);
  for (const body of [rows, '# Traceability\n' + rows, 'Prior paragraph\n\n' + rows, hidden + '\n' + rows, hidden + '\n' + fence]) {
    assert.equal(close(body).required_with_change.length, 2);
  }
});

test('compact Seed expansion preserves IDs, existing text, anchors and bytes on interrupted retries', async () => {
  const { planProductCompactExpansion, resolveProductDocumentSources } = await import('../../_refs/shared/product-ledger.mjs');
  const files = compactFiles();
  const priorLedger = Buffer.from(files.get(fullPaths.ledger_relative_path));
  const plan = planProductCompactExpansion({ feature: 'orders', files });
  assert.equal(plan.status, 'ready');
  assert.deepEqual(plan.writes.map(file => file.path).sort(), [...fullPaths.document_paths].sort());
  for (const [category, text] of Object.entries(compactSections)) {
    const split = plan.writes.find(file => file.path === fullPaths.metadata_paths[category + '_path']);
    assert.ok(split.bytes.includes(Buffer.from(text)));
    assert.equal(split.expected_sha256, null);
  }
  const migratedPrd = plan.writes.find(file => file.path === compactPrdPath);
  assert.equal(migratedPrd.expected_sha256, createHash('sha256').update(files.get(compactPrdPath)).digest('hex'));
  assert.match(migratedPrd.bytes.toString(), /Only search orders visible to this customer/);
  assert.match(migratedPrd.bytes.toString(), /<a id="product-user-stories"><\/a>/);
  assert.doesNotMatch(migratedPrd.bytes.toString(), /Find an order by its display code|sdcorejs-product:compact-v1/);
  const split = plan.writes.find(file => file.path !== compactPrdPath);
  files.set(split.path, split.bytes);
  const resumed = planProductCompactExpansion({ feature: 'orders', files });
  assert.equal(resumed.status, 'ready');
  assert.ok(!resumed.writes.some(file => file.path === split.path));
  files.set(split.path, Buffer.from('Independent changes'));
  assert.deepEqual(planProductCompactExpansion({ feature: 'orders', files }).writes, []);
  for (const file of plan.writes) files.set(file.path, file.bytes);
  assert.equal(resolveProductDocumentSources({ feature: 'orders', files }).sources.filter(s => s.readPath === compactPrdPath).length, 1);
  assert.deepEqual(files.get(fullPaths.ledger_relative_path), priorLedger);
});

test('compact Seed routes a new ticket conflict through expansion without overwriting the PRD or promoting a proposal', async () => {
  const { createTicketSnapshot, readTicketSnapshot, compareTicketSnapshots } = await import('../../_refs/product/ticket-intake.mjs');
  const { planProductCompactExpansion } = await import('../../_refs/shared/product-ledger.mjs');
  const { intake } = await import('./fixtures/ticket-intake-inputs.mjs');
  const files = compactFiles();
  const initial = createTicketSnapshot(intake());
  files.set(initial.snapshot.path, initial.files[0].bytes);
  const pending = { source_refs: ['description', 'comment:comment-1'], effect: 'The search field is disputed.', recommendation: 'Ask Spec which field to retain.' };
  const context = { ...compactOwner, current_repository_id: compactOwner.repository.repository_id, files,
    authorization: { source: 'explicit-user', reference: 'Record the proposal', owner_repository_id: compactOwner.repository.repository_id, path: fullPaths.metadata_paths.decisions_path } };
  const capture = createTicketSnapshot({ ...intake(), conflicts: [pending] }, context);
  assert.deepEqual(capture.files[0].bytes, initial.files[0].bytes);
  assert.ok(capture.conflict_review.blockers.includes('DECISIONS_EXPANSION_REQUIRED'));
  assert.equal(capture.conflict_review.write, null);
  const refresh = compareTicketSnapshots(initial.snapshot, capture.snapshot, { ...context, conflicts: [pending] });
  assert.equal(refresh.conflict_review.write, null);
  assert.ok(refresh.conflict_review.blockers.includes('DECISIONS_EXPANSION_REQUIRED'));
  assert.equal(files.get(compactPrdPath).toString(), compactPrd());
  for (const file of planProductCompactExpansion({ feature: 'orders', files }).writes) files.set(file.path, file.bytes);
  const after = createTicketSnapshot({ ...intake(), conflicts: [pending] }, context);
  assert.equal(after.conflict_review.status, 'ready');
  assert.equal(after.conflict_review.write.path, fullPaths.metadata_paths.decisions_path);
  assert.ok(after.conflict_review.write.bytes.includes(Buffer.from(compactSections.decisions)));
  assert.equal(readTicketSnapshot(initial.files[0].bytes, initial.snapshot.path).requirements[0].proposed_acceptance_criteria[0].status, 'proposed');
});

test('compact Seed reaches Product, Design and reports through the shared source resolver', async () => {
  const [product, design, report] = await Promise.all(['skills/tracks/product/sdcorejs-product.md','skills/tracks/design/sdcorejs-design.md','_refs/product/traceability-report.md']
    .map(file => readFile(path.join(root, file), 'utf8')));
  assert.match(product, /_refs\/product\/compact-seed\.md/u);
  assert.match(design, /resolveProductDocumentSources/u);
  assert.match(design, /compact-seed\.md/u);
  assert.match(report, /anchor/iu);
});

test('compact preview loads a short guide and defers on-disk lifecycle and expansion to writes', async () => {
  const product = await readFile(path.join(root, 'skills/tracks/product/sdcorejs-product.md'), 'utf8');
  const protocols = product.split('## Shared Protocols')[1].split('## Purpose')[0];
  assert.match(protocols, /in-chat preview/iu);
  assert.match(protocols, /before.*(?:writ|sav).*artifact-lifecycle\.md/iu);
  const guide = await readFile(path.join(root, '_refs/product/compact-seed.md'), 'utf8');
  assert.ok(Buffer.byteLength(guide) <= 3000, 'the first-use compact guide includes its executable PRD sample within 3000 bytes');
  assert.match(guide, /resolveProductDocumentSources/u);
  assert.doesNotMatch(guide, /expected_sha256|planProductCompactExpansion|buildProductArtifactContext/u);
  const writeRef = guide.match(/\]\((compact-seed-write\.md)\)/u)?.[1];
  assert.ok(writeRef, 'the save and expansion route is reachable from the preview');
  const writes = await readFile(path.join(root, '_refs/product', writeRef), 'utf8');
  for (const fact of ['buildProductArtifactContext', 'planProductCompactExpansion', 'expected_sha256', 'readTicketSnapshot']) {
    assert.ok(writes.includes(fact), `durable route retains ${fact}`);
  }
});

test('the documented compact example closes with its stable story ID in ordinary prose', async () => {
  const guide = await readFile(path.join(root, '_refs/product/compact-seed.md'), 'utf8');
  const example = guide.split('\u0060\u0060\u0060markdown\n')[1].split('\n\u0060\u0060\u0060')[0];
  const files = compactFiles();
  const ledger = compactLedger();
  files.set(fullPaths.ledger_relative_path, compactLedgerMarkdown(createProductLedger({
    ...ledger, metadata: {...ledger.metadata, change_ref:'orders-search'}, traceability: ledger.traceability.slice(0, 1),
  })));
  files.set(compactPrdPath, example + '\n');
  const close = () => buildProductArtifactContext({ feature: 'orders', change_ref: 'orders-search', mode: 'seed', compact: compactScope,
    files, written_documents: ['prd'], ledger_written: true });
  assert.equal(close().required_with_change.length, 2);
  files.set(compactPrdPath, files.get(compactPrdPath).replace('US1.', 'US10.'));
  assert.throws(close, /story/iu);
  files.set(compactPrdPath, example);
  files.set(fullPaths.ledger_relative_path, '---\nartifact_kind: product-ledger\nartifact_id: product-ledger:orders\nchange_ref: totals\nprd_path: ' + compactPrdPath + '\n---\n');
  assert.throws(close, /ledger/iu);
});

test('the in-chat Product preview opens its entire draft through the ordinary source reader and repairs it in memory', async () => {
  const { resolveProductDocumentSources } = await import('../../_refs/shared/product-ledger.mjs');
  const skill = await readFile(path.join(root, 'skills/tracks/product/sdcorejs-product.md'), 'utf8');
  const ref = skill.match(/in-chat[^\n]*?\x60(_refs\/product\/compact-seed\.md)\x60/iu)?.[1];
  assert.ok(ref, 'the Product entry routes a preview to the complete compact template');
  const guide = await readFile(path.join(root, ref), 'utf8');
  const template = guide.match(/\x60{3}markdown\n([\s\S]*?)\n\x60{3}/u)[1];
  const ownerFiles = new Map();
  const selected = resolveProductLedgerTarget({...compactOwner, files:ownerFiles, compact:compactScope});
  const preview = draft => resolveProductDocumentSources({feature:compactOwner.feature, files:new Map(ownerFiles).set(selected.metadata_paths.prd_path, draft)});
  const isCompact = draft => draft.status === 'resolved' && draft.layout === 'compact' &&
    draft.sources.filter(source => source.state === 'compact-section').length === 4;
  for (const invalid of ['# Draft\n## Goals\nCount the records.', template.slice(template.indexOf(compactMarker)),
    template.replace(/(?<=id="product-decisions"><\/a>\n)[^\n]+/u, '<!-- no decisions -->')]) {
    assert.equal(isCompact(preview(invalid)), false);
  }
  assert.equal(isCompact(preview(template)), true);
  assert.deepEqual([...selected.document_paths, selected.ledger_relative_path], [compactPrdPath, fullPaths.ledger_relative_path]);
  assert.equal(ownerFiles.size, 0);
});

test('a compact draft for a second feature checks its actual change, Spec and Plan before showing it', async () => {
  const {readCompactPrd} = await import('../../_refs/product/compact-seed.mjs');
  const {resolveProductArtifactPaths} = await import('../../_refs/shared/artifact-paths.mjs');
  const {resolveProductDocumentSources} = await import('../../_refs/shared/product-ledger.mjs');
  const guide = await readFile(path.join(root, '_refs/product/compact-seed.md'), 'utf8');
  const template = guide.match(/\x60{3}markdown\n([\s\S]*?)\n\x60{3}/u)[1];
  const context = {change_ref: 'invoice-118', source_spec: '.sdcorejs/specs/generic/invoice.md', source_plan: 'none'};
  const inputs = {...compactOwner, feature: 'invoice-download', files: new Map(), compact: compactScope};
  const target = resolveProductLedgerTarget(inputs);
  const draft = template.replace('product-doc:prd:orders', 'product-doc:prd:invoice-download');
  const check = text => {
    const files = new Map(inputs.files).set(target.metadata_paths.prd_path, text);
    const sources = resolveProductDocumentSources({feature: inputs.feature, files});
    const {metadata, blockers, sections} = readCompactPrd(resolveProductArtifactPaths(inputs.feature), files);
    assert.deepEqual(blockers, []);
    assert.equal(sections.size, 4);
    return {structural: sources.status, sameContext: Object.entries(context).every(([key, value]) => metadata[key] === value)};
  };
  assert.deepEqual(check(draft), {structural: 'resolved', sameContext: false});
  const bound = draft.replace('orders-search', context.change_ref).replace('source_spec: none', 'source_spec: ' + context.source_spec);
  assert.deepEqual(check(bound), {structural: 'resolved', sameContext: true});
  assert.equal(check(bound.replace('source_plan: none', 'source_plan: unrelated')).sameContext, false);
  assert.equal(inputs.files.size, 0);
  assert.match(guide, /compare[^.]*change_ref[^.]*source_spec[^.]*source_plan/iu);
});

test('an existing split Product source supplies the missing compact category during explicit expansion', async () => {
  const { resolveProductDocumentSources } = await import('../../_refs/shared/product-ledger.mjs');
  const files = compactFiles();
  const standalone = fullPaths.metadata_paths.acceptance_criteria_path;
  files.set(standalone, '# Acceptance criteria\nAC-001. Match the approved display code.');
  const withoutInlineAC = compactPrd().replace(/## Search acceptance_criteria[^\n]*\n[\s\S]*?(?=## Search uat_checklist)/u, '');
  files.set(compactPrdPath, withoutInlineAC);
  const sources = resolveProductDocumentSources({ feature: 'orders', files });
  assert.equal(sources.status, 'resolved');
  assert.equal(sources.sources.find(source => source.category === 'acceptance_criteria').readPath, standalone);
  assert.equal(sources.sources.find(source => source.category === 'user_stories').readPath, compactPrdPath);
  assert.equal(resolveProductLedgerTarget({ ...compactOwner, files, compact: compactScope }).status, 'blocked');
});

function groupedModuleFixture(moduleId, criteria, approvalHash = null) {
  const repository = `github.com/example/${moduleId}`;
  const doc = '.sdcorejs/docs/product/orders.md';
  const ledger = createProductLedger({
    metadata: ledgerMetadata({
      owner_repository_id: repository, owner_module_id: moduleId, repository_relative_path: doc,
      source_revision: SHA_A, parent_references: [], approval_hash: approvalHash,
    }),
    traceability: criteria.flatMap((id) => traceability({
      acceptance_criterion_id: id,
      requirement_ref: { repository_id: repository, artifact_id: 'spec:orders', revision: SHA_A },
      plan_refs: [], implementation_refs: [], test_refs: [], evidence_refs: [], delivery_status: 'draft',
    })),
    source_artifacts: [],
  });
  const location = { repository_id: repository, repository_relative_path: doc, revision: SHA_B };
  const pin = {
    ...location, module_id: moduleId, artifact_id: ledger.metadata.artifact_id,
    artifact_kind: 'product-ledger', artifact_hash: ledger.metadata.artifact_hash, editable: false,
    ...(approvalHash ? { approval_hash: approvalHash } : {}),
  };
  return { ledger, location, pin, row: (id) => ({ ...pin, acceptance_criterion_id: id }) };
}

const REPORT_OWNER = {
  owner_repository_id: 'github.com/example/portal', owner_repository_role: 'portal',
  owner_module_id: null, ownership_scope: 'cross-repository-aggregate',
};

test('grouped Product report keeps source-owned ACs from two module ledgers and reads each pin once', async () => {
  const { buildCrossRepositoryProductReport: build } = await import('../../_refs/shared/product-ledger.mjs');
  const orders = groupedModuleFixture('orders', ['AC-001', 'AC-002']);
  const shipping = groupedModuleFixture('shipping', ['AC-001'], APPROVAL_A);
  const locations = [];
  const read = async (location) => {
    const source = [orders, shipping].find((item) => item.location.repository_id === location.repository_id);
    assert.deepEqual(location, source.location);
    locations.push(location);
    return { ...source.location, ledger: structuredClone(source.ledger) };
  };
  const refs = [shipping.row('AC-001'), orders.row('AC-002'), orders.row('AC-001')];
  const run = (module_ledgers) => build({ metadata: REPORT_OWNER, module_ledgers, read_ledger: read });
  const report = await run(refs);
  assert.deepEqual(report, {
    owner_repository_id: REPORT_OWNER.owner_repository_id,
    editable_requirements: false,
    sources: [
      { ...orders.pin, acceptance_criterion_ids: ['AC-001', 'AC-002'] },
      { ...shipping.pin, acceptance_criterion_ids: ['AC-001'] },
    ],
  });
  assert.equal(locations.length, 2);
  assert.deepEqual(await run([...refs].reverse()), report);
  assert.equal(orders.ledger.metadata.source_revision, SHA_A);
  assert.equal(report.sources[0].revision, SHA_B);
});

test('grouped Product report selects a canonical criterion from the original hashed v1 spelling', async () => {
  const { buildCrossRepositoryProductReport: build } = await import('../../_refs/shared/product-ledger.mjs');
  const source = groupedModuleFixture('orders', ['AC-001', 'AC-002']);
  const legacy = structuredClone(source.ledger);
  legacy.traceability[0].acceptance_criterion_id = 'AC-1';
  legacy.metadata.artifact_hash = fixtureArtifactHash(legacy);
  const storedBytes = JSON.stringify(legacy);
  const normalized = validateProductLedger(legacy);
  assert.equal(normalized.ok, true);
  assert.notEqual(normalized.metadata.artifact_hash, legacy.metadata.artifact_hash);
  const row = { ...source.row(normalized.traceability[0].acceptance_criterion_id), artifact_hash: legacy.metadata.artifact_hash };
  const run = (ledger, refs = [row]) => build({ metadata: REPORT_OWNER, module_ledgers: refs,
    read_ledger: () => ({ ...source.location, ledger }) });
  const report = await run(legacy);
  assert.equal(report.sources[0].artifact_hash, legacy.metadata.artifact_hash);
  assert.deepEqual(report.sources[0].acceptance_criterion_ids, ['AC-001']);
  assert.equal(JSON.stringify(legacy), storedBytes);
  await assert.rejects(() => run(legacy, [{ ...row, artifact_hash: normalized.metadata.artifact_hash }]), /mismatch/u);
  await assert.rejects(() => run(legacy, [{ ...row, acceptance_criterion_id: 'AC-003' }]), /missing/u);
  const duplicate = structuredClone(legacy);
  duplicate.traceability[1].acceptance_criterion_id = 'AC-001';
  duplicate.metadata.artifact_hash = fixtureArtifactHash(duplicate);
  await assert.rejects(() => run(duplicate, [{ ...row, artifact_hash: duplicate.metadata.artifact_hash }]), /invalid module ledger/u);
});

test('grouped Product report rejects ambiguous pins, local duplicates, editable sources and foreign owners', async () => {
  const { buildCrossRepositoryProductReport: build } = await import('../../_refs/shared/product-ledger.mjs');
  const orders = groupedModuleFixture('orders', ['AC-001', 'AC-002']);
  const first = orders.row('AC-001');
  const second = orders.row('AC-002');
  const read = () => ({ ...orders.location, ledger: structuredClone(orders.ledger) });
  const run = (module_ledgers, metadata = REPORT_OWNER) => build({ metadata, module_ledgers, read_ledger: read });
  await assert.rejects(() => run([first, first]), /duplicate/i);
  for (const change of [
    { revision: SHA_A }, { artifact_hash: APPROVAL_A }, { module_id: 'shipping' },
    { repository_relative_path: '.sdcorejs/docs/product/elsewhere.md' },
  ]) await assert.rejects(() => run([first, { ...second, ...change }]), /conflict|mismatch/i);
  for (const change of [
    { editable: true }, { module_id: '' }, { revision: 'main' }, { artifact_hash: undefined },
    { repository_relative_path: '.sdcorejs/docs/product/../secret.md' }, { acceptance_criterion_id: 'AC-1' },
  ]) {
    let reads = 0;
    await assert.rejects(() => build({
      metadata: REPORT_OWNER, module_ledgers: [{ ...first, ...change }],
      read_ledger: () => { reads++; return read(); },
    }), /immutable|reference|criterion|canonical/i);
    assert.equal(reads, 0);
  }
  await assert.rejects(() => run([first], { ...REPORT_OWNER, owner_repository_role: 'module' }), /portal/i);
});

test('grouped Product report verifies the independently read location, ledger hash, owner and criterion', async () => {
  const { buildCrossRepositoryProductReport: build } = await import('../../_refs/shared/product-ledger.mjs');
  const orders = groupedModuleFixture('orders', ['AC-001']);
  const row = orders.row('AC-001');
  const observed = { ...orders.location, ledger: orders.ledger };
  const run = (ref, observation) => build({ metadata: REPORT_OWNER, module_ledgers: [ref], read_ledger: () => observation });
  for (const change of [
    { repository_id: 'github.com/example/shipping' }, { revision: SHA_A },
    { repository_relative_path: '.sdcorejs/docs/product/other.md' }, { ledger: undefined },
  ]) await assert.rejects(() => run(row, { ...observed, ...change }), /read|observ|ledger|mismatch/i);
  const tampered = structuredClone(orders.ledger);
  tampered.traceability[0].acceptance_criterion_id = 'AC-002';
  await assert.rejects(() => run(row, { ...observed, ledger: tampered }), /hash|invalid|ledger/i);
  for (const change of [
    { artifact_id: 'ledger:other' }, { artifact_hash: APPROVAL_A }, { module_id: 'shipping' }, { approval_hash: APPROVAL_A },
    { acceptance_criterion_id: 'AC-003' },
  ]) await assert.rejects(() => run({ ...row, ...change }, observed), /ledger|mismatch|criterion/i);
  const alien = groupedModuleFixture('shipping', ['AC-001']);
  await assert.rejects(() => run(
    { ...row, module_id: 'shipping', artifact_hash: alien.pin.artifact_hash }, { ...observed, ledger: alien.ledger },
  ), /owner|ledger|mismatch/i);
  const aggregate = createProductLedger({ ...orders.ledger, view_kind: 'cross-module-view', editable_requirements: false });
  await assert.rejects(() => run(
    { ...row, artifact_hash: aggregate.metadata.artifact_hash }, { ...observed, ledger: aggregate },
  ), /module|ledger/i);
  const unbound = structuredClone(orders.ledger);
  delete unbound.metadata.artifact_hash;
  await assert.rejects(() => run(row, { ...observed, ledger: unbound }), /hash|ledger/i);
  await assert.rejects(() => run(row, null), /read|ledger|observ/i);
});


test('grouped Product report reads a pinned Git file after the working copy has changed', async (t) => {
  const { buildCrossRepositoryProductReport: build } = await import('../../_refs/shared/product-ledger.mjs');
  const { execFileSync } = await import('node:child_process');
  const { mkdir, mkdtemp, rm, writeFile } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const checkout = await mkdtemp(path.join(tmpdir(), 'product-report-revision-'));
  t.after(() => rm(checkout, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', [
    '-C', checkout, '-c', 'user.name=Product fixture', '-c', 'user.email=fixture@example.invalid',
    '-c', 'commit.gpgSign=false', ...args,
  ], { encoding: 'utf8' }).trim();
  git('init', '--quiet', '--template=');
  git('commit', '--quiet', '--allow-empty', '-m', 'Record the source revision');
  const originalRevision = git('rev-parse', 'HEAD');
  const { ledger, pin } = groupedModuleFixture('orders', ['AC-001']);
  const persisted = createProductLedger({ ...ledger, metadata: { ...ledger.metadata, source_revision: originalRevision } });
  const target = path.join(checkout, pin.repository_relative_path);
  await mkdir(path.dirname(target), { recursive: true });
  // This fixture host decodes the v1 ledger model from a JSON block in its Markdown.
  const heading = '# Orders ledger\n\n';
  const encode = (model) => heading + '```json\n' + JSON.stringify(model) + '\n```\n';
  await writeFile(target, encode(persisted));
  git('add', '--', pin.repository_relative_path);
  git('commit', '--quiet', '-m', 'Record the Product ledger');
  const revision = git('rev-parse', 'HEAD');
  await writeFile(target, '# Uncommitted replacement\n');
  const report = await build({
    metadata: REPORT_OWNER,
    module_ledgers: [{ ...pin, artifact_hash: persisted.metadata.artifact_hash, revision, acceptance_criterion_id: 'AC-001' }],
    read_ledger: ({ repository_relative_path: sourcePath, revision: requested }) => {
      const observed = git('rev-parse', requested + '^{commit}');
      const contents = git('show', observed + ':' + sourcePath);
      const body = contents.split('```json\n')[1].split('\n```')[0];
      return { repository_id: pin.repository_id, repository_relative_path: sourcePath, revision: observed, ledger: JSON.parse(body) };
    },
  });
  assert.equal(report.sources[0].revision, revision);
  assert.equal(report.sources[0].artifact_hash, persisted.metadata.artifact_hash);
  assert.deepEqual(report.sources[0].acceptance_criterion_ids, ['AC-001']);
});

test('grouped Product report is routed by Product with the v1 persisted view still available', async () => {
  const [skill, guide] = await Promise.all([
    readFile(path.join(root, 'skills/tracks/product/sdcorejs-product.md'), 'utf8'),
    readFile(path.join(root, '_refs/product/traceability-report.md'), 'utf8'),
  ]);
  assert.match(skill.split('## Report Format')[1].split('## Rules')[0], /buildCrossRepositoryProductReport/u);
  for (const term of ['buildCrossRepositoryProductReport', 'read_ledger', 'repository_relative_path',
    'artifact_hash', 'buildCrossRepositoryProductView']) assert.ok(guide.includes(term), term);
});

test('grouped Product report retains the selected inputs and omits editable content across async reads', async () => {
  const { buildCrossRepositoryProductReport: build } = await import('../../_refs/shared/product-ledger.mjs');
  const orders = groupedModuleFixture('orders', ['AC-001', 'AC-002']);
  const owner = { ...REPORT_OWNER };
  const rows = [
    { ...orders.row('AC-001'), private_note: 'omit-this-source-note', proposed_criterion: 'AC-999' },
    orders.row('AC-002'),
  ];
  const report = await build({
    metadata: owner, module_ledgers: rows,
    read_ledger: async () => {
      await Promise.resolve();
      rows[1].acceptance_criterion_id = 'AC-999';
      owner.owner_repository_id = 'another-portal';
      return { ...orders.location, ledger: structuredClone(orders.ledger) };
    },
  });
  assert.deepEqual(report, {
    owner_repository_id: REPORT_OWNER.owner_repository_id,
    editable_requirements: false,
    sources: [{ ...orders.pin, acceptance_criterion_ids: ['AC-001', 'AC-002'] }],
  });
});

test('a compact preview and v1 closure agree on one declared story with references to other stories', async () => {
  const { checkCompactPreview } = await import('../../_refs/product/compact-preview.mjs');
  const expected = { change_ref: 'totals', source_spec: '.sdcorejs/specs/product/orders.md', source_plan: 'none' };
  for (const story of ['US1. Find the visible order. It depends on US2.', '| US1 | Find a visible order; see US2. |']) {
    const draft = compactPrd().replace(compactSections.user_stories, story);
    assert.equal(checkCompactPreview({ ...compactOwner, files: [], compact: compactScope, expected, draft }).valid, true);
    const files = compactFiles();
    files.set(compactPrdPath, draft);
    assert.equal(buildProductArtifactContext({ feature: 'orders', change_ref: 'totals', mode: 'seed', compact: compactScope,
      files, written_documents: ['prd'], ledger_written: true }).required_with_change.length, 2);
  }
  const historical = compactFiles();
  historical.set(compactPrdPath, compactPrd().replace(compactSections.user_stories, 'Background. The approved story US1 finds a visible order.'));
  assert.equal(buildProductArtifactContext({ feature: 'orders', change_ref: 'totals', mode: 'seed', compact: compactScope,
    files: historical, written_documents: ['prd'], ledger_written: true }).required_with_change.length, 2);
});

test('a reference to the selected ticket inside a different declared story cannot close a compact Seed', async () => {
  const { checkCompactPreview } = await import('../../_refs/product/compact-preview.mjs');
  const compact = { ...compactScope, story_ids: ['ORD-42'] };
  const expected = { change_ref: 'totals', source_spec: '.sdcorejs/specs/product/orders.md', source_plan: 'none' };
  for (const story of [
    'ORD-43. Record a return from an order referenced by ORD-42.',
    '- **ORD-43**: See ORD-42.',
    '| Story | Description |\n|---|---|\n| Returns | Refers to ORD-42 |',
  ]) {
    const draft = compactPrd().replace(compactSections.user_stories, story);
    assert.equal(checkCompactPreview({ ...compactOwner, files: [], compact, expected, draft }).valid, false);
    const files = compactFiles();
    files.set(compactPrdPath, draft);
    assert.throws(() => buildProductArtifactContext({ feature: 'orders', change_ref: 'totals', mode: 'seed',
      compact, files, written_documents: ['prd'], ledger_written: true }), /story does not match/u, story);
  }
});

test('historical compact prose can identify its story in visible link text only', () => {
  const compact = { ...compactScope, story_ids: ['ORD-42'] };
  const stored = story => {
    const files = compactFiles();
    files.set(compactPrdPath, compactPrd().replace(compactSections.user_stories, story));
    return buildProductArtifactContext({ feature: 'orders', change_ref: 'totals', mode: 'seed',
      compact, files, written_documents: ['prd'], ledger_written: true });
  };
  for (const hidden of ['[details]: https://example.test/ORD-42', '[ORD-42]:\n  https://example.test/details',
    '[details](https://example.test/returns "ORD-42")', '[details](/returns\n  "ORD-42")',
    '[details](\n  /ORD-42\n)', 'See [details][ORD-42].\n[ORD-42]: /returns']) {
    assert.throws(() => stored(hidden), /compact Seed/u, hidden);
  }
  assert.equal(stored('Background. The approved story [ORD-42](/returns) covers refunds.\n[details]: /returns').required_with_change.length, 2);
});

test('a compact preview and its saved ledger require unique visible criterion declarations', async () => {
  const { checkCompactPreview } = await import('../../_refs/product/compact-preview.mjs');
  const expected = { change_ref: 'totals', source_spec: '.sdcorejs/specs/product/orders.md', source_plan: 'none' };
  const check = text => {
    const draft = compactPrd().replace(compactSections.acceptance_criteria, text);
    const files = compactFiles();
    files.set(compactPrdPath, draft);
    return {
      preview: checkCompactPreview({ ...compactOwner, files: [], compact: compactScope, expected, draft }),
      close: () => buildProductArtifactContext({ feature: 'orders', change_ref: 'totals', mode: 'seed',
        compact: compactScope, files, written_documents: ['prd'], ledger_written: true }),
    };
  };
  for (const invalid of ['Return a visible order.', '[AC-001]: /criteria', 'AC-001. Match.\nAC-1. Match again.',
    'AC-000. Match.', 'AC-001. Match.\nAC-0. Keep visibility.']) {
    const result = check(invalid);
    assert.equal(result.preview.valid, false, invalid);
    assert.throws(result.close, /compact Seed/u, invalid);
  }
  const valid = check('AC-1. Match the display code, as in AC-2.\nAC-002. Ignore the row ID.\nAC-3. Keep visibility.');
  assert.equal(valid.preview.valid, true);
  assert.equal(valid.close().required_with_change.length, 2);
});
