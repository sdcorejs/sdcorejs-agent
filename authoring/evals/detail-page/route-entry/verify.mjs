import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { bundle, serve } from './browser.mjs';

const historical = process.argv.includes('--historical');
const resolverControl = process.argv.includes('--resolver-control');
let browser;
let script;
before(async () => {
  script = await bundle({ historical, mutate: resolverControl ? moveReadToResolver : undefined });
  console.log('Strict Angular AOT build passed');
  browser = await chromium.launch({ executablePath: process.env.CHROME_BIN, headless: true });
});
after(async () => browser?.close());

function check(name, run) {
  test(name, { timeout: 12_000 }, async t => {
    const app = await serve(script);
    t.after(() => app.close());
    const page = await browser.newPage();
    t.after(() => page.close());
    await page.addInitScript(() => {
      window.itemConstructions = 0;
      document.addEventListener('item-page-constructed', () => window.itemConstructions++);
    });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(4_000);
    await run(page, app);
    assert.deepEqual(errors, []);
  });
}

for (const [mode, path] of [['DETAIL', '/stock/17'], ['UPDATE', '/stock/17/revise']]) {
  check('direct ' + mode + ' waits for a successful read before activation', async (page, app) => {
    const read = app.hold('17');
    await page.goto(app.url + path);
    await read.started;
    assert.deepEqual(app.reads, ['17']);
    assert.equal(await page.evaluate(() => window.activations.length), 0, 'outlet activated while read pending');
    if (!historical) {
      assert.equal(await page.evaluate(() => window.itemConstructions), 0, 'page constructed while read pending');
      assert.deepEqual(await page.evaluate(() => window.passedGuards), [], 'canActivate passed while read pending');
    }
    read.release();
    if (historical) {
      await page.waitForFunction(() => document.body.innerText.includes('Atlas')
        || [...document.querySelectorAll('input')].some(input => input.value === 'Atlas'));
    } else {
      await heading(page, 'Item 17').waitFor();
      assert.equal(await page.evaluate(() => window.itemConstructions), 1);
      assert.deepEqual(await page.evaluate(() => window.passedGuards), [path]);
      if (mode === 'UPDATE') assert.equal(await page.getByLabel('Name').inputValue(), 'Item 17');
    }
    assert.deepEqual(app.reads, ['17']);
  });
}

const heading = (page, name) => page.getByRole('heading', { name, exact: true });

if (!historical) {
  for (const [mode, path, title] of [['LIST', '/stock', 'Stock'], ['CREATE', '/stock/add', 'Create item']]) {
    check(mode + ' performs no detail read', async (page, app) => {
      await page.goto(app.url + path);
      await heading(page, title).waitFor();
      assert.deepEqual(app.reads, []);
      if (mode === 'CREATE') assert.equal(await page.getByLabel('Name').inputValue(), '');
    });
  }
}

