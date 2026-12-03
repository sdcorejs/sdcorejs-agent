import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { CANONICAL_BEHAVIOR_ENTRYPOINTS } from '../../_refs/harness/runtime-policy.mjs';
import { evaluateReviewContract } from '../../_refs/shared/review-contract.mjs';
import { requiredRiskCategories } from '../../_refs/shared/review-risk-contract.mjs';
import { CLAUDE_PLUGIN_DOCUMENTATION } from '../../scripts/release.mjs';

const repository = fileURLToPath(new URL('../..', import.meta.url));
const read = file => readFileSync(file, 'utf8');
const source = read(path.join(repository, 'skills/shared/workflow/review.md'));
const output = read(path.join(repository, '_refs/shared/review-output.md'));
const metadata = skill => parseYaml(skill.split(/^---\r?$/mu)[1]);

test('the first routing table gives bounded code and governed evidence different reads', () => {
  const firstTable = source.match(/^\|[^\n]+(?:\n\|[^\n]+)+/mu)?.[0] ?? '';
  const bounded = firstTable.split('\n').find(line => /^\| Bounded code/iu.test(line));
  const governed = firstTable.split('\n').find(line => /^\| Governed/iu.test(line));
  assert.ok(bounded, 'direct bounded code has a route in the first table');
  assert.match(bounded, /_refs\/shared\/review-code\.md/u);
  assert.doesNotMatch(bounded, /decision-coverage|validation-map|convergence|review-workflow/u);
  assert.ok(governed, 'an upstream contract can govern any review size or dimension');
  assert.match(governed, /missing|stale/iu);
  const scored = firstTable.split('\n').find(line => /^\| Scored/iu.test(line)) ?? '';
  assert.match(scored, /core-ui-angular.*legacy-core-ui-angular/u);
  assert.match(scored, /rubric.*table/iu);
  assert.match(metadata(source).description, /scor.*Core UI Angular/iu);
});

