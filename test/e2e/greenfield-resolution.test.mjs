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
