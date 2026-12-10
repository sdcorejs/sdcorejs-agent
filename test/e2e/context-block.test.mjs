import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { parse } from 'yaml';
import { selectPresentation } from '../../_refs/shared/output-presentation.mjs';
import {
  MACHINE_DATA_MARKER, extractContextBlock, findFencedBlocks, humanTextEnd, machineDataWrapper,
} from '../../_refs/shared/context-block.mjs';

const context = 'plan_context:\n  schema_version: 2\n  task_count: 3';
const block = (body, info = 'yaml') => `\`\`\`${info}\n${body}\n\`\`\``;

test('published spec and plan draft templates keep their review sections and exactly one unchanged context at the end', async () => {
  const sources = [
    { file: 'skills/shared/sdlc/02-spec.md', key: 'spec_context', sha: 'ff7f57086b50e68aa6af3e7d2fd910bf79f81a94feab292495e404913a1fec81',
      headings: ['Problem & Goals', 'Requirements', 'Decisions', 'Assumptions', 'Architecture gate classification', 'Non-goals',
        'Architecture', 'Stack profile and technology assumptions', 'File structure', 'Acceptance criteria', 'Risks & mitigations', 'Out of scope (deferred)'] },
    { file: '_refs/sdlc/plan-template.md', key: 'plan_context', sha: '1950cddfb7443e2cbdb410ee03573a60d7c6dfc7b7f8fef8c5beb0bd8b41b74e',
      headings: ['Scope', 'Execution context', 'Tasks', 'Acceptance mapping', 'Verification'] },
  ];
  for (const { file, key, sha, headings } of sources) {
    const source = await readFile(new URL('../../' + file, import.meta.url), 'utf8');
    const drafts = findFencedBlocks(source).filter(b => b.info === 'markdown' && extractContextBlock(b.raw, key).ok);
    assert.equal(drafts.length, 1, file);
    const draft = drafts[0].raw;
    const match = extractContextBlock(draft, key);
    // A move in the draft is independent of the originating contract fields.
    assert.equal(createHash('sha256').update(match.block.raw).digest('hex'), sha, key);
    for (const header of headings) assert.ok(draft.slice(0, match.block.index).split('\n').includes('## ' + header), file + ' / ' + header);
    assert.match(draft.slice(match.block.end).trim(), /^<\/details>$/);
    assert.ok(draft.slice(0, match.block.index).includes('<summary>' + key + '</summary>'), file);
    const plain = draft.replace(/<details>\s*<summary>[^<]+<\/summary>/, '## Machine data').replace(/<\/details>\s*$/, '');
    assert.equal(extractContextBlock(plain, key).block.raw, match.block.raw);
    const duplicate = draft + '\n\n' + block(match.block.raw);
    assert.equal(extractContextBlock(duplicate, key).code, 'CONTEXT_BLOCK_DUPLICATE');
  }
});

test('file-backed draft examples recover actual approval flags, phase counts and manual AC evidence', async () => {
  const doc = async name => readFile(new URL('../../docs/output-presentation/examples/' + name + '.md', import.meta.url), 'utf8');
  for (const [name, counts, matrix] of [['plan-small', [3, 1], false], ['plan-large', [6, 3], true]]) {
    const markdown = await doc(name);
    const extracted = extractContextBlock(markdown, 'plan_context');
    const { plan_context: data } = parse(extracted.block.raw);
    assert.deepEqual([data.task_count, data.phase_count], counts);
    const approval_required = ['dependency_changes', 'env_changes', 'migration_changes'].filter(key => data[key].approval_required);
    const selection = selectPresentation({ kind: 'plan', data: { ...data, approval_required, parallel_allowed: data.parallel_candidates?.allowed } });
    const ids = selection.blocks.map(b => b.id);
    assert.equal(ids.includes('separate-approval'), matrix);
    assert.equal(ids.includes('task-diagram'), markdown.includes('```mermaid'));
    assert.equal(ids.includes('ac-matrix'), matrix);
    assert.equal(ids.includes('ac-inline'), !matrix);
    assert.deepEqual(extractContextBlock(markdown.slice(0, extracted.block.index), 'plan_context'), { ok: false, code: 'CONTEXT_BLOCK_MISSING' });
  }
  const markdown = await doc('spec-draft');
  const { spec_context: data } = parse(extractContextBlock(markdown, 'spec_context').block.raw);
  const selection = selectPresentation({ kind: 'spec', data: { ...data, architecture_gate_status: data.architecture_gate.status } });
  assert.equal(data.approval.approved, false);
  assert.equal(data.manual_criteria_count, 1);
  assert.ok(selection.blocks.some(b => b.id === 'ac-table') && selection.blocks.some(b => b.id === 'manual-criteria'));
  assert.match(markdown, /^\|.*AC-004.*\|/mu);
});

