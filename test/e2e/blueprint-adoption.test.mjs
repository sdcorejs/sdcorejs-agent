import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { assembleProjectContext } from '../../_refs/shared/project-context.mjs';
import { exploreBlueprint, reviewBlueprint } from '../../_refs/shared/blueprint-adoption.mjs';
import { generateApprovedPage } from '../../_refs/nextjs/build-website/write-code/init-site.mjs';
import { applyProjectBootstrap, bootstrapHash } from '../../_refs/shared/project-bootstrap.mjs';
import { DEFAULT_CONVENTION_POLICY } from '../../_refs/shared/convention-contract.mjs';

function put(root, file, data) {
  const path = join(root, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, typeof data === 'string' ? data : JSON.stringify(data));
}
const hash = value => createHash('sha256').update(value).digest('hex');
const git = (dir, ...args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' }).trim();
function inventory(root) {
  const files = readdirSync(root, { recursive: true, withFileTypes: true });
  return Object.fromEntries(files.filter(e => e.isFile() && !e.parentPath.includes('.git'))
    .map(e => [join(e.parentPath, e.name).slice(root.length + 1), hash(readFileSync(join(e.parentPath, e.name)))]));
}
function fixture(t) {
  const base = mkdtempSync(join(tmpdir(), 'project-rule-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = join(base, 'project'), checkout = join(base, 'bp');
  for (const folder of [root, checkout]) {
    mkdirSync(folder);
    git(folder, 'init', '-q');
  }
  put(checkout, 'react/nextjs/app-router.md', '# App Router\n## Routes\nA page and route handler cannot own the same URL.\n');
  put(checkout, 'angular/conventions/styles.md', '# Draft\n## Routes\nIllustration only');
  put(checkout, 'nestjs/architecture.md', '# Architecture\n## Routes\nUse trusted tenant scope.');
  const commit = () => {
    git(checkout, 'add', '.');
    git(checkout, '-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'fixture');
  };
  commit();
  git(checkout, 'tag', 'example');
  put(root, 'AGENTS.md', 'Owner instructions\n');
  put(root, 'apps/web/package.json', { dependencies: { next: '16.5.3', react: '19.3.1' } });
  put(root, 'apps/web/src/app/layout.tsx', 'export default function Layout() {}');
  put(root, 'apps/web/tsconfig.json', { compilerOptions: { paths: { '~/*': ['./src/*'] } } });
  put(root, 'apps/legacy/package.json', { dependencies: { next: '14.2.0', react: '18.3.1' } });
  put(root, 'apps/legacy/pages/index.tsx', 'export default function Home() {}');
  put(root, 'apps/plain/package.json', { dependencies: { '@angular/core': '22.3.4' } });
  put(root, 'apps/api/package.json', { dependencies: { '@nestjs/core': '11.2.15', '@prisma/client': '6.0.0' } });
  put(root, 'apps/api/src/scope/scope-contract.ts', "export const profile = 'simple' as const;");
  const opts = { root, checkout, app: 'apps/web', ref: 'HEAD', business: 'catalog', tenantRequired: false,
    owner: 'github.com/example/project', source: { file: 'react/nextjs/app-router.md', section: 'Routes', kind: 'normative' } };
  return { opts, commit };
}
function approve(options, level = 'MUST') {
  const selection = exploreBlueprint(options);
  assert.deepEqual(selection.gaps, []);
  const path = 'decisions/catalog.json';
  const decision = { id: 'catalog-entry', owner: options.owner, approver: 'web-maintainer', level,
    approved: true, area: 'architecture', binding: selection.binding,
    check: { kind: 'next-page', segment: 'catalog' } };
  put(options.root, path, decision);
  return { ...options, authority: { path, approver: decision.approver, owner: options.owner, app: options.app,
    sha256: hash(JSON.stringify(decision)) } };
}

test('Explore to approval to generation and read-only Review uses only a live project decision', async t => {
  const { opts } = fixture(t);
  const input = { root: opts.root, explicitFiles: ['apps/web/src/app/layout.tsx'], blueprint: opts };
  const before = inventory(opts.root);
  const context = (await assembleProjectContext(input)).project_context;
  assert.equal(context.writes_allowed, false);
  assert.equal(context.blueprint_adoption.status, 'proposal');
  assert.deepEqual(inventory(opts.root), before);
  assert.equal(exploreBlueprint({ ...opts, ref: 'example' }).binding.source.commit, git(opts.checkout, 'rev-parse', 'HEAD'));
  const approved = approve(opts);
  assert.equal(reviewBlueprint(approved).blocking, true);
  const plan = reviewBlueprint(approved);
  assert.equal(plan.inventory.gaps.length, 13);
  assert.equal(Object.keys(plan.document.areas).length, 14);
  assert.throws(() => generateApprovedPage(approved), /authority/);
  generateApprovedPage(approved, { writePath: 'apps/web/src/app/catalog/page.tsx' });
  const generated = inventory(opts.root);
  const reviewed = (await assembleProjectContext({ ...input, blueprint: approved })).project_context.blueprint_adoption;
  assert.equal(reviewed.status, 'applied');
  assert.equal(reviewed.blocking, false);
  assert.equal(reviewed.rule.id, 'catalog-entry');
  assert.deepEqual(inventory(opts.root), generated);
  assert.throws(() => generateApprovedPage(approved, { writePath: 'apps/web/src/app/catalog/page.tsx' }));
  put(opts.root, 'apps/web/src/app/catalog/route.ts', 'export const GET = () => null');
  assert.equal(reviewBlueprint(approved).blocking, true);
  for (const level of ['SHOULD', 'MAY']) assert.equal(reviewBlueprint(approve(opts, level)).blocking, false);
});

test('changed authority, bytes, app, source, alias, business or check becomes a proposal', async t => {
  const { opts, commit } = fixture(t);
  const approved = approve(opts);
  for (const change of [{ owner: 'github.com/example/other' }, { app: 'apps/legacy' }, { business: 'sales' },
    { authority: { ...approved.authority, approver: 'untrusted' } }, { source: { ...opts.source, section: 'Missing' } },
    ...['draft', 'illustration', 'code-statistics', 'design-note'].map(kind => ({ source: { ...opts.source, kind } }))]) {
    const result = reviewBlueprint({ ...approved, ...change });
    assert.equal(result.blocking, false);
    assert.notEqual(result.status, 'applied');
    assert.ok(result.gaps.length);
  }
  const crossed = await assembleProjectContext({ root: opts.root, explicitFiles: ['apps/legacy/pages/index.tsx'], blueprint: approved });
  assert.equal(crossed.project_context.blueprint_adoption.blocking, false);
  for (const path of ['apps/web/package.json', 'apps/web/tsconfig.json', approved.authority.path]) {
    const old = readFileSync(join(opts.root, path), 'utf8');
    put(opts.root, path, old + '\n');
    assert.equal(reviewBlueprint(approved).blocking, false);
    put(opts.root, path, old);
  }
  put(opts.checkout, 'change', 'new revision');
  commit();
  assert.equal(reviewBlueprint(approved).blocking, false);
});

test('framework, Core, ORM, alias and tenant gaps are visible instead of imposing the example', t => {
  const { opts } = fixture(t);
  const source = { ...opts.source, file: 'nestjs/architecture.md' };
  for (const [app, ref, match] of [
    ['apps/plain', { ...source, file: 'angular/conventions/styles.md' }, { core: '@sdcorejs/angular' }],
    ['apps/api', source, { orm: 'typeorm' }], ['apps/web', opts.source, { aliases: { '@/*': ['./src/*'] } }],
    ['apps/web', opts.source, { version: '14.2.0' }], ['apps/legacy', opts.source, { router: 'app' }],
  ]) assert.ok(exploreBlueprint({ ...opts, app, source: ref, match }).gaps.length);
  assert.match(exploreBlueprint({ ...opts, app: 'apps/api', source, tenantRequired: true }).gaps.join(' '), /tenant/i);
});

test('a repeated authorized bootstrap preserves original bytes and does not approve a rule', async t => {
  const { opts } = fixture(t);
  const policy = { ...structuredClone(DEFAULT_CONVENTION_POLICY), repository: { repository_id: opts.owner },
    project_bootstrap: { schema_version: 1, mode: 'manual', target: 'AGENTS.md', template_version: 1, managed_block_id: 'sdcorejs-project-baseline' } };
  const run = () => applyProjectBootstrap({ root: opts.root, policy, repository_id: opts.owner, approved_target: 'AGENTS.md',
    explicit_authority: true, worker_role: 'sequential-owner', action: 'conventions-sync-write-approved', instruction_conflicts: [],
    writer_contract: { kind: 'cooperative', all_writers_cooperate: true, external_editors_excluded: true },
    expected_hash: bootstrapHash(readFileSync(join(opts.root, 'AGENTS.md'))) });
  assert.equal((await run()).status, 'written');
  const snapshot = inventory(opts.root);
  assert.equal((await run()).status, 'unchanged');
  assert.equal(reviewBlueprint(opts).blocking, false);
  assert.deepEqual(inventory(opts.root), snapshot);
  assert.match(readFileSync(join(opts.root, 'AGENTS.md'), 'utf8'), /^Owner instructions/);
});

test('document status, nearest app boundary and lock ranges outrank a proposed section', t => {
  const { opts, commit } = fixture(t);
  put(opts.root, 'package.json', { dependencies: { next: '16.5.3', react: '19.3.1' } });
  put(opts.root, 'src/app/layout.tsx', 'export default function Layout() {}');
  const rootDecision = approve({ ...opts, app: '.' });
  assert.equal(reviewBlueprint({ ...rootDecision, explicitFiles: ['apps/legacy/pages/index.tsx'] }).blocking, false);
  put(opts.root, 'apps/web/package.json', { dependencies: { next: '^16.5.0', react: '19.3.1' } });
  put(opts.root, 'apps/web/package-lock.json', { packages: { 'node_modules/next': { version: '14.0.0' } } });
  assert.match(exploreBlueprint(opts).gaps.join(' '), /version/i);
  put(opts.checkout, opts.source.file, '---\nstatus: draft\n---\n# Draft\n## Routes\nExample');
  commit();
  assert.match(exploreBlueprint({ ...opts, app: '.' }).gaps.join(' '), /advisory/i);
});

test('existing JavaScript page is never shadowed by a generated TypeScript page', t => {
  const { opts } = fixture(t);
  put(opts.root, 'apps/web/src/app/catalog/page.jsx', 'export default function View() {}');
  const approved = approve(opts);
  const before = inventory(opts.root);
  assert.equal(reviewBlueprint(approved).blocking, false);
  assert.throws(() => generateApprovedPage(approved, { writePath: 'apps/web/src/app/catalog/page.tsx' }));
  assert.deepEqual(inventory(opts.root), before);
});

test('explicit source versions and grouped route ownership constrain adoption', t => {
  const { opts, commit } = fixture(t);
  const approved = approve(opts);
  put(opts.root, 'apps/web/src/app/(portal)/catalog/route.ts', 'export function GET() {}');
  assert.throws(() => generateApprovedPage(approved, { writePath: 'apps/web/src/app/catalog/page.tsx' }));
  put(opts.checkout, 'nestjs/architecture.md', '# Architecture\n## Routes\nUse @sdcorejs/nestjs@1.4.1');
  commit();
  put(opts.root, 'apps/api/package.json', { dependencies: { '@nestjs/core': '11.2.15', '@sdcorejs/nestjs': '1.3.0' } });
  const source = { ...opts.source, file: 'nestjs/architecture.md' };
  assert.match(exploreBlueprint({ ...opts, app: 'apps/api', source }).gaps.join(' '), /version/i);
});

for (const ext of ['js', 'ts', 'jsx', 'tsx']) {
  test(`a route.${ext} handler owns the URL even before a page exists`, t => {
    const { opts } = fixture(t);
    const approved = approve(opts);
    const writePath = 'apps/web/src/app/catalog/page.tsx';
    put(opts.root, 'apps/web/src/app/catalog/route.' + ext, 'export function GET() { return new Response("data"); }');
    for (const hasPage of [false, true]) {
      if (hasPage) put(opts.root, writePath, 'export default function Page() { return null; }');
      const before = inventory(opts.root);
      const review = reviewBlueprint(approved);
      assert.equal(review.blocking, true);
      assert.match(review.conflict ?? '', /route handler/i);
      assert.throws(() => generateApprovedPage(approved, { writePath }), /route conflict/);
      assert.deepEqual(inventory(opts.root), before);
    }
  });
}
