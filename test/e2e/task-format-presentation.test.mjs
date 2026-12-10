import { test } from 'node:test';
import { createHash } from 'node:crypto';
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


test('task prerequisites appear after confirmations in flat and all v1 task payloads', () => {
  const base = { ...TASKS.small, sections: TASKS.small.sections.map(section =>
    section.key === 'confirmations' ? { ...section, content: 'Confirm which sandbox to use.' } : section) };
  const row = { type: 'permission', content: 'Grant the demo-reader role', env: 'sandbox',
    owner: 'QA team', status: 'pending', blocks_test: true, ac_refs: ['AC-001'] };
  for (const layout of [null, 'compact', 'standard', 'lanes', 'work-first']) {
    const [selected] = withPresentation([base]);
    const task = layout ? { ...selected, presentation: { ...selected.presentation, layout } } : base;
    for (const [language, title, checked] of [['en', 'Test prerequisites', /checked.+no test prerequisites|checked.+none required/iu],
      ['vi', 'Chuẩn bị trước khi test', /đã kiểm.+không cần chuẩn bị/iu]]) {
      for (const format of ['text', 'rich-json']) {
        const render = extra => renderTask({ ...task, ...extra }, { language, format });
        const historical = JSON.stringify(render({}));
        const populated = render({ test_prerequisites: [row] });
        const output = JSON.stringify(populated);
        assert.ok(!historical.includes(title), layout);
        assert.ok(output.indexOf(title) > output.indexOf('Confirm which sandbox to use.'), String(layout) + ' ' + format);
        for (const value of [row.content, row.env, row.owner, 'AC-001']) assert.ok(output.includes(value), value);
        if (format === 'rich-json') {
          const visit = (nodes) => nodes.flatMap(node => [node, ...visit(node.content ?? [])]);
          const table = visit(populated).find(node => node.type === 'table' && JSON.stringify(node).includes(row.content));
          assert.ok(table && table.content.every(line => line.content.length === 7), layout);
          const literal = 'DEMO_READER | [mock](https://example.test)';
          const native = render({ test_prerequisites: [{ ...row, content: literal }] });
          const literalCell = visit(native).find(node => node.text === literal);
          assert.ok(literalCell && !literalCell.marks, 'Jira displays inert plain text in each prerequisite cell');
        }
        const empty = JSON.stringify(render({ test_prerequisites: [] }));
        assert.match(empty, checked);
        assert.doesNotMatch(historical, checked);
      }
    }
  }
});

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

const taskSections = ['tldr', 'context', 'scope', 'work_items', 'rules_data', 'done_criteria',
  'dependencies', 'confirmations', 'risks', 'estimate', 'sources', 'traceability'];
const workFirst = { ...ALL_ON, presentation: 1, task_layout: 'work-first' };
function assignedTask(sequence, values = {}, role = 'fe') {
  const fields = {
    tldr: 'Reviewers see the approval date on the request list.',
    work_items: '- Show the approval date after the request number.',
    rules_data: '| Field | Display |\n|---|---|\n| reviewedAt | An em dash for null |',
    done_criteria: '- C-02: An empty date shows an em dash.',
    ...values,
  };
  return {
    title: 'Display the approval date', meta: {
      task_id: 'demo/EX-2/' + role + '/' + sequence, role, source_refs: ['Example specification, table 2'],
      size_points: 1, confidence: { level: 'verified', ref: 'a1b2c3d', date: '2026-12-01' },
      suggested_assignee: 'Unassigned', unassigned_reason: 'Assign this item at planning.',
    },
    sections: taskSections.map(key => ({ key, content: fields[key] ?? 'None' })),
    covers: ['C-02'], breakdown: { ui_surface: 1, logic_complexity: 0, integration: 0, unknowns: 0, test_effort: 0, regression_risk: 0 },
  };
}

