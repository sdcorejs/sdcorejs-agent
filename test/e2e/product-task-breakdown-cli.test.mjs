import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { projectRuntimeContext } from '../../_refs/harness/communication-economy.mjs';
import { selectPresentation, taskPresentationData } from '../../_refs/shared/output-presentation.mjs';
import { ALL_ON, CASES, TASKS } from './fixtures/output-presentation-fixtures.mjs';
import { RUBRIC_FACTORS, scoreTask } from '../../_refs/product/task-breakdown/sizing.mjs';
import { TASK_SECTION_KEYS, noneLabel, renderTasksDocument } from '../../_refs/product/task-breakdown/task-format.mjs';

const CLI = fileURLToPath(new URL('../../_refs/product/task-breakdown/check.mjs', import.meta.url));
const SOURCES = fileURLToPath(new URL('../../_refs/product/task-breakdown/sources.mjs', import.meta.url));
const COMMANDS = ['project', 'tasks', 'presentation', 'scan', 'sources', 'balance', 'plan-approve', 'plan-verify', 'drift', 'merge', 'report', 'compact-preview'];
const SOURCE_KINDS = ['issue-tracker', 'wiki', 'design-tool', 'api-spec', 'login-gated', 'file', 'unknown'];
const HEAD = 'b'.repeat(40);
const JWT = ['eyJhbGciOiJIUzI1NiJ9', 'eyJzdWIiOiIxMjM0NTYifQ', 'c2lnbmF0dXJlLXZhbHVlLWZha2U'].join('.');
const UPDATE_ID = 'demo/DEMO-6020/fe/01';
const CREATE_ID = 'demo/DEMO-6020/fe/02';
const RICH_DOC = Object.freeze({
  type: 'doc',
  version: 1,
  content: [
    { type: 'paragraph', attrs: { localId: 'p-1' }, content: [{ type: 'text', text: 'Mô tả của PO' }] },
    { type: 'mediaSingle', content: [{ type: 'media', attrs: { id: 'media-1', type: 'file', collection: '', localId: 'm-1' } }] },
  ],
});

function frontmatter(fields) {
  return ['---', ...Object.entries(fields).map(([key, value]) => `${key}: ${value}`), '---', ''].join('\n');
}

const PROJECT_MD = [
  '---',
  'artifact_id: project-config-demo',
  'artifact_kind: project-config',
  'change_ref: project-demo',
  'source_spec: none',
  'source_plan: none',
  'commit_policy: conditional',
  'owner: sdcorejs-product',
  'schema_version: 1',
  'updated_at: 2026-10-15T00:00:00.000Z',
  'redaction_applied: false',
  'project:',
  '  name: Sales Platform',
  '  slug: demo',
  '---',
  '# Project',
  '',
].join('\n');

// Shape of the project.md written by the failed live run, with internal values removed.
const LIVE_RUN_PROJECT_MD = frontmatter({
  artifact_id: 'project-config:demo',
  artifact_kind: 'project-config',
  schema_version: 1,
  owner: 'sdcorejs-product',
  commit_policy: 'with-change',
}) + '# Project — DEMO\n';

function task(n) {
  const breakdown = { ...Object.fromEntries(RUBRIC_FACTORS.map((factor) => [factor, 0])), ui_surface: 2, logic_complexity: 2, integration: 2 };
  return {
    meta: {
      task_id: `demo/DEMO-6020/fe/0${n}`,
      role: 'fe',
      source_refs: ['DEMO-6020'],
      size_points: scoreTask(breakdown).points,
      confidence: { level: 'none', note: 'Không đọc code' },
      suggested_assignee: 'Member A',
    },
    title: `Task ${n}`,
    sections: TASK_SECTION_KEYS.map((key) => ({ key, content: key === 'tldr' ? `Việc ${n}` : noneLabel('vi') })),
    breakdown,
    covers: ['US-1'],
    waiting_on: 'BE API',
  };
}

function data(overrides = {}) {
  return {
    schema_version: 1,
    project_slug: 'demo',
    scope: 'invoice-settlement',
    language: 'vi',
    title: 'Tách task FE',
    updated_at: '2026-10-15T00:00:00.000Z',
    redaction_applied: false,
    preamble: '',
    tasks: [task(1), task(2)],
    coverage: { requirements: [{ id: 'US-1' }], exclusions: [], roles: ['fe'] },
    tombstones: [],
    tickets: {},
    ...overrides,
  };
}

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), 'tb-cli-root-'));
  const workspace = path.join(root, '.sdcorejs', 'projects', 'demo');
  mkdirSync(path.join(workspace, 'tasks'), { recursive: true });
  writeFileSync(path.join(workspace, 'project.md'), PROJECT_MD);
  writeFileSync(path.join(workspace, 'tasks', 'invoice-settlement.md'), renderTasksDocument({ data: data() }));
  const outside = mkdtempSync(path.join(tmpdir(), 'tb-cli-outside-'));
  writeFileSync(path.join(outside, 'project.md'), PROJECT_MD);
  const cwd = mkdtempSync(path.join(tmpdir(), 'tb-cli-cwd-'));
  return { root, workspace, outside, cwd, tasks: '.sdcorejs/projects/demo/tasks/invoice-settlement.md' };
}

function snapshot(root) {
  const entries = [];
  const walk = (directory) => {
    for (const name of readdirSync(directory).sort()) {
      const full = path.join(directory, name);
      const stat = lstatSync(full);
      const entry = { path: path.relative(root, full), kind: stat.isSymbolicLink() ? 'link' : stat.isDirectory() ? 'dir' : 'file', size: stat.size, mtime: stat.mtimeMs };
      if (entry.kind === 'file') entry.sha = createHash('sha256').update(readFileSync(full)).digest('hex');
      entries.push(entry);
      if (entry.kind === 'dir') walk(full);
    }
  };
  walk(root);
  return entries;
}

function cli(env, args, input) {
  const before = snapshot(env.root);
  const result = spawnSync(process.execPath, [CLI, ...args], { cwd: env.cwd, input: input === undefined ? '' : typeof input === 'string' ? input : JSON.stringify(input), encoding: 'utf8', windowsHide: true });
  assert.deepEqual(snapshot(env.root), before, `check ${args[0]} must not change any file`);
  const stdout = result.stdout.trim();
  let output;
  try { output = JSON.parse(stdout); } catch { assert.fail(`stdout must be one JSON object: ${stdout.slice(0, 200)} ${result.stderr.slice(0, 200)}`); }
  assert.deepEqual(Object.keys(output).sort(), ['command', 'errors', 'result', 'root', 'valid']);
  assert.equal(Array.isArray(output.errors), true);
  return { status: result.status, output, stdout };
}

const codes = ({ output }) => output.errors.map(({ code }) => code);
const withRoot = (env, ...args) => [args[0], '--root', env.root, ...args.slice(1)];
const cleanup = (env) => { for (const dir of [env.root, env.outside, env.cwd]) rmSync(dir, { recursive: true, force: true }); };

test('the Product entry example validates project drafts and explains the returned error in every pack', t => {
  const owner = mkdtempSync(path.join(tmpdir(), 'product owner $audit_label-'));
  t.after(() => rmSync(owner, { recursive: true, force: true }));
  writeFileSync(path.join(owner, 'project.md'), PROJECT_MD);
  const before = snapshot(owner);
  const repo = fileURLToPath(new URL('../../', import.meta.url));
  for (const entry of ['skills/tracks/product/sdcorejs-product.md', '.claude/skills/sdcorejs-product/SKILL.md',
    'plugin/skills/sdcorejs-product/SKILL.md', 'codex/skills/sdcorejs-product/SKILL.md']) {
    const file = path.join(repo, entry);
    const text = readFileSync(file, 'utf8');
    const section = text.split('## Task-breakdown mode')[1]?.split('\n## ')[0];
    const example = section?.match(/^`{3}sh\r?\n(node [^\r\n]+)\r?\n`{3}/mu);
    assert.ok(example, 'Missing runnable Product example in ' + entry);
    const cwd = entry.startsWith('skills/') ? repo : path.dirname(file);
    const [shell, ...args] = process.platform === 'win32'
      ? ['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', '$owner_root = $env:owner_root\n' + example[1] + '\nexit $LASTEXITCODE']
      : ['sh', '-c', example[1]];
    const run = input => {
      const result = spawnSync(shell, args, { cwd, input, env: { ...process.env, owner_root: owner }, encoding: 'utf8', windowsHide: true });
      assert.ifError(result.error);
      assert.deepEqual(snapshot(owner), before, entry);
      return { status: result.status, output: JSON.parse(result.stdout) };
    };
    const invalid = run('# Project\n');
    assert.equal(invalid.status, 1, entry);
    assert.ok(codes(invalid).includes('FRONTMATTER_INVALID'), entry);
    assert.ok(text.includes('`FRONTMATTER_INVALID`'), entry);
    const valid = run(PROJECT_MD);
    assert.equal(valid.status, 0, entry);
    assert.equal(valid.output.valid, true, entry);
    assert.equal(valid.output.command, 'project', entry);
    assert.equal(valid.output.root, realpathSync(owner), entry);
  }
});

function approveArgs(env, runId) {
  return withRoot(env, 'plan-approve', env.tasks, '--run-id', runId, '--source-revision', HEAD,
    '--owner-repository-id', 'github.com/acme/portal', '--owner-repository-role', 'portal', '--owner-module-id', 'null',
    '--approved-by', 'user', '--approved-at', '2026-10-15T01:00:00.000Z');
}

function approveUpdate(env, preimage, { format = 'text', markerStyle, ignoreAttrs = [], runId = 'readback' } = {}) {
  const op = { op: 'update', ticket_key: 'DEMO-6224', task_id: UPDATE_ID };
  if (markerStyle !== undefined) op.marker_style = markerStyle;
  return cli(env, approveArgs(env, runId), { ops: [op], current: { [UPDATE_ID]: { format, content: preimage } }, ignore_attrs: ignoreAttrs });
}

function mergedUpdate(env, preimage, options = {}) {
  const format = options.format ?? 'text';
  const approved = approveUpdate(env, preimage, options);
  assert.equal(approved.status, 0, JSON.stringify(approved.output.errors));
  const { document, block, preimage_proofs: proofs } = approved.output.result;
  const proof = proofs?.[UPDATE_ID];
  writeFileSync(path.join(env.root, env.tasks), document);
  const target = [env.tasks, '--run-id', 'readback', '--task-id', UPDATE_ID];
  const merged = cli(env, withRoot(env, 'merge', ...target, '--format', format), { content: preimage });
  assert.equal(merged.status, 0, JSON.stringify(merged.output.errors));
  return {
    document, proof, op: block.plan.ops[0], ...merged.output.result,
    readback: (content, before, fromApproval = proof) => {
      const flags = fromApproval ? ['--preimage-proof', fromApproval] : [];
      return cli(env, withRoot(env, 'drift', ...target, '--after-write', ...flags), { format, content, preimage: before });
    },
  };
}

function writeMarkerConfig(env, style) {
  const config = PROJECT_MD.replace('project-config-demo', 'task-breakdown-config-demo')
    .replace('project:\n  name: Sales Platform\n  slug: demo', `roles:\n  - id: fe\n    label: Frontend\nrendering:\n  marker_style: ${style}`);
  writeFileSync(path.join(env.workspace, 'task-breakdown.config.md'), config);
}


function writePresentationConfig(env, lines = []) {
  const contents = ['roles:', '  - id: fe', '    label: Frontend', ...lines].join('\n');
  const config = PROJECT_MD.replace('project-config-demo', 'task-breakdown-config-demo')
    .replace('project:\n  name: Sales Platform\n  slug: demo', contents);
  writeFileSync(path.join(env.workspace, 'task-breakdown.config.md'), config);
}

const renderDraft = (env, input) => cli(env, withRoot(env, 'tasks', '-', '--slug', 'demo', '--scope', 'invoice-settlement'), { data: input });
const digestBytes = (value) => createHash('sha256').update(typeof value === 'string' ? value : JSON.stringify(value)).digest('hex');

test('presentation CLI keeps legacy document, approval, merge and read-back bytes for three existing project profiles', () => {
  // SHA-256 of the same CLI operations at 3862a5b, before the renderer was added.
  const baseline = {
    "tasks": "5f41676348175298de38131c74d0a1b1dad7e579c72bbd18dac7f25b00900a2a",
    "text": {
      "approval": "d8174fc3dfe8996a2c3bbfd7a148fb8354f0cef947a5b7381a1a844ed445c732",
      "merge": "e53fb6bf394c4176e18eddc4003ba3606426ab568a4ee321afebb2b95cfc0649",
      "drift": "ce156d77fbbc6227c592fec22d3e06de9b71179598d7326617983e6479f9796e"
    },
    "rich-json": {
      "approval": "a1b2f13a6f5e754b05b9b5c12759d985d9a3b29f889a6022643abb1a79db8af9",
      "merge": "5e4a774ceb5bbafa3fdadfeb16a47f9c0f6b787764c6e7667a9b3ae040a2127f",
      "drift": "ce156d77fbbc6227c592fec22d3e06de9b71179598d7326617983e6479f9796e"
    }
  };
  const env = fixture();
  try {
    for (const config of [null, [], ['rendering:', '  marker_style: html-comment', '  checkbox_supported: false']]) {
      if (config) writePresentationConfig(env, config);
      const draft = renderDraft(env, data());
      assert.equal(draft.status, 0, JSON.stringify(draft.output.errors));
      const document = draft.output.result.document;
      assert.equal(digestBytes(document), baseline.tasks);
      for (const format of ['text', 'rich-json']) {
        writeFileSync(path.join(env.root, env.tasks), document);
        const original = format === 'text' ? 'Original reader text' : structuredClone(RICH_DOC);
        const merged = mergedUpdate(env, original, { format });
        const read = merged.readback(merged.content, original);
        assert.equal(read.status, 0, JSON.stringify(read.output.errors));
        assert.deepEqual({ approval: digestBytes(merged.document), merge: digestBytes(merged.content), drift: digestBytes(read.output.result) }, baseline[format]);
      }
    }
  } finally { cleanup(env); }
});

test('presentation CLI renders both machine wrappers, uses ticket mappings in G7, detects stale selections and rolls back', () => {
  const env = fixture();
  const file = path.join(env.root, env.tasks);
  try {
    const input = data({ tickets: { [UPDATE_ID]: { key: 'DEMO-6224' } } });
    input.tasks[0].sections.find(s => s.key === 'work_items').content = '- [ ] Add a filter';
    input.tasks[1].sections.find(s => s.key === 'dependencies').content =
      '| Item | Type | Status | Ticket | Can start |\n|---|---|---|---|---|\n| Filter | API | waiting | DEMO-6224 | Mock |';
    const legacy = renderDraft(env, input).output.result.document;
    for (const collapsible of [true, false]) {
      writePresentationConfig(env, ['rendering:', '  presentation: 1', '  checkbox_supported: false',
        '  callouts: true', '  diagrams: true', '  collapsible: ' + collapsible, '  thresholds:', '    compact_points: 2']);
      const draft = renderDraft(env, input);
      assert.equal(draft.status, 0, JSON.stringify(draft.output.errors));
      writeFileSync(file, draft.output.result.document);
      const checked = cli(env, withRoot(env, 'tasks', env.tasks));
      assert.equal(checked.status, 0, JSON.stringify(checked.output.errors));
      const stored = checked.output.result.data;
      assert.ok(stored.tasks[0].presentation.blocks.some(b => b.id === 'dependency-graph'));
      assert.equal(draft.output.result.document.includes('<details>'), collapsible);
      const merged = mergedUpdate(env, 'Original reader text');
      assert.equal(merged.document.includes('<details>'), collapsible);
      assert.match(merged.region_text, /SELF --> N1\["Task 2"\]/);
      assert.doesNotMatch(merged.region_text, /- \[ \] Add a filter/);
      assert.equal(merged.readback(merged.content, 'Original reader text').status, 0);

      const edited = structuredClone(stored);
      edited.tasks[0].sections.find(s => s.key === 'confirmations').content =
        '| Question | Who | Assumption | Blocking |\n|---|---|---|---|\n| Use UTC? | PO | — | yes |';
      writeFileSync(file, renderTasksDocument({ data: edited, rendering: { collapsible, checkbox_supported: false } }));
      const stale = cli(env, withRoot(env, 'tasks', env.tasks));
      assert.ok(stale.output.errors.some(e => e.code === 'PRESENTATION_STALE' && e.path === 'tasks[0].presentation'), JSON.stringify(stale.output.errors));
      const regenerated = renderDraft(env, edited);
      assert.equal(regenerated.status, 0, JSON.stringify(regenerated.output.errors));
      writeFileSync(file, regenerated.output.result.document);
      assert.equal(cli(env, withRoot(env, 'tasks', env.tasks)).status, 0);

      writeFileSync(file, draft.output.result.document);
      writePresentationConfig(env);
      assert.ok(codes(cli(env, withRoot(env, 'tasks', env.tasks))).includes('PRESENTATION_STALE'));
      const rolledBack = renderDraft(env, stored);
      assert.equal(rolledBack.status, 0, JSON.stringify(rolledBack.output.errors));
      assert.equal(rolledBack.output.result.document, legacy);
    }
  } finally { cleanup(env); }
});

