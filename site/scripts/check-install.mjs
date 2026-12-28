// Run against the built site with the CI-only browser driver. No installer is executed.
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const { chromium } = await import(pathToFileURL(process.env.SDCOREJS_PLAYWRIGHT_MODULE));
const browser = await chromium.launch({ executablePath: process.env.SDCOREJS_CHROMIUM_PATH });
const { version } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
const output = process.argv[2];
const dist = resolve('dist');
const base = 'https://site.invalid/sdcorejs-agent/';

try {
  await mkdir(output, { recursive: true });
  for (const [width, height] of [[320, 800], [390, 844], [768, 1024], [1024, 900], [1440, 900]]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
    await page.route('**/*', route => {
      const url = route.request().url();
      if (!url.startsWith(base)) return route.abort();
      const pathname = decodeURIComponent(url.slice(base.length).split('?')[0]);
      const path = resolve(dist, pathname.endsWith('/') ? pathname + 'index.html' : pathname);
      return path.startsWith(dist + sep) ? route.fulfill({ path }) : route.abort();
    });
    for (const lang of ['vi', 'en']) {
      const capture = async (label, region) => {
        await page.evaluate(() => document.fonts.ready);
        assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), label);
        await region.screenshot({ path: resolve(output, lang + '-' + width + '-' + label + '.png') });
      };
      for (const path of ['', 'docs/quickstart/']) {
        await page.goto(base + lang + '/' + path);
        await page.evaluate(() => document.fonts.ready);
        const brand = await page.locator('.brand strong').boundingBox();
        const search = await page.locator('.search-trigger').boundingBox();
        const bar = await page.locator('.bar-inner').boundingBox();
        assert(brand.x + brand.width <= search.x && brand.y >= bar.y && brand.y + brand.height <= bar.y + bar.height,
          `${lang}/${path} at ${width}: brand must fit the header and leave search unobstructed`);
        const installer = page.locator('[data-installer]');
        for (const host of ['claude', 'codex', 'cursor', 'copilot']) {
          await installer.locator('#tab-' + host).click();
          const panel = installer.getByRole('tabpanel');
          assert.equal(await panel.getAttribute('id'), 'panel-' + host);
          const commands = await panel.locator('code').allTextContents();
          if (host === 'claude') assert(commands.includes('/plugin install sdcorejs-agent@sdcorejs'));
          else if (host === 'codex') {
            const command = 'npx sdcorejs-agent@' + version + ' install --agent codex --scope project';
            assert.deepEqual(commands, [command + ' --dry-run', command]);
          } else assert(commands.includes('git -C .sdcorejs-agent checkout ' + version));
          await capture((path ? 'quickstart-' : 'home-') + host, installer);
        }
      }
      await page.goto(base + lang + '/docs/versions/');
      const article = page.locator('main');
      assert((await article.innerText()).includes(version));
      await capture('versions', article);
      console.log(lang, width, 'verified 8 installation panels and version', version);
    }
    await page.close();
  }
} finally {
  await browser.close();
}
