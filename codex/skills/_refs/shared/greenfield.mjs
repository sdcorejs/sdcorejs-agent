import { existsSync, readdirSync, mkdirSync, writeFileSync, lstatSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { semver, registryReader, lockProject } from './npm-metadata.mjs';

const stacks = {
  angular: {
    runtime: ['@sdcorejs/angular', '@angular/core', '@angular/common', '@angular/compiler',
      '@angular/animations', '@angular/forms', '@angular/router', '@angular/platform-browser',
      '@angular/material', '@angular/cdk', '@angular/material-date-fns-adapter', 'date-fns',
      '@sdcorejs/utils', 'rxjs', 'tslib'],
    build: ['@angular/compiler-cli', '@angular/cli', '@angular/build', 'typescript'],
    // The standalone starter uses public secondary exports and async i18n.
    adapter: { '@sdcorejs/angular': '>=22' },
  },
  nextjs: {
    runtime: ['next', 'react', 'react-dom', '@sdcorejs/utils', 'lucide-react', 'clsx', 'tailwind-merge'],
    build: ['@next/eslint-plugin-next', '@typescript-eslint/parser', 'typescript', '@types/node', '@types/react', '@types/react-dom', 'tailwindcss',
      '@tailwindcss/postcss', 'prettier', 'prettier-plugin-tailwindcss', 'eslint'],
    adapter: { next: '>=16', tailwindcss: '>=4', '@typescript-eslint/parser': '>=8', eslint: '>=9' },
  },
  nestjs: {
    runtime: ['@sdcorejs/nestjs', '@nestjs/core', '@nestjs/common', '@nestjs/platform-express',
      'typeorm', 'bullmq', 'express', 'jose', 'reflect-metadata', 'rxjs', 'zod'],
    build: ['@nestjs/testing', 'typescript', '@types/express', '@types/node', '@types/supertest', 'supertest'],
    // CommonJS, legacy decorator metadata, Node resolution and the zod v3 schema API.
    adapter: { typescript: '>=5.7 <6', jose: '^5', zod: '^3.24', express: '^5', '@types/express': '^5' },
  },
};

function stable(rows) {
  return rows.filter(p => semver.valid(p.version) && !semver.prerelease(p.version) && !p.deprecated)
    .sort((a, b) => semver.rcompare(a.version, b.version));
}

function checkPeers(name, row, other, peer) {
  if ((name === 'next' && other === '@next/eslint-plugin-next') ||
      (name === '@angular/core' && ['@angular/build', '@angular/cli', '@angular/compiler-cli', '@angular/material', '@angular/cdk'].includes(other)) ||
      (name === '@nestjs/core' && ['@nestjs/testing', '@nestjs/common', '@nestjs/platform-express'].includes(other))) {
    if (semver.major(row.version) !== semver.major(peer.version)) return name + ' adapter major mismatch';
  }
  const range = row.peerDependencies?.[other];
  if (!range) return;
  const ok = range.startsWith('https://') ? peer.archive === range : semver.satisfies(peer.version, range);
  if (!ok) return name + '@' + row.version + ' requires ' + other + ' ' + range;
}

// Depth-first search preserves the declared priority. Propagate constraints
// into every remaining domain before choosing another independent package.
export function selectVersions({ catalog, order, pins = {}, adapter = {}, node = process.versions.node }) {
  const rejected = [], highest = {}, selected = {};
  for (const name of Object.keys(pins)) {
    if (!order.includes(name) || !semver.validRange(pins[name])) throw Error('Unknown package or invalid pin: ' + name);
  }
  function reject(name, version, reason) {
    if (rejected.filter(entry => entry.name === name).length < 8) rejected.push({ name, version, reason });
    return false;
  }
  const domains = {};
  for (const name of order) {
    const rows = stable(catalog[name]);
    highest[name] = rows[0]?.version ?? null;
    domains[name] = rows.filter(row => {
      if (row.conflict) return reject(name, row.version, row.conflict);
      for (const [kind, version, range] of [['Node', node, row.engines?.node],
        ['requested', row.version, pins[name]], ['adapter', row.version, adapter[name]]]) {
        if (range && !semver.satisfies(version, range)) return reject(name, row.version, kind + ' requires ' + range);
      }
      return true;
    });
    if (!domains[name].length) throw Error('No compatible stable ' + name + '. Check Node, pins and adapter. ' +
      JSON.stringify(rejected.filter(r => r.name === name).slice(0, 3)));
  }
  let lastConflict;
  function search(index, available) {
    if (index === order.length) return true;
    const name = order[index];
    for (const row of available[name]) {
      const next = { ...available };
      let possible = true;
      for (const other of order.slice(index + 1)) {
        if (!['next', '@angular/core', '@nestjs/core'].includes(name) && !row.peerDependencies?.[other] && !available[other].some(p => p.peerDependencies?.[name])) continue;
        next[other] = available[other].filter(peer => {
          const reason = checkPeers(name, row, other, peer) || checkPeers(other, peer, name, row);
          if (!reason) return true;
          lastConflict = reason;
          return reject(other, peer.version, reason);
        });
        if (!next[other].length) { possible = false; break; }
      }
      if (!possible) { reject(name, row.version, lastConflict); continue; }
      selected[name] = row;
      if (search(index + 1, next)) return true;
      reject(name, row.version, lastConflict);
    }
    return false;
  }
  if (!search(0, domains)) throw Error('No compatible stable set. Review constraints: ' + lastConflict);
  const versions = {}, sources = {};
  const ranges = new Set(['^' + semver.major(node) + '.0.0']);
  for (const [name, row] of Object.entries(selected)) {
    versions[name] = row.version;
    if (row.archive) sources[name] = row.archive;
    if (row.engines?.node) ranges.add(row.engines.node);
  }
  // Only publish the intersection branch containing the actual runtime.
  const engine = [...ranges].map(range => semver.validRange(range.split('||').find(r => semver.satisfies(node, r)))).join(' ');
  if (!semver.satisfies(node, engine)) throw Error('Unsupported Node intersection');
  return { order, highest, versions, sources, engine: semver.validRange(engine),
    rejected: rejected.filter(r => versions[r.name] !== r.version) };
}

function checkParents(target) {
  // npm can silently enlist an empty child and rewrite the workspace lock.
  let dir = dirname(resolve(target));
  while (!existsSync(dir)) {
    if (dirname(dir) === dir) throw Error('Missing output volume');
    dir = dirname(dir);
  }
  for (dir = realpathSync(dir); ; dir = dirname(dir)) {
    const manifest = join(dir, 'package.json');
    if (['package-lock.json', 'npm-shrinkwrap.json', 'pnpm-workspace.yaml', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lock', 'bun.lockb']
      .some(file => existsSync(join(dir, file))) ||
        (existsSync(manifest) && JSON.parse(readFileSync(manifest, 'utf8')).workspaces)) {
      throw Error('Existing workspace ancestor. Choose an isolated directory outside the project.');
    }
    if (dirname(dir) === dir) break;
  }
}

export function ensureNewTarget(target) {
  if (!target) throw Error('A new target directory is required');
  checkParents(target);
  if (existsSync(target) && (!lstatSync(target).isDirectory() ||
      readdirSync(target).some(file => file !== '.npmrc'))) {
    throw Error('Existing workspace. Preserve the current lock, package names and contracts.');
  }
}

export async function resolveStack(track, { target, pins = {}, load, node = process.versions.node } = {}) {
  ensureNewTarget(target);
  const stack = stacks[track];
  if (!stack) throw Error('Unknown track');
  const order = [...stack.runtime, ...stack.build];
  const adapter = { ...stack.adapter };
  if (order.includes('@types/node')) adapter['@types/node'] = String(semver.major(node));
  if (!pins || Array.isArray(pins) || typeof pins !== 'object') throw Error('Pins must be a package to range object');
  for (const [name, range] of Object.entries(pins)) {
    if (!order.includes(name) || typeof range !== 'string' || !range.trim() || !semver.validRange(range)) {
      throw Error('Unknown package or invalid pin: ' + name);
    }
  }
  const catalog = {};
  load ??= await registryReader(target);
  async function metadata(name) {
    try { return await load(name); }
    catch { throw Error('Registry unavailable. Versions unverified. Check npm configuration and retry online.'); }
  }
  const pending = [...order];
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (pending.length) {
      const name = pending.shift();
      catalog[name] = await metadata(name);
    }
  }));
  // Some builders require an optional WASM binding whose own pinned
  // @emnapi packages contradict every available runtime peer. npm resolves
  // optional packages even on native hosts. Check the published tree first.
  if (track === 'angular' && catalog['@angular/build'].some(row => row.binding)) {
    const [bindings, runtimes] = await Promise.all(['@oxc-parser/binding-wasm32-wasi', '@napi-rs/wasm-runtime'].map(metadata));
    for (const row of catalog['@angular/build']) {
      if (!row.binding) continue;
      const binding = stable(bindings).find(p => semver.satisfies(p.version, row.binding));
      const deps = binding?.dependencies;
      const range = deps?.['@napi-rs/wasm-runtime'];
      if (!range) continue;
      const runtime = stable(runtimes).find(p => semver.satisfies(p.version, range));
      for (const [name, peer] of Object.entries(runtime?.peerDependencies ?? {})) {
        if (semver.valid(deps[name]) && !semver.satisfies(deps[name], peer)) {
          row.conflict = 'WASM binding ' + binding.version + ' pins ' + name + '@' + deps[name] +
            ' but @napi-rs/wasm-runtime@' + runtime.version + ' requires ' + peer;
          break;
        }
      }
    }
  }
  const core = order[0];
  const candidates = stable(catalog[core]);
  const failures = [];
  for (const row of candidates) {
    if (pins[core] && !semver.satisfies(row.version, pins[core])) continue;
    const view = { ...catalog, [core]: [row] };
    for (const [name, url] of Object.entries(row.peerDependencies || {})) {
      if (!url.startsWith('https://') || !order.includes(name)) continue;
      const [archive] = await metadata(url);
      if (archive.name !== name) throw Error('Wrong peer archive identity for ' + name);
      view[name] = [{ ...archive, archive: url }];
    }
    let result;
    try { result = selectVersions({ catalog: view, order, adapter, pins, node }); }
    catch (error) {
      failures.push({ name: core, version: row.version, reason: error.message });
      continue;
    }
    for (const name of order) result.highest[name] = stable(catalog[name])[0]?.version ?? null;
    if (pins[core] && !semver.satisfies(candidates[0].version, pins[core])) {
      failures.unshift({ name: core, version: candidates[0].version, reason: 'requested ' + pins[core] });
    }
    result.rejected.unshift(...failures);
    const exact = names => Object.fromEntries(names.map(name => [name, result.sources[name] ?? result.versions[name]]));
    return { ...result, track, node, pins, dependencies: exact(stack.runtime), devDependencies: exact(stack.build) };
  }
  throw Error('No compatible stable set. Check pins, Node and peer ranges. ' + JSON.stringify(failures.slice(0, 2)));
}

export function writeSelection(output, selection, integrity = {}) {
  checkParents(output);
  const lock = lockProject(output);
  for (const [name, version] of Object.entries(selection.versions)) {
    const row = lock.packages['node_modules/' + name];
    if (integrity[name] && row?.integrity !== integrity[name]) throw Error('Lock integrity mismatch for ' + name);
    if (row?.version !== version || (selection.sources[name] && row.resolved !== selection.sources[name])) {
      throw Error('Lock mismatch for ' + name);
    }
  }
  writeFileSync(join(output, 'selection.json'), JSON.stringify(selection, null, 2) + '\n', { flag: 'wx' });
}

export function writeFiles(output, files) {
  ensureNewTarget(output);
  for (const [name, value] of Object.entries(files)) {
    const file = join(output, name);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
  }
}
