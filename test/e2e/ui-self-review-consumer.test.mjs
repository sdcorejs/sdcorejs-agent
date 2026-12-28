import { createFixtureSymlink } from './support/host-prerequisites.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { bindUiCapture, editorSelfReview } from './fixtures/ui-self-review-inputs.mjs';

// Override with the public installer's project skills directory to exercise a packed consumer.
const root = process.env.SDCOREJS_UI_SKILL_ROOT ?? fileURLToPath(new URL('../../codex/skills', import.meta.url));
const owners = { angular: 'sdcorejs-angular', next: 'sdcorejs-nextjs', generic: 'sdcorejs-execute-plan' };
const runtime = await import(pathToFileURL(resolve(root, '_refs/shared/validation-map.mjs')));

test('installed bootstrap and direct executors route an ordinary material UI edit to early browser review', async () => {
  for (const entry of ['sdcorejs-using-skills', ...Object.values(owners)]) {
    const skill = await readFile(resolve(root, entry, 'SKILL.md'), 'utf8');
    assert.match(skill, /ui-self-review\.md.{0,175}?first runnable/is, entry);
  }
  const policy = await readFile(resolve(root, '_refs/shared/ui-self-review.md'), 'utf8');
  assert.match(policy, /same implementation session/i);
  assert.match(policy, /sdcorejs-agent review-ui/);
  const { runUiReviewLoop } = await import(pathToFileURL(resolve(root, '_refs/harness/ui-review-loop.mjs')));
  assert.equal(typeof runUiReviewLoop, 'function');
});

test('direct UI completion checks the final editor evidence at the installed command', () => {
  const command = resolve(root, '_refs/harness/verify-ui.mjs');
  const revision = 'a'.repeat(40);
  function run(labelsReadable, includeReview) {
    const { current, target, review } = editorSelfReview({ associated_HEAD_or_diff: revision }, '/editor', labelsReadable);
    Object.assign(current, {
      revision, fingerprint: `sha256:v1:${'b'.repeat(64)}`, dirty: false,
      changed_paths: ['src/app/editor/page.tsx'],
    });
    const request = { current, validation_map: [{ ui_self_review: [target] }],
      test_evidence: { ui_self_review: includeReview ? [review] : [] } };
    const reply = spawnSync(process.execPath, [command], { input: JSON.stringify(request), encoding: 'utf8' });
    assert.equal(reply.stderr, '');
    const result = JSON.parse(reply.stdout);
    return { exit: reply.status, status: result.status, ui: result.ui_status };
  }
  assert.deepEqual(run(true, true), { exit: 0, status: 'complete', ui: 'PASS' });
  assert.deepEqual(run(false, true), { exit: 1, status: 'partial', ui: 'FAIL' });
  assert.deepEqual(run(true, false), { exit: 1, status: 'partial', ui: 'UNVERIFIED' });
  assert.deepEqual(run(false, false), { exit: 1, status: 'partial', ui: 'FAIL' });
  const malformed = spawnSync(process.execPath, [command], { input: 'private-diagnostic{', encoding: 'utf8' });
  assert.equal(malformed.status, 2);
  assert.doesNotMatch(malformed.stdout + malformed.stderr, /private-diagnostic/);
  const unknown = spawnSync(process.execPath, [command], { input: '{}', encoding: 'utf8' });
  assert.notEqual(unknown.status, 0);
});

test('a newly written segmented switch needs its own observed keyboard focus', async () => {
  const instructions = await readFile(resolve(root, '_refs/shared/test-ui-evidence.md'), 'utf8');
  const focus = instructions.split('\n').find(line => line.includes('state: keyboard-focus'));
  assert.match(focus, /(?:newly written|new|custom) control[^.]*keyboard-focus/i);
  assert.match(focus, /Tab/);
  assert.match(focus, /search.*icon|icon.*search/i);

  const { current, target, review } = editorSelfReview({ associated_HEAD_or_diff: 'diff:segment' });
  target.task = 'Tab to the switch that filters incomplete records.';
  target.state = 'keyboard-focus';
  target.checkpoints = [{ id: 'whole-switch-ring', expected: true }];
  current.ui_self_review.targets = [target];
  current.changed_paths = ['src/app/editor/page.tsx'];
  const evaluate = () => runtime.evaluateChangeUiSelfReview({
    current, validation_map: [{ ui_self_review: [target] }], test_evidence: { ui_self_review: [review] },
  }).status;
  assert.equal(evaluate(), 'UNVERIFIED', 'an existing default-state capture cannot prove keyboard focus');
  for (const [observed, expected] of [[false, 'FAIL'], [true, 'PASS']]) {
    const capture = bindUiCapture({ ...current.ui_captures[0], state: target.state },
      [{ id: 'whole-switch-ring', observed }]);
    current.ui_captures = [capture];
    Object.assign(review, { state: target.state, observations: capture.observations, evidence_hash: capture.evidence_hash,
      critique: observed ? 'Tab outlines the switch and its icon.' : 'Tab outlines only the label.' });
    assert.equal(evaluate(), expected);
  }
});

