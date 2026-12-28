#!/usr/bin/env node
// On-demand Core UI doc fetcher for `@sdcorejs/angular` (or the legacy `@sd-angular/core`).
//
// The angular skills do NOT commit the Core UI component docs into this repo. Instead they
// pull the PUBLISHED docs at generation time — raw (never summarized), version-matched to the
// target project's installed package, and cached per version so repeated use is cheap/offline.
//
// Source of truth: https://sdcorejs.github.io/sdcorejs-angular/docs
//   - versions.json            → which versions are published (per Angular major 19/20/21)
//   - <version>/index.json     → the component inventory (what exists)
//   - <version>/<path>.md      → one component's full API doc
//
// Usage (run from inside the target Angular project so version auto-detects, or pass --version):
//   node core-docs-fetch.mjs --list                          # print the Core UI inventory
//   node core-docs-fetch.mjs sd-button                       # fetch one doc → print cached file path
//   node core-docs-fetch.mjs components/button/sd-button     # full id/path also works
//   node core-docs-fetch.mjs --print sd-select               # print the doc CONTENT to stdout
//   node core-docs-fetch.mjs --version 21.0.7 --list
//   node core-docs-fetch.mjs --cwd <target> --require-installed --list
//   node core-docs-fetch.mjs --cwd <target> --require-installed --exact-version --list
//   node core-docs-fetch.mjs --cwd <app> --installed-api <keyword-or-public-subpath> [--print]
// --installed-api reads the installed package only. --print includes one matched declaration.
// --exact-version requires a resolved version, never falls back to another
// version, and fails clearly when those docs are unavailable. Verify installed
// source/exports before using APIs; nearest mode is reference discovery only.
//
// Cache (never committed): ~/.cache/sdcorejs/core-docs/<version>/...
// Offline: if the network is unavailable it falls back to cache; if neither, it exits non-zero
// with a clear message so the skill uses local Core UI evidence only. `--require-installed`
// fails before network/cache if the target project has no Core UI dependency.

import { get as httpsGet } from 'node:https';
import { mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { semver } from '../shared/npm-metadata.mjs';
import { homedir } from 'node:os';
import { join, dirname, isAbsolute, normalize, relative, resolve, sep } from 'node:path';

const SITE = 'https://sdcorejs.github.io/sdcorejs-angular/docs';
const SITE_ORIGIN = new URL(SITE).origin;
const CACHE_ROOT = join(homedir(), '.cache', 'sdcorejs', 'core-docs');
const CORE_UI_PACKAGES = ['@sdcorejs/angular', '@sd-angular/core'];

// UTF-8-as-CP1252 mojibake signatures (never valid in clean VN/EN docs).
// Stored as escapes so this reusable script stays ASCII and locale-neutral.
const MOJIBAKE_PATTERNS = [
  '\u00e1\u00bb',
  '\u00e1\u00ba',
  '\u00c6\u00b0',
  '\u00c4\u2018',
  '\u00c3\u00a2',
  '\u00c3\u00a9',
  '\u00c3\u00ad',
  '\u00c3\u00b3',
  '\u00c3\u00ba',
  '\u00c3\u00ab',
  '\u00c3\u00a8',
  '\u00c3\u00b4',
  '\u00c3\u00a3',
  '\u00e2\u20ac\u201c',
  '\u00e2\u20ac\u0153',
  '\u00e2\u20ac\u2122',
  '\u00e2\u20ac\u00a6',
  '\u00ef\u00bf\u00bd',
];
const MOJIBAKE = new RegExp(MOJIBAKE_PATTERNS.join('|'));

// ── args ───────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
let version, cwd = process.cwd(), doList = false, doPrint = false, requireInstalled = false, exactVersion = false, installedApi, comp;
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--list') doList = true;
  else if (a === '--print') doPrint = true;
  else if (a === '--require-installed') requireInstalled = true;
  else if (a === '--exact-version') exactVersion = true;
  else if (a === '--installed-api') installedApi = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : '';
  else if (a === '--version') version = args[++i];
  else if (a === '--cwd') cwd = args[++i];
  else if (!a.startsWith('--') && !comp) comp = a;
}

const cmpDesc = (a, b) => {
  const pa = a.split('-')[0].split('.').map(Number);
  const pb = b.split('-')[0].split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pb[i] || 0) !== (pa[i] || 0)) return (pb[i] || 0) - (pa[i] || 0);
  return 0;
};

