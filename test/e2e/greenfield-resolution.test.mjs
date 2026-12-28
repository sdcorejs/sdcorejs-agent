import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { selectVersions, resolveStack } from '../../_refs/shared/greenfield.mjs';

const compiler = '@angular/compiler-cli';
const fixture = () => ({
  [compiler]: [{ version: '22.3.4', engines: { node: '^24.15.0' }, peerDependencies: { typescript: '>=6 <6.1' } }],
  typescript: [{ version: '8.0.0-rc.1' }, { version: '7.1.2' }, { version: '6.0.4', deprecated: 'broken' }, { version: '6.0.3' }],
});
const choose = (catalog, pins = {}, node = '24.19.0') =>
  selectVersions({ catalog, order: Object.keys(catalog), pins, node });

test('stable registry changes are visible at generation time, without selecting a prerelease or deprecated version', () => {
  const catalog = fixture();
  const first = choose(catalog);
  assert.equal(first.highest.typescript, '7.1.2');
  assert.equal(first.versions.typescript, '6.0.3');
  assert.match(JSON.stringify(first.rejected), /compiler-cli/);
  catalog.typescript.push({ version: '6.0.5' });
  assert.equal(choose(catalog).versions.typescript, '6.0.5');
  assert.equal(choose(catalog, { typescript: '6.0.3' }).versions.typescript, '6.0.3');
});
test('wrong Node, unknown and conflicting pins fail closed', () => {
  assert.throws(() => choose(fixture(), {}, '20.0.0'), /node/i);
  assert.throws(() => choose(fixture(), { typescript: '7.1.2' }), /compiler-cli/);
  assert.throws(() => choose(fixture(), { typo: '1.0.0' }), /unknown/i);
});
test('Core takes priority over the framework and transitive constraints backtrack', () => {
  const nest = {
    '@sdcorejs/nestjs': [{ version: '1.4.1', peerDependencies: { '@nestjs/core': '^11' } }],
    '@nestjs/core': [{ version: '12.7.6' }, { version: '11.2.15' }],
  };
  assert.equal(choose(nest).versions['@nestjs/core'], '11.2.15');
  const alternate = { cli: [{ version: '2.0.0' }, { version: '1.0.0' }],
    adapter: [{ version: '3.0.0', peerDependencies: { cli: '^1' } }] };
  assert.equal(choose(alternate).versions.cli, '1.0.0');
});
test('existing workspaces skip registry access, offline returns an actionable gap', async t => {
  const target = mkdtempSync(join(tmpdir(), 'greenfield-'));
  t.after(() => rmSync(target, { recursive: true, force: true }));
  let reads = 0;
  const load = async () => { reads++; throw Error('offline'); };
  await assert.rejects(resolveStack('nextjs', { target, load }), /registry.*unverified/i);
  assert.ok(reads);
  reads = 0;
  writeFileSync(join(target, 'pnpm-lock.yaml'), 'unchanged');
  await assert.rejects(resolveStack('angular', { target, load }), /existing/i);
  assert.equal(reads, 0);
  assert.deepEqual(readdirSync(target), ['pnpm-lock.yaml']);
});

