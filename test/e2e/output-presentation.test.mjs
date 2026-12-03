import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import {
  BLOCK_IDS, CALLOUT_ORDER, DEFAULT_THRESHOLDS, OUTPUT_KINDS,
  deriveTaskSignals, presentationDrift, selectPresentation, taskPresentationData,
} from '../../_refs/shared/output-presentation.mjs';
import { ALL_ON, CASES, TASKS } from './fixtures/output-presentation-fixtures.mjs';
import { matchesDeliveryVisualEvidence, renderDeliveryComment } from '../../_refs/product/delivery-render.mjs';

function inputFor(testCase, rendering = ALL_ON, thresholds) {
  const data = testCase.kind === 'task'
    ? taskPresentationData(TASKS[testCase.task], { siblings: (testCase.siblings ?? []).map((key) => TASKS[key]) })
    : testCase.data;
  return { kind: testCase.kind, data, rendering, thresholds };
}

for (const testCase of CASES) {
  test(`${testCase.name}: blocks, layout and callout groups match the example`, () => {
    const result = selectPresentation(inputFor(testCase));
    assert.equal(result.layout, testCase.layout);
    assert.deepEqual(result.blocks.map(({ id }) => id), testCase.blocks);
    assert.deepEqual(Object.fromEntries(result.callouts.map(({ severity, blocks }) => [severity, blocks])), testCase.callouts);
    assert.deepEqual(result.fallbacks, []);
    for (const block of result.blocks) assert.ok(block.reason.length > 0, `${block.id} has a reason`);
  });
}

test('blocks follow catalog order and callout groups follow CALLOUT_ORDER', () => {
  for (const testCase of CASES) {
    const result = selectPresentation(inputFor(testCase));
    const order = BLOCK_IDS[testCase.kind];
    const indexes = result.blocks.map(({ id }) => order.indexOf(id));
    assert.deepEqual(indexes, [...indexes].sort((a, b) => a - b), testCase.name);
    const severities = result.callouts.map(({ severity }) => CALLOUT_ORDER.indexOf(severity));
    assert.deepEqual(severities, [...severities].sort((a, b) => a - b), testCase.name);
  }
});

test('selection is deterministic', () => {
  for (const testCase of CASES) {
    assert.deepEqual(selectPresentation(inputFor(testCase)), selectPresentation(inputFor(testCase)));
  }
});

test('capabilities off: same blocks, each rich block reported as a fallback', () => {
  const stateful = CASES.find(({ task }) => task === 'stateful');
  const off = selectPresentation(inputFor(stateful, {}));
  assert.deepEqual(off.blocks.map(({ id }) => id), stateful.blocks);
  assert.deepEqual(off.fallbacks, [
    { id: 'waiting-alert', capability: 'callouts' },
    { id: 'state-diagram', capability: 'diagrams' },
  ]);
  const plan = selectPresentation(inputFor(CASES.find(({ name }) => name === '4e plan large'), { callouts: true }));
  assert.deepEqual(plan.fallbacks, [
    { id: 'task-diagram', capability: 'diagrams' },
    { id: 'collapse-context', capability: 'collapsible' },
  ]);
});

test('delivery result maps PASS to TIP and MANUAL to IMPORTANT, outside the alert stack', () => {
  const pass = selectPresentation(inputFor(CASES.find(({ name }) => name === '3a delivery pass')));
  const manual = selectPresentation(inputFor(CASES.find(({ name }) => name === '3b delivery manual')));
  assert.equal(pass.blocks[0].callout, 'TIP');
  assert.equal(manual.blocks[0].callout, 'IMPORTANT');
  assert.equal(pass.blocks[0].placement, 'result');
});

test('no delivery comment for FAIL or blocked results', () => {
  for (const status of ['FAIL', 'BLOCKED', undefined]) {
    assert.throws(() => selectPresentation({ kind: 'delivery', data: { implementation_status: status, criteria: [{ id: 'AC-001', result: 'FAIL' }] } }), TypeError);
  }
});

