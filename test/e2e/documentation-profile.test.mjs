import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { resolveDocumentationAction } from '../../_refs/documentation/intent.mjs';
import { classifyArchitectureGate } from '../../_refs/shared/architecture-contract.mjs';
import { extractContextBlock, findFencedBlocks } from '../../_refs/shared/context-block.mjs';
import { selectPresentation, taskTableRows } from '../../_refs/shared/output-presentation.mjs';
import { systemRegistry } from '../../_refs/shared/system-registry.mjs';
import {
  hashDocumentationContent,
  planDocumentationUpdate,
  selectDocumentationProfile,
  selectDocumentationCoverage,
  stripDocumentationManagedMarkers,
} from '../../_refs/documentation/documentation-profile.mjs';

const fact = (id, extra = {}) => ({ id, source_refs: [`src/${id}.ts`], ...extra });
const managed = (id, content, eol = '\n') =>
  `<!-- sdcorejs:managed:${id}:start -->${eol}${content}<!-- sdcorejs:managed:${id}:end -->${eol}`;

test('direct chat and saved guides reach the user-guide producer with their requested write scope', () => {
  for (const [requested_action, writes] of [['draft-user-guide', false], ['write-user-guide', true]]) {
    assert.deepEqual(resolveDocumentationAction({ requested_action, ticket_id: 'DOC-42' }), {
      mode: 'write-user-guide', writes, ticket_id: 'DOC-42',
    });
  }
});

