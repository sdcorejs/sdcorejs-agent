import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runNpm } from '../../../scripts/release.mjs';
import { validationFixture } from '../run-deterministic.mjs';

// The original API-only validation row names an npm script in packages/orders.
// Exercise that command against the existing loopback authorization fixture.
const probe = [
  "import assert from 'node:assert/strict';",
  "import { startProtectionServer } from './protection-server.mjs';",
  "assert.equal(process.argv[2], 'orders-viewer-denied');",
  'const server = await startProtectionServer();',
  'try {',
  "  const response = await fetch(new URL('/orders/1', server.url), { headers: { 'x-fixture-identity': 'bob' } });",
  '  assert.equal(response.status, 403);',
  '  const body = await response.json();',
  "  assert.deepEqual(body, { error: 'denied' });",
  "  console.log(JSON.stringify({ method: 'GET', route: '/orders/1', role: 'viewer', status: response.status, body }));",
  '} finally { await server.close(); }',
].join('\n');
const hash = bytes => 'sha256:v1:' + createHash('sha256').update(bytes).digest('hex');

export async function legacyBackendControl(baseline, candidate) {
  const { row, coverage, evidence } = validationFixture();
  assert.deepEqual(row.levels, ['api-e2e']);
  assert.equal(row.planned_command, 'npm run test:api -- orders-viewer-denied');
  const workspace = await mkdtemp(join(tmpdir(), 'sdcorejs-legacy-viewer-'));
  const cwd = join(workspace, row.cwd);
  const server = await readFile(new URL('../../../test/e2e/fixtures/review-behavior/protection-server.mjs', import.meta.url), 'utf8');
  const pkg = JSON.stringify({ private: true, scripts: { 'test:api': 'node probe.mjs' } });
  let started, finished, output;
  try {
    await mkdir(cwd, { recursive: true });
    await Promise.all([writeFile(join(cwd, 'probe.mjs'), probe), writeFile(join(cwd, 'protection-server.mjs'), server), writeFile(join(cwd, 'package.json'), pkg)]);
    started = new Date();
    output = runNpm(['run', 'test:api', '--', 'orders-viewer-denied'], cwd);
    finished = new Date();
  } finally {
    await rm(workspace, { recursive: true, force: true });
  }
  const observed = JSON.parse(output.trim().split('\n').at(-1));
  assert.equal(observed.status, 403);
  const source = hash(probe + '\n' + server);
  const current = { associated_HEAD_or_diff: 'diff:' + source, config_fingerprint: hash(pkg), environment_fingerprint: hash(JSON.stringify(process.versions)) };
  evidence.associated_HEAD_or_diff = current.associated_HEAD_or_diff;
  Object.assign(evidence.runs[0], current, {
    runner: 'Node HTTP via npm', environment_id: 'isolated-loopback', source_fingerprint: source.split(':').at(-1),
    actual_command: row.planned_command, output_digest: hash(output), started_at: started.toISOString(), finished_at: finished.toISOString(), duration: 'PT' + ((finished - started) / 1000) + 'S',
  });
  evidence.cases[0].test_ref = 'authoring/evals/ui-self-review/browser-legacy-backend.mjs#legacyBackendControl';
  const input = { validation_map: [row], coverage_matrix: baseline.projectCoverageMatrix([row]), test_evidence: evidence, current, decision_coverage: coverage };
  const old = baseline.evaluateValidationEvidence(structuredClone(input));
  const updated = candidate.evaluateValidationEvidence(structuredClone(input));
  assert.equal(old.result, 'PASS', JSON.stringify(old.blockers));
  assert.equal(updated.result, 'PASS', JSON.stringify(updated.blockers));
  assert.equal(Object.hasOwn(updated, 'ui_self_review'), false);
  return {
    case_id: row.case_ids[0], immutable_row_hash: hash(JSON.stringify(row)), command: row.planned_command, cwd: row.cwd,
    observed, baseline_result: old.result, candidate_result: updated.result, ui_evidence_required: false,
  };
}
