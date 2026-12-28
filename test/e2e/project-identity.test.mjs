import test from 'node:test';
import assert from 'node:assert/strict';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import * as docs from '../../_refs/angular/core-docs-fetch.mjs';

const legacy = '@sd-angular/core', current = '@sdcorejs/angular';
const versions = { [legacy]: '19.0.65', [current]: '22.3.14', '@angular/core': '22.3.4' };
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'core-app-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (path, data) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), typeof data === 'string' ? data : JSON.stringify(data));
  };
  const snapshot = () => readdirSync(root, { recursive: true, withFileTypes: true })
    .filter(e => e.isFile()).map(e => [join(e.parentPath, e.name), readFileSync(join(e.parentPath, e.name), 'hex')]).sort();
  put('package.json', { workspaces: ['apps/*'] });
  put('AGENTS.md', 'Keep current imports');
  put('.npmrc', '@sd-angular:registry=https://private.invalid/path/\nregistry=https://public.invalid/\n');
  put('apps/a/src/index.ts', "import { T } from '@sd-angular/core/table';");
  put('apps/a/package.json', { dependencies: { [legacy]: '^19', '@angular/core': '^19' } });
  put('apps/b/package.json', { dependencies: { [current]: '^22', '@angular/core': '^22' } });
  const packages = {};
  for (const [name, version] of Object.entries(versions)) {
    packages['node_modules/' + name] = { version };
    put('node_modules/' + name + '/package.json', { name, version });
  }
  packages['apps/a/node_modules/@angular/core'] = { version: '19.2.0' };
  put('apps/a/node_modules/@angular/core/package.json', { name: '@angular/core', version: '19.2.0' });
  put('package-lock.json', { packages });
  return { root, put, packages, snapshot, app: join(root, 'apps/a') };
}

test('root and plain workspace never borrow a sibling dependency', t => {
  const { root, put } = fixture(t);
  put('apps/plain/package.json', { dependencies: { '@angular/core': '^22' } });
  assert.equal(docs.detectInstalledPackage(root), null);
  assert.equal(docs.detectInstalledPackage(join(root, 'apps/plain')), null);
});
test('read-only application identity checks scoped registry, lock, imports, major and installation', t => {
  const { root, app, snapshot } = fixture(t);
  const before = snapshot();
  for (const [dir, name, major, registry] of [[join(app, 'src'), legacy, 19, 'https://private.invalid/path/'], [join(root, 'apps/b'), current, 22, 'https://public.invalid/']]) {
    const found = docs.inspectCoreWorkspace(dir);
    assert.deepEqual(found.gaps, []);
    assert.equal(found.angularMajor, major);
    assert.equal(found.registry, registry);
    assert.equal(found.name, name);
    assert.equal(found.version, versions[name]);
    assert.equal(found.locked, found.version);
    assert.equal(found.generationVersion, found.version);
    assert.deepEqual(docs.detectInstalledPackage(dir, { exact: true }), { name, version: versions[name] });
  }
  assert.deepEqual(snapshot(), before);
});
test('conflicting locks, imports and dual declarations cannot certify an API', t => {
  const { app, put, packages, snapshot } = fixture(t);
  packages['node_modules/' + legacy].version = '19.0.1';
  put('package-lock.json', { packages });
  const before = snapshot();
  assert.throws(() => docs.detectInstalledPackage(app, { exact: true }), /lock/i);
  assert.deepEqual(snapshot(), before);
  put('apps/a/src/index.ts', "export * from '@sdcorejs/angular/table';");
  assert.match(docs.inspectCoreWorkspace(app).gaps.join(' '), /import/i);
  put('apps/a/package.json', { dependencies: versions });
  assert.throws(() => docs.detectInstalledPackage(app), /ambiguous/i);
});
test('missing metadata is a gap and a range never proves an exact version', t => {
  const { app, root, put } = fixture(t);
  rmSync(join(root, 'node_modules', legacy), { recursive: true });
  put('package-lock.json', {});
  assert.equal(docs.detectInstalledPackage(app, { exact: true }), null);
  assert.match(docs.inspectCoreWorkspace(app).gaps.join(' '), /metadata/);
});

test('resolved Angular and Core must satisfy manifest ranges and installed framework peers', t => {
  const { root, put, snapshot } = fixture(t);
  const dir = join(root, 'apps/b');
  put('apps/b/package.json', { dependencies: { [current]: '^19.0.0', '@angular/core': '^19.2.0' } });
  const before = snapshot();
  const { conflicts } = docs.inspectCoreWorkspace(dir);
  for (const name of [current, '@angular/core']) assert.ok(conflicts.some(s => s.includes(name)));
  assert.throws(() => docs.detectInstalledPackage(dir, { exact: true }), /manifest/i);
  assert.deepEqual(snapshot(), before);
  put('apps/b/package.json', { dependencies: { [current]: '^22', '@angular/core': '^22' } });
  put('node_modules/' + current + '/package.json', { name: current, version: versions[current],
    peerDependencies: { '@angular/core': '^19 || ^20' } });
  assert.throws(() => docs.detectInstalledPackage(dir, { exact: true }), /peer/i);
});

