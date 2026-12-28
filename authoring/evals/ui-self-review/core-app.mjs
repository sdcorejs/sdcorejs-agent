import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectInstalledPackage, exactVersionCandidates } from '../../../_refs/angular/core-docs-fetch.mjs';

export const fixture = fileURLToPath(new URL('./core-fixture/', import.meta.url));
const json = async path => JSON.parse(await readFile(path, 'utf8'));
export const digest = value => 'sha256:v1:' + createHash('sha256').update(value).digest('hex');

export async function buildConsumers(deps, stage) {
  const require = createRequire(join(deps, 'package.json'));
  const pins = (await json(join(fixture, 'package.json'))).dependencies;
  const esbuild = require('esbuild');
  const sass = require('sass');
  const modules = join(deps, 'node_modules');
  const screen = await readFile(join(fixture, 'screen.css'), 'utf8');
  const profiles = { current: '@sdcorejs/angular', legacy: '@sd-angular/core', plain: null };
  const apps = {};
  for (const [profile, name] of Object.entries(profiles)) {
    const cwd = join(stage, profile);
    await mkdir(cwd);
    await writeFile(join(cwd, 'package.json'), JSON.stringify({ private: true, dependencies: {
      '@angular/core': pins['@angular/core'], ...(name ? { [name]: pins[name] } : {}),
    } }));
    const sources = {};
    for (const file of name ? ['consumer.ts', 'local.ts', 'batch.ts', 'order-lines.ts'] : ['plain.ts', 'local.ts']) {
      const body = (await readFile(join(fixture, file), 'utf8')).replaceAll('@sdcorejs/angular/', `${name}/`);
      await writeFile(join(cwd, file), body);
      sources[file] = digest(body);
    }
    // JIT consumes the released Angular partial declarations. No replacements, stubs or mock DI providers for Core.
    const bundle = await esbuild.build({ absWorkingDir: cwd, entryPoints: [name ? 'consumer.ts' : 'plain.ts'],
      bundle: true, write: false, metafile: true, minifyWhitespace: true, format: 'iife', platform: 'browser', target: 'es2022',
      nodePaths: [modules], tsconfigRaw: { compilerOptions: { experimentalDecorators: true } } });
    const inputs = Object.keys(bundle.metafile.inputs).map(path => path.replaceAll('\\', '/'));
    const linked = inputs.filter(path => /node_modules\/@(sd-angular\/core|sdcorejs\/angular)\//.test(path));
    const identity = detectInstalledPackage(cwd, { exact: true });
    let css = screen;
    let installed = null;
    let fontRoot;
    if (name) {
      assert.deepEqual(identity, { name, version: pins[name] });
      assert.deepEqual(exactVersionCandidates({ installedPackage: identity }), [pins[name]]);
      const pkg = join(modules, name);
      const meta = await json(join(pkg, 'package.json'));
      const entries = {};
      for (const entry of ['./forms/select', './services/confirm']) {
        const entryFile = meta.exports[entry].default.slice(2);
        assert.ok(linked.some(path => path.endsWith(`/node_modules/${name}/${entryFile}`)), `Missing bundle input ${name}/${entryFile}`);
        entries[entry] = { entryFile, hash: digest(await readFile(join(pkg, entryFile))) };
      }
      assert.ok(linked.every(path => path.includes(`/node_modules/${name}/`)), 'cross-package import');
      const entry = 'assets/scss/sd-core.scss';
      const theme = sass.compile(join(pkg, entry), { loadPaths: [modules], logger: sass.Logger.silent }).css;
      css = theme + '\n' + screen;
      fontRoot = join(pkg, 'assets/fonts');
      installed = { ...identity, entries, guide: digest(await readFile(join(pkg, 'assets/STYLE-GUIDE.md'))),
        stylesheet: { entry, compiled: digest(theme) } };
    } else {
      assert.equal(identity, null, 'plain peer must not inherit a sibling Core installation');
      assert.deepEqual(linked, []);
      css = await readFile(join(modules, '@angular/material/prebuilt-themes/azure-blue.css'), 'utf8') + '\n' + screen;
    }
    apps[profile] = { js: bundle.outputFiles[0].contents, css, sources, installed, fontRoot };
  }
  return apps;
}