test('delivery keeps an explicit all-not-applicable result distinct from missing criteria or automated passes', () => {
  const select = (data) => selectPresentation({ kind: 'delivery', data: { implementation_status: 'PASS', ...data } });
  assert.throws(() => select({ not_applicable_count: 1 }), TypeError);
  assert.throws(() => select({ criteria: [], not_applicable_count: 0 }), TypeError);
  assert.throws(() => select({ criteria: [], not_applicable_count: -1 }), TypeError);
  assert.deepEqual(select({ criteria: [], not_applicable_count: 2 }).blocks.map(({ id }) => id), ['result-callout', 'collapse-sources']);
});

test('the delivery selector ties its verdict to unique applicable criteria', () => {
  const pass = { id: 'AC-001', result: 'PASS', automated: true };
  const manual = { id: 'AC-002', result: 'MANUAL', automated: false };
  const select = (status, criteria, extra = {}) => selectPresentation({
    kind: 'delivery', data: { implementation_status: status, criteria, ...extra },
  });
  for (const call of [
    () => select('PASS', [manual]),
    () => select('MANUAL', [pass]),
    () => select('MANUAL', [], { not_applicable_count: 2 }),
    () => select('MANUAL', [{ ...manual, automated: true }]),
    () => select('PASS', [pass, { ...pass }]),
  ]) assert.throws(call, TypeError);
  assert.ok(select('MANUAL', [pass, manual]).blocks.some(({ id }) => id === 'manual-first'));
});

test('the pure delivery renderer rejects malformed public projections before producing a comment', () => {
  const base = { marker: '<!-- sdcorejs-delivery:' + 'a'.repeat(64) + ' -->', summary: 'Reader update.',
    result: { result: 'PASS' }, criteria: [{ id: 'AC-001', automated: true, result: 'PASS' }],
    snapshot: { path: '.sdcorejs/tickets/snapshot.json', revision: 'r1' }, code: { ref: 'head', runs: [], trace: [] } };
  const row = { section: 'self-review', screen: 'Orders', route: '/orders', state: 'selected', device: 'desktop',
    width: 940.5, result: 'PASS', reference: 'https://files.example.com/order_(selected)' };
  const body = renderDeliveryComment({ ...base, visual_rows: [row] });
  assert.ok(matchesDeliveryVisualEvidence(body, [row], [], base));
  for (const change of [
    { marker: 'anything' }, { summary: undefined }, { summary: {} }, { result: { result: 'PASS', ready: false } },
    { result: { result: 'MANUAL' } }, { criteria: [{ ...base.criteria[0], result: 'MANUAL', reason: 'Inspect manually.' }] },
    { code: {} }, { code: { ...base.code, runs: [''] } }, { code: { ...base.code, trace: [1] } },
    { snapshot: { ...base.snapshot, path: '../snapshots/private' } }, { snapshot: { ...base.snapshot, revision: '' } },
    { differences: [{}] }, { differences: null }, { criteria: [{ ...base.criteria[0], statement: {} }] },
    { criteria: [{ ...base.criteria[0], levels: [{}] }] }, { visual_rows: [{ section: 'self-review' }] },
    { visual_rows: [{ ...row, width: 0 }] }, { visual_rows: [{ ...row, width: true }] },
    { visual_rows: [{ ...row, route: 'https://private.example.com/user' }] }, { visual_rows: [{ ...row, result: 'UNKNOWN' }] },
    { visual_rows: [{ ...row, reference: 'javascript:open' }] }, { visual_rows: [{ ...row, reference: 'https://user:pass@files.example.com/actual' }] },
    { visual_rows: [{ ...row, section: 'source' }] }, { visual_rows: [{ ...row, remaining_differences: ['unlisted'] }] },
  ]) assert.throws(() => renderDeliveryComment({ ...base, ...change }), TypeError, JSON.stringify(change));
  assert.equal(matchesDeliveryVisualEvidence(body, [{ ...row, width: 0 }], [], base), false);
  assert.equal(matchesDeliveryVisualEvidence(body, [row], [], { ...base, code: {} }), false);
});

test('step- and slot-scoped callouts stay out of the document alert stack', () => {
  const guide = selectPresentation(inputFor(CASES.find(({ name }) => name === '4a guide task')));
  assert.equal(guide.blocks.find(({ id }) => id === 'irreversible-step').placement, 'step');
  assert.deepEqual(guide.callouts, []);
  const api = selectPresentation(inputFor(CASES.find(({ name }) => name === '4c api reference')));
  assert.deepEqual(api.callouts, []);
});

