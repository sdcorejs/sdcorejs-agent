import { createRequire } from 'node:module';
import { readFileSync, existsSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { verifyNestTree } from './lib/contract.mjs';

const read = path => JSON.parse(readFileSync(path, 'utf8'));
function instance(root, name) {
  const entry = createRequire(join(root, 'package.json')).resolve(name);
  for (let dir = dirname(realpathSync(entry)); dir !== dirname(dir); dir = dirname(dir)) {
    const file = join(dir, 'package.json');
    if (existsSync(file) && read(file).name === name) return { dir, metadata: read(file) };
  }
  throw Error('Missing instance for ' + name);
}

export function verifyInstalled(output) {
  const app = read(join(output, 'package.json'));
  const { versions } = read(join(output, 'selection.json'));
  const { packages } = read(join(output, 'package-lock.json'));
  const core = instance(output, '@sdcorejs/nestjs');
  const peers = core.metadata.peerDependencies;
  const instances = {};
  for (const name of ['@sdcorejs/nestjs', ...Object.keys(peers)]) {
    const found = instance(output, name);
    instances[name] = { version: found.metadata.version,
      same: found.dir === instance(core.dir, name).dir,
      resolved: packages['node_modules/' + name]?.resolved };
  }
  verifyNestTree({ packages, dependencies: app.dependencies, versions, peers, instances,
    node: process.versions.node, engine: app.engines.node, coreEngine: core.metadata.engines.node });
  return instances;
}

if (import.meta.main) console.log(JSON.stringify(verifyInstalled(resolve(process.argv[2]))));
