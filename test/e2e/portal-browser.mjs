import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { extname, resolve, join, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const [app, evidence] = process.argv.slice(2);
const { chromium, devices } = await import(pathToFileURL(process.env.SDCOREJS_PLAYWRIGHT_MODULE));
const root = resolve(app, 'dist/portal/browser');
const mime = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => {
  const name = new URL(req.url, 'http://localhost').pathname;
  const file = resolve(root, extname(name) ? '.' + name : 'index.html');
  if (!file.startsWith(root + sep)) return res.writeHead(403).end();
  try {
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': mime[extname(file)] ?? 'application/octet-stream' }).end(data);
  } catch { res.writeHead(404).end(); }
});
await mkdir(evidence, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.SDCOREJS_CHROMIUM_PATH });
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const url = 'http://127.0.0.1:' + server.address().port;
try {
  for (const [device, width, height] of [['desktop', 1280, 720], ['Pixel 7', 412, 839]]) {
    const page = await browser.newPage({
      ...(devices[device] ?? {}), viewport: { width, height }, locale: 'vi-VN',
    });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', msg => { if (msg.type() === 'error') console.error(msg.text().slice(0, 200)); });
    page.setDefaultTimeout(12000);
    const capture = async state => {
      const prefix = join(evidence, device.replace(' ', '-') + '-' + state);
      await page.screenshot({ path: prefix + '.png', animations: 'disabled', scale: 'css' });
      const receipt = {
        browser: browser.version(), device, width, height, state, errors,
        path: new URL(page.url()).pathname, dom: await page.locator('body').ariaSnapshot(),
        focus: await page.evaluate(() => {
          const el = document.activeElement;
          return [el.tagName, el.getAttribute('aria-label'), el.textContent.trim().slice(0, 30)];
        }),
      };
      await writeFile(prefix + '.json', JSON.stringify(receipt, null, 2));
      console.log(device, state, receipt.focus);
    };
    const role = (type, name) => page.getByRole(type, { name, exact: true });
    const previous = role('button', 'Trang trước');
    const next = role('button', 'Trang sau');
    const first = page.getByRole('link', { name: /^P-\d+$/ }).first();
    const row = async code => {
      await first.filter({ hasText: code }).waitFor();
      assert.equal((await first.innerText()).trim(), code);
    };
    const enter = async locator => {
      await locator.focus();
      assert.equal(await locator.evaluate(el => el === document.activeElement), true);
      await page.keyboard.press('Enter');
    };
    try {
      await page.goto(url + '/products');
      await row('P-01');
      await previous.waitFor();
      await next.waitFor();
      assert.equal(await previous.isDisabled(), true);
      await capture('01-direct');
      await next.focus();
      assert.equal(await next.evaluate(el => el === document.activeElement), true);
      await capture('02-focus');
      await enter(next);
      await row('P-11');
      await capture('03-next');
      await enter(previous);
      await row('P-01');
      await capture('04-previous');
      const search = role('textbox', 'Tìm kiếm');
      await search.fill('P-37');
      await search.press('Enter');
      await row('P-37');
      assert.equal(await page.getByRole('link', { name: /^P-\d+$/ }).count(), 1);
      assert.equal(await next.count(), 0, 'a single matching row hides the paginator');
      assert.equal(await previous.count(), 0);
      await capture('04b-code');
      await search.fill('Cedar');
      await search.press('Enter');
      await row('P-02');
      await capture('05-filter');
      const sort = role('button', 'Code');
      const header = page.getByRole('columnheader', { name: 'Code', exact: true });
      const sorted = async direction => {
        // The first item is unchanged when switching from unsorted to ascending.
        // Wait for the rendered header, resolving the role again after each paint.
        const deadline = Date.now() + 12000;
        while (await header.getAttribute('aria-sort') !== direction && Date.now() < deadline) {
          await page.evaluate(() => new Promise(done => requestAnimationFrame(() => done())));
        }
        assert.equal(await header.getAttribute('aria-sort'), direction);
      };
      await enter(sort);
      await row('P-02');
      await sorted('ascending');
      await capture('06-ascending');
      await enter(sort);
      await row('P-48');
      await sorted('descending');
      await capture('07-descending');
      await enter(next);
      await row('P-28');
      await capture('08-combined');
      await enter(first);
      await role('heading', 'P-28').waitFor();
      await capture('09-detail');
      await page.goBack();
      await row('P-28');
      assert.equal(await search.inputValue(), 'Cedar');
      await sorted('descending');
      await page.waitForFunction(() => document.activeElement.textContent.trim() === 'P-28');
      assert.equal(await first.evaluate(el => el === document.activeElement), true);
      await capture('10-back');
      assert.deepEqual(errors, []);
    } catch (error) {
      await capture('failed');
      console.error(errors);
      throw error;
    } finally { await page.close(); }
  }
} finally {
  await browser.close();
  server.close();
}