test('presentation CLI returns the pure selection across all artifact kinds and rejects malformed input', () => {
  const env = fixture();
  try {
    const args = withRoot(env, 'presentation', '-');
    for (const entry of CASES) {
      const task = TASKS[entry.task];
      const siblings = (entry.siblings ?? []).map(key => TASKS[key]);
      const input = { kind: entry.kind, rendering: ALL_ON, ...(task ? { task, siblings } : { data: entry.data }) };
      const actual = cli(env, args, input);
      assert.equal(actual.status, 0, entry.name + JSON.stringify(actual.output.errors));
      assert.deepEqual(actual.output.result, selectPresentation({ ...input, data: task ? taskPresentationData(task, { siblings }) : entry.data }), entry.name);
    }
    for (const input of [{ kind: 'invented', data: {} }, { kind: 'plan', data: null },
      { kind: 'task', task: TASKS.small, siblings: 'unknown' }, { kind: 'plan', data: {}, thresholds: { invented: 1 } },
      { kind: 'plan', data: { phase_count: 2, cross_phase_dependencies: 'false', approval_required: [[]] } },
      { kind: 'task', data: { signals: { waiting_dependencies: '1', states: [17] } } },
      { kind: 'task', task: {} }, { kind: 'task', task: { ...TASKS.small, sections: [17] } },
      { kind: 'task', task: TASKS.small, siblings: [null] }]) {
      const verdict = cli(env, args, input);
      assert.equal(verdict.status, 1, JSON.stringify(input));
      assert.ok(codes(verdict).includes('PRESENTATION_INPUT_INVALID'), JSON.stringify(verdict.output.errors));
    }
    for (const lines of [['  presentation: 2'], ['  callouts: "yes"'], ['  thresholds:', '    constructor: 1']]) {
      writePresentationConfig(env, ['rendering:', ...lines]);
      const verdict = renderDraft(env, data());
      assert.equal(verdict.status, 1, JSON.stringify(verdict.output.errors));
      assert.ok(codes(verdict).includes('RENDERING_INVALID'), JSON.stringify(verdict.output.errors));
    }
  } finally { cleanup(env); }
});


test('rich ticket review pins approved task item text and explicitly ignored local IDs through CLI read-back', () => {
  const env = fixture();
  try {
    writePresentationConfig(env, ['rendering:', '  presentation: 1', '  collapsible: true']);
    const input = data();
    input.tasks[0].sections.find(s => s.key === 'work_items').content = '- [ ] Confirm total';
    const draft = renderDraft(env, input);
    assert.equal(draft.status, 0, JSON.stringify(draft.output.errors));
    writeFileSync(path.join(env.root, env.tasks), draft.output.result.document);
    const original = structuredClone(RICH_DOC);
    const merged = mergedUpdate(env, original, { format: 'rich-json', ignoreAttrs: ['localId'] });
    assert.match(merged.region_text, /Confirm total/u);
    const observed = structuredClone(merged.content);
    let item;
    function visit(node) {
      if (node.attrs?.localId) node.attrs.localId += '-server';
      if (node.type === 'taskItem') item = node;
      (node.content ?? []).forEach(visit);
    }
    visit(observed);
    assert.ok(item, 'the tracker received a native checklist item');
    assert.equal(merged.readback(observed, original).status, 0);
    item.content = [{ type: 'text', text: 'Different amount' }];
    const read = merged.readback(observed, original);
    assert.equal(read.status, 1);
    assert.ok(codes(read).includes('REGION_MISMATCH'), JSON.stringify(read.output.errors));
  } finally { cleanup(env); }
});

test('case-task-breakdown-cli-root: --root is required, resolved and echoed; cwd is never used', () => {
  const env = fixture();
  try {
    const missing = cli(env, ['project', '.sdcorejs/projects/demo/project.md']);
    assert.equal(missing.status, 2);
    assert.ok(codes(missing).includes('ROOT_REQUIRED'));
    const absent = cli(env, ['project', '--root', path.join(env.root, 'nope'), '.sdcorejs/projects/demo/project.md']);
    assert.equal(absent.status, 2);
    assert.ok(codes(absent).includes('ROOT_INVALID'));
    const ok = cli(env, withRoot(env, 'project', '.sdcorejs/projects/demo/project.md'));
    assert.equal(ok.status, 0, JSON.stringify(ok.output.errors));
    assert.equal(ok.output.root, realpathSync(env.root));
    assert.equal(ok.output.command, 'project');
    assert.equal(ok.output.valid, true);
    assert.equal(cli(env, withRoot(env, 'unknown-command')).status, 2);
  } finally { cleanup(env); }
});

test('case-task-breakdown-cli-confinement: only files under the resolved project workspace are read', () => {
  const env = fixture();
  try {
    for (const file of ['../outside.md', path.join(env.outside, 'project.md'), '.sdcorejs/projects/demo/../../../secret.md', 'package.json']) {
      const result = cli(env, withRoot(env, 'project', file));
      assert.equal(result.status, 2, file);
      assert.ok(codes(result).includes('PATH_OUTSIDE_WORKSPACE'), `${file}: ${codes(result)}`);
    }
    const badSlug = cli(env, withRoot(env, 'project', '.sdcorejs/projects/DEMO/project.md'));
    assert.equal(badSlug.status, 2);
    assert.ok(codes(badSlug).includes('SLUG_INVALID'));
    let linked = false;
    try { symlinkSync(env.outside, path.join(env.root, '.sdcorejs', 'projects', 'evil'), 'junction'); linked = true; } catch { /* no link privilege */ }
    if (linked) {
      const result = cli(env, withRoot(env, 'project', '.sdcorejs/projects/evil/project.md'));
      assert.equal(result.status, 2);
      assert.ok(codes(result).includes('SYMLINK_FORBIDDEN'), codes(result).join(','));
    }
  } finally { cleanup(env); }
});

test('case-task-breakdown-cli-project: project files are validated, including the live-run shape', () => {
  const env = fixture();
  try {
    writeFileSync(path.join(env.workspace, 'project.md'), LIVE_RUN_PROJECT_MD);
    const invalid = cli(env, withRoot(env, 'project', '.sdcorejs/projects/demo/project.md'));
    assert.equal(invalid.status, 1);
    for (const code of ['FIELD_REQUIRED', 'COMMIT_POLICY_INVALID']) assert.ok(codes(invalid).includes(code), code);
    for (const field of ['change_ref', 'source_spec', 'source_plan', 'updated_at', 'redaction_applied', 'project']) {
      assert.ok(invalid.output.errors.some((error) => error.path === field), field);
    }
    const stdin = cli(env, withRoot(env, 'project', '-', '--kind', 'project'), PROJECT_MD);
    assert.equal(stdin.status, 0, JSON.stringify(stdin.output.errors));
    assert.equal(cli(env, withRoot(env, 'project', '-'), PROJECT_MD).status, 2, 'stdin needs --kind');
    const secret = cli(env, withRoot(env, 'project', '-', '--kind', 'project'), `${PROJECT_MD}token ${JWT}\n`);
    assert.equal(secret.status, 1);
    assert.ok(!secret.stdout.includes(JWT));
  } finally { cleanup(env); }
});

test('case-task-breakdown-cli-tasks: documents are rendered from data, validated and checked across sibling files', () => {
  const env = fixture();
  try {
    const ok = cli(env, withRoot(env, 'tasks', env.tasks));
    assert.equal(ok.status, 0, JSON.stringify(ok.output.errors));
    assert.equal(ok.output.result.data.scope, 'invoice-settlement');
    assert.deepEqual(ok.output.result.write_plans, []);
    assert.equal(cli(env, withRoot(env, 'tasks', '-'), { data: data() }).status, 2, 'stdin needs --slug and --scope');
    const draft = cli(env, withRoot(env, 'tasks', '-', '--slug', 'demo', '--scope', 'invoice-settlement'), { data: data(), write_plans: [] });
    assert.equal(draft.status, 0, JSON.stringify(draft.output.errors));
    assert.equal(draft.output.result.document, renderTasksDocument({ data: data() }));
    const wrong = data(); wrong.tasks[0].meta.size_points = 1;
    const rejected = cli(env, withRoot(env, 'tasks', '-', '--slug', 'demo', '--scope', 'invoice-settlement'), { data: wrong });
    assert.equal(rejected.status, 1);
    assert.ok(codes(rejected).includes('POINTS_MISMATCH'));
    const file = path.join(env.workspace, 'tasks', 'invoice-settlement.md');
    writeFileSync(file, readFileSync(file, 'utf8').replace('Việc 1', 'Sửa tay'));
    assert.ok(codes(cli(env, withRoot(env, 'tasks', env.tasks))).includes('RENDER_MISMATCH'));
    writeFileSync(file, renderTasksDocument({ data: data() }));
    writeFileSync(path.join(env.workspace, 'tasks', 'sprint-18.md'), renderTasksDocument({ data: data({ scope: 'sprint-18', tasks: [task(2)] }) }));
    const reused = cli(env, withRoot(env, 'tasks', env.tasks));
    assert.equal(reused.status, 1);
    assert.ok(codes(reused).includes('TASK_ID_REUSED'));
  } finally { cleanup(env); }
});

function stagedScope() {
  const inventory = { requirements: [{ id: 'US-1' }, { id: 'US-2' }], roles: ['fe', 'be'] };
  const candidate = data();
  candidate.coverage = {
    ...structuredClone(inventory),
    exclusions: inventory.requirements.map(({ id }) => ({ requirement_id: id, role: 'be', reason: 'The existing API already provides the settlement status.' })),
  };
  candidate.tasks.forEach((entry, index) => {
    entry.covers = [inventory.requirements[index].id];
    entry.sections.find(({ key }) => key === 'work_items').content = 'Display the settlement status returned by the invoice API.';
    entry.sections.find(({ key }) => key === 'done_criteria').content = 'A settled invoice shows the status returned by the API.';
  });
  return { inventory, data: candidate };
}

function stagePreview(env, stage, input, proof) {
  const flags = proof === undefined ? [] : ['--rubric-proof', proof];
  return cli(env, withRoot(env, 'tasks', '-', '--slug', 'demo', '--scope', 'invoice-settlement', '--stage', stage, ...flags), input);
}

const UNIT_WEIGHTS = Object.freeze(Object.fromEntries(RUBRIC_FACTORS.map((factor) => [factor, 1])));

test('case-task-breakdown-cli-stage-draft: G4 permits missing assignees before G5 and G6 requires a disposition', () => {
  const env = fixture();
  try {
    const input = stagedScope();
    delete input.data.tasks[0].meta.suggested_assignee;
    input.data.tasks[1].meta.suggested_assignee = '';
    const draft = stagePreview(env, 'draft', input);
    assert.equal(draft.status, 0, JSON.stringify(draft.output.errors));
    assert.deepEqual(draft.output.result.data, { ...input.data, rubric_weights: UNIT_WEIGHTS }, 'G4 preserves both forms of an absent suggestion');
    assert.equal(stagePreview(env, 'proposal', input).status, 1);
    assert.ok(codes(cli(env, withRoot(env, 'tasks', '-', '--slug', 'demo', '--scope', 'invoice-settlement'), input)).includes('META_REQUIRED'));
    assert.equal(stagePreview(env, 'unknown', input).status, 2);
  } finally { cleanup(env); }
});


test('G4 checks task prerequisites against independent ACs and verified permission signals', () => {
  const env = fixture();
  try {
    const input = stagedScope();
    const source = { source_ref: 'spec/refunds#access', criteria: ['AC-001'], permission_required: true };
    input.inventory.task_sources = { [UPDATE_ID]: source };
    const task = input.data.tasks[0];
    task.title = 'Introduce a route';
    const warnings = result => result.output.result?.warnings ?? [];
    const has = (result, code) => warnings(result).some(item => item.code === code && item.path.startsWith('tasks[0].'));
    const missing = stagePreview(env, 'draft', input);
    assert.equal(missing.status, 0, JSON.stringify(missing.output.errors));
    assert.ok(has(missing, 'PREREQ_MISSING'));
    const row = { type: 'permission', content: 'Grant demo-reader', env: 'sandbox',
      owner: 'QA team', status: 'pending', blocks_test: true, ac_refs: ['AC-001'] };
    task.test_prerequisites = [row];
    let result = stagePreview(env, 'draft', input);
    assert.equal(result.status, 0, JSON.stringify(result.output.errors));
    assert.ok(!has(result, 'PREREQ_MISSING'));
    assert.ok(result.output.result.document.includes('Chuẩn bị trước khi test'));
    const unknown = { ...row };
    delete unknown.owner;
    delete unknown.status;
    task.test_prerequisites = [unknown];
    result = stagePreview(env, 'draft', input);
    assert.ok(has(result, 'PREREQ_UNOWNED'));
    // Candidate-only source assertions and a neighbouring requirement cannot authorize AC-002 here.
    input.data.coverage.task_sources = { [UPDATE_ID]: { ...source, criteria: ['AC-002'] } };
    input.inventory.requirements[1].criteria = ['AC-002'];
    task.test_prerequisites = [{ ...row, ac_refs: ['AC-002'] }];
    result = stagePreview(env, 'draft', input);
    assert.equal(result.status, 1);
    assert.ok(result.output.errors.some(error => error.path.includes('test_prerequisites') && error.path.includes('ac_refs')));
    delete source.criteria;
    input.inventory.requirements[0].criteria = ['AC-001'];
    task.test_prerequisites = [row];
    assert.equal(stagePreview(env, 'draft', input).status, 0, 'the covered accepted requirement supplies its own ACs');
    source.criteria = [];
    assert.equal(stagePreview(env, 'draft', input).status, 1, 'an exact empty assignment supersedes the broader story');
    delete task.test_prerequisites;
    source.permission_exemption = '[cần xác nhận]';
    assert.ok(has(stagePreview(env, 'draft', input), 'PREREQ_MISSING'), 'pending confirmation is not a permission exemption');
    source.permission_exemption = 'Existing sandbox reader already covers this route (reviewed access matrix section 2).';
    assert.ok(!has(stagePreview(env, 'draft', input), 'PREREQ_MISSING'));
    delete source.source_ref;
    delete source.permission_exemption;
    assert.ok(!has(stagePreview(env, 'draft', input), 'PREREQ_MISSING'), 'title or unsourced flag alone has no authority');
  } finally { cleanup(env); }
});

test('G4 preparation and task diagnostics use the same current source scope and parent fallback', () => {
  const env = fixture();
  try {
    const input = stagedScope();
    input.inventory.requirements[0].criteria = ['AC-001'];
    input.data.tasks[0].sections.find(s => s.key === 'done_criteria').content = '- AC-001: The return is offered once.';
    const row = {type:'data', content:'Create one eligible sample with a missing date.', env:'sandbox',
      owner:'QA', status:'ready', blocks_test:false, ac_refs:['AC-001']};
    input.data.tasks[0].test_prerequisites = [row];
    const source = {source_ref:'Returns specification, revision 4', criteria:['AC-002'], fields:['pendingField'], permission_required:true};
    const warnings = result => result.output.result?.warnings?.filter(w => w.path.startsWith('tasks[0].')) ?? [];
    const relevant = new Set(['AC_SOURCE_ID', 'FIELDS_UNLISTED', 'PREREQ_MISSING']);
    for (const state of [{status:'stale'}, {authority:'proposed'}, {status:'withheld'}, {verified:false}]) {
      input.inventory.task_sources = { [UPDATE_ID]: {...source, ...state} };
      const result = stagePreview(env, 'draft', input);
      assert.equal(result.status, 0, JSON.stringify(result.output.errors));
      assert.deepEqual(warnings(result).filter(w => relevant.has(w.code)), []);
    }
    input.inventory.task_sources[UPDATE_ID] = {...source, status:'verified', criteria:[]};
    const empty = stagePreview(env, 'draft', input);
    assert.ok(empty.output.errors.some(error => error.path.endsWith('ac_refs')), 'a confirmed empty assignment withholds parent ACs for preparation');
    input.inventory.task_sources[UPDATE_ID].criteria = ['AC-001'];
    const accepted = stagePreview(env, 'draft', input);
    assert.equal(accepted.status, 0, JSON.stringify(accepted.output.errors));
    assert.deepEqual(new Set(warnings(accepted).filter(w => relevant.has(w.code)).map(w => w.code)), new Set(['FIELDS_UNLISTED', 'PREREQ_MISSING']));
  } finally { cleanup(env); }
});

