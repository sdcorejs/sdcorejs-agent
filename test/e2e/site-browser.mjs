import { once } from 'node:events';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const [dir, output] = process.argv.slice(2);
const { chromium, devices } = await import(pathToFileURL(process.env.SDCOREJS_PLAYWRIGHT_MODULE));
const next = createRequire(join(dir, 'package.json'))('next');
const app = next({ dir, dev: false, hostname: '127.0.0.1' });
await app.prepare();
const server = createServer(app.getRequestHandler());
server.listen(0, '127.0.0.1');
await once(server, 'listening');
const browser = await chromium.launch();
try {
  await mkdir(output, { recursive: true });
  for (const [device, width, height] of [['desktop', 1280, 720], ['Pixel 7', 412, 839]]) {
    const page = await browser.newPage({ ...(devices[device] ?? {}), viewport: { width, height } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const capture = async name => {
      const prefix = join(output, device.replace(' ', '-') + '-' + name);
      await page.screenshot({ path: prefix + '.png', scale: 'css', animations: 'disabled' });
      await writeFile(prefix + '.json', JSON.stringify({ device, width, height, browser: browser.version(),
        dom: await page.locator('body').ariaSnapshot(), focus: await page.evaluate(() => document.activeElement.tagName),
        path: new URL(page.url()).pathname, errors }));
    };
    await page.goto('http://127.0.0.1:' + server.address().port + '/catalog');
    await page.getByRole('heading', { name: 'catalog', exact: true }).waitFor();
    await capture('catalog');
    await page.keyboard.press('Tab');
    assert.ok(await page.getByRole('link', { name: 'Home' }).evaluate(el => el === document.activeElement));
    await capture('focus');
    await page.keyboard.press('Enter');
    await page.getByRole('heading', { name: 'Home', exact: true }).waitFor();
    await capture('home');
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
  await app.close();
}
