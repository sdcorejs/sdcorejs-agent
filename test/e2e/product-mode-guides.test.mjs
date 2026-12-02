import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../../', import.meta.url);
const product = 'skills/tracks/product/sdcorejs-product.md';
const read = file => readFileSync(new URL(file, root), 'utf8');

test('the Product entry maps requested deliverables, including non-Product outcomes, before loading a mode', () => {
  const entry = read(product);
  const routes = entry.slice(entry.indexOf('## When to Use'), entry.indexOf('## Ticket intake'));
  for (const [label, example, outcome] of [
    ['Intake', /new ticket/iu, /snapshot/iu],
    ['Refresh', /saved snapshot/iu, /delta/iu],
    ['Delivery', /evidence comment/iu, /readback/iu],
    ['Seed', /first PRD/iu, /ledger/iu],
    ['Update', /existing PRD/iu, /mapping/iu],
    ['Audit', /AC.*current/iu, /gap/iu],
    ['Task-breakdown', /child tasks/iu, /role/iu],
    ['Documentation', /existing TASKID/iu, /write-requirement/u],
    ['Q&A', /summari[sz]e/iu, /chat/iu],
  ]) {
    const row = routes.split('\n').find(line => line.startsWith('| ' + label + ' |'));
    assert.ok(row, label);
    assert.match(row, example);
    assert.match(row, outcome);
  }
  assert.match(routes, /refresh.*then.*split[^\n]+Refresh[^\n]+Task-breakdown\/G0/iu);
  assert.match(routes, /ask[^\n]+which output/iu);
});
