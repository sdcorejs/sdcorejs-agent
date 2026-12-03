import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  planDesignArtifactMigration,
  resolveDesignArtifactSources,
  resolveDesignHandoffTarget,
} from '../../_refs/shared/design-handoff.mjs';

const routerPath = new URL('../../skills/tracks/design/sdcorejs-design.md', import.meta.url);
const readRouter = () => readFile(routerPath, 'utf8');

function section(source, title) {
  const [, rest] = source.split('## ' + title + '\n');
  assert.ok(rest, 'missing Design route ' + title);
  return rest.split('\n## ')[0];
}

test('bounded spacing, keyboard focus and incomplete feature briefs have a self-contained chat route', async () => {
  const draft = section(await readRouter(), 'In-chat draft');
  assert.match(draft, /spacing/i);
  assert.match(draft, /focus/i);
  assert.match(draft, /stor(?:y|ies)[\s\S]*acceptance criteria/i);
  assert.match(draft, /inferred - needs confirmation/i);
  assert.match(draft, /in chat/i);
  assert.match(draft, /(?:no |without )(?:[^.\n]*)(?:ledger|files)/i);
  assert.doesNotMatch(draft, /artifact-lifecycle\.md|design-handoff\.(md|mjs)|design-workflow\.md|mobile-design\.md/);
});

test('durable handoffs load the advanced workflow, bind explicit approval and preserve source ownership', async () => {
  const entry = await readRouter();
  const route = section(entry, 'Durable handoff');
  assert.match(route, /_refs\/design\/design-workflow\.md/);
  assert.match(route, /_refs\/shared\/design-handoff\.md/);
  assert.match(route, /approved spec and plan/i);
  assert.match(route, /explicit user approval/i);
  const workflow = await readFile(new URL('../../_refs/design/design-workflow.md', import.meta.url), 'utf8');
  for (const detail of ['runtime-protocols.md', 'project-context.md', 'frontend-architecture.md', 'mobile-design.md', 'artifact-lifecycle.md',
    'resolveDesignHandoffTarget', 'buildDesignArtifactContext', 'Implementation Component Map', 'Data and Interaction Map']) {
    assert.ok(workflow.includes(detail), detail);
  }
  const target = resolveDesignHandoffTarget({
    experience_scope: 'module', feature: 'orders', execution_host_repository_id: 'github.com/example/portal',
    module: { id: 'orders', repository_id: 'github.com/example/orders', available: true, writable: false },
    portal: { repository_id: 'github.com/example/portal' },
  });
  assert.equal(target.status, 'blocked');
  assert.equal(target.ledger_relative_path, null);
});

test('legacy fallback reads do not migrate data and explicit migration stays within its feature', async () => {
  const route = section(await readRouter(), 'Legacy compatibility');
  assert.match(route, /read-only/i);
  assert.match(route, /explicit/i);
  const files = new Map([['design/specs/orders.md', 'original'], ['design/specs/users.md', 'unrelated']]);
  const before = structuredClone(files);
  const read = resolveDesignArtifactSources({ files, feature: 'orders' });
  assert.deepEqual(read.legacy_fallback_paths, ['design/specs/orders.md']);
  assert.deepEqual(files, before);
  const plan = planDesignArtifactMigration({ files, feature: 'orders' });
  assert.equal(plan.status, 'migration-required');
  assert.doesNotMatch(JSON.stringify(plan.migrations), /users/);
  assert.deepEqual(files, before);
});

test('open visual decisions have an opt-in surface and final material limitations have a partial path', async () => {
  const entry = await readRouter();
  assert.match(entry, /visual-offer-policy\.md/);
  const contract = await readFile(new URL('../../_refs/shared/design-handoff.md', import.meta.url), 'utf8');
  assert.match(contract, /viewport/i);
  assert.match(contract, /partial/i);
  assert.match(contract, /unverified/i);
  assert.match(contract, /browser opening|open a browser/i);
});
