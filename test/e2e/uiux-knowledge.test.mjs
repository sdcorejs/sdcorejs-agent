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
  ['landing', 'landing-page', 'design-new', [], ['public-web', 'visual', 'craft', 'accessibility']],
  ['review', 'dashboard', 'review', ['chart', 'accessibility'], ['charts', 'accessibility']],
  ['dashboard build', 'dashboard', 'design-new', ['dashboard', 'kpi'], ['charts', 'dashboards']],
  ['focus-fix', 'enterprise-portal', 'fix', ['focus'], ['accessibility']],
  ['spacing-fix', 'enterprise-portal', 'fix', ['spacing'], ['visual']],
  ['new search control', 'enterprise-portal', 'implement', ['form', 'custom-control'], ['forms', 'states']],
  ['new website control', 'public-website', 'implement', ['custom-control'], ['states']],
  ['ordinary existing form', 'enterprise-portal', 'implement', ['form'], ['forms']],
  ['craft review', 'dashboard', 'review', ['craft'], ['craft']],
  ['portal polish', 'enterprise-portal', 'improve', ['polish'], ['craft']],
  ['native craft review', 'mobile-native', 'review', ['craft'], ['craft']],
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

const craftRuleIds = Array.from({ length: 10 }, (_, index) => `UX-CRAFT-${String(index + 1).padStart(2, '0')}`);
const readSource = async (relative) => (await readFile(new URL(relative, root), 'utf8')).replace(/\r\n?/g, '\n');
const flatten = (text) => text.replace(/\s+/g, ' ');
const craftRuleText = {
  'UX-CRAFT-01': 'One accent. Color marks action or state, never decoration.',
  'UX-CRAFT-02': 'Rank by weight and ink tone before size; at most two sizes inside one component.',
  'UX-CRAFT-03': 'Align to shared edges. Numbers right-aligned with tabular figures; IDs in mono.',
  'UX-CRAFT-04': 'Spacing only from the scale; the gap grows with each grouping level.',
  'UX-CRAFT-05': 'Status is tone + label + dot, never color alone and never muted plain text.',
  'UX-CRAFT-06': 'Content is real and contextual: unit, period, delta, owner. No lorem, no filler subtitles.',
  'UX-CRAFT-07': 'One primary action per region; secondary is outline or ghost; destructive sits apart.',
  'UX-CRAFT-08': 'Flat by default; never a card inside a card.',
  'UX-CRAFT-09': 'One stroke icon family at one size and weight; icon-only buttons carry a name.',
  'UX-CRAFT-10': 'Every collection draws empty, no-results and error with a next action.',
};

test('craft selection stays narrow: new-screen defaults and explicit craft topics only', async () => {
  const catalog = JSON.parse(await readSource('_refs/design/uiux/catalog.json'));
  const entry = catalog.references.find(({ id }) => id === 'craft');
  assert.equal(entry.path, '_refs/design/uiux/craft.md');
  assert.deepEqual(entry.rule_ids, craftRuleIds);
  assert.deepEqual(entry.surfaces, ['*']);
  for (const surface of Object.keys(catalog.surfaces)) {
    const design = selectUiuxReferences({ surface, task: 'design-new', topics: [] });
    assert.ok(design.references.some(({ id }) => id === 'craft'), `${surface} design-new defaults load craft`);
    const review = selectUiuxReferences({ surface, task: 'review', topics: ['craft'] });
    assert.equal(review.status, 'matched', surface);
    assert.deepEqual(review.references.map(({ id }) => id), ['craft']);
    assert.deepEqual(review.references[0].rule_ids, craftRuleIds);
  }
  for (const topics of [['spacing'], ['focus'], ['table']]) {
    const fix = selectUiuxReferences({ surface: 'enterprise-portal', task: 'fix', topics });
    assert.ok(!fix.references.some(({ id }) => id === 'craft'), topics.join());
  }
});

