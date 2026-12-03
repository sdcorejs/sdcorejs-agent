import './scoped-design-routing.test.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  buildDesignArtifactContext,
  createDesignHandoff,
  resolveDesignHandoffTarget,
  validateDesignHandoff,
} from '../../_refs/shared/design-handoff.mjs';

import * as design from '../../_refs/shared/design-handoff.mjs';
import { createApprovedArtifact } from '../../_refs/shared/approved-artifact.mjs';
import { renderPatternDocument } from '../../_refs/design/visual-library/render-pattern.mjs';
import { createExampleScreen } from '../../_refs/design/visual-library/compose-preview.mjs';
import { createVisualSelection, visualScreenDigest } from '../../_refs/design/visual-library/selection.mjs';

const root = path.resolve('.');
const SHA_A = 'a'.repeat(40);
const SHA_B = 'b'.repeat(40);
const HASH_A = `sha256:v1:${'a'.repeat(64)}`;
const HASH_B = `sha256:v1:${'b'.repeat(64)}`;

function reference(artifactKind, artifactId, overrides = {}) {
  return {
    repository_id: 'github.com/sdcorejs/orders',
    artifact_id: artifactId,
    artifact_kind: artifactKind,
    revision: SHA_A,
    approval_hash: HASH_A,
    ...overrides,
  };
}

function handoff(overrides = {}) {
  return {
    metadata: {
      schema_version: 1,
      artifact_id: 'design-handoff:orders',
      artifact_kind: 'design-handoff',
      contract_id: 'contract:orders',
      requirement_id: 'requirement:orders',
      change_ref: 'orders-change',
      track: 'design',
      stack_profile: 'design',
      experience_scope: 'module',
      owner_repository_id: 'github.com/sdcorejs/orders',
      owner_repository_role: 'module',
      owner_module_id: 'orders',
      ownership_scope: 'module',
      repository_relative_path: '.sdcorejs/design/specs/orders.md',
      source_revision: SHA_A,
      parent_references: [
        reference('spec', 'spec:orders'),
        reference('plan', 'plan:orders'),
      ],
      supersedes: null,
      approval_hash: null,
    },
    editable_source: {
      status: 'available',
      path: '.sdcorejs/design/wireframes/orders/list.html',
      format: 'html',
      artifact_hash: HASH_A,
      limitation: null,
    },
    static_exports: [
      {
        path: '.sdcorejs/design/exports/png/orders/list.png',
        classification: 'generated-mockup',
        sha256: 'a'.repeat(64),
        source_editable_artifact_hash: HASH_A,
      },
    ],
    product_screenshots: [
      {
        path: '.sdcorejs/design/references/orders/list-real.png',
        classification: 'real-product-screenshot',
        repository_id: 'github.com/sdcorejs/orders',
        source_revision: SHA_A,
        app_revision: SHA_A,
        evidence_id: 'capture:orders-list',
        captured_at: '2026-07-31T00:00:00.000Z',
        sha256: 'b'.repeat(64),
      },
    ],
    responsive: {
      desktop: true,
      tablet: true,
      mobile: true,
      notes: 'Touch targets, keyboard, safe areas, zoom, and reduced motion.',
    },
    component_mapping: [
      {
        need: 'orders table',
        component: 'SdTable',
        status: 'confirmed',
        evidence_refs: [
          {
            repository_id: 'github.com/sdcorejs/orders',
            path: 'src/orders/list.component.ts',
            revision: SHA_A,
          },
        ],
      },
    ],
    design_system_reuse: {
      inspected: true,
      evidence_refs: [
        {
          repository_id: 'github.com/sdcorejs/orders',
          path: 'src/styles/tokens.css',
          revision: SHA_A,
        },
      ],
      deviations: [],
    },
    cross_repository_references: [],
    production_code_paths: [],
    status: 'draft',
    ...overrides,
  };
}

// Load independent approved snapshots the way a host would. The handoff keeps only references.
function withParents(input = handoff()) {
  const data = structuredClone(input);
  const approved_parents = [];
  data.metadata.parent_references = data.metadata.parent_references.map(ref => {
    const parent = createApprovedArtifact({
      metadata: {
        ...data.metadata,
        artifact_kind: ref.artifact_kind,
        artifact_id: ref.artifact_id,
        repository_relative_path: `.sdcorejs/${ref.artifact_kind}s/orders.md`,
        source_revision: ref.revision,
        owner_repository_id: ref.repository_id,
        parent_repository_id: null,
        parent_references: ref.artifact_kind === 'plan' ? [approved_parents[0]].map(spec => ({
          ...reference('spec', spec.metadata.artifact_id),
          repository_id: spec.metadata.owner_repository_id,
          revision: spec.metadata.source_revision,
          approval_hash: spec.metadata.approval_hash,
        })) : [],
        approved_at: '2026-10-01T12:00:00.000Z',
        approved_by: 'product-owner',
        approval_source: 'explicit-user-approval',
      },
      body: `Approved ${ref.artifact_kind} for orders.`,
    });
    approved_parents.push(parent);
    return { ...ref, approval_hash: parent.metadata.approval_hash };
  });
  return { data, options: { approved_parents } };
}

