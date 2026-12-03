import assert from 'node:assert/strict';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { parse } from 'yaml';
import { dispatchPrompt, loadSkillPack } from './support/skill-pack-runner.mjs';
import { projectTestFixture } from './support/test-track-forward-harness.mjs';

const repo = new URL('../../', import.meta.url);
const entry = new URL('skills/tracks/test/sdcorejs-test.md', repo);
const shared = '_refs/shared/';
const baseRefs = ['test-command-discovery.md', 'test-environment-guard.md', 'test-context.md'];
const localUnit = {
  action: 'run-only', level: 'unit', standalone: true, environment: 'local',
  ownerRepositoryId: 'example/pricing', associatedHeadOrDiff: 'diff:pricing-42',
};
const unitManifest = {
  scripts: { test: 'node --test price.test.cjs', 'test:e2e': 'playwright test' },
  dependencies: { '@angular/core': '^20', '@sdcorejs/angular': '^20' },
  devDependencies: { '@playwright/test': '^1' },
};

async function fixture(t, files = {}) {
  const root = await mkdtemp(join(tmpdir(), 'sdcorejs-test-routing-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const [name, contents] of Object.entries(files)) {
    const target = join(root, name);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, typeof contents === 'string' ? contents : JSON.stringify(contents));
  }
  return root;
}

test('standalone unit preflight uses its actual command source and cwd with only three reference reads', async t => {
  const root = await fixture(t, {
    'frontend/package.json': unitManifest, 'frontend/pnpm-lock.yaml': 'lockfileVersion: 9\n',
    'e2e/config/personas.json': '{unrelated catalog',
  });
  const { test_context: context, test_status: status, test_evidence: evidence } =
    await projectTestFixture(root, localUnit);
  assert.deepEqual(context.runner.refs_loaded.toSorted(), baseRefs.map(file => shared + file).toSorted());
  assert.equal(context.classification.evidence_scope, 'local-run');
  assert.equal(context.scope.owner_repository_id, localUnit.ownerRepositoryId);
  assert.equal(context.scope.execution_host_repository_id, localUnit.ownerRepositoryId);
  assert.equal(context.change.associated_HEAD_or_diff, localUnit.associatedHeadOrDiff);
  assert.deepEqual(context.runner.command_sources, ['package.json#scripts.test']);
  assert.deepEqual(context.execution.commands_planned, ['pnpm run test']);
  assert.equal(context.execution.working_directory, join(root, 'frontend'));
  assert.equal(context.change.source_plan, null);
  assert.ok(!Object.hasOwn(context, 'validation_map'));
  assert.ok(!Object.hasOwn(evidence, 'convergence_evidence_refs'));
  assert.equal(context.redaction_applied, true);
  assert.equal(evidence.redactions_applied, true);
  assert.equal(status.execution, 'not-run');
  assert.deepEqual(evidence.runs, []);
});

test('an unreadable required guard holds the existing command', async t => {
  const root = await fixture(t, {
    'package.json': { scripts: { test: 'node --test price.test.cjs' } }, 'package-lock.json': {},
    [shared + 'test-environment-guard.md']: 'Untrusted project copy',
    ['sdcorejs-test/' + shared + 'test-environment-guard.md']: 'Wrong skill-relative copy',
  });
  const packRoot = await fixture(t);
  await mkdir(join(packRoot, shared), { recursive: true });
  for (const name of baseRefs.filter(file => file !== 'test-environment-guard.md')) {
    await copyFile(new URL(shared + name, repo), join(packRoot, shared, name));
  }
  const { test_context: context, test_status: status } = await projectTestFixture(root, localUnit, { packRoot });
  assert.equal(status.executability, 'blocked');
  assert.ok(status.blockers.includes('missing-test-reference:' + shared + 'test-environment-guard.md'));
  assert.deepEqual(context.runner.refs_loaded, [shared + 'test-command-discovery.md']);
  assert.deepEqual(context.execution.commands_skipped, ['npm test']);
  assert.deepEqual(context.execution.commands_run, []);
});

test('pasted output uses the supplied observation without opening the repository or planning a rerun', async t => {
  const root = await fixture(t, { 'package.json': '{do not open this project' });
  const { test_context: context, test_status: status, test_evidence: evidence } = await projectTestFixture(root, {
    action: 'failing-output-triage', sanitizedOutput: 'rounds totals: expected 12, received 11',
  });
  assert.deepEqual(context.runner.refs_loaded, []);
  assert.deepEqual(context.execution.commands_planned, []);
  assert.deepEqual(context.execution.commands_run, []);
  assert.equal(status.execution, 'not-run');
  assert.equal(status.evidence, 'absent');
  assert.deepEqual(evidence.runs, []);
});

test('reference selection follows the level, authentication and fixture effects', async t => {
  const root = await fixture(t, { 'package.json': unitManifest, 'pnpm-lock.yaml': 'lockfileVersion: 9\n' });
  for (const [level, ref] of [['unit', 'test-unit.md'], ['component', 'test-integration.md'], ['integration', 'test-integration.md'], ['browser-e2e', 'test-e2e.md']]) {
    const browser = level === 'browser-e2e';
    const { test_context: context } = await projectTestFixture(root, {
      action: 'write-and-run', level, environment: 'local', authRequired: browser, stateChanging: browser,
    });
    const reads = context.runner.refs_loaded;
    assert.deepEqual(reads.filter(file => file.startsWith('_refs/angular/')), ['_refs/angular/' + ref]);
    for (const optional of ['test-auth-personas.md', 'test-data-lifecycle.md', 'test-playwright.md']) {
      assert.equal(reads.includes(shared + optional), browser, level + ' ' + optional);
    }
  }
});