test('craft rules use the shared rule format and measure against the project scale first', async () => {
  const craft = await readSource('_refs/design/uiux/craft.md');
  const headings = craft.split('\n').filter((line) => line.startsWith('### '));
  assert.deepEqual(headings.map((line) => line.split(' ')[1]), craftRuleIds);
  for (const id of craftRuleIds) {
    const rule = craft.split(`### ${id} `)[1].split('\n## ')[0].split('\n### ')[0];
    for (const field of ['Rule', 'Applies', 'Excludes', 'Do', 'Avoid', 'Verify']) {
      assert.match(rule, new RegExp(`^- ${field}: \\S`, 'm'), `${id} ${field}`);
    }
    assert.equal(rule.split('\n').find((line) => line.startsWith('- Rule: ')).slice('- Rule: '.length), craftRuleText[id], `${id} accepted rule text`);
  }
  const flat = flatten(craft);
  for (const term of ['Screen', 'Region', 'Task region', 'Component', 'Work surface']) {
    assert.match(craft, new RegExp(`^- ${term}: \\S`, 'm'), `term ${term}`);
  }
  assert.match(flat, /landing-page marketing sections are not work surfaces/i);
  assert.match(flat, /measure consistency with the project's own accepted tokens and scale/i);
  assert.match(flat, /fallback scale applies only when the project has no tokens/i);
  assert.match(flat, /every number and variant in it yields to accepted tokens or conventions/i);
  assert.match(flat, /not a universal pixel rule/i);
  assert.match(flat, /stylistic preferences, such as a specific radius, a specific hue[^.]*stay advisory/i);
  assert.match(flat, /not a palette-size quota/i);
  for (const [file, statements] of [
    ['_refs/design/uiux/visual.md', ['a preferred font, radius, density or animation is not a WCAG rule', 'Avoid: arbitrary pixel rules']],
    ['_refs/design/frontend-design.md', ['do not enforce a universal radius limit', 'no color-count quota applies']],
    ['_refs/shared/ui-self-review.md', ['A purely stylistic color or radius preference stays advisory.']],
  ]) {
    const text = flatten(await readSource(file));
    for (const statement of statements) assert.ok(text.includes(statement), `${file} keeps: ${statement}`);
  }
  for (const [file, link] of [['_refs/design/uiux/visual.md', 'craft.md'], ['_refs/design/frontend-design.md', 'uiux/craft.md'],
    ['_refs/design/uiux/index.md', 'craft.md']]) {
    assert.ok((await readSource(file)).includes(`](${link})`), `${file} links to craft rules`);
  }
});

test('craft constants are embedded once and agree with the fallback scale and trope list', async () => {
  const craft = await readSource('_refs/design/uiux/craft.md');
  assert.equal(craft.match(/^```json craft-constants$/gm)?.length, 1);
  const constants = JSON.parse(craft.match(/^```json craft-constants\n([\s\S]*?)\n```$/m)[1]);
  assert.deepEqual(Object.keys(constants), ['CRAFT_SCALE_FALLBACK', 'CRAFT_TROPES']);
  const { CRAFT_SCALE_FALLBACK: scale, CRAFT_TROPES: tropes } = constants;
  const flat = flatten(craft);
  for (const values of [scale.font_sizes_px, scale.display_sizes_px, scale.radii_px]) {
    assert.ok(flat.includes(`${values.join(', ')}px`), values.join());
  }
  for (const phrase of [
    `Root size ${scale.root_px}px`,
    `at most ${scale.max_font_sizes} sizes and ${scale.max_font_weights} weights per task region`,
    `at most ${scale.max_display_sizes_per_screen} display size per screen, not counted toward the ${scale.max_font_sizes} sizes`,
    `Content text at least ${scale.min_content_font_px}px; data cells at least ${scale.min_data_font_px}px`,
    `${scale.spacing_step_px}px step for at least ${Math.round(scale.min_spacing_on_step_ratio * 100)}%`,
    `At most ${scale.max_accent_hues} accent hue per screen`,
    `Five status tones: ${scale.status_tones.join(', ')}`,
  ]) assert.ok(flat.includes(phrase), phrase);
  const rejectSection = flatten(craft.split('\n## Reject on sight\n')[1].split('\n## ')[0]);
  assert.equal(tropes.length, 8);
  for (const { id, statement } of tropes) {
    const prefix = `\`${id}\`: ${statement} (`;
    const start = rejectSection.indexOf(prefix);
    assert.ok(start >= 0, `${id} lists its statement and broken rules`);
    const cited = rejectSection.slice(start + prefix.length).split(')')[0].split(', ');
    for (const ruleId of cited) assert.ok(craftRuleIds.includes(ruleId), `${id}: ${ruleId}`);
  }
});

test('craft source is ASCII and its links resolve to bundled files and headings', async () => {
  const relative = '_refs/design/uiux/craft.md';
  const craft = await readSource(relative);
  assert.match(craft, /^[\x00-\x7F]*$/, 'craft.md is ASCII');
  const slug = (heading) => heading.trim().toLowerCase().replace(/[^a-z0-9 _-]/g, '').replaceAll(' ', '-');
  const from = new URL(relative, root);
  // The standalone Simplify bundle copies craft.md through visual.md and follows its links;
  // linking only already-bundled files keeps that bundle from growing.
  const bundled = new Set(['visual.md', 'states.md', 'forms.md', '../../shared/review-accessibility.md']);
  const links = [...craft.matchAll(/\]\((?![a-z]+:)([^)#\s]+)(?:#([^)\s]*))?\)/gi)];
  assert.ok(links.length > 0);
  for (const [, link, fragment] of links) {
    assert.ok(bundled.has(link), `link target ${link} is already bundled`);
    const target = (await readFile(new URL(link, from), 'utf8')).replace(/\r\n?/g, '\n');
    if (fragment === undefined) continue;
    const slugs = target.split('\n').filter((line) => /^#{1,6} /.test(line)).map((line) => slug(line.replace(/^#+ /, '')));
    assert.ok(slugs.includes(fragment), `${link}#${fragment} resolves to a heading`);
  }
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
