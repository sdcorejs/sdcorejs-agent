import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';
import { bundle, serve } from './browser.mjs';

let browser, assets;
before(async () => {
  assets = await bundle({ portal: true });
  browser = await chromium.launch({ executablePath: process.env.CHROME_BIN, headless: true });
});
after(async () => browser?.close());

async function fixture(t) {
  const server = await serve(assets);
  t.after(() => server.close());
  const context = await browser.newContext();
  t.after(() => context.close());
  context.setDefaultTimeout(7000);
  const page = await context.newPage();
  const api = { reads: 0, writes: 0, queries: [], name: 'Invoice 42', saveStatus: 200, readStatus: 200 };
  await context.route(url => url.pathname === '/api/invoices' || url.pathname.startsWith('/api/invoices/'), async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'GET' && url.pathname === '/api/invoices') {
      api.queries.push(url.searchParams.get('status'));
      return route.fulfill({ json: [{ id: '42', name: api.name }] });
    }
    assert.equal(url.pathname, '/api/invoices/42');
    if (request.method() === 'GET') {
      api.reads++;
      return route.fulfill({ status: api.readStatus, json: { id: '42', name: api.name } });
    }
    assert.equal(request.method(), 'PUT');
    api.writes++;
    if (api.waitForSave) await api.waitForSave;
    if (api.saveStatus === 200) api.name = request.postDataJSON().name;
    return route.fulfill({ status: api.saveStatus, json: { id: '42', name: api.name } });
  });
  return { url: server.url, context, page, api };
}

const list = '/billing/invoices';
const edit = list + '/42/edit';
const remoteChunk = '**/billing-*.js';

test('a published editor URL survives direct entry and browser reload through the shell', async t => {
  const { page, api, url } = await fixture(t);
  await page.goto(url + edit);
  await page.getByRole('heading', { name: 'Edit invoice' }).waitFor();
  assert.equal(await page.getByLabel('Name').inputValue(), 'Invoice 42');
  assert.equal(api.reads, 1);
  await page.reload();
  await page.getByRole('heading', { name: 'Edit invoice' }).waitFor();
  assert.equal(page.url(), url + edit);
  assert.equal(await page.getByLabel('Name').inputValue(), 'Invoice 42');
  assert.equal(api.reads, 2);
  assert.deepEqual(api.queries, []);
});

test('the shell still offers Home when the remote JavaScript cannot load', async t => {
  const { page, api, url } = await fixture(t);
  let attempts = 0;
  await page.route(remoteChunk, route => { attempts++; return route.abort('failed'); });
  await page.goto(url + edit);
  await page.getByRole('heading', { name: 'Billing unavailable' }).waitFor();
  assert.equal(attempts, 1);
  assert.equal(api.reads, 0);
  await page.getByRole('link', { name: 'Home' }).click();
  await page.getByRole('heading', { name: 'Portal home' }).waitFor();
});

test('shell recovery can retry the same public URL after the remote is restored', async t => {
  const { page, api, url } = await fixture(t);
  await page.route(remoteChunk, route => route.abort('failed'));
  await page.goto(url + edit);
  await page.getByRole('button', { name: 'Retry billing' }).waitFor();
  await page.unroute(remoteChunk);
  await page.getByRole('button', { name: 'Retry billing' }).click();
  await page.getByRole('heading', { name: 'Edit invoice' }).waitFor();
  assert.equal(page.url(), url + edit);
  assert.equal(api.reads, 1);
});

test('a loaded remote handles the missing entity independently of bundle recovery', async t => {
  const { page, api, url } = await fixture(t);
  api.readStatus = 404;
  await page.goto(url + edit);
  await page.getByRole('heading', { name: 'Invoice missing' }).waitFor();
  assert.equal(page.url(), url + '/billing/missing');
  assert.equal(api.reads, 1);
});

for (const key of ['moduleAccess', 'editAccess']) {
  test(key + ' denial precedes any entity read', async t => {
    const { page, api, url } = await fixture(t);
    const chunks = [];
    page.on('request', request => {
      if (/\/billing-[^/]+\.js$/u.test(request.url())) chunks.push(request.url());
    });
    await page.addInitScript(key => sessionStorage.setItem(key, 'denied'), key);
    await page.goto(url + edit);
    await page.getByRole('heading', { name: 'Access denied' }).waitFor();
    assert.equal(api.reads, 0);
    assert.equal(chunks.length, key === 'moduleAccess' ? 0 : 1);
  });
}

