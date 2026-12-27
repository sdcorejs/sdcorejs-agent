import { semver } from '../../../shared/npm-metadata.mjs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const generatorRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const refsRoot = path.resolve(generatorRoot, '..');

export async function loadContract() {
  const [manifest, profiles] = await Promise.all([
    readFile(path.join(refsRoot, 'pack-manifest.json'), 'utf8').then(JSON.parse),
    readFile(path.join(refsRoot, 'profile-contract.json'), 'utf8').then(JSON.parse),
  ]);
  if (manifest.schemaVersion !== 1 || profiles.schemaVersion !== 1) {
    throw new Error('Unsupported NestJS pack contract version.');
  }
  const manifestProfiles = Object.keys(manifest.profiles).sort();
  const contractProfiles = Object.keys(profiles.profiles).sort();
  if (JSON.stringify(manifestProfiles) !== JSON.stringify(contractProfiles)) {
    throw new Error('Manifest and profile contract disagree.');
  }
  return { manifest, profiles };
}
export function resolveProfile(contract, requestedProfile, requestedAuthMode, tenantRequired = false) {
  const profile = requestedProfile || (tenantRequired ? 'enterprise' : contract.profiles.defaultProfile);
  if (tenantRequired && !contract.profiles.profiles[profile]?.repositoryScope?.includes('tenantCode')) {
    throw Error('Tenant isolation requires an enterprise profile with trusted tenant scope.');
  }
  if (!Object.hasOwn(contract.profiles.profiles, profile)) {
    throw new Error(`Unknown profile: ${profile}`);
  }
  const adapter = contract.profiles.shared.authenticationAdapter;
  if (adapter !== 'oidc-jwks') throw new Error(`Unsupported authentication adapter: ${adapter}`);
  if (requestedAuthMode !== undefined && requestedAuthMode !== adapter) {
    throw new Error(`Unsupported authMode: ${requestedAuthMode}. The resolved profile requires ${adapter}.`);
  }
  return Object.freeze({
    name: profile,
    shared: structuredClone(contract.profiles.shared),
    rules: structuredClone(contract.profiles.profiles[profile]),
  });
}

export function verifyNestTree({ packages, dependencies, versions, peers, instances, node, engine, coreEngine }) {
  if (![engine, coreEngine].every(range => semver.satisfies(node, range)) || !semver.subset(engine, coreEngine)) {
    throw Error('Unsupported Node or engine range');
  }
  const core = '@sdcorejs/nestjs';
  for (const [name, expected] of Object.entries({ [core]: versions[core], ...peers })) {
    const key = 'node_modules/' + name;
    const entries = Object.keys(packages).filter(path => path === key || path.endsWith('/' + key));
    if (entries.length > 1) throw Error('Multiple lock entries for ' + name);
    const row = packages[key];
    const archive = expected.startsWith('https://');
    const required = archive ? expected : versions[name];
    if (!row || !required || dependencies[name] !== required || packages[''].dependencies[name] !== required ||
        row.version !== versions[name] || instances[name]?.version !== row.version || !instances[name]?.same ||
        (archive ? row.resolved !== expected : !semver.satisfies(row.version, expected))) {
      throw Error('Dependency or runtime source mismatch for ' + name);
    }
  }
}
