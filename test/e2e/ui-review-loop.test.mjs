import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { runUiReviewLoop } from '../../_refs/harness/ui-review-loop.mjs';
import { editorSelfReview } from './fixtures/ui-self-review-inputs.mjs';

const [first, second, third] = ['a', 'b', 'c'].map(letter => letter.repeat(40));
function focused(source) {
  return {
    associated_HEAD_or_diff: source, schema_version: 2, status: { result: 'pass', execution: 'executed', evidence: 'current' },
    runs: [{ run_id: 'editor-task', command: 'npm test -- editor', cwd: 'app', output_digest: 'sha256:record',
      exit_code: 0, redactions_applied: true, stale: false, interrupted: false }],
  };
}
function observation(source, readable, tested = true) {
  const { current, target, review } = editorSelfReview({ associated_HEAD_or_diff: source }, '/editor', readable);
  return {
    current: { ...current, dirty: false, revision: source, changed_paths: ['app/editor/page.tsx'], validation_map: [{ ui_self_review: [target] }] },
    test_evidence: { ...(tested && focused(source)), ui_self_review: [review] },
    details: [{ evidence_ref: review.evidence_ref, redactions_applied: true, locator: '.primary-action',
      summary: 'Both labels end at Save', debug_html: '<private-customer-record />' }],
  };
}
const entered = () => ({ ...observation(first, false).current, ui_captures: [] });
const stop = () => assert.fail('unexpected host call');

test('first observed layout regression reaches a bounded repair and focused test before the same route reopens', async () => {
  const calls = [];
  const result = await runUiReviewLoop({
    current: entered(), repairAllowed: true,
    observe: async ({ round, source }) => { calls.push(['observe', round, source]); return observation(source, round === 1); },
    repair: async request => {
      calls.push(['repair', request.round, request.source]);
      assert.deepEqual(request.findings.map(f => [f.target_id, f.fixture_id, f.checkpoint_id, f.expected, f.observed, f.content_width_css_px]),
        [['editor', 'controls', 'labels', true, false, 470]]);
      assert.equal(request.findings[0].locator, '.primary-action');
      assert.equal(request.findings[0].evidence_ref, 'artifact://editor/controls');
      assert.ok(!JSON.stringify(request).includes('private-customer-record'));
      return { source: second };
    },
    verify: async ({ round, source }) => { calls.push(['verify', round, source]); return focused(source); },
  });
  assert.deepEqual(calls, [['observe', 0, first], ['repair', 1, first], ['verify', 1, second], ['observe', 1, second]]);
  assert.deepEqual([result.status, result.ui_status, result.repairs, result.initial.ui_status], ['complete', 'PASS', 1, 'FAIL']);
});

test('current passing UI requires a real current focused run even when a host claims testing is inapplicable', async () => {
  for (const [evidence, expected] of [[focused(first), 'complete'], [focused(second), 'partial'],
    [{ status: { result: 'not-applicable' } }, 'partial'], [null, 'partial']]) {
    let tests = 0;
    const result = await runUiReviewLoop({ current: entered(), observe: () => observation(first, true, false), repair: stop,
      verify: ({ source, round }) => { tests++; assert.equal(round, 0); assert.equal(source, first); return evidence; } });
    assert.equal(tests, 1);
    assert.equal(result.status, expected);
  }
  assert.equal((await runUiReviewLoop({ current: entered(), observe: () => observation(first, true), verify: stop, repair: stop })).status, 'complete');
});

test('explicit write permission, admissible current failures and a new source are required for repair', async () => {
  const readOnly = await runUiReviewLoop({ current: entered(), observe: () => observation(first, false), repair: stop });
  assert.deepEqual([readOnly.ui_status, readOnly.repairs], ['FAIL', 0]);
  for (const collect of [() => null, () => { throw Error('PRIVATE EXCEPTION'); }, () => observation(second, false),
    () => ({ current: { ...entered(), ui_captures: [] }, test_evidence: {} })]) {
    const result = await runUiReviewLoop({ current: entered(), observe: collect, repairAllowed: true, repair: stop, verify: stop });
    assert.deepEqual([result.status, result.ui_status, result.repairs], ['partial', 'UNVERIFIED', 0]);
    assert.ok(!JSON.stringify(result).includes('PRIVATE'));
  }
  const unchanged = await runUiReviewLoop({ current: entered(), observe: () => observation(first, false), repairAllowed: true,
    repair: () => ({ source: first }), verify: stop });
  assert.equal(unchanged.status, 'partial');
  assert.equal(unchanged.initial.ui_status, 'FAIL');
});

