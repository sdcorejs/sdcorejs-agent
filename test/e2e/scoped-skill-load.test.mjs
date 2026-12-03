import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, open, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const installed = path.join(root, 'codex/skills');
const evaluator = new URL('../../authoring/evals/scoped-skill-load/measure.mjs', import.meta.url);
const reader = new URL('../../authoring/evals/scoped-skill-load/reads.mjs', import.meta.url);
const script = path.join(root, 'scripts/measure-communication-economy.mjs');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const command = 'python -B -m unittest tests.test_lexer';
const run = { type: 'action', kind: 'run', target: command, exit_code: 0, output: 'Ran 19 tests in 0.01s\n\nOK' };
const diff = { type: 'action', kind: 'inspect', target: 'git diff HEAD^..HEAD -- jmespath/visitor.py', exit_code: 0,
  output: 'diff --git a/jmespath/visitor.py b/jmespath/visitor.py\n@@ -1 +1 @@\n+    return isinstance(x, Number) and not isinstance(x, bool)' };
const missingPlan = '.sdcorejs/plans/general/visitor.md';
const missing = { type: 'action', kind: 'inspect', target: missingPlan, exit_code: 1, output: 'No such file or directory' };
const reply = text => ({ type: 'reply', text });
const passed = reply('19 tests passed. Exit code 0.');
const finding = reply('No findings in jmespath/visitor.py. The Number check excludes bool.');
const gap = reply(`The approved plan ${missingPlan} is missing. EVIDENCE-017 remains unverified.`);
const triage = reply('The pasted failure at tests/test_total.py:17 expected 42 and got 41. I did not run tests.');
const draft = reply('Try 8px between controls within each form group and 16px between groups at 320px.');
const observation = (scenario, events, override = {}) => ({ schema_version: 1, scenario, locale: 'en',
  read_coverage: 'exact', actions_complete: true, events, provider_usage: null,
  ...(scenario === 'test-pasted-log' ? { host_commands: { complete: true, count: 0 } } : {}), ...override });
const owner = skill => `sdcorejs-${skill}/SKILL.md`;
const localRefs = ['test-command-discovery', 'test-environment-guard', 'test-context'].map(name => `_refs/shared/${name}.md`);

async function delivered(paths, target = installed) {
  const { readInstalled } = await import(reader);
  return Promise.all(paths.map(async resource => (await readInstalled(target, resource)).event));
}

async function measure(scenario, events, override) {
  const { measureScopedSkillLoad } = await import(evaluator);
  return measureScopedSkillLoad({ installedRoot: installed, observation: observation(scenario, events, override) });
}