test('thresholds come from config and unknown keys are rejected', () => {
  const blocked = CASES.find(({ task }) => task === 'blocked');
  assert.equal(selectPresentation(inputFor(blocked, ALL_ON, { compact_points: 5 })).layout, 'standard', 'dependencies keep it out of compact');
  const noDeps = { ...TASKS.small, meta: { ...TASKS.small.meta, size_points: 3 } };
  const data = taskPresentationData(noDeps);
  assert.equal(selectPresentation({ kind: 'task', data, rendering: ALL_ON }).layout, 'standard');
  assert.equal(selectPresentation({ kind: 'task', data, rendering: ALL_ON, thresholds: { compact_points: 3 } }).layout, 'compact');
  assert.throws(() => selectPresentation({ kind: 'task', data, thresholds: { compact: 3 } }), TypeError);
  assert.throws(() => selectPresentation({ kind: 'task', data, thresholds: { compact_points: 0 } }), TypeError);
  assert.deepEqual(Object.keys(DEFAULT_THRESHOLDS).sort(), ['ac_matrix_tasks', 'compact_points', 'footer_collapse_items', 'lanes_points', 'lanes_work_items', 'requirement_unknowns', 'screens_open', 'spec_ac_table', 'spec_split_lines', 'toc_headings']);
});

test('the selector rejects malformed evidence even when a different field already selects the block', () => {
  const invalid = [
    ['plan', { phase_count: 2, cross_phase_dependencies: 'false' }],
    ['plan', { approval_required: [[]] }],
    ['task', { size_points: 10, signals: { work_item_count: 'lots' } }],
    ['task', { size_points: 10, signals: { dependency_count: false } }],
    ['task', { signals: { waiting_dependencies: '1' } }],
    ['task', { signals: { waiting_tickets: 2, downstream: '1' } }],
    ['task', { size_points: 10, signals: { footer_items: -1 } }],
    ['task', { signals: { states: [17] } }],
    ['task', { signals: { empty_sections: [' '] } }],
    ['task', { signals: {}, waiting_on: [] }],
    ['task', { signals: {}, confidence: 'stale' }],
    ['task', { signals: {}, breakdown: 2 }],
    ['technical-doc', { doc_type: 'architecture-note', endpoints: -1 }],
    ['technical-doc', { doc_type: 'api-reference', components_in_flow: '3' }],
    ['technical-doc', { audience: 'operator', framework_evidence: 'false' }],
    ['technical-doc', { unverified_required: [{}] }],
    ['requirement', { owner: {}, unknown_fields: [] }],
    ['requirement', { unknown_fields: [null] }],
    ['user-guide', { coverage_status: 'gap', scope: {} }],
    ['spec', { architecture_gate_status: 'required', supersedes: {} }],
  ];
  for (const [kind, data] of invalid) {
    assert.throws(() => selectPresentation({ kind, data }), TypeError, JSON.stringify({ kind, data }));
  }
});

test('malformed input throws TypeError', () => {
  assert.throws(() => selectPresentation({ kind: 'report', data: {} }), TypeError);
  assert.throws(() => selectPresentation({ kind: 'spec', data: { architecture_gate_status: 'maybe' } }), TypeError);
  assert.throws(() => selectPresentation({ kind: 'task', data: {} }), TypeError);
  assert.throws(() => selectPresentation({ kind: 'plan', data: { task_count: -1 } }), TypeError);
  assert.throws(() => selectPresentation({ kind: 'plan', data: { task_count: 2 }, rendering: { callouts: 'yes' } }), TypeError);
  assert.throws(() => selectPresentation({ kind: 'user-guide', data: { coverage_status: 'unknown' } }), TypeError);
  assert.deepEqual(OUTPUT_KINDS, ['task', 'delivery', 'requirement', 'user-guide', 'technical-doc', 'plan', 'spec']);
});