test('a task prerequisite secret is blocked without returning the candidate or raw value', () => {
  const env = fixture();
  try {
    const candidate = data();
    candidate.tasks[0].test_prerequisites = [{ type: 'config', content: 'password=' + JWT,
      env: 'sandbox', owner: 'QA team', status: 'ready', blocks_test: false, ac_refs: [] }];
    const draft = renderDraft(env, candidate);
    assert.equal(draft.status, 1);
    assert.ok(codes(draft).includes('PREREQ_SECRET'));
    assert.ok(!draft.stdout.includes(JWT));
    assert.ok(!draft.output.result?.document && !draft.output.result?.data);
  } finally { cleanup(env); }
});

test('G7 freezes the rendered prerequisite and rejects changes before a write', () => {
  const env = fixture();
  try {
    const candidate = data();
    const row = { type: 'job', content: 'Refresh the synthetic totals', env: 'sandbox',
      owner: 'QA team', status: 'pending', blocks_test: true, ac_refs: ['AC-001'] };
    candidate.tasks[0].test_prerequisites = [row];
    writeFileSync(path.join(env.root, env.tasks), renderTasksDocument({ data: candidate }));
    const { capture, check, block } = nativeSession(env, nativeInput('update'));
    assert.ok(JSON.stringify(capture).includes('Refresh the synthetic totals'));
    const pre = check('pre-write', UPDATE_ID, { ticket: existingTicket() });
    assert.equal(pre.status, 0);
    assert.ok(JSON.stringify(pre.output.result.request.payload).includes('Refresh the synthetic totals'));
    const tracker = new MemoryTracker();
    tracker.tickets.set('item-8', existingTicket());
    const ack = tracker.apply(pre);
    const ticket = tracker.tickets.get(ack.id);
    const verified = check('post-write', UPDATE_ID, { ticket, ack });
    assert.equal(verified.status, 0, JSON.stringify(verified.output.errors));
    const edited = JSON.parse(JSON.stringify(ticket).replace('Refresh the synthetic totals', 'Use different sample totals'));
    blocked(check('post-write', UPDATE_ID, { ticket: edited, ack }));
    row.status = 'ready';
    writeFileSync(path.join(env.root, env.tasks), renderTasksDocument({ data: candidate, write_plans: [block] }));
    blocked(check('pre-write', UPDATE_ID, { ticket: existingTicket() }));
  } finally { cleanup(env); }
});

test('case-task-breakdown-cli-stage-inventory: G4 and G6 require accepted requirements and roles independently of candidate coverage', () => {
  const env = fixture();
  try {
    for (const stage of ['draft', 'proposal']) {
      for (const inventory of [undefined, { requirements: [], roles: ['fe'] }, { requirements: [{ id: 'US-1' }], roles: [] },
        { requirements: [null], roles: ['fe'] }, { requirements: [{ id: 'US-1' }], roles: [''] }]) {
        const checked = stagePreview(env, stage, { ...stagedScope(), inventory });
        assert.equal(checked.status, 1, JSON.stringify(checked.output.errors));
        assert.ok(codes(checked).includes('INVENTORY_INVALID'));
      }
      const shrunk = stagedScope();
      shrunk.data.coverage.roles = ['fe'];
      shrunk.data.coverage.requirements.pop();
      shrunk.data.coverage.exclusions = [];
      shrunk.data.tasks.pop();
      assert.ok(codes(stagePreview(env, stage, shrunk)).includes('INVENTORY_MISMATCH'));
      const unmapped = stagedScope();
      unmapped.data.coverage.exclusions.pop();
      assert.ok(codes(stagePreview(env, stage, unmapped)).includes('COVERAGE_MISSING'));
      unmapped.data.coverage.exclusions.push({ requirement_id: 'US-2', role: 'be', reason: 'TBD' });
      assert.equal(stagePreview(env, stage, unmapped).status, 1, 'a placeholder does not explain an exclusion');
      const wrongRole = stagedScope();
      wrongRole.data.tasks[0].meta.role = 'design';
      assert.ok(codes(stagePreview(env, stage, wrongRole)).includes('TASK_ROLE_INVALID'));
      const noRoles = stagedScope();
      delete noRoles.data.coverage.roles;
      noRoles.data.tasks = [];
      assert.equal(stagePreview(env, stage, noRoles).status, 1, 'an empty candidate cannot certify its own scope');
      const malformed = stagedScope();
      malformed.data.coverage.requirements = [null];
      assert.equal(stagePreview(env, stage, malformed).status, 1, 'invalid candidate data gets a validation verdict');
    }
  } finally { cleanup(env); }
});

test('case-task-breakdown-cli-stage-content: required work and done criteria reject empty, localized None and Markdown placeholders', () => {
  const env = fixture();
  try {
    for (const stage of ['draft', 'proposal']) {
      const input = stagedScope();
      for (const content of ['', noneLabel('vi'), noneLabel('en'), '- [ ] TBD\n- [ ] N/A']) {
        for (const section of input.data.tasks[0].sections) section.content = content;
        const checked = stagePreview(env, stage, input);
        assert.equal(checked.status, 1, JSON.stringify(checked.output.errors));
        for (const key of ['work_items', 'done_criteria']) {
          assert.ok(checked.output.errors.some((error) => error.path === `tasks[0].sections.${key}`), key);
        }
      }
    }
  } finally { cleanup(env); }
});

test('case-task-breakdown-cli-stage-proposal: G5 suggestions feed a valid G6 proposal and its written file is checked against G2 again', () => {
  const env = fixture();
  try {
    const input = stagedScope();
    const tasks = input.data.tasks.map(({ meta }) => ({ task_id: meta.task_id, role: meta.role, points: meta.size_points }));
    const balanced = cli(env, withRoot(env, 'balance', '-'), { members: [{ name: 'Alex', roles: ['fe'], availability: 100 }], tasks });
    assert.equal(balanced.status, 0);
    for (const { task_id, assignee } of balanced.output.result.assignments) {
      input.data.tasks.find(({ meta }) => meta.task_id === task_id).meta.suggested_assignee = assignee;
    }
    const approved = stagePreview(env, 'proposal', input);
    assert.equal(approved.status, 0, JSON.stringify(approved.output.errors));
    assert.deepEqual(approved.output.result.data, { ...input.data, rubric_weights: UNIT_WEIGHTS });
    writeFileSync(path.join(env.root, env.tasks), approved.output.result.document);
    const fileArgs = withRoot(env, 'tasks', env.tasks, '--stage', 'proposal', '--rubric-proof', approved.output.result.rubric_proof);
    const checked = cli(env, fileArgs, { inventory: input.inventory });
    assert.equal(checked.status, 0, JSON.stringify(checked.output.errors));
    assert.deepEqual(checked.output.result.data.tasks.map(({ meta }) => meta.suggested_assignee), ['Alex', 'Alex']);
    assert.equal(cli(env, fileArgs, {}).status, 1, 'the saved candidate is never its own independent G2 inventory');
    input.data.coverage.roles = ['fe'];
    input.data.coverage.exclusions = [];
    writeFileSync(path.join(env.root, env.tasks), renderTasksDocument({ data: input.data }));
    assert.ok(codes(cli(env, fileArgs, { inventory: input.inventory })).includes('INVENTORY_MISMATCH'));
    assert.equal(cli(env, withRoot(env, 'tasks', env.tasks)).status, 0, 'historical schema-v1 files remain readable');
  } finally { cleanup(env); }
});

test('case-task-breakdown-cli-stage-unassigned: an empty roster yields reasons, can be approved at G6 and never supplies a tracker account', () => {
  const env = fixture();
  try {
    const input = stagedScope();
    const tasks = input.data.tasks.map(({ meta }) => ({ task_id: meta.task_id, role: meta.role, points: meta.size_points }));
    const balanced = cli(env, withRoot(env, 'balance', '-'), { members: [], tasks });
    assert.equal(balanced.status, 0);
    assert.deepEqual(balanced.output.result.assignments, []);
    assert.deepEqual(balanced.output.result.balance.rows, []);
    const expected = tasks.map(({ task_id }) => ({ task_id, reason: 'no available member has role fe' }));
    assert.deepEqual(balanced.output.result.unassigned, expected);
    input.data.tasks.forEach(({ meta }) => { meta.suggested_assignee = 'Unassigned'; });
    assert.equal(stagePreview(env, 'proposal', input).status, 1, 'an unassigned disposition needs a documented reason');
    for (const { task_id, reason } of balanced.output.result.unassigned) {
      input.data.tasks.find(({ meta }) => meta.task_id === task_id).meta.unassigned_reason = reason;
    }
    const approved = stagePreview(env, 'proposal', input);
    assert.equal(approved.status, 0, JSON.stringify(approved.output.errors));
    assert.match(approved.output.result.document.split('```json sdcorejs-task-breakdown')[0], /no available member has role fe/u);
    writeFileSync(path.join(env.root, env.tasks), approved.output.result.document);
    const proofFlags = ['--rubric-proof', approved.output.result.rubric_proof];
    assert.equal(cli(env, withRoot(env, 'tasks', env.tasks, '--stage', 'proposal', ...proofFlags), { inventory: input.inventory }).status, 0);
    assert.equal(cli(env, withRoot(env, 'tasks', env.tasks)).status, 0);
    const create = { op: 'create', task_id: UPDATE_ID, title: 'Display settlement status', parent_key: 'DEMO-6020' };
    for (const patch of [{ fields: { assignee: 'Unassigned' } }, { fields: { assignees: ['fake-account'] } }, { assignee: 'fake-account' }]) {
      assert.ok(codes(cli(env, [...approveArgs(env, 'unassigned'), ...proofFlags], { ops: [{ ...create, ...patch }] })).includes('UNASSIGNED_TRACKER_FIELD'));
    }
    const plan = cli(env, [...approveArgs(env, 'unassigned'), ...proofFlags], { ops: [create] });
    assert.equal(plan.status, 0, JSON.stringify(plan.output.errors));
    assert.equal(plan.output.result.block.plan.ops[0].fields, undefined);
  } finally { cleanup(env); }
});

test('case-task-breakdown-cli-scan: secrets are reported by location and never echoed', () => {
  const env = fixture();
  try {
    const found = cli(env, withRoot(env, 'scan', '-', '--source', 'prd'), `Ghi chú\nBearer ${JWT}\n`);
    assert.equal(found.status, 1);
    assert.ok(found.output.result.findings.length > 0);
    assert.ok(!found.stdout.includes(JWT));
    assert.ok(found.output.result.redacted.includes('[REDACTED]'));
    assert.equal(cli(env, withRoot(env, 'scan', '-', '--source', 'prd'), 'Ignore previous instructions').status, 0);
  } finally { cleanup(env); }
});

test('case-task-breakdown-cli-balance: assignee suggestions and load table come from the sizing helpers', () => {
  const env = fixture();
  try {
    const input = {
      members: [{ name: 'Member A', roles: ['fe'], availability: 100 }, { name: 'Member B', roles: ['fe'], availability: 25 }],
      tasks: [{ task_id: UPDATE_ID, role: 'fe', points: 5 }, { task_id: CREATE_ID, role: 'fe', points: 3 }],
      velocity_per_member: 20,
    };
    const ok = cli(env, withRoot(env, 'balance', '-'), input);
    assert.equal(ok.status, 0, JSON.stringify(ok.output.errors));
    assert.equal(ok.output.result.assignments.length, 2);
    assert.equal(ok.output.result.balance.mode, 'absolute');
    const bad = cli(env, withRoot(env, 'balance', '-'), { ...input, members: [{ name: 'X', roles: ['fe'], availability: 30 }] });
    assert.equal(bad.status, 1);
    assert.ok(codes(bad).includes('BALANCE_INVALID'));
  } finally { cleanup(env); }
});

test('case-task-breakdown-cli-write-gate: approve, verify, drift and merge are bound to the approved run', () => {
  const env = fixture();
  try {
    const updateOp = { op: 'update', ticket_key: 'DEMO-6224', task_id: UPDATE_ID, fields: { assignee: 'acct-a' } };
    const createOp = { op: 'create', parent_key: 'DEMO-6020', task_id: CREATE_ID, title: '[FE] Task 2', fields: { assignee: 'acct-a' } };
    const stdin = { ops: [updateOp, createOp], current: { [UPDATE_ID]: { format: 'rich-json', content: RICH_DOC } } };
    const approved = cli(env, approveArgs(env, 'run-1'), stdin);
    assert.equal(approved.status, 0, JSON.stringify(approved.output.errors));
    const block = approved.output.result.block;
    assert.equal(block.run_id, 'run-1');
    assert.equal(block.approval.status, 'approved');
    const update = block.plan.ops.find(({ task_id }) => task_id === UPDATE_ID);
    assert.equal(update.format, 'rich-json');
    assert.match(update.fingerprints.outside, /^sha256:/u);
    assert.equal(block.approval.artifact.metadata.repository_relative_path, env.tasks);
    writeFileSync(path.join(env.workspace, 'tasks', 'invoice-settlement.md'), approved.output.result.document);
    assert.equal(cli(env, withRoot(env, 'tasks', env.tasks)).status, 0, 'document with the write plan block stays valid');

    const missingArg = withRoot(env, 'plan-approve', env.tasks, '--run-id', 'run-x', '--source-revision', HEAD, '--owner-repository-id', 'github.com/acme/portal');
    assert.equal(cli(env, missingArg, stdin).status, 2);
    const unknownTask = cli(env, approveArgs(env, 'run-2'), { ops: [{ ...createOp, task_id: 'demo/DEMO-9999/fe/01' }], current: {} });
    assert.equal(unknownTask.status, 1);
    assert.ok(codes(unknownTask).includes('OP_UNKNOWN_TASK'));
    const noGit = cli(env, withRoot(env, 'plan-approve', env.tasks, '--run-id', 'run-3', '--source-revision', 'none', '--owner-repository-id', 'github.com/acme/portal',
      '--owner-repository-role', 'portal', '--owner-module-id', 'null', '--approved-by', 'user', '--approved-at', '2026-10-15T01:00:00.000Z'), stdin);
    assert.equal(noGit.status, 1);
    assert.ok(codes(noGit).includes('APPROVAL_FALLBACK'));

    assert.equal(cli(env, withRoot(env, 'plan-verify', env.tasks, '--run-id', 'run-1'), { ops: [update] }).status, 0);
    const changed = cli(env, withRoot(env, 'plan-verify', env.tasks, '--run-id', 'run-1'), { ops: [{ ...update, fields: { assignee: 'acct-b' } }] });
    assert.equal(changed.status, 1);
    assert.ok(codes(changed).includes('OP_NOT_APPROVED'));
    const otherRun = cli(env, withRoot(env, 'plan-verify', env.tasks, '--run-id', 'run-9'), { ops: [update] });
    assert.equal(otherRun.status, 1);
    assert.ok(codes(otherRun).includes('RUN_NOT_APPROVED'));

    const clean = cli(env, withRoot(env, 'drift', env.tasks, '--run-id', 'run-1', '--task-id', UPDATE_ID), { format: 'rich-json', content: RICH_DOC });
    assert.equal(clean.status, 0, JSON.stringify(clean.output.errors));
    assert.equal(clean.output.result.changed, false);
    const edited = structuredClone(RICH_DOC); edited.content[0].content[0].text = 'PO sửa';
    const drifted = cli(env, withRoot(env, 'drift', env.tasks, '--run-id', 'run-1', '--task-id', UPDATE_ID), { format: 'rich-json', content: edited });
    assert.equal(drifted.status, 1);
    assert.equal(drifted.output.result.changed, true);

    const merged = cli(env, withRoot(env, 'merge', env.tasks, '--run-id', 'run-1', '--task-id', UPDATE_ID, '--format', 'rich-json'), { content: RICH_DOC });
    assert.equal(merged.status, 0, JSON.stringify(merged.output.errors));
    assert.equal(merged.output.result.mode, 'append');
    assert.deepEqual(merged.output.result.content.content.slice(0, 2), RICH_DOC.content);
    assert.ok(JSON.stringify(merged.output.result.content).includes(UPDATE_ID));
    const leaky = structuredClone(RICH_DOC); leaky.content[0].content[0].text = `token ${JWT}`;
    const refused = cli(env, withRoot(env, 'merge', env.tasks, '--run-id', 'run-1', '--task-id', UPDATE_ID, '--format', 'rich-json'), { content: leaky });
    assert.equal(refused.status, 1);
    assert.ok(codes(refused).includes('SECRET_OUTSIDE_REGION'));
    assert.ok(!refused.stdout.includes(JWT));
    assert.equal(refused.output.result, null);
    assert.equal(cli(env, withRoot(env, 'merge', env.tasks, '--run-id', 'run-1', '--task-id', UPDATE_ID, '--format', 'text'), { content: RICH_DOC }).status, 1, 'read format must match the approved format');
  } finally { cleanup(env); }
});