test('same assignment stops after two unsuccessful repairs and records the first measured result', async () => {
  const seen = [];
  const result = await runUiReviewLoop({ current: entered(), repairAllowed: true, observe: ({ source }) => {
    seen.push(source); return observation(source, false);
  }, repair: ({ round }) => ({ source: [null, second, third][round] }), verify: ({ source }) => focused(source) });
  assert.deepEqual(seen, [first, second, third]);
  assert.deepEqual([result.status, result.ui_status, result.repairs, result.initial.ui_status], ['partial', 'FAIL', 2, 'FAIL']);
  await assert.rejects(runUiReviewLoop({ current: entered(), maxRepairs: 3 }), /maxRepairs/u);
});

test('after an edit neither a narrowed target, a downgraded stack nor a changed environment can waive acceptance', async () => {
  for (const change of [
    c => { c.ui_self_review.targets[0].content_width_css_px = 600; },
    c => { c.validation_map = []; },
    c => { c.stack_profile = 'other-stack'; },
    c => { c.environment_fingerprint = 'sha256:v1:' + 'f'.repeat(64); },
  ]) {
    const result = await runUiReviewLoop({ current: entered(), repairAllowed: true, observe: ({ round, source }) => {
      const o = observation(source, round !== 0);
      if (round) change(o.current);
      return o;
    }, repair: () => ({ source: second }), verify: ({ source }) => focused(source) });
    assert.deepEqual([result.status, result.ui_status, result.repairs, result.initial.ui_status], ['partial', 'UNVERIFIED', 1, 'FAIL']);
  }
});

test('a focused failure stays partial after recapture even if observer claims a passing test', async () => {
  const result = await runUiReviewLoop({ current: entered(), repairAllowed: true, observe: ({ round, source }) => observation(source, round !== 0),
    repair: () => ({ source: second }), verify: () => ({ ...focused(second), status: { result: 'fail' } }) });
  assert.deepEqual([result.status, result.ui_status], ['partial', 'PASS']);
});

test('a fresh current failure stays actionable when another required fixture is unobserved', async () => {
  const o = observation(first, false);
  const target = o.current.ui_self_review.targets[0];
  target.fixtures = [{ id: 'controls', kind: 'typical', basis: 'Two ordinary actions' }, { id: 'long', kind: 'boundary', basis: 'Long action names' }];
  o.current.validation_map[0].ui_self_review = [target];
  let findings;
  const result = await runUiReviewLoop({ current: o.current, repairAllowed: true, observe: () => o,
    repair: r => { findings = r.findings; return null; }, verify: stop });
  assert.equal(result.initial.ui_status, 'FAIL');
  assert.ok(result.initial.blockers.some(b => b.code === 'UI_REVIEW_NOT_VERIFIED'));
  assert.ok(findings.some(f => f.fixture_id === 'controls' && f.observed === false));
});

test('a retryable observation gap permits one extra read without authorizing a write', async () => {
  let reads = 0;
  const result = await runUiReviewLoop({ current: entered(), repairAllowed: true, observe: () => {
    reads++;
    return { current: { ...entered(), ui_captures: [] }, test_evidence: {}, retryable: true };
  }, repair: stop, verify: stop });
  assert.deepEqual([reads, result.status, result.ui_status], [2, 'partial', 'UNVERIFIED']);
});

test('independent sessions keep their own sources and backend-only changes skip the browser', async () => {
  const backend = { associated_HEAD_or_diff: first, revision: first, dirty: false, changed_paths: ['server/service.ts'],
    ui_self_review: { impact: 'none', reason: 'Internal worker change', targets: [] } };
  const results = await Promise.all([runUiReviewLoop({ current: backend, observe: stop, repair: stop }),
    runUiReviewLoop({ current: observation(second, true).current, observe: ({ source }) => observation(source, true), repair: stop })]);
  assert.deepEqual(results.map(r => [r.ui_status, r.status, r.repairs]), [['NOT_APPLICABLE', 'complete', 0], ['PASS', 'complete', 0]]);
});