const decisionRef = 'session:orders/turn-19';
const inspectionRef = 'inspection:orders/desktop';
const targetId = 'orders-selected';
const scopeRef = 'plan:orders#visual-checks';
const viewport = '1280x800';
const state = 'orders list, one selected';
function visualCandidate(input = handoff()) {
  const fixture = withParents(input);
  const { data, options } = fixture;
  data.status = 'reviewed';
  data.static_exports = [];
  const html = data.visual_selection
    ? renderPatternDocument(data.visual_selection.screen.options.find(option =>
      option.id === data.visual_selection.response.selected_option_ids[0]).preview)
    : '<main>Orders in the selected row</main>';
  const sha = bytes => createHash('sha256').update(bytes).digest('hex');
  data.editable_source.artifact_hash = 'sha256:v1:' + sha(html);
  const owner = data.metadata.owner_repository_id;
  const revision = data.metadata.source_revision;
  const files = new Map([
    [data.metadata.repository_relative_path, 'Use the current row action.'],
    ['.sdcorejs/design/flows/orders.md', 'Orders list to details.'],
    ['.sdcorejs/design/decisions/orders.md', 'Keep one action per row.'],
    [data.editable_source.path, html],
  ]);
  data.content_manifest = [...files].map(([path, bytes]) => ({ path, sha256: sha(bytes) }))
    .sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  options.readDesignBundle = () => ({ owner_repository_id: owner, source_revision: revision,
    files: [...files].map(([path, bytes]) => ({ path, bytes: Buffer.from(bytes) })) });
  data.visual_inspection = {
    status: 'inspected', scope_ref: scopeRef,
    targets: [{ id: targetId, viewport, state, evidence_ref: inspectionRef }],
  };
  const inspection = {
    kind: 'design-source-inspection', evidence_ref: inspectionRef,
    method: 'editable-preview',
    owner_repository_id: data.metadata.owner_repository_id,
    source_revision: data.metadata.source_revision,
    source_path: data.editable_source.path, source_hash: data.editable_source.artifact_hash,
    target_id: targetId, viewport, state, observation: 'The focus ring is visible around the selected order.',
  };
  const evidence = new Map([[inspectionRef, inspection]]);
  options.agreed_visual_scope = {
    evidence_ref: scopeRef, material: true, targets: [{ id: targetId, viewport, state }],
    owner_repository_id: data.metadata.owner_repository_id,
    artifact_id: data.metadata.artifact_id, source_revision: data.metadata.source_revision,
    plan_hash: data.metadata.parent_references.find(ref => ref.artifact_kind === 'plan').approval_hash,
  };
  options.resolveEvidence = ref => evidence.get(ref);
  return { ...fixture, evidence, inspection, files };
}

function approveFixture(fixture) {
  const { data, evidence } = fixture;
  const target = design.getDesignApprovalTarget(data);
  const decision = {
    ...target, evidence_ref: decisionRef, actor_role: 'user', actor_id: 'design-owner',
    decision: 'approved',
  };
  evidence.set(decisionRef, decision);
  data.status = 'approved';
  data.metadata.approval_ref = decisionRef;
  data.metadata.approval_hash = target.candidate_hash;
  return { ...fixture, decision };
}

function approvedCandidate(input = handoff()) {
  return approveFixture(visualCandidate(input));
}

// Reproduce the historical v1 integrity envelope without using the new creator or approval API.
function oldHash(record) {
  function sorted(value) {
    if (Array.isArray(value)) return value.map(sorted);
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.keys(value).sort().map(key => [key, sorted(value[key])]));
    }
    return value;
  }
  const value = structuredClone(record);
  delete value.metadata.artifact_hash;
  return 'sha256:v1:' + createHash('sha256').update(JSON.stringify(sorted(value))).digest('hex');
}

test('a new status or a self-computed hash cannot promote a Design handoff', () => {
  const { data, options } = visualCandidate();
  data.status = 'approved';
  data.metadata.approval_hash = HASH_A;
  data.metadata.approval_ref = decisionRef;
  data.approval_evidence = { origin: 'user', decision: 'approved' };
  assert.throws(() => createDesignHandoff(data, options), /DESIGN_USER_APPROVAL_REQUIRED/);
  const forged = { ...data, approval_evidence: { actor_role: 'user', decision: 'approved' } };
  forged.metadata.approval_hash = design.getDesignApprovalTarget(forged).candidate_hash;
  forged.metadata.artifact_hash = oldHash(forged);
  assert.equal(validateDesignHandoff(forged, options).completion_authorized, false);
  assert.throws(() => createDesignHandoff(forged, options), /DESIGN_USER_APPROVAL_REQUIRED/);
});

test('new approval requires an explicit user decision in the Design domain for this owner, revision and exact candidate', () => {
  const { data, options, evidence, decision } = approvedCandidate();
  const parentsBefore = structuredClone(options.approved_parents);
  const saved = createDesignHandoff(data, options);
  const checked = validateDesignHandoff(saved, options);
  assert.equal(checked.ok, true, JSON.stringify(checked.errors));
  assert.equal(checked.completion_authorized, true);
  assert.deepEqual(options.approved_parents, parentsBefore);
  assert.deepEqual(data.metadata.parent_references, saved.metadata.parent_references);
  assert.equal(design.getDesignApprovalTarget(saved).candidate_hash, decision.candidate_hash);
  assert.equal(design.readDesignHandoff(saved).completion_authorized, false);
  for (const mutation of [
    { actor_role: 'assistant' }, { actor_id: ' ' }, { decision: 'selected' },
    { kind: 'gallery-selection' }, { evidence_ref: 'session:another-turn' },
    { owner_repository_id: 'github.com/sdcorejs/payments' }, { artifact_id: 'design-handoff:payments' },
    { source_revision: SHA_B }, { candidate_hash: HASH_B },
  ]) {
    evidence.set(decisionRef, { ...decision, ...mutation });
    assert.equal(validateDesignHandoff(saved, options).completion_authorized, false, JSON.stringify(mutation));
    assert.throws(() => createDesignHandoff(data, options), /DESIGN_USER_APPROVAL_REQUIRED/);
  }
  evidence.set(decisionRef, decision);
  for (const mutate of [
    value => { value.responsive.notes = 'Omit the mobile focus ring.'; },
    value => { value.metadata.source_revision = SHA_B; },
    value => { value.metadata.owner_repository_id = 'github.com/sdcorejs/payments'; },
    value => { value.metadata.artifact_id = 'design-handoff:another-feature'; },
    value => { value.metadata.parent_references[0].approval_hash = HASH_B; },
    value => { value.editable_source.artifact_hash = HASH_B; },
  ]) {
    const changed = structuredClone(saved);
    mutate(changed);
    changed.metadata.approval_hash = design.getDesignApprovalTarget(changed).candidate_hash;
    changed.metadata.artifact_hash = oldHash(changed);
    assert.throws(() => createDesignHandoff(changed, options), /DESIGN_USER_APPROVAL_REQUIRED/);
    assert.equal(validateDesignHandoff(changed, options).completion_authorized, false);
  }
  for (const hash of [undefined, null, HASH_A]) {
    const changed = structuredClone(saved);
    changed.metadata.artifact_hash = hash;
    assert.equal(validateDesignHandoff(changed, options).completion_authorized, false);
  }
});

