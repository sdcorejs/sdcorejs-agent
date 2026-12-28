import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const root = new URL('../../', import.meta.url);
const product = 'skills/tracks/product/sdcorejs-product.md';
const read = file => readFileSync(new URL(file, root), 'utf8');

test('task and refresh requests reach their first operation from the route table in every installation', () => {
  for (const [entryPath, refsRoot] of [
    [product, '_refs/'],
    ['.claude/skills/sdcorejs-product/SKILL.md', '.claude/_refs/'],
    ['plugin/skills/sdcorejs-product/SKILL.md', 'plugin/_refs/'],
    ['codex/skills/sdcorejs-product/SKILL.md', 'codex/skills/_refs/'],
  ]) {
    const entry = read(entryPath);
    for (const [mode, expectedFile, expectedHeading] of [
      ['Task-breakdown', 'product/task-breakdown.md', '### G0 · Project'],
      ['Refresh', 'product/ticket-intake.md', '## Refresh and conflicts'],
    ]) {
      const row = entry.split('\n').find(line => line.startsWith('| ' + mode + ' |'));
      const target = row?.match(/`([^`#]+)#([^`]+)`/u);
      assert.ok(target, entryPath + ' must link the first ' + mode + ' operation');
      const [, file, heading] = target;
      const guide = new URL(file, entryPath === product ? root : new URL(entryPath, root));
      assert.equal(guide.href, new URL(refsRoot + expectedFile, root).href);
      assert.equal(heading, expectedHeading.replace(/^#+ /u, ''));
      assert.ok(readFileSync(guide, 'utf8').split('\n').includes(expectedHeading));
    }
    assert.ok(entry.includes('contains the `_refs` directory'), 'the directory name must survive mirror generation');
  }
});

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
  const implementationRoute = routes.split('\n').find(line => line.includes('app executor'));
  assert.match(implementationRoute ?? '', /implementation/iu);
  assert.match(implementationRoute ?? '', /Product[^\n]+requested traceability/iu,
    'mixed implementation and traceability requests must name both owners');
});

test('the Product entry defers full templates, feature migration and the Delivery contract to their own modes', () => {
  const entry = read(product);
  assert.ok(Buffer.byteLength(entry) < 7000, 'G0 should not load feature templates or migration instructions');
  for (const [file, heading] of [
    ['_refs/product/full-seed.md', '## Ledger Template'],
    ['_refs/product/feature-sources.md', '## Legacy Layout Compatibility'],
    ['_refs/product/ticket-delivery.md', 'verifyTicketUpdateReadback'],
    ['_refs/product/traceability-report.md', '## Audit Rules'],
  ]) {
    assert.ok(entry.includes(file), file);
    assert.ok(read(file).includes(heading), heading);
  }
  assert.doesNotMatch(entry, /^artifact_kind: product-ledger$/mu);
  assert.doesNotMatch(read('_refs/product/ticket-intake.md'), /authorization:\s*\{\s*source:/u);
});

test('readers can identify Product, the owner of a document and the task-specific CLI example at first use', () => {
  const entry = read(product);
  const catalog = entry.match(/^description: (.+)$/mu)[1];
  assert.ok(Buffer.byteLength(catalog) <= 270, 'keep the catalog lookup short');
  for (const signal of ['Jira', 'GitHub', 'tasks', 'assignees', 'Documentation']) assert.ok(catalog.includes(signal));
  const lines = entry.split('\n');
  assert.match(lines.find(line => line.includes('`artifact_context`')), /paths.*(written|changed)|(?:written|changed).*paths/iu);
  assert.match(lines.find(line => line.includes('semantic owner')), /repository.*responsible|responsible.*repository/iu);
  const command = entry.indexOf('check.mjs project -');
  const context = entry.slice(entry.indexOf('## Task-breakdown mode'), command);
  assert.match(context, /^### .*project\.md/mu, 'scanning headings must identify the example as project-specific');
});

test('only the opt-in QC or final report opens the v2 example and connection policy', () => {
  for (const refs of ['_refs/', '.claude/_refs/', 'plugin/_refs/', 'codex/skills/_refs/']) {
    const common = read(refs + 'product/ticket-delivery.md');
    const pointer = common.match(/\[([^\]]+)\]\((ticket-delivery-qc\.md)\)/u);
    assert.ok(pointer, refs + ' must link the optional purpose guide');
    assert.match(pointer[1], /QC/);
    assert.doesNotMatch(common, /route_query: \['tab'\]/);
    const guide = read(refs + 'product/' + pointer[2]);
    for (const term of ['qc-handoff', 'final-acceptance', 'link_policy', 'source_snapshot', 'pending']) {
      assert.ok(guide.includes(term), term);
    }
  }
});

test('ticket completion routes from Test to Product and reconciles both file and comment receipts', () => {
  for (const base of ['', '.claude/skills/', 'codex/skills/', 'plugin/skills/']) {
    const testing = read(base ? base + 'sdcorejs-test/SKILL.md' : 'skills/tracks/test/sdcorejs-test.md');
    const delivery = read(base ? base + 'sdcorejs-product/SKILL.md' : product);
    assert.match(testing, /completeTicketWork[\s\S]{0,440}Product/);
    assert.match(delivery, /finishTicketHandoff[\s\S]{0,640}each attachment[\s\S]{0,140}digest/i);
    assert.match(delivery, /edited comment[\s\S]{0,180}only missing/i);
    assert.match(delivery, /final read[\s\S]{0,140}all files and the comment/i);
  }
});