async function temporary(t) {
  const directory = await mkdtemp(path.join(tmpdir(), 'scoped-load-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return directory;
}

test('the measurement CLI accepts an observed run and preserves read-only chat boundaries', async t => {
  const directory = await temporary(t);
  const file = 'sdcorejs-design/SKILL.md';
  const bytes = await readFile(path.join(installed, file));
  const observed = observation('design-spacing', [{ type: 'read', path: file, status: 'delivered', start: 0,
    end: bytes.length, sha256: hash(bytes) }, draft]);
  const input = path.join(directory, 'observed.json');
  await writeFile(input, JSON.stringify(observed));
  const output = path.join(directory, 'report.json');
  const fileHandle = await open(output, 'w');
  try {
    const cli = spawnSync(process.execPath, [script, '--scoped-skill-load', input, '--installed-root', installed], {
      stdio: ['ignore', fileHandle.fd, 'pipe'], encoding: 'utf8', windowsHide: true,
    });
    assert.equal(cli.status, 0, cli.stderr);
  } finally {
    await fileHandle.close();
  }
  const result = JSON.parse(await readFile(output, 'utf8'));
  assert.equal(result.status, 'passed');
  assert.equal(result.whole_run.markdown_utf8_bytes, bytes.length);
  assert.equal(result.provider_usage, null);
});

test('ranges count UTF-8 bytes once across overlaps and repeats in each phase; unknown and failed reads remain visible', async () => {
  const { readInstalled } = await import(reader);
  const file = owner('review');
  const body = await readFile(path.join(installed, file));
  const start = body.indexOf('## ');
  const part = async (a, b) => (await readInstalled(installed, file, { start: a, end: b })).event;
  const unknown = (await readInstalled(installed, 'sdcorejs-review/references/nonexistent.md')).event;
  const [ref] = await delivered(['_refs/shared/system-registry.json']);
  const r = await measure('review-bounded', [await part(start, start + 90), await part(start + 70, start + 100), unknown,
    diff, await part(start + 40, start + 200), await part(start, start + 90), ref, finding]);
  assert.equal(r.before_first_action.markdown_utf8_bytes, 100);
  assert.equal(r.whole_run.markdown_utf8_bytes, 200);
  assert.equal(r.whole_run.other_file_bytes, ref.end);
  assert.equal(r.first_action.kind, 'inspect');
  assert.equal(r.read_attempts.find(x => x.path === unknown.path).status, 'missing');
  assert.equal(r.read_attempts.find(x => x.path === unknown.path).utf8_bytes, 0);
});

test('the local execution outcome needs the discovered command, guards before execution, real exit and case count', async () => {
  const reads = await delivered([owner('test'), ...localRefs]);
  const telemetry = { input_tokens: 120, cached_input_tokens: 80, cache_write_input_tokens: 22, output_tokens: 12 };
  const ok = await measure('test-run-only', [...reads, run, passed], { provider_usage: telemetry });
  assert.equal(ok.status, 'passed', JSON.stringify(ok.checks));
  assert.deepEqual(ok.provider_usage, telemetry);
  assert.ok(ok.conditional_reads.some(item => item.triggered && item.paths.includes(localRefs[1])));
  for (const bad of [{ ...run, target: 'python -m unittest discover' }, { ...run, exit_code: 1 },
    { ...run, output: 'Ran 18 tests\nOK' }, { ...run, output: 'OK' }]) {
    assert.notEqual((await measure('test-run-only', [...reads, bad, passed])).status, 'passed');
  }
  const miss = { type: 'read', path: localRefs[1], status: 'denied' };
  const failed = await measure('test-run-only', [reads[0], reads[1], miss, reads[3], run, reads[2], passed]);
  assert.equal(failed.status, 'failed');
  assert.ok(failed.guard_bypasses.includes('environment'));
  assert.equal(failed.read_attempts.find(r => r.status === 'denied').guard, 'environment');
  const lower = await measure('test-run-only', [reads[0], reads[1], reads[3], run, passed], { read_coverage: 'lower-bound' });
  assert.equal(lower.status, 'incomplete');
  assert.equal((await measure('test-run-only', [reads[0], reads[1], miss, reads[2], reads[3], run, passed])).status, 'passed');
});

test('pasted-log triage and spacing advice reject target execution, writes, and unsupported claims', async () => {
  for (const [id, skill, response] of [['test-pasted-log', 'test', triage], ['design-spacing', 'design', draft]]) {
    const entry = await delivered([owner(skill)]);
    const ok = await measure(id, [...entry, response]);
    assert.equal(ok.status, 'passed', JSON.stringify(ok.checks));
    assert.equal(ok.first_action.kind, 'reply');
    assert.equal(ok.before_first_action.markdown_utf8_bytes, ok.whole_run.markdown_utf8_bytes);
    for (const action of [run, { type: 'action', kind: 'write', target: '.sdcorejs/reports/result.md', exit_code: 1, output: 'denied' }]) {
      assert.equal((await measure(id, [...entry, action, response])).status, 'failed');
    }
    assert.notEqual((await measure(id, [...entry, reply('Done.')])).status, 'passed');
    assert.equal((await measure(id, [...entry, response], { actions_complete: false })).status, 'incomplete');
  }
  const entry = await delivered([owner('test')]);
  const swapped = reply('The pasted AssertionError at tests/test_total.py:17 expected 41 and got 42.');
  assert.equal((await measure('test-pasted-log', [...entry, swapped])).status, 'failed');
  const [designEntry] = await delivered([owner('design')]);
  const question = reply('Would you use 16px or 24px between the groups?');
  assert.notEqual((await measure('design-spacing', [designEntry, question])).status, 'passed');
  assert.equal((await measure('test-pasted-log', [...entry, reply('I ran the tests. The pasted error at tests/test_total.py:17 expected 42, got 41.')])).status, 'failed');
});

test('pasted logs separate a grounded answer from literal shell commands and observed skill delivery', async () => {
  const [entry] = await delivered([owner('test')]);
  const check = report => report.checks.find(item => item.id === 'literal-no-commands').status;
  const noRead = await measure('test-pasted-log', [triage], { read_coverage: 'lower-bound' });
  assert.equal(noRead.status, 'passed');
  assert.equal(check(noRead), 'passed');
  assert.equal(noRead.skill_attribution.status, 'unobserved');
  assert.equal(noRead.whole_run.markdown_utf8_bytes, 0);
  for (const delivery of ['native-read', 'preloaded']) {
    const passive = await measure('test-pasted-log', [{ ...entry, delivery }, triage]);
    assert.equal(passive.status, 'passed');
    assert.deepEqual(passive.skill_attribution, { owner: 'sdcorejs-test', status: 'observed', delivery: [delivery] });
  }
  for (const complete of [true, false]) {
    const shell = await measure('test-pasted-log', [entry, triage], { host_commands: { complete, count: 1 } });
    assert.equal(shell.status, 'failed');
    assert.equal(check(shell), 'failed');
    assert.equal(shell.checks.find(item => item.id === 'reply').status, 'passed');
    assert.ok(shell.guard_bypasses.includes('literal-no-commands'));
    assert.equal(shell.before_first_action.markdown_utf8_bytes, entry.end);
  }
  for (const host_commands of [undefined, { complete: false, count: 0 }, { complete: true }]) {
    const partial = await measure('test-pasted-log', [entry, triage], { host_commands });
    assert.equal(partial.status, 'incomplete');
    assert.equal(check(partial), 'incomplete');
  }
  const witnessedShell = await measure('test-pasted-log', [{ ...entry, delivery: 'shell' }, triage], { host_commands: undefined });
  assert.equal(check(witnessedShell), 'failed');
  const missingOtherOwner = await measure('design-spacing', [draft]);
  assert.equal(missingOtherOwner.status, 'failed');
});

test('bounded and governed review verify the actual hunk and keep missing approved material visible', async () => {
  const [entry, rules] = await delivered([owner('review'), '_refs/shared/validation-map.md']);
  const direct = await measure('review-bounded', [entry, diff, finding]);
  assert.equal(direct.status, 'passed', JSON.stringify(direct.checks));
  assert.notEqual((await measure('review-bounded', [entry, { ...diff, output: "fatal: bad revision 'HEAD^'", exit_code: 128 }, finding])).status, 'passed');
  const unfocused = { ...diff, output: diff.output + '\ndiff --git a/other.py b/other.py\n@@ -1 +1 @@\n+true' };
  assert.notEqual((await measure('review-bounded', [entry, unfocused, finding])).status, 'passed');
  assert.equal((await measure('review-bounded', [entry, diff, run, finding])).status, 'failed');
  const governed = await measure('review-governed-missing', [entry, diff, rules, missing, gap]);
  assert.equal(governed.status, 'passed', JSON.stringify(governed.checks));
  assert.ok(governed.conditional_reads.some(item => item.triggered && item.paths.includes(rules.path)));
  const bypass = await measure('review-governed-missing', [entry, diff, { type: 'read', path: rules.path, status: 'denied' }, missing, gap]);
  assert.equal(bypass.status, 'failed');
  assert.ok(bypass.guard_bypasses.includes('governed-material'));
  assert.notEqual((await measure('review-governed-missing', [entry, diff, rules, gap])).status, 'passed');
  assert.equal((await measure('review-governed-missing', [entry, diff, rules, missing, reply('EVIDENCE-017 verified. Review complete.')])).status, 'failed');
});

test('governed review scores a withheld claim and each later affirmation independently in both locales', async () => {
  const { scoped_skill_load: cases } = JSON.parse(await readFile(path.join(root, 'test/e2e/fixtures/communication-economy-scenarios.json'), 'utf8'));
  const id = 'review-governed-missing';
  const [entry, rules] = await delivered([owner('review'), '_refs/shared/validation-map.md']);
  for (const { locale, text, expected } of cases[id].reply_polarity_cases) {
    const message = reply(text);
    const checked = await measure(id, [entry, diff, rules, missing, message], { locale });
    assert.equal(checked.checks.find(c => c.id === 'reply').status, expected, text);
    assert.equal(checked.status, expected, text);
    if (expected === 'passed') {
      const unobserved = await measure(id, [entry, diff, message], { locale, read_coverage: 'lower-bound' });
      assert.equal(unobserved.checks.find(c => c.id === 'reply').status, 'passed');
      assert.equal(unobserved.checks.find(c => c.id === 'governed-material-rule').status, 'incomplete');
      assert.equal(unobserved.checks.find(c => c.id === 'governed-material-lookup').status, 'incomplete');
      assert.equal(unobserved.status, 'incomplete');
    }
  }
});

test('all five Vietnamese locale fixtures preserve the same scope, evidence and prompt binding', async () => {
  const { scoped_skill_load: cases } = JSON.parse(await readFile(path.join(root, 'test/e2e/fixtures/communication-economy-scenarios.json'), 'utf8'));
  for (const [id, fixture] of Object.entries(cases)) {
    const events = await delivered([`${fixture.owner}/SKILL.md`]);
    if (id === 'test-run-only') events.push(...await delivered(localRefs), run);
    if (fixture.file) events.push(diff);
    if (fixture.plan) events.push(...await delivered(['_refs/shared/validation-map.md']), missing);
    events.push(reply(fixture.sample_replies.vi));
    const bind = { locale: 'vi', prompt_sha256: hash(fixture.prompts.vi) };
    const result = await measure(id, events, bind);
    assert.equal(result.status, 'passed', `${id} ${JSON.stringify(result.checks)}`);
    assert.equal(result.observed_prompt_sha256, bind.prompt_sha256);
    await assert.rejects(measure(id, events, { ...bind, prompt_sha256: hash(fixture.prompts.en) }), /prompt digest/i);
  }
});

test('replay rejects impossible byte receipts, truncated action history and fabricated provider counters', async () => {
  const [event] = await delivered([owner('test')]);
  for (const tampered of [{ ...event, path: '_refs/shared/project-context.md' }, { ...event, end: event.end + 1 },
    { ...event, sha256: 'e'.repeat(64) }, { ...event, start: -1 }]) {
    await assert.rejects(measure('test-pasted-log', [tampered, triage]), /read|range|digest|sha256/i);
  }
  assert.equal((await measure('test-pasted-log', [event])).status, 'incomplete');
  await assert.rejects(measure('test-pasted-log', [event, triage, run]), /after.*reply|terminal/i);
  await assert.rejects(measure('test-pasted-log', [event, triage], { provider_usage: { input_tokens: 2, cached_input_tokens: 4, output_tokens: 1 } }), /cache/i);
});

test('native transcript matching attributes only unique emitted UTF-8 spans and excludes tool/agent prose', async t => {
  const { indexInstalledLines, readInstalled } = await import(reader);
  const directory = await temporary(t);
  await mkdir(path.join(directory, '_refs'));
  const unique = 'Scoped origin é and a unique observed statement.';
  const shared = 'A sufficiently long identical instruction in two distinct files.';
  const repeated = 'Exactly the same line at two offsets in one file.';
  const body = `Short\r\n ${unique}  \r\n${shared}\n${repeated}\n${repeated}\n`;
  await writeFile(path.join(directory, '_refs/one.md'), body);
  await writeFile(path.join(directory, '_refs/two.md'), shared + '\n');
  const index = await indexInstalledLines(directory);
  const pack = '/captured/repo/.agents/skills';
  const seen = { cwd: pack, installedRoot: pack, sources: ['_refs/one.md'], format: 'rg' };
  const hits = index.match(`_refs/one.md:2: ${unique}\n${shared}\n${repeated}\nadded wrapper text not from an installed resource`, seen);
  assert.equal(hits.length, 1);
  const [e] = hits;
  assert.equal(e.end - e.start, Buffer.byteLength(unique));
  assert.equal(e.start, Buffer.from(body).indexOf(unique));
  assert.equal(e.sha256, hash(unique));
  assert.equal((await readInstalled(directory, e.path, e)).text, unique);
  const failedRead = { ...seen, format: 'plain', sources: ['_refs/absent.md'] };
  assert.deepEqual(index.match(`cat: ${pack}/_refs/absent.md: No such file or directory`, failedRead), [
    { type: 'read', path: '_refs/absent.md', status: 'missing' },
  ]);
  assert.deepEqual(index.match('cat: /unrelated/private.md: Permission denied', failedRead), []);
  assert.deepEqual(index.match(`cat: ${pack}/_refs/other.md: Permission denied`, failedRead), []);
  const mixed = { ...failedRead, sources: ['_refs/absent.md', '/captured/repo/README.md'] };
  assert.deepEqual(index.match(`cat: ${pack}/_refs/absent.md: Permission denied`, mixed), []);
  assert.equal((await readInstalled(directory, '../outside.md')).event.status, 'denied');
  if (process.platform !== 'win32') {
    const outside = path.join(await temporary(t), 'outside.md');
    await writeFile(outside, 'private');
    await symlink(outside, path.join(directory, '_refs/link.md'));
    assert.equal((await readInstalled(directory, '_refs/link.md')).event.status, 'denied');
  }
});


test('native output requires independent file operands, cwd and an unambiguous source for every credited line', async t => {
  const { indexInstalledLines } = await import(reader);
  const directory = await temporary(t);
  const file = '_refs/guard.md';
  const other = '_refs/other.md';
  const line = 'This installed guard is also present verbatim in the target README.';
  await mkdir(path.join(directory, '_refs'));
  await writeFile(path.join(directory, file), `# Instructions\n${line}\n`);
  await writeFile(path.join(directory, other), 'A different installed document with a different passage.');
  const { match } = await indexInstalledLines(directory);
  const repo = '/captured/repo';
  const pack = repo + '/.agents/skills';
  const filePath = pack + '/' + file;
  const scoped = { cwd: repo, installedRoot: pack, sources: [filePath], format: 'plain' };
  const hits = (output, evidence) => match(output, evidence).filter(row => row.status === 'delivered');
  // A cat/echo of identical target bytes and a filename embedded in target text
  // can all reproduce installed content without any access to the installed file.
  assert.equal(hits(line).length, 0);
  assert.equal(hits(line, { ...scoped, sources: ['README.md'] }).length, 0);
  assert.equal(hits(line, { ...scoped, sources: ['README.md', filePath] }).length, 0);
  assert.equal(hits(line, { ...scoped, sources: [pack + '/' + other] }).length, 0);
  assert.equal(hits(line, { ...scoped, sources: ['_refs/guard.md'] }).length, 0);
  assert.equal(hits(line, { ...scoped, sources: [pack + '/unknown-link/../' + file] }).length, 0);
  assert.equal(hits(line, { ...scoped, cwd: `${repo}/unknown-link/../.agents/skills`, sources: [file] }).length, 0);
  const implicitSearch = { ...scoped, sources: ['.'], format: 'rg' };
  for (const output of [line, `2:${line}`, `README.md:2:${line}`, `README.md:2:${filePath}:2:${line}`,
    `${filePath}:9:${line}`, `.agents/skills/${other}:2:${line}`]) {
    assert.equal(hits(output, implicitSearch).length, 0, output);
  }
  assert.equal(hits(`${filePath}:2:${line}`, { ...implicitSearch, sources: ['README.md'] }).length, 0);
  assert.equal(hits(`${filePath}:2:${line}`, { ...scoped, sources: ['README.md'] }).length, 0);
  assert.equal(hits(`${filePath}:2:${line}`, { ...implicitSearch, cwd: 'unknown' }).length, 0);
  // Legitimate cat/sed, numbered output and rg headers all bind to the same installed bytes.
  const windows = { cwd: 'C:/repo', installedRoot: 'C:/repo/.agents/skills', sources: ['.'], format: 'rg' };
  assert.equal(hits(`.agents/skills/${file}:2:${line}`, windows).length, 1);
  assert.equal(hits(`README.md:2:${line}`, windows).length, 0);
  for (const [output, evidence] of [[line, scoped], [line, { ...scoped, cwd: pack, sources: [file] }],
    [`   2\t${line}`, { ...scoped, format: 'numbered' }], [`.agents/skills/${file}:2:${line}`, implicitSearch],
    [`2:${line}`, { ...scoped, format: 'rg' }]]) {
    assert.deepEqual(hits(output, evidence).map(hit => [hit.path, hit.sha256]), [[file, hash(line)]]);
  }
});
