import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { assembleProjectContext } from '../_refs/shared/project-context.mjs';
import { generateApprovedPage } from '../_refs/nextjs/build-website/write-code/init-site.mjs';
import { applyProjectBootstrap, bootstrapHash } from '../_refs/shared/project-bootstrap.mjs';
import { DEFAULT_CONVENTION_POLICY } from '../_refs/shared/convention-contract.mjs';

const [app, bp, evidence] = process.argv.slice(2);
const root = resolve(app);
const checkout = resolve(bp);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const git = (dir, ...args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' }).trim();
const save = (name, data) => writeFileSync(join(evidence, name + '.json'), JSON.stringify(data, null, 2) + '\n');
const owner = 'github.com/example/project';
const ref = git(checkout, 'rev-parse', 'HEAD');
const file = 'react/nextjs/app-router.md';
const section = git(checkout, 'show', ref + ':' + file).match(/^## (.+)$/mu)[1].trim();
const source = { file, section, kind: 'normative' };
const options = { app: '.', checkout, ref, source, owner, business: 'catalog', tenantRequired: false };
const writePath = 'src/app/catalog/page.tsx';
const selection = JSON.parse(readFileSync(join(root, 'selection.json'), 'utf8'));
assert.equal(selection.track, 'nextjs');
assert.ok(!existsSync(join(root, '.git')) && !existsSync(join(root, 'AGENTS.md')));
git(root, 'init', '-q');
mkdirSync(evidence, { recursive: true });

function snapshot(dir = root, prefix = '') {
  const files = {};
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (['.git', 'node_modules', '.next'].includes(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) Object.assign(files, snapshot(path, prefix + entry.name + '/'));
    else files[prefix + entry.name] = hash(readFileSync(path));
  }
  return files;
}
async function context(blueprint) {
  const before = snapshot();
  const { project_context } = await assembleProjectContext({ root, explicitFiles: [writePath], blueprint });
  assert.equal(project_context.writes_allowed, false);
  assert.deepEqual(snapshot(), before);
  return project_context.blueprint_adoption;
}
const proposed = await context(options);
assert.equal(proposed.status, 'proposal');
assert.equal(proposed.binding.facts.version, selection.versions.next);
assert.equal(proposed.binding.source.commit, ref);
assert.deepEqual(proposed.binding.facts.aliases, { '@/*': ['./src/*'] });
assert.equal(proposed.binding.facts.router, 'app');

// Test-only trusted host. Never use this fixture as an approval loader.
const decision = { id: 'catalog-entry', project_state: 'new', area: 'architecture', approved: true,
  approver: 'fixture-owner', owner, binding: proposed.binding, level: 'MUST',
  check: { kind: 'next-page', segment: 'catalog' } };
const bytes = JSON.stringify(decision);
writeFileSync(join(root, 'catalog-decision.json'), bytes, { flag: 'wx' });
const authority = { approver: decision.approver, owner, app: '.', path: 'catalog-decision.json', sha256: hash(bytes) };
const approved = { ...options, authority };
const pending = await context(approved);
assert.equal(pending.blocking, true);
const generated = generateApprovedPage({ ...approved, root }, { writePath });
const applied = await context(approved);
assert.equal(applied.status, 'applied');
assert.equal(applied.blocking, false);
assert.equal(applied.inventory.gaps.length, 13);
const rejected = await context({ ...approved, authority: { ...authority, approver: 'other' } });
assert.equal(rejected.status, 'proposal');
assert.equal(rejected.blocking, false);
save('applied', { fixture: true, generated, pending: pending.rule, applied, reviewUnchanged: true });
save('rejected', { fixture: true, rejected, reviewUnchanged: true });

const agents = join(root, 'AGENTS.md');
const original = 'Keep owner instructions.\n';
writeFileSync(agents, original, { flag: 'wx' });
const policy = { ...structuredClone(DEFAULT_CONVENTION_POLICY), repository: { repository_id: owner },
  project_bootstrap: { schema_version: 1, mode: 'manual', target: 'AGENTS.md', template_version: 1, managed_block_id: 'sdcorejs-project-baseline' } };
const bootstrap = () => applyProjectBootstrap({ root, policy, repository_id: owner, approved_target: 'AGENTS.md',
  explicit_authority: true, worker_role: 'sequential-owner', action: 'conventions-sync-write-approved', instruction_conflicts: [],
  writer_contract: { kind: 'cooperative', all_writers_cooperate: true, external_editors_excluded: true },
  expected_hash: bootstrapHash(readFileSync(agents)) });
assert.equal((await bootstrap()).status, 'written');
assert.ok(readFileSync(agents, 'utf8').startsWith(original));
const before = snapshot();
assert.equal((await bootstrap()).status, 'unchanged');
assert.deepEqual(snapshot(), before);
save('bootstrap', { originalPreserved: true, repeated: 'unchanged', files: before });
console.log(JSON.stringify({ commit: ref, generated: writePath, applied: applied.status, rejected: rejected.status, bootstrap: 'unchanged' }));
