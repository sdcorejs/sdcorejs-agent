import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
const read = (path) => readFile(new URL('../../' + path, import.meta.url), 'utf8');

test('Ship selects convergence prose and invokes the checker for the requested mode', async () => {
  for (const [path, operation] of [
    ['_refs/orchestration/tail/verify-before-done.md', 'convergence'],
    ['_refs/orchestration/tail/branch-ready.md', 'convergence-handoff'],
  ]) {
    const [ship, tail] = await Promise.all([read('skills/shared/workflow/ship.md'), read(path)]);
    assert.match(ship, /_refs\/shared\/convergence-contract\.md/u);
    assert.doesNotMatch(ship + tail, /read[^.\n]*convergence-contract\.mjs/iu);
    assert.ok(tail.includes('check.mjs ' + operation + ' --input'));
  }
});

test('the lifecycle and communication entry points route specialized rules', async () => {
  for (const [entry, routed] of [
    ['_refs/shared/artifact-lifecycle.md', [
      ['artifact-closure.md', 'Stage only an explicit validated path list'],
      ['ticket-artifact-lifecycle.md', 'Available attachments require actual local'],
    ]],
    ['_refs/harness/communication-economy.md', [
      ['communication-handoff.md', 'reference, delta'],
      ['communication-ui-evidence.md', 'runUiReviewLoop'],
      ['implementation-completion.md', 'verify-ui --current'],
    ]],
  ]) {
    const base = await read(entry);
    for (const [detail, rule] of routed) {
      assert.ok(base.includes(detail), detail);
      const file = entry.slice(0, entry.lastIndexOf('/') + 1) + detail;
      assert.ok((await read(file)).includes(rule), rule);
      assert.ok(!base.includes(rule), detail + ' should be loaded by mode');
    }
  }
});

test('Angular selects routed-list, drawer, and full-page templates independently', async () => {
  const root = '_refs/angular/templates/';
  const common = await read(root + 'entity-skeleton.md');
  const packs = [
    ['entity-routed-list.md', '### list.component.ts\n'],
    ['entity-drawer.md', '### routes.ts (Side-drawer variant'],
    ['entity-full-page.md', '### detail.component.ts (AdaptiveSplitDetail variant)'],
  ];
  for (const [name, section] of packs) {
    assert.ok(common.includes(name), name);
    assert.ok(!common.includes(section), name);
    const code = await read(root + name);
    assert.ok(code.includes(section));
    for (const [other, otherSection] of packs) {
      if (other !== name) assert.ok(!code.includes(otherSection), other);
    }
  }
  for (const field of ['### [entity].model.ts', '### [entity].service.ts']) assert.ok(common.includes(field));
});