test('deriveTaskSignals reads task-format table columns and the None label', () => {
  assert.deepEqual(deriveTaskSignals(TASKS.blocked), {
    dependency_count: 1, waiting_dependencies: 1, waiting_tickets: 1, downstream: 0,
    blocking_confirmations: 1, open_confirmations: 0, work_item_count: 3, states: [],
    empty_sections: ['risks'], footer_items: 6,
  });
  const stateful = deriveTaskSignals(TASKS.stateful);
  assert.equal(stateful.waiting_tickets, 1, 'two rows on one ticket count once');
  assert.deepEqual(stateful.states, ['settlementStatus']);
  assert.equal(deriveTaskSignals(TASKS.large, { siblings: [TASKS.feConsumer] }).downstream, 1);
  const unsourced = { ...TASKS.stateful, states: [{ id: 'x', transitions: ['A>B'], source_refs: [] }] };
  assert.deepEqual(deriveTaskSignals(unsourced).states, [], 'states without source refs never draw a diagram');
});

test('presentationDrift reports PRESENTATION_STALE when data or config changes', () => {
  const input = inputFor(CASES[0]);
  const stored = selectPresentation(input);
  assert.deepEqual(presentationDrift(stored, input), { current: true, expected: stored, code: null });
  const drift = presentationDrift(stored, { ...input, thresholds: { compact_points: 1 } });
  assert.equal(drift.code, 'PRESENTATION_STALE');
  assert.equal(drift.expected.layout, 'standard');
});

test('thresholds reject inherited keys and presentation drift ignores object property order', () => {
  const input = inputFor(CASES[0]);
  assert.throws(() => selectPresentation({ ...input, thresholds: { constructor: 4 } }), TypeError);
  const expected = selectPresentation(input);
  const stored = Object.fromEntries(Object.entries(expected).reverse());
  assert.equal(presentationDrift(stored, input).current, true);
  assert.equal(presentationDrift({ ...stored, blocks: [...stored.blocks].reverse() }, input).code, 'PRESENTATION_STALE');
});

test('installed skills reach the presentation reference only at their own rendering step', async t => {
  const root = await mkdtemp(join(tmpdir(), 'presentation-consumer-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const load = (path) => readFile(new URL('../../' + path, import.meta.url), 'utf8');
  for (const [skills, refs] of [['.claude/skills', '.claude/_refs'], ['plugin/skills', 'plugin/_refs'], ['codex/skills', 'codex/skills/_refs']]) {
    const document = await load(refs + '/shared/output-presentation.md');
    assert.match(document, /^## Rendering capabilities$/m);
    const invocation = document.match(/^node <pack-root>\/(\S+) presentation - --root <target-root>$/m);
    assert.ok(invocation, 'the installed reference provides the complete invocation');
    const installedCLI = fileURLToPath(new URL('../../' + refs + '/../' + invocation[1], import.meta.url));
    const result = JSON.parse(execFileSync(process.execPath, [installedCLI, 'presentation', '-', '--root', root], {
      input: JSON.stringify({ kind: 'plan', data: { task_count: 3, phase_count: 1 } }), encoding: 'utf8',
    }));
    assert.equal(result.valid, true);
    assert.ok(result.result.blocks.some(b => b.id === 'ac-inline'));
    const product = await load(skills + '/sdcorejs-product/SKILL.md');
    const modes = [
      [refs + '/product/task-breakdown.md', /presentation.{0,4}1/],
      [refs + '/product/ticket-delivery.md', /presentation.{0,4}1/],
      [skills + '/sdcorejs-documentation/SKILL.md', /requirement records?.*user guides?.*technical doc/i],
      [skills + '/sdcorejs-spec/SKILL.md', /draft/i],
      [skills + '/sdcorejs-plan/SKILL.md', /draft/i],
    ];
    for (const [file, condition] of modes) {
      const source = await load(file);
      const triggers = source.split('\n').filter(line => line.includes('_refs/shared/output-presentation.md'));
      assert.equal(triggers.length, 1, file);
      assert.match(triggers[0], condition, file);
    }
    for (const mode of ['ticket-intake', 'ticket-delivery', 'task-breakdown']) assert.ok(product.includes('_refs/product/' + mode + '.md'));
    const execute = await load(skills + '/sdcorejs-execute-plan/SKILL.md');
    assert.match(execute, /extractContextBlock[\s\S]*?plan_context/);
    assert.match(execute, /spec_context/);
    assert.doesNotMatch(execute, /_refs\/shared\/output-presentation\.md/);
  }
});