function qualityDocument(tasks, scope = {}, stage = 'draft') {
  const coverage = { requirements: [{ id: 'C-02', type: 'acceptance-criterion' }], roles: [...new Set(tasks.map(task => task.meta.role))] };
  const data = { ...dataOf(tasks), project_slug: 'demo', scope: 'request-list', language: 'en', coverage, tombstones: [], tickets: {} };
  const input = { project_slug: data.project_slug, scope: data.scope, stage, inventory: { ...coverage, ...scope } };
  return validateTasksDocument(renderTasksDocument({ data }), input);
}

test('subtask quality reports source gaps and repeated prose without blocking drafts or proposals', () => {
  const repeated = 'Review both screens against the specification before completing this item.';
  const unavailable = 'The API specification did not respond during the initial source check.';
  const tasks = ['01', '02', '03'].map(sequence => assignedTask(sequence, {
    tldr: 'Display the approval date', work_items: 'Display the approval date', scope: repeated,
    done_criteria: 'The date is available.', sources: unavailable,
    rules_data: '| Field | Meaning |\n|---|---|\n| reviewedAtOld | Date |',
  }));
  const source = { source_ref: 'Example specification, table 2', criteria: ['C-02'], fields: ['reviewedAt'], api_operations: ['GET /example/requests'] };
  const inventory = { task_sources: { [tasks[0].meta.task_id]: source }, unread_sources: [unavailable] };
  for (const stage of ['draft', 'proposal']) {
    const result = qualityDocument(tasks, inventory, stage);
    assert.deepEqual(result.errors, []);
    const codes = new Set(result.warnings.map(row => row.code));
    for (const code of ['SECTION_ECHO', 'SCOPE_BOILERPLATE', 'RUN_FACT_IN_TASK', 'AC_SOURCE_ID',
      'API_UNSPECIFIED', 'FIELDS_UNLISTED', 'GENERIC_WORK_ITEM', 'SIBLING_SCOPE']) {
      assert.ok(codes.has(code), code);
    }
    assert.ok(result.warnings.every(row => row.path.startsWith('tasks[') && row.message));
  }
});

test('subtask quality uses confirmed source scope and preserves common controls and cross-role coverage', () => {
  const work = '- Show the approval date from GET /example/requests and the reviewedAt field.';
  const common = 'Include the approved keyboard and contrast checks for this shared control.';
  const tasks = ['fe', 'qc'].map(role => assignedTask('01', { work_items: work, scope: common }, role));
  tasks.push(assignedTask('02', { work_items: 'Edit the empty-state copy.', scope: common }));
  const source = { source_ref: 'Example specification, table 2', criteria: ['C-02'], fields: ['reviewedAt'], api_operations: ['GET /example/requests'] };
  const result = qualityDocument(tasks, { task_sources: { [tasks[0].meta.task_id]: source }, shared_checks: [common] });
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.warnings, []);
  const distinct = tasks.map(task => structuredClone(task));
  distinct[0].sections.find(section => section.key === 'done_criteria').content = '- C-020: An empty date shows an em dash.';
  const wrong = qualityDocument(distinct, { task_sources: { [tasks[0].meta.task_id]: source } });
  assert.ok(wrong.errors.some(issue => issue.code === 'AC_SOURCE_ID' && issue.path.endsWith('done_criteria')));
  assert.ok(qualityDocument([assignedTask('01', { work_items: 'Update empty-state copy.' })]).valid);
});

