import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createCliAdapter, detectCliAdapter } from './support/cli-adapters.mjs';
import { validateDispatchContext } from '../../_refs/orchestration/parallel-protocol.mjs';
import { evaluateRepairContract } from '../../_refs/orchestration/repair-contract.mjs';
import { validateDecisionCoverage } from '../../_refs/shared/decision-coverage.mjs';
import { validateArchitectureContext } from '../../_refs/shared/architecture-contract.mjs';
import { validateValidationMap } from '../../_refs/shared/validation-map.mjs';
import { createAiAgentExecutionContext } from '../../_refs/ai-agent/execution-identity.mjs';
import { resolveNextjsExecution } from '../../_refs/nextjs/execution-contract.mjs';
import { validationFixture } from '../../authoring/evals/run-deterministic.mjs';

test('phase 2: Codex and Claude adapters can smoke an available CLI without invoking an LLM', async () => {
  const tempDir = await mkdtemp(path.join(tmpdir(), 'sdcorejs-agent-cli-'));
  const commandExt = process.platform === 'win32' ? '.cmd' : '';

  try {
    await writeFile(
      path.join(tempDir, `codex${commandExt}`),
      process.platform === 'win32'
        ? '@echo off\r\necho codex 1.2.3\r\n'
        : '#!/usr/bin/env sh\necho "codex 1.2.3"\n',
      { mode: 0o755 }
    );
    await writeFile(
      path.join(tempDir, `claude${commandExt}`),
      process.platform === 'win32'
        ? '@echo off\r\necho claude 4.5.6\r\n'
        : '#!/usr/bin/env sh\necho "claude 4.5.6"\n',
      { mode: 0o755 }
    );

    const env = { ...process.env, PATH: `${tempDir}${path.delimiter}${process.env.PATH ?? ''}` };
    const codex = await detectCliAdapter('codex', { env });
    const claude = await detectCliAdapter('claude', { env });

    assert.equal(codex.available, true);
    assert.match(codex.versionOutput, /codex 1\.2\.3/);
    assert.equal(claude.available, true);
    assert.match(claude.versionOutput, /claude 4\.5\.6/);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
});

test('phase 2: adapter exposes a deterministic prompt contract for real CLI execution gates', () => {
  const adapter = createCliAdapter('codex');

  assert.deepEqual(adapter.buildPromptSmoke('what skills do you have?'), {
    cli: 'codex',
    mode: 'prompt-smoke',
    prompt: 'what skills do you have?',
    requiresHumanReview: true
  });
});

function cli(args, input) {
  return spawnSync(process.execPath, ['_refs/harness/check.mjs', ...args], { input, encoding: 'utf8' });
}

const { row, coverage } = validationFixture();
const parallel = { schema_version: 2, contract: { source: 'read-only-request', request_hash: 'a', scope_hash: 'b', write_policy: 'deny' }, units: [] };
const site = { project_profile: 'nextjs-build-website', execution_profile: 'developer',
  explicit_profile_approval: true, website_profile: 'basic', scope: 'site',
  site: { repository_id: 'example/site' }, execution_host_repository_id: 'example/site', requested_features: ['pages'] };

test('validator CLI preserves direct results and exit status over stdin', () => {
  for (const [name, input, expected, status] of [
    ['parallel-protocol', parallel, validateDispatchContext(parallel), 0],
    ['parallel-protocol', {}, validateDispatchContext({}), 1],
    ['repair-contract', {}, evaluateRepairContract({}), 1],
    ['decision-coverage', { decision_coverage: coverage, stage: 'spec' }, validateDecisionCoverage(coverage, { stage: 'spec' }), 0],
    ['architecture-contract', {}, validateArchitectureContext(undefined), 1],
    ['validation-map', { validation_map: [row], decision_coverage: coverage }, validateValidationMap([row], { decision_coverage: coverage }), 0],
    ['nextjs-execution', site, resolveNextjsExecution(site), 0],
    ['nextjs-execution', {}, resolveNextjsExecution({}), 1],
  ]) {
    const result = cli([name, '--input', '-'], JSON.stringify(input));
    assert.equal(result.status, status, name + result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), JSON.parse(JSON.stringify(expected)), name);
  }
  const failed = cli(['execution-identity', '--input', '-'], '{}');
  assert.equal(failed.status, 1);
  assert.throws(() => createAiAgentExecutionContext({}), (error) => JSON.parse(failed.stdout).error === error.message);
});

