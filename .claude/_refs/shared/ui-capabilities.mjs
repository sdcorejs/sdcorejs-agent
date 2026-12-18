import { createHash } from 'node:crypto';
import { readFile, realpath, stat, opendir } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path, { posix as p } from 'node:path';
import { excludedUiPath, isUiSource } from './ui-reuse-policy.mjs';
import { inspectUiFile, intentsFor, normalize } from './ui-signals.mjs';

const source = /\.(?:[cm]?[jt]sx?|html?|vue|svelte|astro|cshtml|razor|xaml|s?css|less|sass|styl)$/i;
const valid = name => typeof name === 'string' && name.length <= 256 && !/[\x00-\x1f\\:]/.test(name) &&
  name.split('/').every(part => part && part !== '.' && part !== '..');
const ancestors = dir => dir === '.' ? ['.'] : [dir,...ancestors(p.dirname(dir))];
const archetype = file => /(?:^|[-./_])(list|edit|create|detail|form)(?:[-./_]|$)/i.exec(file)?.[1]?.toLowerCase();
const unique = values => [...new Set(values)];
const isPackage = name => /^(?:@[\w.-]+\/)?[\w-][\w.-]*$/.test(name);
const parse = text => { try { return JSON.parse(text); } catch { return null; } };

// No target code loading, dependency resolution hooks, remote lookups or writes.
export async function discoverUiCapabilities({ root = process.cwd(), targets = [], intents = [], evidence = [],
  peers = [], packages = [], conventions = [], instructions = [] } = {}) {
  const scope = unique(targets.map(t => typeof t === 'string' ? t.replaceAll('\\','/').replace(/^\.\//,'') : t)
    .filter(file => valid(file) && !excludedUiPath(file) &&
    (isUiSource(file) || intents.length && source.test(file))));
  const selected = scope.slice(0,24);
  if (!selected.length && !intents.length) return;
  if (intents.length > 24 || evidence.length > 32 || peers.length > 12 ||
      packages.length > 12 || intents.some(id => !/^[a-z][a-z0-9-]{0,47}$/.test(id))) throw new TypeError('Narrow the UI scope');
  const base = await realpath(root);
  const digest = createHash('sha256').update(JSON.stringify([base,selected,intents,packages,conventions,instructions]));
  const limits = new Set(), files = new Map(), inspected = new Map();
  if (scope.length > selected.length) limits.add('target-budget');
  let bytes = 0, visited = 0;
  async function local(file) {
    if (file !== '.' && !valid(file)) return;
    const full = path.join(base,file);
    const actual = await realpath(full).catch(() => null);
    if (actual === full) return full;
    if (actual) limits.add('symlink');
  }
  async function read(file, required = false) {
    if (files.has(file)) return files.get(file);
    if (files.size >= 100 || bytes >= 2097152) { limits.add('file-budget'); return; }
    const full = await local(file);
    const info = full && await stat(full).catch(() => null);
    if (!info?.isFile() || info.size > 262144) {
      if (info?.isFile()) {
        digest.update(JSON.stringify([file,info.size,info.mtimeMs]));
        limits.add('large-file');
      } else if (required) limits.add('missing-input');
      return;
    }
    const text = await readFile(full,'utf8').catch(() => null);
    if (text === null || text.includes('\0')) { limits.add('unreadable'); return; }
    files.set(file,text);
    bytes += info.size;
    digest.update(JSON.stringify([file,text]));
    return text;
  }
  async function entries(dir) {
    const names = [];
    if (visited >= 512) { limits.add('directory-budget'); return names; }
    const full = await local(dir);
    const handle = full && await opendir(full).catch(() => null);
    if (handle) for await (const item of handle) {
      if (++visited > 512) { limits.add('directory-budget'); break; }
      if (valid(item.name) && !excludedUiPath(item.name)) names.push(item);
    }
    return names.sort((a,b) => a.name.localeCompare(b.name,'en'));
  }
  const checks = new Map();
  function ensure(intent) {
    if (!checks.has(intent)) checks.set(intent,{intent,signals:[],candidates:[]});
    return checks.get(intent);
  }
  function flag(intent,kind,ref) {
    const { signals } = ensure(intent);
    if (signals.length < 6 && !signals.some(s => s.kind === kind && s.ref === ref)) signals.push({kind,ref});
    else if (signals.length >= 6) limits.add('signals');
  }
  const peerFiles = [], libraries = [], candidates = [];
  const targetFiles = [], imports = new Set();
  // Follow only named relative re-exports. Bind the implementation without exposing its private neighbors.
  async function ownerHints(file, symbol, depth = 0) {
    if (!symbol.from) return symbol;
    const owner = p.join(p.dirname(file),symbol.from);
    const prefix = file.match(/^(?:.*?node_modules\/(?:@[^/]+\/)?[^/]+|(?:libs|packages)\/[^/]+)\//)?.[0];
    if (depth >= 3 || !valid(owner) || (prefix && !owner.startsWith(prefix)) || /(?:^|\/)\./.test(owner)) {
      limits.add('check-reexport');
      return symbol;
    }
    for (const suffix of ['', '.ts','.tsx','.d.ts','.js','.jsx','/index.ts','/index.tsx']) {
      const next = owner + suffix;
      if (!source.test(next) || !valid(next)) continue;
      const body = await read(next);
      if (!body) continue;
      const child = inspectUiFile(next,body).symbols.find(item => !item.usage && item.symbol === symbol.local);
      if (child) {
        const resolved = await ownerHints(next,child,depth+1);
        return {...symbol,features:resolved.features,intents:unique([...symbol.intents,...resolved.intents])};
      }
      break;
    }
    limits.add('check-reexport');
    return symbol;
  }
  let starBudget = 24;
  async function inspect(file, role, entry, required = false, ownerRoot, depth = 0) {
    const localPath = ownerRoot && file.startsWith(ownerRoot + '/') ? file.slice(ownerRoot.length + 1) : file;
    if (inspected.has(file) || !valid(file) || !source.test(file) ||
        (role !== 'installed' && excludedUiPath(localPath))) return;
    const text = await read(file,required);
    if (text == null || /@generated\b|auto[- ]generated|generated file|code generated by/i.test(text.slice(0,180))) return;
    const data = inspectUiFile(file, text, { viaStar: depth > 0 });
    inspected.set(file,data);
    if (role === 'target') {
      targetFiles.push(file);
      for (const s of data.signals) flag(s.intent,s.kind,s.ref);
      for (const spec of data.imports) imports.add(spec);
    } else {
      if (role === 'peer') peerFiles.push(file);
      for (const symbol of data.symbols) {
        // A child rendered by a wrapper is evidence of use, never an export of that wrapper.
        if (symbol.usage && (role === 'workspace' || role === 'installed')) continue;
        const {from,local,usage,...publicSymbol} = await ownerHints(file,symbol);
        candidates.push({ ...publicSymbol, source:role, ...(entry && {entry}) });
      }
    }
    // Follow bounded public declaration barrels inside this installation only.
    if (role === 'installed') for (const specifier of data.stars) {
      if (depth >= 3 || starBudget <= 0) { limits.add('check-reexport'); break; }
      starBudget--;
      const owner = p.join(p.dirname(file), specifier);
      if (!valid(owner) || !owner.startsWith(ownerRoot + '/') || owner.slice(ownerRoot.length).includes('/node_modules/')) {
        limits.add('check-reexport');
        continue;
      }
      const declaration = owner.replace(/(?:\.d)?\.[cm]?[jt]s$/, '') + '.d.ts';
      await inspect(declaration, role, entry, true, ownerRoot, depth + 1);
    }
  }
  function projection() {
    const result = { schema_version:1, targets:selected, packages:libraries, peers:peerFiles,
      checks:[...checks.values()], limitations:[...limits] };
    return { ...result, fingerprint:'sha256:v1:'+digest.update(JSON.stringify(result)).digest('hex') };
  }
  intents.forEach(ensure);
  for (const file of selected) await inspect(file,'target',null,true);
  if (!checks.size) return;
  // Distinct consuming packages can have different public owners and installed APIs.
  // Keep mixed requests visible to the caller, without suggesting a cross-package decision.
  const owners = new Set(), manifests = new Map();
  async function packageRoot(folder) {
    for (const dir of ancestors(folder)) {
      if (!manifests.has(dir)) {
        const filename = p.join(dir,'package.json');
        const full = await local(filename);
        const info = full && await stat(full).catch(() => null);
        manifests.set(dir, Boolean(info?.isFile()));
      }
      if (manifests.get(dir)) return dir;
    }
    return '.';
  }
  for (const folder of unique(selected.map(file => p.dirname(file)))) owners.add(await packageRoot(folder));
  if (owners.size > 1) {
    limits.add('multiple-packages');
    return projection();
  }
  const dirs = ancestors(p.dirname(selected[0] ?? '.'));
  const app = owners.values().next().value ?? '.';
  let manifest;
  // Bind effective package and instruction identity, including an ancestor lockfile and hoisted install.
  for (const dir of dirs) {
    const text = await read(p.join(dir,'package.json'));
    if (dir === app) manifest = parse(text);
    for (const name of ['AGENTS.md','package-lock.json','pnpm-lock.yaml','yarn.lock','angular.json','nx.json'])
      await read(p.join(dir,name));
  }
  for (const file of conventions) if (valid(file) && file.startsWith('.sdcorejs/conventions/')) await read(file,true);
  // Caller-supplied examples do not grant access to a sibling package's private surface.
  for (const [role, paths] of [['project',evidence],['peer',peers]]) {
    for (const file of paths) {
      if (!valid(file) || (app !== '.' && !file.startsWith(app + '/')) ||
          await packageRoot(p.dirname(file)) !== app) {
        limits.add('check-owner');
        continue;
      }
      await inspect(file,role,null,true);
    }
  }
  const type = archetype(selected[0] ?? '');
  if (type && !peers.length) {
    for (const item of await entries(dirs[0])) {
      const file = p.join(dirs[0],item.name);
      if (peerFiles.length >= 6) break;
      if (item.isFile() && !selected.includes(file) && archetype(file) === type && isUiSource(file))
        await inspect(file,'peer');
    }
  }
  const deps = Object.keys({...manifest?.dependencies,...manifest?.devDependencies});
  function publicEntry(pkg) {
    const entry = Object.hasOwn(pkg,'exports') ? pkg.exports?.['.'] ?? pkg.exports : pkg.types ?? pkg.main;
    if (pkg.exports && Object.hasOwn(pkg.exports,'.') && pkg.exports['.'] == null) return;
    const file = typeof entry === 'string' ? entry : entry?.types ?? entry?.import ?? entry?.default;
    if (typeof file === 'string' && valid(file.replace(/^\.\//,''))) return file;
  }
  // An alias may expose a conventional barrel in a package-less workspace. When a
  // manifest exists the dependency, package name and public file must agree.
  for (const dir of dirs) {
    const config = await read(p.join(dir,'tsconfig.json'));
    if (!config) continue;
    const options = parse(config)?.compilerOptions;
    if (!options) { limits.add('check-config'); continue; }
    for (const [entry,paths] of Object.entries(options.paths ?? {}).slice(0,32)) {
      if (!Array.isArray(paths) || typeof paths[0] !== 'string' || !isPackage(entry)) continue;
      const file = p.join(dir, typeof options.baseUrl === 'string' ? options.baseUrl : '.', paths[0]);
      if (!valid(file) || !/(?:^|\/)(?:index|public-api)\.[jt]sx?$/.test(file)) continue;
      const owner = await packageRoot(p.dirname(file));
      if (owner !== app) {
        const pkg = parse(await read(p.join(owner,'package.json')));
        const exported = pkg && publicEntry(pkg);
        if (!deps.includes(entry) || pkg?.name !== entry || !exported || p.join(owner,exported) !== file) {
          limits.add('check-exports');
          continue;
        }
      } else if (/^(?:packages|libs|apps)\//.test(file) && app === '.' &&
          !/^(?:packages|libs)\/[^/]+\/(?:src\/)?(?:index|public-api)\.[jt]sx?$/.test(file)) {
        limits.add('check-exports');
        continue;
      }
      await inspect(file,'workspace',entry,true);
    }
  }
  // Declared workspace dependencies can be linked without an installed package directory.
  for (const tree of ['packages','libs']) {
    for (const item of await entries(tree)) {
      if (!item.isDirectory() || !deps.some(name => p.basename(name) === item.name)) continue;
      const dir = p.join(tree,item.name);
      const pkg = parse(await read(p.join(dir,'package.json')));
      if (!deps.includes(pkg?.name) || !isPackage(pkg.name)) continue;
      const file = publicEntry(pkg);
      if (file) await inspect(p.join(dir,file),'workspace',pkg.name,true);
      else limits.add('check-exports');
    }
  }
  const wanted = unique([...packages,...deps.filter(name => [...imports].some(s => s === name || s.startsWith(name+'/')) ||
    /(?:^|[\/@-])(?:ui|material|design-system|components|angular|antd|vuetify|primeng|mui)$/.test(name) ||
    /^@[^/]+-(?:angular|react|vue)\/core$/.test(name))]);
  if (wanted.length > 12) limits.add('package-budget');
  for (const name of wanted.filter(isPackage).slice(0,12)) {
    for (const dir of ancestors(app)) {
      const prefix = p.join(dir,'node_modules',name);
      const text = await read(p.join(prefix,'package.json'));
      if (!text) continue;
      const pkg = parse(text);
      if (pkg?.name !== name || !/^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(pkg.version)) { limits.add('package-identity'); break; }
      libraries.push({ name, version:pkg.version, ref:p.join(prefix,'package.json') });
      const exports = pkg.exports;
      const entries = exports && Object.keys(exports).some(k => k.startsWith('.')) ? exports :
        { '.':exports ?? pkg.types ?? pkg.typings };
      let count = 0;
      for (const [key, value] of Object.entries(entries)) {
        const entry = key === '.' ? name : name + key.slice(1);
        const relevant = key === '.' || imports.has(entry) || intentsFor(p.basename(key)).some(intent =>
          checks.has(intent) || intent === 'action' && checks.has('secondary-actions'));
        if (!relevant || key.includes('*') || value == null) continue;
        const types = value.types ?? value.import?.types ?? (key === '.' ? pkg.types : undefined) ?? value;
        const file = typeof types === 'string' ? types : typeof value === 'string' ? value : types?.default;
        if (typeof file !== 'string' || !/\.d\.[cm]?ts$/.test(file) || !valid(file.replace(/^\.\//,''))) { limits.add('check-exports'); continue; }
        if (++count > 20) { limits.add('export-budget'); break; }
        await inspect(p.join(prefix,file),'installed',entry,true,prefix);
      }
      break;
    }
    if (!libraries.some(lib => lib.name === name) && !candidates.some(c => c.entry === name))
      limits.add('check-install');
  }
  // Probe likely local roots only. Cap both directory traversal and source bytes.
  const roots = ['src/shared','src/common','src/components','src/app/shared','src/ui','components','shared','common','ui','design-system','src/libs'];
  const pending = roots.map(name => [p.join(app,name),0]);
  while (pending.length && visited < 512 && files.size < 100 && bytes < 2097152) {
    const [dir,depth] = pending.shift();
    if (await read(p.join(dir,'package.json')) !== undefined) continue;
    for (const item of await entries(dir)) {
      const file = p.join(dir,item.name);
      if (item.isDirectory() && depth < 2) pending.push([file,depth+1]);
      if (item.isFile()) await inspect(file, 'project', null, false, app);
    }
  }
  if (pending.length) limits.add('search-budget');
  const have = new Set(targetFiles.flatMap(file => [...inspected.get(file).controls]));
  const order = ['project','workspace','installed','peer'];
  for (const {intents:matches,value,...candidate} of candidates.sort((a,b) => order.indexOf(a.source)-order.indexOf(b.source))) {
    if (candidate.source === 'peer' && !have.has(normalize(candidate.symbol))) {
      flag('layout','peer-difference',candidate.ref);
      matches.push('layout');
    }
    for (const intent of matches) {
      if (!checks.has(intent)) continue;
      const row=checks.get(intent);
      if (value) for (const file of targetFiles) {
        const locator=inspected.get(file).values.get(value);
        if (locator) flag('styling','token-match',locator);
      }
      if (row.candidates.some(c => c.symbol === candidate.symbol && c.entry === candidate.entry && c.source === candidate.source)) continue;
      if (row.candidates.length < 8) row.candidates.push(candidate);
      else limits.add('candidates');
    }
  }
  for (const {intent,signals,candidates} of checks.values()) {
    if (!['action','select','input','dialog','table'].includes(intent)) continue;
    const alternative = candidates.find(c => ['project','workspace'].includes(c.source) && !have.has(normalize(c.symbol)));
    const installedControl = candidates.some(c => c.source === 'installed' && have.has(normalize(c.symbol)));
    const direct = signals.find(s => s.kind === 'native' || s.kind === 'component' && (imports.size || installedControl));
    if (direct && alternative) flag(intent,'wrapper-bypass',direct.ref);
  }
  return projection();
}

if (import.meta.main) {
  try {
    const input = JSON.parse(readFileSync(0,'utf8'));
    console.log(JSON.stringify(await discoverUiCapabilities(input) ?? null));
  } catch {
    console.error('Supply a scoped UI request as JSON on stdin. Check root, relative paths and scope limits.');
    process.exitCode = 2;
  }
}