test('plan_context is found at the top, at the end, or inside <details>', () => {
  const top = `# Plan\n\n${block(context)}\n\n## Tasks\n\n1. TASK-001`;
  const end = `# Plan\n\n## Tasks\n\n1. TASK-001\n\n${block(context)}\n`;
  const folded = `# Plan\n\n## Tasks\n\n<details>\n<summary>plan_context</summary>\n\n${block(context)}\n\n</details>\n`;
  for (const doc of [top, end, folded]) {
    const result = extractContextBlock(doc, 'plan_context');
    assert.equal(result.ok, true);
    assert.equal(result.block.raw, context);
  }
});

test('other YAML blocks, comments and languages are ignored', () => {
  const doc = [
    block('decision_coverage:\n  revision: 1'),
    block('# generated\nplan_context:\n  task_count: 1'),
    block('plan_context:\n  task_count: 9', 'json'),
  ].join('\n\n');
  const result = extractContextBlock(doc, 'plan_context');
  assert.equal(result.ok, true);
  assert.match(result.block.raw, /task_count: 1/u);
});

test('missing and duplicate blocks are reported, never guessed', () => {
  assert.deepEqual(extractContextBlock('# Plan', 'plan_context'), { ok: false, code: 'CONTEXT_BLOCK_MISSING' });
  const twice = `${block(context)}\n\n${block(context)}`;
  assert.deepEqual(extractContextBlock(twice, 'plan_context'), { ok: false, code: 'CONTEXT_BLOCK_DUPLICATE', count: 2 });
  assert.throws(() => extractContextBlock('x', 'Plan Context'), TypeError);
});

test('indented Markdown fences recover the same context and count as a second visible copy', () => {
  for (const name of ['spec_context', 'plan_context']) {
    const yaml = `---\n# draft\n${name}:\n  approval:\n    approved: false`;
    const plain = block(yaml);
    for (const spaces of [1, 2, 3]) {
      const indented = plain.split('\n').map(line => ' '.repeat(spaces) + line).join('\r\n');
      const result = extractContextBlock(indented, name);
      assert.equal(result.ok, true, `${name} at indent ${spaces}`);
      assert.equal(result.block.raw, yaml);
      assert.deepEqual(parse(result.block.raw), parse(yaml));
      assert.deepEqual(extractContextBlock(`${plain}\n\n${indented}`, name),
        { ok: false, code: 'CONTEXT_BLOCK_DUPLICATE', count: 2 });
    }
    const codeSample = plain.split('\n').map(line => '    ' + line).join('\n');
    assert.equal(extractContextBlock(codeSample, name).code, 'CONTEXT_BLOCK_MISSING');
  }
});

test('list-item examples do not provide or shadow the top-level Plan context', () => {
  const sample = block('plan_context:\n  task_count: 99');
  const real = block(context);
  for (const [intro, indent] of [
    ['- Documentation example', 2], ['+ Example\n\n', 2], ['* Wrapped\nlazy continuation', 2],
    ['1. Ordered example', 3], ['2) Ordered example', 3], [' - Indented marker', 3],
    ['- Parent\n  - Child\n\n  More in the parent', 2], ['-     Indented code', 2], ['-', 2],
    ['- > Quoted paragraph\nlazy continuation', 2], ['> Quoted paragraph\nlazy continuation\n2) Ordered item', 3],
  ]) {
    const example = sample.split('\n').map(line => ' '.repeat(indent) + line).join('\r\n');
    const listed = intro.replaceAll('\n', '\r\n') + '\r\n' + example;
    assert.deepEqual(findFencedBlocks(listed, { sourceOffsets: true, includeUnclosed: true }), [], intro);
    const source = listed + '\r\n\r\n' + real.replaceAll('\n', '\r\n');
    assert.deepEqual(extractContextBlock(source, 'plan_context').block?.raw, context, intro);
    const [visible] = findFencedBlocks(source, { sourceOffsets: true });
    assert.equal(source.slice(visible.index, visible.end), real.replaceAll('\n', '\r\n'));
  }
});

test('standalone indented Plan contexts remain visible after list boundaries and ordinary prose', () => {
  for (const [intro, indent] of [
    ['- Item', 1], ['2) Item', 2], ['-  Wider item', 2], ['-\tTab padding', 3],
    ['- Item\n\nIndependent paragraph', 2], ['- Item\n  ```text\n  Sample\n  ```\nIndependent paragraph', 2],
    ['- <!-- list comment', 1], ['- Example\n  <!-- list comment', 1],
    ['- Item\n  <!--\n  Comment body\nIndependent paragraph', 2],
    ['* * *', 2], ['Text\n2. Ordinary continuation', 3], ['Text\n-', 2], ['-', 1],
    ['-\n', 2], ['    - Code sample', 2], ['2. Prefix\n3. Sibling', 2],
  ]) {
    const real = block(context).split('\n').map(line => ' '.repeat(indent) + line).join('\n');
    const found = extractContextBlock(intro + '\n' + real, 'plan_context');
    assert.equal(found.block?.raw, context, intro);
  }
});

