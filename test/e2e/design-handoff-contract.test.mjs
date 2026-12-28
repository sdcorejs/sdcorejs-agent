import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import {
  buildDesignArtifactContext,
  createDesignHandoff,
  resolveDesignHandoffTarget,
  validateDesignHandoff,
} from '../../_refs/shared/design-handoff.mjs';

import { createApprovedArtifact, verifyApprovedArtifactGraph } from '../../_refs/shared/approved-artifact.mjs';
import { resolveProductDocumentSources } from '../../_refs/shared/product-ledger.mjs';
import { loadCatalogV2, loadContentPacks, validateDesign } from '../../_refs/design/visual-library/library.mjs';
import { catalogDesigns, designForScreen, designTheme, renderDesignDocument, renderDesignFragment } from '../../_refs/design/visual-library/render-template.mjs';
import { HANDOFF_PACKAGE_FILES, buildHandoffPackage, handoffPackagePaths, packageRefs, stableJson } from '../../_refs/design/visual-library/handoff-package.mjs';
import { importTokens } from '../../_refs/design/visual-library/brand-tokens.mjs';
import { createVisualSelection, visualScreenDigest } from '../../_refs/design/visual-library/selection.mjs';
import { recommendDesignOptions, toComparisonScreen } from '../../_refs/design/visual-library/advisor.mjs';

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
    status: 'ready-for-implementation',
    ...overrides,
  };
}

