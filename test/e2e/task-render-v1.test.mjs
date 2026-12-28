import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RICH_NODE_TYPES_V1, renderTaskV1 } from '../../_refs/product/task-breakdown/task-render-v1.mjs';
import { deriveTaskSignals, selectPresentation, taskPresentationData } from '../../_refs/shared/output-presentation.mjs';
import { ALL_ON, TASKS } from './fixtures/output-presentation-fixtures.mjs';

function v1(key, rendering = ALL_ON, siblingKeys = []) {
  const task = TASKS[key];
  const siblings = siblingKeys.map((k) => TASKS[k]);
  return { task: { ...task, presentation: selectPresentation({ kind: 'task', data: taskPresentationData(task, { siblings }), rendering }) }, siblings };
}

const render = (key, options = {}) => {
  const { task, siblings } = v1(key, options.rendering, options.siblings);
  return renderTaskV1(task, { language: 'vi', siblings: [task, ...siblings], ...options.render });
};

function walk(nodes, visit) {
  for (const node of nodes) { visit(node); if (Array.isArray(node.content)) walk(node.content, visit); }
}

test('2a compact: status line, NOTE, no scope heading, checked-none summary', () => {
  const md = render('small');
  assert.match(md, /^## \[FE\] Hiển thị số hợp đồng đã chọn/u);
  assert.match(md, /`contracts\/CTR-430\/fe\/01` · \*\*2 điểm\*\* · Sẵn sàng · Gợi ý: Hà Phạm/u);
  assert.match(md, /> \[!NOTE\]\n> Code đã đọc ở `7c2e9b4`, cũ hơn 14 commit\./u);
  assert.doesNotMatch(md, /^### Phạm vi$/mu);
  assert.match(md, /\*\*Đã kiểm tra, không có:\*\* phụ thuộc, cần xác nhận, rủi ro/u);
  assert.doesNotMatch(md, /^Không có$/mu, 'the None label never stands alone');
});

test('2b blocked: CAUTION before WARNING, blocked status, meanwhile text', () => {
  const md = render('blocked');
  assert.match(md, /\*\*Bị chặn\*\*/u);
  assert.ok(md.indexOf('> [!CAUTION]') < md.indexOf('> [!WARNING]'));
  assert.match(md, /\*\*Cần chốt trước khi làm:\*\* Ngày ký hay ngày quyết toán\? — PO/u);
  assert.match(md, /Trong lúc chờ: Dựng component\./u);
});

test('2c stateful: Mermaid state diagram with capabilities, tables without', () => {
  const rich = render('stateful');
  assert.match(rich, /```mermaid\nstateDiagram-v2\n {2}direction LR\n {2}\[\*\] --> PENDING/u);
  const plain = render('stateful', { rendering: {} });
  assert.doesNotMatch(plain, /> \[!/u);
  assert.doesNotMatch(plain, /```mermaid/u);
  assert.match(plain, /\| Từ \| Đến \|/u);
  assert.match(plain, /\*\*Đang chờ BE-CTR-415:\*\*/u);
  assert.match(plain, /\*\*Cần chốt \(không chặn\):\*\* PARTIAL có hiển thị %\?/u);
});

test('2d lanes: reader headings in order, dependency graph with downstream task, folded reference', () => {
  const md = render('large', { siblings: ['feConsumer'] });
  const order = ['### Tổng quan · PO, quản lý', '### Triển khai · Dev', '### Kiểm thử · QA'].map((h) => md.indexOf(h));
  assert.ok(order.every((i) => i > -1));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.ok(md.indexOf('> [!CAUTION]') < md.indexOf('> [!WARNING]'));
  assert.match(md, /```mermaid\nflowchart LR[\s\S]*OPS-77[\s\S]*```/u);
  assert.ok(md.includes('SELF --> N1["FE Màn chọn lô quyết toán"]'), 'downstream sibling edge');
  assert.match(md, /<details>\n<summary><b>Tham chiếu<\/b><\/summary>/u);
  assert.doesNotMatch(md, /^### Rủi ro$/mu, 'risk is promoted to the CAUTION callout');
});

test('rendering is deterministic', () => {
  for (const key of ['small', 'blocked', 'stateful']) assert.equal(render(key), render(key));
});

test('checkbox_supported false renders plain bullets', () => {
  const md = render('blocked', { render: { checkbox_supported: false } });
  assert.doesNotMatch(md, /\[ \]/u);
  assert.match(md, /^- filter$/mu);
});

test('rich-json uses only RICH_NODE_TYPES_V1 and maps callouts and folds', () => {
  const { task, siblings } = v1('large', ALL_ON, ['feConsumer']);
  const nodes = renderTaskV1(task, { language: 'vi', format: 'rich-json', siblings: [task, ...siblings] });
  const types = new Set();
  const panels = [];
  walk(nodes, (node) => { types.add(node.type); if (node.type === 'panel') panels.push(node.attrs.panelType); });
  for (const type of types) assert.ok(RICH_NODE_TYPES_V1.includes(type), `${type} is allowed`);
  assert.deepEqual(panels, ['error', 'warning']);
  assert.ok(types.has('expand'));
  assert.ok(types.has('taskList'));
  const ids = [];
  walk(nodes, (node) => { if (node.type === 'taskList' || node.type === 'taskItem') ids.push(node.attrs?.localId); });
  assert.ok(ids.length > 0 && ids.every((id) => typeof id === 'string' && id.startsWith('contracts-ctr-440-be-01-')), 'ADF localId on every task node');
  assert.equal(new Set(ids).size, ids.length, 'localIds are unique');
  assert.deepEqual(renderTaskV1(task, { language: 'vi', format: 'rich-json', siblings: [task, ...siblings] }), nodes, 'rich output is deterministic');
});

test('a block in fallbacks never renders its rich form in rich-json', () => {
  const { task } = v1('blocked', { collapsible: true });
  const nodes = renderTaskV1(task, { language: 'vi', format: 'rich-json' });
  const types = new Set();
  walk(nodes, (node) => types.add(node.type));
  assert.equal(types.has('panel'), false);
});

test('invalid presentation or format throws TypeError', () => {
  assert.throws(() => renderTaskV1(TASKS.small), TypeError);
  assert.throws(() => renderTaskV1({ ...TASKS.small, presentation: { version: 2 } }), TypeError);
  const { task } = v1('small');
  assert.throws(() => renderTaskV1(task, { format: 'html' }), TypeError);
});

function editedTask(base, edits, fields = {}) {
  return { ...base, ...fields, sections: base.sections.map(section => ({
    ...section, content: Object.hasOwn(edits, section.key) ? edits[section.key] : section.content,
  })) };
}

function selectedTask(task, options = {}, rendering = ALL_ON) {
  return { ...task, presentation: selectPresentation({ kind: 'task', data: taskPresentationData(task, options), rendering }) };
}

test('a mapped ticket produces the same exact downstream edge in the graph and fallback', () => {
  const key = 'ORD-41';
  const dependency = TASKS.feConsumer.sections[0].content.split('\n').slice(0, 2).join('\n');
  const sibling = (title, cell, action) => editedTask(TASKS.feConsumer, {
    dependencies: dependency + '\n| API | API | available | ' + cell + ' | ' + action + ' |',
  }, { title });
  const options = { ticket_key: key, siblings: [
    sibling('Actual consumer', '[ORD-41](https://tracker.example/browse/ORD-41)', 'none'),
    sibling('Similar key', 'ORD-410', 'none'),
    sibling('Mention only', 'OTHER-4', 'speak to ORD-41'),
  ] };
  for (const rendering of [ALL_ON, {}]) {
    const task = selectedTask(TASKS.small, options, rendering);
    assert.equal(deriveTaskSignals(task, options).downstream, 1);
    const md = renderTaskV1(task, options);
    assert.match(md, /Actual consumer/u);
    assert.doesNotMatch(md, /Similar key|Mention only/u);
  }
});

test('valid GFM tables with optional outer pipes retain the same blockers, waiting and native Jira cells', () => {
  const task = structuredClone(TASKS.blocked);
  delete task.waiting_on;
  const table = (key, extra, omit) => {
    const original = task.sections.find(section => section.key === key).content;
    return (original + '\n' + extra).split('\n').map(line =>
      omit ? line.replace(/^\|/u, '').replace(/\|$/u, '').trim() : line).join('\n');
  };
  const make = omit => editedTask(task, {
    dependencies: [
      'Read this contract first.', '#### API dependencies',
      table('dependencies', '| Signed \\| preview | design | available | DS-29 | Copy the literal \\| |', omit),
      '#### Follow-up | verify', 'Keep the decision in the rollout notes.',
    ].join('\n'),
    confirmations: table('confirmations', '| Confirm tone? | Design | Keep blue | no |', omit),
  });
  const explicit = make(false), implicit = make(true);
  const signals = deriveTaskSignals(implicit);
  assert.equal(signals.waiting_dependencies, 1);
  assert.equal(signals.blocking_confirmations, 1);
  assert.equal(signals.open_confirmations, 1);
  assert.equal(signals.dependency_count, 2);
  assert.deepEqual(signals, deriveTaskSignals(explicit));
  const render = (raw, format) => renderTaskV1(selectedTask(raw), { format });
  assert.match(render(implicit, 'text'), /\*\*Blocked\*\*/u);
  assert.match(render(editedTask(implicit, { confirmations: 'None' }), 'text'), /\*\*Waiting on\*\*/u);
  const nodes = render(implicit, 'rich-json');
  assert.deepEqual(nodes, render(explicit, 'rich-json'));
  const tables = [], headings = [], paragraphs = [];
  walk(nodes, node => {
    const text = (node.content ?? []).map(span => span.text ?? '').join('');
    if (node.type === 'heading') headings.push(text);
    if (node.type === 'paragraph') paragraphs.push(text);
    if (node.type === 'table') tables.push(node.content.map(row => row.content.map(cell =>
      cell.content[0].content.map(span => span.text).join(''))));
  });
  assert.ok(tables.some(rows => rows.length === 3 && rows[2][0] === 'Signed | preview' && rows[2][4] === 'Copy the literal |'));
  assert.ok(tables.some(rows => rows.length === 3 && rows[2][0] === 'Confirm tone?'));
  assert.ok(headings.includes('Follow-up | verify'));
  assert.ok(paragraphs.includes('Read this contract first.'));
  assert.ok(paragraphs.includes('Keep the decision in the rollout notes.'));
});

test('only real GFM header and delimiter pairs outside code contribute task dependency rows', () => {
  const data = [
    '```markdown', 'A | Type | Status | Ticket', '- | - | - | -', 'Fake | API | waiting | WRONG-1', '```',
    '', 'A | Type | Status', '- | -', '| Text only | API | waiting | WRONG-2 |', '',
    'A | Type | Status | Ticket', ':-- | -- | -: | ---:', 'Real | API | waiting | ORD-1',
    '### Follow-up | policy', 'Ordinary text.', '',
    'A | Type | Status | Ticket', '- | - | - | -', 'Other | UI | available | ORD-2',
  ].join('\n');
  const task = editedTask(TASKS.small, { dependencies: data });
  const signals = deriveTaskSignals(task);
  assert.equal(signals.dependency_count, 2);
  assert.equal(signals.waiting_dependencies, 1);
  assert.equal(signals.waiting_tickets, 1);
});

test('a code-formatted Jira source link keeps its code and destination and discards incompatible emphasis', () => {
  const url = 'https://docs.example.com/source/invoice.ts';
  const raw = editedTask(TASKS.small, { sources: '**[`invoice.ts`](' + url + ')**' });
  const nodes = renderTaskV1(selectedTask(raw), { format: 'rich-json' });
  const linkedCode = [];
  walk(nodes, node => { if (node.type === 'text' && node.text === 'invoice.ts') linkedCode.push(node); });
  assert.equal(linkedCode.length, 1);
  assert.deepEqual(linkedCode[0].marks.map(mark => mark.type).sort(), ['code', 'link']);
  assert.equal(linkedCode[0].marks.find(mark => mark.type === 'link').attrs.href, url);
});

test('waiting and available dependencies and mixed confirmations retain evidence in text and Jira', () => {
  const raw = editedTask(TASKS.blocked, {
    dependencies: TASKS.blocked.sections.find(s => s.key === 'dependencies').content + '\n| signed schema | design | available | DS-29 | reuse signed schema |',
    confirmations: '| Ask | Owner | Assumption | Blocking |\n|---|---|---|---|\n| Delivery day? | Product | Retain UTC | yes |\n| Display color? | Design | Keep blue | no |',
  });
  for (const rendering of [ALL_ON, {}]) {
    const task = selectedTask(raw, {}, rendering);
    for (const format of ['text','rich-json']) {
      const view = renderTaskV1(task, { format });
      const visible = format === 'text' ? view : JSON.stringify(view);
      for (const value of ['signed schema','DS-29','reuse signed schema','Delivery day?', 'Product','Retain UTC','Display color?','Design','Keep blue']) {
        assert.ok(visible.includes(value), value);
      }
    }
  }
});

test('task previews retain header-only sources and evidence accompanying confirmation tables', () => {
  const url = 'https://docs.example.test/units';
  for (const status of ['yes', 'no']) {
    const raw = editedTask(TASKS.blocked, {
      sources: 'None',
      confirmations: ['| Question | Owner | Assumption | Blocking |', '|---|---|---|---|',
        `| Which unit? | PO | Pieces | ${status} |`, '', `Check the [decision record](${url}) before changing the unit.`].join('\n'),
    }, { meta: { ...TASKS.blocked.meta, source_refs: ['DEMO-10', 'PRD-CHAPTER-DELTA'] } });
    const task = selectedTask(raw);
    const markdown = renderTaskV1(task);
    for (const value of ['DEMO-10', 'PRD-CHAPTER-DELTA', `[decision record](${url})`, 'Which unit?']) {
      assert.ok(markdown.includes(value), value);
    }
    const rich = renderTaskV1(task, { format: 'rich-json' });
    const visible = [], links = [];
    walk(rich, node => {
      if (node.type === 'text') visible.push(node.text);
      for (const mark of node.marks ?? []) if (mark.type === 'link') links.push(mark.attrs.href);
    });
    for (const value of ['DEMO-10', 'PRD-CHAPTER-DELTA', 'Which unit?', 'decision record']) {
      assert.ok(visible.join(' ').includes(value), value);
    }
    assert.ok(links.includes(url));
  }
});

test('the visible label of a linked blocking flag selects the status and both previews retain its evidence', () => {
  const url = 'https://docs.example.test/rules/current';
  for (const [label, target, blocked] of [['Yes', url, true], ['Có', `<${url}>`, true], ['No', url, false],
    ['Yes', `${url} "Decision record"`, true], ['Yes', `<${url}> 'Decision record'`, true], ['No', `${url} (Decision record)`, false]]) {
    const link = `[${label}](${target})`;
    const source = editedTask(TASKS.small, { confirmations: [
      '| Question | Owner | Assumption | Blocking |', '|---|---|---|---|',
      `| Inventory unit? | Lea | Use pallets | ${link} |`,
    ].join('\n') });
    assert.equal(deriveTaskSignals(source).blocking_confirmations, Number(blocked), link);
    const task = selectedTask(source);
    const markdown = renderTaskV1(task);
    assert.equal(markdown.includes('**Blocked**'), blocked);
    assert.ok(markdown.includes(link));
    const links = [];
    walk(renderTaskV1(task, { format: 'rich-json' }), node => {
      if (node.text === label) links.push(...(node.marks ?? []).filter(mark => mark.type === 'link'));
    });
    assert.ok(links.some(mark => mark.attrs.href === url &&
      mark.attrs.title === (target.includes('Decision record') ? 'Decision record' : undefined)), link);
  }
});

test('checked criteria and work items become plain lists throughout when checkboxes are unsupported', () => {
  const raw = editedTask(TASKS.blocked, { done_criteria: '- [ ] Review state\n- [x] Validate links', work_items: '- [x] Keep names\n- [ ] Check report' });
  const task = selectedTask(raw);
  for (const format of ['text','rich-json']) {
    const view = renderTaskV1(task, { format, checkbox_supported: false });
    const visible = format === 'text' ? view : JSON.stringify(view);
    assert.doesNotMatch(visible, /\[[ xX]\]|"type":"taskList"/u);
    for (const name of ['Review state','Validate links','Keep names','Check report']) assert.ok(visible.includes(name));
  }
});

test('all GFM work-item markers select lanes and preserve checkbox state and source order in Jira', () => {
  const steps = Array.from({ length: 9 }, (_, i) => 'Step ' + (i + 1));
  for (const marker of ['+', '.', ')', '-', '*']) {
    const ordered = marker === '.' || marker === ')';
    const prefix = i => (ordered ? String(3 + i) : '') + marker + ' ';
    const work = steps.map((name, i) => prefix(i) + (i % 2 ? '[X] ' : '[ ] ') + name).join('\n');
    const raw = editedTask(TASKS.small, { work_items: work }, { meta: { ...TASKS.small.meta, size_points: 5 } });
    assert.equal(deriveTaskSignals(raw).work_item_count, 9, marker);
    const task = selectedTask(raw);
    assert.equal(task.presentation.layout, 'lanes', marker);
    assert.ok(renderTaskV1(task, { checkbox_supported: true }).includes(work));
    assert.ok(renderTaskV1(task, { checkbox_supported: false }).includes(steps.map((name, i) => prefix(i) + name).join('\n')));
    for (const checkbox_supported of [true, false]) {
      const nodes = renderTaskV1(task, { format: 'rich-json', checkbox_supported });
      const lists = [];
      walk(nodes, node => {
        if (['taskList', 'orderedList', 'bulletList'].includes(node.type) && node.content.length === 9) lists.push(node);
      });
      assert.equal(lists.length, 1, marker);
      const [list] = lists;
      assert.equal(list.type, checkbox_supported ? 'taskList' : ordered ? 'orderedList' : 'bulletList');
      if (!checkbox_supported && ordered) assert.equal(list.attrs.order, 3);
      const labels = [], states = [];
      walk(list.content, node => {
        if (node.type === 'text') labels.push(node.text);
        if (node.type === 'taskItem') states.push(node.attrs.state);
      });
      assert.deepEqual(labels, steps);
      assert.deepEqual(states, checkbox_supported ? steps.map((_, i) => i % 2 ? 'DONE' : 'TODO') : []);
    }
  }
});

test('plain ordered and unordered work items count while example checkboxes in a code fence stay literal', () => {
  const work = '+ Inspect scope\n1) Check data\n* Existing task\n\n~~~text\n+ [ ] Example only\n~~~';
  const raw = editedTask(TASKS.small, { work_items: work });
  assert.equal(deriveTaskSignals(raw).work_item_count, 3);
  const task = selectedTask(raw);
  assert.ok(renderTaskV1(task, { checkbox_supported: false }).includes('+ [ ] Example only'));
  const code = [];
  walk(renderTaskV1(task, { format: 'rich-json', checkbox_supported: false }), node => {
    if (node.type === 'codeBlock') code.push(node.content?.[0]?.text);
  });
  assert.ok(code.includes('+ [ ] Example only'));
});

test('rich task text contains native formatting and usable evidence links across lists and tables', () => {
  const raw = editedTask(TASKS.small, {
    tldr: 'Read **state** and ' + String.fromCharCode(96) + 'order_id' + String.fromCharCode(96) + '.',
    work_items: '- [ ] Read [guide](https://docs.example/guide)',
    rules_data: '| Evidence |\n|---|\n| [source](https://docs.example/source) |',
  });
  const nodes = renderTaskV1(selectedTask(raw), { format: 'rich-json' });
  const spans = [];
  walk(nodes, node => { if (node.type === 'text') spans.push(node); });
  assert.ok(spans.some(n => n.text === 'state' && n.marks?.some(m => m.type === 'strong')));
  assert.ok(spans.some(n => n.text === 'order_id' && n.marks?.some(m => m.type === 'code')));
  for (const name of ['guide','source']) {
    assert.ok(spans.some(n => n.text === name && n.marks?.some(m => m.type === 'link' && m.attrs.href === 'https://docs.example/' + name)));
  }
});

test('state diagrams only show sourced transitions and keep labels out of Mermaid syntax', () => {
  const unsafeLabel = 'Pending review\n%%{draft}%%';
  const states = [
    { id: 'status', transitions: [{ from: unsafeLabel, to: 'Done | reviewed' }], source_refs: ['PRD-4'] },
    { id: 'unproven', transitions: [{ from: 'Not evidenced', to: 'Other' }], source_refs: [] },
  ];
  const task = selectedTask({ ...TASKS.stateful, states });
  const diagram = renderTaskV1(task).match(/```mermaid\n([\s\S]*?)\n```/u)[1];
  assert.doesNotMatch(diagram, /\[\*\]\s*-->|^%%|Not evidenced/mu);
  assert.match(diagram, /Pending review/u);
  assert.match(diagram, / --> /u);
  const fallback = renderTaskV1(selectedTask({ ...TASKS.stateful, states }, {}, {}));
  assert.doesNotMatch(fallback, /Not evidenced/u);
  assert.match(fallback, /Done \\\| reviewed/u);
});

test('lanes preserve acceptance rows and unstructured content without claiming a test layer', () => {
  const raw = editedTask(TASKS.large, {
    done_criteria: '- [ ] AC-001 Show totals\n- [x] AC-002 Retain order',
    dependencies: 'A signed price list must be supplied by Finance.',
    confirmations: 'The account owner must confirm the recipient.',
  });
  const md = renderTaskV1(selectedTask(raw));
  const qa = md.slice(md.indexOf('### Testing · QA'),md.indexOf('<details>'));
  assert.match(qa, /\| AC \|/u);
  assert.match(qa, /AC-001.*Show totals/u);
  assert.match(qa, /AC-002.*Retain order/u);
  assert.doesNotMatch(qa, /unit-test|browser-e2e|api-e2e/u);
  assert.ok(md.includes('A signed price list must be supplied by Finance.'));
  assert.ok(md.includes('The account owner must confirm the recipient.'));
});
