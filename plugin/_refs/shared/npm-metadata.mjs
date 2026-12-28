import { createRequire } from 'node:module';
import { existsSync, realpathSync, readFileSync } from 'node:fs';
import { join, dirname, delimiter, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

// Use the active npm installation. Distributed skill references have no
// node_modules of their own. Never import code from the target application.
function findCli() {
  const candidates = [process.env.npm_execpath,
    ...process.env.PATH.split(delimiter).filter(Boolean).flatMap(bin => [
      join(bin, 'node_modules/npm/bin/npm-cli.js'), join(bin, '../npm/bin/npm-cli.js'), join(bin, 'npm'),
    ])];
  for (const file of candidates) {
    if (!file || !existsSync(file)) continue;
    const cli = realpathSync(file);
    if (cli.endsWith('npm-cli.js')) return cli;
  }
  throw Error('npm CLI unavailable. Configure npm_execpath to the active npm-cli.js.');
}
const cli = findCli();
const fromNpm = createRequire(cli);
export const semver = fromNpm('semver');

async function npmOptions(target) {
  const Config = fromNpm('@npmcli/config');
  const { definitions, flatten, shorthands } = fromNpm('@npmcli/config/lib/definitions');
  const config = new Config({ npmPath: dirname(dirname(cli)), definitions, flatten, shorthands,
    cwd: resolve(target), argv: [process.execPath, cli] });
  await config.load();
  if (config.get('offline')) throw Error('Offline registry. Versions unverified. Reconnect and retry.');
  return { ...config.flat, preferOnline: true, preferOffline: false, retry: { retries: 1 } };
}

export async function registryTarball(target, spec) {
  try { return await fromNpm('pacote').tarball(spec, await npmOptions(target)); }
  catch { throw Error('Unable to verify public types for the selected package. Check npm configuration.'); }
}

// Read only the requested member. Do not unpack or execute package contents.
export function packageText(bytes, member) {
  const chunks = [];
  let matches = 0;
  const reader = fromNpm('tar').t({ noResume: true });
  return new Promise((resolve, reject) => {
    reader.on('entry', entry => {
      if (entry.path !== 'package/' + member || entry.type !== 'File') return entry.resume();
      matches++;
      entry.on('data', chunk => chunks.push(chunk));
    });
    reader.on('error', reject);
    reader.on('end', () => matches === 1 ? resolve(Buffer.concat(chunks).toString('utf8')) :
      reject(Error('Missing or ambiguous package member: ' + member)));
    reader.end(bytes);
  });
}

export async function registryReader(target) {
  const options = { ...await npmOptions(target), cache: false };
  const request = fromNpm('npm-registry-fetch');
  return async name => {
    if (name.startsWith('https://')) {
      const url = new URL(name);
      if (url.username || url.password || url.search || url.hash || !url.pathname.endsWith('.tgz')) throw Error('Invalid peer archive');
      return [await fromNpm('pacote').manifest(name, options)];
    }
    const registry = request.pickRegistry(name, options);
    const pack = await request.json('/' + name.replace('/', '%2f'), { ...options, registry,
      headers: { accept: 'application/vnd.npm.install-v1+json' } });
    return Object.values(pack.versions).map(({ version, deprecated, engines, peerDependencies, dependencies, optionalDependencies }) =>
      ({ version, deprecated, engines, peerDependencies,
        binding: optionalDependencies?.['@oxc-parser/binding-wasm32-wasi'],
        ...(name === '@oxc-parser/binding-wasm32-wasi' ? { dependencies } : {}) }));
  };
}

export function lockProject(cwd) {
  try {
    execFileSync(process.execPath, [cli, 'install', '--package-lock-only', '--workspaces=false', '--ignore-scripts', '--include=optional',
      '--strict-peer-deps', '--no-legacy-peer-deps', '--no-force', '--engine-strict', '--no-fund', '--no-audit'],
    { cwd, stdio: 'pipe' });
  } catch (error) {
    const code = String(error.stderr).match(/code ([A-Z_]+)/u)?.[1] || 'NPM_LOCK';
    throw Error(code + ': strict npm lock failed. Check registry, Node and peer compatibility. Selection unverified.');
  }
  return JSON.parse(readFileSync(join(cwd, 'package-lock.json'), 'utf8'));
}