test('JSONL bridge requires one reply matching each issued request, with no data in the error path', () => {
  const script = fileURLToPath(new URL('../../_refs/harness/ui-review-loop.mjs', import.meta.url));
  const start = { type: 'start', current: entered() };
  function execute(records) {
    return spawnSync(process.execPath, [script], { input: records.map(r => JSON.stringify(r)).join('\n') + '\n', encoding: 'utf8', timeout: 12000 });
  }
  const run = execute([start, { id: 1, result: observation(first, true) }]);
  assert.equal(run.status, 0, run.stderr);
  const events = run.stdout.trim().split('\n').map(s => JSON.parse(s));
  assert.deepEqual(events.map(e => e.type), ['observe', 'result']);
  assert.equal(events[1].initial.ui_status, 'PASS');
  const bad = execute([start, { id: 8, result: { debug: 'PRIVATE RECORD' } }]);
  assert.equal(bad.status, 2);
  assert.ok(!(bad.stdout + bad.stderr).includes('PRIVATE'));
});

test('changed persona, stale test, or a disappearing CSS obligation cannot pass a second review', async () => {
  for (const scenario of ['persona', 'test-source', 'css']) {
    const initial = entered();
    if (scenario === 'css') initial.changed_paths.push('app/editor/style.css');
    const result = await runUiReviewLoop({ current: initial, repairAllowed: true, observe: ({ round, source }) => {
      const o = observation(source, !!round);
      if (scenario === 'persona') {
        for (const item of [o.current.ui_captures[0], o.test_evidence.ui_self_review[0]]) item.persona = round ? 'admin' : 'reader';
      }
      if (scenario === 'css' && !round) o.current.changed_paths.push('app/editor/style.css');
      return o;
    }, repair: () => ({ source: second }), verify: ({ source }) => focused(scenario === 'test-source' ? first : source) });
    assert.equal(result.status, 'partial', scenario);
    if (scenario !== 'test-source') assert.equal(result.ui_status, 'UNVERIFIED', scenario);
  }
});

test('verification cannot substitute actor visual records, and hidden observer failures remain functional blockers', async () => {
  for (const observed of ['fail', 'blocked']) {
    const result = await runUiReviewLoop({ current: entered(), repairAllowed: true, observe: ({ round, source }) => {
      const o = observation(source, !!round);
      if (round) o.test_evidence.status = { result: observed };
      return o;
    }, repair: () => ({ source: second }), verify: () => ({ ...focused(second), ui_self_review: [] }) });
    assert.deepEqual([result.status, result.ui_status], ['partial', 'PASS']);
    assert.ok(result.blockers.some(b => b.code === 'COMPLETION_TEST_BLOCKED'));
  }
});

test('a new source that cannot be observed reports unverified alongside the earlier confirmed failure', async () => {
  const result = await runUiReviewLoop({ current: entered(), repairAllowed: true, observe: ({ round }) => round ? null : observation(first, false),
    repair: () => ({ source: second }), verify: () => focused(second) });
  assert.deepEqual([result.source, result.status, result.ui_status, result.initial.ui_status], [second, 'partial', 'UNVERIFIED', 'FAIL']);
  assert.deepEqual(result.initial.evidence_refs, ['artifact://editor/controls']);
});

function coreObservation(source, readable, sourceOutcome, withBrowser = true) {
  const o = observation(source, readable, false);
  const review = o.test_evidence.ui_self_review[0];
  o.current.stack_profile = 'core-ui-angular';
  if (!withBrowser) { o.current.ui_captures = []; o.test_evidence.ui_self_review = []; }
  const audit = { associated_HEAD_or_diff: source, config_fingerprint: review.config_fingerprint, environment_fingerprint: review.environment_fingerprint,
    kind: 'source-review', check_id: 'core-reuse', outcome: sourceOutcome, source_ref: 'app/editor/page.tsx',
    evidence_ref: 'artifact://editor/source', critique: 'Replace custom select with installed sd-select', redactions_applied: true };
  o.test_evidence.ui_self_review.push(audit);
  o.details.push({ evidence_ref: audit.evidence_ref, locator: audit.source_ref, summary: audit.critique, redactions_applied: true });
  return o;
}
test('a reviewed Core finding supplies actionable source evidence and survives a missing browser on the receipt', async () => {
  for (const mounted of [true, false]) {
    const source = coreObservation(first, true, 'required-fix', mounted);
    let repairs = 0;
    const result = await runUiReviewLoop({ current: source.current, repairAllowed: true,
      observe: ({ round }) => round ? coreObservation(second, true, 'pass') : source,
      repair: r => {
        repairs++;
        assert.ok(r.findings.some(f => f.check_id === 'core-reuse' && f.summary.includes('sd-select')));
        return { source: second };
      }, verify: () => focused(second) });
    assert.equal(repairs, mounted ? 1 : 0);
    assert.equal(result.status, mounted ? 'complete' : 'partial');
    assert.equal(result.initial.ui_status, 'FAIL');
  }
});