function httpText(url) {
  return new Promise((resolve, reject) => {
    httpsGet(url, res => {
      if ([301, 302, 307, 308].includes(res.statusCode)) {
        res.resume();
        if (!res.headers.location) return reject(new Error(`HTTP ${res.statusCode} without Location for ${url}`));
        const nextUrl = new URL(res.headers.location, url);
        if (nextUrl.origin !== SITE_ORIGIN) {
          return reject(new Error(`Refusing redirect outside docs origin: ${nextUrl.href}`));
        }
        return resolve(httpText(nextUrl.href));
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
      }
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    }).on('error', reject);
  });
}

function readJson(file) {
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; }
}

function versionFromRange(range) {
  if (!range || typeof range !== 'string') return null;
  const exact = range.match(/(\d+\.\d+\.\d+)/);
  if (exact) return exact[1];
  const major = range.match(/(\d+)/);
  return major ? `${major[1]}.0.0` : null;
}

function versionFromPackageJson(file) {
  return packageFromPackageJson(file)?.version ?? null;
}

function packageFromPackageJson(file) {
  const j = readJson(file);
  if (!j) return null;
  const deps = { ...j.dependencies, ...j.devDependencies, ...j.peerDependencies, ...j.optionalDependencies };
  for (const name of CORE_UI_PACKAGES) {
    if (deps[name]) return { name, version: versionFromRange(deps[name]) };
  }
  return null;
}

// Fetch `${SITE}/<rel>`; cache at `${CACHE_ROOT}/<rel>`; on network failure fall back to cache.
// `rel` is the full path under the docs site (e.g. `versions.json`, `21.0.7/index.json`).
async function getCached(rel) {
  const dest = safeCachePath(rel);
  try {
    const text = await httpText(`${SITE}/${rel}`);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, text, 'utf8');
    return text;
  } catch (err) {
    if (existsSync(dest)) {
      process.stderr.write(`[core-docs-fetch] offline; using cached ${rel}\n`);
      return readFileSync(dest, 'utf8');
    }
    throw err;
  }
}

function safeCachePath(rel) {
  if (!rel || typeof rel !== 'string') {
    throw new Error('Invalid empty docs cache path');
  }
  if (rel.includes('\\') || isAbsolute(rel) || /^[a-zA-Z]:/.test(rel)) {
    throw new Error(`Unsafe docs cache path: ${rel}`);
  }
  const normalized = normalize(rel).replaceAll('\\', '/');
  if (normalized === '..' || normalized.startsWith('../') || normalized.includes('/../')) {
    throw new Error(`Unsafe docs cache path: ${rel}`);
  }
  return join(CACHE_ROOT, normalized);
}

function ancestorDirectories(dir) {
  const directories = [];
  for (let current = resolve(dir); ; current = dirname(current)) {
    directories.push(current);
    if (dirname(current) === current) return directories;
  }
}