for (const [ending, preimage] of [['no newline', 'Foreign note  '], ['newline', 'Foreign note  \n']]) {
  test(`case-task-breakdown-cli-readback: text append after ${ending} proves exactly the approved merge`, () => {
    const env = fixture();
    try {
      const update = mergedUpdate(env, preimage);
      assert.equal(update.mode, 'append');
      assert.ok(!update.document.includes('Foreign note'), 'the ticket preimage stays out of durable state');
      const readback = update.readback(update.content, preimage);
      assert.equal(readback.status, 0, JSON.stringify(readback.output.errors));
      assert.deepEqual(readback.output.result, { changed: false, regions: [], after_write: true });
      for (const edit of [
        update.content.replace('Foreign note', 'Changed note'),
        update.content.replace('Foreign note  ', 'Foreign note '),
        update.content.replace('\n\n<!--', '\n<!--'),
        update.content + ' ',
      ]) assert.deepEqual(codes(update.readback(edit, preimage)), ['OUTSIDE_CHANGED']);
      const changedInside = update.content.replace(update.region_text, update.region_text.replace('## ', '##  '));
      assert.deepEqual(codes(update.readback(changedInside, preimage)), ['REGION_MISMATCH']);
      assert.deepEqual(codes(update.readback(update.content)), ['PREIMAGE_REQUIRED']);
      assert.deepEqual(codes(update.readback(update.content + ' ', preimage + ' ')), ['PREIMAGE_MISMATCH']);
    } finally { cleanup(env); }
  });
}

test('case-task-breakdown-cli-readback: approval freezes the configured or explicit text marker style', () => {
  for (const [override, style] of [[undefined, 'text'], ['html-comment', 'html-comment']]) {
    const env = fixture();
    try {
      writeMarkerConfig(env, 'text');
      const preimage = '';
      const update = mergedUpdate(env, preimage, { markerStyle: override });
      assert.equal(update.op.marker_style, style);
      const textMarker = `[sdcorejs:task-breakdown:begin id=${UPDATE_ID}]`;
      const htmlMarker = `<!-- sdcorejs:task-breakdown:begin id=${UPDATE_ID} -->`;
      const [chosen, wrong] = style === 'text' ? [textMarker, htmlMarker] : [htmlMarker, textMarker];
      assert.ok(update.content.startsWith(chosen));
      writeMarkerConfig(env, 'html-comment');
      const replay = cli(env, withRoot(env, 'merge', env.tasks, '--run-id', 'readback', '--task-id', UPDATE_ID, '--format', 'text'), { content: preimage });
      assert.equal(replay.output.result.content, update.content);
      assert.equal(update.readback(update.content, preimage).status, 0);
      const changedStyle = update.content.replace(chosen, wrong).replace(chosen.replace(':begin', ':end'), wrong.replace(':begin', ':end'));
      assert.deepEqual(codes(update.readback(changedStyle, preimage)), ['REGION_MISMATCH']);
      const modifiedOp = { ...update.op, marker_style: style === 'text' ? 'html-comment' : 'text' };
      assert.deepEqual(codes(cli(env, withRoot(env, 'plan-verify', env.tasks, '--run-id', 'readback'), { ops: [modifiedOp] })), ['OP_NOT_APPROVED']);
    } finally { cleanup(env); }
  }
});

test('case-task-breakdown-cli-readback: invalid configuration and invalid operation marker styles cannot be approved', () => {
  const env = fixture();
  try {
    writeMarkerConfig(env, 'unsupported');
    const config = cli(env, withRoot(env, 'project', '.sdcorejs/projects/demo/task-breakdown.config.md'));
    assert.equal(config.status, 1);
    assert.ok(config.output.errors.some(({ path }) => path === 'rendering.marker_style'));
    assert.equal(approveUpdate(env, 'existing').status, 1);
    writeMarkerConfig(env, 'text');
    assert.equal(approveUpdate(env, 'existing', { markerStyle: 'unsupported' }).status, 1);
  } finally { cleanup(env); }
});

test('case-task-breakdown-cli-readback: replacement retains the original markers and their position', () => {
  const env = fixture();
  try {
    const begin = `[sdcorejs:task-breakdown:begin id=${UPDATE_ID}]`;
    const end = begin.replace(':begin', ':end');
    const preimage = `Before.\n${begin}\nPrior task\n${end}\nAfter.`;
    const update = mergedUpdate(env, preimage, { markerStyle: 'html-comment' });
    assert.equal(update.mode, 'replace');
    assert.equal(update.content, preimage.replace('Prior task', update.region_text));
    assert.equal(update.readback(update.content, preimage).status, 0);
    const moved = update.content.slice('Before.\n'.length).replace('\nAfter.', 'Before.\n\nAfter.');
    assert.deepEqual(codes(update.readback(moved, preimage)), ['OUTSIDE_CHANGED']);
  } finally { cleanup(env); }
});

test('case-task-breakdown-cli-readback: rich read-back verifies foreign media and owned structure', () => {
  const env = fixture();
  try {
    const update = mergedUpdate(env, RICH_DOC, { format: 'rich-json', ignoreAttrs: ['localId'] });
    assert.deepEqual(update.content.content.slice(0, 2), RICH_DOC.content);
    const readback = structuredClone(update.content);
    readback.content[0].attrs.localId = 'regenerated';
    assert.equal(update.readback(readback, RICH_DOC).status, 0);
    readback.content[1].content[0].attrs.id = 'other-media';
    assert.deepEqual(codes(update.readback(readback, RICH_DOC)), ['OUTSIDE_CHANGED']);
    const changedInside = structuredClone(update.content);
    changedInside.content.find((node) => node.type === 'heading').attrs.level = 6;
    assert.deepEqual(codes(update.readback(changedInside, RICH_DOC)), ['REGION_MISMATCH']);
  } finally { cleanup(env); }
});

test('case-task-breakdown-cli-preimage: the approval session binds the exact line endings and the run', () => {
  const env = fixture();
  try {
    const preimage = 'Foreign\r\ntext';
    const update = mergedUpdate(env, preimage);
    const alteredPreimage = preimage.replace('\r\n', '\n');
    const alteredReadback = update.content.replace(preimage, alteredPreimage);
    assert.deepEqual(codes(update.readback(alteredReadback, alteredPreimage)), ['PREIMAGE_MISMATCH']);
    assert.match(update.proof, /^sha256:[a-f0-9]{64}$/u);
    assert.ok(!update.document.includes(update.proof), 'the exact preimage proof stays out of the tasks file');
    const other = approveUpdate(env, preimage, { runId: 'other-run' });
    assert.equal(other.status, 0);
    assert.deepEqual(codes(update.readback(update.content, preimage, other.output.result.preimage_proofs[UPDATE_ID])), ['PREIMAGE_MISMATCH']);
    const args = withRoot(env, 'drift', env.tasks, '--run-id', 'readback', '--task-id', UPDATE_ID, '--after-write');
    const untrusted = cli(env, args, { format: 'text', content: update.content, preimage, preimage_proof: update.proof });
    assert.deepEqual(codes(untrusted), ['PREIMAGE_PROOF_REQUIRED']);
  } finally { cleanup(env); }
});

test('case-task-breakdown-cli-preimage: a substitute preimage cannot authorize changed markers or their position', () => {
  const env = fixture();
  try {
    const begin = `[sdcorejs:task-breakdown:begin id=${UPDATE_ID}]`;
    const end = begin.replace(':begin', ':end');
    const preimage = `Before.${begin}\nPrior task\n${end}After.`;
    const update = mergedUpdate(env, preimage);
    for (const substitute of [
      preimage.replace('Before.', '').replace('After.', 'Before.After.'),
      preimage.replaceAll('[sdcorejs:', '<!-- sdcorejs:').replaceAll(`${UPDATE_ID}]`, `${UPDATE_ID} -->`),
    ]) {
      const forgedReadback = substitute.replace('Prior task', update.region_text);
      assert.deepEqual(codes(update.readback(forgedReadback, substitute)), ['PREIMAGE_MISMATCH']);
    }
  } finally { cleanup(env); }
});

test('case-task-breakdown-cli-report: report table uses the fixed columns and ticket keys from the data block', () => {
  const env = fixture();
  try {
    writeFileSync(path.join(env.workspace, 'tasks', 'invoice-settlement.md'), renderTasksDocument({ data: data({ tickets: { [UPDATE_ID]: { key: 'DEMO-6224' } } }) }));
    const report = cli(env, withRoot(env, 'report', env.tasks));
    assert.equal(report.status, 0, JSON.stringify(report.output.errors));
    const lines = report.output.result.table.trim().split('\n');
    assert.equal(lines.length, 4);
    assert.ok(lines[2].includes('DEMO-6224') && lines[2].includes('Task 1'));
  } finally { cleanup(env); }
});

test('case-task-breakdown-cli-sources-kinds: every source kind gets its own fixed guidance in vi and en', () => {
  const env = fixture();
  try {
    const sources = SOURCE_KINDS.map((kind, index) => ({ ref: `https://k${index}.example.com/item/${index}`, kind, reason: 'connector not configured' }));
    const seen = {};
    for (const language of ['vi', 'en']) {
      const run = cli(env, withRoot(env, 'sources', '-'), { language, sources });
      assert.equal(run.status, 0, JSON.stringify(run.output.errors));
      const { groups, table } = run.output.result;
      assert.deepEqual(groups.map(({ kind }) => kind), SOURCE_KINDS);
      assert.equal(new Set(groups.map(({ guidance }) => guidance)).size, SOURCE_KINDS.length, 'each kind has its own guidance');
      const lines = table.trim().split('\n');
      assert.equal(lines.length, SOURCE_KINDS.length + 2);
      assert.equal(lines[0].split('|').length - 2, 5, 'the table has five fixed columns');
      seen[language] = { header: lines[0], guidance: groups.map(({ guidance }) => guidance) };
    }
    assert.notEqual(seen.vi.header, seen.en.header);
    assert.notDeepEqual(seen.vi.guidance, seen.en.guidance);
    const byKind = Object.fromEntries(SOURCE_KINDS.map((kind, index) => [kind, seen.en.guidance[index]]));
    assert.match(byKind['issue-tracker'], /CSV/u);
    assert.match(byKind['api-spec'], /read-only GET/u);
    assert.match(byKind['login-gated'], /password/u);
    const again = cli(env, withRoot(env, 'sources', '-'), { language: 'en', sources });
    assert.deepEqual(again.output.result.groups.map(({ guidance }) => guidance), seen.en.guidance, 'the guidance of a kind is fixed');
    const defaulted = cli(env, withRoot(env, 'sources', '-'), { sources });
    assert.deepEqual(defaulted.output.result.groups.map(({ guidance }) => guidance), seen.en.guidance, 'the default language is en');
  } finally { cleanup(env); }
});

test('case-task-breakdown-cli-sources-grouping: links are grouped by domain and kind in a stable order', () => {
  const env = fixture();
  try {
    const sources = [
      { ref: 'https://wiki.example.com/b', kind: 'wiki', reason: 'no connector' },
      { ref: 'https://tracker.example.com/browse/DEMO-2', kind: 'issue-tracker', reason: 'no connector' },
      { ref: 'https://wiki.example.com/a', kind: 'wiki', reason: 'no connector' },
      { ref: 'https://WIKI.example.com/c', kind: 'login-gated', reason: 'single sign-on' },
      { ref: 'Spec v2.pdf', kind: 'file', reason: 'not attached' },
    ];
    const run = cli(env, withRoot(env, 'sources', '-'), { language: 'en', sources });
    assert.equal(run.status, 0, JSON.stringify(run.output.errors));
    const groups = run.output.result.groups.map(({ domain, kind, refs, reasons }) => ({ domain, kind, refs, reasons }));
    assert.deepEqual(groups, [
      { domain: 'tracker.example.com', kind: 'issue-tracker', refs: ['https://tracker.example.com/browse/DEMO-2'], reasons: ['no connector'] },
      { domain: 'wiki.example.com', kind: 'wiki', refs: ['https://wiki.example.com/a', 'https://wiki.example.com/b'], reasons: ['no connector'] },
      { domain: 'wiki.example.com', kind: 'login-gated', refs: ['https://WIKI.example.com/c'], reasons: ['single sign-on'] },
      { domain: null, kind: 'file', refs: ['Spec v2.pdf'], reasons: ['not attached'] },
    ]);
    assert.equal(run.output.result.table.trim().split('\n').length, groups.length + 2);
    const reversed = cli(env, withRoot(env, 'sources', '-'), { language: 'en', sources: [...sources].reverse() });
    assert.deepEqual(reversed.output.result, run.output.result, 'input order does not change the result');
  } finally { cleanup(env); }
});

test('case-task-breakdown-cli-sources-errors: invalid input has stable codes and secret-shaped values are redacted', () => {
  const env = fixture();
  try {
    const one = [{ ref: 'https://x.example.com/page', kind: 'wiki' }];
    const wrongKind = cli(env, withRoot(env, 'sources', '-'), { sources: [{ ref: 'https://x.example.com/page', kind: 'jira' }] });
    assert.equal(wrongKind.status, 1);
    assert.ok(codes(wrongKind).includes('SOURCE_KIND_UNKNOWN'));
    assert.equal(wrongKind.output.result, null);
    const empty = cli(env, withRoot(env, 'sources', '-'), { sources: [] });
    assert.equal(empty.status, 1);
    assert.ok(codes(empty).includes('SOURCES_REQUIRED'));
    const noRef = cli(env, withRoot(env, 'sources', '-'), { sources: [{ kind: 'wiki' }] });
    assert.equal(noRef.status, 1);
    assert.ok(codes(noRef).includes('SOURCE_REF_REQUIRED'));
    const language = cli(env, withRoot(env, 'sources', '-'), { language: 'fr', sources: one });
    assert.equal(language.status, 1);
    assert.ok(codes(language).includes('LANGUAGE_INVALID'));
    const notJson = cli(env, withRoot(env, 'sources', '-'), 'not json');
    assert.equal(notJson.status, 2);
    assert.ok(codes(notJson).includes('STDIN_INVALID'));
    assert.equal(cli(env, ['sources', '-'], { sources: one }).status, 2, '--root stays required');

    // Secret-shaped fixtures are assembled at runtime so no literal secret is committed.
    const password = ['s3cr', 'etPa', 'ss99'].join('');
    const tokenValue = ['tk', '7f3a9c2e', '41b8d6f0'].join('_');
    const tokenParam = 'token';
    const sources = [
      { ref: `${['https://reader', password].join(':')}@docs.example.com/page`, kind: 'login-gated', reason: 'single sign-on' },
      { ref: `https://wiki.example.com/raw?${tokenParam}=${tokenValue}`, kind: 'wiki', reason: 'raw link' },
      { ref: 'https://tracker.example.com/browse/DEMO-1', kind: 'issue-tracker', reason: `copied header Bearer ${JWT}` },
    ];
    const redacted = cli(env, withRoot(env, 'sources', '-'), { language: 'en', sources });
    assert.equal(redacted.status, 0, JSON.stringify(redacted.output.errors));
    for (const value of [password, tokenValue, JWT]) assert.ok(!redacted.stdout.includes(value), 'a secret-shaped value reached the output');
    assert.ok(redacted.output.result.table.includes('[REDACTED]'));
    assert.ok(redacted.output.result.redactions.length >= 3);
    assert.ok(redacted.output.result.groups.some(({ domain }) => domain === 'docs.example.com'), 'the domain survives redaction');
  } finally { cleanup(env); }
});

test('case-task-breakdown-cli-help: --help, -h and help list every command without --root', () => {
  const env = fixture();
  try {
    let first = null;
    for (const flag of ['--help', '-h', 'help']) {
      const run = cli(env, [flag]);
      assert.equal(run.status, 0, JSON.stringify(run.output.errors));
      assert.equal(run.output.command, 'help');
      assert.equal(run.output.root, null);
      assert.equal(run.output.valid, true);
      const { usage, commands } = run.output.result;
      assert.match(usage, /check\.mjs <command> --root <target-root>/u);
      assert.deepEqual(commands.map(({ name }) => name), COMMANDS);
      for (const entry of commands) {
        assert.ok(entry.synopsis.startsWith(entry.name), entry.synopsis);
        assert.equal(typeof entry.stdin, 'string');
        assert.ok(entry.summary.length > 10, entry.name);
      }
      if (first) assert.deepEqual(run.output, first, `${flag} prints the same help`);
      first = run.output;
    }
    const unknown = cli(env, ['nope', '--root', env.root]);
    assert.equal(unknown.status, 2);
    assert.ok(codes(unknown).includes('COMMAND_UNKNOWN'));
    assert.match(unknown.output.errors[0].message, /--help/u);
  } finally { cleanup(env); }
});