test('pnpm importers and Yarn descriptors resolve only the declared app selector', t => {
  const { root, app, put, snapshot } = fixture(t);
  rmSync(join(root, 'package-lock.json'));
  put('pnpm-lock.yaml', [
    "lockfileVersion: '9.0'", 'importers:', '  apps/b:', '    dependencies:',
    "      '@sd-angular/core':", '        version: 22.0.0', '  apps/a:', '    dependencies:',
    "      '@sd-angular/core':", '        specifier: ^19', '        version: 19.0.65(@angular/core@19.2.0)',
    "      '@angular/core':", '        version: 19.2.0', 'packages:', '',
  ].join('\n'));
  const before = snapshot();
  assert.equal(docs.inspectCoreWorkspace(app).locked, '19.0.65');
  assert.deepEqual(snapshot(), before);
  rmSync(join(root, 'pnpm-lock.yaml'));
  put('yarn.lock', [
    '"@sd-angular/core@^20":', '  version "20.0.1"', '"@sd-angular/core@^19":',
    '  version "19.0.65"', '"@angular/core@npm:^19":', '  version: 19.2.0', '',
  ].join('\n'));
  assert.equal(docs.inspectCoreWorkspace(app).locked, '19.0.65');
  put('yarn.lock', '"@sd-angular/core@^19":\n  version "19.0.1"\n');
  assert.throws(() => docs.detectInstalledPackage(app, { exact: true }), /lock/i);
  put('package-lock.json', {});
  assert.match(docs.inspectCoreWorkspace(app).gaps.join(' '), /multiple lock/i);
  put('package-lock.json', { packages: { ['node_modules/' + legacy]: { version: '19.0.65' } } });
  assert.throws(() => docs.detectInstalledPackage(app, { exact: true }), /lock resolutions disagree/i);
  put('yarn.lock', 'unsupported descriptor');
  assert.equal(docs.detectInstalledPackage(app, { exact: true }).version, '19.0.65');
});

test('a pnpm importer conflict blocks version advice as well as immediate generation', async t => {
  const { root, app, put, snapshot } = fixture(t);
  rmSync(join(root, 'package-lock.json'));
  put('apps/a/package.json', { dependencies: { [legacy]: '^2', '@angular/core': '^19' } });
  put('apps/a/node_modules/' + legacy + '/package.json', { name: legacy, version: '2.6.0' });
  put('pnpm-lock.yaml', [
    'importers:', '  apps/a:', '    dependencies:', "      '@sd-angular/core':", '        specifier: ^2',
    '        version: 2.7.3(@angular/core@19.2.0)', '  apps/b:', '    dependencies:',
    "      '@sdcorejs/angular':", '        version: 22.3.14',
  ].join('\n'));
  const before = snapshot();
  const inspection = docs.inspectCoreWorkspace(app);
  assert.equal(inspection.name, legacy);
  assert.equal(inspection.locked, '2.7.3');
  assert.match(inspection.conflicts.join(' '), /installation and lock disagree/i);
  assert.throws(() => docs.detectInstalledPackage(app, { exact: true }), /lock/i);
  assert.equal(inspection.generationVersion, null);
  assert.equal(inspection.installedVersion, '2.6.0');
  const skill = readFileSync(new URL('../../skills/tracks/angular/sdcorejs-angular.md', import.meta.url), 'utf8');
  assert.match(skill, /--inspect[\s\S]{0,240}--list/i);
  assert.match(skill, /recommend no version[\s\S]{0,180}reconcil/i);
  assert.deepEqual(snapshot(), before);
});

for (const format of ['npm', 'pnpm']) {
  test(format + ' rejects a stale workspace selector even when the installed version matches the resolution', t => {
    const { app, root, put, packages, snapshot } = fixture(t);
    if (format === 'npm') {
      packages['apps/a'] = { dependencies: { [legacy]: '^18' } };
      put('package-lock.json', { packages });
    } else {
      rmSync(join(root, 'package-lock.json'));
      put('pnpm-lock.yaml', [
        'importers:', '  apps/a:', '    dependencies:', "      '@sd-angular/core':", '        specifier: ^18',
        '        version: 19.0.65(@angular/core@19.2.0)',
      ].join('\n'));
    }
    const before = snapshot();
    const inspected = docs.inspectCoreWorkspace(app);
    assert.equal(inspected.locked, versions[legacy]);
    assert.equal(inspected.generationVersion, null);
    assert.match(inspected.conflicts.join(' '), /importer/i);
    assert.throws(() => docs.detectInstalledPackage(app, { exact: true }), /importer/i);
    assert.deepEqual(snapshot(), before);
  });
}