// Read direct importer entries only. Never select the first transitive hit in
// a text lock. Unsupported syntax or ambiguous descriptors remain unresolved.
function textLockVersion(file, contents, importer, name, range, conflicts) {
  if (!range) return null;
  const versions = new Set();
  const unquote = value => value.trim().replace(/^['"]|['"]$/gu, '');
  const add = value => {
    const version = unquote(value).split(/[(_]/u)[0];
    if (semver.valid(version)) versions.add(version);
  };
  if (file === 'pnpm-lock.yaml') {
    let section, workspace, group, key;
    for (const line of contents.split(/\r?\n/u)) {
      const pair = line.match(/^( *)(.+?):(?:\s+(.*))?$/u);
      if (!pair) continue;
      const indent = pair[1].length, label = unquote(pair[2]), value = pair[3] ?? '';
      if (indent === 0) { section = label; workspace = group = key = null; }
      if (section === 'importers' && indent === 2) { workspace = label; group = key = null; }
      const scoped = section === 'importers' && workspace === importer;
      if (!scoped && (section === 'importers' || importer !== '.')) continue;
      const level = indent - (scoped ? 4 : 0);
      if (level === 0) { group = label; key = null; }
      if (!['dependencies', 'devDependencies', 'optionalDependencies'].includes(group)) continue;
      if (level === 2) {
        key = label;
        if (key === name) add(value);
        if (CORE_UI_PACKAGES.includes(name) && CORE_UI_PACKAGES.includes(key) && key !== name) {
          conflicts.push('pnpm importer declares an additional Core UI package: ' + key);
        }
      }
      if (level === 4 && key === name && label === 'specifier' && unquote(value) !== range) {
        conflicts.push('pnpm importer specifier disagrees with the manifest for ' + name);
      }
      if (level === 4 && key === name && label === 'version') add(value);
    }
  } else if (file === 'yarn.lock') {
    const descriptors = [name + '@' + range, name + '@npm:' + range];
    let matched = false;
    for (const line of contents.split(/\r?\n/u)) {
      if (/^\S/u.test(line)) {
        matched = line.endsWith(':') && line.slice(0, -1).split(',').some(key => descriptors.includes(unquote(key)));
      }
      const version = matched && line.match(/^  version:?\s+(\S+)/u);
      if (version) add(version[1]);
    }
  }
  return versions.size === 1 ? { version: [...versions][0] } : null;
}

// Scan lexical tokens without loading the target's compiler or executing its code.
// A comment may separate a keyword and specifier, or contain a whole example.
function collectCoreImports(source, imports) {
  const tokens = /\/\/[^\r\n]*|\/\*[\s\S]*?\*\/|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|\x60(?:\\[\s\S]|[^\x60\\])*\x60|[\w$]+|\S/gu;
  let previous, before;
  for (const [token] of source.matchAll(tokens)) {
    if (token.startsWith('//') || token.startsWith('/*')) continue;
    if ((previous === 'from' || previous === 'import' ||
      (previous === '(' && (before === 'require' || before === 'import'))) && /^['"\x60]/u.test(token)) {
      const specifier = token.slice(1, -1);
      for (const name of CORE_UI_PACKAGES) {
        if (specifier === name || specifier.startsWith(name + '/')) imports.add(name);
      }
    }
    before = previous;
    previous = token;
  }
}

// Inspect only the selected app. Never walk down into sibling manifests.
export function inspectCoreWorkspace(dir) {
  const directories = ancestorDirectories(dir);
  const app = directories.find(d => existsSync(join(d, 'package.json'))) ?? directories[0];
  const manifest = readJson(join(app, 'package.json'));
  const dependencies = { ...manifest?.dependencies, ...manifest?.devDependencies,
    ...manifest?.peerDependencies, ...manifest?.optionalDependencies };
  const declared = CORE_UI_PACKAGES.filter(name => Object.hasOwn(dependencies, name));
  const roots = ancestorDirectories(app);
  const formats = ['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock'];
  const locks = dir => formats.filter(file => existsSync(join(dir, file)));
  const lockRoot = roots.find(d => locks(d).length);
  const candidates = lockRoot ? locks(lockRoot) : [];
  const lock = candidates.includes('package-lock.json') && readJson(join(lockRoot, 'package-lock.json'));
  const textLocks = candidates.filter(file => file !== 'package-lock.json')
    .map(file => [file, readFileSync(join(lockRoot, file), 'utf8')]);
  const importer = lockRoot && (relative(lockRoot, app).split(sep).join('/') || '.');
  const gaps = [], conflicts = [];
  if (candidates.length > 1) gaps.push('Multiple lock formats. Confirm the active package manager.');
  if (!manifest) gaps.push('Missing application manifest');
  if (declared.length > 1) conflicts.push('Multiple Core UI packages declared. Identity is ambiguous.');
  const imports = new Set();
  function scan(root) {
    if (!existsSync(root)) return;
    for (const item of readdirSync(root, { withFileTypes: true })) {
      const file = join(root, item.name);
      if (item.isDirectory() && !['node_modules', 'dist', '.git'].includes(item.name) && !existsSync(join(file, 'package.json'))) scan(file);
      if (!item.isFile() || !/\.[cm]?[jt]sx?$/u.test(item.name)) continue;
      collectCoreImports(readFileSync(file, 'utf8'), imports);
    }
  }
  scan(join(app, 'src'));
  if ([...imports].some(name => !declared.includes(name))) conflicts.push('Core import conflicts with application manifest');
  function resolveDependency(name) {
    let installed, locked;
    for (const root of roots) {
      const path = join(root, 'node_modules', name);
      if (!installed && existsSync(join(path, 'package.json'))) {
        const metadata = readJson(join(path, 'package.json'));
        if (!metadata?.version || (metadata.name !== undefined && metadata.name !== name)) {
          conflicts.push('Invalid installed package metadata for ' + name);
        } else if (metadata.name === undefined) {
          // An exact version can identify reference documentation. It cannot
          // establish the installed identity needed for generation.
          gaps.push('Missing installed package name for ' + name);
        }
        installed = { root: path, metadata };
      }
      if (!locked && lock) {
        const key = relative(lockRoot, path).split(sep).join('/');
        locked = lock?.packages?.[key] ?? (root === lockRoot && lock?.dependencies?.[name]);
      }
    }
    const importerEntry = lock?.packages?.[importer === '.' ? '' : importer];
    const selectors = { ...importerEntry?.dependencies, ...importerEntry?.devDependencies,
      ...importerEntry?.peerDependencies, ...importerEntry?.optionalDependencies };
    const selector = selectors[name];
    if (CORE_UI_PACKAGES.includes(name) && CORE_UI_PACKAGES.some(other => other !== name && Object.hasOwn(selectors, other))) {
      conflicts.push('npm importer declares an additional Core UI package');
    }
    // A hoisted resolution alone cannot prove membership in a workspace.
    // Older npm locks without an importer map use the resolution checks below.
    const hasImporterMap = importerEntry !== undefined || (lock?.lockfileVersion >= 2 && lock.packages);
    if (hasImporterMap && dependencies[name] !== undefined && selector === undefined) {
      conflicts.push('npm importer is missing the manifest declaration for ' + name);
    } else if (selector !== undefined && selector !== dependencies[name]) {
      conflicts.push('npm importer specifier disagrees with the manifest for ' + name);
    }
    for (const [file, contents] of textLocks) {
      const entry = textLockVersion(file, contents, importer, name, dependencies[name], conflicts);
      if (!entry) continue;
      if (locked?.version && entry.version !== locked.version) conflicts.push('Lock resolutions disagree for ' + name);
      locked ??= entry;
    }
    const version = installed?.metadata?.version || locked?.version || null;
    if (version && locked?.version && locked.version !== version) conflicts.push('Installation and lock disagree for ' + name);
    const range = dependencies[name];
    if (version && !semver.valid(version)) conflicts.push('Invalid resolved version for ' + name);
    if (range && version) {
      if (!semver.validRange(range)) gaps.push('Verify non-semver source for ' + name);
      else if (!semver.satisfies(version, range)) conflicts.push('Manifest range conflicts with ' + name);
    }
    return { installed, version, locked: locked?.version ?? null };
  }
  const name = declared[0] ?? null;
  const angular = resolveDependency('@angular/core');
  const angularMajor = angular.version ? Number(angular.version.split('.')[0]) : null;
  if (!angularMajor) gaps.push('Angular major unresolved');
  if (name && dependencies['@angular/core'] && !angular.locked) gaps.push('Angular framework lock resolution missing');
  const { installed, version = null, locked = null } = name ? resolveDependency(name) : {};
  const frameworkPeer = installed?.metadata?.peerDependencies?.['@angular/core'];
  if (frameworkPeer && angular.version && !semver.satisfies(angular.version, frameworkPeer)) {
    conflicts.push('Installed Core peer conflicts with @angular/core');
  }
  if (name && !installed) gaps.push('Installed Core metadata unavailable');
  if (name && !locked) gaps.push('No unambiguous lock resolution. Verify the package manager lock separately.');
  const config = new Map();
  for (const root of roots.toReversed()) {
    const file = join(root, '.npmrc');
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/u)) {
      const match = line.match(/^\s*((?:@[\w.-]+:)?registry)\s*=\s*(\S+)/u);
      if (match) config.set(match[1], match[2]);
    }
  }
  let registry = null;
  try {
    const uri = new URL(config.get(name?.split('/')[0] + ':registry') ?? process.env.npm_config_registry ?? config.get('registry') ?? 'https://registry.npmjs.org/');
    if (/^https?:$/u.test(uri.protocol)) registry = uri.origin + uri.pathname;
  } catch { gaps.push('Registry unresolved'); }
  const installedVersion = installed?.metadata?.version ?? null;
  const generationVersion = !gaps.length && !conflicts.length && installedVersion === locked ? installedVersion : null;
  return { app, name, version, installedVersion, locked, generationVersion, angularMajor, registry, imports: [...imports], declared,
    gaps: [...gaps, ...conflicts], conflicts, installedRoot: installed?.root };
}

export function detectInstalledPackage(dir, { exact = false, localFiles = false } = {}) {
  const { app, name, version, conflicts, installedRoot } = inspectCoreWorkspace(dir);
  if (conflicts.length) throw new Error(conflicts.join(' '));
  if (!name) return null;
  if (localFiles) {
    if (!installedRoot) return null;
    const metadata = readJson(join(installedRoot, 'package.json'));
    if (metadata?.name !== name) throw new Error('Installed package identity differs. Verify the target dependency.');
    return { name, version, root: installedRoot, metadata };
  }
  if (version) return { name, version };
  // Preserve range discovery for callers that explicitly allow suggestions.
  if (exact) return null;
  return packageFromPackageJson(join(app, 'package.json'));
}

// Read the installed Core UI version from the target project (either package name).
export function detectInstalledVersion(dir) {
  return detectInstalledPackage(dir)?.version ?? null;
}

// Version dirs already present in the cache (each with an index.json), newest first.
// The offline fallback when the registry itself can't be loaded (e.g. cache was seeded by an
// older script that never persisted versions.json).
function listCachedVersions() {
  try {
    return readdirSync(CACHE_ROOT, { withFileTypes: true })
      .filter(e => e.isDirectory() && /^\d+\.\d+\.\d+/.test(e.name))
      .map(e => e.name)
      .filter(v => existsSync(join(CACHE_ROOT, v, 'index.json')))
      .sort(cmpDesc);
  } catch { return []; }
}

// Order published versions best-first for a wanted version (the nearest-version policy):
// exact → newest patch of the SAME major → nearest OTHER major (by major distance, then newest
// patch). Falls back to newest-overall ordering when nothing is wanted. The caller tries each in
// turn and uses the first whose docs actually download, so an unfetchable version is skipped.
function orderCandidates(all, want) {
  const sorted = [...all].sort(cmpDesc); // newest first overall
  if (!want) return sorted;
  const wantMajor = Number(want.split('.')[0]);
  const exact = sorted.filter(v => v === want);
  const sameMajor = sorted.filter(v => v !== want && Number(v.split('.')[0]) === wantMajor); // newest patch first
  const otherMajor = sorted
    .filter(v => Number(v.split('.')[0]) !== wantMajor)
    .sort((a, b) => {
      const da = Math.abs(Number(a.split('.')[0]) - wantMajor);
      const db = Math.abs(Number(b.split('.')[0]) - wantMajor);
      return da - db || cmpDesc(a, b); // nearest major, then newest patch within it
    });
  return [...exact, ...sameMajor, ...otherMajor];
}

// Resolve an ORDERED list of candidate versions (best first) to try.
export function exactVersionCandidates({ installedPackage, version: explicitVersion } = {}) {
  const wanted = explicitVersion || installedPackage?.version;
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(wanted ?? '')) {
    throw new Error('An exact resolved Core UI version is required; inspect the installed package or lockfile.');
  }
  if (explicitVersion && installedPackage && explicitVersion !== installedPackage.version) {
    throw new Error('Explicit docs version conflicts with the detected Core UI version. Use installed source to resolve the conflict.');
  }
  return [wanted];
}

// Angular Package Format secondary entrypoints carry their own public types.
// Inspect only explicit exports. For a root barrel, the caller can follow re-exports.
function declarationTarget(entry) {
  if (typeof entry === 'string') return /\.d\.[cm]?ts$/.test(entry) ? entry : undefined;
  if (!entry || typeof entry !== 'object') return undefined;
  return declarationTarget(entry.types) ?? declarationTarget(entry.import) ?? declarationTarget(entry.default);
}

function installedApiLookup(query) {
  if (!query.trim() || doList || comp) throw new Error('Use --installed-api <keyword-or-public-subpath> and optionally --print.');
  const installed = detectInstalledPackage(cwd, { localFiles: true });
  if (!installed) throw new Error(`Installed package files unavailable in the target app ${cwd}. Check its dependency and installation.`);
  exactVersionCandidates({ installedPackage: installed, version });
  const { name, root, metadata } = installed;
  const requested = query.trim();
  const token = requested.replace(/^\.\//, '');
  const key = token === name ? '.' : token.startsWith(name + '/') ? token.slice(name.length + 1) : token;
  const keyword = requested !== '.' && !requested.includes('/');
  const rootTypes = metadata.types ?? metadata.typings;
  const exported = metadata.exports;
  const subpaths = Object.keys(exported ?? {}).some(path => path.startsWith('.'))
    ? exported : { '.': exported ?? { types: rootTypes } };
  const entries = [];
  const publicPaths = [];
  const packageRoot = realpathSync(root);
  for (const [subpath, entry] of Object.entries(subpaths)) {
    if (subpath.includes('*')) continue;
    const path = subpath.replace(/^\.\//, '');
    const target = declarationTarget(entry) ?? (subpath === '.' && entry ? declarationTarget(rootTypes) : undefined);
    if (!target) continue;
    publicPaths.push(path);
    const matches = keyword ? path.toLowerCase().includes(key.toLowerCase()) : path === key;
    if (!matches) continue;
    const declaration = realpathSync(resolve(root, target));
    const within = relative(packageRoot, declaration);
    if (within === '..' || within.startsWith('..' + sep) || isAbsolute(within) || !/\.d\.[cm]?ts$/.test(declaration) || !statSync(declaration).isFile()) {
      throw new Error(`Invalid public declaration for ${name} ${subpath}.`);
    }
    entries.push({ import: subpath === '.' ? name : name + '/' + path, declaration });
  }
  if (!entries.length) {
    const terms = new Set(requested.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().match(/[a-z0-9]+/g));
    const candidates = publicPaths.filter(path => path.split('/').at(-1).toLowerCase().split('-').some(word => terms.has(word))).slice(0, 4);
    const groups = [...new Set(publicPaths.filter(path => path.includes('/')).map(path => path.split('/')[0]))];
    const hint = candidates.length ? `Retry one public subpath with --print: ${candidates.join(', ')}.`
      : groups.length ? `Search by one capability or public group: ${groups.slice(0, 16).join(', ')}.`
        : 'Inspect the package root, re-exports or project usage.';
    throw new Error(`No matching public declaration for "${query}" in ${name}@${installed.version}. ${hint}`);
  }
  if (doPrint) {
    if (entries.length !== 1) throw new Error('Multiple public declarations match. Select one of: ' + entries.map(entry => entry.import).join(', '));
    entries[0].source = readFileSync(entries[0].declaration, 'utf8');
  }
  return { package: name, version: installed.version, entries };
}

async function resolveVersionCandidates() {
  const installedPackage = detectInstalledPackage(cwd, { exact: requireInstalled });
  if (requireInstalled && !installedPackage) {
    if (inspectCoreWorkspace(cwd).name) throw Error('Declared Core UI is unresolved. Verify the lock and installation before classifying this workspace.');
    throw new Error(
      `Core UI package not installed in ${cwd}. Expected one of: ${CORE_UI_PACKAGES.join(', ')}. ` +
      'Classify this target as plain-angular or run an approved Core UI migration first.'
    );
  }
  const wantedVersion = version || installedPackage?.version;
  // Exact mode never consults nearest versions, even if the registry/cache has
  // another usable major. A missing exact index fails into local-source guidance.
  if (exactVersion) return exactVersionCandidates({ installedPackage: detectInstalledPackage(cwd, { exact: true }), version });

  // Load the published registry — cached, so version resolution survives offline use.
  let registry;
  try {
    registry = JSON.parse(await getCached('versions.json'));
  } catch (err) {
    // No network AND no cached registry. Resolve against version dirs already in the cache
    // (e.g. seeded by an older script that never persisted versions.json) so --list still works.
    const cached = listCachedVersions();
    if (!cached.length) {
      if (version) return [version]; // trust the literal; getCached will fail clearly
      throw err;
    }
    process.stderr.write('[core-docs-fetch] no remote registry; using cached docs versions.\n');
    return orderCandidates(cached, wantedVersion);
  }
  const all = registry.versions.map(v => v.version);
  // Target the explicit --version if given, else the project's installed Core UI version.
  // Resolution: exact published patch → newest patch of SAME major → nearest OTHER major → latest.
  // (The docs registry publishes only some patches, so a literal pin like 20.0.1 may not exist as a
  // docs build even though it's a valid npm pin — the nearest-version policy bridges that.)
  const want = wantedVersion;
  const ordered = orderCandidates(all, want);
  if (registry.latest && !ordered.includes(registry.latest)) ordered.push(registry.latest);
  return ordered.length ? ordered : all.sort(cmpDesc);
}

// Match a user-supplied component token against the index entries.
function resolveDoc(index, token) {
  const t = token.replace(/\.md$/, '');
  const docs = index.docs;
  return (
    docs.find(d => d.id === t || d.path === token) ||
    docs.find(d => d.id.endsWith('/' + t)) ||
    docs.find(d => d.id.split('/').pop() === t) ||
    docs.find(d => d.title.replace(/[`<>]/g, '') === t) ||
    docs.find(d => d.id.includes(t))
  );
}

async function main() {
  if (args.includes('--inspect')) {
    console.log(JSON.stringify(inspectCoreWorkspace(cwd)));
    return;
  }
  if (installedApi !== undefined) {
    process.stdout.write(JSON.stringify(installedApiLookup(installedApi)) + '\n');
    return;
  }
  // Try candidate versions best-first; use the first whose index.json actually downloads.
  // This is the nearest-version fallback: a pinned version with no published/fetchable docs
  // falls through to the nearest one that can be pulled.
  const candidates = await resolveVersionCandidates();
  let v, index;
  for (const cand of candidates) {
    try {
      index = JSON.parse(await getCached(`${cand}/index.json`));
      v = cand;
      break;
    } catch (err) {
      process.stderr.write(`[core-docs-fetch] skipping docs version ${cand}: ${err.message}\n`);
    }
  }
  if (!index) throw new Error(`no fetchable docs version among: ${candidates.join(', ')}`);
  const installed = detectInstalledPackage(cwd);
  if (installed?.name === '@sd-angular/core' || v !== installed?.version) {
    process.stderr.write('[core-docs-fetch] Reference only. Verify installed exports, declarations and behavior before use.\n');
  }
  process.stderr.write(`[core-docs-fetch] requested=${version || installed?.version || 'unspecified'} resolved=${v} policy=${exactVersion ? 'exact' : 'nearest'}\n`);
  if (installed && installed.version !== v) {
    process.stderr.write('[core-docs-fetch] version mismatch: these docs are background only; verify APIs against installed source before use.\n');
  }

  if (doList || !comp) {
    process.stdout.write(`# Core UI docs version: ${v}\n`);
    process.stdout.write(`# Index: ${SITE}/${v}/index.json\n`);
    const byCat = {};
    for (const d of index.docs) (byCat[d.category] ||= []).push(d);
    for (const cat of Object.keys(byCat).sort()) {
      process.stdout.write(`\n## ${cat}\n`);
      for (const d of byCat[cat].sort((a, b) => a.id.localeCompare(b.id))) {
        process.stdout.write(`- ${d.title}  (${d.id})\n`);
      }
    }
    process.stdout.write(`\n# Fetch one: node core-docs-fetch.mjs <id>  (e.g. sd-button)\n`);
    return;
  }

  const doc = resolveDoc(index, comp);
  if (!doc) {
    process.stderr.write(`[core-docs-fetch] no Core UI doc matches "${comp}" in v${v}. Run --list.\n`);
    process.exit(2);
  }
  const md = await getCached(`${v}/${doc.path}`);
  if (MOJIBAKE.test(md)) {
    process.stderr.write(`[core-docs-fetch] MOJIBAKE in upstream ${doc.path} (v${v}); fix at source. Not using it.\n`);
    process.exit(3);
  }
  if (doPrint) {
    process.stdout.write(md);
  } else {
    process.stdout.write(join(CACHE_ROOT, v, doc.path) + '\n');
  }
}

if (import.meta.main) {
  main().catch(err => {
    process.stderr.write(`[core-docs-fetch] failed: ${err.message}\n`);
    if (installedApi === undefined) process.stderr.write('Run from the target Angular project or pass --cwd <target-project>. If remote docs are unavailable, seed the cache or use local project evidence.\n');
    process.exit(1);
  });
}
