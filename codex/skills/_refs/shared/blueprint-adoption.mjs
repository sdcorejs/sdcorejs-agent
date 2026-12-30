import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join, posix, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { semver } from './npm-metadata.mjs';
import { inspectCoreWorkspace } from '../angular/core-docs-fetch.mjs';
import { projectRuleInventory } from './project-blueprint.mjs';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const hasText = value => typeof value === 'string' && value.trim().length > 0;
const safe = path => hasText(path) && !/[\\:\0]/u.test(path) &&
  path.split('/').every(part => part && part !== '.' && part !== '..');

function local(root, relative) {
  if (!safe(relative)) throw Error('Invalid project path');
  let current = resolve(root);
  for (const part of relative.split('/')) {
    current = join(current, part);
    try {
      if (lstatSync(current).isSymbolicLink()) throw Error('Linked project paths require manual review');
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  return current;
}
function read(root, path) {
  const file = local(root, path);
  return existsSync(file) ? readFileSync(file) : null;
}
function json(bytes) {
  return bytes ? JSON.parse(bytes.toString('utf8')) : null;
}
const frameworks = { nextjs: 'next', angular: '@angular/core', nestjs: '@nestjs/core' };
const prefixes = { nextjs: 'react/nextjs/', angular: 'angular/', nestjs: 'nestjs/' };

function belongsToApp(root, app, file) {
  if (!safe(file) || (app !== '.' && !file.startsWith(app + '/'))) return false;
  let parent = posix.dirname(file);
  while (parent !== app) {
    if (parent === '.' || existsSync(local(root, parent + '/package.json'))) return false;
    parent = posix.dirname(parent);
  }
  return true;
}

function inspectApp({ root, app, business, tenantRequired, explicitFiles = [] }, gaps) {
  if (app !== '.' && !safe(app)) throw Error('Missing or ambiguous app scope');
  if (!hasText(business) || typeof tenantRequired !== 'boolean') gaps.push('Missing business or tenant scope');
  const dir = app === '.' ? resolve(root) : local(root, app);
  if (explicitFiles.some(file => !belongsToApp(root, app, file))) gaps.push('Cross-app target');
  const manifest = read(dir, 'package.json');
  const pkg = json(manifest);
  if (!pkg) throw Error('Missing app manifest');
  const direct = { ...pkg.devDependencies, ...pkg.dependencies };
  const tracks = Object.keys(frameworks).filter(k => direct[frameworks[k]]);
  if (tracks.length !== 1) throw Error('Missing or ambiguous framework');
  const framework = tracks[0];
  const localLock = read(dir, 'package-lock.json');
  const lock = localLock ?? read(root, 'package-lock.json');
  const packages = json(lock)?.packages;
  const ts = read(dir, 'tsconfig.json');
  const aliases = json(ts)?.compilerOptions?.paths ?? {};
  function versionOf(name) {
    if (!name) return null;
    const entry = 'node_modules/' + name;
    const installed = json(read(dir, entry + '/package.json') ?? read(root, entry + '/package.json'));
    const locked = (!localLock && packages?.[app + '/' + entry]) || packages?.[entry];
    const pin = /^\d+\.\d+\.\d+$/u.test(direct[name]) ? direct[name] : null;
    const values = [installed?.version, locked?.version, pin].filter(Boolean);
    const range = direct[name];
    if (new Set(values).size !== 1 || !semver.valid(values[0]) || (installed && installed.name !== name) ||
        (!range?.startsWith('https://') && !semver.satisfies(values[0], range)) ||
        (range?.startsWith('https://') && locked?.resolved !== range)) {
      gaps.push('Unresolved or conflicting version of ' + name);
    }
    return values[0] ?? null;
  }
  const version = versionOf(frameworks[framework]);
  const routerRoots = framework === 'nextjs' ? ['src/app', 'app', 'src/pages', 'pages'].filter(path => existsSync(local(dir, path))) : [];
  if (framework === 'nextjs' && routerRoots.length !== 1) gaps.push('Missing or ambiguous app router');
  const ormNames = ['typeorm', '@prisma/client', 'sequelize', '@mikro-orm/core', 'drizzle-orm'].filter(n => direct[n]);
  if (ormNames.length > 1) gaps.push('Ambiguous ORM');
  const orm = ormNames[0] ?? null;
  let core = null;
  if (framework === 'angular') {
    const detected = inspectCoreWorkspace(dir);
    core = detected.name;
    if (core || detected.conflicts.length) gaps.push(...detected.gaps);
  } else if (direct['@sdcorejs/nestjs']) core = '@sdcorejs/nestjs';
  const scope = read(dir, 'src/scope/scope-contract.ts');
  const profile = scope?.toString().match(/export const profile = ['"](simple|enterprise)['"]/u)?.[1] ?? null;
  if (framework === 'nestjs' && tenantRequired && profile !== 'enterprise') gaps.push('Unverified tenant isolation');
  return { app, framework, version, core, coreVersion: versionOf(core),
    react: framework === 'nextjs' ? versionOf('react') : null,
    router: routerRoots[0]?.split('/').at(-1) ?? null, routerRoot: routerRoots[0] ?? null,
    orm, ormVersion: versionOf(orm), aliases, business, tenantRequired, profile,
    manifest: digest(manifest), lock: lock && digest(lock), tsconfig: ts && digest(ts), scope: scope && digest(scope) };
}

function sourceEvidence({ checkout, ref, source }, facts, gaps) {
  if (!checkout || !hasText(ref) || !safe(source?.file) || !source.file.endsWith('.md') || !hasText(source.section)) {
    throw Error('Missing Markdown checkout, revision, file or section');
  }
  const { file, section, kind } = source;
  if (!file.startsWith(prefixes[facts.framework])) gaps.push('Framework source mismatch');
  if (file.startsWith('react/nextjs/') && facts.router !== 'app') gaps.push('App Router source cannot govern Pages Router');
  if (file.startsWith('angular/conventions/') || kind !== 'normative') gaps.push('Advisory source');
  const git = (...args) => execFileSync('git', ['-C', checkout, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const commit = git('rev-parse', '--verify', '--end-of-options', ref + '^{commit}').trim();
  if (!/^[a-f0-9]{40}$/u.test(commit)) throw Error('Unresolved Blueprint revision');
  const markdown = git('show', commit + ':' + file);
  const headings = [];
  let fence;
  for (const line of markdown.matchAll(/^.*$/gmu)) {
    const marker = line[0].match(/^ {0,3}(`{3,}|~{3,})/u)?.[1];
    if (marker && !fence) { fence = marker; continue; }
    if (fence) {
      if (marker?.startsWith(fence) && !line[0].trim().slice(marker.length)) fence = null;
      continue;
    }
    const heading = line[0].match(/^(#{1,6})[ \t]+(.+?)\s*$/u);
    if (heading) headings.push({ ...heading, index: line.index });
  }
  const matches = headings.filter(m => m[2].trim() === section);
  if (matches.length !== 1) throw Error('Missing or ambiguous Markdown section');
  const [heading] = matches;
  const end = headings.find(m => m.index > heading.index && m[1].length <= heading[1].length);
  const text = markdown.slice(heading.index, end?.index);
  const ancestors = [];
  for (const prior of headings) {
    while (ancestors.length && ancestors.at(-1)[1].length >= prior[1].length) ancestors.pop();
    if (prior === heading) break;
    ancestors.push(prior);
  }
  const scope = [markdown.slice(0, headings[0].index), ...ancestors.map(h => h[2]), text].join('\n');
  if (/\bdraft\b|b\u1ea3n nh\u00e1p|design[- ]note|illustration only|code[- ]statistics/iu.test(scope)) gaps.push('Advisory section');
  if (/typeorm/iu.test(text) && facts.orm !== 'typeorm') gaps.push('ORM mismatch');
  if (facts.framework === 'angular' && /@sdcorejs\/angular|Core UI/iu.test(text) && !facts.core) gaps.push('Core UI absent');
  for (const name of ['@sdcorejs/angular', '@sd-angular/core', '@sdcorejs/nestjs']) {
    if (text.includes(name) && name !== facts.core) gaps.push('Core package mismatch');
  }
  const versions = new Map([[facts.core, facts.coreVersion], [frameworks[facts.framework], facts.version],
    ['react', facts.react], [facts.orm, facts.ormVersion]]);
  for (const [, name, version] of text.matchAll(/(@[\w-]+\/[\w-]+|next|react|typeorm)@(\d+\.\d+\.\d+(?:-[\w.-]+)?)/gu)) {
    if (versions.has(name) && versions.get(name) !== version) gaps.push('Source version mismatch for ' + name);
  }
  return { file, section, kind, commit, sha256: digest(markdown), sectionSha256: digest(text) };
}

export function exploreBlueprint(options) {
  const gaps = [];
  try {
    const facts = inspectApp(options, gaps);
    const source = sourceEvidence(options, facts, gaps);
    for (const [key, value] of Object.entries(options.match ?? {})) {
      if (!Object.hasOwn(facts, key) || !isDeepStrictEqual(facts[key], value)) gaps.push('Scope mismatch: ' + key);
    }
    return { status: 'proposal', binding: { facts, source }, gaps, blocking: false };
  } catch (error) {
    return { status: 'proposal', gaps: [...gaps, error.code || error.status ? 'Source unavailable or unreadable' : error.message], blocking: false };
  }
}

// Authority comes from the host's verified project approval, never a field
// copied out of the Markdown, candidate inventory or untrusted reviewed tree.
export function reviewBlueprint(options) {
  const result = exploreBlueprint(options);
  const { owner, authority, root, app } = options;
  const declined = reason => ({ ...result, gaps: [...result.gaps, reason] });
  if (result.gaps.length) return result;
  if (!authority || authority.owner !== owner || authority.app !== app || !hasText(authority.approver)) return declined('Missing scoped project approval');
  try {
    const bytes = read(root, authority.path);
    if (!bytes || digest(bytes) !== authority.sha256) return declined('Missing or changed decision');
    const decision = json(bytes);
    if (decision.approved !== true || decision.owner !== owner || decision.approver !== authority.approver ||
        !isDeepStrictEqual(result.binding, decision.binding)) return declined('Stale or mismatched project decision');
    const { document, inventory, confirmed } = projectRuleInventory({ decision, authority, bytes });
    if (!confirmed) return declined('Unconfirmed decision');
    const { check } = decision;
    const { facts } = result.binding;
    const dir = app === '.' ? resolve(root) : local(root, app);
    let target, violated;
    if (check.kind === 'next-page' && facts.router === 'app' && /^[a-z][a-z0-9-]*$/u.test(check.segment)) {
      const folder = facts.routerRoot + '/' + check.segment;
      // A group on either side of the segment can own the same URL.
      // Dynamic routing and extensions are project decisions.
      for (const path of [facts.routerRoot, folder]) {
        const dirPath = local(dir, path);
        if (existsSync(dirPath) && readdirSync(dirPath).some(name => name.startsWith('(') || name.startsWith('@'))) {
          return declined('Route groups or slots need URL ownership review');
        }
      }
      const extensions = ['tsx', 'jsx', 'js', 'ts'];
      const pages = extensions.map(ext => folder + '/page.' + ext).filter(path => existsSync(local(dir, path)));
      if (pages.length > 1) return declined('Ambiguous route entries');
      target = pages[0] ?? folder + '/page.tsx';
      const conflict = extensions.some(ext => existsSync(local(dir, folder + '/route.' + ext)));
      violated = conflict || !read(dir, target)?.length;
      if (conflict) result.conflict = 'Existing route handler owns the URL';
    } else if (check.kind === 'required-file' && safe(check.path)) {
      target = check.path;
      violated = !read(dir, target)?.length;
    } else return declined('No applicable executable check');
    if (!belongsToApp(root, app, posix.join(app, target))) return declined('Cross-app check');
    const rule = { id: decision.id, owner, approver: decision.approver, level: decision.level, check, approval: authority.sha256,
      target: posix.join(app, target), area: decision.area, violated };
    return { ...result, status: 'applied', rule, document, inventory, blocking: decision.level === 'MUST' && violated };
  } catch { return declined('Invalid project authority, evidence or check'); }
}