test('a missing Product story or criterion ends in an in-chat design draft before durable output', async () => {
  const guide = await readFile(path.join(root, 'skills/tracks/design/sdcorejs-design.md'), 'utf8');
  const draft = guide.match(/^### Exploratory draft\n([\s\S]*?)(?=^##? )/mu)?.[1];
  assert.ok(draft, 'a distinct draft route must be reachable before the durable workflow');
  assert.match(draft, /(?:in (?:the )?(?:current )?(?:chat|conversation)|in-chat)/iu);
  assert.match(draft, /inferred - needs confirmation/u);
  assert.match(draft, /(?:no|do not|without) (?:write |create )?(?:any )?(?:file|artifact|ledger)/iu);
  assert.match(draft, /(?:no|do not|without) (?:invent|synthesize|fabricate|supply|generate)[^\n]*ID/iu);
  assert.match(draft, /stop/iu);
  const files = { '.sdcorejs/product/prds/orders.md': '# Orders\nShow eligible orders.' };
  const result = resolveProductDocumentSources({ files, feature: 'orders' });
  assert.ok(result.sources.filter(source => ['user_stories', 'acceptance_criteria'].includes(source.category)).every(source => source.status === 'missing'));
  assert.deepEqual(Object.keys(files), ['.sdcorejs/product/prds/orders.md']);
});

test('a verified compact story and criterion reach a durable handoff with actual approved parent snapshots', async () => {
  const { draft } = JSON.parse(await readFile(path.join(root, '_refs/product/compact-preview-example.json'), 'utf8'));
  const document = '.sdcorejs/product/prds/orders.md';
  const product = resolveProductDocumentSources({ feature: 'orders', files: { [document]: draft } });
  assert.equal(product.status, 'resolved');
  for (const category of ['user_stories', 'acceptance_criteria']) {
    const source = product.sources.find(entry => entry.category === category);
    assert.equal(source.readPath, document);
    assert.equal(source.state, 'compact-section');
    assert.ok(draft.includes('id="' + source.anchor + '"'));
  }
  const input = handoff();
  const parent = (kind, body, parents = []) => createApprovedArtifact({
    metadata: { ...input.metadata, artifact_kind: kind, artifact_id: kind + ':orders', parent_repository_id: null,
      approval_source: 'explicit-user-choice', approved_by: 'test reviewer', approved_at: '2026-07-31T12:00:00.000Z',
      repository_relative_path: '.sdcorejs/' + kind + 's/design/orders.md', parent_references: parents },
    body,
  });
  const ref = ({ metadata }) => reference(metadata.artifact_kind, metadata.artifact_id, { approval_hash: metadata.approval_hash });
  const spec = parent('spec', 'AC-001. Search visible orders by display code.');
  const plan = parent('plan', 'Design the bounded Orders list for AC-001.', [ref(spec)]);
  assert.equal(verifyApprovedArtifactGraph(plan, [spec]).parent_references_verified, 1);
  input.metadata.parent_references = [ref(spec), ref(plan)];
  const created = createDesignHandoff(input);
  assert.equal(validateDesignHandoff(created).ok, true);
  const context = buildDesignArtifactContext({ feature: 'orders', change_ref: created.metadata.change_ref,
    source_spec: spec.metadata.repository_relative_path, source_plan: plan.metadata.repository_relative_path,
    editable_sources: [created.editable_source.path], static_exports: created.static_exports.map(item => item.path) });
  assert.ok(context.required_with_change.some(entry => entry.path === '.sdcorejs/docs/design/orders.md'));
  assert.throws(() => verifyApprovedArtifactGraph(plan, []), /unavailable/);
  assert.throws(() => verifyApprovedArtifactGraph(plan, [{ ...spec, body: 'Changed after approval' }]), /hash mismatch/);
});

test('design handoff rejects wrong depth and extension before durable artifact closure', () => {
  for (const [field, closureField, code, invalidPaths] of [
    ['editable_source', 'editable_sources', 'INVALID_EDITABLE_SOURCE_PATH',
      ['.sdcorejs/design/wireframes/orders.txt', '.sdcorejs/design/wireframes/orders/extra/list.html']],
    ['static_exports', 'static_exports', 'INVALID_STATIC_DESIGN_PROVENANCE',
      ['.sdcorejs/design/exports/png/orders/list.txt', '.sdcorejs/design/exports/png/list.png']],
    ['product_screenshots', 'product_screenshots', 'INVALID_PRODUCT_SCREENSHOT_PROVENANCE',
      ['.sdcorejs/design/references/orders/list.pdf', '.sdcorejs/design/references/orders/extra/list.png']],
  ]) {
    for (const candidate of invalidPaths) {
      const input = handoff();
      const item = Array.isArray(input[field]) ? input[field][0] : input[field];
      item.path = candidate;
      assert.throws(() => buildDesignArtifactContext({ feature: 'orders', change_ref: 'orders-change', [closureField]: [candidate] }), /INVALID_DESIGN_ARTIFACT_PATH/);
      assert.ok(validateDesignHandoff(input).errors.some(error => error.code === code), candidate);
      assert.throws(() => createDesignHandoff(input), new RegExp(code));
    }
  }
});

test('Design offers a bounded spacing or focus answer without loading the durable workflow', async () => {
  const guide = await readFile(path.join(root, 'skills/tracks/design/sdcorejs-design.md'), 'utf8');
  const route = guide.split('\n').find(line => /\| Bounded advice \|/u.test(line));
  assert.ok(route, 'a direct Design request must be able to stop at advice');
  assert.match(route, /spacing/iu);
  assert.match(route, /focus/iu);
  assert.doesNotMatch(route, /artifact-lifecycle|mobile-design|design-handoff|legacy-layout/u);
  const advice = guide.match(/^## Bounded advice\n([\s\S]*?)(?=^## )/mu)?.[1] ?? '';
  assert.match(advice, /token/iu);
  assert.match(advice, /(?:no|without) (?:Design )?(?:artifact|ledger|files)/iu);
  assert.match(advice, /implementation executor/iu);
  assert.match(advice, /sdcorejs-review/u);
  assert.ok(Buffer.byteLength(guide) < 8192, 'the Design router fits within 8 KiB');
  for (const mode of ['Exploratory draft', 'Durable handoff', 'Legacy migration']) {
    assert.ok(guide.includes('| ' + mode + ' |'), mode);
  }
});

test('Design distinguishes an inspected render from authored bytes, generated PNGs and running application evidence', async () => {
  const reference = await readFile(path.join(root, '_refs/shared/design-handoff.md'), 'utf8');
  const inspection = reference.match(/^## Inspect the rendered handoff\n([\s\S]*?)(?=^## )/mu)?.[1] ?? '';
  for (const requirement of [
    /available renderer/iu, /open and inspect/iu, /editable.source hash/iu,
    /state/iu, /content width/iu, /observation/iu, /NOT RUN/u, /partial/u,
    /running application/iu,
  ]) assert.match(inspection, requirement);
  const statuses = reference.match(/^## Ledger status\n([\s\S]*?)(?=^## )/mu)?.[1] ?? '';
  for (const name of ['draft', 'partial', 'reviewed', 'approved']) {
    assert.ok(statuses.includes('| `' + name + '` |'), name);
  }
  assert.match(statuses, /explicit[^\n]*owner/iu);
  assert.match(statuses, /(?:hash|revision)/iu);
  assert.match(statuses, /(?:stale|invalidate)/iu);
  assert.match(statuses, /(?:do not|without) (?:request|ask|add)[^\n]*approval/iu);
});

test('legacy migration is reachable on demand and current web handoffs need no mobile or legacy playbook', async () => {
  const guide = await readFile(path.join(root, 'skills/tracks/design/sdcorejs-design.md'), 'utf8');
  const row = label => guide.split('\n').find(line => line.includes('| ' + label + ' |')) ?? '';
  assert.match(row('Durable handoff'), /design-handoff\.md/u);
  assert.doesNotMatch(row('Durable handoff'), /mobile-design|legacy-layout/u);
  assert.match(row('Legacy migration'), /legacy-layout\.md/u);
  const legacy = await readFile(path.join(root, '_refs/design/legacy-layout.md'), 'utf8');
  assert.match(legacy, /CANONICAL_LEGACY_CONFLICT/u);
  assert.match(legacy, /planDesignArtifactMigration/u);
  assert.match(guide, /(?:only (?:for|when)|if)[^\n]*mobile[^\n]*mobile-design\.md/iu);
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
  const created = createDesignHandoff(input);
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
  const [skill, contract] = await Promise.all([
    readFile(path.join(root, 'skills/tracks/design/sdcorejs-design.md'), 'utf8'),
    readFile(path.join(root, '_refs/shared/design-handoff.md'), 'utf8'),
  ]);
  assert.match(skill, /system-registry\.json/);
  assert.match(skill, /approved-artifact\.mjs/);
  assert.match(skill + contract, /portal fallback is forbidden/i);
  assert.match(skill + contract, /editable source before PNG/i);
  assert.match(skill + contract, /generated-mockup/);
  assert.match(skill + contract, /real-product-screenshot/);
  assert.match(skill + contract, /responsive/i);
  assert.match(skill + contract, /existing design system/i);
  assert.match(skill + contract, /does not write production code/i);
  assert.match(skill + contract, /must not mutate approved/i);
  assert.match(skill, /\.sdcorejs\/design\/flows\//);
  assert.match(skill, /\.sdcorejs\/design\/specs\//);
  assert.match(skill, /\.sdcorejs\/design\/decisions\//);
  assert.match(skill, /\.sdcorejs\/design\/wireframes\//);
  assert.match(skill, /\.sdcorejs\/design\/exports\/png\//);
  assert.match(skill, /\.sdcorejs\/design\/references\//);
  assert.match(skill, /\.sdcorejs\/docs\/design\//);
  assert.match(skill, /\.sdcorejs\/product\/user-stories\//);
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
  }
});

test('design craft loop scores previews and handoff without changing approval gates', async () => {
  const { CRAFT_THRESHOLDS } = await import('../../_refs/shared/visual-craft.mjs');
  const skillPath = path.join(root, 'skills/tracks/design/sdcorejs-design.md');
  const skill = await readFile(skillPath, 'utf8');
  const flat = skill.replace(/\s+/g, ' ');
  const loop = flat.match(/Craft loop for previews and handoff:[^#]*/)?.[0] ?? '';
  assert.ok(loop, 'the design skill documents the craft loop');
  assert.match(loop, /render each screen, probe it with `collectCraftRecords`, score it with the \[visual craft rubric\]/);
  assert.match(loop, /then fix the weakest dimension as Pass 2 of `_refs\/design\/frontend-design\.md` details/);
  const { craft_ready_min: ready } = CRAFT_THRESHOLDS.verdict;
  assert.equal(`${ready}/${CRAFT_THRESHOLDS.max_score}`, '14/16');
  assert.equal(CRAFT_THRESHOLDS.max_polish_rounds, 2);
  assert.match(loop, /self-review evidence and never approval/);
  for (const [link, target] of [
    ['../../../_refs/shared/review-visual-craft.md', '_refs/shared/review-visual-craft.md'],
    ['../../../_refs/design/uiux/craft.md', '_refs/design/uiux/craft.md'],
  ]) {
    assert.ok(loop.includes(`](${link})`), `the loop links ${target}`);
    assert.equal(path.resolve(path.dirname(skillPath), link), path.join(root, target));
    await readFile(path.join(root, target), 'utf8');
  }
  for (const gate of [
    'A selected preview is feedback.',
    'Missing, stale or conflicting inputs block durable output.',
  ]) {
    assert.ok(skill.includes(gate), `approval gate stays verbatim: ${gate}`);
  }
  assert.doesNotMatch(loop, /approv(?:e|es|ed) the design|satisf(?:y|ies) (?:an|the) approval/i);

  const guidePath = path.join(root, '_refs/design/frontend-design.md');
  const guide = (await readFile(guidePath, 'utf8')).replace(/\r\n?/g, '\n');
  const pass2 = (guide.split('\n### Pass 2 - Critique And Revise\n')[1] ?? '')
    .replace(/^```[^\n]*\n[\s\S]*?\n```$/gm, '').split(/\n#{2,3} /)[0].replace(/\s+/g, ' ');
  assert.ok(pass2, 'frontend-design.md keeps its Pass 2 section');
  assert.match(pass2, /When a browser is available, render each screen, run the craft probe, score it with the \[visual craft rubric\]/);
  assert.match(pass2, /and fix the weakest dimension/);
  assert.ok(pass2.includes(`Stop at ${ready}/${CRAFT_THRESHOLDS.max_score}; if ${CRAFT_THRESHOLDS.max_polish_rounds} rounds do not reach it, record an accepted deviation (dimension, reason, accepted by).`));
  assert.match(pass2, /Only the user or design owner accepts it, never the agent itself\./);
  assert.match(pass2, /Without a browser, record the limitation\./);
  for (const [link, target] of [
    ['../shared/review-visual-craft.md', '_refs/shared/review-visual-craft.md'],
    ['uiux/craft.md', '_refs/design/uiux/craft.md'],
  ]) {
    assert.ok(pass2.includes(`](${link})`), `Pass 2 links ${target}`);
    assert.equal(path.resolve(path.dirname(guidePath), link), path.join(root, target));
    await readFile(path.join(root, target), 'utf8');
  }
  assert.ok(guide.replace(/\s+/g, ' ').includes('Derive radius, borders and shadow from the existing system and grouping needs; do not enforce a universal radius limit.'));
});

// ---------------------------------------------------------------------------
// Editable FE handoff package (PC-005): design.json, DTCG tokens, CSS variables,
// preview HTML, component map and states, bound to the design handoff validator.
// ---------------------------------------------------------------------------

const designCatalog = loadCatalogV2();
const designPacks = loadContentPacks({ catalog: designCatalog });
const packScreen = (template) => designPacks.flatMap((p) => p.screens).find((s) => s.template === template);
const PACKAGE_AT = { feature: 'orders', screen: 'list' };

function packagedHandoff(pkg) {
  const preview = `sha256:v1:${pkg.editable_preview_sha256}`;
  const base = handoff();
  return handoff({
    editable_source: { ...base.editable_source, path: handoffPackagePaths(PACKAGE_AT)['preview.html'], artifact_hash: preview },
    static_exports: base.static_exports.map((item) => ({ ...item, source_editable_artifact_hash: preview })),
    package_refs: packageRefs(pkg, PACKAGE_AT),
  });
}

test('a handoff package holds six deterministic files that round-trip into the design system', () => {
  for (const template of ['op-approval-inbox', 'dash-sales', 'web-page-saas']) {
    const design = designForScreen(packScreen(template), { catalog: designCatalog });
    const pkg = buildHandoffPackage(design, { catalog: designCatalog });
    assert.deepEqual(Object.keys(pkg.files), [...HANDOFF_PACKAGE_FILES], template);
    const again = buildHandoffPackage(structuredClone(design), { catalog: designCatalog });
    assert.deepEqual(again.files, pkg.files, `${template}: byte-identical for the same input`);
    assert.deepEqual(again.sha256, pkg.sha256);
    for (const file of HANDOFF_PACKAGE_FILES) assert.match(pkg.sha256[file], /^sha256:v1:[a-f0-9]{64}$/);
    assert.equal(pkg.files['design.json'], stableJson(design));
    assert.deepEqual(validateDesign(JSON.parse(pkg.files['design.json']), { catalog: designCatalog }), []);
    assert.equal(pkg.files['preview.html'], renderDesignDocument(design, { catalog: designCatalog }));
    const theme = designTheme(design, { catalog: designCatalog });
    const imported = importTokens(JSON.parse(pkg.files['tokens.json']), { format: 'dtcg' });
    assert.equal(imported.unknown.length, 0, `${template}: every DTCG token maps back`);
    assert.equal(imported.theme.color.light.accent, theme.color.light.accent);
    assert.match(pkg.files['tokens.css'], new RegExp(`--pp-accent:\\s*${theme.color.light.accent}`, 'i'));
    const rows = JSON.parse(pkg.files['component-map.json']);
    assert.ok(rows.length > 0, `${template}: component map is not empty`);
    for (const row of rows) {
      assert.deepEqual(Object.keys(row).sort(), ['component', 'evidence_refs', 'need', 'status']);
      for (const ref of row.evidence_refs) assert.match(ref.revision, /^[a-f0-9]{40}$/);
    }
    assert.equal(pkg.target, template.startsWith('web-') ? 'nextjs' : 'angular_core_ui');
    const states = JSON.parse(pkg.files['states.json']);
    assert.deepEqual(states.selected, design.state);
    const declared = designCatalog.templates.find((t) => t.id === template).states;
    assert.deepEqual([...states.base_states, ...states.modifiers].sort(), [...declared].sort(), `${template}: states.json lists exactly the declared states`);
    assert.ok(states.base_states.includes('data'));
  }
});

test('editing a design changes its preview and hashes, and the handoff validator still accepts it', () => {
  const design = designForScreen(packScreen('op-approval-inbox'), { catalog: designCatalog });
  const pkg = buildHandoffPackage(design, { catalog: designCatalog });
  const accepted = validateDesignHandoff(packagedHandoff(pkg));
  assert.deepEqual(accepted.errors.filter((e) => /PACKAGE|EDITABLE/.test(e.code)), []);
  const edited = structuredClone(design);
  edited.overrides.tokens = { 'color.light.accent': '#0b5394' };
  const changed = buildHandoffPackage(edited, { catalog: designCatalog });
  assert.notEqual(changed.editable_preview_sha256, pkg.editable_preview_sha256);
  assert.notEqual(changed.sha256['design.json'], pkg.sha256['design.json']);
  assert.notEqual(changed.files['tokens.json'], pkg.files['tokens.json']);
  assert.deepEqual(validateDesignHandoff(packagedHandoff(changed)).errors.filter((e) => /PACKAGE|EDITABLE/.test(e.code)), []);
});

test('package refs fail closed on missing, duplicate, mixed, misplaced or unhashed files', () => {
  const pkg = buildHandoffPackage(designForScreen(packScreen('dash-sales'), { catalog: designCatalog }), { catalog: designCatalog });
  const codes = (mutate) => {
    const input = packagedHandoff(pkg);
    mutate(input.package_refs, input);
    return validateDesignHandoff(input).errors.map((e) => e.code);
  };
  assert.ok(codes((refs) => refs.pop()).includes('INVALID_PACKAGE_REFS'));
  assert.ok(codes((refs) => { refs[1] = { ...refs[0] }; }).includes('DUPLICATE_PACKAGE_FILE'));
  assert.ok(codes((refs) => { refs[0] = { ...refs[0], path: refs[0].path.replace('/orders/list/', '/orders/detail/') }; }).includes('MIXED_PACKAGE_SCREENS'));
  assert.ok(codes((refs) => { refs[0] = { ...refs[0], path: '.sdcorejs/design/packages/orders/design.json' }; }).includes('INVALID_PACKAGE_REF_PATH'));
  assert.ok(codes((refs) => { refs[0] = { ...refs[0], sha256: 'abc' }; }).includes('INVALID_PACKAGE_REF_HASH'));
  assert.ok(codes((refs) => { refs[0] = { ...refs[0], extra: true }; }).includes('INVALID_PACKAGE_REF'));
  assert.ok(codes((refs, input) => { input.package_refs = 'design.json'; }).includes('INVALID_PACKAGE_REFS'));
  assert.deepEqual(validateDesignHandoff(handoff()).errors.filter((e) => /PACKAGE/.test(e.code)), [], 'package_refs stay optional');
  assert.throws(() => handoffPackagePaths({ feature: 'Orders', screen: 'list' }), TypeError);
  assert.throws(() => buildHandoffPackage({ ...designForScreen(packScreen('dash-sales'), { catalog: designCatalog }), library_revision: 'stale' }, { catalog: designCatalog }), TypeError);
  assert.throws(() => buildHandoffPackage(designForScreen(packScreen('dash-sales'), { catalog: designCatalog }), { catalog: designCatalog, target: 'vue' }), /Unknown component target/);
});

test('a design selection binds the handoff to the exact selected preview bytes', () => {
  const screen = toComparisonScreen(recommendDesignOptions({ profile: 'ops', jobs: ['approve-requests'], domain: 'erp' }, { catalog: designCatalog, packs: designPacks }));
  const response = { screen_id: screen.screen_id, screen_digest: visualScreenDigest(screen), selected_option_ids: ['option-1'], feedback: '' };
  const result = createVisualSelection({ screen, response });
  const pkg = buildHandoffPackage(screen.options[0].preview.design, { catalog: designCatalog });
  const bound = validateDesignHandoff({ ...packagedHandoff(pkg), visual_selection: { screen, response, result } });
  assert.deepEqual(bound.errors.filter((e) => /VISUAL_SELECTION/.test(e.code)), []);
  const other = buildHandoffPackage(screen.options[1].preview.design, { catalog: designCatalog });
  const mismatch = validateDesignHandoff({ ...packagedHandoff(other), visual_selection: { screen, response, result } });
  assert.ok(mismatch.errors.some((e) => e.code === 'VISUAL_SELECTION_SOURCE_MISMATCH'));
  const check = (refs) => validateDesignHandoff({ ...packagedHandoff(pkg), package_refs: refs, visual_selection: { screen, response, result } }).errors;
  assert.deepEqual(check(packageRefs(pkg, PACKAGE_AT)), []);
  const alternate = buildHandoffPackage(screen.options[0].preview.design, { target: 'nextjs' });
  assert.deepEqual(check(packageRefs(alternate, PACKAGE_AT).reverse()), []);
  assert.ok(check(packageRefs(other, PACKAGE_AT)).some(e => e.code === 'PACKAGE_SELECTION_MISMATCH'));
  for (const file of Object.keys(pkg.sha256).filter(f => f !== 'preview.html')) {
    const refs = packageRefs(pkg, PACKAGE_AT);
    refs.find(ref => ref.path.endsWith('/' + file)).sha256 = HASH_A;
    assert.ok(check(refs).some(e => e.code === 'PACKAGE_SELECTION_MISMATCH'), file);
  }
  const swapped = { ...packagedHandoff(pkg), package_refs: packageRefs(other, PACKAGE_AT) };
  assert.ok(validateDesignHandoff(swapped).errors.some(e => e.code === 'PACKAGE_SOURCE_MISMATCH'));
  const misplaced = packageRefs(pkg, { ...PACKAGE_AT, screen: 'detail' });
  assert.ok(check(misplaced).some(e => e.code === 'PACKAGE_SOURCE_MISMATCH'));
  assert.ok(validateDesignHandoff({ ...packagedHandoff(pkg), package_refs: misplaced }).errors.some(e => e.code === 'PACKAGE_SOURCE_MISMATCH'));
});

test('a handoff maps legacy layouts and charts, and states.json carries copy, behaviour and restricted actions', () => {
  // No pack screen uses a legacy template any more; an inline screen keeps the legacy mapping covered.
  const legacyScreen = { id: 'legacy-list', pack: 'pack-crm', template: 'op-list', variant: 'standard', content: { pattern: {} } };
  const legacy = buildHandoffPackage(designForScreen(legacyScreen, { catalog: designCatalog }), { catalog: designCatalog });
  const legacyRows = JSON.parse(legacy.files['component-map.json']);
  assert.ok(legacyRows.some((r) => r.status === 'candidate' && /sd-table/.test(r.component)), 'a legacy list maps to its nearest table evidence');
  assert.equal(legacyRows.at(-1).status, 'unknown', 'the legacy layout itself stays to be confirmed');
  assert.deepEqual(validateDesignHandoff(packagedHandoff(legacy)).errors ?? [], []);
  const dash = designForScreen(packScreen('dash-executive'), { catalog: designCatalog });
  const dashRows = JSON.parse(buildHandoffPackage(dash, { catalog: designCatalog }).files['component-map.json']);
  const charts = Object.entries(dash.content.regions).filter(([, slots]) => slots?.chart);
  assert.ok(charts.length > 0);
  for (const [region, { chart }] of charts) {
    assert.ok(dashRows.some((r) => r.status === 'new' && r.need === `${chart.type} chart in ${region}: ${chart.title}`), `${region}: chart row`);
  }
  const ops = buildHandoffPackage(designForScreen(packScreen('op-approval-inbox'), { catalog: designCatalog }), { catalog: designCatalog });
  const states = JSON.parse(ops.files['states.json']);
  for (const s of states.base_states.filter((b) => b !== 'data')) {
    assert.ok(states.copy[s] && (states.copy[s].title || states.copy[s].text), `${s}: copy`);
  }
  if (states.copy.error) assert.ok(states.copy.error.action, 'an error offers its recovery');
  assert.match(states.behaviour['permission-denied'], /hidden/);
  assert.ok(Array.isArray(states.restricted_actions));
});

test('states.json describes only declared states and tells the FE what a form shows after submit', () => {
  const web = buildHandoffPackage(designForScreen(packScreen('web-page-lead-gen'), { catalog: designCatalog }), { catalog: designCatalog });
  const webStates = JSON.parse(web.files['states.json']);
  assert.ok(webStates.modifiers.includes('saving'));
  assert.equal(webStates.form_outcomes.status, 'to-design');
  assert.match(webStates.form_outcomes.submitted, /next step/);
  assert.match(webStates.form_outcomes['submit-error'], /Keep the entered values/);
  assert.ok(!('loading' in webStates.behaviour) && !('permission-denied' in webStates.behaviour), 'no ops toolbar rules on a page without those states');
  assert.ok('saving' in webStates.behaviour && 'validation' in webStates.behaviour);
  assert.deepEqual(validateDesignHandoff(packagedHandoff(web)).errors ?? [], []);
  const ops = JSON.parse(buildHandoffPackage(designForScreen(packScreen('op-audit-log'), { catalog: designCatalog }), { catalog: designCatalog }).files['states.json']);
  assert.ok(!ops.modifiers.includes('saving'));
  assert.ok('loading' in ops.behaviour && 'permission-denied' in ops.behaviour && 'other' in ops.behaviour);
  assert.ok(!('form_outcomes' in ops), 'no submit outcome where no form saves');
});

test('states.json lists destructive actions with their pattern, drawn confirm step and consequence', () => {
  const byId = (id) => designPacks.flatMap((p) => p.screens).find((s) => s.id === id);
  const states = (id) => JSON.parse(buildHandoffPackage(designForScreen(byId(id), { catalog: designCatalog }), { catalog: designCatalog }).files['states.json']);
  const role = states('erp-approver-role').destructive_actions;
  const discard = role.find((a) => a.label === 'Discard my changes');
  assert.equal(discard.pattern, 'confirm');
  assert.equal(discard.confirm_step, 'drawn', 'an inline confirm panel is drawn');
  assert.match(discard.consequence, /lost/);
  const remove = role.find((a) => a.label === 'Remove');
  assert.equal(remove.confirm_step, 'to-design', 'a row trigger whose confirm the preview does not draw is left to design');
  assert.ok(remove.count >= 2, 'repeated row triggers collapse into one counted entry');
  const archive = states('crm-notifications').destructive_actions;
  assert.deepEqual(archive.map((a) => [a.label, a.pattern, a.confirm_step]), [['Archive', 'undo', 'not-applicable']]);
  assert.match(archive[0].consequence, /restore/);
  assert.deepEqual(states('crm-accounts').destructive_actions, [], 'a screen without destructive triggers lists none');
});

test('artifact context requires all five package files and their matching editable HTML', () => {
  const pkg = buildHandoffPackage(designForScreen(packScreen('dash-sales')));
  const refs = packageRefs(pkg, PACKAGE_AT);
  const input = { feature: 'orders', change_ref: 'orders-1', editable_sources: [handoffPackagePaths(PACKAGE_AT)['preview.html']] };
  const paths = (options) => buildDesignArtifactContext(options).required_with_change.map(x => x.path);
  const original = paths(input);
  assert.deepEqual(paths({ ...input, package_refs: refs }).sort(), [...original, ...refs.map(x => x.path)].sort());
  for (const path of Object.values(handoffPackagePaths(PACKAGE_AT))) assert.ok(paths({ ...input, package_refs: refs }).includes(path));
  for (const omitted of refs) assert.throws(() => paths({ ...input, package_refs: refs.filter(x => x !== omitted) }), /PACKAGE/);
  for (const bad of [[refs[0], ...refs.slice(0, -1)], [{ ...refs[0], sha256: 'bad' }, ...refs.slice(1)], null, [null], []]) {
    assert.throws(() => paths({ ...input, package_refs: bad }), /PACKAGE/);
  }
  assert.throws(() => paths({ ...input, package_refs: refs, editable_sources: [] }), /PACKAGE/);
  assert.throws(() => paths({ ...input, package_refs: refs, feature: 'products' }), /PACKAGE/);
});

test('confirmation and undo descriptions survive colliding action labels in the preview and FE package', () => {
  for (const labels of [['\u524a\u9664', '\u53d6\u6d88'], ['A-B', 'A B']]) {
    for (const mode of ['confirm', 'undo']) {
      const design = catalogDesigns({ catalog: designCatalog }).find(x => x.template.id === 'op-work-queue').design;
      const messages = ['Delete one record', 'Cancel the transfer'];
      design.content.regions.header.actions = labels.map((label, i) => ({
        label, kind: 'danger', ...(mode === 'confirm' ? { confirm: { text: messages[i], action: 'Proceed' } } : { undo: messages[i] }),
      }));
      const { html } = renderDesignFragment(design, { scope: 'check', catalog: designCatalog });
      const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
      assert.equal(new Set(ids).size, ids.length);
      const actions = JSON.parse(buildHandoffPackage(design).files['states.json']).destructive_actions;
      assert.deepEqual(actions.filter(a => labels.includes(a.label)).map(a => a.consequence), messages);
    }
  }
});