test('a retained list reloads its current filter once, after the editor save succeeds', async t => {
  const { page, api, url } = await fixture(t);
  await page.goto(url + list);
  await page.getByRole('link', { name: 'Invoice 42' }).waitFor();
  await Promise.all([
    page.waitForResponse(response => response.url().endsWith('/api/invoices?status=open')),
    page.getByLabel('Status').selectOption('open'),
  ]);
  await page.getByRole('link', { name: 'Invoice 42' }).click();
  const save = page.getByRole('button', { name: 'Save' });
  await page.getByLabel('Name').fill('');
  await page.getByRole('button', { name: 'Save', disabled: true }).waitFor();
  assert.equal(api.writes, 0);
  await page.getByLabel('Name').fill('Edited invoice');
  api.saveStatus = 500;
  await save.click();
  await page.getByText('Save failed', { exact: true }).waitFor();
  assert.deepEqual(api.queries, ['all', 'open']);
  assert.equal(await page.getByLabel('Name').inputValue(), 'Edited invoice');

  api.saveStatus = 200;
  const gate = Promise.withResolvers();
  api.waitForSave = gate.promise;
  try {
    await Promise.all([page.waitForRequest(req => req.method() === 'PUT'), save.click()]);
    assert.deepEqual(api.queries, ['all', 'open']);
  } finally {
    gate.resolve();
  }
  await page.getByText('Saved', { exact: true }).waitFor();
  await page.getByRole('link', { name: 'List tab' }).click();
  await page.getByRole('link', { name: 'Edited invoice' }).waitFor();
  assert.equal(await page.getByLabel('Status').inputValue(), 'open');
  assert.deepEqual(api.queries, ['all', 'open', 'open']);
  assert.equal(api.writes, 2);
  assert.equal(api.reads, 1);
});

test('independent browser tabs fetch current data without sharing an in-memory save event', async t => {
  const { page: listTab, context, api, url } = await fixture(t);
  await listTab.goto(url + list);
  await listTab.getByRole('link', { name: 'Invoice 42' }).waitFor();
  const editor = await context.newPage();
  await editor.goto(url + edit);
  await editor.getByLabel('Name').fill('Saved elsewhere');
  await editor.getByRole('button', { name: 'Save' }).click();
  await editor.getByText('Saved', { exact: true }).waitFor();
  assert.equal(await listTab.getByRole('link', { name: 'Invoice 42' }).count(), 1);
  assert.deepEqual(api.queries, ['all']);
  await listTab.reload();
  await listTab.getByRole('link', { name: 'Saved elsewhere' }).waitFor();
  assert.deepEqual(api.queries, ['all', 'all']);
});

test('an opted-in browser tab refetches after save only within the same session and tenant', async t => {
  const { page: listTab, context, api, url } = await fixture(t);
  const editor = await context.newPage();
  const otherTenant = await context.newPage();
  const otherSession = await context.newPage();
  const scopes = [
    [listTab, 'session1/tenant1'], [editor, 'session1/tenant1'],
    [otherTenant, 'session1/tenant2'], [otherSession, 'session2/tenant1'],
  ];
  for (const [page, scope] of scopes) {
    await page.addInitScript(value => sessionStorage.setItem('invoiceEventScope', value), scope);
  }
  for (const page of [listTab, otherTenant, otherSession]) {
    await page.goto(url + list);
    await page.getByRole('link', { name: 'Invoice 42' }).waitFor();
  }
  await editor.goto(url + edit);
  await editor.getByLabel('Name').fill('Updated in a separate tab');
  await editor.getByRole('button', { name: 'Save' }).click();
  await editor.getByText('Saved', { exact: true }).waitFor();
  await listTab.getByRole('link', { name: 'Updated in a separate tab' }).waitFor();
  for (const isolated of [otherTenant, otherSession]) {
    assert.equal(await isolated.getByRole('link', { name: 'Invoice 42' }).count(), 1);
  }
  assert.deepEqual(api.queries, ['all', 'all', 'all', 'all']);
  assert.equal(api.reads, 1);
});
