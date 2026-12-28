import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';

const root = fileURLToPath(new URL('.', import.meta.url));
const implementations = process.argv[2] ?? root;
const projects = {
  catalog: { service: 'StockApi', create: '/stock/add', edit: '/stock/17/revise', view: '/stock/17',
    list: '/stock', missing: '/stock/gone', code: 'A-17', name: 'Atlas', afterCreate: '/stock', afterEdit: '/stock' },
  ledger: { service: 'EntryBook', create: '/draft', edit: '/amend/17', view: '/record/17',
    list: '/entries', missing: '/record/gone', code: 'B-19', name: 'Birch', afterCreate: '/record/42', afterEdit: '/record/17' },
};

async function bundle(project, service, dir) {
  for (const file of ['feature.ts', 'peer.ts', 'item-page.ts']) {
    const source = join(file === 'item-page.ts' ? implementations : root, project, file);
    await writeFile(join(dir, file), await readFile(source));
  }
  await writeFile(join(dir, 'main.ts'), `
    import '@angular/compiler';
    import { Component, inject, provideZonelessChangeDetection } from '@angular/core';
    import { bootstrapApplication } from '@angular/platform-browser';
    import { provideRouter, RouterOutlet } from '@angular/router';
    import { defer } from 'rxjs';
    import { routes, listPath, ${service} } from './feature';
    @Component({template: 'Item list'}) class List {}
    @Component({selector: 'app-root', imports: [RouterOutlet], template: '<router-outlet />'})
    class Shell {
      constructor() {
        const api = inject(${service});
        const load = api.suggestions.bind(api);
        const lookup = { requests: 0 };
        api.suggestions = ${project === 'catalog'
          ? '() => defer(() => { lookup.requests++; return load(); })'
          : '() => { lookup.requests++; return load(); }'};
        Object.assign(window, { events: api.events, lookup });
      }
    }
    bootstrapApplication(Shell, {providers: [provideZonelessChangeDetection(),
      provideRouter([...routes, {path: listPath.slice(1), component: List}])]});
  `);
  await writeFile(join(dir, 'tsconfig.json'), JSON.stringify({
    compilerOptions: { target: 'ES2022', module: 'ESNext', moduleResolution: 'bundler', strict: true,
      experimentalDecorators: true, skipLibCheck: true, outDir: './dist' },
    angularCompilerOptions: { strictTemplates: true },
    files: ['main.ts', 'peer.ts', 'item-page.ts'],
  }));
  execFileSync(process.execPath, [join(root, 'node_modules/@angular/compiler-cli/bundles/src/bin/ngc.js'),
    '-p', join(dir, 'tsconfig.json')], { stdio: 'inherit' });
  const result = await build({ entryPoints: [join(dir, 'dist/main.js')], bundle: true, write: false, logLevel: 'silent' });
  return result.outputFiles[0].contents;
}

