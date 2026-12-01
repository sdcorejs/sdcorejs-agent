import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MACHINE_DATA_MARKER, extractContextBlock, findFencedBlocks, humanTextEnd, machineDataWrapper,
} from '../../_refs/shared/context-block.mjs';

const context = 'plan_context:\n  schema_version: 2\n  task_count: 3';
const block = (body, info = 'yaml') => `\`\`\`${info}\n${body}\n\`\`\``;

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

test('a fence inside a longer outer fence belongs to the outer block', () => {
  const template = `\`\`\`\`markdown\n## Scope\n${block(context)}\n\`\`\`\``;
  const blocks = findFencedBlocks(template);
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].info, 'markdown');
  assert.equal(extractContextBlock(template, 'plan_context').ok, false);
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
