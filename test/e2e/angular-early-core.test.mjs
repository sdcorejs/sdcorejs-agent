import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const script = fileURLToPath(new URL('../../_refs/angular/core-docs-fetch.mjs', import.meta.url));
const offline = 'data:text/javascript,' + encodeURIComponent(`
  import https from 'node:https';
  import { syncBuiltinESMExports } from 'node:module';
  https.get = () => { throw Error('unexpected registry access'); };
  syncBuiltinESMExports();
`);

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'sdcorejs-early-core-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

async function put(file, value) {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, typeof value === 'string' ? value : JSON.stringify(value));
}

function lookup(app, ...args) {
  return spawnSync(process.execPath, ['--import', offline, script, '--cwd', app, '--installed-api', ...args], { encoding: 'utf8', timeout: 8000 });
}

function readResult(result) {
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

test('the target package and exact public declarations decide which local API can be read offline', async t => {
  const root = await fixture(t);
  const app = join(root, 'apps', 'legacy');
  const alias = '@sd-angular/core';
  const pkg = join(root, 'node_modules', alias);
  await put(join(app, 'package.json'), { dependencies: { [alias]: '^19' } });
  const source = 'export declare class Preferences { choose(value: string): void }';
  await put(join(pkg, 'types', 'preferences.d.ts'), source);
  await put(join(pkg, 'types', 'preferences-menu.d.ts'), 'export declare const available: boolean');
  await put(join(pkg, 'package.json'), { name: alias, version: '19.4.12', exports: {
    './services/preferences': { types: './types/preferences.d.ts' },
    './components/preferences-menu': { import: { types: './types/preferences-menu.d.ts' } },
    './package.json': './package.json',
  } });
  await put(join(app, 'node_modules', '@sdcorejs/angular', 'package.json'), { name: '@sdcorejs/angular', version: '22.0.0' });
  const listing = readResult(lookup(app, 'preferences'));
  assert.equal(listing.version, '19.4.12');
  assert.equal(listing.package, alias);
  assert.deepEqual(listing.entries.map(item => item.import).sort(), [alias + '/components/preferences-menu', alias + '/services/preferences']);
  assert.ok(listing.entries.every(item => !Object.hasOwn(item, 'source')));
  const { entries: [entry] } = readResult(lookup(app, alias + '/services/preferences', '--print'));
  assert.equal(await readFile(entry.declaration, 'utf8'), source);
  assert.equal(entry.source, source);
  assert.match(lookup(app, 'preferences', '--print').stderr, /multiple|ambiguous/i);
  assert.match(lookup(app, 'services/absent').stderr, /no.*public|no.*declaration/i);
  assert.match(lookup(app, 'services/preferences', '--version', '22.0.0').stderr, /conflict/i);
  assert.notEqual(lookup(app).status, 0);
});

test('a root typings barrel and an exact single-segment public import remain distinguishable from search terms', async t => {
  const app = await fixture(t);
  const alias = '@sdcorejs/angular';
  const pkg = join(app, 'node_modules', alias);
  await put(join(app, 'package.json'), { dependencies: { [alias]: '20.1.2' } });
  const metadata = { name: alias, version: '20.1.2', typings: 'api.d.ts' };
  await put(join(pkg, 'package.json'), metadata);
  await put(join(pkg, 'api.d.ts'), "export * from './public-api';");
  const root = readResult(lookup(app, alias, '--print')).entries[0];
  assert.equal(root.import, alias);
  assert.match(root.source, /public-api/);
  await put(join(pkg, 'package.json'), { ...metadata, exports: {
    './menu': { types: './api.d.ts' }, './menu-item': { types: './api.d.ts' },
  } });
  assert.notEqual(lookup(app, '.').status, 0, 'an encapsulated root remains private');
  assert.equal(readResult(lookup(app, './menu', '--print')).entries[0].import, alias + '/menu');
});

test('an incidental hoisted package, a lockfile and a private declaration do not verify an API', async t => {
  const root = await fixture(t);
  const alias = '@sdcorejs/angular';
  const app = join(root, 'apps', 'plain');
  const pkg = join(root, 'node_modules', alias);
  const privateDirectory = join(root, 'private');
  await put(join(privateDirectory, 'data.d.ts'), 'PRIVATE_SENTINEL');
  await put(join(pkg, 'package.json'), { name: alias, version: '20.1.2', exports: {
    './escape': { types: '../../../private/data.d.ts' },
    './symlink': { types: './linked/data.d.ts' },
  } });
  await symlink(privateDirectory, join(pkg, 'linked'), 'junction');
  await put(join(app, 'package.json'), {});
  assert.match(lookup(app, 'escape', '--print').stderr, /target|declare|install/i);
  await put(join(root, 'package.json'), { dependencies: { '@angular/core': '20.1.0' } });
  assert.match(lookup(root, 'escape', '--print').stderr, /installed package|declare/i);
  await put(join(app, 'package.json'), { dependencies: { [alias]: '^20' } });
  for (const query of ['escape', 'symlink']) {
    const result = lookup(app, query, '--print');
    assert.notEqual(result.status, 0);
    assert.doesNotMatch(result.stdout + result.stderr, /PRIVATE_SENTINEL|unexpected registry/);
  }
  await rm(pkg, { recursive: true });
  await put(join(app, 'package-lock.json'), { packages: { ['node_modules/' + alias]: { version: '20.1.2' } } });
  const locked = lookup(app, 'escape');
  assert.notEqual(locked.status, 0);
  assert.match(locked.stderr, /installed (package|files)|install.*(missing|unavailable)/i);
  assert.doesNotMatch(locked.stderr, /unexpected registry/);
});

const { SDCOREJS_UI_CORE_DEPS: deps, SDCOREJS_PLAYWRIGHT_MODULE: driver, SDCOREJS_CHROMIUM_PATH: executablePath } = process.env;

test('a released Core button writes through the verified storage handle and restores the choice after reload',
  { skip: deps ? false : 'requires the pinned CI Core and Chromium installation' }, async t => {
    assert.ok(driver && executablePath, 'Configure the existing CI Chromium and Playwright paths');
    const stage = await fixture(t);
    await symlink(join(resolve(deps), 'node_modules'), join(stage, 'node_modules'), 'junction');
    const app = join(stage, 'consumer');
    const pins = JSON.parse(await readFile(join(deps, 'package.json'), 'utf8')).dependencies;
    for (const alias of ['@sd-angular/core', '@sdcorejs/angular']) {
      await put(join(app, 'package.json'), { dependencies: { [alias]: pins[alias] } });
      const found = readResult(lookup(app, 'services/storage', '--print'));
      assert.equal(found.package, alias);
      assert.equal(found.version, pins[alias]);
      const [entry] = found.entries;
      let source = entry.source;
      if (alias === '@sd-angular/core') {
        assert.match(source, /export \* from '\.\/src\/storage\.service'/);
        source = await readFile(join(dirname(entry.declaration), 'src/storage.service.d.ts'), 'utf8');
      }
      assert.match(source, /class SdStorageService/);
    }
    const [button] = readResult(lookup(app, 'components/button', '--print')).entries;
    const [storage] = readResult(lookup(app, 'services/storage')).entries;
    assert.match(button.source, /"sd-button"/);
    const esbuild = createRequire(join(resolve(deps), 'package.json'))('esbuild');
    const bundle = await esbuild.build({ stdin: { resolveDir: app, contents: `
      import '@angular/compiler';
      import { Component, inject, provideZonelessChangeDetection } from '@angular/core';
      import { bootstrapApplication } from '@angular/platform-browser';
      import { SdButton } from '${button.import}';
      import { SdStorageService } from '${storage.import}';
      class Preferences {
        size = inject(SdStorageService).create('reading-size', { default: 'normal' });
        enlarge() { this.size.set('large'); }
      }
      Component({selector: 'preferences', standalone: true, imports: [SdButton],
        template: '<sd-button (click)="enlarge()">Enlarge text</sd-button><output>{{size.get()}}</output>'
      })(Preferences);
      bootstrapApplication(Preferences, { providers: [provideZonelessChangeDetection()] });
    ` }, bundle: true, write: false, format: 'iife', target: 'es2022' });
    const { chromium } = await import(pathToFileURL(resolve(driver)));
    const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
    t.after(() => browser.close());
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const origin = 'https://reader.test/';
    await page.route('**/*', route => {
      const url = route.request().url();
      if (url === origin + 'app.js') return route.fulfill({ contentType: 'text/javascript; charset=utf-8', body: bundle.outputFiles[0].text });
      if (url === origin) return route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<preferences></preferences><script src="/app.js"></script>' });
      return route.abort();
    });
    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    assert.deepEqual(errors, [], 'The Core consumer should bootstrap');
    await page.getByText('normal', { exact: true }).waitFor();
    await page.getByRole('button', { name: 'Enlarge text' }).click();
    await page.getByText('large', { exact: true }).waitFor();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByText('large', { exact: true }).waitFor();
    assert.deepEqual(errors, []);
  });