test('the user-guide skill’s plain Markdown example places its unnumbered consequence between preview and commit', async () => {
  const source = await readFile(new URL('../../_refs/documentation/write-user-guide.md', import.meta.url), 'utf8');
  const example = findFencedBlocks(source).find(block => block.info === 'markdown' && /^\*\*Caution:\*\*/mu.test(block.raw));
  assert.ok(example, 'the guide producer supplies a plain Markdown fallback example');
  const paragraphs = example.raw.split(/\n\s*\n/u);
  const caution = paragraphs.findIndex(p => p.startsWith('**Caution:**'));
  assert.ok(caution > 0 && caution + 2 < paragraphs.length);
  const actions = example.raw.split('\n').filter(line => /^\d+\. /u.test(line));
  assert.ok(paragraphs[caution - 1].endsWith(actions.at(-2)));
  assert.equal(paragraphs[caution + 1], actions.at(-1));
  assert.ok(paragraphs[caution + 2].startsWith('**Result:**'));
  assert.equal(new Set(actions.map(line => line.replace(/^\d+\. /u, ''))).size, actions.length);
  assert.doesNotMatch(example.raw, /> \[!|<details>/u);

  const selection = irreversible_steps => selectPresentation({ kind: 'user-guide',
    data: { scope: 'task', coverage_status: 'gap', steps: actions.length, irreversible_steps }, rendering: { callouts: false } });
  assert.equal(selection(1).blocks.find(block => block.id === 'irreversible-step').placement, 'step');
  assert.ok(selection(1).fallbacks.some(block => block.id === 'irreversible-step' && block.capability === 'callouts'));
  assert.ok(!selection(0).blocks.some(block => block.id === 'irreversible-step'));
});

const procedureTemplate = '# Close the register\n\n## Procedure\n\n{{guide_steps}}\n\n**Result:** Closed.';
const observedActions = [
  { instruction: 'Open the register.', effect: 'reversible', source_ref: 'ui/register.ts' },
  { instruction: 'Review the closing preview.', effect: 'reversible', source_ref: 'ui/preview.ts' },
  { instruction: 'Choose **Close register**.', effect: 'irreversible', source_ref: 'api/close.ts',
    consequence: 'Closing locks the balance and permanently removes draft entries.' },
];
function procedureInput(actions = observedActions, irreversible = 1) {
  return {
    kind: 'user-guide', rendering: { callouts: false },
    data: { coverage_status: 'selected', scope: 'task', steps: actions.length, irreversible_steps: irreversible },
    guide: { stage: 'render', language: 'en', template: procedureTemplate, actions },
  };
}
function presentationCommand(input) {
  const cli = new URL('../../_refs/product/task-breakdown/check.mjs', import.meta.url);
  const run = spawnSync(process.execPath, [fileURLToPath(cli), 'presentation', '-', '--root', os.tmpdir()], {
    input: JSON.stringify(input), encoding: 'utf8',
  });
  assert.ifError(run.error);
  return { status: run.status, ...JSON.parse(run.stdout) };
}
function verifiesGuide(input, markdown) {
  return presentationCommand({ ...input, guide: { ...input.guide, stage: 'verify', markdown } });
}

test('the presentation CLI renders a cancellable preview before the warning and verifies the entire final guide', () => {
  const input = procedureInput();
  const [open, preview, commit] = input.guide.actions;
  const warning = `**Caution:** ${commit.consequence}`;
  const steps = `1. ${open.instruction}\n2. ${preview.instruction}\n\n${warning}\n\n3. ${commit.instruction}`;
  const markdown = procedureTemplate.replace('{{guide_steps}}', steps);
  const rendered = presentationCommand(input);
  assert.equal(rendered.status, 0);
  assert.deepEqual(rendered.result.guide, { status: 'rendered', markdown });
  assert.deepEqual(verifiesGuide(input, markdown).result.guide, { status: 'verified', markdown });
  for (const changed of [
    markdown.replace(`${warning}\n\n3. ${commit.instruction}`, `3. ${commit.instruction}\n\n${warning}`),
    markdown.replace(warning, `3. ${warning}`),
    markdown.replace('**Result:** Closed.', '3. Choose **Close register**.'),
    markdown + '\n', '',
  ]) {
    const checked = verifiesGuide(input, changed);
    assert.equal(checked.status, 1);
    assert.equal(checked.errors[0].code, 'GUIDE_DOCUMENT_MISMATCH');
    assert.deepEqual(checked.result.guide, { status: 'pending', markdown: null });
  }
});

test('the guide renderer attaches each permanent effect to its own action on native and plain viewers', () => {
  const first = { instruction: 'Seal the journal.', consequence: 'The journal entries become read-only.', effect: 'irreversible', source_ref: 'ui/seal.ts' };
  const last = { instruction: 'Release the journal.', consequence: 'Release permanently publishes the journal.', effect: 'irreversible', source_ref: 'ui/release.ts' };
  const input = procedureInput([first, observedActions[1], last], 2);
  input.guide.language = 'vi';
  for (const [callouts, prefix] of [[false, '**Thận trọng:** '], [true, '> [!CAUTION]\n> ']]) {
    input.rendering.callouts = callouts;
    const expected = `${prefix}${first.consequence}\n\n1. ${first.instruction}\n2. ${observedActions[1].instruction}\n\n${prefix}${last.consequence}\n\n3. ${last.instruction}`;
    const markdown = procedureTemplate.replace('{{guide_steps}}', expected);
    assert.deepEqual(presentationCommand(input).result.guide, { status: 'rendered', markdown });
    assert.equal(verifiesGuide(input, markdown).result.guide.status, 'verified');
  }
  const reversible = procedureInput(observedActions.slice(0, 2), 0);
  assert.deepEqual(presentationCommand(reversible).result.guide, {
    status: 'rendered', markdown: procedureTemplate.replace('{{guide_steps}}', '1. Open the register.\n2. Review the closing preview.'),
  });
});

test('a guide with missing or inconsistent source facts, an ambiguous slot or absent proof stays pending', () => {
  const edits = [
    input => { delete input.guide.actions; },
    input => { delete input.guide.actions[2].effect; },
    input => { input.guide.actions[2].effect = 'unknown'; },
    input => { input.guide.actions[2].consequence = ' '; },
    input => { input.guide.actions[2].consequence = '<!-- internal editor note -->'; },
    input => { input.guide.actions[0].instruction = '<span></span>'; },
    input => { input.guide.actions[2].consequence = '<br>'; },
    input => { input.guide.actions[2].source_ref = ''; },
    input => { input.guide.actions[2].instruction += '\n4. Extra instruction'; },
    input => { input.guide.actions[1].consequence = 'A permanent effect on a reversible step'; },
    input => { input.guide.actions.pop(); },
    input => { input.data.irreversible_steps = 0; },
    input => { delete input.data.irreversible_steps; },
    input => { input.guide.template = 'No slot'; },
    input => { input.guide.template += '\n\n{{guide_steps}}'; },
    input => { input.guide.template += '\n\n## Another section\n\n1. Choose **Close register**.'; },
    input => { input.guide.template = '1. Extra step.\n\n{{guide_steps}}'; },
    input => { input.guide.template = '<details>\n\n{{guide_steps}}\n\n</details>'; },
    input => { input.guide.template = '<div hidden>\n\n{{guide_steps}}\n\n</div>'; },
    input => { input.guide.template = '<!--\n\n{{guide_steps}}\n\n-->'; },
    input => { input.guide.template = '---\nmetadata: |\n\n{{guide_steps}}\n\n---'; },
    input => { input.guide.template = '\u0060\u0060\u0060markdown\n{{guide_steps}}\n\u0060\u0060\u0060'; },
    input => { input.guide.stage = 'verify'; },
  ];
  for (const edit of edits) {
    const input = structuredClone(procedureInput());
    edit(input);
    const checked = presentationCommand(input);
    assert.equal(checked.status, 1, JSON.stringify(input));
    assert.equal(checked.valid, false);
    assert.deepEqual(checked.result.guide, { status: 'pending', markdown: null });
  }
  const { guide, ...selectorOnly } = procedureInput();
  assert.deepEqual(presentationCommand(selectorOnly).result, selectPresentation(selectorOnly));
});

test('guide readback keeps the draft bytes, literal labels, verified step image and independent surrounding sections', () => {
  const input = structuredClone(procedureInput());
  input.guide.template = '# Register\r\n\r\n## References\r\n\r\n1. Accounting manual.\r\n\r\n## Procedure\r\n\r\n{{guide_steps}}\r\n\r\n**Result:** Closed.\r\n';
  input.guide.actions[0].instruction = 'Open the <General> & <Special> register.';
  input.guide.actions[2].consequence = 'Closing removes the `<Draft>` entry and its $& reference.';
  input.data.verified_images = 1;
  input.guide.actions[1].image = '![Review screen](images/review.png)';
  const rendered = presentationCommand(input).result.guide;
  assert.equal(rendered.status, 'rendered');
  assert.ok(rendered.markdown.includes('Open the &lt;General&gt; &amp; &lt;Special&gt; register.\r\n'));
  assert.ok(rendered.markdown.includes('2. Review the closing preview.\r\n\r\n   ![Review screen](images/review.png)\r\n\r\n**Caution:** Closing removes the `<Draft>` entry and its $&amp; reference.\r\n\r\n3. Choose **Close register**.'));
  assert.ok(rendered.markdown.endsWith('\r\n'));
  assert.equal(verifiesGuide(input, rendered.markdown).result.guide.status, 'verified');
  assert.equal(verifiesGuide(input, rendered.markdown.replaceAll('\r\n', '\n')).result.guide.status, 'pending');
  delete input.data.verified_images;
  assert.equal(presentationCommand(input).result.guide.status, 'pending');
});

test('a workflow guide follows a verified journey without manufacturing CRUD screens', () => {
  const input = {
    audience: 'end-user',
    evidence: {
      journeys: [fact('approval', { steps: ['submit', 'approve', 'notify'] })],
      roles: [fact('approver')],
    },
  };
  const profile = selectDocumentationProfile(input);
  assert.equal(profile.status, 'selected');
  assert.equal(profile.mode, 'write-user-guide');
  assert.equal(profile.documentation_scope, 'journey');
  assert.equal(profile.documentation_audience, 'end-user');
  assert.ok(profile.sections.includes('journey-steps'));
  assert.ok(profile.sections.includes('handoffs'));
  assert.ok(profile.predicates.journey);
  assert.deepEqual(profile.evidence_refs, ['src/approval.ts', 'src/approver.ts']);
  assert.doesNotMatch(profile.sections.join(' '), /CRUD|list|create|update|framework/i);
  assert.deepEqual(selectDocumentationProfile(input), profile);
});

test('an API consumer gets a technical feature reference without UI or entity assumptions', () => {
  const profile = selectDocumentationProfile({
    audience: 'api-consumer',
    evidence: { apis: [fact('webhook')], frameworks: [fact('http-framework')] },
  });
  assert.equal(profile.documentation_scope, 'feature');
  assert.equal(profile.mode, 'write-technical-doc');
  assert.ok(profile.sections.includes('endpoints'));
  assert.ok(profile.sections.includes('requests-responses'));
  assert.ok(profile.sections.includes('framework-inventory'));
  assert.doesNotMatch(profile.sections.join(' '), /screens|CRUD|record-actions/i);
  const user = selectDocumentationProfile({
    audience: 'operator', evidence: { tasks: [fact('retry')], frameworks: [fact('http-framework')] },
  });
  assert.ok(!user.sections.includes('framework-inventory'));
});

test('scope predicates cover roles, states, tasks, entities, modules and explicit feature requests', () => {
  for (const [scope, evidence, audience] of [
    ['role', { roles: [fact('reviewer')] }, 'admin'],
    ['state', { states: [fact('submitted', { transitions: ['approved', 'rejected'] })] }, 'operator'],
    ['task', { tasks: [fact('export')] }, 'end-user'],
    ['entity', { entities: [fact('invoice')] }, 'end-user'],
    ['module', { modules: [fact('billing')] }, 'developer'],
    ['feature', { features: [fact('alerts')], tasks: [fact('acknowledge')] }, 'support'],
  ]) {
    const profile = selectDocumentationProfile({ audience, evidence, requested_scope: scope });
    assert.equal(profile.status, 'selected');
    assert.equal(profile.documentation_scope, scope);
    assert.equal(profile.predicates[scope], true);
  }
});

test('unsupported scope and missing evidence stay blocked instead of inventing a module guide', () => {
  assert.equal(selectDocumentationProfile({ audience: 'end-user', evidence: {} }).status, 'blocked');
  const unsupported = selectDocumentationProfile({
    audience: 'end-user', requested_scope: 'journey', evidence: { entities: [fact('order')] },
  });
  assert.equal(unsupported.status, 'blocked');
  assert.equal(unsupported.documentation_scope, null);
  assert.equal(selectDocumentationProfile({
    audience: 'operator', evidence: { journeys: [fact('one-step', { steps: ['start'] })] },
  }).status, 'blocked');
  assert.throws(() => selectDocumentationProfile({ audience: 'unknown', evidence: {} }), /audience/i);
  assert.throws(() => selectDocumentationProfile({
    audience: 'end-user', evidence: { tasks: [{ id: 'invented' }] },
  }), /source_refs/i);
});

test('automatic selection uses reader-specific role priority while explicit supported scope wins', () => {
  const evidence = {
    roles: [fact('reviewer')], tasks: [fact('approve')],
    states: [fact('pending', { transitions: ['approved'] })],
  };
  assert.equal(selectDocumentationProfile({ audience: 'support', evidence }).documentation_scope, 'role');
  assert.equal(selectDocumentationProfile({ audience: 'end-user', evidence }).documentation_scope, 'state');
  assert.equal(selectDocumentationProfile({
    audience: 'support', requested_scope: 'task', evidence,
  }).documentation_scope, 'task');
});

test('managed updates preserve human prose, unrelated blocks and CRLF bytes in a target file', async t => {
  const temporary = await mkdtemp(path.join(os.tmpdir(), 'sdcorejs-doc-profile-'));
  t.after(() => rm(temporary, { recursive: true, force: true }));
  const file = path.join(temporary, 'guide.md');
  const prefix = '# Manual title\r\n\r\nHuman warning: do not remove.\r\n';
  const suffix = '\r\n## Local notes\r\nKeep this Unicode: café.\r\n' + managed('other', 'Untouched.\r\n', '\r\n');
  const original = prefix + managed('tasks', 'Old steps.\r\n', '\r\n') + suffix;
  await writeFile(file, original);
  const existing = await readFile(file, 'utf8');
  const update = planDocumentationUpdate({
    existing, expected_content_hash: hashDocumentationContent(existing),
    blocks: [{ id: 'tasks', content: 'Verified workflow.\n', expected_hash: hashDocumentationContent('Old steps.\r\n') }],
  });
  assert.equal(update.status, 'updated');
  assert.equal(update.content, prefix + managed('tasks', 'Verified workflow.\r\n', '\r\n') + suffix);
  await writeFile(file, update.content);
  assert.equal(await readFile(file, 'utf8'), update.content);
  const repeated = planDocumentationUpdate({
    existing: update.content, expected_content_hash: update.content_hash,
    blocks: [{ id: 'tasks', content: 'Verified workflow.\n', expected_hash: hashDocumentationContent('Verified workflow.\r\n') }],
  });
  assert.equal(repeated.status, 'unchanged');
  assert.equal(repeated.content, update.content);
});

test('unmarked existing documentation yields a proposal and retains manual content', () => {
  const existing = '---\nowner: sdcorejs-documentation\n---\n# Human guide\nBusiness exception.\n';
  const result = planDocumentationUpdate({
    existing, generated: '# Updated proposal\n', expected_content_hash: hashDocumentationContent(existing),
  });
  assert.equal(result.status, 'proposal');
  assert.equal(result.changed, false);
  assert.equal(result.content, existing);
  assert.equal(result.proposal.generated, '# Updated proposal\n');
});

test('whole-document replacement requires a matching explicit generated-ownership receipt', () => {
  const existing = '# Generated guide\n';
  const generated = '# Current generated guide\n';
  const args = { existing, generated, expected_content_hash: hashDocumentationContent(existing) };
  const replaced = planDocumentationUpdate({
    ...args, generated_ownership: { owner: 'sdcorejs-documentation', content_hash: hashDocumentationContent(existing) },
  });
  assert.equal(replaced.status, 'updated');
  assert.equal(replaced.content, generated);
  const manuallyEdited = planDocumentationUpdate({
    ...args, existing: existing + 'Manual exception.\n',
    expected_content_hash: hashDocumentationContent(existing + 'Manual exception.\n'),
    generated_ownership: { owner: 'sdcorejs-documentation', content_hash: hashDocumentationContent(existing) },
  });
  assert.equal(manuallyEdited.status, 'conflict');
  assert.equal(manuallyEdited.content, existing + 'Manual exception.\n');
});

test('a stale document or edited managed block conflicts without replacing any bytes', () => {
  const existing = managed('tasks', 'Human correction.\n');
  const blocks = [{ id: 'tasks', content: 'New generated text.\n', expected_hash: hashDocumentationContent('Previously generated.\n') }];
  for (const expected of [undefined, hashDocumentationContent('old'), hashDocumentationContent(existing)]) {
    const result = planDocumentationUpdate({ existing, blocks, expected_content_hash: expected });
    assert.equal(result.status, 'conflict');
    assert.equal(result.content, existing);
  }
  assert.equal(planDocumentationUpdate({
    existing, expected_content_hash: hashDocumentationContent(existing),
    blocks: [{ id: 'missing', content: 'New.\n', expected_hash: hashDocumentationContent('') }],
  }).status, 'conflict');
});

test('malformed, duplicate, nested and mismatched managed markers fail closed', () => {
  const start = '<!-- sdcorejs:managed:tasks:start -->\n';
  const end = '<!-- sdcorejs:managed:tasks:end -->\n';
  for (const existing of [
    start + 'No close.\n', end, start + start + end + end,
    managed('tasks', 'First.\n') + managed('tasks', 'Second.\n'),
    start + '<!-- sdcorejs:managed:other:end -->\n',
    '<!-- sdcorejs:managed:tasks:start --\n',
    '<!-- sdcorejs:managed:tasks:begin -->\n',
  ]) {
    const result = planDocumentationUpdate({
      existing, generated: '# Replacement\n', expected_content_hash: hashDocumentationContent(existing),
      generated_ownership: { owner: 'sdcorejs-documentation', content_hash: hashDocumentationContent(existing) },
    });
    assert.equal(result.status, 'conflict');
    assert.equal(result.content, existing);
    assert.match(result.reasons.join(' '), /marker/i);
  }
});

test('new documents are created deterministically and injected markers cannot expand an update', () => {
  const generated = '# New guide\n' + managed('tasks', 'Verified task.\n');
  const created = planDocumentationUpdate({ existing: null, generated });
  assert.equal(created.status, 'created');
  assert.equal(created.content, generated);
  assert.deepEqual(planDocumentationUpdate({ existing: null, generated }), created);
  assert.equal(planDocumentationUpdate({ existing: null, generated: '<!-- sdcorejs:managed:tasks:start -->\n' }).status, 'conflict');
  const injected = planDocumentationUpdate({
    existing: generated, expected_content_hash: created.content_hash,
    blocks: [{ id: 'tasks', content: managed('escape', 'Injected.\n'), expected_hash: hashDocumentationContent('Verified task.\n') }],
  });
  assert.equal(injected.status, 'conflict');
  assert.equal(injected.content, generated);
});

test('one conflicting block prevents every block update and a missing id cannot claim ownership', () => {
  const existing = managed('first', 'Original first.\n') + 'Human separator.\n' + managed('second', 'Human second.\n');
  const result = planDocumentationUpdate({
    existing, expected_content_hash: hashDocumentationContent(existing),
    blocks: [
      { id: 'first', content: 'Changed first.\n', expected_hash: hashDocumentationContent('Original first.\n') },
      { id: 'second', content: 'Changed second.\n', expected_hash: hashDocumentationContent('Original second.\n') },
    ],
  });
  assert.equal(result.status, 'conflict');
  assert.equal(result.content, existing);
  assert.equal(planDocumentationUpdate({
    existing: 'Manual.\n', expected_content_hash: hashDocumentationContent('Manual.\n'),
    blocks: [{ content: 'Invalid block.' }],
  }).status, 'conflict');
});

test('reader-facing documentation templates preserve approved coverage and human content through a managed update', async () => {
  const source = async file => readFile(new URL('../../' + file, import.meta.url), 'utf8');
  const [requirements, guide, technical] = await Promise.all([
    source('_refs/documentation/write-requirement.md'), source('_refs/shared/user-guide-template.md'), source('_refs/documentation/write-technical-doc.md'),
  ]);
  const requirement = findFencedBlocks(requirements).find(f => f.info === 'markdown' && f.raw.includes('id: <TASKID>')).raw;
  const guideDraft = findFencedBlocks(guide).find(f => f.info === 'markdown' && f.raw.includes('sdcorejs:managed:guide-body:start')).raw;
  assert.doesNotMatch(requirement, /Prompts to fill|path_or_url: ""/);
  const ordered = (text, patterns) => {
    let after = 0;
    for (const pattern of patterns) {
      const match = pattern.exec(text.slice(after));
      assert.ok(match, 'missing or out of order: ' + pattern);
      after += match.index + match[0].length;
    }
  };
  ordered(requirement, [/^# <TASKID>/m, /\*\*Goal\*\*/, /Open questions/i, /^## Requirements/m,
    /^## Acceptance checks/im, /Proposed, not approved/i, /Scope/, /Traceability/i]);
  ordered(guideDraft, [/For \*\*/, /\*\*Requires:/i, /result/i, /Coverage vs Requirements/, /Illustration Image Checklist/]);
  assert.match(technical, /Not verified from code/i);

  const sample = await source('docs/output-presentation/examples/guide-task.md');
  const start = '<!-- sdcorejs:managed:guide-body:start -->', end = '<!-- sdcorejs:managed:guide-body:end -->';
  const body = guideDraft.slice(guideDraft.indexOf(start) + start.length + 1, guideDraft.indexOf(end));
  const owned = 'Human introduction.\n' + managed('guide-body', body) + 'Human conclusion.\n';
  const documented = sample.slice(sample.indexOf('\n# ') + 1).trimEnd() + '\n';
  const update = { existing: owned, expected_content_hash: hashDocumentationContent(owned), blocks: [
    { id: 'guide-body', content: documented, expected_hash: hashDocumentationContent(body) },
  ] };
  const planned = planDocumentationUpdate(update);
  assert.equal(planned.status, 'updated');
  assert.equal(planned.content, 'Human introduction.\n' + managed('guide-body', documented) + 'Human conclusion.\n');
  const edited = owned.replace('Coverage vs Requirements', 'Human coverage note');
  assert.equal(planDocumentationUpdate({ ...update, existing: edited, expected_content_hash: hashDocumentationContent(edited) }).status, 'conflict');
  const selected = selectPresentation({ kind: 'user-guide', data: { scope: 'task', steps: 5, irreversible_steps: 1, verified_images: 1,
    missing_images: 1, coverage_status: 'selected' }, rendering: { callouts: true, collapsible: true } });
  assert.ok(selected.blocks.some(b => b.id === 'irreversible-step'));
  ordered(documented, [/!\[[^\]]+\]\(images\/contract-list-selected.png\)/, /\[!CAUTION\]/,
    /^4\. /m, /^5\. /m, /<details>/, /<\/details>/, /images\/batch-result.png/]);
  assert.doesNotMatch(documented, /!\[[^\]]*\]\(images\/batch-result.png\)/);
  for (const coverage_status of ['gap', 'conflict']) {
    const blocks = selectPresentation({ kind: 'user-guide', data: { scope: 'role', coverage_status } }).blocks.map(b => b.id);
    assert.ok(blocks.includes('role-table') && blocks.includes('coverage-gap') && !blocks.includes('coverage-compact'));
  }
});

test('the CTR-440 presentation examples keep the registered architecture, stack and ACs from spec to plan', async () => {
  const readExample = name => readFile(new URL(`../../docs/output-presentation/examples/${name}.md`, import.meta.url), 'utf8');
  const [specText, planText] = await Promise.all([readExample('spec-draft'), readExample('plan-large')]);
  const { spec_context: spec } = parse(extractContextBlock(specText, 'spec_context').block.raw);
  const { plan_context: plan } = parse(extractContextBlock(planText, 'plan_context').block.raw);
  const gate = classifyArchitectureGate(spec.architecture_gate);
  assert.equal(gate.valid, true, gate.blocker_messages.join('\n'));
  assert.equal(gate.status, spec.architecture_gate.status);
  assert.deepEqual(gate.signals, spec.architecture_gate.signals);
  assert.equal(plan.contract_id, spec.contract_id);
  assert.equal(plan.track, spec.track);
  assert.equal(plan.stack_profile, spec.stack_profile);
  assert.ok(systemRegistry.stack_profiles.some(profile => profile.id === plan.stack_profile));

  const accepted = taskTableRows(specText).filter(([id]) => /^AC-\d+$/u.test(id));
  const matrix = taskTableRows(planText).filter(([label]) => /^AC-\d+ /u.test(label));
  assert.equal(accepted.length, spec.acceptance_criteria_count);
  assert.deepEqual(matrix.map(([label]) => label), accepted.map(([id, statement]) => `${id} ${statement}`));
  for (const [label, ...tasks] of matrix) {
    assert.equal(tasks.length, plan.task_count, label);
    assert.ok(tasks.some(Boolean), `${label} needs a mapped task`);
  }
});

test('documentation producers use adaptive profiles and safe updates without end-user framework inventories', async () => {
  const [guide, technical, template] = await Promise.all([
    readFile(new URL('../../_refs/documentation/write-user-guide.md', import.meta.url), 'utf8'),
    readFile(new URL('../../_refs/documentation/write-technical-doc.md', import.meta.url), 'utf8'),
    readFile(new URL('../../_refs/shared/user-guide-template.md', import.meta.url), 'utf8'),
  ]);
  for (const source of [guide, technical, template]) {
    assert.match(source, /selectDocumentationProfile/);
    assert.match(source, /planDocumentationUpdate/);
    assert.match(source, /documentation_scope/);
    assert.match(source, /documentation_audience/);
  }
  assert.doesNotMatch(guide + template, /## Core UI Components Used|idempotently overwritten|Idempotent overwrite after approval/i);
  assert.match(technical, /Framework \/ Core UI unit/);
  assert.match(guide, /ui_capture_context/);
  assert.match(guide, /semantic owner/);
});

test('aggregate projection strips only validated delimiter lines and rejects malformed ownership markers', () => {
  const original = '# Human heading\r\n' + managed('guide-body', '<!-- ordinary comment -->\r\nVerified steps.\r\n', '\r\n') + 'Manual footer.\r\n';
  assert.equal(stripDocumentationManagedMarkers(original), '# Human heading\r\n<!-- ordinary comment -->\r\nVerified steps.\r\nManual footer.\r\n');
  assert.throws(() => stripDocumentationManagedMarkers('<!-- sdcorejs:managed:guide-body:start -->\nUnclosed.\n'), /marker/i);
  assert.throws(() => stripDocumentationManagedMarkers(managed('same', 'A.\n') + managed('same', 'B.\n')), /marker/i);
});

const coverageCriterion = (id, text, overrides = {}) => ({ id, text, status: 'accepted', lifecycle: 'active', ...overrides });
function coverageSource(overrides = {}) {
  return {
    source_id: 'spec-current', kind: 'spec', lifecycle: 'active',
    repository_id: 'example.com/team/orders', contract_id: 'orders-review',
    source_ref: '.sdcorejs/specs/workflow/review.md', content: '# Approved review specification\n',
    identity: {
      artifact_id: 'spec-review-r2', repository_id: 'example.com/team/orders', contract_id: 'orders-review',
      change_ref: 'review-r2', source_revision: 'a'.repeat(40),
      repository_relative_path: '.sdcorejs/specs/workflow/review.md', approval_hash: `sha256:v1:${'b'.repeat(64)}`,
    },
    criteria: [coverageCriterion('AC-001', 'A reviewer can approve a pending request.')],
    ...overrides,
  };
}
function coverageReceipt(source, overrides = {}) {
  return {
    authority_verified: true, identity: { ...source.identity },
    content_hash: hashDocumentationContent(source.content),
    criteria_hash: hashDocumentationContent(JSON.stringify(source.criteria)),
    verification_refs: ['host:approved-artifact-and-decision-coverage'], ...overrides,
  };
}

test('coverage selects only active accepted criteria from verified current approved specs', () => {
  const spec = coverageSource({ criteria: [
    coverageCriterion('AC-001', 'A reviewer can approve a pending request.'),
    coverageCriterion('AC-002', 'A reviewer can approve a pending request.'),
    coverageCriterion('AC-003', 'Notify an observer.', { status: 'proposed' }),
    coverageCriterion('AC-004', 'Legacy auto-approval.', { lifecycle: 'superseded' }),
  ] });
  const prd = coverageSource({
    source_id: 'prd', kind: 'prd', identity: undefined, source_ref: '.sdcorejs/prd/review.md',
    criteria: [coverageCriterion('AC-005', 'Send a receipt.', { status: 'proposed' })],
  });
  const result = selectDocumentationCoverage({ sources: [spec, prd], verified_current_specs: [coverageReceipt(spec)] });
  assert.equal(result.status, 'selected');
  assert.deepEqual(result.accepted_criteria.map(criterion => criterion.id), ['AC-001', 'AC-002']);
  assert.equal(result.coverage_total, 2, 'same meaning does not collapse distinct stable AC IDs');
  assert.deepEqual(result.proposals.map(criterion => criterion.id), ['AC-003', 'AC-005']);
  assert.deepEqual(result.excluded.map(criterion => criterion.id), ['AC-004']);
  assert.equal(result.accepted_criteria[0].identity.approval_hash, spec.identity.approval_hash);
});

test('spec labels, accepted labels and checkboxes cannot supply coverage authority', () => {
  const spec = coverageSource({ criteria: [coverageCriterion('AC-001', '[x] Approved-looking requirement.')] });
  spec.authority_verified = true;
  spec.verified_current_specs = [coverageReceipt(spec)];
  for (const verified_current_specs of [[], [coverageReceipt(spec, { authority_verified: false })]]) {
    const result = selectDocumentationCoverage({ sources: [spec], verified_current_specs });
    assert.equal(result.status, 'gap');
    assert.equal(result.coverage_total, null);
    assert.deepEqual(result.accepted_criteria, []);
    assert.equal(result.proposals[0].id, 'AC-001');
    assert.ok(result.gaps.length > 0);
  }
});

test('current spec receipt binds both exact source bytes and the verified extraction', () => {
  const spec = coverageSource();
  const receipt = coverageReceipt(spec);
  for (const changed of [
    { ...spec, content: spec.content + 'Unapproved change.\n' },
    { ...spec, criteria: [coverageCriterion('AC-001', 'Silently broaden behavior.')] },
  ]) {
    const result = selectDocumentationCoverage({ sources: [changed], verified_current_specs: [receipt] });
    assert.equal(result.status, 'conflict');
    assert.deepEqual(result.accepted_criteria, []);
    assert.equal(result.coverage_total, null);
  }
});

test('supporting source ID conflicts remain visible without overriding approved criteria', () => {
  const spec = coverageSource();
  const requirement = coverageSource({
    source_id: 'ticket', kind: 'requirement', identity: undefined,
    source_ref: '.sdcorejs/documentation/requirements/T-1/T-1.md',
    criteria: [coverageCriterion('AC-001', 'Anyone can approve every request.')],
  });
  const result = selectDocumentationCoverage({ sources: [spec, requirement], verified_current_specs: [coverageReceipt(spec)] });
  assert.equal(result.status, 'conflict');
  assert.equal(result.accepted_criteria[0].text, spec.criteria[0].text);
  assert.equal(result.conflicts[0].criterion_id, 'AC-001');
  assert.equal(result.proposals[0].text, requirement.criteria[0].text);
  assert.equal(result.coverage_total, null);
  assert.equal(result.provenance.length, 2);
});

test('duplicate criteria or conflicting current spec identities fail closed', () => {
  const spec = coverageSource();
  const duplicate = coverageSource({ criteria: [...spec.criteria, coverageCriterion('AC-001', 'Changed meaning.')] });
  const otherIdentity = coverageSource({
    source_id: 'competing-spec', identity: { ...spec.identity, artifact_id: 'spec-review-r3', approval_hash: `sha256:v1:${'c'.repeat(64)}` },
  });
  for (const input of [
    { sources: [duplicate], verified_current_specs: [coverageReceipt(duplicate)] },
    { sources: [spec, otherIdentity], verified_current_specs: [coverageReceipt(spec), coverageReceipt(otherIdentity)] },
    { sources: [spec], verified_current_specs: [coverageReceipt(spec), coverageReceipt(spec)] },
  ]) {
    const result = selectDocumentationCoverage(input);
    assert.equal(result.status, 'conflict');
    assert.deepEqual(result.accepted_criteria, []);
    assert.equal(result.coverage_total, null);
  }
});

test('superseded source criteria remain excluded and a missing current approved spec is a gap', () => {
  const spec = coverageSource();
  const old = coverageSource({
    source_id: 'spec-old', lifecycle: 'superseded',
    identity: { ...spec.identity, artifact_id: 'spec-review-r1', approval_hash: `sha256:v1:${'d'.repeat(64)}` },
  });
  const missing = selectDocumentationCoverage({ sources: [old], verified_current_specs: [coverageReceipt(spec)] });
  assert.equal(missing.status, 'gap');
  assert.deepEqual(missing.accepted_criteria, []);
  assert.equal(missing.excluded[0].id, 'AC-001');
  assert.equal(missing.coverage_total, null);
  const current = selectDocumentationCoverage({ sources: [old, spec], verified_current_specs: [coverageReceipt(spec)] });
  assert.equal(current.status, 'selected');
  assert.equal(current.coverage_total, 1);
  assert.equal(current.conflicts.length, 0);
});

test('supporting duplicates add provenance without multiplying coverage or borrowing receipt authority', () => {
  const spec = coverageSource();
  const prd = coverageSource({ source_id: 'prd', kind: 'prd', identity: undefined });
  const supported = selectDocumentationCoverage({ sources: [spec, prd], verified_current_specs: [coverageReceipt(spec)] });
  assert.equal(supported.status, 'selected');
  assert.equal(supported.coverage_total, 1);
  assert.equal(supported.provenance.length, 2);
  assert.equal(supported.proposals[0].claimed_status, 'accepted');
  assert.equal(supported.proposals[0].status, 'proposed');
  const impostor = { ...prd, source_id: spec.source_id, contract_id: 'unapproved-contract' };
  const conflict = selectDocumentationCoverage({ sources: [impostor, spec], verified_current_specs: [coverageReceipt(spec)] });
  assert.equal(conflict.status, 'conflict');
  assert.deepEqual(conflict.accepted_criteria, []);
  assert.equal(conflict.coverage_total, null);
});

test('coverage rejects noncanonical IDs and implicit lifecycle rather than normalizing or guessing', () => {
  for (const criterion of [
    coverageCriterion('ac-001', 'Wrong case.'),
    coverageCriterion('AC-01', 'Wrong width.'),
    coverageCriterion('AC-001', 'Unknown lifecycle.', { lifecycle: undefined }),
    coverageCriterion('AC-001', 'Checkbox approval.', { status: true }),
  ]) {
    const spec = coverageSource({ criteria: [criterion] });
    assert.throws(() => selectDocumentationCoverage({ sources: [spec], verified_current_specs: [coverageReceipt(spec)] }), /canonical AC IDs/i);
  }
});

test('guide coverage instructions keep approval authority, stable AC IDs and missing-spec gaps explicit', async () => {
  const guide = await readFile(new URL('../../_refs/documentation/write-user-guide.md', import.meta.url), 'utf8');
  const reference = await readFile(new URL('../../_refs/documentation/documentation-profile.md', import.meta.url), 'utf8');
  assert.match(guide, /selectDocumentationCoverage/);
  assert.match(guide, /decision-coverage\.mjs/);
  assert.match(guide, /approved-artifact\.mjs/);
  assert.doesNotMatch(guide, /merge their criteria|deduplicate by intent|Coverage is best-effort from code harvest/i);
  assert.match(reference, /trusted host/);
  assert.match(reference, /not a new\s+approval authority/);
});

test('document operations carry the requested edit and the user-selected delivery', () => {
  for (const action of ['write', 'rewrite', 'improve', 'structure', 'convert', 'standardize']) {
    for (const delivery of [undefined, 'chat', 'file']) {
      const result = resolveDocumentationAction({ requested_action: action, ticket_id: 'DOC-17', delivery });
      assert.deepEqual(result, { mode: 'document-operation', operation: action, writes: delivery === 'file', ticket_id: 'DOC-17' });
    }
  }
});

test('framework completion hands off a declared, guarded memory action', async () => {
  const { readFile } = await import('node:fs/promises');
  const read = name => readFile(new URL('../../' + name, import.meta.url), 'utf8');
  const explore = await read('skills/shared/workflow/explore.md');
  const actions = new Set([...explore.matchAll(/^\| `(memories-[^`]+)`/gm)].map(match => match[1]));
  for (const file of ['_refs/angular/orchestrator-workflow.md', 'skills/tracks/nestjs/sdcorejs-nestjs.md', 'skills/tracks/nextjs/sdcorejs-nextjs.md']) {
    const mode = (await read(file)).match(/sdcorejs-explore \((memories-[^)]+)\)/)[1];
    assert.ok(actions.has(mode) && mode === 'memories-write-approved', file + ': ' + mode);
    assert.match(await read(file), /memories-write-approved\).*guarded.*explore-memory-actions\.md/u);
  }
});

test('documented route and action harvest commands retain line numbers and source text', async t => {
  const { spawnSync } = await import('node:child_process');
  const { readFile } = await import('node:fs/promises');
  if (spawnSync('rg', ['--version']).error?.code === 'ENOENT') return t.skip('ripgrep is required for handbook command examples');
  const guide = await readFile(new URL('../../_refs/documentation/write-user-guide.md', import.meta.url), 'utf8');
  for (const [start, input] of [['path:', "path: 'orders'"], ['RouterModule', 'RouterModule.register([])'], ['openWorkflow', 'openBulk()']]) {
    const line = guide.split('\n').find(row => row.startsWith('rg ') && row.includes('"' + start));
    const [, flags, pattern] = line.match(/^rg (\S+) "([^"]+)"/);
    const result = spawnSync('rg', [flags, pattern], { input: input + '\n', encoding: 'utf8' });
    assert.equal(result.status, 0, line);
    assert.equal(result.stdout.trim(), '1:' + input, line);
  }
});
