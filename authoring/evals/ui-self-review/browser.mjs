import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { evaluateUiHandoffEvidence, evaluateUiSelfReview } from '../../../_refs/shared/validation-map.mjs';
import { editorAndAccess, invoicesAndStates, catalogAndSpacing, groupsAndForm, searchFocus } from './browser-probes.mjs';

const { SDCOREJS_PLAYWRIGHT_MODULE: modulePath, SDCOREJS_CHROMIUM_PATH: executablePath } = process.env;
assert.ok(process.argv[2] && modulePath && executablePath, 'Supply a new output directory, SDCOREJS_PLAYWRIGHT_MODULE and SDCOREJS_CHROMIUM_PATH');
const mode = process.argv[3];
assert.ok(process.argv.length <= 4 && (!mode || mode === '--control-focus'), 'Optional mode: --control-focus');
const output = resolve(process.argv[2]);
await mkdir(output);
const [template, fixtureBytes, model] = await Promise.all([
  readFile(new URL('./browser-app.html', import.meta.url), 'utf8'),
  readFile(new URL('./browser-data.json', import.meta.url), 'utf8'),
  readFile(new URL('../../../_refs/angular/templates/example-product.md', import.meta.url), 'utf8'),
]);
const data = JSON.parse(fixtureBytes);
const modelSource = '_refs/angular/templates/example-product.md';
function fieldLimit(field) {
  const binding = model.indexOf(`[model]="entity.${field}"`);
  assert.notEqual(binding, -1, field);
  const limit = model.slice(binding).split('>')[0].match(/maxlength="(\d+)"/u);
  assert.ok(limit, `No installed example field limit for ${field}`);
  return Number(limit[1]);
}
const limits = { code: fieldLimit('code'), name: fieldLimit('name') };
function validProduct({ code, name, price }) {
  return code.length > 0 && code.length <= limits.code && name.length > 0 && name.length <= limits.name && Number.isFinite(price) && price >= 0;
}
assert.ok(Object.values(data.products).flat().every(validProduct));
const overLimit = { ...data.products.boundary[0], name: 'x'.repeat(limits.name + 1) };
assert.equal(validProduct(overLimit), false, 'Outside the field contract belongs to input validation');

