import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { detectInstalledPackage } from '../../../_refs/angular/core-docs-fetch.mjs';
import { evaluateUiSelfReview } from '../../../_refs/shared/validation-map.mjs';
import { buildConsumers, digest } from './core-app.mjs';
import { measureSpacing } from './core-spacing.mjs';

const [dependencyPath, outputPath] = process.argv.slice(2);
const { SDCOREJS_PLAYWRIGHT_MODULE: modulePath, SDCOREJS_CHROMIUM_PATH: executablePath } = process.env;
assert.ok(dependencyPath && outputPath && modulePath && executablePath, 'Supply the isolated dependency directory, output directory and Playwright/Chromium paths.');
const deps = resolve(dependencyPath), output = resolve(outputPath);
const stage = await mkdtemp(join(tmpdir(), 'sdcorejs-core-consumers-'));
const origin = 'https://core.fixture.test';
const viewport = { width: 920, height: 640 };
const angularVersion = JSON.parse(await readFile(join(deps, 'node_modules/@angular/core/package.json'))).version;
assert.equal(angularVersion, '20.3.27');
let browser;
try {
  await mkdir(output, { recursive: true });
  await symlink(join(deps, 'node_modules'), join(stage, 'node_modules'), 'junction');
  const apps = await buildConsumers(deps, stage);
  const { chromium } = await import(pathToFileURL(resolve(modulePath)));
  browser = await chromium.launch({ executablePath, args: ['--no-sandbox'], headless: true });
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  let profile, implementation, build, density;
  const lockBytes = await readFile(join(deps, 'package-lock.json'));
  const currentLock = JSON.parse(lockBytes);
  const results = { angular: angularVersion, browser: browser.version(), viewport, origin, dependencyLock: digest(lockBytes), profiles: {}, interactions: [], spacing: [], reviews: [] };
  for (const [key, app] of Object.entries(apps)) {
    const installed = app.installed && { ...app.installed, npmIntegrity: currentLock.packages['node_modules/' + app.installed.name].integrity };
    results.profiles[key] = { installed, sources: app.sources, bundle: digest(app.js), css: digest(app.css) };
  }
  await context.route('**/*', async route => {
    const { origin: requestOrigin, pathname } = new URL(route.request().url());
    if (requestOrigin !== origin) return route.abort();
    const app = apps[profile];
    if (pathname === '/app.js') return route.fulfill({ contentType: 'text/javascript', body: Buffer.from(app.js) });
    if (pathname === '/screen.css') return route.fulfill({ contentType: 'text/css', body: app.css });
    if (app.fontRoot && /^\/(roboto|material-icons|material-symbols)\/[\w-]+\.woff2$/.test(pathname)) {
      return route.fulfill({ contentType: 'font/woff2', body: await readFile(join(app.fontRoot, pathname)) });
    }
    if (!['/catalog', '/purchase-requests'].includes(pathname)) return route.abort();
    return route.fulfill({ contentType: 'text/html', body: `<!doctype html><html lang="en" data-implementation="${implementation}" data-build="${build}" data-density="${density}"><head><meta charset="utf-8"><link rel="stylesheet" href="/screen.css"></head><body><fixture-app></fixture-app><script src="/app.js"></script></body></html>` });
  });
  async function open(route = '/catalog') {
    if (route === '/purchase-requests') {
      await page.getByRole('link', { name: 'Purchase requests' }).click();
      await page.waitForURL(origin + route);
    } else {
      await page.goto(origin + route, { waitUntil: 'commit' });
    }
    await page.getByRole('heading', { name: route === '/catalog' ? 'Dispatch order' : 'Purchase requests' }).waitFor();
    await page.evaluate(() => document.fonts.ready);
  }
  function audit(id, check, scope, outcome, critique, sourceRef, evidenceRef) {
    const app = results.profiles[profile];
    const facts = { associated_HEAD_or_diff: app ? digest(JSON.stringify([app.sources, app.bundle, app.css])) : 'lock-only-control',
      ...(check === 'css-scope' ? {} : { stack_profile: { plain: 'plain-angular', legacy: 'legacy-core-ui-angular' }[profile] ?? 'core-ui-angular' }),
      config_fingerprint: digest(JSON.stringify({ profile, implementation, build, density })),
      environment_fingerprint: digest(JSON.stringify({ browser: browser.version(), angularVersion, viewport })) };
    const reviews = check ? [{ ...facts, kind: 'source-review', check_id: check, outcome, critique,
      source_ref: sourceRef, evidence_ref: evidenceRef, redactions_applied: true }] : [];
    const result = evaluateUiSelfReview({ scope: { impact: 'minor', reason: scope, targets: [], source_checks: check ? [check] : [] }, current: facts, reviews });
    const expected = { pass: 'PASS', 'required-fix': 'FAIL', unverified: 'UNVERIFIED', na: 'NOT_APPLICABLE' }[outcome];
    assert.equal(result.status, expected, `${id}: ${JSON.stringify(result)}`);
    results.reviews.push({ id, ...reviews[0], status: result.status, blockers: result.blockers.map(b => b.code) });
  }
  for (const [key, type] of [['current', 'duplicate'], ['current', 'wrapped'], ['legacy', 'wrapped'], ['plain', 'local']]) {
    profile = key; implementation = type; build = 'repaired'; density = 'normal';
    await open();
    const name = `${key}-${type}`;
    const field = page.getByRole('combobox');
    await field.getByText('North dock', { exact: true }).waitFor();
    const closedControl = key === 'plain' ? field : page.locator('.dock-picker');
    const painted = await closedControl.screenshot({ path: join(output, `${name}-control.png`) });
    const runtime = await page.locator('dispatch-action').evaluate(element => {
      // Angular DevTools reads the application's real provider and component instances.
      const approval = window.ng.getComponent(element).approval;
      const sdk = approval.confirmation, injector = window.ng.getInjector(element);
      const host = document.querySelector('shipping-dock sd-select');
      return { component: host ? window.ng.getComponent(host).constructor.name : null,
        provider: approval.constructor.name, resolvedProvider: injector.get(approval.constructor) === approval,
        sdkInstance: sdk ? injector.get(sdk.constructor) === sdk : false, providedIn: sdk?.constructor.ɵprov.providedIn ?? null,
        multiSelectConfirmation: sdk ? typeof sdk.withSelect === 'function' : null };
    });
    assert.equal(runtime.resolvedProvider, true);
    assert.equal(Boolean(runtime.component), type === 'wrapped');
    assert.equal(runtime.sdkInstance, type === 'wrapped');
    if (runtime.sdkInstance) assert.equal(runtime.providedIn, 'root');
    await field.click();
    await page.getByRole('option', { name: 'South dock' }).click();
    await field.getByText('South dock', { exact: true }).waitFor();
    const action = page.getByRole('button', { name: 'Request dispatch' });
    const history = page.locator('dispatch-action output');
    const dialog = page.getByRole('dialog');
    const ledger = {};
    for (const answer of ['Cancel', 'Dispatch']) {
      await action.click();
      await dialog.getByText('Dispatch this sample order?').waitFor();
      const renderer = type === 'wrapped' ? 'sd-dialog-confirm' : 'local-dispatch-prompt';
      assert.equal(await dialog.locator(renderer).count(), 1);
      if (answer === 'Cancel') await dialog.screenshot({ path: join(output, `${name}-dialog.png`) });
      await dialog.getByRole('button', { name: answer, exact: true }).click();
      await page.getByText(answer === 'Cancel' ? 'Cancelled' : 'Dispatched', { exact: true }).waitFor();
      assert.equal(await history.innerText(), answer === 'Cancel' ? 'No dispatches' : 'south');
      ledger[answer] = await page.locator('dispatch-action').evaluate(node => window.ng.getComponent(node).shipment.history());
      assert.deepEqual(ledger[answer], answer === 'Cancel' ? [] : ['south']);
    }
    const evidence = { profile, implementation, runtime, controlScreenshot: `${name}-control.png`, dialogScreenshot: `${name}-dialog.png`, painted: digest(painted),
      selection: await field.innerText(), cancel: ledger.Cancel, accept: ledger.Dispatch };
    if (type === 'wrapped') {
      await page.getByRole('button', { name: 'Allocate docks' }).click();
      const renderer = key === 'current' ? 'sd-dialog-confirm' : 'batch-prompt';
      await dialog.locator(`${renderer} sd-select`).waitFor();
      assert.equal(runtime.multiSelectConfirmation, key === 'current');
      await dialog.getByRole('combobox').click();
      await page.getByRole('option', { name: 'North dock' }).click();
      await page.getByRole('option', { name: 'South dock' }).click();
      await page.keyboard.press('Escape');
      await dialog.getByRole('button', { name: 'Allocate', exact: true }).click();
      await page.locator('allocate-docks output').getByText('north, south', { exact: true }).waitFor();
      evidence.batch = { renderer, allocation: await page.locator('allocate-docks output').innerText() };
    }
    results.interactions.push(evidence);
    const receipt = `${name}.json`;
    await writeFile(join(output, receipt), JSON.stringify(evidence, null, 2) + '\n');
    const installed = apps[key].installed;
    if (!installed) {
      audit('T23-plain', null, 'Angular Material supplies the project picker and dialog.', 'na');
      continue;
    }
    const where = type === 'wrapped' ? 'consumer.ts' : 'local.ts';
    const control = `${installed.name}@${installed.version}/forms/select`;
    const service = `${installed.name}@${installed.version}/services/confirm`;
    audit(`T21-${name}`, 'core-reuse', 'Review the dock selector in the changed child.', runtime.component ? 'pass' : 'required-fix',
      runtime.component ? 'ShippingDock imports SdSelect and binds its selected dock ID to Shipment.' : 'LocalDock enumerates Angular Material options and maps their values itself. SdSelect on the same installed release produced the same selected shipping dock.', `${where}#${runtime.component ? 'ShippingDock' : 'LocalDock'}; ${control}`, receipt);
    audit(`T22-${name}`, 'core-reuse', 'Review the service providing dispatch confirmation.', runtime.sdkInstance ? 'pass' : 'required-fix',
      runtime.sdkInstance ? 'DispatchAction receives DispatchConfirmation, which injects the root SdConfirmService. The real dialog cancelled without a dispatch and accepted exactly one.' : 'LocalDispatchConfirmation opens MatDialog and LocalPrompt for the same binary decision as the released service. Both performed the same cancellation and acceptance.', `${where}#${runtime.provider}; ${service}`, receipt);
    if (evidence.batch) audit(`T23-${key}`, 'core-reuse', 'Allocate several docks inside one confirmation.', 'pass',
      runtime.multiSelectConfirmation ? 'SdConfirmService.withSelect accepted both dock IDs in the Core dialog.' : '19.0.56 provides confirm, input and single-choice radio options. It has no withSelect method. BatchPrompt composes the installed multi-select with MatDialog and returns both selected IDs.', `batch.ts#AllocateDocks; ${service}`, receipt);
  }
  assert.equal(results.interactions[0].painted, results.interactions[1].painted, 'The current duplicate and wrapper must paint identical closed controls');
  // Outside the connected workspace, this consumer has its own genuine lock entry but neither exports nor usage/docs.
  const lockEntry = currentLock.packages['node_modules/@sdcorejs/angular'];
  const isolated = await mkdtemp(join(tmpdir(), 'sdcorejs-core-lock-only-'));
  try {
    const declaration = { dependencies: { '@sdcorejs/angular': lockEntry.version } };
    await writeFile(join(isolated, 'package.json'), JSON.stringify(declaration));
    await writeFile(join(isolated, 'package-lock.json'), JSON.stringify({ lockfileVersion: 3, packages: { '': declaration, 'node_modules/@sdcorejs/angular': lockEntry } }));
    const locked = detectInstalledPackage(isolated, { exact: true });
    assert.equal(locked.version, lockEntry.version);
    assert.throws(() => createRequire(join(isolated, 'package.json')).resolve('@sdcorejs/angular/services/confirm'), { code: 'MODULE_NOT_FOUND' });
    profile = 'unresolved';
    const absent = { locked, exportResolved: false, registry: 'withheld for this control', usage: false };
    await writeFile(join(output, 'lock-only.json'), JSON.stringify(absent, null, 2) + '\n');
    audit('T23-unverified', 'core-reuse', 'The manifest identifies Core but its API needs evidence.', 'unverified',
      'The lock identifies this release. The service export cannot resolve and this isolated consumer has no documentation or call site to inspect.', 'package-lock.json; @sdcorejs/angular/services/confirm', 'lock-only.json');
  } finally { await rm(isolated, { recursive: true, force: true }); }
  profile = 'current';
  for (const variant of ['drift', 'repaired', 'compact', 'theme']) {
    build = variant === 'compact' ? 'repaired' : variant;
    implementation = variant === 'drift' ? 'duplicate' : 'wrapped';
    density = variant === 'compact' ? 'compact' : 'normal';
    for (const route of ['/catalog', '/purchase-requests']) {
      await open(route);
      const measurement = await measureSpacing(page, route, variant, output);
      results.spacing.push(measurement);
      audit(`T25-${variant}-${route.slice(1)}`, 'css-scope', 'Scope the catalog panel rule and preserve the purchase request shell.', measurement.globalCatalogStyle ? 'required-fix' : 'pass',
        `${route} has a ${measurement.inset}px inset and ${measurement.panelBorder}px panel border. ${measurement.panelSource}`, 'screen.css and consumer.ts#CatalogPage', measurement.evidence);
      if (route === '/catalog') {
        audit(`T24-${variant}`, 'css-scope', 'Review the component stylesheet and active utilities.', measurement.duplicateUtility ? 'required-fix' : 'pass',
          measurement.duplicateUtility ? 'The matched .duplicate-toolbar supplies display:flex and gap:8px. Switching that element to installed d-flex gap-8 kept both computed values.' : 'The active display and gap utilities cover the action row. The scoped grid keeps a flexible wrapping description next to the controls for that product.', 'order-lines.ts#OrderLines; assets/scss/core/utilities', measurement.evidence);
      }
    }
  }
  assert.deepEqual(errors, [], 'Angular reported browser errors');
  await writeFile(join(output, 'report.json'), JSON.stringify(results, null, 2) + '\n');
  console.log(JSON.stringify({ angular: angularVersion, browser: browser.version(), controls: results.interactions.length,
    layoutCaptures: results.spacing.length, sourceVerdicts: results.reviews.length, core: [apps.current.installed.version, apps.legacy.installed.version] }));
} finally {
  if (browser) await browser.close();
  await rm(stage, { recursive: true, force: true });
}