if (!historical && !resolverControl) {
  const failures = [
    [403, '/stock/41', '/denied', 'Access denied'],
    [404, '/stock/41/revise', '/stock/not-found', 'Stock item missing'],
    [404, '/archive/41', '/not-found', 'Page not found'],
    [500, '/stock/41/revise', '/server-error', 'Server error'],
    [503, '/stock/41', '/maintenance', 'Service unavailable'],
    [503, '/archive/41/revise', '/error', 'Unexpected error'],
    [418, '/stock/41', '/error', 'Unexpected error'],
  ];
  for (const [status, path, destination, title] of failures) {
    check('HTTP ' + status + ' on ' + path + ' redirects to ' + destination, async (page, app) => {
      app.statuses.set('41', status);
      await page.goto(app.url + path);
      await page.waitForURL(app.url + destination);
      await heading(page, title).waitFor();
      assert.deepEqual(app.reads, ['41']);
      assert.equal(await page.evaluate(() => window.itemConstructions), 0);
      assert.equal(await page.evaluate(() => history.state.status), status);
    });
  }

  for (const path of ['/stock/17?access=denied', '/stock/17/revise?access=viewer']) {
    check('access denial precedes the read on ' + path, async (page, app) => {
      await page.goto(app.url + path);
      await page.waitForURL(app.url + '/denied');
      await heading(page, 'Access denied').waitFor();
      assert.deepEqual(app.reads, []);
      assert.equal(await page.evaluate(() => window.itemConstructions), 0);
    });
  }
  check('view-only access admits the detail route', async (page, app) => {
    await page.goto(app.url + '/stock/17?access=viewer');
    await heading(page, 'Item 17').waitFor();
    assert.deepEqual(app.reads, ['17']);
  });

  check('an invalid update ID is rejected before reading or constructing the page', async (page, app) => {
    await page.goto(app.url + '/stock/bad/revise');
    await page.waitForURL(app.url + '/stock/not-found');
    await heading(page, 'Stock item missing').waitFor();
    assert.deepEqual(app.reads, []);
    assert.equal(await page.evaluate(() => window.itemConstructions), 0);
  });

  check('Back skips a failed deep link', async (page, app) => {
    app.statuses.set('41', 404);
    await page.goto(app.url + '/stock');
    await heading(page, 'Stock').waitFor();
    await page.goto(app.url + '/stock/41');
    await heading(page, 'Stock item missing').waitFor();
    await page.goBack();
    await page.waitForURL(app.url + '/stock');
    await heading(page, 'Stock').waitFor();
    assert.deepEqual(app.reads, ['41']);
  });

  for (const suffix of ['', '/revise']) {
    check('reused ' + (suffix ? 'UPDATE' : 'DETAIL') + ' shows each new DTO', async (page, app) => {
      await page.goto(app.url + '/stock/17' + suffix);
      await heading(page, 'Item 17').waitFor();
      if (suffix) await page.getByLabel('Name').fill('Unsaved draft');

      for (const id of ['18', '17']) {
        await page.getByRole('link', { name: 'Open item ' + id, exact: true }).click();
        await page.waitForURL(app.url + '/stock/' + id + suffix);
        await heading(page, 'Item ' + id).waitFor();
        if (suffix) assert.equal(await page.getByLabel('Name').inputValue(), 'Item ' + id);
      }
      assert.deepEqual(app.reads, ['17', '18', '17']);
      assert.equal(await page.evaluate(() => window.itemConstructions), 1, 'the router reused the page');
    });
  }

  check('a canceled slow read cannot replace the newer record', async (page, app) => {
    await page.goto(app.url + '/stock');
    await page.getByRole('link', { name: 'Open item 17' }).click();
    await heading(page, 'Item 17').waitFor();
    const slow = app.hold('18');
    await page.getByRole('link', { name: 'Open item 18' }).click();
    await slow.started;
    assert.equal(await heading(page, 'Item 17').isVisible(), true);
    const abort = page.waitForEvent('requestfailed', req => req.url() === app.url + '/api/stock/18');
    await page.getByRole('link', { name: 'Open item 23' }).click();
    await heading(page, 'Item 23').waitFor();
    await abort;
    slow.release();
    await slow.finished;
    assert.equal(await heading(page, 'Item 23').isVisible(), true);
    assert.equal(new URL(page.url()).pathname, '/stock/23');
    assert.equal(await page.evaluate(() => window.itemConstructions), 1);
    assert.deepEqual(app.reads, ['17', '18', '23']);
  });
}

async function moveReadToResolver(dir) {
  const path = join(dir, 'routes.ts');
  const source = await readFile(path, 'utf8');
  const guarded = 'canActivate: [requireItem], resolve: { item: preparedItem }';
  const resolver = "resolve: { item: (route: ActivatedRouteSnapshot) => inject(StockApi).read(route.paramMap.get('sku')!) }";
  assert.equal(source.split(guarded).length, 2, 'mutation target');
  await writeFile(path, source.replace(guarded, resolver));
}