test('work-first task renders actionable blocks in the same order in Markdown and ADF and pins old selections', () => {
  const task = assignedTask('01', {
    context: '| Detail |\n|---|\n| Display the approval date |', scope: 'In scope: date formatting.\nOut of scope: backfill in EX-3.',
    confirmations: '| Question | Owner | Assumption | Blocking |\n|---|---|---|---|\n| Time zone? | Product | UTC | no |',
    dependencies: '| Item | Type | Status | Ticket | Can start |\n|---|---|---|---|---|\n| GET /example/requests | API | waiting | EX-3 | Work on the layout |',
    sources: 'The source snapshot did not contain a note about old dates.',
  });
  task.meta.confidence.ref = 'The source snapshot did not contain old dates.';
  const selection = rendering => selectPresentation({ kind: 'task', data: taskPresentationData(task), rendering });
  const historical = { ...task, presentation: selection(ALL_ON) };
  const updated = { ...task, presentation: selection(workFirst) };
  assert.equal(updated.presentation.layout, 'work-first');
  assert.equal(updated.presentation.blocks.some(({ id }) => id === 'waiting-alert'), false);
  const md = renderTask(updated);
  const headings = ['### Goal', '### Work items', '### Done when', '### Dependencies', '### Confirmations', '### Out of scope'];
  for (const name of headings) assert.ok(md.includes(name), name);
  assert.deepEqual(headings.map(name => md.indexOf(name)), headings.map(name => md.indexOf(name)).sort((a,b) => a-b));
  assert.match(md, /\| C-02 \| An empty date shows an em dash\. \|/u);
  assert.match(md, /In scope: date formatting/u);
  assert.match(md, /reviewedAt/u);
  assert.match(md, /Work on the layout/u);
  assert.doesNotMatch(md, /\[!WARNING\]|### Context|Checked, none|Ready\s*$/mu);
  assert.equal(md.match(/Display the approval date/gu).length, 1);
  const rich = renderTask(updated, { format: 'rich-json' });
  const titles = rich.filter(n => n.type === 'heading').map(n => n.content[0].text);
  const expected = headings.map(h => h.slice(4));
  assert.deepEqual(titles.filter(t => expected.includes(t)), expected);
  assert.ok(rich.some(node => node.type === 'expand'));
  assert.ok(!JSON.stringify(rich).includes('"text":"The source snapshot did not contain old dates.","marks":[{"type":"code"}]'));
  assert.equal(renderTask(historical).startsWith('## Display the approval date'), true);
  assert.equal(renderTask(historical).includes('### Goal'), false);
});

test('work-first separates blocked, partial and unknown progress and limits code marks to identifiers', () => {
  const header = '| Item | Type | Status | Ticket | Can start |\n|---|---|---|---|---|';
  for (const [status, canStart, blocked] of [['waiting', 'None', true], ['waiting', '—', false],
    ['waiting', 'Cannot start until the data owner delivers the schema.', true],
    ['waiting', 'N/A', false], ['available', 'None', false], ['no owner', 'Prepare UI first', false]]) {
    const task = assignedTask('01', { dependencies: header + '\n| API | API | ' + status + ' | EX-3 | ' + canStart + ' |',
      sources: '`The source did not contain any records for this case.` and `reviewedAt`.' });
    task.presentation = selectPresentation({ kind: 'task', data: taskPresentationData(task), rendering: workFirst });
    const md = renderTask(task);
    assert.equal(md.includes('[!WARNING]'), blocked, status + '/' + canStart);
    if (canStart === 'N/A' || canStart === '—') assert.match(md, /start impact unconfirmed/u);
    assert.ok(md.includes('reviewedAt'));
    const rich = renderTask(task, { format:'rich-json' });
    const inline = [];
    function collect(node) {
      if (node.type === 'text' && node.marks?.some(mark => mark.type === 'code')) inline.push(node.text);
      node.content?.forEach(collect);
    }
    rich.forEach(collect);
    assert.ok(inline.includes('reviewedAt'));
    assert.ok(!inline.includes('The source did not contain any records for this case.'));
  }
});

test('work-first names the dependency that prevents starting even when another dependency permits some work', () => {
  for (const other of ['Prepare the UI', '—']) {
    const task = assignedTask('01', { dependencies: [
      '| Item | Type | Status | Ticket | Can start |',
      '|---|---|---|---|---|',
      '| Sample CSV | Data | no owner | EX-2 | ' + other + ' |',
      '| Signed schema | API | waiting | EX-1 | None |',
      '| Ready config | Config | available | EX-3 | None |',
    ].join('\n') });
    const data = taskPresentationData(task);
    assert.equal(data.start_impact, 'blocked');
    task.presentation = selectPresentation({ kind: 'task', data, rendering: workFirst });
    const md = renderTask(task);
    assert.ok(md.includes('[!WARNING]'));
    assert.equal(md.split('\n').find(line => line.includes('**Blocked:**'))?.trim(), '> **Blocked:** Signed schema');
  }
});

test('legacy and saved v1 Markdown and ADF keep the tag 1.1.5 bytes', () => {
  const historical = TASKS.blocked;
  const selected = { ...historical, presentation: selectPresentation({
    kind: 'task', data: taskPresentationData(historical), rendering: ALL_ON,
  }) };
  const expected = [
    ['145411393718c0d21c1685e203c6ba3b0687a068de62874bfbf9682119ccbb7c', 'c023351ea2f96b347493297b0fada04554990e6431acbbb16cf3ae43fc27dfb6'],
    ['53f32eb3da673fff75197766cfee2c0be8d7eb19d2de83b52a4afcc6f459537b', '09008ca79ab41af93f4e1bb4b076b6a071c2fb4064cca2c21f64baced37c6e9e'],
  ];
  [historical, selected].forEach((task, index) => {
    for (const [i, format] of ['text', 'rich-json'].entries()) {
      const body = renderTask(task, { language: 'vi', format });
      const digest = createHash('sha256').update(typeof body === 'string' ? body : JSON.stringify(body)).digest('hex');
      assert.equal(digest, expected[index][i]);
    }
  });
});

test('work-first preserves overlapping source IDs, example code and multiple scope boundaries', () => {
  const task = assignedTask('01', {
    scope: 'In scope: preview.\n' + ['```text', 'Out of scope: quoted example, not a boundary', '```'].join('\n') +
      '\nOut of scope: backfill.\nIn scope: keyboard navigation.',
    done_criteria: '- [x] C-02: A real approved date is formatted.',
    sources: 'Run `select distinct field from example`. See `The source could not be read by the adapter.`',
  });
  task.covers = ['C', 'C-02'];
  task.presentation = selectPresentation({ kind: 'task', data: taskPresentationData(task), rendering: workFirst });
  const md = renderTask(task);
  assert.match(md, /\| C-02 \| A real approved date is formatted\. \| Done \|/u);
  assert.ok(md.includes(['```text', 'Out of scope: quoted example, not a boundary', '```'].join('\n')));
  assert.ok(md.includes('`select distinct field from example`'));
  assert.ok(!md.includes('`The source could not'));
  assert.ok(md.includes('In scope: keyboard navigation.'));
});

test('subtask quality treats concrete names as work and returns structural errors for malformed candidates', () => {
  const task = assignedTask('01', { work_items: '- Implement the feature flag that hides the approval date for archived records.' });
  assert.deepEqual(qualityDocument([task]).warnings, []);
  task.meta.task_id = 7;
  const result = qualityDocument([task]);
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(issue => issue.path.includes('task_id')));
});

test('work-first reports a separate waiting ticket and preserves literal commands in task notes', () => {
  const task = assignedTask('01', {
    dependencies: '| Item | Type | Status | Ticket | Can start |\n|---|---|---|---|---|\n| Data | API | waiting | EX-3 | Define layout |',
    sources: '`acme validate invoice record` and `Update the search results when a filter changes.`',
  });
  task.waiting_on = 'EX-4';
  task.presentation = selectPresentation({ kind: 'task', data: taskPresentationData(task), rendering: workFirst });
  const md = renderTask(task, { language: 'vi' });
  assert.match(md, /### Làm gì/u);
  assert.match(md, /### Đợi gì/u);
  assert.match(md, /EX-4/u);
  assert.match(md, /Có thể bắt đầu một phần/u);
  assert.ok(md.includes('`acme validate invoice record`'));
  assert.ok(!md.includes('`Update the search results'));
});