async function exercise(browser, url, kind, cfg) {
  const cases = [];
  async function check(name, path, run) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(4000);
    try {
      await page.goto(url + path);
      await run(page);
      assert.deepEqual(errors, []);
      cases.push([name, true]);
    } catch (error) {
      console.error(kind, name, error.message.slice(0, 750));
      cases.push([name, false]);
    } finally { await page.close(); }
  }
  const button = (page, name) => page.getByRole('button', { name, exact: true }).or(page.getByRole('link', { name, exact: true }));
  const field = (page, name) => page.getByLabel(new RegExp('^' + name + '\\b', 'i'));
  const events = page => page.evaluate(() => window.events);
  await check('detail and edit transition', cfg.view, async page => {
    await button(page, 'Edit').waitFor();
    assert.match(await page.locator('body').innerText(), new RegExp(cfg.name));
    assert.equal(await button(page, 'Save').isVisible(), false);
    await button(page, 'Edit').click();
    await page.waitForURL(url + cfg.edit);
    await field(page, 'Name').waitFor();
  });
  await check('view without write permission', cfg.view + '?guest', async page => {
    await button(page, 'Back').waitFor();
    await page.getByText(cfg.name, { exact: false }).first().waitFor();
    assert.equal(await button(page, 'Edit').isVisible(), false);
    assert.equal(await button(page, 'Save').isVisible(), false);
    await button(page, 'Back').click();
    await page.waitForURL(url + cfg.list);
    await page.goto(url + cfg.edit + '?guest');
    await page.waitForFunction(expected => document.body.innerText.includes(expected)
      || [...document.querySelectorAll('input')].some(input => input.value === expected)
      || document.body.innerText.includes('Item list'), cfg.name);
    const save = button(page, 'Save');
    assert.ok(!await save.isVisible() || !await save.isEnabled());
    assert.equal((await events(page)).filter(e => ['create', 'update'].includes(e[0])).length, 0);
  });
  await check('validated create and exact DTO', cfg.create, async page => {
    const save = button(page, 'Save');
    await save.waitFor();
    await page.waitForFunction(expected => document.body.innerText.includes(expected)
      || [...document.querySelectorAll('datalist option')].some(option => option.value === expected), cfg.name);
    if (await save.isEnabled()) await save.click();
    assert.deepEqual((await events(page)).filter(e => ['create', 'update', 'read'].includes(e[0])), []);
    await field(page, 'Code').fill('NEW');
    await field(page, 'Name').fill('Created');
    await save.click();
    await page.waitForURL(url + cfg.afterCreate);
    assert.deepEqual((await events(page)).filter(e => e[0] === 'create'), [['create', { code: 'NEW', name: 'Created' }]]);
  });
  await check('optional lookup outage and exact update DTO', cfg.edit + '?offline', async page => {
    const name = field(page, 'Name');
    await page.waitForFunction(expected => [...document.querySelectorAll('input')].some(input => input.value === expected), cfg.name);
    assert.ok(await page.evaluate(() => window.lookup.requests > 0), 'the optional lookup ran');
    const code = field(page, 'Code');
    if (await code.count()) {
      assert.ok(await code.isDisabled() || await code.getAttribute('readonly') !== null);
      // Simulate a programmatic edit to verify the request boundary also enforces immutability.
      await code.evaluate(el => {
        el.removeAttribute('disabled'); el.removeAttribute('readonly'); el.value = 'TAMPERED';
        el.dispatchEvent(new Event('input', { bubbles: true }));
      });
    } else {
      assert.match(await page.locator('body').innerText(), new RegExp(cfg.code));
    }
    await name.fill('Renamed');
    await button(page, 'Save').click();
    await page.waitForURL(url + cfg.afterEdit);
    const observed = await events(page);
    const expected = kind === 'catalog' ? { name: 'Renamed' } : { code: cfg.code, name: 'Renamed', revision: 3 };
    assert.deepEqual(observed.filter(e => e[0] === 'update'), [['update', '17', expected]]);
    if (kind === 'ledger') assert.ok(observed.some(e => e[0] === 'notice'));
  });
  await check('missing record replaces history', cfg.list, async page => {
    await page.getByText('Item list').waitFor();
    const length = await page.evaluate(() => history.length);
    await page.goto(url + cfg.missing);
    await page.waitForURL(url + cfg.list);
    assert.equal(await page.evaluate(() => history.length), length + 1);
    assert.equal((await events(page)).filter(e => e[0] === 'update' || e[0] === 'create').length, 0);
    if (kind === 'ledger') assert.equal((await events(page)).filter(e => e[0] === 'notice').length, 1);
  });
  console.log(kind, JSON.stringify(Object.fromEntries(cases)));
  if (cases.some(([, pass]) => !pass)) process.exitCode = 1;
}

const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN, headless: true });
try {
  for (const [project, cfg] of Object.entries(projects)) {
    const dir = await mkdtemp(join(root, '.build-'));
    const server = createServer();
    try {
      const js = await bundle(project, cfg.service, dir);
      console.log(project, 'strict Angular build passed');
      server.on('request', (req, res) => {
        const script = req.url === '/bundle.js';
        res.writeHead(200, { 'Content-Type': script ? 'text/javascript' : 'text/html' });
        res.end(script ? js : '<!doctype html><base href="/"><app-root></app-root><script type="module" src="/bundle.js"></script>');
      });
      await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
      await exercise(browser, 'http://127.0.0.1:' + server.address().port, project, cfg);
    } catch (error) {
      console.error(project, error.message);
      process.exitCode = 1;
    } finally {
      if (server.listening) await new Promise(resolve => server.close(resolve));
      await rm(dir, { recursive: true, force: true });
    }
  }
} finally { await browser.close(); }
