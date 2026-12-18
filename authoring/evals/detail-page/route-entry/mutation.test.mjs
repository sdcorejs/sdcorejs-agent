import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

test('moving the HTTP read from canActivate into a resolver fails both ID routes', () => {
  const script = fileURLToPath(new URL('./verify.mjs', import.meta.url));
  const run = spawnSync(process.execPath, ['--test-reporter=tap', script, '--resolver-control'], {
    encoding: 'utf8', env: { ...process.env, NODE_TEST_CONTEXT: undefined },
  });
  const report = run.stdout + run.stderr;
  assert.equal(run.status, 1, report);
  assert.match(report, /Strict Angular AOT build passed/);
  assert.match(report, /not ok \d+ - direct DETAIL/);
  assert.match(report, /not ok \d+ - direct UPDATE/);
  assert.equal(report.split('canActivate passed while read pending').length - 1, 2, report);
  assert.match(report, /^ok \d+ - LIST performs no detail read/m);
  assert.match(report, /^ok \d+ - CREATE performs no detail read/m);
  assert.match(report, /# tests 4\b/);
  assert.match(report, /# fail 2\b/);
});