test('a governed reviewer can locate the literal heading from the installed route', () => {
  for (const [layout, refs] of [['plugin/skills', '../../_refs'], ['codex/skills', '../_refs']]) {
    const folder = path.join(repository, layout, 'sdcorejs-review');
    const route = read(path.join(folder, 'SKILL.md')).split('\n').find(row => row.startsWith('| Governed review'));
    const heading = route.match(/`(## [^`]+)`/u)?.[1];
    assert.ok(heading, 'the routing row supplies the literal Markdown heading for text-search hosts');
    const guide = read(path.resolve(folder, refs, 'shared/review-workflow.md'));
    assert.ok(guide.split('\n').includes(heading));
  }
});

test('the findings table gives each example a validator severity and a separate gate', () => {
  const table = output.match(/^\| ID \|[^\n]+\n\|[^\n]+\n\| R1 \|[^\n]+/mu)?.[0];
  assert.ok(table);
  const [header, separator, example] = table.split('\n').map(
    line => line.trim().slice(1, -1).split('|').map(cell => cell.trim()),
  );
  assert.deepEqual([header.length, separator.length, example.length], [11, 11, 11]);
  assert.ok(separator.every(cell => /^:?-{3,}:?$/u.test(cell)));
  const row = Object.fromEntries(header.map((name, column) => [name, example[column]]));
  assert.equal(row.Gate, 'REQUIRED');
  assert.equal(row.Severity, 'High');
  const finding = {
    id: row.ID, severity: row.Severity, gate: row.Gate, dimension: row.Dimension,
    locator: row['File/Line or Artifact Locator'], repository_id: row['Repository/Module'].split(' / ')[0],
    evidence: row.Evidence, impact: row.Impact, required_fix: row['Required fix'], repair_tier: row['Repair tier'],
  };
  const result = evaluateReviewContract({
    schema_version: 1, subject_track: 'general', review_profile: 'general', mode: 'read-only',
    write_actions: [], dimensions: [row.Dimension], reported_findings: [finding],
  });
  assert.deepEqual(result.findings, [finding]);
  assert.deepEqual(result.blockers, []);
  assert.equal(result.risk_coverage, 'unknown');
});

test('a bounded code or security report keeps the internal baseline even for a one-line diff', () => {
  const baseline = source.indexOf('## Risk baseline');
  assert.ok(baseline >= 0 && baseline < source.indexOf('## Findings'), 'assess evidence before reporting');
  assert.match(source.slice(baseline, source.indexOf('## Findings')), /requiredRiskCategories/u);
  for (const [dimension, count] of [['code', 7], ['security', 2]]) {
    const dimensions = [dimension];
    const categories = requiredRiskCategories(dimensions).map(category => ({
      category, status: 'not-applicable', reason: 'The diff only fixes a spelling error in README.md.', finding_refs: [],
    }));
    assert.equal(categories.length, count);
    const context = {
      schema_version: 1, subject_track: 'general', review_profile: 'general', mode: 'read-only',
      write_actions: [], owner_repository_id: 'guide', current_revision_map: { guide: 'e'.repeat(40) },
      current_diff_hash: 'readme-spelling-diff', dimensions, reported_findings: [], review_baseline_version: 1,
      risk_assessment: { schema_version: 1, repository_id: 'guide', revision: 'e'.repeat(40),
        diff_hash: 'readme-spelling-diff', dimensions, categories },
    };
    assert.equal(evaluateReviewContract(context).risk_coverage, 'complete');
    const last = categories.at(-1);
    last.status = 'no-evidence';
    last.reason = 'The target revision of the linked module is unavailable.';
    const result = evaluateReviewContract(context);
    assert.equal(result.risk_coverage, 'incomplete');
    assert.deepEqual(result.risk_gaps, [{ category: last.category, reason: last.reason }]);
    assert.deepEqual(result.findings, []);
    assert.equal(evaluateReviewContract({ ...context, reviewed_complete: true }).status, 'blocked');
    assert.equal(evaluateReviewContract({ ...context, write_actions: ['edit README.md'] }).read_only_proven, false);
  }
});

function copyFrom(root, destination, files) {
  for (const file of files) {
    const target = path.join(destination, file);
    mkdirSync(path.dirname(target), { recursive: true });
    cpSync(path.join(root, file), target, { recursive: true });
  }
}

test('generated and installed Review keep report saving on demand across host adapters', async t => {
  const temp = mkdtempSync(path.join(tmpdir(), 'sdcorejs-review-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const pack = path.join(temp, 'source');
  copyFrom(repository, pack, [
    'skills', '_refs', 'scripts/sync-skills.mjs', 'scripts/release.mjs', 'plugin/.claude-plugin/plugin.json',
    ...CANONICAL_BEHAVIOR_ENTRYPOINTS, ...Object.values(CLAUDE_PLUGIN_DOCUMENTATION),
  ]);
  execFileSync(process.execPath, [path.join(pack, 'scripts/sync-skills.mjs')], {
    cwd: pack, stdio: ['ignore', 'pipe', 'pipe'],
  });

  for (const layout of ['.claude', 'plugin']) {
    const installed = path.join(pack, layout, 'skills', 'sdcorejs-review', 'SKILL.md');
    const allowed = metadata(read(installed))['allowed-tools'].split(', ');
    assert.ok(allowed.includes('Read') && allowed.includes('Bash'));
    assert.ok(!allowed.includes('Write') && !allowed.includes('Edit'), `${layout} preapproves report writes`);
    const writer = read(path.join(pack, layout, 'skills', 'sdcorejs-spec', 'SKILL.md'));
    assert.ok(metadata(writer)['allowed-tools'].split(', ').includes('Write'), 'Spec can still save approved specs');
  }
  for (const layout of ['.claude', 'plugin', 'codex', '.cursor', '.github']) {
    const manifest = JSON.parse(read(path.join(pack, layout, 'sdcorejs-harness.json')));
    assert.ok(!manifest.skills['sdcorejs-review'].required_actions.includes('artifact.write'), layout);
    assert.ok(manifest.skills['sdcorejs-spec'].required_actions.includes('artifact.write'), layout);
  }

  // The package installer consumes the generated Codex layout. Stage those actual bytes.
  const packageRoot = path.join(temp, 'package');
  copyFrom(repository, packageRoot, ['package.json', 'scripts/install-skills.mjs']);
  copyFrom(path.join(pack, 'codex'), packageRoot, ['skills']);
  const consumer = path.join(temp, 'consumer');
  mkdirSync(consumer);
  execFileSync(process.execPath, [path.join(packageRoot, 'scripts/install-skills.mjs'),
    'install', '--agent', 'codex', '--scope', 'project'], { cwd: consumer, stdio: ['ignore', 'pipe', 'pipe'] });
  const skillDirectory = path.join(consumer, '.agents/skills/sdcorejs-review');
  const entry = read(path.join(skillDirectory, 'SKILL.md'));
  const ref = entry.match(/(\.\.\/_refs\/harness\/runtime-policy\.mjs)/u)?.[1];
  assert.ok(ref, 'the installed save route identifies the runtime resolver');
  const { resolveAction } = await import(pathToFileURL(path.resolve(skillDirectory, ref)).href);
  const contract = JSON.parse(read(path.join(skillDirectory, '../_refs/harness/capability-contract.json')));
  for (const adapter of ['claude-code', 'codex', 'cursor', 'copilot']) {
    const action = 'artifact.write';
    const available = resolveAction({ contract, adapter, action, runtimeCapabilities: { artifact_write: 'supported' } });
    assert.equal(available.mode, ['claude-code', 'codex'].includes(adapter) ? 'native' : 'fallback', adapter);
    for (const state of ['unsupported', 'unknown']) {
      const fallback = resolveAction({ contract, adapter, action, runtimeCapabilities: { artifact_write: state } });
      assert.equal(fallback.mode, 'fallback', `${adapter} ${state}`);
      assert.deepEqual(fallback.native, []);
    }
    const denied = resolveAction({ contract, adapter, action, runtimeActions: { [action]: 'unsupported' } });
    assert.equal(denied.mode, 'fallback', adapter);
  }
  assert.match(entry, /denied[\s\S]{0,180}Markdown/iu);
});