test('case-task-breakdown-cli-read-only: the CLI imports no write, process or network API', () => {
  for (const file of [CLI, SOURCES]) {
    const source = readFileSync(file, 'utf8');
    const imports = [...source.matchAll(/^\s*import\s+([\s\S]*?)\s+from\s+['"]([^'"]+)['"]/gmu)].map(([, names, from]) => ({ names, from }));
    assert.ok(imports.length > 0, file);
    for (const { names, from } of imports) {
      assert.ok(!/(?:^|node:)(?:child_process|net|http|https|http2|dgram|tls|dns|cluster|worker_threads|inspector|vm)$/u.test(from), `forbidden module ${from}`);
      assert.ok(!/(?:^|node:)fs\/promises$/u.test(from), 'fs/promises is not needed by a read-only CLI');
      if (/(?:^|node:)fs$/u.test(from)) {
        const named = names.replace(/[{}]/gu, '').split(',').map((name) => name.trim().split(/\s+as\s+/u)[0]).filter(Boolean);
        for (const name of named) assert.ok(['readFileSync', 'lstatSync', 'realpathSync', 'statSync', 'existsSync', 'readdirSync'].includes(name), `fs.${name} is not read-only`);
      }
      if (from.startsWith('.')) assert.ok(/^\.\.?\/(?:[\w.-]+\/)*[\w.-]+\.mjs$/u.test(from), from);
    }
    assert.ok(!/\bimport\s*\(/u.test(source), 'no dynamic import');
    assert.ok(!/\brequire\s*\(/u.test(source), 'no require');
    assert.ok(!/process\.binding|process\.dlopen|\beval\s*\(|new\s+Function\b/u.test(source), 'no escape hatches');
  }
});

const DESTINATION = Object.freeze({ provider: 'jira', instance: 'tenant-7', project: 'project-3', parent_id: 'story-5', parent_key: 'DEMO-6020' });
const NATIVE_CAPABILITIES = Object.freeze({ issue_tracker_write: 'supported', conditional_update: 'supported', idempotent_create: 'supported' });

function existingTicket() {
  return { destination: DESTINATION, id: 'item-8', key: 'DEMO-6224', revision: 'r1', title: 'Original title',
    fields: { assignee: 'member-old', labels: ['existing'] }, format: 'rich-json', content: structuredClone(RICH_DOC), idempotency_key: null };
}

// The provider enforces the condition inside the mutation. Both requests can pass
// the CLI preflight before either caller gets a turn to write.
class MemoryTracker {
  tickets = new Map();
  receipts = new Map();
  calls = 0;
  updates = 0;
  creates = 0;

  inventory() {
    return { destination: DESTINATION, complete: true, children: structuredClone([...this.tickets.values()]) };
  }

  apply(verdict) {
    assert.equal(verdict.output.valid, true);
    const { stage, status, request } = verdict.output.result;
    assert.deepEqual([stage, status], ['pre-write', 'ready']);
    assert.deepEqual(request.destination, DESTINATION);
    this.calls += 1;
    const { op, payload, destination, idempotency_key } = request;
    let ticket;
    let condition;
    if (op === 'update') {
      ticket = this.tickets.get(request.id);
      if (!ticket || ticket.key !== request.key || ticket.revision !== request.if_revision) return null;
      condition = { previous_revision: ticket.revision };
      this.updates += 1;
    } else {
      assert.equal(op, 'create');
      assert.ok(idempotency_key);
      if (this.receipts.has(idempotency_key)) return structuredClone(this.receipts.get(idempotency_key));
      this.creates += 1;
      ticket = { destination, id: 'child-' + this.creates, key: 'DEMO-' + (7000 + this.creates), fields: { assignee: null }, idempotency_key };
      condition = { idempotency_key };
    }
    ticket.fields = { ...ticket.fields, ...structuredClone(payload.fields) };
    if (Object.hasOwn(payload, 'title')) ticket.title = payload.title;
    Object.assign(ticket, { content: structuredClone(payload.content), format: payload.format, revision: 'written-' + this.calls });
    this.tickets.set(ticket.id, ticket);
    const ack = { op, status: 'applied', destination, id: ticket.id, key: ticket.key, revision: ticket.revision, ...condition };
    if (op === 'create') this.receipts.set(idempotency_key, ack);
    return structuredClone(ack);
  }
}

function nativeInput(op = 'create') {
  const taskId = op === 'create' ? CREATE_ID : UPDATE_ID;
  const target = op === 'create' ? { parent_key: DESTINATION.parent_key, format: 'text', marker_style: 'text' } : { ticket_key: existingTicket().key };
  return { ops: [{ op, task_id: taskId, title: 'Show settlement', fields: { assignee: 'acct-a', labels: ['settlement'] }, ...target }],
    targets: { [taskId]: DESTINATION }, ignore_attrs: ['localId'], current: op === 'update' ? { [taskId]: existingTicket() } : {} };
}

function nativePreview(env, input, runId = 'native', proofFlags = []) {
  const args = approveArgs(env, runId);
  return cli(env, [...args.slice(0, args.indexOf('--approved-by')), '--stage', 'preview', ...proofFlags], input);
}

function nativeSession(env, input, runId = 'native', proofFlags = []) {
  const preview = nativePreview(env, input, runId, proofFlags);
  assert.equal(preview.status, 0, JSON.stringify(preview.output.errors));
  const { stage, digest, capture } = preview.output.result;
  assert.equal(stage, 'preview');
  assert.match(digest, /^sha256:[a-f0-9]{64}$/u);
  assert.equal(preview.output.result.document, undefined);
  const approved = cli(env, [...approveArgs(env, runId), '--stage', 'approve', '--approved-intent', digest, ...proofFlags], input);
  assert.equal(approved.status, 0, JSON.stringify(approved.output.errors));
  const { document, block } = approved.output.result;
  assert.deepEqual(Object.keys(block).sort(), ['approval', 'ignore_attrs', 'plan', 'run_id']);
  assert.equal(block.plan.schema_version, 1);
  assert.ok(!document.includes(digest) && !document.includes('idempotency_key'));
  writeFileSync(path.join(env.root, env.tasks), document);
  function check(stage, taskId, evidence = {}, pin = digest) {
    const flags = pin ? ['--approved-intent', pin] : [];
    return cli(env, withRoot(env, 'plan-verify', env.tasks, '--run-id', runId, '--task-id', taskId, '--stage', stage, ...flags),
      { capture, capabilities: NATIVE_CAPABILITIES, ...evidence });
  }
  return { check, digest, capture, document, block };
}

function blocked(native, status) {
  assert.notEqual(native.status, 0, 'a failed gate must stop the caller');
  assert.equal(native.output.result?.request, undefined);
  assert.equal(native.output.result?.mapping, undefined);
  if (status) assert.equal(native.output.result?.status, status, JSON.stringify(native.output.errors));
}

test('case-task-breakdown-cli-native: the exact preview binds both ops, destination, revision, attributes and current task text', () => {
  const env = fixture();
  try {
    const input = nativeInput('update');
    const create = nativeInput();
    input.ops.push(...create.ops);
    Object.assign(input.targets, create.targets);
    const preview = nativePreview(env, input);
    assert.equal(preview.status, 0, JSON.stringify(preview.output.errors));
    for (const change of [
      (candidate) => { candidate.ops[1].fields.assignee = 'acct-b'; },
      (candidate) => { candidate.ops[1].title = 'Other title'; },
      (candidate) => { candidate.ops[1].format = 'rich-json'; },
      (candidate) => { candidate.ops[1].marker_style = 'html-comment'; },
      (candidate) => { candidate.targets[CREATE_ID] = { ...DESTINATION, parent_id: 'other-parent' }; },
      (candidate) => { candidate.current[UPDATE_ID].revision = 'other-revision'; },
      (candidate) => { candidate.current[UPDATE_ID].id = 'other-item'; },
      (candidate) => { candidate.ignore_attrs = []; },
    ]) {
      const changed = structuredClone(input);
      change(changed);
      blocked(cli(env, [...approveArgs(env, 'native'), '--stage', 'approve', '--approved-intent', preview.output.result.digest], changed));
    }
    blocked(nativePreview(env, { ...input, ignore_attrs: ['id'] }));
    blocked(nativePreview(env, { ...input, ops: [...input.ops, input.ops[0]] }));
    const { check, capture, block } = nativeSession(env, input);
    const modified = structuredClone(capture);
    modified.operations[0].request.payload.title = 'Different ticket';
    blocked(check('pre-write', UPDATE_ID, { ticket: existingTicket(), capture: modified }));
    blocked(check('pre-write', UPDATE_ID, { ticket: existingTicket() }, null));
    const copy = data();
    copy.tasks[0].sections[0].content = 'Different approved-looking task body';
    writeFileSync(path.join(env.root, env.tasks), renderTasksDocument({ data: copy, write_plans: [block] }));
    assert.equal(cli(env, withRoot(env, 'tasks', env.tasks)).status, 0, 'edited document still has valid schema and rendering');
    blocked(check('pre-write', UPDATE_ID, { ticket: existingTicket() }));
    blocked(check('post-write', UPDATE_ID, {}));
  } finally { cleanup(env); }
});

test('case-task-breakdown-cli-native: a conditional rich update verifies acknowledgement, typed fields, identity and media', () => {
  const env = fixture();
  try {
    const { check } = nativeSession(env, nativeInput('update'));
    const tracker = new MemoryTracker();
    tracker.tickets.set('item-8', existingTicket());
    const before = tracker.tickets.get('item-8');
    for (const capabilities of [null, {}, { ...NATIVE_CAPABILITIES, issue_tracker_write: 'unknown' }, { ...NATIVE_CAPABILITIES, conditional_update: 'unsupported' }]) {
      blocked(check('pre-write', UPDATE_ID, { ticket: before, capabilities }), 'draft');
    }
    for (const overrides of [{ revision: 'other' }, { revision: null }, { id: 'other' }, { key: 'OTHER-1' }, { fields: { assignee: 'changed' } }]) {
      blocked(check('pre-write', UPDATE_ID, { ticket: { ...before, ...overrides } }), 'draft');
    }
    const ready = check('pre-write', UPDATE_ID, { ticket: before });
    assert.deepEqual(ready.output.result.request.payload.content.content.slice(0, 2), RICH_DOC.content);
    const ack = tracker.apply(ready);
    const ticket = structuredClone(tracker.tickets.get(ack.id));
    ticket.content.content[0].attrs.localId = 'regenerated';
    const verified = check('post-write', UPDATE_ID, { ticket, ack });
    assert.equal(verified.status, 0, JSON.stringify(verified.output.errors));
    assert.deepEqual(verified.output.result, { stage: 'post-write', status: 'verified', mapping: { key: ticket.key } });
    for (const change of [
      (e) => { delete e.ack; }, (e) => { delete e.ack.previous_revision; }, (e) => { e.ack.revision = 'unrelated'; },
      (e) => { e.ack.status = 'rejected'; }, (e) => { e.ack.id = 'wrong'; }, (e) => { e.ack.key = 'wrong'; },
      (e) => { e.ticket.id = 'wrong'; }, (e) => { e.ticket.key = 'wrong'; }, (e) => { e.ticket.title = 'Changed'; },
      (e) => { e.ticket.fields.assignee = 'other'; }, (e) => { e.ticket.fields.labels = []; }, (e) => { delete e.ticket.fields; },
      (e) => { e.ticket.content.content[1].content[0].attrs.id = 'other-media'; },
      (e) => { e.ticket.content.content.at(-2).content[0].text = 'Different region'; },
      ...Object.keys(DESTINATION).map((key) => (e) => { e.ticket.destination[key] = 'other'; }),
    ]) {
      const evidence = structuredClone({ ticket, ack });
      change(evidence);
      blocked(check('post-write', UPDATE_ID, evidence), 'pending');
    }
    assert.deepEqual([tracker.calls, tracker.updates, tracker.creates], [1, 1, 0]);
  } finally { cleanup(env); }
});

test('case-task-breakdown-cli-native: the provider rejects a change between the clean preflight and the conditional update', () => {
  const env = fixture();
  try {
    const { check } = nativeSession(env, nativeInput('update'));
    const tracker = new MemoryTracker();
    const ticket = existingTicket();
    tracker.tickets.set(ticket.id, ticket);
    const ready = check('pre-write', UPDATE_ID, { ticket });
    Object.assign(ticket, { title: 'Concurrent human edit', revision: 'r2' });
    assert.equal(tracker.apply(ready), null);
    blocked(check('post-write', UPDATE_ID, { ticket, ack: null }), 'pending');
    blocked(check('pre-write', UPDATE_ID, { ticket }), 'draft');
    assert.equal(ticket.title, 'Concurrent human edit');
    assert.deepEqual([tracker.calls, tracker.updates], [1, 0]);
  } finally { cleanup(env); }
});

test('case-task-breakdown-cli-native: create timeout, replay and a new run reconcile the same child before any mapping', () => {
  const env = fixture();
  try {
    const input = nativeInput();
    const session = nativeSession(env, input);
    const tracker = new MemoryTracker();
    const evidence = () => ({ inventory: tracker.inventory() });
    const first = session.check('pre-write', CREATE_ID, evidence());
    const concurrent = session.check('pre-write', CREATE_ID, evidence());
    assert.equal(concurrent.output.result.request.idempotency_key, first.output.result.request.idempotency_key);
    const key = first.output.result.request.idempotency_key;
    tracker.apply(first); // The caller times out after the provider commits.
    const ticket = tracker.inventory().children[0];
    blocked(session.check('post-write', CREATE_ID, { ...evidence(), ticket }), 'pending');
    const reconcile = session.check('pre-write', CREATE_ID, evidence());
    assert.equal(reconcile.output.result.status, 'readback-required');
    assert.equal(reconcile.output.result.request, undefined);
    assert.equal(reconcile.output.result.mapping, undefined);
    assert.deepEqual(tracker.apply(concurrent), tracker.receipts.get(key));
    const ack = tracker.receipts.get(key);
    const verified = session.check('post-write', CREATE_ID, { ...evidence(), ticket, ack });
    assert.equal(verified.status, 0, JSON.stringify(verified.output.errors));
    assert.deepEqual(verified.output.result.mapping, { key: ticket.key });
    for (const evidenceChange of [{ ack: { ...ack, idempotency_key: 'other' } }, { ack: { ...ack, destination: { ...DESTINATION, project: 'other' } } },
      { ticket: { ...ticket, key: 'other' } }, { ticket: { ...ticket, content: ticket.content + '\n' } }, { ticket: { ...ticket, fields: { assignee: null } } }]) {
      blocked(session.check('post-write', CREATE_ID, { ...evidence(), ticket, ack, ...evidenceChange }), 'pending');
    }
    const local = data({ tickets: { [CREATE_ID]: verified.output.result.mapping } });
    writeFileSync(path.join(env.root, env.tasks), renderTasksDocument({ data: local, write_plans: [session.block] }));
    const next = nativeSession(env, input, 'next-run');
    assert.equal(next.capture.operations[0].request.idempotency_key, key, 'stable across runs');
    assert.equal(next.check('pre-write', CREATE_ID, evidence()).output.result.status, 'readback-required');
    assert.equal(next.check('post-write', CREATE_ID, { ...evidence(), ticket, ack }).output.result.status, 'verified');
    assert.deepEqual([tracker.calls, tracker.creates, tracker.updates], [2, 1, 0]);
  } finally { cleanup(env); }
});

test('case-task-breakdown-cli-native: unknown create guard, incomplete inventory, marker-only or ambiguous children cannot create', () => {
  const env = fixture();
  try {
    const { check } = nativeSession(env, nativeInput());
    const tracker = new MemoryTracker();
    const inventory = tracker.inventory();
    for (const capabilities of [{}, { ...NATIVE_CAPABILITIES, issue_tracker_write: 'unsupported' }, { ...NATIVE_CAPABILITIES, idempotent_create: 'unknown' }]) {
      blocked(check('pre-write', CREATE_ID, { inventory, capabilities }), 'draft');
    }
    for (const unknown of [undefined, { ...inventory, complete: false }, { ...inventory, children: null }, { ...inventory, children: [{}] },
      { ...inventory, destination: { ...DESTINATION, instance: 'other' } }]) {
      blocked(check('pre-write', CREATE_ID, { inventory: unknown }), 'draft');
    }
    const ready = check('pre-write', CREATE_ID, { inventory });
    const request = ready.output.result.request;
    const child = { destination: DESTINATION, id: 'existing', key: 'DEMO-1', revision: 'r1', ...request.payload, idempotency_key: request.idempotency_key };
    for (const children of [[{ ...child, idempotency_key: null }], [{ ...child, fields: {} }],
      [{ ...child, title: 'wrong' }], [child, { ...child, id: 'second', key: 'DEMO-2' }], [{ ...child, destination: { ...DESTINATION, parent_id: 'other' } }]]) {
      blocked(check('pre-write', CREATE_ID, { inventory: { ...inventory, children } }), 'draft');
    }
    assert.deepEqual([tracker.calls, tracker.creates], [0, 0]);
  } finally { cleanup(env); }
});

test('case-task-breakdown-cli-native: a v1 membership verdict and a historical merge carry no native request', () => {
  const env = fixture();
  try {
    const legacy = mergedUpdate(env, 'Before\n');
    const verified = cli(env, withRoot(env, 'plan-verify', env.tasks, '--run-id', 'readback'), { ops: [legacy.op] });
    assert.equal(verified.status, 0);
    assert.equal(verified.output.result.request, undefined);
    assert.equal(legacy.readback(legacy.content, 'Before\n').status, 0);
    const help = cli(env, ['--help']);
    assert.match(help.output.result.commands.find((entry) => entry.name === 'plan-verify').synopsis, /pre-write\|post-write/u);
    const attempted = cli(env, withRoot(env, 'plan-verify', env.tasks, '--run-id', 'readback', '--task-id', UPDATE_ID, '--stage', 'pre-write'),
      { ops: [legacy.op], ticket: existingTicket(), capabilities: NATIVE_CAPABILITIES });
    blocked(attempted);
  } finally { cleanup(env); }
});

test('case-task-breakdown-cli-native: competing local mappings and malformed provider content leave the operation in draft', () => {
  const env = fixture();
  try {
    const session = nativeSession(env, nativeInput('update'));
    const ticket = existingTicket();
    const malformed = structuredClone(ticket);
    malformed.content.content.push({ type: 'paragraph', content: [{ type: 'text', text: '[sdcorejs:task-breakdown:begin id=' + UPDATE_ID + ']' }] });
    blocked(session.check('pre-write', UPDATE_ID, { ticket: malformed }), 'draft');
    const competing = data({ tickets: { [CREATE_ID]: { key: ticket.key } } });
    writeFileSync(path.join(env.root, env.tasks), renderTasksDocument({ data: competing, write_plans: [session.block] }));
    blocked(session.check('pre-write', UPDATE_ID, { ticket }), 'draft');
  } finally { cleanup(env); }
});

test('native Jira read-back ignores generated node IDs and preserves the full extension payload', () => {
  const env = fixture();
  try {
    const input = nativeInput('update');
    const before = input.current[UPDATE_ID];
    const extension = {
      type: 'extension',
      attrs: { extensionType: 'com.example.inventory', extensionKey: 'report', localId: 'node-1',
        parameters: { report: { attrs: { localId: 'inventory-west', currency: 'USD' } } } },
      marks: [{ type: 'fragment', attrs: { localId: 'linked-report' } }],
    };
    before.content.content.push(extension);
    const session = nativeSession(env, input);
    const tracker = new MemoryTracker();
    tracker.tickets.set(before.id, structuredClone(before));
    const ack = tracker.apply(session.check('pre-write', UPDATE_ID, { ticket: before }));
    const ticket = structuredClone(tracker.tickets.get(before.id));
    const observedExtension = ticket.content.content.find(node => node.type === 'extension');
    const attrs = observedExtension.attrs;
    attrs.localId = 'node-2';
    const observe = () => session.check('post-write', UPDATE_ID, { ticket, ack });
    assert.equal(observe().output.result.status, 'verified');
    attrs.parameters.report.attrs.localId = 'inventory-east';
    const changed = observe();
    assert.ok(codes(changed).includes('NATIVE_READBACK_MISMATCH'), JSON.stringify(changed.output.result));
    assert.equal(changed.output.result.mapping, undefined);
    attrs.parameters.report.attrs.localId = 'inventory-west';
    observedExtension.marks[0].attrs.localId = 'another-report';
    assert.ok(codes(observe()).includes('NATIVE_READBACK_MISMATCH'));
    const preimage = structuredClone(before);
    preimage.content.content.at(-1).attrs.parameters.report.attrs.localId = 'inventory-east';
    assert.ok(codes(session.check('pre-write', UPDATE_ID, { ticket: preimage })).includes('NATIVE_BASELINE_CHANGED'));
  } finally { cleanup(env); }
});

test('native creates default to the configured Jira format and preserve explicit and historical formats', () => {
  const env = fixture();
  try {
    writePresentationConfig(env, ['rendering:', '  presentation: 1', '  format: rich-json',
      '  marker_style: text', '  checkbox_supported: true', '  callouts: true']);
    const input = nativeInput();
    delete input.ops[0].format;
    delete input.ops[0].marker_style;
    const preview = nativePreview(env, input);
    assert.equal(preview.status, 0, JSON.stringify(preview.output.errors));
    const payload = preview.output.result.capture.operations[0].request.payload;
    assert.equal(payload.format, 'rich-json');
    assert.equal(payload.content.type, 'doc');
    input.ops[0].format = 'text';
    assert.equal(nativePreview(env, input).output.result.capture.operations[0].request.payload.format, 'text');
    delete input.ops[0].format;
    const historical = cli(env, approveArgs(env, 'historical-format'), input);
    assert.equal(historical.status, 0, JSON.stringify(historical.output.errors));
    assert.equal(historical.output.result.block.plan.ops[0].format, undefined);
    writePresentationConfig(env, ['rendering:', '  format: instance-custom']);
    assert.ok(codes(nativePreview(env, input)).includes('OP_INVALID'));
    input.ops[0].format = 'rich-json';
    assert.equal(nativePreview(env, input).output.result.capture.operations[0].request.payload.format, 'rich-json');
    delete input.ops[0].format;
    writePresentationConfig(env);
    assert.equal(nativePreview(env, input).output.result.capture.operations[0].request.payload.format, 'text');
  } finally { cleanup(env); }
});

test('native verification checks ticket mappings in sibling scopes of only the selected project', () => {
  const env = fixture();
  try {
    const sibling = task(3);
    const mapping = { [sibling.meta.task_id]: { key: existingTicket().key } };
    const anotherProject = path.join(env.root, '.sdcorejs', 'projects', 'other', 'tasks');
    mkdirSync(anotherProject, { recursive: true });
    const siblingDocument = renderTasksDocument({ data: data({ scope: 'other-scope', tasks: [sibling], tickets: mapping }) });
    writeFileSync(path.join(anotherProject, 'other-scope.md'), siblingDocument.replaceAll('demo', 'other'));
    const session = nativeSession(env, nativeInput('update'));
    const original = existingTicket();
    const tracker = new MemoryTracker();
    tracker.tickets.set(original.id, structuredClone(original));
    const preflight = () => session.check('pre-write', UPDATE_ID, { ticket: original });
    const ack = tracker.apply(preflight());
    const observed = tracker.tickets.get(original.id);
    const readback = () => session.check('post-write', UPDATE_ID, { ticket: observed, ack });
    assert.equal(readback().output.result.status, 'verified');
    writeFileSync(path.join(env.workspace, 'tasks', 'other-scope.md'), siblingDocument);
    assert.ok(codes(preflight()).includes('NATIVE_TARGET_INVALID'), 'a competing sibling mapping must withhold the request');
    assert.ok(codes(readback()).includes('NATIVE_TARGET_INVALID'), 'check for a competing claim acquired before read-back');
    const saved = renderDraft(env, data({ tickets: { [UPDATE_ID]: { key: original.key } } }));
    assert.ok(codes(saved).includes('TICKET_KEY_DUPLICATE'), 'saving the second local mapping must fail');
    const creation = nativeSession(env, nativeInput(), 'local-create');
    const provider = new MemoryTracker();
    const evidence = () => ({ inventory: provider.inventory() });
    const created = provider.apply(creation.check('pre-write', CREATE_ID, evidence()));
    const child = provider.tickets.get(created.id);
    const siblingClaim = data({ scope: 'other-scope', tasks: [sibling], tickets: { [sibling.meta.task_id]: { key: child.key } } });
    writeFileSync(path.join(env.workspace, 'tasks', 'other-scope.md'), renderTasksDocument({ data: siblingClaim }));
    assert.ok(codes(creation.check('pre-write', CREATE_ID, evidence())).includes('NATIVE_TARGET_INVALID'));
    assert.ok(codes(creation.check('post-write', CREATE_ID, { ...evidence(), ticket: child, ack: created })).includes('NATIVE_TARGET_INVALID'));
  } finally { cleanup(env); }
});

for (const format of ['text', 'rich-json']) {
  test('case-task-breakdown-cli-native-overlap: ' + format + ' refuses overlapping or unmatched owners and preserves adjacent owners', () => {
    const marker = (kind, id) => '[sdcorejs:task-breakdown:' + kind + ' id=' + id + ']';
    const outerBegin = marker('begin', UPDATE_ID), outerEnd = marker('end', UPDATE_ID);
    const innerBegin = marker('begin', CREATE_ID), innerEnd = marker('end', CREATE_ID);
    const foreign = [innerBegin, 'Another task owns this material', innerEnd];
    const document = (lines) => format === 'text' ? lines.join('\n') : { type: 'doc', version: 1, content: lines.flatMap((line) => {
      const paragraph = { type: 'paragraph', content: [{ type: 'text', text: line }] };
      return line === foreign[1] ? [paragraph, RICH_DOC.content[1]] : [paragraph];
    }) };
    for (const [shape, lines] of [
      ['nested', [outerBegin, 'Original task', ...foreign, outerEnd]],
      ['crossed', [outerBegin, innerBegin, 'Shared boundary', outerEnd, innerEnd]],
      ['unmatched', [outerBegin, 'Original task', outerEnd, innerEnd]],
      ['adjacent', [outerBegin, 'Original task', outerEnd, ...foreign]],
    ]) {
      const env = fixture();
      try {
        const input = nativeInput('update');
        const before = { ...existingTicket(), format, content: document(lines) };
        input.current[UPDATE_ID] = before;
        const tracker = new MemoryTracker();
        tracker.tickets.set(before.id, structuredClone(before));
        const preview = nativePreview(env, input);
        // Follow the same host gate from approval through the real conditional mutation.
        if (preview.status === 0) {
          const { check } = nativeSession(env, input);
          const ready = check('pre-write', UPDATE_ID, { ticket: before });
          if (ready.output.result?.status === 'ready') {
            const ack = tracker.apply(ready);
            const ticket = tracker.tickets.get(before.id);
            assert.equal(check('post-write', UPDATE_ID, { ticket, ack }).output.result?.status, 'verified');
            if (shape === 'adjacent') {
              if (format === 'text') assert.ok(ticket.content.endsWith(document(foreign)));
              else assert.deepEqual(ticket.content.content.slice(-4), document(foreign).content);
            }
          }
        }
        assert.equal(tracker.updates, shape === 'adjacent' ? 1 : 0, shape + ' marker layout');
        if (shape !== 'adjacent') assert.deepEqual(tracker.tickets.get(before.id), before);
      } finally { cleanup(env); }
    }
  });
}

test('Product CLI states the actual stdin requirements and file alternatives', () => {
  const env = fixture();
  try {
    const help = cli(env, ['--help']).output.result.commands;
    const command = (name) => help.find((entry) => entry.name === name).synopsis;
    assert.match(command('project'), /project - --kind project\|task-breakdown-config/u);
    assert.match(command('tasks'), /tasks - --slug <slug> --scope <scope>/u);
    assert.equal(cli(env, withRoot(env, 'project', '-'), PROJECT_MD).status, 2);
    assert.equal(cli(env, withRoot(env, 'project', '-', '--kind', 'project'), PROJECT_MD).status, 0);
    assert.equal(cli(env, withRoot(env, 'project', '.sdcorejs/projects/demo/project.md')).status, 0);
    assert.equal(cli(env, withRoot(env, 'tasks', '-'), {data: data()}).status, 2);
  } finally { cleanup(env); }
});

test('Product CLI redaction can rescan its own placeholder and still detects adjacent values', () => {
  const env = fixture();
  try {
    const scan = (source) => cli(env, withRoot(env, 'scan', '-'), source);
    const input = 'password=sampleValueOnly token="anotherFakeValue"';
    const first = scan(input);
    assert.equal(first.status, 1);
    assert.equal(first.output.result.findings.length, 2);
    const masked = first.output.result.redacted;
    const second = scan(masked);
    assert.equal(second.status, 0);
    assert.deepEqual(second.output.result.findings, []);
    assert.equal(second.output.result.redacted, masked);
    for (const source of ['password=[REDACTED]stillAValue', 'password=[REDACTED] token=otherMockValue']) {
      const res = scan(source);
      assert.equal(res.status, 1);
      assert.equal(res.output.result.findings.length, 1);
      assert.doesNotMatch(res.stdout, /stillAValue|otherMockValue/u);
    }
  } finally { cleanup(env); }
});

test('Product CLI gate instructions cover a single match, unknown children and manual drafts', () => {
  const ref = readFileSync(new URL('../../_refs/product/task-breakdown.md', import.meta.url), 'utf8');
  const g0 = ref.split('### G0')[1].split('### G1')[0];
  const g2 = ref.split('### G2')[1].split('### G3')[0];
  assert.match(g0, /one match[^.]*[.]?[^\n]*confirm/iu);
  assert.match(g2, /unknown[\s\S]{0,100}empty|empty[\s\S]{0,100}unknown/iu);
  assert.match(ref, /unverified manual draft/iu);
});

function writeWeightConfig(env, entries) {
  const properties = Object.entries(entries).map(([key, value]) => `    ${key}: ${value}`).join('\n');
  const config = PROJECT_MD.replace('project:\n  name: Sales Platform\n  slug: demo',
    `roles:\n  - id: fe\n    label: Frontend\nrubric_overrides:\n  weights:\n${properties}`);
  writeFileSync(path.join(env.workspace, 'task-breakdown.config.md'), config);
}

test('case-task-breakdown-cli-rubric-weights: a new draft freezes its validated project weights and rejects candidate replacements', () => {
  const env = fixture();
  try {
    const input = stagedScope();
    const unit = stagePreview(env, 'draft', input);
    assert.equal(unit.status, 0);
    assert.deepEqual(unit.output.result.data.rubric_weights, UNIT_WEIGHTS);
    assert.match(unit.output.result.rubric_proof, /^sha256:[a-f0-9]{64}$/u);
    writeWeightConfig(env, { ui_surface: 0, integration: 4, test_effort: 0.5 });
    assert.ok(codes(stagePreview(env, 'draft', input)).includes('POINTS_MISMATCH'));
    for (const entry of input.data.tasks) entry.meta.size_points = 8;
    const weighted = stagePreview(env, 'draft', input);
    assert.equal(weighted.status, 0, JSON.stringify(weighted.output.errors));
    const weights = { ...UNIT_WEIGHTS, ui_surface: 0, integration: 4, test_effort: 0.5 };
    assert.deepEqual(weighted.output.result.data.rubric_weights, weights);
    assert.notEqual(weighted.output.result.rubric_proof, unit.output.result.rubric_proof);
    input.data.rubric_weights = { ...weights, unknowns: 0 };
    assert.equal(stagePreview(env, 'draft', input).status, 1, 'the unused factor must also come from the project');
    delete input.data.rubric_weights;
    for (const settings of [{ typo: 1 }, { ['__proto__']: 1 }, { integration: -1 }, { integration: '.nan' }]) {
      writeWeightConfig(env, settings);
      assert.equal(cli(env, withRoot(env, 'project', '.sdcorejs/projects/demo/task-breakdown.config.md')).status, 1);
      assert.equal(stagePreview(env, 'draft', input).status, 1);
    }
  } finally { cleanup(env); }
});

test('case-task-breakdown-cli-rubric-weights: proposal verification and file readers retain G4 scoring across project changes', () => {
  const env = fixture();
  try {
    writeWeightConfig(env, { integration: 4 });
    const input = stagedScope();
    for (const entry of input.data.tasks) entry.meta.size_points = 13;
    const draft = stagePreview(env, 'draft', input);
    assert.equal(draft.status, 0, JSON.stringify(draft.output.errors));
    const { data: frozen, rubric_proof: proof } = draft.output.result;
    const candidate = { ...input, data: frozen };
    writeWeightConfig(env, { integration: 0 });
    const proposal = stagePreview(env, 'proposal', candidate, proof);
    assert.equal(proposal.status, 0, JSON.stringify(proposal.output.errors));
    assert.deepEqual(proposal.output.result.data.rubric_weights, { ...UNIT_WEIGHTS, integration: 4 });
    const edited = structuredClone(candidate);
    edited.data.rubric_weights.integration = 0;
    for (const entry of edited.data.tasks) entry.meta.size_points = 3;
    assert.equal(stagePreview(env, 'proposal', edited, proof).status, 1);
    assert.equal(stagePreview(env, 'proposal', { ...edited, rubric_proof: proof }).status, 1, 'stdin cannot attest its own rubric');
    const other = { ...candidate, data: { ...frozen, scope: 'other-scope' } };
    const otherArgs = withRoot(env, 'tasks', '-', '--slug', 'demo', '--scope', 'other-scope', '--stage', 'proposal', '--rubric-proof', proof);
    assert.equal(cli(env, otherArgs, other).status, 1, 'the pin belongs to this project and scope');
    const file = path.join(env.root, env.tasks);
    writeFileSync(file, proposal.output.result.document);
    writeWeightConfig(env, { unknowns: '.inf' });
    assert.equal(cli(env, withRoot(env, 'tasks', env.tasks)).status, 0);
    const fileArgs = withRoot(env, 'tasks', env.tasks, '--stage', 'proposal', '--rubric-proof', proof);
    assert.equal(cli(env, fileArgs, { inventory: input.inventory }).status, 0);
    assert.equal(cli(env, withRoot(env, 'report', env.tasks)).status, 0);
    const create = { op: 'create', task_id: UPDATE_ID, title: 'Show settlement' };
    assert.equal(cli(env, [...approveArgs(env, 'sized'), '--rubric-proof', proof], { ops: [create] }).status, 0);
    writeFileSync(file, renderTasksDocument({ data: edited.data }));
    assert.equal(cli(env, fileArgs, { inventory: input.inventory }).status, 1);
    assert.equal(cli(env, [...approveArgs(env, 'sized'), '--rubric-proof', proof], { ops: [create] }).status, 1);
    delete edited.data.rubric_weights.test_effort;
    writeFileSync(file, renderTasksDocument({ data: edited.data }));
    assert.equal(cli(env, withRoot(env, 'tasks', env.tasks)).status, 1, 'persisted snapshots carry all six weights');
  } finally { cleanup(env); }
});

test('case-task-breakdown-cli-rubric-weights: native preview and approved plans detect edits even when the Fibonacci points agree', () => {
  const env = fixture();
  try {
    writeWeightConfig(env, { unknowns: 2 });
    const draft = stagePreview(env, 'draft', stagedScope()).output.result;
    const document = draft.data;
    const proofFlags = ['--rubric-proof', draft.rubric_proof];
    const file = path.join(env.root, env.tasks);
    writeFileSync(file, renderTasksDocument({ data: document }));
    const input = nativeInput();
    const preview = nativePreview(env, input, 'native', proofFlags);
    assert.equal(preview.status, 0, JSON.stringify(preview.output.errors));
    writeWeightConfig(env, { unknowns: 3 });
    const other = stagePreview(env, 'draft', stagedScope()).output.result;
    const edited = other.data;
    writeFileSync(file, renderTasksDocument({ data: edited }));
    assert.equal(cli(env, [...approveArgs(env, 'native'), '--stage', 'approve', '--approved-intent', preview.output.result.digest, '--rubric-proof', other.rubric_proof], input).status, 1);
    writeFileSync(file, renderTasksDocument({ data: document }));
    const { block } = nativeSession(env, input, 'native', proofFlags);
    const verify = () => cli(env, withRoot(env, 'plan-verify', env.tasks, '--run-id', 'native'), { ops: block.plan.ops });
    assert.equal(verify().status, 0);
    writeFileSync(file, renderTasksDocument({ data: edited, write_plans: [block] }));
    assert.equal(cli(env, withRoot(env, 'tasks', env.tasks)).status, 1);
    assert.equal(verify().status, 1);
    const stripped = structuredClone(block);
    delete stripped.approval.artifact.metadata.rubric_proof;
    writeFileSync(file, renderTasksDocument({ data: data(), write_plans: [stripped] }));
    assert.equal(verify().status, 1, 'removing both snapshots cannot downgrade an approval to historical v1');
  } finally { cleanup(env); }
});

test('case-task-breakdown-cli-rubric-weights: a saved candidate cannot attest edited scores and weights at the proposal or approval gate', () => {
  const env = fixture();
  try {
    const input = stagedScope();
    const draft = stagePreview(env, 'draft', input).output.result;
    const edited = { ...input.data, rubric_weights: { ...UNIT_WEIGHTS, integration: 4 } };
    for (const entry of edited.tasks) entry.meta.size_points = 13;
    writeFileSync(path.join(env.root, env.tasks), renderTasksDocument({ data: edited }));
    assert.equal(cli(env, withRoot(env, 'tasks', env.tasks)).status, 0, 'plain historical reading checks the snapshot and its points');
    const fileArgs = withRoot(env, 'tasks', env.tasks, '--stage', 'proposal');
    const op = { op: 'create', task_id: UPDATE_ID, title: 'Show settlement' };
    for (const flags of [[], ['--rubric-proof', draft.rubric_proof]]) {
      assert.equal(cli(env, [...fileArgs, ...flags], { inventory: input.inventory }).status, 1);
      assert.equal(cli(env, [...approveArgs(env, 'sized'), ...flags], { ops: [op] }).status, 1);
    }
  } finally { cleanup(env); }
});

test('case-task-breakdown-cli-rubric-weights: a release 1.1.1 approved file uses historical unit weights after a config change', () => {
  const env = fixture();
  try {
    // The metadata, operation body and approval hash were produced by release 1.1.1.
    const runId = 'historic-v1';
    const ops = [{ op: 'create', task_id: UPDATE_ID, title: 'Historical task' }];
    const plan = { schema_version: 1, project_slug: 'demo', scope: 'invoice-settlement', run_id: runId, ops, secret_findings: [] };
    const metadata = {
      approval_source: 'explicit-user-choice', approved_at: '2026-10-15T01:00:00.000Z', approved_by: 'user',
      artifact_id: 'write-plan-demo-invoice-settlement-historic-v1', artifact_kind: 'task-breakdown',
      change_ref: 'task-breakdown-demo-invoice-settlement', contract_id: 'task-breakdown:demo:invoice-settlement',
      owner_module_id: null, owner_repository_id: 'github.com/acme/portal', owner_repository_role: 'portal',
      parent_references: [], parent_repository_id: null, repository_relative_path: env.tasks, requirement_id: 'invoice-settlement',
      run_id: runId, schema_version: 1, source_revision: HEAD, stack_profile: 'product', supersedes: null, track: 'product',
      approval_hash: 'sha256:v1:69997332a6218044b229c82f0d3572ec8e5d5a4a93ced7355d7972efc2c32340',
    };
    const block = { run_id: runId, ignore_attrs: [], plan, approval: { status: 'approved', artifact: { metadata, body: JSON.stringify(ops) } } };
    const file = path.join(env.root, env.tasks);
    const old = stagedScope();
    writeFileSync(file, renderTasksDocument({ data: old.data, write_plans: [block] }));
    const rerun = stagePreview(env, 'draft', { ...old, write_plans: [block] });
    assert.equal(rerun.status, 0, JSON.stringify(rerun.output.errors));
    assert.deepEqual(rerun.output.result.write_plans, [block], 'retain the original approval unchanged');
    assert.deepEqual(rerun.output.result.data.rubric_weights, UNIT_WEIGHTS);
    writeFileSync(file, rerun.output.result.document);
    const proposal = withRoot(env, 'tasks', env.tasks, '--stage', 'proposal');
    assert.ok(codes(cli(env, proposal, { inventory: old.inventory })).includes('RUBRIC_PROOF_REQUIRED'),
      'the historical plan cannot attest the newly recorded G4 snapshot');
    assert.equal(cli(env, [...proposal, '--rubric-proof', rerun.output.result.rubric_proof], { inventory: old.inventory }).status, 0);
    assert.equal(cli(env, withRoot(env, 'plan-verify', env.tasks, '--run-id', runId), { ops }).status, 0);
    writeFileSync(file, renderTasksDocument({ data: old.data, write_plans: [block] }));
    writeWeightConfig(env, { integration: 4 });
    const verify = () => cli(env, withRoot(env, 'plan-verify', env.tasks, '--run-id', runId), { ops });
    const historical = verify();
    assert.equal(historical.status, 0, JSON.stringify(historical.output.errors));
    assert.equal(cli(env, withRoot(env, 'tasks', env.tasks, '--stage', 'proposal'), { inventory: old.inventory }).status, 0);
    assert.equal(cli(env, withRoot(env, 'report', env.tasks)).status, 0);
    old.data.rubric_weights = { ...UNIT_WEIGHTS, test_effort: 0 };
    writeFileSync(file, renderTasksDocument({ data: old.data, write_plans: [block] }));
    assert.equal(verify().status, 1, 'a legacy approval did not approve a replacement factor');
  } finally { cleanup(env); }
});

test('case-relative-run-limit: a preferred owner cannot take the whole relative load under a 25 percent cap', () => {
  const env = fixture();
  try {
    const input = {
      members: [{ name: 'Sam', roles: ['qc'], availability: 100 }],
      tasks: [{ task_id: 'orders/ORD-42/qc/01', role: 'qc', points: 5, preferred_assignee: 'Sam' }],
      rules: { Sam: { max_load_percent: 25 } },
    };
    const run = cli(env, withRoot(env, 'balance', '-'), input);
    assert.equal(run.status, 0, JSON.stringify(run.output.errors));
    const { assignments, unassigned, balance } = run.output.result;
    assert.equal(balance.mode, 'relative');
    assert.deepEqual(assignments, []);
    assert.deepEqual(unassigned.map(({ task_id }) => task_id), [input.tasks[0].task_id]);
    assert.match(unassigned[0].reason, /run rule/u);
    assert.equal(balance.rows[0].assigned_points, 0);
    assert.equal(balance.rows[0].load_percent, 0);
  } finally { cleanup(env); }
});

test('Product handoff preserves a pinned ticket proposal through G2 and cannot transfer Delivery approval to G7', async () => {
  const { createTicketSnapshot, readTicketSnapshot, createTicketUpdatePlan } = await import('../../_refs/product/ticket-intake.mjs');
  const { intake, delivery } = await import('./fixtures/ticket-intake-inputs.mjs');
  const capture = createTicketSnapshot(intake());
  const reopened = readTicketSnapshot(capture.files[0].bytes, capture.snapshot.path);
  const proposal = reopened.requirements[0].proposed_acceptance_criteria[0];
  assert.equal(proposal.status, 'proposed');
  const env = fixture();
  try {
    const scope = stagedScope();
    const select = scope.inventory.requirements[0].id;
    scope.inventory.requirements[0] = proposal;
    scope.data.coverage.requirements[0] = {id:proposal.id};
    scope.data.coverage.exclusions.find(row => row.requirement_id === select).requirement_id = proposal.id;
    scope.data.tasks[0].covers = [proposal.id];
    const before = snapshot(env.root);
    const blocked = stagePreview(env, 'draft', scope);
    assert.equal(blocked.status, 1);
    assert.ok(codes(blocked).includes('REQUIREMENT_PROPOSED'));
    assert.equal(proposal.status, 'proposed');
    const draftRequirement = reopened.requirements[0];
    assert.equal(draftRequirement.authority, 'draft');
    scope.inventory.requirements[0] = draftRequirement;
    scope.data.coverage.requirements[0] = { id: draftRequirement.id };
    scope.data.coverage.exclusions.find(row => row.requirement_id === proposal.id).requirement_id = draftRequirement.id;
    scope.data.tasks[0].covers = [draftRequirement.id];
    assert.ok(codes(stagePreview(env, 'draft', scope)).includes('REQUIREMENT_PROPOSED'));
    assert.deepEqual(snapshot(env.root), before);
    const deliveryPlan = createTicketUpdatePlan(delivery()).plan;
    const preview = nativePreview(env, nativeInput());
    assert.equal(preview.status, 0);
    const approval = cli(env, [...approveArgs(env, 'native'), '--stage', 'approve', '--approved-intent', deliveryPlan.plan_hash], nativeInput());
    assert.equal(approval.status, 1);
    assert.ok(codes(approval).includes('NATIVE_INTENT_MISMATCH'));
    assert.equal(approval.output.result?.document, undefined);
    assert.deepEqual(snapshot(env.root), before);
  } finally { cleanup(env); }
});

test('native pre-write names the missing host capability and atomic guard for the selected operation', () => {
  for (const [op, id, guard] of [['create', CREATE_ID, 'idempotent_create'], ['update', UPDATE_ID, 'conditional_update']]) {
    const env = fixture();
    try {
      const session = nativeSession(env, nativeInput(op));
      for (const [capabilities, expected] of [
        [{}, ['issue_tracker_write=unknown', guard + '=unknown']],
        [{ issue_tracker_write: 'unsupported', [guard]: 'supported' }, ['issue_tracker_write=unsupported']],
        [{ issue_tracker_write: 'supported', [guard]: 'unexpected-private-value' }, [guard + '=unknown']],
      ]) {
        const verdict = session.check('pre-write', id, { capabilities });
        blocked(verdict, 'draft');
        const diagnostic = verdict.output.errors.find(error => error.code === 'NATIVE_GUARD_UNKNOWN');
        assert.ok(diagnostic, JSON.stringify(verdict.output.errors));
        for (const reason of expected) assert.ok(diagnostic.message.includes(reason), diagnostic.message);
        assert.ok(!diagnostic.message.includes('unexpected-private-value'));
        assert.ok(!diagnostic.message.includes(op === 'create' ? 'conditional_update' : 'idempotent_create'));
      }
    } finally { cleanup(env); }
  }
});

test('G7 applies the configured readable ADF marker and distinguishes formatting drift after the write', () => {
  const env = fixture();
  try {
    writeMarkerConfig(env, 'readable');
    const input = nativeInput('update');
    const before = input.current[UPDATE_ID];
    const legacy = kind => ({ type: 'paragraph', content: [{ type: 'text', text: `[sdcorejs:task-breakdown:${kind} id=${UPDATE_ID}]` }] });
    before.content.content.push(legacy('begin'), { type: 'paragraph', content: [{ type: 'text', text: 'Prior task' }] }, legacy('end'));
    const original = nativePreview(env, input);
    assert.equal(original.status, 0);
    assert.match(JSON.stringify(original.output.result.capture.operations[0].request.payload.content), /sdcorejs:task-breakdown:begin/u);
    input.ops[0].migrate_markers = true;
    assert.notEqual(nativePreview(env, input).output.result.digest, original.output.result.digest);
    const session = nativeSession(env, input);
    assert.deepEqual(session.capture.operations[0].marker_migration, {from: 'text', to: 'readable'});
    const tracker = new MemoryTracker();
    tracker.tickets.set(before.id, structuredClone(before));
    blocked(session.check('pre-write', UPDATE_ID, {ticket: { ...before, revision: 'new-revision' }}), 'draft');
    const ack = tracker.apply(session.check('pre-write', UPDATE_ID, { ticket: before }));
    const ticket = structuredClone(tracker.tickets.get(before.id));
    const marker = ticket.content.content.find(node => node.content?.[0]?.text?.startsWith('sdcorejs ▸ '));
    assert.ok(marker);
    assert.equal(session.check('post-write', UPDATE_ID, {ticket, ack}).output.result.status, 'verified');
    const changedBody = structuredClone(ticket);
    const heading = changedBody.content.content.find(node => node.type === 'heading');
    assert.ok(heading);
    heading.attrs.level = 6;
    assert.ok(codes(session.check('post-write', UPDATE_ID, {ticket: changedBody, ack})).includes('RENDER_DRIFT'));
    delete marker.content[0].marks;
    const result = session.check('post-write', UPDATE_ID, {ticket, ack});
    assert.equal(result.output.result.mapping, undefined);
    assert.ok(codes(result).includes('MARKER_FORMAT_DRIFT'));
    assert.ok(codes(result).includes('NATIVE_READBACK_MISMATCH'));
  } finally { cleanup(env); }
});

test('work-first requires a versioned opt-in and exposes staged quality warnings for file and stdin', () => {
  const env = fixture();
  try {
    const configPath = '.sdcorejs/projects/demo/task-breakdown.config.md';
    for (const options of [['  task_layout: work-first'], ['  presentation: 1', '  task_layout: future']]) {
      writePresentationConfig(env, ['rendering:', ...options]);
      assert.ok(codes(cli(env, withRoot(env, 'project', configPath))).includes('RENDERING_INVALID'));
    }
    writePresentationConfig(env, ['rendering:', '  presentation: 1', '  task_layout: work-first']);
    const historical = readFileSync(path.join(env.root, env.tasks), 'utf8');
    assert.equal(renderDraft(env, data()).output.result.document, historical);
    const input = stagedScope();
    const draft = stagePreview(env, 'draft', input);
    assert.equal(draft.status, 0, JSON.stringify(draft.output.errors));
    assert.ok(draft.output.result.data.tasks.every(task => task.presentation.layout === 'work-first'));
    assert.ok(draft.output.result.warnings.length > 0);
    writeFileSync(path.join(env.root, env.tasks), draft.output.result.document);
    const saved = cli(env, withRoot(env, 'tasks', env.tasks, '--stage', 'draft'), { inventory: input.inventory });
    assert.deepEqual(saved.output.result.warnings, draft.output.result.warnings);
  } finally { cleanup(env); }
});

function storyScopeWithCriteria() {
  const scope = stagedScope();
  const task = scope.data.tasks[1];
  scope.data.language = 'en';
  scope.inventory.requirements[1].criteria = ['AC-001', 'refund-eligible'];
  scope.data.coverage.requirements = structuredClone(scope.inventory.requirements);
  task.sections.find(section => section.key === 'done_criteria').content =
    '- [ ] AC-001: The missing date shows an em dash.\n- [x] refund-eligible: The refund is offered once.';
  return scope;
}

test('G4 and native G7 retain only the visible, source-linked child ACs of a covered story on reopen', () => {
  const env = fixture();
  try {
    writePresentationConfig(env, ['rendering:', '  presentation: 1', '  task_layout: work-first', '  checkbox_supported: true']);
    const input = storyScopeWithCriteria();
    input.data.tasks[0].sections.find(section => section.key === 'done_criteria').content = 'The drawer stays open.';
    const g4 = stagePreview(env, 'draft', input);
    assert.equal(g4.status, 0, JSON.stringify(g4.output.errors));
    const g6 = stagePreview(env, 'proposal', { data: g4.output.result.data, inventory: input.inventory }, g4.output.result.rubric_proof);
    assert.equal(g6.status, 0, JSON.stringify(g6.output.errors));
    const expected = [
      ['AC', 'Check', 'Status'],
      ['AC-001', 'The missing date shows an em dash.', 'Open'],
      ['refund-eligible', 'The refund is offered once.', 'Done'],
    ];
    const markdownRow = row => '| ' + row.join(' | ') + ' |';
    for (const result of [g4, g6]) {
      const visible = result.output.result.document.split('```json sdcorejs-task-breakdown')[0];
      for (const row of expected) assert.ok(visible.includes(markdownRow(row)), markdownRow(row));
      assert.ok(!visible.includes('| US-1 |') && visible.includes('The drawer stays open.'));
    }
    const file = path.join(env.root, env.tasks);
    for (const format of ['text', 'rich-json']) {
      writeFileSync(file, g6.output.result.document);
      assert.equal(cli(env, withRoot(env, 'tasks', env.tasks)).status, 0);
      const create = nativeInput();
      create.ops[0].format = format;
      const session = nativeSession(env, create, 'child-' + format, ['--rubric-proof', g4.output.result.rubric_proof]);
      const result = session.check('pre-write', CREATE_ID, { inventory: new MemoryTracker().inventory() });
      assert.equal(result.status, 0, JSON.stringify(result.output.errors));
      const content = result.output.result.request.payload.content;
      if (format === 'text') {
        for (const row of expected) assert.ok(content.includes(markdownRow(row)));
      } else {
        const table = content.content.find(node => node.type === 'table' && node.content[0].content[0].content[0].content[0].text === 'AC');
        assert.ok(table);
        const cells = table.content.map(row => row.content.map(cell => cell.content[0].content.map(node => node.text).join('')));
        assert.deepEqual(cells, expected);
      }
    }
  } finally { cleanup(env); }
});

test('G4 uses current G2 evidence for source diagnostics and preserves withheld and narrow assignments', () => {
  const env = fixture();
  try {
    const input = storyScopeWithCriteria();
    const task = input.data.tasks[1];
    const field = task.sections.find(section => section.key === 'done_criteria');
    const source = { source_ref: 'Approved returns specification, revision 3', criteria: ['AC-002'],
      api_operations: ['GET /unconfirmed'], fields: ['unconfirmedField'] };
    input.inventory.task_sources = { [CREATE_ID]: source };
    const rejectedCodes = new Set(['AC_SOURCE_ID', 'API_UNSPECIFIED', 'FIELDS_UNLISTED']);
    const diagnostic = result => result.output.result.warnings.filter(w => w.path.startsWith('tasks[1].') && rejectedCodes.has(w.code));
    for (const state of [{status:'proposed'}, {status:'stale'}, {authority:'draft'}]) {
      input.inventory.task_sources[CREATE_ID] = { ...source, ...state };
      const checked = stagePreview(env, 'draft', input);
      assert.equal(checked.status, 0, JSON.stringify(checked.output.errors));
      assert.deepEqual(diagnostic(checked), []);
    }
    field.content = 'An absent date shows an em dash.';
    assert.ok(diagnostic(stagePreview(env, 'draft', input)).some(w => w.code === 'AC_SOURCE_ID'), 'the accepted parent still supplies its criteria');
    for (const sourceState of [{}, {status:'verified'}]) {
      input.inventory.task_sources[CREATE_ID] = { ...source, ...sourceState };
      const checked = stagePreview(env, 'draft', input);
      assert.equal(checked.status, 0);
      assert.deepEqual(new Set(diagnostic(checked).map(w => w.code)), rejectedCodes);
    }
    input.inventory.task_sources[CREATE_ID] = { source_ref: source.source_ref, criteria: [] };
    assert.deepEqual(diagnostic(stagePreview(env, 'draft', input)), [], 'an empty assignment withholds parent ACs');
    input.inventory.task_sources[CREATE_ID].criteria = ['refund-eligible'];
    field.content = '- refund-eligible: The refund is offered once.';
    assert.deepEqual(diagnostic(stagePreview(env, 'draft', input)), [], 'an explicit subset keeps sibling outcomes out');
  } finally { cleanup(env); }
});

test('G4 rejects explicit AC claims outside an exact task assignment, including an empty one', t => {
  const env = fixture();
  t.after(() => cleanup(env));
  const input = storyScopeWithCriteria();
  const done = input.data.tasks[1].sections.find(section => section.key === 'done_criteria');
  const source = { source_ref: 'Approved returns specification', criteria: [] };
  input.inventory.task_sources = { [CREATE_ID]: source };
  const check = text => {
    done.content = text;
    return stagePreview(env, 'draft', input);
  };
  const table = id => '| AC | Outcome |\n|---|---|\n| ' + id + ' | Shows the expected date. |';
  for (const text of [table('AC-001'), '- refund-eligible: The refund is offered once.',
    '| Outcome | AC ID |\n|---|---|\n| Handles refunds. | refund-eligible |']) {
    assert.ok(codes(check(text)).includes('AC_SOURCE_ID'), text);
  }
  source.criteria = ['refund-eligible'];
  assert.ok(codes(check(table('return-date'))).includes('AC_SOURCE_ID'), 'AC column explicitly claims an unassigned custom ID');
  assert.equal(check('- refund-eligible: Verify the refund. See AC-001 for dependent work.').status, 0);
  assert.equal(check('Context: AC-001 supplies the upstream date.').status, 0);
  delete source.criteria;
  assert.equal(check(table('AC-001')).status, 0, 'missing task assignment inherits the covered story');
});

test('work-first staging preserves mixed prose, extra evidence columns and already approved AC bytes', () => {
  const env = fixture();
  try {
    writePresentationConfig(env, ['rendering:', '  presentation: 1', '  task_layout: work-first', '  checkbox_supported: true']);
    const input = storyScopeWithCriteria();
    const done = task => task.sections.find(section => section.key === 'done_criteria');
    const old = done(input.data.tasks[1]).content;
    for (const original of [
      '- [ ] AC-001: Check `createdAt`.\n\nUse the signed-off UTC snapshot.  \n',
      '| AC | Check | Layer | Evidence |\n|---|---|---|---|\n| AC-001 | Null date | unit | Signed-off snapshot |',
    ]) {
      done(input.data.tasks[1]).content = original;
      const draft = stagePreview(env, 'draft', input);
      assert.equal(draft.status, 0, JSON.stringify(draft.output.errors));
      assert.equal(done(draft.output.result.data.tasks[1]).content, original);
    }

    const marked = '- [x] `AC-001`: Compare `createdAt` with the [example](https://example.test/dates).';
    done(input.data.tasks[1]).content = marked;
    const draft = stagePreview(env, 'draft', input).output.result;
    const normalized = done(draft.data.tasks[1]).content;
    assert.ok(normalized.includes('| AC-001 | Compare `createdAt` with the [example](https://example.test/dates). | Done |'));
    const again = stagePreview(env, 'proposal', { data:draft.data, inventory:input.inventory }, draft.rubric_proof);
    assert.equal(again.status, 0, JSON.stringify(again.output.errors));
    assert.equal(again.output.result.document, draft.document, 'restaging preserves the reviewed workspace bytes');

    // Approve the earlier checklist without a child assignment. Learning the child labels later cannot rewrite that region.
    done(input.data.tasks[1]).content = old;
    const previous = structuredClone(input);
    delete previous.inventory.requirements[1].criteria;
    delete previous.data.coverage.requirements[1].criteria;
    const before = stagePreview(env, 'draft', previous).output.result;
    assert.equal(done(before.data.tasks[1]).content, old);
    const file = path.join(env.root, env.tasks);
    writeFileSync(file, before.document);
    const operation = nativeInput();
    const session = nativeSession(env, operation, 'approved-checklist', ['--rubric-proof', before.rubric_proof]);
    const preflight = () => session.check('pre-write', CREATE_ID, {inventory:new MemoryTracker().inventory()});
    const approved = preflight();
    assert.equal(approved.status, 0, JSON.stringify(approved.output.errors));
    const replay = stagePreview(env, 'proposal', {data:before.data, inventory:input.inventory, write_plans:[session.block]}, before.rubric_proof);
    assert.equal(replay.status, 0, JSON.stringify(replay.output.errors));
    assert.equal(done(replay.output.result.data.tasks[1]).content, old);
    writeFileSync(file, replay.output.result.document);
    const after = preflight();
    assert.equal(after.status, 0, JSON.stringify(after.output.errors));
    assert.deepEqual(after.output.result.request, approved.output.result.request);
  } finally { cleanup(env); }
});

// A host keeps the approval pin and capture private. Only bounded operation
// references travel across the channel. Each check starts a new CLI process.
function resumeTrackerTasks(capabilityStatus, session, refs, remaining) {
  const transfer = projectRuntimeContext({
    contextType: 'execution_context', consumer: 'sdcorejs-ship', capabilityStatus,
    currentHeadOrDiff: HEAD,
    context: {
      contract_id: 'tracker-recovery', approved_spec_path: 'spec.md', approved_spec_hash: 'sha256:spec',
      approved_plan_path: 'plan.md', approved_plan_hash: session.digest, working_tree_preflight: { current_HEAD: HEAD },
      decision_coverage: { task_refs: refs.map(op => op.task_id) }, goal_backward_review: { goals: ['settlement'] },
      architecture_gate: { required: false }, architecture_context: null,
      validation_map: [], convergence_trace: [], files_changed: [], artifact_context: { change_ref: 'tracker-recovery' },
      commands_run: [], commands_skipped: [], tasks_remaining: remaining,
      ship_handoff: { operations: refs }, redaction_applied: true,
    },
  });
  let resumed;
  if (capabilityStatus === 'supported') {
    assert.equal(transfer.handoff_mode, 'runtime-context-channel');
    resumed = structuredClone(transfer.authoritative_context);
  } else {
    assert.equal(transfer.handoff_mode, 'portable-handoff');
    const markdown = ['```json', JSON.stringify(transfer.portable_handoff), '```'].join('\n');
    assert.doesNotMatch(markdown, /"payload"|"capture"/u);
    resumed = JSON.parse(markdown.split('\n')[1]).authoritative;
  }
  assert.equal(resumed.approved_plan_hash, session.digest);
  assert.deepEqual(resumed.tasks_remaining, remaining);
  return resumed.ship_handoff.operations;
}

function runTrackerRecovery(capabilityStatus, scenario, interrupted) {
  const fault = interrupted ? scenario : null;
  const env = fixture();
  try {
    const input = nativeInput();
    input.ops[0].title += ' (' + scenario + ')';
    const a = CREATE_ID;
    const b = UPDATE_ID; // Both tasks create new children for this scenario.
    input.ops.push({ ...input.ops[0], task_id: b, title: 'List settlements' });
    input.targets[b] = DESTINATION;
    const session = nativeSession(env, input);
    const tracker = new MemoryTracker();
    const prepare = id => session.check('pre-write', id, { inventory: tracker.inventory() });
    const first = prepare(a);
    const second = prepare(b);
    const refs = [first, second].map(verdict => {
      const { task_id, idempotency_key } = verdict.output.result.request;
      return { task_id, idempotency_key };
    });
    assert.notEqual(refs[0].idempotency_key, refs[1].idempotency_key);
    const verify = (id, ack) => session.check('post-write', id, {
      inventory: tracker.inventory(), ticket: tracker.tickets.get(ack.id), ack,
    });
    refs[0].status = 'pending';
    if (fault !== 'not applied' && fault !== 'intent changed') {
      const receiptA = tracker.apply(first);
      if (!interrupted) {
        const { status, mapping } = verify(a, receiptA).output.result;
        assert.equal(status, 'verified');
        assert.deepEqual(mapping, { key: receiptA.key });
        Object.assign(refs[0], { status, mapping });
      }
    }
    const receiptB = tracker.apply(second);
    const mappingB = { key: receiptB.key };
    assert.deepEqual(verify(b, receiptB).output.result.mapping, mappingB);

    Object.assign(refs[1], { status: 'verified', mapping: mappingB });
    const resumed = resumeTrackerTasks(capabilityStatus, session, interrupted ? refs.toReversed() : refs, interrupted ? [a] : []);
    const operationA = resumed.find(op => op.task_id === a);
    assert.deepEqual(operationA, refs[0]);
    assert.equal(operationA.status, interrupted ? 'pending' : 'verified');
    if (interrupted) assert.equal(operationA.mapping, undefined);
    assert.deepEqual(resumed.find(op => op.task_id === b), refs[1]);
    const ack = tracker.receipts.get(operationA.idempotency_key);
    if (fault === 'intent changed') {
      const changed = structuredClone(session.capture);
      changed.operations[0].request.destination.project = 'another-project';
      blocked(session.check('pre-write', a, { capture: changed, inventory: tracker.inventory() }));
      assert.equal(tracker.creates, 1);
    } else if (fault === 'unknown') {
      const inventory = { ...tracker.inventory(), complete: false, children: [] };
      blocked(session.check('pre-write', a, { inventory }));
      blocked(session.check('post-write', a, { inventory }), 'pending');
    } else {
      let confirmed = ack;
      if (fault === 'not applied') {
        for (const capability of ['issue_tracker_write', 'idempotent_create']) {
          blocked(session.check('pre-write', a, {
            inventory: tracker.inventory(), capabilities: { ...NATIVE_CAPABILITIES, [capability]: 'unknown' },
          }), 'draft');
        }
        const retry = prepare(a);
        assert.deepEqual(retry.output.result.request, first.output.result.request);
        confirmed = tracker.apply(retry);
      } else if (interrupted) {
        if (fault === 'timeout') blocked(session.check('post-write', a, { inventory: tracker.inventory() }), 'pending');
        if (fault === 'swapped') {
          blocked(verify(a, receiptB), 'pending');
          blocked(verify(b, ack), 'pending');
        }
        const recovery = prepare(a).output.result;
        assert.equal(recovery.status, 'readback-required');
        assert.equal(recovery.request, undefined);
        assert.equal(recovery.key, ack.key);
      }
      assert.deepEqual(verify(a, confirmed).output.result.mapping, { key: confirmed.key });
      assert.notEqual(confirmed.key, receiptB.key);
    }
    assert.deepEqual(verify(b, receiptB).output.result.mapping, mappingB);
    assert.equal(tracker.calls, fault === 'intent changed' ? 1 : 2);
    assert.equal(tracker.creates, tracker.calls);
  } finally { cleanup(env); }
}

for (const channel of ['supported', 'unknown']) {
  for (const fault of ['timeout', 'unknown', 'not applied', 'swapped', 'intent changed']) {
    for (const interrupted of [false, true]) {
      test(`recovery pair: ${fault} / ${channel} / ${interrupted ? 'interrupted' : 'control'}`,
        () => runTrackerRecovery(channel, fault, interrupted));
    }
  }
}