test('an empty child cannot enlist an existing workspace or touch its lock', async t => {
  const root = mkdtempSync(join(tmpdir(), 'greenfield-parent-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const target = join(root, 'apps/new');
  const { writeFiles } = await import('../../_refs/shared/greenfield.mjs');
  const { readFileSync } = await import('node:fs');
  writeFileSync(join(root, 'package.json'), JSON.stringify({ workspaces: ['apps/*'] }));
  writeFileSync(join(root, 'package-lock.json'), '{}');
  let reads = 0;
  const load = () => { reads++; throw Error('unexpected registry access'); };
  await assert.rejects(resolveStack('nextjs', { target, load }), /existing workspace/i);
  assert.equal(reads, 0);
  assert.throws(() => writeFiles(target, { 'package.json': {} }), /existing workspace/i);
  assert.equal(readFileSync(join(root, 'package-lock.json'), 'utf8'), '{}');
  assert.deepEqual(readdirSync(root).sort(), ['package-lock.json', 'package.json']);
});

test('normalize hyphen Node ranges and identify rejected choices after backtracking', () => {
  const answer = choose({ cli: [{ version: '2.0.0' }, { version: '1.0.0', engines: { node: '22 - 24' } }],
    adapter: [{ version: '3.0.0', peerDependencies: { cli: '^1' } }] });
  assert.ok(answer.engine);
  assert.ok(answer.rejected.some(r => r.name === 'cli' && r.version === '2.0.0'));
  assert.ok(!answer.rejected.some(r => answer.versions[r.name] === r.version));
});

test('evidence omits registry contact notices without changing the actual lock or integrity', async () => {
  const { evidenceCopy } = await import('../../scripts/project-evidence.mjs');
  const node = { version: '1.0.0', integrity: 'sha512-example', resolved: 'https://example.invalid/demo.tgz',
    deprecated: 'Contact the maintainer at example' + '@example.invalid' };
  const lock = { packages: { 'node_modules/demo': node } };
  const copy = evidenceCopy(lock);
  assert.match(node.deprecated, /Contact/);
  assert.equal(copy.packages['node_modules/demo'].deprecated, true);
  assert.deepEqual(copy.packages['node_modules/demo'], { ...node, deprecated: true });
  assert.throws(() => evidenceCopy({ registry: 'https://user@example.invalid/' }), /unsafe/i);
});

test('the portal sample reads only one supported property on the public table filter', async () => {
  const { tableSearchKey } = await import('../../_refs/angular/generator/table-contract.mjs');
  const source = body => [
    'interface Other { search: boolean; }',
    'interface SdTableOptionFilter<T = unknown> {',
    '    /** search?: SdTableOptionSearch; */',
    '    nested?: { search?: SdTableOptionSearch; };',
    body,
    '}',
  ].join('\n');
  const oldField = '    quickSearch?: SdTableOptionQuickSearch;';
  const newField = '    search?: SdTableOptionSearch;';
  assert.equal(tableSearchKey(source(oldField)), 'quickSearch');
  assert.equal(tableSearchKey(source(newField)), 'search');
  assert.throws(() => tableSearchKey(source('    nested?: {\n        search?: SdTableOptionSearch;\n    };')), /table filter/i);
  for (const invalid of [source(''), source(oldField + '\n' + newField), source('    search?: boolean;'),
    source(oldField) + '\n' + source(newField)]) assert.throws(() => tableSearchKey(invalid), /table filter/i);
});

test('an explicit Core comparison requires verified bytes and cannot enlist an existing workspace', async t => {
  const { initPortal } = await import('../../_refs/angular/generator/init-portal.mjs');
  const root = mkdtempSync(join(tmpdir(), 'portal-contract-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const coreArchive = join(root, 'different.tgz');
  writeFileSync(coreArchive, 'not the reviewed bytes');
  const request = { coreArchive, output: join(root, 'new'), sampleTable: true };
  for (const coreSha256 of [undefined, 'a'.repeat(64)]) {
    await assert.rejects(initPortal({ ...request, coreSha256 }), /SHA-256/);
  }
  assert.deepEqual(readdirSync(root), ['different.tgz']);
  await assert.rejects(initPortal({ ...request, output: root, coreSha256: 'b'.repeat(64) }), /existing/i);
});

test('readonly, quoted and same-line aliases cannot hide a second search contract', async () => {
  const { tableSearchKey } = await import('../../_refs/angular/generator/table-contract.mjs');
  for (const field of ['readonly search', '"search"', "'search'", 'search']) {
    const body = 'quickSearch?: SdTableOptionQuickSearch; ' + field + '?: SdTableOptionSearch;';
    assert.throws(() => tableSearchKey('interface SdTableOptionFilter {\n  ' + body + '\n}'), /table filter/i);
    assert.throws(() => tableSearchKey('interface SdTableOptionFilter {\n  ' + body.replace('; ', ';\n  ') + '\n}'), /table filter/i);
  }
});
