import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTasksDocument, renderTask, renderTasksDocument, validateTasksDocument } from '../../_refs/product/task-breakdown/task-format.mjs';
import { MACHINE_DATA_MARKER } from '../../_refs/shared/context-block.mjs';
import { selectPresentation, taskPresentationData } from '../../_refs/shared/output-presentation.mjs';
import { ALL_ON, TASKS } from './fixtures/output-presentation-fixtures.mjs';

const legacyTasks = [TASKS.blocked, TASKS.stateful];
const withPresentation = (tasks) => tasks.map((task) => ({
  ...task,
  presentation: selectPresentation({ kind: 'task', data: taskPresentationData(task, { siblings: tasks }), rendering: ALL_ON }),
}));
const dataOf = (tasks) => ({
  schema_version: 1, project_slug: 'contracts', scope: 'ctr-412', language: 'vi', title: 'CTR-412',
  updated_at: '2026-12-01T00:00:00Z', redaction_applied: true, tasks,
});
const expectedRendered = (tasks) => tasks.map((task) => renderTask(task, { language: 'vi', siblings: tasks })).join('\n\n');

test('tasks without presentation keep the current renderer', () => {
  const md = renderTask(TASKS.blocked, { language: 'vi' });
  assert.match(md, /^## contracts\/CTR-433\/fe\/01 · \[FE\] Lọc danh sách/u);
  assert.match(md, /### 1\. TL;DR/u);
  const doc = renderTasksDocument({ data: dataOf(legacyTasks) });
  assert.equal(doc.includes(MACHINE_DATA_MARKER), false);
  assert.equal(parseTasksDocument(doc).rendered, expectedRendered(legacyTasks));
});

for (const collapsible of [true, false]) {
  test(`presentation v1 round trip, collapsible = ${collapsible}`, () => {
    const tasks = withPresentation([TASKS.large, TASKS.blocked, TASKS.feConsumer].slice(0, 2));
    const doc = renderTasksDocument({ data: dataOf(tasks), rendering: { collapsible } });
    assert.ok(doc.includes(MACHINE_DATA_MARKER));
    assert.equal(doc.includes('<details>\n<summary>Dữ liệu máy</summary>'), collapsible);
    const parsed = parseTasksDocument(doc);
    assert.deepEqual(parsed.errors, []);
    assert.equal(parsed.rendered, expectedRendered(tasks));
    assert.deepEqual(parsed.data, JSON.parse(JSON.stringify(dataOf(tasks))));
  });
}

test('v1 heading drops task_id and parse still finds the first task', () => {
  const tasks = withPresentation([TASKS.small]);
  const doc = renderTasksDocument({ data: dataOf(tasks), rendering: ALL_ON });
  assert.match(doc, /\n## \[FE\] Hiển thị số hợp đồng đã chọn trên thanh thao tác\n/u);
  assert.ok(parseTasksDocument(doc).rendered.startsWith('## [FE] Hiển thị số hợp đồng'));
});

test('a marker in a legacy document cannot discard changes before its data block', () => {
  const data = dataOf(legacyTasks);
  const doc = renderTasksDocument({ data });
  const modified = doc.replace('```json sdcorejs-task-breakdown', MACHINE_DATA_MARKER + '\n\nChanged by hand.\n\n```json sdcorejs-task-breakdown');
  assert.match(parseTasksDocument(modified).rendered, /Changed by hand\./u);
});

test('v1 parses repeated task titles after the exact stored preamble and assignment notes', () => {
  const tasks = withPresentation([TASKS.small, TASKS.blocked]);
  tasks[1] = { ...tasks[1], title: tasks[0].title };
  tasks[0] = { ...tasks[0], meta: { ...tasks[0].meta, suggested_assignee: 'Unassigned', unassigned_reason: 'All matching people are booked.' } };
  const data = { ...dataOf(tasks), preamble: 'Earlier example\n\n## ' + tasks[0].title + '\n\nA sample with the same title.' };
  const doc = renderTasksDocument({ data });
  const parsed = parseTasksDocument(doc);
  assert.deepEqual(parsed.errors, []);
  assert.equal(parsed.rendered, expectedRendered(tasks));
  const unrelated = doc.replace('A sample with the same title.', 'Different preamble.');
  assert.ok(parseTasksDocument(unrelated).errors.length > 0);
});

test('v1 machine data has one generated wrapper with no extra human text or write plan outside it', () => {
  const data = dataOf(withPresentation([TASKS.small]));
  const plan = { run_id: 'trial', ops: [] };
  for (const collapsible of [false, true]) {
    const doc = renderTasksDocument({ data, rendering: { collapsible }, write_plans: [plan] });
    const boundary = '\n\n```json sdcorejs-task-breakdown';
    const wrong = [
      doc.replace(MACHINE_DATA_MARKER, '<!-- other -->'),
      doc.replace(MACHINE_DATA_MARKER, MACHINE_DATA_MARKER + '\n\n' + MACHINE_DATA_MARKER),
      doc.replace(boundary, '\n\nChanged by hand.' + boundary),
      doc.replace('\n\n```json sdcorejs-write-plan', '\n\nUntracked note\n\n```json sdcorejs-write-plan'),
      doc + '\nUntracked note\n',
    ];
    if (collapsible) wrong.push(doc.replace('\n\n</details>\n', '\n'), doc + '</details>\n');
    for (const modified of wrong) {
      assert.ok(parseTasksDocument(modified).errors.length > 0, modified.slice(modified.lastIndexOf(MACHINE_DATA_MARKER), modified.indexOf(boundary)));
    }
    assert.deepEqual(parseTasksDocument(doc).errors, []);
    assert.deepEqual(parseTasksDocument(doc).write_plans, [plan]);
  }
});

test('a fenced task-data example in the v1 preamble cannot replace or duplicate the actual machine block', () => {
  const tasks = withPresentation([TASKS.small]);
  const example = ['````markdown', '```json sdcorejs-task-breakdown', '{"example": true}', '```', '````'].join('\n');
  const data = { ...dataOf(tasks), preamble: example };
  const doc = renderTasksDocument({ data });
  assert.deepEqual(parseTasksDocument(doc).errors, []);
  assert.deepEqual(parseTasksDocument(doc).data, data);
});

test('v1 documents and validation use the same checkbox capability as the ticket renderer', () => {
  const tasks = withPresentation([TASKS.blocked]);
  const data = dataOf(tasks);
  const rendering = { checkbox_supported: false };
  const doc = renderTasksDocument({ data, rendering });
  const expected = renderTask(tasks[0], { language: data.language, siblings: tasks, checkbox_supported: false });
  assert.equal(parseTasksDocument(doc).rendered, expected);
  const mismatches = (config) => validateTasksDocument(doc, { project_slug: data.project_slug, scope: data.scope, rendering: config }).errors.filter(({ code }) => code === 'RENDER_MISMATCH');
  assert.equal(mismatches(rendering).length, 0);
  assert.equal(mismatches({ checkbox_supported: true }).length, 1);
});