test('a fence inside a longer outer fence belongs to the outer block', () => {
  const template = `\`\`\`\`markdown\n## Scope\n${block(context)}\n\`\`\`\``;
  const blocks = findFencedBlocks(template);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].info, 'markdown');
  assert.equal(extractContextBlock(template, 'plan_context').ok, false);
});

test('a source reader can locate visible closed and unfinished fences in the original Markdown', () => {
  const markdown = '# Notes 📝\r\n\r\n  ~~~yaml\r\n  plan_context:\r\n   value: 2\r\n  ~~~\r\n\r\n```example\r\nunfinished';
  const [complete, unfinished] = findFencedBlocks(markdown, { sourceOffsets: true, includeUnclosed: true });
  assert.equal(complete.closed, true);
  assert.equal(markdown.slice(complete.index, complete.end), '  ~~~yaml\r\n  plan_context:\r\n   value: 2\r\n  ~~~');
  assert.equal(complete.raw, 'plan_context:\n value: 2');
  assert.equal(unfinished.closed, false);
  assert.equal(unfinished.end, markdown.length);
  assert.equal(markdown.slice(unfinished.index), '```example\r\nunfinished');
  assert.equal(findFencedBlocks(markdown).length, 1);
});

test('spec_context uses the same extractor', () => {
  const doc = `# Spec - X\n\n## Problem & Goals\n\nText\n\n${block('spec_context:\n  source: sdcorejs-spec')}`;
  assert.equal(extractContextBlock(doc, 'spec_context').ok, true);
});

test('machine data wrapper starts with the marker in both forms', () => {
  const open = machineDataWrapper({ language: 'vi', collapsible: true });
  assert.ok(open.open.startsWith(MACHINE_DATA_MARKER));
  assert.match(open.open, /<details>\n<summary>Dữ liệu máy<\/summary>/u);
  assert.equal(open.close, '</details>');
  const heading = machineDataWrapper({ language: 'en' });
  assert.ok(heading.open.startsWith(MACHINE_DATA_MARKER));
  assert.match(heading.open, /## Machine data/u);
  assert.equal(heading.close, '');
});

test('humanTextEnd stops at the marker and falls back to the data index', () => {
  const doc = `## Task\n\ntext\n\n${MACHINE_DATA_MARKER}\n\n## Machine data\n\n${block('{}', 'json sdcorejs-task-breakdown')}`;
  const dataIndex = doc.indexOf('```json');
  assert.equal(humanTextEnd(doc, dataIndex), doc.indexOf(MACHINE_DATA_MARKER));
  const legacy = `## Task\n\ntext\n\n${block('{}', 'json sdcorejs-task-breakdown')}`;
  assert.equal(humanTextEnd(legacy, legacy.indexOf('```json')), legacy.indexOf('```json'));
  assert.throws(() => humanTextEnd(doc, -1), TypeError);
});

test('hidden HTML examples neither provide a context nor shadow a real context', () => {
  const examples = [
    ['Notes <!--', '-->'], ['<!--', '-->'], ['<PRE class="example">', '</PRE>'],
    ['<code>', '</code>'], ['<textarea>', '</textarea>'], ['<script>', '</script>'],
    ['<style>', '</style>'], ['<![CDATA[', ']]>'], ['<?example', '?>'],
  ];
  for (const [before, after] of examples) {
    const hidden = [before, '', block(context), '', after].join('\n');
    assert.deepEqual(extractContextBlock(hidden, 'plan_context'), { ok: false, code: 'CONTEXT_BLOCK_MISSING' }, before);
    const real = block('plan_context:\n  task_count: 9', 'yml');
    assert.equal(extractContextBlock(hidden + '\n\n' + real, 'plan_context').block?.raw, 'plan_context:\n  task_count: 9', before);
  }
  const raw = ['<div>', block(context), '</div>'].join('\n');
  assert.equal(extractContextBlock(raw, 'plan_context').ok, false);
  const literalComment = 'This example uses `<!--` as text.\n\n' + block(context);
  assert.equal(extractContextBlock(literalComment, 'plan_context').ok, true);
});

test('first mapping key identifies one-line and full YAML contexts, including duplicate compact copies', () => {
  const compact = block('---\n# retained source\nplan_context: {task_count: 3}');
  assert.equal(extractContextBlock(compact, 'plan_context').block?.raw, '---\n# retained source\nplan_context: {task_count: 3}');
  assert.equal(extractContextBlock(compact + '\n\n' + block(context), 'plan_context').code, 'CONTEXT_BLOCK_DUPLICATE');
  assert.equal(extractContextBlock(block('plan_context:unrelated\nvalue: 1'), 'plan_context').ok, false);
});

test('closing and reopening an HTML comment on one line keeps its example out of the context count', () => {
  const hidden = ['<!-- first', '--> second <!--', block(context), '-->'].join('\n');
  assert.equal(extractContextBlock(hidden, 'plan_context').ok, false);
  const inline = '<span>A label</span>\n' + block(context);
  assert.equal(extractContextBlock(inline, 'plan_context').ok, true);
});
