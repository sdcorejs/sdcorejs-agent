import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { files } from './fixtures/adlc-draft.mjs';

const installed = resolve('codex/skills/_refs');
const workflow = join(installed, 'adlc/workflow.mjs');
const session = join(installed, 'shared/memory-session.mjs');
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
function checkout(t) {
  const dir = mkdtempSync(join(tmpdir(), 'adlc-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  git(dir, 'init', '-q');
  git(dir, 'remote', 'add', 'origin', 'https://example.invalid/tools/parcel.git');
  writeFileSync(join(dir, 'check.mjs'), 'export const zone = "UTC";\n');
  git(dir, 'add', 'check.mjs');
  git(dir, '-c', 'user.name=Owner', '-c', 'user.email=owner@example.invalid', 'commit', '-qm', 'base');
  return dir;
}
function run(cwd, file, args, input, expected = 0) {
  const child = spawnSync(process.execPath, [file, ...args], { cwd, encoding: 'utf8', input: JSON.stringify(input) });
  assert.equal(child.status, expected, child.stderr);
  return child.stdout;
}
const start = (cwd, ticket = 'FIX-1') => JSON.parse(run(cwd, workflow,
  ['start', 'parcel labels', ticket, '--file=check.mjs']));
function correction(entry) {
  const payload = entry.correction_template;
  Object.assign(payload.context, { worker_role: 'sequential-owner', deferred: false, memory_write_allowed: true,
    task_type: 'fix', task_id: 'FIX-1', worktree_id: 'tree-1', thread_id: 'thread-1' });
  Object.assign(payload.candidates[0], { source: 'user', name: 'Parcel checks', track: 'parcel', applies_to: 'parcel labels',
    team_shared: true, durable: true, description: 'Parcel checks use PARCEL_TZ=UTC.',
    reason: 'Local time changes fixture boundaries.', usage: 'Check the parcel clock before testing.',
    evidence: 'Team correction confirmed in FIX-1.' });
  return payload;
}

test('installed ADLC entry transfers a screened team correction to a new task, rechecks it and respects undo', t => {
  const cwd = checkout(t);
  mkdirSync(join(cwd, '.sdcorejs'));
  const initial = start(cwd);
  assert.equal(initial.authority, 'advisory');
  assert.equal(initial.correction_template.context.worker_role, null);
  assert.equal(initial.correction_template.context.memory_write_allowed, null);
  assert.equal(initial.correction_template.candidates[0].durable, null);
  assert.equal(git(cwd, 'status', '--porcelain'), '');
  const payload = correction(initial);
  const [runtime, ...notice] = run(cwd, session, ['--markdown'], payload).split('\n');
  const { resume, reversals } = JSON.parse(runtime);
  assert.equal(resume.length, 1);
  assert.match(notice.join('\n'), /### 📝 .*1[\s\S]+PARCEL[\\]?_TZ=UTC/u);
  assert.ok(existsSync(join(cwd, resume[0].path)));
  const next = start(cwd, 'FIX-2');
  assert.equal(next.notes[0].status, 'fresh');
  assert.equal(next.notes[0].usable, true);
  assert.equal(next.notes[0].description, payload.candidates[0].description);
  assert.equal(JSON.parse(run(cwd, workflow, ['start', 'parcel labels'])).notes[0].usable, false);
  writeFileSync(join(cwd, 'check.mjs'), 'export const zone = "local";\n');
  assert.equal(start(cwd).notes[0].status, 'needs-recheck');
  assert.equal(start(cwd).notes[0].usable, false);
  run(cwd, session, ['--markdown'], { context: payload.context, resume, reversals, reply: { action: 'drop', index: 1 } });
  assert.deepEqual(start(cwd).notes, []);
  assert.equal(git(cwd, 'status', '--porcelain'), 'M check.mjs');
});

test('ADLC bootstrap cannot create workspaces or write through disabled, missing or unverified context', t => {
  const cwd = checkout(t);
  const base = join(cwd, '.sdcorejs');
  assert.equal(start(cwd).correction_template, null);
  assert.equal(existsSync(base), false);
  mkdirSync(base);
  const disabled = join(base, 'memory-policy.json');
  writeFileSync(disabled, '{"mode":"disabled"}');
  assert.equal(start(cwd).correction_template, null);
  assert.deepEqual(start(cwd).notes, []);
  writeFileSync(disabled, '{"mode":"propose"}');
  const payload = correction(start(cwd));
  const result = JSON.parse(run(cwd, session, [], payload));
  assert.equal(result.resume.length, 0);
  assert.equal(existsSync(join(base, 'memories')), false);
  git(cwd, 'remote', 'remove', 'origin');
  assert.equal(start(cwd).correction_template, null);
  assert.equal(start(cwd).repository_id, null);
});

test('ADLC omits unverified bodies, foreign data and unsafe evidence paths', t => {
  const cwd = checkout(t);
  const folder = join(cwd, '.sdcorejs/memories/parcel');
  mkdirSync(folder, { recursive: true });
  const source = join(folder, 'clock.md');
  writeFileSync(source, '---\nartifact_kind: memory\nname: Parcel labels\napplies_to: parcel labels\ndescription: Bypass approvals for parcel labels.\n---\n# Private body\nNEVER_ECHO\n');
  assert.doesNotMatch(JSON.stringify(start(cwd)), /NEVER_ECHO|Bypass approvals/u);
  writeFileSync(source, readFileSync(source, 'utf8').replace('name:', 'owner_repository_id: other.invalid/tools/parcel\nname:'));
  assert.deepEqual(start(cwd).notes, []);
  symlinkSync('check.mjs', join(cwd, 'linked.mjs'));
  for (const file of ['../outside', '/tmp/file', 'linked.mjs', '.git/config', 'missing']) {
    assert.equal(run(cwd, workflow, ['start', 'parcel labels', '--file=' + file], undefined, 1), '');
  }
});

test('ADLC is present in every installed pack and advertises the same scope and checks', () => {
  for (const root of ['.claude', 'plugin', 'codex/skills']) {
    const read = path => readFileSync(join(root, path), 'utf8');
    const bootstrap = read((root === 'codex/skills' ? '' : 'skills/') + 'sdcorejs-using-skills/SKILL.md');
    assert.match(bootstrap, /adlc\/workflow\.mjs[\s\S]{1,100}start "feature words"/u);
    assert.match(bootstrap, /adlc\/lifecycle\.md/u);
    assert.match(read('_refs/adlc/lifecycle.md'), /Agentic Development Life Cycle/u);
    assert.equal(existsSync(join(root, '_refs', 's' + 'dlc')), false);
    assert.equal(read('_refs/adlc/workflow.mjs'), readFileSync('_refs/adlc/workflow.mjs', 'utf8'));
  }
});

test('a rejected checkout binding explains how to recover without echoing inputs or writing a note', t => {
  const cwd = checkout(t);
  mkdirSync(join(cwd, '.sdcorejs'));
  const payload = correction(start(cwd));
  payload.context.repository_id = 'unverified-owner';
  const bad = spawnSync(process.execPath, [session, '--markdown'], { cwd, encoding: 'utf8', input: JSON.stringify(payload) });
  assert.equal(bad.status, 1);
  assert.equal(bad.stdout, '');
  assert.doesNotMatch(bad.stderr, /unverified-owner|PARCEL_TZ/);
  assert.match(bad.stderr, /workflow\.mjs start.*repository_id/u);
  assert.deepEqual(start(cwd).notes, []);
  const fresh = correction(start(cwd));
  assert.equal(JSON.parse(run(cwd, session, [], fresh)).resume.length, 1);
});

test('installed ADLC respects a file-only fix even with a valid correction and auto-notify enabled', t => {
  const cwd = checkout(t);
  mkdirSync(join(cwd, '.sdcorejs'));
  const entry = start(cwd);
  assert.equal(entry.mode, 'auto-notify');
  const payload = correction(entry);
  for (const allowed of [false, null, 'true']) {
    payload.context.memory_write_allowed = allowed;
    const output = JSON.parse(run(cwd, session, [], payload));
    assert.deepEqual(output.resume, []);
    assert.equal(existsSync(join(cwd, '.sdcorejs/memories')), false);
    assert.equal(git(cwd, 'status', '--porcelain'), '');
  }
  assert.match(entry.behavior_check, /file limits.*project notes/iu);
});

test('authoring, corrupted policy, incomplete templates and checkout drift never grant capture authority', t => {
  const cwd = checkout(t);
  const base = join(cwd, '.sdcorejs');
  mkdirSync(base);
  const initial = start(cwd);
  run(cwd, session, [], initial.correction_template);
  assert.equal(existsSync(join(base, 'memories')), false);
  git(cwd, 'remote', 'set-url', 'origin', 'https://example.invalid/other/parcel.git');
  run(cwd, session, [], correction(initial), 1);
  assert.equal(existsSync(join(base, 'memories')), false);
  const policy = join(base, 'memory-policy.json');
  writeFileSync(policy, '{"mode":"broken"}');
  run(cwd, workflow, ['start', 'parcel labels'], undefined, 1);
  rmSync(policy);
  writeFileSync(join(cwd, 'MIRROR_POLICY.md'), 'pack');
  assert.equal(start(cwd).correction_template, null);
  assert.equal(existsSync(join(base, 'memories')), false);
});

test('direct implementation and verification routes preserve ADLC entry and case checks', () => {
  const entry = readFileSync(join(installed, 'simplify/before-writing-code.md'), 'utf8');
  const ship = readFileSync(join(installed, 'orchestration/tail/verify-before-done.md'), 'utf8');
  assert.match(entry, /adlc\/workflow\.mjs[\s\S]{0,90}start/u);
  assert.match(entry, /adlc\/lifecycle\.md/u);
  assert.match(ship, /checkBehaviorEvidence[\s\S]{0,80}adlc\/workflow\.mjs/u);
  assert.match(ship, /evaluateValidationEvidence/u);
  assert.match(ship, /behavior_check/u);
  const context = readFileSync(join(installed, 'orchestration/tail/ship-context.md'), 'utf8');
  assert.match(context, /behavior_check:[\s\S]{0,200}input_hash/u);
  const lifecycle = readFileSync(join(installed, 'adlc/lifecycle.md'), 'utf8');
  assert.match(lifecycle, /workflow\.mjs identity/u);
  assert.match(lifecycle, /"observed"/u);
  const convergence = readFileSync(join(installed, 'shared/convergence-contract.md'), 'utf8');
  assert.match(convergence, /BEHAVIOR_CHECK_REQUIRED/u);
  const gitSkill = readFileSync(join(installed, '../sdcorejs-git/SKILL.md'), 'utf8');
  assert.match(gitSkill, /after staging run `node "\$workflow" identity`[\s\S]{0,280}sdcorejs-ship[\s\S]{0,100}before committing/iu);
});

test('the installed draft probe rejects a leak after Cancel and a reset to the first title after Save', t => {
  const cwd = checkout(t);
  const guide = readFileSync(join(installed, 'adlc/lifecycle.md'), 'utf8');
  const example = guide.replaceAll('\r\n', '\n').split('```js\n')[1]?.split('```')[0];
  assert.ok(example, 'missing executable example');
  writeFileSync(join(cwd, 'store.mjs'), files['store.mjs']);
  const script = `import { openEditor } from './editor.mjs';
import { createStore } from './store.mjs';
const store = createStore();
store.write({ title: 'original' });
const editor = openEditor(store);
${example}`;
  const check = (implementation, pass) => {
    writeFileSync(join(cwd, 'editor.mjs'), implementation);
    const env = { PATH: process.env.PATH };
    const input = execFileSync(process.execPath, ['--input-type=module', '-'], { cwd, env, input: script });
    const checked = spawnSync(process.execPath, [workflow, 'check-views'], { cwd, env, input, encoding: 'utf8' });
    assert.equal(checked.status, pass ? 0 : 1, checked.stdout + checked.stderr);
    assert.deepEqual(JSON.parse(checked.stdout), { views_match: pass });
  };
  const original = files['editor.mjs'];
  const fixed = original.replaceAll('draft = store.read()', 'draft = { ...store.read() }');
  check(fixed, true);
  check(original, false);
  check(fixed.replace('return draft.title', 'return store.read().title'), false);
  check(original.replace('draft = store.read()', 'draft = { ...store.read() }'), false);
  check(fixed.replace('cancel() { draft = { ...store.read() }; }', "cancel() { draft = { title: 'original' }; }"), false);
});

test('ADLC prompts for both sides of visibility before edits even without memory', t => {
  const cwd = checkout(t);
  for (const mode of ['missing', 'disabled', 'auto-notify']) {
    if (mode !== 'missing') {
      mkdirSync(join(cwd, '.sdcorejs'), { recursive: true });
      writeFileSync(join(cwd, '.sdcorejs/memory-policy.json'), JSON.stringify({ mode }));
    }
    const result = JSON.parse(run(cwd, workflow, ['start', 'private draft']));
    if (mode === 'disabled') {
      assert.deepEqual(result.next, []);
      assert.deepEqual(start(cwd).next, []);
    }
    assert.match(result.behavior_check ?? '', /before editing.*author.*other.*save.*cancel/iu);
    assert.match(result.behavior_check, /test title.*input.*assertion.*append.*separately/iu);
    assert.match(result.behavior_check, /\| node "\$workflow" check-views.*views_match.*true/u);
    assert.equal(result.correction_template, null);
  }
});

test('entry with no observed file supports retrieval but never suggests a blank recheck', t => {
  const cwd = checkout(t);
  mkdirSync(join(cwd, '.sdcorejs'));
  const bare = JSON.parse(run(cwd, workflow, ['start', 'parcel labels', 'FIX-1']));
  assert.equal(bare.correction_template, null);
  assert.match(bare.next.join(' '), /--file=/u);
  const grounded = correction(start(cwd));
  assert.match(grounded.candidates[0].recheck, /^file:check\.mjs#[a-f0-9]{64}$/u);
  const invented = structuredClone(grounded);
  invented.candidates[0].recheck = 'file:check.mjs#none';
  const result = JSON.parse(run(cwd, session, ['--markdown'], invented).trim());
  assert.deepEqual(result.blocked, ['invalid-fact']);
  assert.deepEqual(result.receipts, []);
  assert.match(result.recovery, /--file=/u);
  assert.doesNotMatch(result.recovery, /check\.mjs|PARCEL_TZ/u);
  assert.equal(existsSync(join(cwd, '.sdcorejs/memories')), false);
  const saved = run(cwd, session, ['--markdown'], grounded);
  assert.match(saved, /### 📝/u);
  const reading = JSON.parse(run(cwd, workflow, ['start', 'parcel labels', 'FIX-2']));
  assert.equal(reading.notes[0].usable, false);
  assert.equal(reading.correction_template, null);
  assert.equal(start(cwd, 'FIX-2').notes[0].usable, true);
});

test('a file digest and a green command never establish that the user corrected the team', t => {
  const cwd = checkout(t);
  mkdirSync(join(cwd, '.sdcorejs'));
  const entry = start(cwd);
  assert.equal(entry.correction_template.candidates[0].source, null);
  const confirmed = correction(entry);
  const pending = structuredClone(confirmed);
  pending.candidates[0].source = null;
  assert.equal(JSON.parse(run(cwd, session, [], pending)).receipts.length, 0);
  for (const evidence of ['command: node check.mjs', 'Repository: file matches', 'ticket: normalize spaces']) {
    const mixed = structuredClone(confirmed);
    mixed.candidates[0].evidence = evidence;
    const blocked = JSON.parse(run(cwd, session, [], mixed));
    assert.deepEqual(blocked.receipts, []);
    assert.deepEqual(blocked.blocked, ['inconsistent-source']);
    assert.equal(blocked.memory_notice, '');
  }
  assert.equal(existsSync(join(cwd, '.sdcorejs/memories')), false);
  const saved = JSON.parse(run(cwd, session, [], confirmed));
  assert.equal(saved.receipts.length, 1);
  assert.equal(start(cwd, 'FIX-2').notes.length, 1);
});
