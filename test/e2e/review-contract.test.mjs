import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { taskMarkdownBlocks } from '../../_refs/shared/output-presentation.mjs';

import {
  evaluateReviewContract,
  firstClassReviewProfiles,
} from '../../_refs/shared/review-contract.mjs';
import { systemRegistry } from '../../_refs/shared/system-registry.mjs';

function context(overrides = {}) {
  return {
    schema_version: 1,
    subject_track: 'general',
    review_profile: 'general',
    mode: 'read-only',
    write_actions: [],
    owner_repository_id: 'github.com/acme/module-a',
    execution_host_repository_id: 'github.com/acme/portal',
    current_revision_map: {
      'github.com/acme/module-a': 'a'.repeat(40),
    },
    portal_pinned_module_revision_map: { 'module-a': 'a'.repeat(40) },
    artifacts: [],
    test_evidence: [],
    provider_evidence: [],
    reported_findings: [],
    ...overrides,
  };
}

test('every first-class track has a durable central-registry review profile', () => {
  assert.deepEqual(
    Object.keys(firstClassReviewProfiles).sort(),
    systemRegistry.tracks.map(({ id }) => id).sort(),
  );
  for (const track of systemRegistry.tracks) {
    const result = evaluateReviewContract(
      context({ subject_track: track.id, review_profile: track.review_profile }),
    );
    assert.equal(result.status, 'reviewed', track.id);
  }
});

test('review is provably read-only and rejects write actions', () => {
  assert.equal(evaluateReviewContract(context()).read_only_proven, true);
  const result = evaluateReviewContract(
    context({ write_actions: [{ action: 'edit', path: 'src/a.ts' }] }),
  );
  assert.equal(result.read_only_proven, false);
  assert.match(result.blockers.join(' '), /cannot contain write actions/iu);
});

test('review detects module artifacts misplaced in portal and duplicate editable sources', () => {
  const artifacts = [
    {
      logical_id: 'module-a:spec',
      path: '.sdcorejs/specs/module-a.md',
      repository_id: 'github.com/acme/portal',
      owner_repository_id: 'github.com/acme/module-a',
      module_id: 'module-a',
      editable: true,
    },
    {
      logical_id: 'module-a:spec',
      path: '.sdcorejs/specs/module-a.md',
      repository_id: 'github.com/acme/module-a',
      owner_repository_id: 'github.com/acme/module-a',
      module_id: 'module-a',
      editable: true,
    },
  ];
  const result = evaluateReviewContract(context({ artifacts }));
  assert.ok(result.findings.some(({ kind }) => kind === 'misplaced-owner-artifact'));
  assert.ok(result.findings.some(({ kind }) => kind === 'duplicate-editable-source'));
});

test('stale source/pinned evidence is a High finding', () => {
  const result = evaluateReviewContract(
    context({
      test_evidence: [
        {
          evidence_ref: 'evidence/module-a.json',
          repository_id: 'github.com/acme/module-a',
          module_id: 'module-a',
          source_revision: 'b'.repeat(40),
          status: 'current',
        },
      ],
    }),
  );
  const stale = result.findings.find(({ kind }) => kind === 'stale-evidence');
  assert.equal(stale.severity, 'High');
  assert.equal(stale.blocking, true);
  assert.equal(stale.repository_id, 'github.com/acme/module-a');
});

test('review passes blocking gates to repair even with a lower severity', () => {
  const finding = {
    id: 'R-1', severity: 'Low', evidence: 'src/a.ts:3', locator: 'src/a.ts:3',
    repository_id: 'module-a', impact: 'Release criterion is unmet', required_fix: 'Meet the criterion',
  };
  for (const [gate, blocking] of [['REQUIRED', true], ['BLOCKER', true], ['ADVISORY', false]]) {
    const result = evaluateReviewContract(context({ reported_findings: [{ ...finding, gate, blocking: !blocking }] }));
    assert.equal(result.findings[0].blocking, blocking, gate);
  }
});

test('fake provider remains Critical even when CI is green', () => {
  const existing = {
    id: 'R-existing',
    severity: 'Critical',
    kind: 'authorization-bypass',
    evidence: 'src/auth.ts:10',
    locator: 'src/auth.ts:10',
    repository_id: 'github.com/acme/module-a',
    module_id: 'module-a',
    impact: 'Unauthorized access',
    required_fix: 'Restore server-side denial.',
  };
  const result = evaluateReviewContract(
    context({
      ci_status: 'green',
      reported_findings: [existing],
      provider_evidence: [
        {
          provider_kind: 'fake',
          production_required: true,
          contract_path: 'src/provider.ts',
          evidence_ref: 'test/fake-provider.spec.ts',
          repository_id: 'github.com/acme/module-a',
          module_id: 'module-a',
        },
      ],
    }),
  );
  assert.equal(
    result.findings.find(({ id }) => id === 'R-existing').severity,
    'Critical',
  );
  assert.equal(
    result.findings.find(({ kind }) => kind === 'fake-production-provider').severity,
    'Critical',
  );
});