test('a hoisted package cannot replace missing npm workspace declarations', t => {
  const { app, put, packages, snapshot } = fixture(t);
  const dependencies = { [legacy]: '^19', '@angular/core': '^19' };
  packages[''] = { workspaces: ['apps/*'] };
  packages['apps/b'] = { dependencies };
  for (const missing of ['dependency', 'importer', null]) {
    packages['apps/a'] = { dependencies: { ...dependencies } };
    if (missing === 'dependency') delete packages['apps/a'].dependencies[legacy];
    if (missing === 'importer') delete packages['apps/a'];
    put('package-lock.json', { lockfileVersion: 3, packages });
    const before = snapshot();
    const result = docs.inspectCoreWorkspace(app);
    assert.equal(result.generationVersion, missing ? null : versions[legacy], missing);
    if (missing) assert.throws(() => docs.detectInstalledPackage(app, { exact: true }), /importer/i);
    assert.deepEqual(snapshot(), before);
  }
});

test('the Explore route keeps Core identity inspection local before documentation discovery', () => {
  for (const file of ['skills/shared/workflow/explore.md', '_refs/angular/core-version.md']) {
    const source = readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
    assert.match(source, /--inspect[\s\S]{0,260}--list[\s\S]{0,120}(?:agree|reconcil|match)/i, file);
  }
});

test('the target importer cannot silently add a second Core identity or lose installed metadata', t => {
  const { app, root, put, packages, snapshot } = fixture(t);
  const dependencies = { [legacy]: '^19', '@angular/core': '^19' };
  packages['apps/a'] = { dependencies: { ...dependencies, [current]: '^22' } };
  put('package-lock.json', { lockfileVersion: 3, packages });
  const check = () => {
    const before = snapshot();
    assert.equal(docs.inspectCoreWorkspace(app).generationVersion, null);
    assert.deepEqual(snapshot(), before);
  };
  check();
  packages['apps/a'] = { dependencies };
  put('package-lock.json', { lockfileVersion: 3, packages });
  put('node_modules/' + legacy + '/package.json', { version: versions[legacy] });
  check();
  assert.match(docs.inspectCoreWorkspace(app).gaps.join(' '), /package name/);
  assert.equal(docs.detectInstalledPackage(app, { exact: true }).version, versions[legacy]);
  assert.throws(() => docs.detectInstalledPackage(app, { localFiles: true }), /identity/);
  put('node_modules/' + legacy + '/package.json', { name: legacy, version: versions[legacy] });
  assert.equal(docs.inspectCoreWorkspace(app).generationVersion, versions[legacy]);
  delete packages['apps/a/node_modules/@angular/core'];
  delete packages['node_modules/@angular/core'];
  put('package-lock.json', { lockfileVersion: 3, packages });
  check();
  rmSync(join(root, 'package-lock.json'));
  put('pnpm-lock.yaml', [
    'importers:', '  apps/a:', '    dependencies:', "      '@sd-angular/core':", '        specifier: ^19',
    '        version: 19.0.65', "      '@angular/core':", '        version: 19.2.0',
    "      '@sdcorejs/angular':", '        version: 22.3.14',
  ].join('\n'));
  check();
});

test('only real module specifiers count as Angular imports even with intervening comments', t => {
  const { app, put } = fixture(t);
  for (const line of [
    "import { Table } from /* primary */ '@sdcorejs/angular/table';",
    "export * from // re-export\n '@sdcorejs/angular';", "require(/* local */ '@sdcorejs/angular');",
    "import(/* chunk */ '@sdcorejs/angular');", "import /* load */ '@sdcorejs/angular';",
  ]) {
    put('apps/a/src/index.ts', line);
    assert.equal(docs.inspectCoreWorkspace(app).generationVersion, null, line);
  }
  put('apps/a/src/index.ts', [
    "// Migrate from '@sdcorejs/angular' later", "/* require('@sdcorejs/angular') */",
    "const hint = \"import '@sdcorejs/angular'\";", "import { Table } from '@sd-angular/core/table';",
  ].join('\n'));
  assert.deepEqual(docs.inspectCoreWorkspace(app).imports, [legacy]);
  assert.equal(docs.inspectCoreWorkspace(app).generationVersion, versions[legacy]);
});