test('validator CLI accepts JSON files and rejects invalid input and unknown operations', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'sdcorejs-check-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'request with space.json');
  await writeFile(file, JSON.stringify(site));
  assert.deepEqual(JSON.parse(cli(['nextjs-execution', '--input', file]).stdout), resolveNextjsExecution(site));
  for (const [args, input] of [
    [['nextjs-execution', '--input', '-'], '{'],
    [['nextjs-execution', '--input', path.join(dir, 'missing.json')], ''],
    [['nextjs-execution', '--input'], ''],
    [['nextjs-execution', '--input', '-', '--extra'], '{}'],
    ...['../shared/review-contract.mjs', 'constructor', 'runUnitWithPolicy'].map((name) => [[name, '--input', '-'], '{}']),
  ]) {
    const result = cli(args, input);
    assert.equal(result.status, 2, String(args));
    assert.match(result.stderr, /\S/u);
    assert.equal(result.stdout, '');
  }
});

test('help names each operation and gives its JSON input shape', () => {
  const names = ['parallel-protocol', 'repair-contract', 'decision-coverage', 'architecture-contract',
    'validation-map', 'execution-identity', 'nextjs-execution'];
  const help = cli(['--help']);
  assert.equal(help.status, 0);
  for (const name of names) {
    assert.ok(help.stdout.includes(name));
    const operation = cli([name, '--help']);
    assert.equal(operation.status, 0);
    assert.match(operation.stdout, /--input/u);
    assert.match(operation.stdout, /\{.+\}/u);
    assert.ok(operation.stdout.includes(name));
  }
});

test('Ship runs the same convergence and handoff checks as the direct APIs', async () => {
  const { convergenceFixture } = await import('../../authoring/evals/run-deterministic.mjs');
  const { evaluateConvergence, evaluateConvergenceHandoff } = await import('../../_refs/shared/convergence-contract.mjs');
  const inputs = [convergenceFixture(), {}];
  for (const input of inputs) {
    const expected = evaluateConvergence(input);
    const result = cli(['convergence', '--input', '-'], JSON.stringify(input));
    assert.equal(result.status, expected.status === 'CONVERGED' && expected.fresh ? 0 : 1);
    assert.deepEqual(JSON.parse(result.stdout), expected);
  }
  const handoff = cli(['convergence-handoff', '--input', '-'], '{}');
  assert.equal(handoff.status, 1);
  assert.deepEqual(JSON.parse(handoff.stdout), evaluateConvergenceHandoff({}));
});

test('a fresh convergence receipt passes branch-ready and a stale checkout fails', async () => {
  const { convergenceFixture } = await import('../../authoring/evals/run-deterministic.mjs');
  const { createConvergenceReceiptArtifact, evaluateConvergence } = await import('../../_refs/shared/convergence-contract.mjs');
  const input = convergenceFixture();
  const result = evaluateConvergence(input);
  const emitted = cli(['convergence-receipt', '--input', '-'], JSON.stringify(input));
  assert.equal(emitted.status, 0, emitted.stderr);
  const receipt = JSON.parse(emitted.stdout);
  assert.deepEqual(receipt, createConvergenceReceiptArtifact(input));
  const current = { ...result.source_identity, mode: input.mode, change_ref: input.change_ref };
  const check = () => cli(['convergence-handoff', '--input', '-'], JSON.stringify({ result, receipt, current }));
  assert.equal(check().status, 0);
  current.revision = 'd'.repeat(40);
  assert.equal(check().status, 1);
  assert.equal(cli(['convergence-receipt', '--input', '-'], '{}').status, 1);
});