test('mutated approval hash and unsupported review profiles fail closed', () => {
  const mutated = evaluateReviewContract(
    context({
      artifacts: [
        {
          logical_id: 'plan',
          path: '.sdcorejs/plans/a.md',
          repository_id: 'github.com/acme/module-a',
          owner_repository_id: 'github.com/acme/module-a',
          editable: false,
          approved_hash: 'a'.repeat(64),
          current_hash: 'b'.repeat(64),
        },
      ],
    }),
  );
  assert.ok(mutated.findings.some(({ kind }) => kind === 'mutated-approved-artifact'));

  const unsupported = evaluateReviewContract(
    context({ subject_track: 'ai-agent', review_profile: 'general' }),
  );
  assert.equal(unsupported.status, 'blocked');
  assert.match(unsupported.blockers.join(' '), /does not match registry profile/iu);
});

test('legacy review explicitly reports unknown risk coverage without inventing defects', () => {
  const result = evaluateReviewContract(context());
  assert.equal(result.risk_coverage, 'unknown');
  assert.deepEqual(result.risk_gaps, []);
  assert.deepEqual(result.findings, []);
});

const readReview = () => readFile(new URL('../../skills/shared/workflow/review.md', import.meta.url), 'utf8');

test('the published findings example has distinct severity and gate cells', async () => {
  const format = await readFile(new URL('../../_refs/shared/review-output.md', import.meta.url), 'utf8');
  const example = format.split('## Findings\n')[1].split('\n\n')[0];
  const table = taskMarkdownBlocks(example.split('\n')).tables.get(0);
  assert.ok(table, 'the Findings example must render as a Markdown table');
  const [row] = table.rows;
  assert.equal(row[table.header.indexOf('Severity')], 'High');
  assert.equal(row[table.header.indexOf('Gate')], 'REQUIRED');
  assert.equal(row[table.header.indexOf('Repair tier')], 'confirm');
});

test('a direct review scopes report persistence and validates risk before context.pass', async () => {
  const skill = await readReview();
  const save = skill.match(/Only option `2`[\s\S]+?(?=\n\n)/u)?.[0] ?? '';
  assert.match(save, /new (?:change-scoped )?report path/iu);
  assert.match(save, /preserve existing files/iu);
  assert.equal(evaluateReviewContract(context({ write_actions: [{ action: 'edit', path: 'src/changed.ts' }] })).read_only_proven, false);
  const review = skill.split('## Step 4 - Review')[1]?.split('\n## ')[0] ?? '';
  assert.match(review, /validate the risk baseline[\s\S]+context\.pass/iu);
  assert.equal(skill.match(/validate the risk baseline/giu)?.length, 1);
});

test('the catalog distinguishes general review availability from scoring rubrics', async () => {
  const skill = await readReview();
  const description = skill.match(/^description: (.+)$/mu)[1];
  assert.match(description, /scor[\w ]*.*Core UI Angular/iu);
  assert.match(description, /repo(?:sitory)?[- ](?:defined |supplied )?rubric/iu);
  assert.match(skill, /legacy-core-ui-angular/u);
  assert.match(skill, /(?:table mode|quick-table)/u);
});

test('a bounded code review selects its actual reading path before loading governed or broad contracts', async () => {
  const skill = await readReview();
  const bounded = skill.match(/^## Bounded code review\n([\s\S]+?)(?=^## )/mu)?.[1] ?? '';
  assert.match(bounded, /decision-coverage\.md[\s\S]*validation-map\.md/u);
  assert.match(bounded, /expected[\s\S]{0,90}missing[\s\S]{0,100}gap/iu);
  assert.match(bounded, /review-code\.md[\s\S]*risk/iu);
  assert.match(bounded, /findings[\s\S]{0,80}gaps/iu);
  assert.match(bounded, /review-workflow\.md/u);
  assert.ok(Buffer.byteLength(skill, 'utf8') < 12000, 'the direct reviewer should not load the full procedure on entry');
});


test('the bounded entrypoint and its required code baseline select one peer-first consistency route', async () => {
  const skill = await readReview();
  const refs = new URL('../../_refs/shared/', import.meta.url);
  const code = await readFile(new URL('review-code.md', refs), 'utf8');
  const workflow = await readFile(new URL('review-workflow.md', refs), 'utf8');
  const direct = skill.split('## Bounded code review')[1].split('## Select scope')[0];
  assert.match(direct, /_refs\/shared\/review-code\.md/u);
  assert.match(direct, /_refs\/shared\/review-workflow\.md/u);
  const named = code.split('### Naming And Convention Consistency')[1].split('### ')[0];
  assert.match(named, /bounded[\s\S]{0,100}peer/iu);
  const trigger = named.split('\n\n').find(paragraph => paragraph.includes('review-consistency.md')) ?? '';
  for (const signal of [/unclear|ambiguous/iu, /conflict/iu, /governed/iu, /explicit/iu]) assert.match(trigger, signal);
  assert.equal((code.match(/review-consistency(?:\.md)?/gu) ?? []).length, 1, 'an unconditional later reference would reopen the full guide');
  assert.match(code.split('## Evidence-backed risk baseline')[1], /#naming-and-convention-consistency/u);
  assert.match(workflow, /review-consistency\.md.*resolved consistency/u);
});