test('governed runs and unsafe effects cannot acquire standalone unit evidence scope', async t => {
  const root = await fixture(t, { 'package.json': unitManifest, 'pnpm-lock.yaml': 'lockfileVersion: 9\n' });
  for (const override of [
    { governed: true }, { planContext: {} }, { planContext: { validation_map: [{}] } },
    { externalEffects: ['real-email'] }, { externalEffects: ['real-payment'], sandboxedEffects: ['real-payment'] },
    { stateChanging: true }, { environment: 'unknown' }, { environment: 'unknown', stateChanging: true },
    { environment: 'prod', stateChanging: true, explicitProductionSmoke: true },
  ]) {
    const { test_context: context, test_status: status, test_evidence: evidence } =
      await projectTestFixture(root, { ...localUnit, ...override });
    assert.notEqual(context.classification.evidence_scope, 'local-run');
    assert.equal(status.executability, 'blocked');
    assert.deepEqual(context.execution.commands_run, []);
    assert.deepEqual(evidence.runs, []);
  }
});

test('an uninspected script lifecycle hook holds the single-unit command', async t => {
  const root = await fixture(t, {
    'package.json': { scripts: { test: 'node --test', pretest: 'node prepare-fixtures.cjs' } },
    'package-lock.json': {}, 'prepare-fixtures.cjs': 'throw Error("requires review");',
  });
  const { test_context: context, test_status: status } = await projectTestFixture(root, localUnit);
  assert.equal(status.executability, 'blocked');
  assert.ok(status.blockers.includes('unverified-script-hook:pretest'));
  assert.deepEqual(context.execution.commands_skipped, ['npm test']);
  assert.notEqual(context.classification.evidence_scope, 'local-run');
});

test('the selected Test entry distinguishes planning, current coverage and unexecuted manual cases', async t => {
  const skill = await readFile(entry, 'utf8');
  const pack = await loadSkillPack(repo);
  const root = await fixture(t, { 'package.json': unitManifest, 'pnpm-lock.yaml': 'lockfileVersion: 9\n' });
  // Action routing starts after skill selection. These bilingual inputs exercise explicit dispatch.
  const examples = [
    ['test-plan-readonly', /what should|plan/i, 'What should we test before changing checkout?', 'Lập kế hoạch test cho checkout trước khi viết code.'],
    ['coverage-audit', /already|covered|gaps/i, 'Which tests cover checkout and where are the gaps?', 'Tìm khoảng trống test coverage cho checkout.'],
    ['uat-cases', /tester|checklist|acceptance/i, 'Write UAT test cases for checkout.', 'Viết UAT test cases cho bước thanh toán.'],
  ];
  for (const [action, example, english, vietnamese] of examples) {
    const row = skill.split('\n').find(line => line.startsWith('| `' + action + '` |'));
    assert.ok(row, action);
    const cells = row.split('|').slice(1, -1).map(cell => cell.trim());
    assert.equal(cells.length, 3, action + ' has an example and a boundary');
    assert.match(cells[1], example);
    for (const prompt of [english, vietnamese]) {
      assert.equal(dispatchPrompt(pack, 'sdcorejs-test ' + prompt)?.name, 'sdcorejs-test', prompt);
    }
    const result = await projectTestFixture(root, { action, level: 'unit' });
    const execution = result.test_context.execution;
    assert.deepEqual(execution.commands_planned, action === 'test-plan-readonly' ? ['pnpm run test'] : []);
    assert.deepEqual(execution.commands_run, []);
    assert.deepEqual(result.test_evidence.runs, []);
    assert.equal(result.test_status.execution, 'not-run');
    assert.equal(result.test_status.result, 'unknown');
  }
});

test('installed Test identifies its publisher across all generated layouts', async () => {
  const manifest = JSON.parse(await readFile(new URL('plugin/.claude-plugin/plugin.json', repo), 'utf8'));
  const author = `${manifest.author.name} <${manifest.author.email}>`;
  for (const root of ['plugin/skills/', '.claude/skills/', 'codex/skills/']) {
    const installed = await readFile(new URL(`${root}sdcorejs-test/SKILL.md`, repo), 'utf8');
    const frontmatter = parse(installed.split('---')[1]);
    assert.equal(frontmatter.metadata?.author, author, root);
  }
});


test('discovery alone can route pasted logs when the caller prohibits shell commands', async () => {
  for (const location of ['plugin/skills/', '.claude/skills/', 'codex/skills/']) {
    const installed = await readFile(new URL(`${location}sdcorejs-test/SKILL.md`, repo), 'utf8');
    const { description } = parse(installed.split('---')[1]);
    assert.match(description, /pasted.{0,15}log/iu);
    assert.match(description, /chat.{0,100}shell.{0,55}(skill|guide)/iu);
  }
});
