import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BLOCK_IDS, CALLOUT_ORDER, DEFAULT_THRESHOLDS, OUTPUT_KINDS,
  deriveTaskSignals, presentationDrift, selectPresentation, taskPresentationData,
} from '../../_refs/shared/output-presentation.mjs';
import { ALL_ON, CASES, TASKS } from './fixtures/output-presentation-fixtures.mjs';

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