test('source-only minor changes can be reviewed proportionately; declining material review keeps acceptance open', async () => {
  const o = coreObservation(first, true, 'pass', false);
  o.current.ui_self_review = { impact: 'minor', reason: 'Review a local style token', targets: [], source_checks: ['core-reuse'] };
  o.current.validation_map = [];
  const result = await runUiReviewLoop({ current: o.current, observe: () => o, repair: stop, verify: stop });
  assert.deepEqual([result.ui_status, result.status], ['PASS', 'complete']);
  const skipped = await runUiReviewLoop({ current: entered(), skipReview: true, repairAllowed: true, observe: stop, repair: stop, verify: stop });
  assert.deepEqual([skipped.status, skipped.ui_status, skipped.repairs], ['partial', 'UNVERIFIED', 0]);
});

test('abort escapes an unavailable observer without issuing any later host calls', async () => {
  const controller = new AbortController();
  const result = await runUiReviewLoop({ current: entered(), signal: controller.signal, repairAllowed: true,
    observe: (request, { signal }) => {
      assert.equal(signal, controller.signal);
      controller.abort();
      return new Promise(() => {});
    }, repair: stop, verify: stop });
  assert.deepEqual([result.status, result.ui_status, result.repairs], ['partial', 'UNVERIFIED', 0]);
});

test('a malformed verification reply ends the portable session without continuing the protocol', () => {
  const script = fileURLToPath(new URL('../../_refs/harness/ui-review-loop.mjs', import.meta.url));
  const records = [{ type: 'start', current: entered(), repairAllowed: true }, { id: 1, result: observation(first, false) },
    { id: 2, result: { source: second } }, { id: 9, result: 'private-debug-value' }];
  const run = spawnSync(process.execPath, [script], { input: records.map(x => JSON.stringify(x)).join('\n'), encoding: 'utf8', timeout: 12000 });
  assert.equal(run.status, 2);
  assert.deepEqual(run.stdout.trim().split('\n').map(s => JSON.parse(s).type), ['observe', 'repair', 'verify']);
});

test('an independent current failure arriving with start survives a later clean read of the identical revision', async () => {
  const o = observation(first, false);
  const result = await runUiReviewLoop({ current: o.current, test_evidence: o.test_evidence, observe: () => observation(first, true) });
  assert.deepEqual([result.status, result.ui_status], ['partial', 'FAIL']);
  assert.ok(result.blockers.some(b => b.code === 'UI_REVIEW_CHECKPOINT_MISMATCH'));
});

test('a temporary collection error without a checkout can be retried once and its first verdict remains visible', async () => {
  let count = 0;
  const result = await runUiReviewLoop({ current: entered(), observe: () => ++count === 1 ? { retryable: true } : observation(first, true) });
  assert.deepEqual([count, result.status, result.initial.ui_status, result.initial.source], [2, 'complete', 'UNVERIFIED', first]);
});

test('a previously declared functional blocker holds even when the new observer omits that test status', async () => {
  const result = await runUiReviewLoop({ current: entered(), test_evidence: { associated_HEAD_or_diff: first, blockers: ['Must pass ticket test'] },
    observe: () => observation(first, true) });
  assert.equal(result.status, 'partial');
  assert.ok(result.blockers.some(b => b.code === 'COMPLETION_TEST_BLOCKED'));
});

