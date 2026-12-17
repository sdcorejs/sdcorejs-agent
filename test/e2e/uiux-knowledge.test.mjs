import { sourceHistorySkip } from './support/host-prerequisites.mjs';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';
import { verifyApprovedArtifact } from '../../_refs/shared/approved-artifact.mjs';
import { selectUiuxReferences } from '../../_refs/design/uiux/select-references.mjs';
import { exactVersionCandidates, detectInstalledPackage } from '../../_refs/angular/core-docs-fetch.mjs';
import { evaluateReviewContract } from '../../_refs/shared/review-contract.mjs';
import { resolveDesignHandoffTarget, buildDesignArtifactContext } from '../../_refs/shared/design-handoff.mjs';
import { loadSkillPack, runPromptEval } from './support/skill-pack-runner.mjs';

const root = new URL('../../', import.meta.url);
const pack = await loadSkillPack(root);
const selectionCases = [
  ['sidebar', 'enterprise-portal', 'improve', ['navigation'], ['navigation']],
  ['mobile-table', 'mobile-web', 'design-new', ['table', 'mobile'], ['tables', 'mobile']],
  ['portal-crud', 'enterprise-portal', 'implement', ['table', 'form', 'state'], ['tables', 'forms', 'states']],
  ['landing', 'landing-page', 'design-new', [], ['public-web', 'visual', 'accessibility']],
  ['review', 'dashboard', 'review', ['chart', 'accessibility'], ['charts', 'accessibility']],
  ['focus-fix', 'enterprise-portal', 'fix', ['focus'], ['accessibility']],
  ['spacing-fix', 'enterprise-portal', 'fix', ['spacing'], ['visual']],
  ['new search control', 'enterprise-portal', 'implement', ['form', 'custom-control'], ['forms', 'states']],
  ['new website control', 'public-website', 'implement', ['custom-control'], ['states']],
  ['ordinary existing form', 'enterprise-portal', 'implement', ['form'], ['forms']],
];

for (const [id, surface, task, topics, expected] of selectionCases) {
  test(`on-demand reference selection: ${id}`, () => {
    const input = { surface, task, topics };
    const before = structuredClone(input);
    const result = selectUiuxReferences(input);
    assert.equal(result.status, 'matched');
    assert.deepEqual(result.references.map(({ id }) => id), expected);
    assert.deepEqual(input, before, 'selection must not mutate caller scope');
    assert.deepEqual(result.unmatched_topics, []);
  });
}

test('unknown topics and surfaces never manufacture a marketing match', () => {
  for (const input of [
    { surface: 'enterprise-portal', task: 'improve', topics: ['holographic-controls'] },
    { surface: 'unknown-device', task: 'design-new', topics: ['navigation'] },
    { surface: 'enterprise-portal', task: 'fix', topics: [] },
  ]) {
    const result = selectUiuxReferences(input);
    assert.equal(result.status, 'no-match');
    assert.deepEqual(result.references, []);
    assert.match(result.reason, /general guidance/i);
  }
  const partial = selectUiuxReferences({ surface: 'dashboard', task: 'review', topics: ['chart', 'holographic-controls'] });
  assert.equal(partial.status, 'partial-match');
  assert.deepEqual(partial.unmatched_topics, ['holographic-controls']);
  assert.deepEqual(partial.references.map(({ id }) => id), ['charts']);
});

test('Q&A and non-UI work load no knowledge and malformed requests fail closed', () => {
  for (const task of ['qa', 'non-ui']) {
    assert.deepEqual(selectUiuxReferences({ task }).references, []);
    assert.equal(selectUiuxReferences({ task }).status, 'not-applicable');
  }
  for (const input of [null, [], {}, { task: 'auto-build' }, { task: 'review', surface: 'dashboard', topics: 'chart' }]) {
    assert.throws(() => selectUiuxReferences(input), /UI\/UX selection/);
  }
});

