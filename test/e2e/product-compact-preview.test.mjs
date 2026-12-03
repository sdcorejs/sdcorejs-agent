import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { resolveProductDocumentSources } from '../../_refs/shared/product-ledger.mjs';

const cli = fileURLToPath(new URL('../../_refs/product/task-breakdown/check.mjs', import.meta.url));
const guide = readFileSync(new URL('../../_refs/product/compact-seed.md', import.meta.url), 'utf8');
const draft = guide.split('\x60\x60\x60markdown\n')[1].split('\n\x60\x60\x60')[0];
const prd = '.sdcorejs/product/prds/orders.md';
const repository = { repository_id: 'github.com/example/orders', available: true, writable: true };
const input = {
  scope: 'repository', feature: 'orders', repository, execution_host_repository_id: repository.repository_id,
  compact: { story_ids: ['US1'], scope_confirmed: true, risk: 'low', conflicts: [] }, files: [],
  expected: { change_ref: 'orders-search', source_spec: 'none', source_plan: 'none' }, draft,
};

function preview(overrides = {}) {
  const p = spawnSync(process.execPath, [cli, 'compact-preview', '-'], { input: JSON.stringify({ ...input, ...overrides }), encoding: 'utf8' });
  assert.ifError(p.error);
  return { exit: p.status, ...JSON.parse(p.stdout) };
}

test('compact-preview resolves physical sources and four anchors from the shipped example without a repository root', () => {
  const result = preview();
  assert.equal(result.exit, 0, JSON.stringify(result.errors));
  assert.equal(result.root, null);
  assert.equal(result.result.layout, 'compact');
  assert.equal(result.result.prd_path, prd);
  assert.equal(result.result.ledger_path, '.sdcorejs/docs/product/orders.md');
  assert.deepEqual(result.result.anchors, ['product-user-stories', 'product-acceptance-criteria', 'product-uat-checklist', 'product-decisions']);
  const example = JSON.parse(readFileSync(new URL('../../_refs/product/compact-preview-example.json', import.meta.url)));
  assert.equal(example.draft.trimEnd(), draft.trimEnd());
  assert.equal(preview(example).valid, true);
});

test('compact-preview rejects incomplete, ambiguous or malformed observed inventories and identifies content', () => {
  for (const files of [undefined, {}, {path: prd, text: draft}, [{path: prd, bytes: [1]}], [{path: prd, text: draft}], [{path: prd, content: null}], [{path: '../orders.md', content: ''}], [{path: 'x', content: 'a'}, {path: './x', content: 'b'}]]) {
    const result = preview({files});
    assert.equal(result.exit, 1);
    assert.equal(result.errors[0].code, 'FILES_INVALID');
    assert.match(result.errors[0].message, /content/iu);
  }
  for (const record of [{path: prd,text:draft}, {path: prd,bytes:Buffer.from(draft)}]) {
    assert.throws(() => resolveProductDocumentSources({ feature:'orders', files:[record] }), /content/iu);
  }
  assert.equal(resolveProductDocumentSources({feature:'orders', files:{[prd]:'# Full PRD'}}).layout, 'full');
  assert.equal(resolveProductDocumentSources({feature:'orders', files:{'product/prds/orders.md':'# Historical PRD'}}).sources[0].status, 'legacy-fallback');
});

test('compact-preview binds the separate owner inventory, agreed context and story before accepting a draft', () => {
  const cases = [
    {feature:['orders']}, {files:[{path:'bad\0path',content:''}]}, {files:[{path:'C:relative',content:''}]}, {repository:{...repository,writable:false}}, {execution_host_repository_id:undefined}, {scope:'module'},
    {scope:'cross-repository-aggregate',portal:repository}, {files:[{path:prd,content:'# Full PRD'}]},
    {files:[{path:'product/prds/orders.md',content:draft}]}, {files:[{path:'.sdcorejs/product/decisions/orders.md',content:'# Existing decision'}]},
    {draft:draft.replace('id="product-decisions"','id="missing"')}, {draft:draft.replace('US1.', 'US10.')},
    {compact:{...input.compact,risk:'high'}}, {expected:undefined},
    ...Object.keys(input.expected).map(field => ({expected:{...input.expected,[field]:'different'}})),
  ];
  for (const value of cases) {
    const result = preview(value);
    assert.equal(result.exit, 1, JSON.stringify(value));
    assert.equal(result.valid, false);
    assert.equal(result.result, null);
    assert.ok(result.errors[0].message);
  }
  const module = {id:'orders', ...repository};
  assert.equal(preview({scope:'module',module,repository:undefined}).valid,true);
});

test('compact preview checks the observed portal as well as repository and module owners', () => {
  const scope = 'portal-composition';
  for (const observation of [{}, {available:false,writable:true}, {available:true,writable:false}]) {
    const result = preview({scope, portal: {repository_id: repository.repository_id, ...observation}});
    assert.equal(result.exit, 1);
    assert.equal(result.result, null);
  }
  assert.equal(preview({scope, portal: repository}).exit, 0);
});

test('compact preview binds one visible story declaration even for project-specific IDs', () => {
  const compact = {...input.compact, story_ids: ['ORD-42']};
  for (const story of ['[Browse](https://example.test/ORD-42).', 'See another story named ORD-42.',
    'ORD-42. Search.\nORD-43. Edit.', '| ORD-42 | Search |\n| ORD-43 | Edit |', '[ORD-42]: https://example.test/example']) {
    const result = preview({compact, draft: draft.replace('US1. Find a visible order by its display code.', story)});
    assert.equal(result.exit, 1, story);
    assert.equal(result.errors[0].code, 'STORY_MISMATCH');
  }
  for (const story of ['ORD-42. Search; related ORD-43.', 'ORD-42. Search.\nNote: Keep the current visibility scope.\n- Goal: Find a visible order.', '| Story | Description |\n|---|---|\n| ORD-42 | Find ORD-43 |', '- **ORD-42**: Search an order.']) {
    assert.equal(preview({compact, draft: draft.replace('US1. Find a visible order by its display code.', story)}).exit, 0, story);
  }
});
