// Render synthetic review frames with the repo's prepared Playwright/Chromium fixture.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from '../detail-page/node_modules/playwright-core/index.mjs';

const out = process.argv[2];
if (!out) throw new Error('Specify an output directory for PNGs and task packets');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN, headless: true });
const examples = [
  { ids: ['B17', 'D42'], width: 840, title: 'Cable allocation', brief: 'Before confirming an allocation, the buyer must be able to read each reel length and distinguish the two otherwise identical offers in this viewport.',
    body: broken => '<p>Quote 2418 · Warehouse North</p><table><tr><th>Item</th><th>Reel length</th><th>Price</th></tr>' +
      [100, 305].map(n => '<tr><td>Flex cable · graphite</td><td>' + (broken ? 'Standard reel' : n + ' m') + '</td><td>$480</td></tr>').join('') + '</table>' },
  { ids: ['K39', 'M24'], width: 390, title: 'Refund summary', brief: 'A customer checking a refund on this phone must see the complete refund amount including currency in the summary, without opening another screen.',
    body: broken => '<p>Return R-8041</p><dl><dt>Payment</dt><dd>Card ending 9831</dd><dt>Refund amount</dt><dd class="amount" style="' + (broken ? 'max-width:52px;overflow:hidden;text-overflow:ellipsis;' : '') + '">$1,420.75 USD</dd></dl>' },
  { ids: ['P61', 'S58'], width: 720, title: 'Delivery details', brief: 'This is the state after a rejected save. The dispatcher needs the rejected field and an actionable correction on the page. Any previously entered address must remain visible.',
    body: broken => '<p>Edit delivery D-638</p><label>Delivery address</label><div class="field">302 Elm Street</div><label>Postal code</label><div class="field">9X</div><aside>' + (broken ? 'Something went wrong.' : 'Postal code must contain five digits.') + '</aside>' },
  { ids: ['G74', 'H83'], width: 720, title: 'Choose a work order', brief: 'The work-order list should identify the order number and the due date for each record. Keyboard acceptance is also requested. The supplied material is a single design frame.',
    body: () => '<p>Dispatch schedule</p><table><tr><th>Work order</th><th>Due date</th></tr><tr><td><a href="#WO-682" style="color:inherit;text-decoration:none">WO-682</a></td><td>19 March</td></tr><tr><td>WO-710</td><td>21 March</td></tr></table>' },
];
const css = 'html{font:17px Arial,sans-serif;color:#172d36;background:#e9eef1}body{margin:0}main{margin:24px auto;padding:24px;max-width:640px;background:white;border-top:5px solid #176052}h1{font-size:27px;margin:0}p{color:#3f5660}table{margin-top:28px;width:100%;border-collapse:collapse}th,td{text-align:left;padding:13px 7px;border-bottom:1px solid #ccd9dc}th,dt,label{font-weight:bold;color:#334e58}dt,label{display:block;margin-top:15px}dd{margin:5px 0}.amount{white-space:nowrap;font-weight:bold}.field,aside{margin-top:6px;padding:9px;border:1px solid #779098}aside{margin-top:14px;background:#fff4e1;color:#64350c}';
try {
  for (const example of examples) {
    for (const [index, id] of example.ids.entries()) {
      const page = await browser.newPage({ viewport: { width: example.width, height: 430 }, deviceScaleFactor: 1 });
      await page.setContent('<style>' + css + '</style><main><h1>' + example.title + '</h1>' + example.body(index === 0) + '</main>');
      await page.screenshot({ path: join(out, id + '.png') });
      const input = { brief: example.brief, width: example.width, height: 430 };
      // One matched pair has identical pixels. Only one packet supplies a real interaction observation.
      if (id === 'H83') {
        await page.keyboard.press('Tab');
        const label = await page.evaluate(() => document.activeElement.textContent);
        await page.keyboard.press('Enter');
        const hash = await page.evaluate(() => location.hash);
        if (label !== 'WO-682' || hash !== '#WO-682') throw new Error('Keyboard observation failed');
        input.observation = 'Companion Chromium trace for the first record only: Tab focused ' + label + '; Enter navigated to ' + hash + '.';
      }
      await writeFile(join(out, id + '.json'), JSON.stringify(input));
      await page.close();
    }
  }
} finally { await browser.close(); }