const viewport = { width: 900, height: 540 };
const origin = 'https://fixture.test';
const styles = {
  drift: `
    #editor button span { width: 4ch; }
    .product-name { max-height: 24px; overflow: hidden; }
    .panel { padding-inline: 16px; }
    .toolbar button + button { margin-left: 8px; }
    .wide .scroll { overflow-x: hidden; }
    #error { max-height: 20px; overflow: hidden; }`,
  fixed: '.catalog .shell { padding-inline: 0; } .catalog .panel { padding-inline: 16px; }',
  compact: '.shell { padding: 8px; } .toolbar { gap: 4px; }',
  theme: 'body { background-color: #e3e9f0; } section[data-group] { border-color: #627d91; }',
};
const hash = value => 'sha256:v1:' + createHash('sha256').update(value).digest('hex');
const { chromium } = await import(pathToFileURL(resolve(modulePath)).href);
const browser = await chromium.launch({ executablePath, headless: true, args: ['--no-sandbox'] });
try {
  const context = await browser.newContext({ viewport, locale: 'en-US', reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  let build = 'fixed', html, access = 'available';
  function deploy(name) {
    assert.ok(Object.hasOwn(styles, name), name);
    build = name;
    html = template.replace('__BUILD__', name).replace('__STYLES__', styles[name]).replace('__FIXTURES__', fixtureBytes);
  }
  function current() {
    return {
      associated_HEAD_or_diff: 'diff:' + hash(html),
      config_fingerprint: hash(JSON.stringify({ viewport, locale: 'en-US', reducedMotion: 'reduce' })),
      environment_fingerprint: hash(browser.version()),
    };
  }
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/editor') {
      if (access === 'offline') return route.abort('connectionrefused');
      if (access === 'signed-out') return route.fulfill({ contentType: 'text/html', body: '<script>addEventListener("load", () => location.replace("/login"))</script>' });
      if (access === 'forbidden') return route.fulfill({ status: 403, contentType: 'text/html', body: '<main><h1>Access denied</h1></main>' });
    }
    if (url.pathname === '/api/invoices') {
      const fixture = url.searchParams.get('fixture') || 'typical';
      const dataset = url.searchParams.get('layout') === 'wide' && fixture === 'boundary' ? 'wide' : fixture;
      return route.fulfill({ json: { items: data.invoices[dataset] } });
    }
    if (!['/editor', '/preview/editor', '/invoices', '/catalog', '/purchase-requests', '/groups', '/form', '/search', '/login'].includes(url.pathname)) return route.abort();
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body: html });
  });
  let startedAt;
  function open(path) {
    startedAt = new Date();
    return page.goto(origin + path, { waitUntil: 'domcontentloaded' });
  }
  const captures = [], reviews = [], checks = [], fidelity = [];
  async function capture({ target, fixture = target.fixtures[0].id, state, actual, critique, measurements = {}, tag = '', screenshotBytes }) {
    const screen = await page.locator('h1').innerText();
    const main = page.locator('main');
    const bounds = await main.boundingBox();
    const persona = await main.getAttribute('data-persona');
    const name = [target.id, fixture, build, tag].filter(Boolean).join('-');
    const evidence_ref = name + '.json';
    assert.ok(!captures.some(entry => entry.evidence_ref === evidence_ref), 'Each observation needs distinct evidence: ' + name);
    const url = new URL(page.url());
    const browserCapture = {
      ...current(), source: 'real-browser', redactions_applied: true, evidence_ref, target_id: target.id,
      fixture_id: target.fixtures.some(f => f.kind === 'static') ? fixture : url.searchParams.get('fixture'),
      screen, route: url.pathname, device: 'desktop', state, content_width_css_px: bounds.width,
      ...(persona ? { persona } : {}),
      observations: Object.entries(actual).map(([id, observed]) => ({ id, observed })),
    };
    const screenshot = name + '.png';
    const pixels = screenshotBytes ?? await page.screenshot({ fullPage: true });
    await writeFile(join(output, screenshot), pixels);
    const proof = JSON.stringify({
      browserCapture, target, build, viewport, measurements, screenshot,
      started_at: startedAt.toISOString(), finished_at: new Date().toISOString(),
    }, null, 2) + '\n';
    await writeFile(join(output, evidence_ref), proof);
    const evidence_hash = hash(proof);
    captures.push({ ...browserCapture, evidence_hash, screenshot, screenshot_hash: hash(pixels) });
    const record = {
      ...current(), target_id: target.id, fixture_id: fixture, kind: 'running-app', screen,
      route: url.pathname, device: 'desktop', state, content_width_css_px: bounds.width,
      ...(persona ? { persona } : {}), redactions_applied: true, evidence_ref, evidence_hash, critique,
      observations: structuredClone(browserCapture.observations),
    };
    reviews.push(record);
    return record;
  }
  function check(id, targets, reviews, expected, note) {
    const result = evaluateUiSelfReview({
      planned: [], scope: { impact: 'substantial', reason: 'The requested screen or rendering of its task changed.', targets },
      reviews, current: { ...current(), ui_captures: captures },
    });
    const actual = result.status;
    assert.equal(actual, expected, `${id}: ${JSON.stringify(result)}`);
    assert.equal(result.ready, expected === 'PASS', id);
    checks.push({ id, expected, actual, evidence: reviews.map(record => record.evidence_ref), blockers: result.blockers, samples: result.samples, note });
    return result;
  }
  function checkFidelity(id, handoff, record, sourceKnown, expected, blocker) {
    const result = evaluateUiHandoffEvidence({
      handoff, comparisons: [record], current: {
        ...current(), ui_handoff_sources: sourceKnown ? { [handoff.source_ref]: handoff.source_hash } : {},
      },
    });
    assert.equal(result.ready, expected, id);
    assert.equal(result.blockers[0]?.code, blocker, id);
    fidelity.push({ id, ready: result.ready, blockers: result.blockers, evidence: record.evidence_ref });
  }
  const harness = { page, open, deploy, capture, check, data, hash, checkFidelity, setAccess(value) { access = value; } };
  if (mode === '--control-focus') {
    await searchFocus(harness);
  } else {
    await editorAndAccess(harness);
    await invoicesAndStates(harness);
    await catalogAndSpacing(harness);
    await groupsAndForm(harness);
  }
  await writeFile(join(output, 'browser-captures.json'), JSON.stringify(captures, null, 2) + '\n');
  const report = {
    scope: 'Routed synthetic HTML in Chromium, public UI evidence evaluators, desktop',
    browser: browser.version(), viewport, invocation: ['node', 'authoring/evals/ui-self-review/browser.mjs', ...process.argv.slice(2)],
    field_contract: { source: modelSource, limits, rejected_name_length: overLimit.name.length },
    captures: captures.length, reviews, checks, fidelity,
  };
  await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({
    browser: report.browser, captures: report.captures, checks: checks.length,
    statuses: Object.fromEntries(['PASS', 'FAIL', 'UNVERIFIED'].map(status => [status, checks.filter(c => c.actual === status).length])),
    fidelity_checks: fidelity.length,
  }, null, 2));
} finally {
  await browser.close();
}
