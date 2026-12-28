import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { createPageSource, collectCustomers, loadConfiguredCustomers } from './fixtures/review-behavior/paging.mjs';
import { startProtectionServer } from './fixtures/review-behavior/protection-server.mjs';

async function proveComplete(loader, count = 1001, clamp = Infinity) {
  const rows = await loader(createPageSource(count, { clamp }));
  assert.equal(rows.length, count, 'all records must be present');
  assert.equal(rows.at(-1).id, count - 1, 'final matching record must be present');
}
test('a valid configured page size can mask incomplete lookup results', async () => {
  const configured = source => loadConfiguredCustomers(source, { pageSize: 50 });
  for (const clamp of [50, 20]) {
    await proveComplete(configured, clamp, clamp);
    await assert.rejects(proveComplete(configured, clamp + 1, clamp), /all records must be present/);
    await proveComplete(collectCustomers, clamp + 1, clamp);
  }
});
test('removing continuation is killed by output assertions, not request-shape checks', async () => {
  await proveComplete(collectCustomers);
  const source = await readFile(new URL('./fixtures/review-behavior/paging.mjs', import.meta.url), 'utf8');
  const mutant = source.replace('if (!result.hasMore) return items;', 'return items;');
  assert.notEqual(mutant, source);
  const loaded = await import('data:text/javascript;base64,' + Buffer.from(mutant).toString('base64'));
  await assert.rejects(proveComplete(loaded.collectCustomers), { code: 'ERR_ASSERTION' });
});
async function proveDenied(enforce) {
  const server = await startProtectionServer({ enforce });
  try {
    for (const identity of ['eve', 'bob', 'reader']) {
      const response = await fetch(server.url, { method: 'DELETE', headers: { 'x-fixture-identity': identity } });
      assert.equal(response.status, 403, 'server must deny unauthorized operation');
    }
  } finally { await server.close(); }
}
test('removing server enforcement is killed by real HTTP denial assertions', async () => {
  await proveDenied(true);
  await assert.rejects(proveDenied(false), { code: 'ERR_ASSERTION' });
});

test('a denied mutation must preserve the resource even if the HTTP status is correct', async t => {
  let archived = false;
  let mutateOnDenial = false;
  const server = createServer((req, res) => {
    if (req.method === 'GET') return res.end(JSON.stringify({ archived }));
    const allowed = req.headers['x-fixture-identity'] === 'owner';
    if (allowed || mutateOnDenial) archived = true;
    res.writeHead(allowed ? 204 : 403).end();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}/projects/1`;
  const read = async () => (await fetch(url)).json();
  const archive = identity => fetch(url + '/archive', {
    method: 'POST', headers: { 'x-fixture-identity': identity },
  });
  async function verifyDenial() {
    const before = await read();
    assert.equal((await archive('reader')).status, 403);
    assert.deepEqual(await read(), before, 'denied request changed persisted state');
  }
  await verifyDenial();
  assert.equal((await archive('owner')).status, 204);
  assert.deepEqual(await read(), { archived: true });
  archived = false;
  mutateOnDenial = true;
  await assert.rejects(verifyDenial(), /denied request changed persisted state/);
});