test('a shared self-review and handoff mismatch yields one measured finding and retains both approval obligations', async () => {
  const handoff = (source, readable) => {
    const o = observation(source, readable);
    const declaration = { source_ref: 'design://approved-editor', source_hash: 'sha256:v1:' + '6'.repeat(64),
      targets: o.current.validation_map[0].ui_self_review };
    o.current.ui_handoff_sources = { [declaration.source_ref]: declaration.source_hash };
    o.current.validation_map.push({ ui_handoff: declaration });
    o.test_evidence.ui_handoff = o.test_evidence.ui_self_review.map(r => ({ ...r, source_hash: declaration.source_hash }));
    return o;
  };
  const start = handoff(first, false);
  const result = await runUiReviewLoop({ current: start.current, repairAllowed: true,
    observe: ({ round }) => round ? handoff(second, true) : start,
    repair: request => {
      assert.equal(request.findings.length, 1);
      assert.match(request.findings[0].evidence_hash, /^sha256:v1:[a-f0-9]{64}$/u);
      assert.ok(request.blockers.some(b => b.code === 'UI_REVIEW_CHECKPOINT_MISMATCH'));
      assert.ok(request.blockers.some(b => b.code === 'UI_HANDOFF_CHECKPOINT_MISMATCH'));
      return { source: second };
    }, verify: ({ source }) => focused(source) });
  assert.deepEqual([result.status, result.ui_status, result.repairs], ['complete', 'PASS', 1]);
});

test('a final inspection uses the remaining assignment budget even when more failures are reproducible', async () => {
  for (const remaining of [0, 1]) {
    const calls = [];
    const result = await runUiReviewLoop({ current: entered(), repairAllowed: true, maxRepairs: remaining,
      observe: ({ source }) => observation(source, false), repair: r => { calls.push(r); return { source: second }; }, verify: ({ source }) => focused(source) });
    assert.equal(calls.length, remaining);
    assert.deepEqual([result.status, result.ui_status, result.repairs], ['partial', 'FAIL', remaining]);
  }
});

test('unrelated or unredacted annotations are excluded and long commentary is bounded before reaching the repair actor', async () => {
  const o = observation(first, false);
  const ref = o.current.ui_captures[0].evidence_ref;
  o.details = [{ evidence_ref: 'other-ref', redactions_applied: true, locator: 'PRIVATE OTHER' },
    { evidence_ref: ref, redactions_applied: false, summary: 'PRIVATE COMMENT' },
    { evidence_ref: ref, redactions_applied: true, summary: 'x'.repeat(2048) + 'PRIVATE TAIL', locator: '.button', diagnostics: 'PRIVATE RAW' }];
  const calls = [];
  const result = await runUiReviewLoop({ current: entered(), repairAllowed: true, observe: () => o,
    repair: r => { calls.push(r); return null; } });
  assert.equal(result.status, 'partial');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].findings[0].summary.length, 240);
  assert.doesNotMatch(JSON.stringify(calls), /PRIVATE/u);
});

test('a prior failure cannot grant write authority after a current checkout or redaction check fails', async () => {
  const start = observation(first, false);
  for (const tamper of [o => { o.current.dirty = true; }, o => { o.test_evidence.redactions_applied = false; }]) {
    let writes = 0;
    const result = await runUiReviewLoop({ current: start.current, test_evidence: start.test_evidence, repairAllowed: true,
      observe: () => { const o = observation(first, false); tamper(o); return o; },
      repair: () => { writes++; return null; } });
    assert.equal(writes, 0);
    assert.equal(result.status, 'partial');
    assert.ok(result.blockers.some(b => ['COMPLETION_SOURCE_UNVERIFIED', 'COMPLETION_REDACTION_REQUIRED'].includes(b.code)));
  }
});

test('a user declining another inspection preserves an already measured current failure', async () => {
  const o = observation(first, false);
  const result = await runUiReviewLoop({ current: o.current, test_evidence: o.test_evidence, skipReview: true, observe: stop, repair: stop });
  assert.deepEqual([result.ui_status, result.status, result.repairs], ['FAIL', 'partial', 0]);
});

test('an invalid first observation leaves the new checkout unverified and retains the initial observed failure', async () => {
  const start = observation(first, false);
  const broken = observation(first, true);
  broken.current.changed_paths = [];
  const result = await runUiReviewLoop({ ...start, observe: () => broken, repairAllowed: true, repair: stop, verify: stop });
  assert.deepEqual([result.status, result.ui_status, result.repairs], ['partial', 'UNVERIFIED', 0]);
  assert.equal(result.initial.source, first);
  assert.equal(result.initial.ui_status, 'FAIL');
  assert.deepEqual(result.initial.evidence_refs, ['artifact://editor/controls']);
  assert.deepEqual(result.last_failure, result.initial);
});
