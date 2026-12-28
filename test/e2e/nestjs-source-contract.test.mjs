import test from 'node:test';
import assert from 'node:assert/strict';
import * as contract from '../../_refs/nestjs/generator/lib/contract.mjs';
import { generateProject } from '../../_refs/nestjs/generator/generate-project.mjs';

const core = '@sdcorejs/nestjs';
const archive = name => 'https://example.invalid/backport/' + name + '.tgz';
const peers = { '@nestjs/core': '^11', '@nestjs/common': '^11', typeorm: archive('typeorm'),
  bullmq: archive('bullmq'), '@nestjs/platform-express': archive('express') };

function fixture() {
  const versions = { [core]: '1.4.1', '@nestjs/core': '11.2.15', '@nestjs/common': '11.2.15',
    typeorm: '0.3.31', bullmq: '5.81.6', '@nestjs/platform-express': '11.2.8' };
  const sources = {};
  const dependencies = { ...versions };
  const packages = { '': { dependencies: { ...dependencies } } };
  const instances = {};
  for (const [name, version] of Object.entries(versions)) {
    const entry = packages['node_modules/' + name] = { version };
    instances[name] = { version, same: true };
    if (peers[name]?.startsWith('https:')) {
      packages[''].dependencies[name] = dependencies[name] = sources[name] = entry.resolved = peers[name];
    }
  }
  return { packages, dependencies, versions, sources, peers, instances, node: '24.19.0', engine: '^24', coreEngine: '^22 || ^24' };
}
test('independent mutations of Core, peer sources, Node, lock and runtime are refused', () => {
  assert.doesNotThrow(() => contract.verifyNestTree(fixture()));
  for (const change of [
    x => { x.packages['node_modules/typeorm'].resolved = archive('wrong'); },
    x => { x.packages['node_modules/bullmq'].resolved = archive('wrong'); },
    x => { x.dependencies[core] = '^1'; },
    x => { x.packages['node_modules/other/node_modules/typeorm'] = { version: '0.3.31' }; },
    x => { x.instances.bullmq.same = false; },
    x => { x.instances[core].version = '1.4.0'; },
    x => { x.node = '25.0.0'; },
    x => { x.engine = '*'; },
    x => { x.coreEngine = '^20'; },
    x => { x.peers['@nestjs/core'] = '^12'; },
  ]) {
    const input = fixture();
    change(input);
    assert.throws(() => contract.verifyNestTree(input), /mismatch|multiple|unsupported/i);
  }
});

test('tenant scope overrides CRUD complexity before resolution', async () => {
  const c = await contract.loadContract();
  assert.equal(contract.resolveProfile(c, undefined, undefined, true).name, 'enterprise');
  await assert.rejects(generateProject({ profile: 'simple', tenantRequired: true }), /tenant/i);
});