test('approval binds the independently read written bundle and detects same-revision changes or omissions', () => {
  const fixture = approvedCandidate();
  const { data, options, files } = fixture;
  const directory = mkdtempSync(path.join(tmpdir(), 'design-owner-bundle-'));
  try {
    for (const [relative, bytes] of files) {
      mkdirSync(path.dirname(path.join(directory, relative)), { recursive: true });
      writeFileSync(path.join(directory, relative), bytes);
    }
    const trustedRead = options.readDesignBundle;
    options.readDesignBundle = request => {
      const snapshot = trustedRead(request);
      assert.equal(request.owner_repository_id, data.metadata.owner_repository_id);
      assert.equal(request.source_revision, data.metadata.source_revision);
      assert.equal(request.feature, 'orders');
      return { ...snapshot, files: snapshot.files.map(source =>
        ({ path: source.path, bytes: readFileSync(path.join(directory, source.path)) })) };
    };
    const saved = createDesignHandoff(data, options);
    for (const [relative, before] of files) {
      writeFileSync(path.join(directory, relative), 'Unapproved content at the same revision.');
      assert.equal(validateDesignHandoff(saved, options).completion_authorized, false, relative);
      assert.throws(() => createDesignHandoff(data, options), /DESIGN_CONTENT_UNVERIFIED/);
      writeFileSync(path.join(directory, relative), before);
    }
    assert.deepEqual(design.buildDesignContentManifest(data, options), data.content_manifest);
    assert.equal(validateDesignHandoff(saved, options).completion_authorized, true);
    assert.equal(validateDesignHandoff(saved, { ...options, readDesignBundle: null }).completion_authorized, false);
    for (const identity of [{ owner_repository_id: 'wrong' }, { source_revision: SHA_B }]) {
      const invalid = { ...options, readDesignBundle: query => ({ ...options.readDesignBundle(query), ...identity }) };
      assert.equal(validateDesignHandoff(saved, invalid).completion_authorized, false);
    }
    data.content_manifest = data.content_manifest.filter(entry => !entry.path.includes('/decisions/'));
    approveFixture(fixture);
    assert.throws(() => createDesignHandoff(data, options), /DESIGN_CONTENT_UNVERIFIED/);
    delete data.content_manifest;
    approveFixture(fixture);
    assert.throws(() => createDesignHandoff(data, options), /DESIGN_CONTENT_UNVERIFIED/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('current native design evidence and matching source digests can be reused without opening a renderer', () => {
  for (const format of ['figma', 'figjam']) {
    const fixture = visualCandidate();
    const { data, options, inspection } = fixture;
    const snapshot = options.readDesignBundle();
    snapshot.files = snapshot.files.map(({ path, bytes }) =>
      ({ path, sha256: createHash('sha256').update(bytes).digest('hex') }));
    data.editable_source = { ...data.editable_source, format, surface_ref: format + ':orders/version/8', artifact_hash: HASH_B };
    inspection.source_hash = HASH_B;
    snapshot.editable_surface = { format, surface_ref: data.editable_source.surface_ref, sha256: HASH_B.slice(10) };
    options.readDesignBundle = () => snapshot;
    approveFixture(fixture);
    const saved = createDesignHandoff(data, options);
    assert.equal(validateDesignHandoff(saved, options).completion_authorized, true);
    snapshot.editable_surface.surface_ref += '-different';
    assert.equal(validateDesignHandoff(saved, options).completion_authorized, false);
    snapshot.editable_surface.surface_ref = data.editable_source.surface_ref;
    snapshot.files.push({ path: '.sdcorejs/design/wireframes/orders/detail.svg', sha256: HASH_A.slice(10) });
    assert.equal(validateDesignHandoff(saved, options).completion_authorized, false);
  }
});

test('new durable records use real canonical asset membership and editable format while preserving historical reads', () => {
  for (const [relative, format] of [
    ['.sdcorejs/design/wireframes/orders/artifacts/readme.txt', 'html'],
    ['.sdcorejs/design/wireframes/orders/form.svg', 'html'],
    ['.sdcorejs/design/wireframes/orders/form.html', 'svg'],
    ['.sdcorejs/design/wireframes/other/form.html', 'html'],
  ]) {
    const data = handoff();
    data.editable_source.path = relative;
    data.editable_source.format = format;
    assert.throws(() => createDesignHandoff(data), /INVALID_EDITABLE_SOURCE_PATH/);
    assert.equal(design.readDesignHandoff(data).ok, true);
  }
  const data = handoff();
  data.static_exports[0].path = '.sdcorejs/design/exports/png/orders/unverified.txt';
  assert.throws(() => createDesignHandoff(data), /INVALID_STATIC_DESIGN_PROVENANCE/);
  data.static_exports = [];
  data.product_screenshots[0].path = '.sdcorejs/design/references/orders/nested/screen.png';
  assert.throws(() => createDesignHandoff(data), /INVALID_PRODUCT_SCREENSHOT_PROVENANCE/);
});

test('cross-module approval verifies independent module identities, current revisions and actual immutable records', () => {
  const input = handoff();
  Object.assign(input.metadata, { experience_scope: 'cross-module', owner_repository_id: 'github.com/example/portal',
    owner_repository_role: 'portal', owner_module_id: null, ownership_scope: 'cross-repository-aggregate' });
  const modules = new Map();
  for (const id of ['orders', 'users']) {
    const child = handoff();
    Object.assign(child.metadata, { owner_repository_id: 'github.com/example/' + id, owner_module_id: id,
      artifact_id: 'design-handoff:' + id });
    const verifiedChild = withParents(child);
    const saved = createDesignHandoff(verifiedChild.data, verifiedChild.options);
    modules.set(saved.metadata.owner_repository_id, saved);
    input.cross_repository_references.push({
      repository_id: saved.metadata.owner_repository_id, module_id: id, artifact_id: saved.metadata.artifact_id,
      artifact_kind: 'design-handoff', repository_relative_path: saved.metadata.repository_relative_path,
      revision: saved.metadata.source_revision, artifact_hash: saved.metadata.artifact_hash, editable: false,
    });
  }
  const fixture = approvedCandidate(input);
  const { data, options } = fixture;
  options.repository_revisions = Object.fromEntries([...modules.keys(), data.metadata.owner_repository_id].map(repo => [repo, SHA_A]));
  options.resolveModuleHandoff = request => modules.get(request.repository_id);
  const sealed = createDesignHandoff(data, options);
  assert.equal(validateDesignHandoff(sealed, options).completion_authorized, true);
  for (const changes of [
    { resolveModuleHandoff: undefined }, { repository_revisions: {} },
    { repository_revisions: { [data.metadata.owner_repository_id]: SHA_A } },
    { resolveModuleHandoff: () => modules.values().next().value },
  ]) {
    assert.equal(validateDesignHandoff(sealed, { ...options, ...changes }).completion_authorized, false);
  }
  for (const mutate of [
    refs => { refs[1].module_id = ' '; }, refs => { refs[1].module_id = refs[0].module_id; },
    refs => { refs[1].repository_id = refs[0].repository_id; },
    refs => { refs[1].repository_relative_path = '.sdcorejs/design/specs/deep/users.md'; },
    refs => { refs[1].artifact_hash = HASH_B; },
  ]) {
    const current = structuredClone(data.cross_repository_references);
    mutate(data.cross_repository_references);
    approveFixture(fixture);
    assert.throws(() => createDesignHandoff(data, options), /DESIGN_REFERENCE|DESIGN_SOURCES|MULTIPLE_SOURCES/);
    data.cross_repository_references = current;
  }
});

test('a stored user decision cannot authorize a claim at a newer owner revision', () => {
  const { data, options } = approvedCandidate();
  const saved = createDesignHandoff(data, options);
  const stale = validateDesignHandoff(saved, {
    ...options,
    repository_revisions: { [saved.metadata.owner_repository_id]: SHA_B },
  });
  assert.equal(stale.completion_authorized, false);
  assert.ok(stale.errors.some(({ code }) => code === 'STALE_DESIGN_SOURCE_REVISION'));
  assert.equal(validateDesignHandoff(saved, { ...options, repository_revisions: { unrelated: SHA_A } }).completion_authorized, false);
  assert.equal(design.readDesignHandoff(saved).ok, true);
});

test('historical reads preserve the serialized track and newly presented approval targets normalize its registered alias', () => {
  const historical = handoff({ status: 'ready-for-implementation' });
  historical.metadata.track = 'generic';
  historical.metadata.artifact_hash = oldHash(historical);
  assert.deepEqual(design.readDesignHandoff(historical).handoff, historical);

  const input = handoff();
  input.metadata.track = 'generic';
  const { data, options } = approvedCandidate(input);
  const saved = createDesignHandoff(data, options);
  assert.equal(saved.metadata.track, 'general');
  assert.equal(validateDesignHandoff(saved, options).completion_authorized, true);
});

test('a trusted user turn can be resolved by its immutable reference on hosts that omit account IDs', () => {
  const { data, options, decision } = approvedCandidate();
  delete decision.actor_id;
  assert.equal(validateDesignHandoff(createDesignHandoff(data, options), options).completion_authorized, true);
});

test('a real content-bound gallery response selects the editable variant without approving its handoff', () => {
  const screen = createExampleScreen('record-context');
  const response = {
    screen_id: screen.screen_id, screen_digest: visualScreenDigest(screen),
    selected_option_ids: [screen.options[0].id], feedback: 'Use this layout.',
  };
  const result = createVisualSelection({ screen, response });
  const input = handoff({ visual_selection: { screen, response, result } });
  input.editable_source.artifact_hash = 'sha256:v1:' + result.options[0].editable_preview_sha256;
  const { data, options, evidence } = visualCandidate(input);
  assert.equal(validateDesignHandoff(createDesignHandoff(data, options), options).ok, true);
  data.status = 'approved';
  data.metadata.approval_hash = design.getDesignApprovalTarget(data).candidate_hash;
  data.metadata.approval_ref = decisionRef;
  evidence.set(decisionRef, result);
  assert.throws(() => createDesignHandoff(data, options), /DESIGN_USER_APPROVAL_REQUIRED/);
});

test('a final material handoff uses real visual inspection for every agreed viewport and state, with no PNG requirement', () => {
  const { data, options, evidence, inspection } = visualCandidate();
  assert.equal(createDesignHandoff(data, options).static_exports.length, 0);
  for (const mutation of [
    { viewport: '390x844' }, { state: 'empty' }, { source_hash: HASH_B },
    { source_path: '.sdcorejs/design/wireframes/orders/other.html' }, { source_revision: SHA_B },
    { owner_repository_id: 'github.com/sdcorejs/payments' }, { observation: ' ' },
    { method: 'source-code-review' }, { kind: 'design-handoff-approval' },
  ]) {
    evidence.set(inspectionRef, { ...inspection, ...mutation });
    assert.throws(() => createDesignHandoff(data, options), /DESIGN_VISUAL_INSPECTION_REQUIRED/, JSON.stringify(mutation));
  }
  evidence.set(inspectionRef, inspection);
  data.visual_inspection.targets.push({ state: 'empty', viewport: '390x844', evidence_ref: 'inspection:missing' });
  assert.throws(() => createDesignHandoff(data, options), /DESIGN_VISUAL_INSPECTION_REQUIRED/);
  delete data.visual_inspection;
  assert.throws(() => createDesignHandoff(data, options), /DESIGN_VISUAL_INSPECTION_REQUIRED/);
  data.visual_inspection = { status: 'unverified', limitation: 'No renderer was available to inspect the selected row.' };
  assert.throws(() => createDesignHandoff(data, options), /DESIGN_VISUAL_INSPECTION_REQUIRED/);
  data.status = 'partial';
  const partial = createDesignHandoff(data, options);
  assert.equal(validateDesignHandoff(partial, options).completion_authorized, false);
  data.visual_inspection.limitation = ' ';
  assert.throws(() => createDesignHandoff(data, options), /DESIGN_VISUAL_INSPECTION_REQUIRED/);
});

test('the host determines material targets even when a candidate drops a view or supplies its own exemption', () => {
  const { data, options } = visualCandidate();
  const expanded = { id: 'orders-expanded', viewport, state: 'expanded' };
  options.agreed_visual_scope.targets.push(expanded);
  assert.throws(() => createDesignHandoff(data, options), /DESIGN_VISUAL_INSPECTION_REQUIRED/);

  data.agreed_visual_scope = { ...options.agreed_visual_scope, targets: [data.visual_inspection.targets[0]] };
  assert.throws(() => createDesignHandoff(data, options), /DESIGN_VISUAL_INSPECTION_REQUIRED/);
  data.visual_inspection = { scope_ref: scopeRef, status: 'not-applicable', limitation: 'The candidate says no visuals changed.' };
  assert.throws(() => createDesignHandoff(data, options), /DESIGN_VISUAL_INSPECTION_REQUIRED/);

  const partial = visualCandidate();
  partial.options.agreed_visual_scope.targets.push(expanded);
  partial.data.status = 'partial';
  partial.data.visual_inspection.status = 'unverified';
  partial.data.visual_inspection.limitation = 'Expanded rows could not be observed at the agreed width.';
  const saved = createDesignHandoff(partial.data, partial.options);
  assert.equal(validateDesignHandoff(saved, partial.options).completion_authorized, false);
  partial.evidence.clear();
  assert.throws(() => createDesignHandoff(partial.data, partial.options), /DESIGN_VISUAL_INSPECTION_REQUIRED/);
});

test('a nonvisual path-only handoff uses substantiated scope and can complete without a renderer', () => {
  const fixture = visualCandidate();
  const { data, options, evidence } = fixture;
  evidence.clear();
  data.visual_inspection = { status: 'not-applicable', scope_ref: scopeRef };
  options.agreed_visual_scope = {
    ...options.agreed_visual_scope, material: false, targets: [],
    rationale: 'The canonical ledger path changed. The editable HTML bytes and visible behavior are identical.',
    candidate_hash: design.getDesignApprovalTarget(data).candidate_hash,
  };
  approveFixture(fixture);
  const saved = createDesignHandoff(data, options);
  assert.equal(validateDesignHandoff(saved, options).completion_authorized, true);
  for (const change of [
    { material: true }, { evidence_ref: 'irrelevant' }, { owner_repository_id: 'other-owner' },
    { source_revision: SHA_B }, { artifact_id: 'other-handoff' }, { candidate_hash: HASH_B },
    { plan_hash: HASH_B }, { rationale: ' ' }, { targets: [{ id: targetId, viewport, state }] },
  ]) {
    const stale = { ...options, agreed_visual_scope: { ...options.agreed_visual_scope, ...change } };
    assert.equal(validateDesignHandoff(saved, stale).completion_authorized, false, JSON.stringify(change));
  }
  data.agreed_visual_scope = options.agreed_visual_scope;
  assert.throws(() => createDesignHandoff(data, { ...options, agreed_visual_scope: undefined }), /DESIGN_VISUAL_INSPECTION_REQUIRED/);
});

test('the signed plan descends from the declared spec directly or through verified architecture', () => {
  const fixture = visualCandidate();
  const { data, options } = fixture;
  const [spec, initialPlan] = options.approved_parents;
  function signedRef(artifact) {
    return reference(artifact.metadata.artifact_kind, artifact.metadata.artifact_id, {
      repository_id: artifact.metadata.owner_repository_id, revision: artifact.metadata.source_revision,
      approval_hash: artifact.metadata.approval_hash,
    });
  }
  function replacePlan(parentRefs, overrides = {}) {
    const plan = createApprovedArtifact({
      metadata: { ...initialPlan.metadata, ...overrides, parent_references: parentRefs }, body: initialPlan.body,
    });
    options.approved_parents[1] = plan;
    data.metadata.parent_references[1] = signedRef(plan);
    options.agreed_visual_scope.plan_hash = plan.metadata.approval_hash;
    approveFixture(fixture);
  }
  const otherSpec = createApprovedArtifact({
    metadata: { ...spec.metadata, artifact_id: 'spec:other', contract_id: 'contract:other' },
    body: 'Unrelated approved spec.',
  });
  options.approved_parents.push(otherSpec);
  replacePlan([signedRef(otherSpec)]);
  assert.throws(() => createDesignHandoff(data, options), /DESIGN_PARENT_UNVERIFIED/);
  replacePlan([]);
  assert.throws(() => createDesignHandoff(data, options), /DESIGN_PARENT_UNVERIFIED/);
  replacePlan([signedRef(spec)], { contract_id: 'contract:other' });
  assert.throws(() => createDesignHandoff(data, options), /DESIGN_PARENT_UNVERIFIED/);
  const architecture = createApprovedArtifact({
    metadata: { ...spec.metadata, artifact_kind: 'architecture', artifact_id: 'architecture:orders',
      repository_relative_path: '.sdcorejs/architecture/orders.md', parent_references: [signedRef(spec)] },
    body: 'Orders architecture.',
  });
  options.approved_parents.push(architecture);
  replacePlan([signedRef(architecture)]);
  assert.equal(validateDesignHandoff(createDesignHandoff(data, options), options).completion_authorized, true);
  options.approved_parents.pop();
  assert.throws(() => createDesignHandoff(data, options), /DESIGN_PARENT_UNVERIFIED/);
});

test('old statuses, approval labels, and unhashed records stay readable without authorizing new claims', () => {
  for (const status of ['ready-for-implementation', 'approved', 'draft', 'historical-review-state', undefined]) {
    for (const hash of ['valid', 'absent', 'null']) {
      const record = handoff({ status });
      if (status === undefined) delete record.status;
      if (hash === 'valid') record.metadata.artifact_hash = oldHash(record);
      if (hash === 'null') record.metadata.artifact_hash = null;
      const before = structuredClone(record);
      const read = design.readDesignHandoff(record);
      assert.equal(read.ok, true, JSON.stringify(read.errors));
      assert.equal(read.verification, 'unverified');
      assert.equal(read.completion_authorized, false);
      assert.deepEqual(record, before);
      assert.equal(validateDesignHandoff(record).completion_authorized, false);
    }
  }
  const unknown = withParents(handoff({ status: 'ready-for-implementation' }));
  assert.throws(() => createDesignHandoff(unknown.data, unknown.options), /INVALID_DESIGN_STATUS/);
  const contradictory = withParents();
  contradictory.data.metadata.status = 'approved';
  assert.throws(() => createDesignHandoff(contradictory.data, contradictory.options), /INVALID_DESIGN_STATUS/);
  const corrupt = handoff();
  corrupt.metadata.artifact_hash = oldHash(corrupt);
  corrupt.responsive.notes = 'changed';
  assert.equal(design.readDesignHandoff(corrupt).ok, false);
});

test('a new real product screenshot claim needs a nonblank repository and evidence identity while historical captures stay readable', () => {
  for (const field of ['evidence_id', 'repository_id']) {
    for (const empty of ['', ' 	 ']) {
      const { data, options } = withParents();
      data.product_screenshots[0][field] = empty;
      assert.throws(() => createDesignHandoff(data, options), /INVALID_PRODUCT_SCREENSHOT_PROVENANCE/);
      data.metadata.artifact_hash = oldHash(data);
      assert.equal(design.readDesignHandoff(data).ok, true);
      assert.equal(design.readDesignHandoff(data).completion_authorized, false);
      assert.equal(validateDesignHandoff(data, options).ok, false);
    }
  }
});

for (const status of ['draft', 'reviewed', 'partial']) {
  test(`new durable ${status} records verify the complete approved parent graph while historical reads carry no authority`, () => {
    const { data, options } = visualCandidate();
    const [spec, directPlan] = options.approved_parents;
    const architecture = createApprovedArtifact({
      metadata: { ...spec.metadata, artifact_kind: 'architecture', artifact_id: 'architecture:orders',
        repository_relative_path: '.sdcorejs/architecture/orders.md', parent_references: [data.metadata.parent_references[0]] },
      body: 'Preserve the approved list behavior.',
    });
    const plan = createApprovedArtifact({
      metadata: { ...directPlan.metadata, parent_references: [reference('architecture', architecture.metadata.artifact_id,
        { approval_hash: architecture.metadata.approval_hash })] },
      body: directPlan.body,
    });
    data.metadata.parent_references[1].approval_hash = plan.metadata.approval_hash;
    options.agreed_visual_scope.plan_hash = plan.metadata.approval_hash;
    options.approved_parents = [spec, architecture, plan];
    data.status = status;
    if (status === 'draft') delete data.visual_inspection;
    if (status === 'partial') data.visual_inspection = { status: 'unverified', limitation: 'The mobile viewport is unavailable.' };

    const saved = createDesignHandoff(data, options);
    assert.equal(validateDesignHandoff(saved, options).ok, true);
    assert.equal(validateDesignHandoff(saved, options).completion_authorized, false);
    assert.equal(design.readDesignHandoff(saved).ok, true);
    assert.equal(design.readDesignHandoff(saved).completion_authorized, false);

    for (const parents of [undefined, [], [spec, plan], [spec, architecture, directPlan],
      [spec, { ...architecture, body: 'A different architecture.' }, plan]]) {
      const unresolved = { ...options, approved_parents: parents };
      assert.throws(() => createDesignHandoff(data, unresolved), /DESIGN_PARENT_UNVERIFIED/);
      const strict = validateDesignHandoff(saved, unresolved);
      assert.equal(strict.ok, false);
      assert.ok(strict.errors.some(error => error.code === 'DESIGN_PARENT_UNVERIFIED'));
    }
  });
}

test('approval verifies independent spec and plan snapshots', () => {
  const { data, options } = approvedCandidate();
  assert.throws(() => createDesignHandoff(data, { resolveEvidence: options.resolveEvidence }), /DESIGN_PARENT_UNVERIFIED/);
  for (const mutate of [
    parents => parents.pop(),
    parents => { parents[0].body += ' changed'; },
    parents => { parents[1].metadata.source_revision = SHA_B; },
  ]) {
    const parents = structuredClone(options.approved_parents);
    mutate(parents);
    assert.throws(() => createDesignHandoff(data, { ...options, approved_parents: parents }), /DESIGN_PARENT_UNVERIFIED/);
  }
});

test('module design handoff routes to its module repository', () => {
  const result = resolveDesignHandoffTarget({
    experience_scope: 'module',
    feature: 'orders',
    screens: ['list'],
    module: {
      id: 'orders',
      repository_id: 'github.com/sdcorejs/orders',
      available: true,
      writable: true,
    },
    portal: { repository_id: 'github.com/sdcorejs/portal' },
    execution_host_repository_id: 'github.com/sdcorejs/portal',
  });
  assert.equal(result.status, 'resolved');
  assert.equal(result.owner_repository_id, 'github.com/sdcorejs/orders');
  assert.equal(result.repository_relative_path, '.sdcorejs/design/specs/orders.md');
  assert.equal(result.ledger_relative_path, '.sdcorejs/docs/design/orders.md');
  assert.equal(result.artifact_root, '.sdcorejs/design');
  assert.equal(result.ledger_root, '.sdcorejs/docs/design');
  assert.equal(result.flow_path, '.sdcorejs/design/flows/orders.md');
  assert.equal(result.decisions_path, '.sdcorejs/design/decisions/orders.md');
  assert.equal(result.wireframe_directory, '.sdcorejs/design/wireframes/orders');
  assert.equal(result.png_export_directory, '.sdcorejs/design/exports/png/orders');
  assert.equal(result.reference_directory, '.sdcorejs/design/references/orders');
  assert.deepEqual(result.screens[0], {
    screen: 'list',
    wireframe_html_path: '.sdcorejs/design/wireframes/orders/list.html',
    wireframe_svg_path: '.sdcorejs/design/wireframes/orders/list.svg',
    png_export_path: '.sdcorejs/design/exports/png/orders/list.png',
    reference_path: '.sdcorejs/design/references/orders/list.png',
    legacy_wireframe_html_path: 'design/wireframes/orders/list.html',
    legacy_wireframe_svg_path: 'design/wireframes/orders/list.svg',
    legacy_png_export_path: 'design/exports/png/orders/list.png',
    legacy_reference_path: 'design/references/orders/list.png',
  });
});

test('design handoff validation rejects every root-level legacy write path', () => {
  const cases = [
    {
      label: 'handoff spec',
      input: handoff({
        metadata: {
          ...handoff().metadata,
          repository_relative_path: 'design/specs/orders.md',
        },
      }),
      code: 'INVALID_DESIGN_HANDOFF_PATH',
      field: 'repository_relative_path',
    },
    {
      label: 'editable source',
      input: handoff({
        editable_source: {
          ...handoff().editable_source,
          path: 'design/wireframes/orders/list.html',
        },
      }),
      code: 'INVALID_EDITABLE_SOURCE_PATH',
      field: 'editable_source.path',
    },
    {
      label: 'static export',
      input: handoff({
        static_exports: [
          {
            ...handoff().static_exports[0],
            path: 'design/exports/png/orders/list.png',
          },
        ],
      }),
      code: 'INVALID_STATIC_DESIGN_PROVENANCE',
      field: 'static_exports[0].path',
    },
    {
      label: 'product screenshot',
      input: handoff({
        product_screenshots: [
          {
            ...handoff().product_screenshots[0],
            path: 'design/references/orders/list-real.png',
          },
        ],
      }),
      code: 'INVALID_PRODUCT_SCREENSHOT_PROVENANCE',
      field: 'product_screenshots[0].path',
    },
  ];
  for (const { label, input, code, field } of cases) {
    const result = validateDesignHandoff(input);
    assert.equal(result.ok, false, `${label} must fail closed`);
    assert.ok(
      result.errors.some((error) => error.code === code),
      `${label} must report ${code}`,
    );
    assert.ok(
      result.errors.some(
        (error) => error.code === 'LEGACY_DESIGN_ARTIFACT_PATH' && error.field === field,
      ),
      `${label} must report LEGACY_DESIGN_ARTIFACT_PATH for ${field}`,
    );
  }

  const outsideReferenceRoot = validateDesignHandoff(
    handoff({
      product_screenshots: [
        {
          ...handoff().product_screenshots[0],
          path: '.sdcorejs/design/exports/png/orders/list-real.png',
        },
      ],
    }),
  );
  assert.equal(outsideReferenceRoot.ok, false);
  assert.ok(
    outsideReferenceRoot.errors.some(
      ({ code }) => code === 'INVALID_PRODUCT_SCREENSHOT_PROVENANCE',
    ),
    'a real screenshot must live under the approved references root',
  );
});

test('design artifact context covers the whole bundle and keeps diagnostics local', () => {
  const context = buildDesignArtifactContext({
    feature: 'orders',
    change_ref: 'orders-change',
    source_spec: '.sdcorejs/specs/design/orders.md',
    source_plan: '.sdcorejs/plans/design/orders.md',
    editable_sources: ['.sdcorejs/design/wireframes/orders/list.html'],
    static_exports: ['.sdcorejs/design/exports/png/orders/list.png'],
    product_screenshots: ['.sdcorejs/design/references/orders/list.png'],
    diagnostics: ['.sdcorejs/design/diagnostics/orders/list-failure.png'],
  });
  assert.deepEqual(context.required_with_change.map(({ path: item }) => item), [
    '.sdcorejs/design/flows/orders.md',
    '.sdcorejs/design/specs/orders.md',
    '.sdcorejs/design/decisions/orders.md',
    '.sdcorejs/design/wireframes/orders/list.html',
    '.sdcorejs/design/exports/png/orders/list.png',
    '.sdcorejs/design/references/orders/list.png',
    '.sdcorejs/docs/design/orders.md',
  ]);
  assert.deepEqual(context.local_only.map(({ path: item }) => item), [
    '.sdcorejs/design/diagnostics/orders/list-failure.png',
  ]);
  assert.throws(
    () =>
      buildDesignArtifactContext({
        feature: 'orders',
        change_ref: 'orders-change',
        static_exports: ['design/exports/png/orders/list.png'],
      }),
    /LEGACY_DESIGN_ARTIFACT_PATH/,
  );
  // The declared extension and the <feature>/<screen> depth are gates too, so a
  // stray archive dropped into an export directory cannot ride along.
  assert.throws(
    () =>
      buildDesignArtifactContext({
        feature: 'orders',
        change_ref: 'orders-change',
        static_exports: ['.sdcorejs/design/exports/png/orders/payload.zip'],
      }),
    /INVALID_DESIGN_ARTIFACT_PATH/,
  );
  assert.throws(
    () =>
      buildDesignArtifactContext({
        feature: 'orders',
        change_ref: 'orders-change',
        documents: ['specs', 'flow'],
      }),
    /unknown design document category: specs/,
  );
  assert.throws(
    () =>
      buildDesignArtifactContext({
        feature: 'orders',
        change_ref: 'orders-change',
        diagnostics: ['.sdcorejs/design/exports/png/orders/list.png'],
      }),
    /design diagnostic must live under/,
  );
  assert.throws(
    () => buildDesignArtifactContext({ feature: 'orders' }),
    /change_ref is required/,
  );
});

test('portal shell and composition handoffs remain portal-owned', () => {
  for (const experienceScope of ['portal-shell', 'portal-composition']) {
    const result = resolveDesignHandoffTarget({
      experience_scope: experienceScope,
      feature: `${experienceScope}-design`,
      portal: { repository_id: 'github.com/sdcorejs/portal' },
      execution_host_repository_id: 'github.com/sdcorejs/orders',
    });
    assert.equal(result.owner_repository_id, 'github.com/sdcorejs/portal');
    assert.equal(result.owner_repository_role, 'portal');
  }
});

test('cross-module design has an explicit integration owner and verified durable references', () => {
  const input = handoff({
    metadata: {
      ...handoff().metadata,
      artifact_id: 'design-handoff:portal-orders-users',
      contract_id: 'contract:portal-orders-users',
      requirement_id: 'requirement:portal-orders-users',
      experience_scope: 'cross-module',
      owner_repository_id: 'github.com/sdcorejs/portal',
      owner_repository_role: 'portal',
      owner_module_id: null,
      ownership_scope: 'cross-repository-aggregate',
      repository_relative_path: '.sdcorejs/design/specs/portal-orders-users.md',
      source_revision: SHA_B,
      parent_references: [
        reference('spec', 'spec:portal-orders-users', {
          repository_id: 'github.com/sdcorejs/portal',
          revision: SHA_B,
        }),
        reference('plan', 'plan:portal-orders-users', {
          repository_id: 'github.com/sdcorejs/portal',
          revision: SHA_B,
        }),
      ],
    },
    editable_source: {
      status: 'available',
      path: '.sdcorejs/design/wireframes/portal-orders-users/composition.html',
      format: 'html',
      artifact_hash: HASH_B,
      limitation: null,
    },
    static_exports: [
      {
        path: '.sdcorejs/design/exports/png/portal-orders-users/composition.png',
        classification: 'generated-mockup',
        sha256: 'c'.repeat(64),
        source_editable_artifact_hash: HASH_B,
      },
    ],
    cross_repository_references: [
      {
        repository_id: 'github.com/sdcorejs/orders',
        module_id: 'orders',
        artifact_id: 'design-handoff:orders',
        artifact_kind: 'design-handoff',
        repository_relative_path: '.sdcorejs/design/specs/orders.md',
        revision: SHA_A,
        artifact_hash: HASH_A,
        editable: false,
      },
      {
        repository_id: 'github.com/sdcorejs/users',
        module_id: 'users',
        artifact_id: 'design-handoff:users',
        artifact_kind: 'design-handoff',
        repository_relative_path: '.sdcorejs/design/specs/users.md',
        revision: SHA_B,
        artifact_hash: HASH_B,
        editable: false,
      },
    ],
  });
  const fixture = withParents(input);
  const created = createDesignHandoff(fixture.data, fixture.options);
  assert.equal(created.metadata.owner_repository_id, 'github.com/sdcorejs/portal');
  assert.match(created.metadata.artifact_hash, /^sha256:v1:[a-f0-9]{64}$/);
  assert.equal(created.cross_repository_references.length, 2);

  const stale = validateDesignHandoff(created, {
    repository_revisions: {
      'github.com/sdcorejs/orders': SHA_B,
      'github.com/sdcorejs/users': SHA_B,
    },
  });
  assert.equal(stale.ok, false);
  assert.ok(stale.errors.some(({ code }) => code === 'STALE_DESIGN_REFERENCE'));
});

test('design handoff rejects production code authority and missing approved parents', () => {
  assert.throws(
    () =>
      createDesignHandoff(
        handoff({ production_code_paths: ['src/orders.component.ts'] }),
      ),
    /production code/i,
  );
  assert.throws(
    () =>
      createDesignHandoff(
        handoff({
          metadata: {
            ...handoff().metadata,
            parent_references: [reference('spec', 'spec:orders')],
          },
        }),
      ),
    /approved spec and plan/i,
  );
});

test('editable-source and image provenance gates fail closed', () => {
  const unavailable = validateDesignHandoff(
    handoff({
      editable_source: {
        status: 'unavailable',
        path: null,
        format: null,
        artifact_hash: null,
        limitation: 'No editable design surface is connected.',
      },
    }),
  );
  assert.equal(unavailable.ok, false);
  assert.ok(
    unavailable.errors.some(
      ({ code }) => code === 'EDITABLE_SOURCE_UNAVAILABLE',
    ),
  );

  const fakeScreenshot = validateDesignHandoff(
    handoff({
      product_screenshots: [
        {
          ...handoff().product_screenshots[0],
          classification: 'generated-mockup',
        },
      ],
    }),
  );
  assert.equal(fakeScreenshot.ok, false);
  assert.ok(
    fakeScreenshot.errors.some(
      ({ code }) => code === 'INVALID_PRODUCT_SCREENSHOT_PROVENANCE',
    ),
  );

  const noEvidenceComponent = validateDesignHandoff(
    handoff({
      component_mapping: [
        {
          need: 'orders table',
          component: 'SdTable',
          status: 'confirmed',
          evidence_refs: [],
        },
      ],
    }),
  );
  assert.equal(noEvidenceComponent.ok, false);
  assert.ok(
    noEvidenceComponent.errors.some(
      ({ code }) => code === 'CONFIRMED_COMPONENT_WITHOUT_EVIDENCE',
    ),
  );
});

test('design prose preserves handoff discipline without expanding implementation authority', async () => {
  const [skill, contract, workflow] = await Promise.all([
    readFile(path.join(root, 'skills/tracks/design/sdcorejs-design.md'), 'utf8'),
    readFile(path.join(root, '_refs/shared/design-handoff.md'), 'utf8'),
    readFile(path.join(root, '_refs/design/design-workflow.md'), 'utf8'),
  ]);
  assert.match(workflow, /system-registry\.json/);
  assert.match(workflow, /approved-artifact\.mjs/);
  assert.match(skill + contract, /portal fallback is forbidden/i);
  assert.match(skill + contract, /editable source before PNG/i);
  assert.match(skill + contract, /generated-mockup/);
  assert.match(skill + contract, /real-product-screenshot/);
  assert.match(skill + contract, /responsive/i);
  assert.match(skill + contract, /existing design system/i);
  assert.match(skill + contract, /does not write production code/i);
  assert.match(skill + contract, /must not mutate approved/i);
  assert.match(contract, /\.sdcorejs\/design\/flows\//);
  assert.match(contract, /\.sdcorejs\/design\/specs\//);
  assert.match(contract, /\.sdcorejs\/design\/decisions\//);
  assert.match(contract, /\.sdcorejs\/design\/wireframes\//);
  assert.match(contract, /\.sdcorejs\/design\/exports\/png\//);
  assert.match(contract, /\.sdcorejs\/design\/references\//);
  assert.match(contract, /\.sdcorejs\/docs\/design\//);
  assert.match(workflow, /\.sdcorejs\/product\/user-stories\//);
  assert.match(skill + contract, /read-only compatibility/i);
  assert.match(skill + contract, /artifact-paths\.mjs/);
  assert.match(contract, /LEGACY_DESIGN_ARTIFACT_PATH/);
  assert.match(skill + contract, /local_only/);
  for (const legacyWrite of [
    /Write [^\n]*`design\/specs\//i,
    /repository_relative_path: design\//,
    /Screenshot\/export to `design\/exports\/png\//,
  ]) {
    assert.doesNotMatch(skill, legacyWrite);
    assert.doesNotMatch(contract, legacyWrite);
    assert.doesNotMatch(workflow, legacyWrite);
  }
});