test('a linked skill command still rejects missing proof', async t => {
  const directory = await mkdtemp(resolve(tmpdir(), 'sdcorejs-direct-ui-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const linked = resolve(directory, 'verify-ui.mjs');
  if (!await createFixtureSymlink(t, resolve(root, '_refs/harness/verify-ui.mjs'), linked)) return;
  const result = spawnSync(process.execPath, [linked], { input: '{}', encoding: 'utf8' });
  assert.equal(result.status, 1, result.stderr);
  assert.equal(JSON.parse(result.stdout).status, 'partial');
});

test('the installed verifier reads a large valid observer request from a pipe', () => {
  const command = resolve(root, '_refs/harness/verify-ui.mjs');
  const revision = 'a'.repeat(40);
  const payload = { current: { revision, associated_HEAD_or_diff: revision, dirty: false,
    changed_paths: ['README.md'] } };
  const input = JSON.stringify(payload, null, 2) + ' '.repeat(1024 * 1024);
  const result = spawnSync(process.execPath, [command], { input, encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).status, 'complete');
});

test('installed completion automatically verifies selective views even for non-UI changes without an explicit command', async t => {
  const directory = await mkdtemp(resolve(tmpdir(), 'sdcorejs-views-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const observer = resolve(directory, 'observer.json');
  const revision = 'a'.repeat(40);
  const current = { revision, dirty: false, associated_HEAD_or_diff: revision, changed_paths: ['backend/export.mjs'] };
  const expected_views = { download: { open: { owner: 'private-row', guest: 'denied' } } };
  const leaked = { download: { open: { owner: 'private-row', guest: 'private-row' } } };
  const verify = async (fields, match, request = {}) => {
    await writeFile(observer, JSON.stringify({ ...current, ...fields }));
    const result = spawnSync(process.execPath, [resolve(root, '_refs/harness/verify-ui.mjs'), '--current', observer],
      { input: JSON.stringify({ requestedStatus: 'complete', ...request }), encoding: 'utf8' });
    assert.equal(result.status, match === false ? 1 : 0, result.stderr + result.stdout);
    const receipt = JSON.parse(result.stdout);
    assert.equal(receipt.status, match === false ? 'partial' : 'complete');
    assert.equal(receipt.views_match, match);
    assert.equal(receipt.blockers.some(b => b.code === 'BEHAVIOR_VIEWS'), match === false);
    assert.doesNotMatch(result.stdout + result.stderr, /private-row|denied/u);
  };
  await verify({}, undefined);
  await verify({ visibility_required: true }, false);
  await verify({ expected_views }, false);
  await verify({ observed_views: expected_views }, false);
  await verify({ expected_views, observed_views: expected_views }, true);
  await verify({ validation_map: [{ case_ids: ['download', 'list'] }], expected_views, observed_views: expected_views }, true);
  await verify({ validation_map: [{ case_ids: ['unrelated'] }], expected_views, observed_views: expected_views }, false);
  await verify({ visibility_required: false, expected_views, observed_views: leaked }, false);
  await verify({ expected_views }, false, { test_evidence: { observed_views: expected_views, views_match: true } });
  await verify({}, false, { expected_views, observed_views: expected_views });
  await verify({ expected_views: {}, observed_views: {} }, false);
  await verify({ expected_views: leaked, observed_views: leaked }, false);
  await verify({ expected_views, observed_views: { ...expected_views, extra: expected_views.download } }, false);
  await verify({ expected_views, observed_views: { download: { open: { guest: 'denied' } } } }, false);
});

test('installed review requires an app observation independent of approved handoff inputs', async t => {
  const revision = 'a'.repeat(40);
  const original = 'design/approved.png';
  const directory = await mkdtemp(resolve(tmpdir(), 'sdcorejs-ui-source-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const approved = resolve(directory, 'approved.png');
  const alias = resolve(directory, 'latest.png');
  await writeFile(approved, 'synthetic capture');
  const aliasCases = [];
  try {
    const { symlink } = await import('node:fs/promises');
    await symlink(approved, alias, 'file');
    aliasCases.push([alias, 1, approved]);
  } catch (error) {
    if (error.code !== 'EPERM' && error.code !== 'EACCES') throw error;
    t.diagnostic('Creating a local symlink is unavailable on this host');
  }
  for (const [evidenceRef, expected, source = original] of [
    [original, 1],
    ['./design/approved.png#frame-one', 1],
    ['.sdcorejs/design/exports/png/editor.png', 1],
    ['captures/fresh-app.png', 0],
    ['capture://sha256:v1:' + 'a'.repeat(64), 0],
    ['capture://sha256:v1:' + 'b'.repeat(64), 1, 'capture://sha256:v1:' + 'b'.repeat(64)],
    [resolve(original), 1],
    ['design//approved.png', 1],
    [pathToFileURL(resolve(original)).href + '?view=preview', 1],
    ['https://evidence.invalid/approved%2Dframe.png', 1, 'https://evidence.invalid/approved-frame.png'],
    ['https://evidence.invalid/capture?id=actual', 0, 'https://evidence.invalid/capture?id=approved'],
    ...aliasCases,
  ]) {
    const { current, target, review } = editorSelfReview({ associated_HEAD_or_diff: revision }, '/editor', true, evidenceRef);
    // Independent captures can legitimately have exactly the same pixels as the design.
    const sourceHash = current.ui_captures[0].evidence_hash;
    current.ui_handoff_sources = { [source]: sourceHash };
    current.validation_map = [{ ui_self_review: [target], ui_handoff: {
      source_ref: source, source_hash: sourceHash, targets: [target],
    } }];
    Object.assign(current, { revision, dirty: false, changed_paths: ['app/editor/page.tsx'] });
    const result = spawnSync(process.execPath, [resolve(root, '_refs/harness/verify-ui.mjs')], {
      input: JSON.stringify({ current, test_evidence: { ui_self_review: [review], ui_handoff: [{ ...review, source_hash: sourceHash }] } }), encoding: 'utf8',
    });
    assert.equal(result.status, expected, evidenceRef + ' ' + result.stdout);
  }
});

test('a separately supplied observer record controls terminal UI verification', async t => {
  const directory = await mkdtemp(resolve(tmpdir(), 'sdcorejs-ui-observer-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const revision = 'a'.repeat(40);
  const failed = editorSelfReview({ associated_HEAD_or_diff: revision }, '/editor', false);
  const claimed = editorSelfReview({ associated_HEAD_or_diff: revision }, '/editor', true);
  const approved = [{ ui_self_review: [failed.target] }];
  Object.assign(failed.current, { revision, dirty: false, changed_paths: ['app/editor/page.tsx'], validation_map: approved });
  const observer = resolve(directory, 'current.json');
  await writeFile(observer, JSON.stringify(failed.current));
  const command = resolve(root, '_refs/harness/verify-ui.mjs');
  const run = request => spawnSync(process.execPath, [command, '--current', observer], { input: JSON.stringify(request), encoding: 'utf8' });
  const review = { test_evidence: { ui_self_review: [claimed.review] } };
  const checked = run(review);
  assert.equal(checked.status, 1, checked.stderr);
  assert.equal(JSON.parse(checked.stdout).ui_status, 'FAIL');
  assert.equal(run({ ...review, validation_map: approved }).status, 1);
  const weakened = structuredClone(approved);
  weakened[0].ui_self_review[0].checkpoints[0].expected = false;
  assert.equal(run({ ...review, validation_map: weakened }).status, 2);
  assert.equal(run({ ...review, validation_map: [] }).status, 2);
  assert.equal(run({ ...review, current: claimed.current }).status, 2);
  assert.equal(run({ ...review, changedPaths: ['server/report.mjs'] }).status, 2);
  for (const invalid of [null, []]) {
    await writeFile(observer, JSON.stringify(invalid));
    const reply = run(review);
    assert.equal(reply.status, 2);
    assert.equal(reply.stdout, '');
  }
});

for (const [track, executor] of Object.entries(owners)) {
  for (const approved of [false, true]) {
    test('installed ' + track + (approved ? ' approved plan' : ' direct execution') + ' exposes and enforces the review contract', async () => {
      const chain = approved ? ['sdcorejs-plan', 'sdcorejs-execute-plan', executor] : [executor];
      for (const name of new Set([...chain, 'sdcorejs-test', 'sdcorejs-review', 'sdcorejs-ship'])) {
        const skill = await readFile(resolve(root, name, 'SKILL.md'), 'utf8');
        const pointer = skill.match(/\.\.\/(?:\.\.\/)?_refs\/shared\/ui-self-review\.md/u);
        assert.ok(pointer, name + ' should route to the canonical review rule');
        const rule = await readFile(resolve(root, name, pointer[0]), 'utf8');
        assert.match(rule, /reopen the same route, device, state, fixture and content width/iu);
      }
      const { current, target, review } = editorSelfReview({ associated_HEAD_or_diff: 'diff:consumer' });
      current.changed_paths = [track === 'angular' ? 'src/app/editor.component.ts' :
        track === 'next' ? 'app/editor/page.tsx' : 'src/app/editor.component.ts'];
      if (track === 'generic') current.stack_profile = 'plain-angular';
      const records = [];
      if (track === 'angular') {
        current.stack_profile = 'core-ui-angular';
        records.push({ ...current.ui_captures[0], kind: 'source-review', check_id: 'core-reuse', outcome: 'pass',
          source_ref: 'editor.component.ts#actions', evidence_ref: 'fixture://core/source', redactions_applied: true,
          critique: 'Both editor actions delegate to the installed sd-button.' });
      }
      const evaluate = () => runtime.evaluateChangeUiSelfReview({
        current, validation_map: approved ? [{ ui_self_review: [target] }] : [], test_evidence: { ui_self_review: records },
      });
      assert.equal(evaluate().status, 'UNVERIFIED');
      records.push(review);
      assert.equal(evaluate().status, 'PASS');
      const wrong = [{ id: 'labels', observed: false }];
      current.ui_captures[0] = { ...current.ui_captures[0], observations: wrong };
      records[records.length - 1] = { ...review, observations: wrong };
      assert.equal(evaluate().status, 'FAIL');
    });
  }
}