test('the catalog has resolvable rule locations and no hidden eager file loading', async () => {
  const catalog = JSON.parse(await readFile(new URL('_refs/design/uiux/catalog.json', root), 'utf8'));
  const ids = new Set();
  for (const entry of catalog.references) {
    assert.ok(!ids.has(entry.id), entry.id);
    ids.add(entry.id);
    assert.match(entry.path, /^_refs\/(design|shared)\/[a-z0-9/.-]+\.md$/);
    assert.ok(!entry.path.includes('..'));
    const source = await readFile(new URL(entry.path, root), 'utf8');
    for (const rule of entry.rule_ids) assert.ok(source.includes(`### ${rule} `), `${entry.path}: ${rule}`);
  }
  const code = await readFile(new URL('_refs/design/uiux/select-references.mjs', root), 'utf8');
  assert.doesNotMatch(code, /fetch\(|https:|child_process|process\.env|writeFile|mkdir/);
});

test('the installed control topics resolve to one rule, without broadening keyboard-only work', async () => {
  const rule = 'UX-STATE-INTERACTION';
  for (const layout of ['plugin', 'codex/skills']) {
    const installed = path.join(fileURLToPath(root), layout);
    const moduleURL = pathToFileURL(path.join(installed, '_refs/design/uiux/select-references.mjs'));
    const { selectUiuxReferences: select } = await import(moduleURL.href);
    for (const topic of ['custom-control', 'interaction-state', 'hover', 'pressed', 'focus-ring']) {
      const result = select({ surface: 'public-website', task: 'implement', topics: [topic] });
      assert.equal(result.status, 'matched', topic);
      assert.deepEqual(result.references.map(ref => ref.id), ['states']);
      const [ref] = result.references;
      assert.ok(ref.rule_ids.includes(rule));
      assert.ok((await readFile(path.join(installed, ref.path), 'utf8')).includes(`### ${rule} `));
    }
    const keyboard = select({ surface: 'enterprise-portal', task: 'fix', topics: ['focus', 'keyboard'] });
    assert.deepEqual(keyboard.references.map(ref => ref.id), ['accessibility']);
  }
});

test('implementation, design and review pointers resolve to the same interaction rule and section', async () => {
  for (const layout of ['', 'plugin/', 'codex/skills/']) {
    for (const source of ['shared/ui-handoff-fidelity.md', 'shared/ui-self-review.md',
      'shared/review-accessibility.md', 'angular/write-code/input-analysis.md', 'design/frontend-design.md']) {
      const from = new URL(`${layout}_refs/${source}`, root);
      const guide = await readFile(from, 'utf8');
      const pointer = guide.match(/\]\(([^)\s]+states\.md)#([^)]*ux-state-interaction[^)]*)\)/u);
      assert.ok(pointer, `${layout}${source} links to the interaction rule`);
      const destination = new URL(pointer[1], from);
      assert.equal(destination.href, new URL(`${layout}_refs/design/uiux/states.md`, root).href);
      const headings = (await readFile(destination, 'utf8')).split('\n').filter(line => line.startsWith('### '));
      assert.ok(headings.some(line => line.slice(4).toLowerCase().replaceAll(' ', '-') === pointer[2]));
    }
  }
});

test('the standalone guide and validation map scope focus evidence to writing a control', async () => {
  const installed = new URL('codex/skills/_refs/', root);
  const { runUiReviewBridge } = await import(new URL('harness/ui-review-loop.mjs', installed));
  let guide = '';
  assert.equal(await runUiReviewBridge(['--guide'], { output: { write: text => { guide += text; } } }), 0);
  const map = await readFile(new URL('shared/validation-map.md', installed), 'utf8');
  assert.match(guide, /(?:write a custom control|control you write)[^\n]*custom-control[^\n]*keyboard focus/iu);
  assert.match(map, /(?:write a custom control|control you write)[^\n]*state: keyboard-focus[^\n]*shape/iu);
  assert.ok(Buffer.byteLength(guide) <= 1250, 'the direct implementation brief stays compact');
});

test('the installed guide carries the state inventory and its sources into the consumer handoff', async () => {
  for (const layout of ['plugin', 'codex/skills']) {
    const installed = new URL(`${layout}/_refs/`, root);
    const { runUiReviewBridge } = await import(new URL('harness/ui-review-loop.mjs', installed));
    let guide = '';
    assert.equal(await runUiReviewBridge(['--guide'], { output: { write: text => { guide += text; } } }), 0);
    const instruction = guide.split('\n').find(line => line.includes('`custom-control`'));
    assert.match(instruction, /handoff[^\n]*states?[^\n]*sources?/iu);

    const { selectUiuxReferences } = await import(new URL('design/uiux/select-references.mjs', installed));
    const selection = selectUiuxReferences({ surface: 'public-website', task: 'implement', topics: ['custom-control'] });
    const reference = selection.references.find(ref => ref.rule_ids.includes('UX-STATE-INTERACTION'));
    const text = await readFile(new URL(`../${reference.path}`, installed), 'utf8');
    const rule = text.split('### UX-STATE-INTERACTION')[1].split('\n### ')[0];
    assert.match(rule, /handoff/iu);
    assert.match(rule, /(?:inapplicable|do not apply)[^\n]*reason/iu);
    assert.match(rule, /shown states[\s\S]*candidate[\s\S]*unverified/iu);
  }
});

test('Design links to an optional state table when the spec introduces a control', async () => {
  for (const file of ['skills/tracks/design/sdcorejs-design.md', 'plugin/skills/sdcorejs-design/SKILL.md', 'codex/skills/sdcorejs-design/SKILL.md']) {
    const skill = new URL(file, root);
    const pointer = (await readFile(skill, 'utf8')).match(/only for a control written for this change[^\n]*\[New Component States\]\(([^)]+)#new-component-states\)/iu);
    assert.ok(pointer, file);
    const ref = await readFile(new URL(pointer[1], skill), 'utf8');
    assert.match(ref, /### New Component States\n[\s\S]*?\| Component \| State \| Appearance \| Source \|/u);
  }
});

test('Core UI exact docs selection supports aliases and refuses version guessing', () => {
  for (const name of ['@sdcorejs/angular', '@sd-angular/core']) {
    assert.deepEqual(exactVersionCandidates({ installedPackage: { name, version: '21.0.7' } }), ['21.0.7']);
    assert.throws(() => exactVersionCandidates({ installedPackage: { name, version: '^21.0.7' } }), /exact/);
    assert.throws(() => exactVersionCandidates({ installedPackage: { name, version: '21.0.7' }, version: '22.0.1' }), /conflict/);
  }
  assert.throws(() => exactVersionCandidates({}), /exact/);
  assert.deepEqual(exactVersionCandidates({ version: '22.0.1' }), ['22.0.1']);
});

test('exact-version resolution uses package evidence without stripping ranges or guessing text locks', async () => {
  const fixture = await mkdtemp(path.join(tmpdir(), 'uiux-version-'));
  try {
    for (const name of ['@sdcorejs/angular', '@sd-angular/core']) {
      await writeFile(path.join(fixture, 'package.json'), JSON.stringify({ dependencies: { [name]: '^21.0.7' } }));
      await writeFile(path.join(fixture, 'pnpm-lock.yaml'), `${name}:\n  specifier: ^21.0.7\n  version: 21.0.9\n`);
      assert.throws(() => exactVersionCandidates({ installedPackage: detectInstalledPackage(fixture, { exact: true }) }), /exact/);
      await writeFile(path.join(fixture, 'package-lock.json'), JSON.stringify({ packages: { [`node_modules/${name}`]: { version: '21.0.9' } } }));
      assert.deepEqual(exactVersionCandidates({ installedPackage: detectInstalledPackage(fixture, { exact: true }) }), ['21.0.9']);
      await rm(path.join(fixture, 'package-lock.json'));
      const installed = path.join(fixture, 'node_modules', name);
      await mkdir(installed, { recursive: true });
      await writeFile(path.join(installed, 'package.json'), JSON.stringify({ version: '21.0.10' }));
      assert.deepEqual(exactVersionCandidates({ installedPackage: detectInstalledPackage(fixture, { exact: true }) }), ['21.0.10']);
      await rm(path.join(fixture, 'node_modules'), { recursive: true, force: true });
    }
  } finally {
    await rm(fixture, { recursive: true, force: true });
  }
});

test('UI review requires verification, keeps preferences advisory, and forbids writes', () => {
  const finding = {
    id: 'UX-001', kind: 'uiux', severity: 'Important', dimension: 'accessibility',
    repository_id: 'github.com/example/orders', locator: 'src/orders/table.html:24',
    evidence: 'Checkbox has no label in source at line 24; UI was not rendered.',
    impact: 'A selection control has no accessible name.', required_fix: 'Associate the row identity with the checkbox.',
    uiux: { classification: 'accessibility', rule_id: 'UX-A11Y-NAME', evidence_kind: 'source',
      verification: 'Render the table and inspect each checkbox name with the accessibility tree.',
      limitation: 'Keyboard and screen-reader behavior NOT RUN.' },
  };
  const context = { schema_version: 1, subject_track: 'angular', review_profile: 'angular', mode: 'read-only',
    dimensions: ['accessibility'], write_actions: [], reported_findings: [finding] };
  assert.equal(evaluateReviewContract(context).status, 'reviewed');
  for (const mutate of [
    (item) => { delete item.uiux.verification; },
    (item) => { delete item.uiux.limitation; },
    (item) => { item.uiux.classification = 'aesthetic'; },
    (item) => { item.uiux.evidence_kind = 'imagined-render'; },
  ]) {
    const candidate = structuredClone(context);
    mutate(candidate.reported_findings[0]);
    assert.equal(evaluateReviewContract(candidate).status, 'blocked');
  }
  const frame = structuredClone(context);
  frame.subject_track = frame.review_profile = 'design';
  frame.reported_findings[0].uiux.evidence_kind = 'design-frame';
  assert.equal(evaluateReviewContract(frame).status, 'reviewed');
  delete frame.reported_findings[0].uiux.limitation;
  assert.equal(evaluateReviewContract(frame).status, 'blocked', 'a still frame has an evidence boundary');

  const preference = structuredClone(context);
  preference.dimensions = ['code'];
  Object.assign(preference.reported_findings[0], { severity: 'Info', dimension: 'code' });
  preference.reported_findings[0].uiux.classification = 'aesthetic';
  assert.equal(evaluateReviewContract(preference).status, 'reviewed');
  for (const fields of [{ gate: 'REQUIRED' }, { repair_tier: 'auto' }, { eligible_for_automatic_repair: true }]) {
    const unsafe = structuredClone(preference);
    Object.assign(unsafe.reported_findings[0], fields);
    assert.equal(evaluateReviewContract(unsafe).status, 'blocked');
  }
  for (const dimensions of [['security'], ['accessibility']]) {
    assert.equal(evaluateReviewContract({ ...preference, dimensions }).status, 'blocked');
  }
  const mislabeled = structuredClone(preference);
  mislabeled.dimensions = ['accessibility'];
  mislabeled.reported_findings[0].dimension = 'accessibility';
  assert.equal(evaluateReviewContract(mislabeled).status, 'blocked');
  preference.write_actions = [{ action: 'edit', path: 'src/orders/table.html' }];
  assert.equal(evaluateReviewContract(preference).read_only_proven, false);
});

test('feature decisions use the existing semantic-owner paths and closure', () => {
  const input = { experience_scope: 'module', feature: 'orders', screens: ['list'],
    module: { id: 'orders', repository_id: 'github.com/example/orders', available: true, writable: true },
    portal: { repository_id: 'github.com/example/portal' }, execution_host_repository_id: 'github.com/example/portal' };
  const target = resolveDesignHandoffTarget(input);
  assert.equal(target.owner_repository_id, input.module.repository_id);
  assert.equal(target.decisions_path, '.sdcorejs/design/decisions/orders.md');
  const closure = buildDesignArtifactContext({ feature: 'orders', change_ref: 'uiux-orders' });
  assert.ok(closure.required_with_change.some(({ path }) => path === target.decisions_path));
  assert.ok(closure.required_with_change.some(({ path }) => path === target.ledger_relative_path));
  assert.throws(() => buildDesignArtifactContext({ feature: 'orders', change_ref: 'uiux-orders', documents: ['master'] }), /unknown design document category/);
  for (const flag of ['available', 'writable']) {
    const candidate = structuredClone(input);
    candidate.module[flag] = false;
    const blocked = resolveDesignHandoffTarget(candidate);
    assert.equal(blocked.status, 'blocked');
    assert.notEqual(blocked.owner_repository_id, input.portal.repository_id);
  }
});

test('routing preserves design, implementation, independent review and direct answers', () => {
  const results = runPromptEval(pack, [
    { id: 'sidebar-design', prompt: 'Design a three-level sidebar improvement for an existing Core UI portal; preserve routes and permissions.', expectedSkill: 'sdcorejs-design' },
    { id: 'mobile-cards', prompt: 'Design mobile cards for a data table with selection and row actions.', expectedSkill: 'sdcorejs-design' },
    { id: 'crud-code', prompt: 'sdcorejs-angular implement the approved CRUD plan.', expectedSkill: 'sdcorejs-angular' },
    { id: 'landing', prompt: 'Design a new landing page.', expectedSkill: 'sdcorejs-design' },
    { id: 'ui-review', prompt: 'Review this UI for usability and accessibility; source only, do not modify code.', expectedSkill: 'sdcorejs-review' },
    { id: 'backend', prompt: 'sdcorejs-nestjs implement the approved backend endpoint.', expectedSkill: 'sdcorejs-nestjs' },
    { id: 'qa', prompt: 'What is the difference between a drawer and a dialog?', expectedSkill: null },
  ]);
  assert.deepEqual(results.filter(({ pass }) => !pass), []);
});

const baselineRevision = '4fa58c66bc8b96c3ddcad887403d1eb9cfb5c8f4';

test('UI/UX preserves the recorded inventory with the approved cleanup and Content deltas', { skip: sourceHistorySkip(root, [baselineRevision]) }, async () => {
  const baseline = execFileSync('git', ['ls-tree', '-r', '--name-only', baselineRevision, 'skills'], { cwd: root, encoding: 'utf8', windowsHide: true });
  const paths = baseline.trim().split('\n').filter((file) => file.endsWith('.md'));
  assert.equal(paths.length, 23, 'the historical UI/UX upgrade added no public skill');
  const currentPaths = pack.sourceSkills.map(({ path: skillPath }) => path.relative(fileURLToPath(root), skillPath).replaceAll('\\', '/'));
  const migrated = paths.map(file => file.replace(/^skills\/shared\/[^/]+\/(?=(?:0[1-4]-|architecture\.md$))/u, 'skills/shared/adlc/'));
  assert.equal(migrated.filter(file => file.startsWith('skills/shared/adlc/')).length, 5);
  assert.deepEqual(currentPaths.sort(), [...migrated, 'skills/shared/workflow/cleanup.md', 'skills/tracks/content/sdcorejs-content.md'].sort());
  const approval = JSON.parse(await readFile(new URL('.sdcorejs/approvals/sdcorejs-cleanup-ceiling-change.json', root), 'utf8'));
  verifyApprovedArtifact(approval);
  const authorization = JSON.parse(approval.body);
  assert.equal(authorization.status, 'approved');
  assert.equal(authorization.capability_id, 'sdcorejs-cleanup');
  assert.deepEqual(authorization.proposed_public_skills, ['sdcorejs-cleanup']);
  assert.equal(authorization.from_ceiling, 23);
  assert.equal(authorization.to_ceiling, 24);
  assert.ok(!pack.sourceSkills.some(({ name }) => name === 'sdcorejs-uiux'));
});
