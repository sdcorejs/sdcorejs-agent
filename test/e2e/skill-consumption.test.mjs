import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { relative, sep } from 'node:path';
import { resolveAction } from '../../_refs/harness/runtime-policy.mjs';
import { dispatchPrompt, loadSkillPack } from './support/skill-pack-runner.mjs';

const root = new URL('../../', import.meta.url);
const read = path => readFile(new URL(path, root), 'utf8');
const digest = text => 'sha256:' + createHash('sha256').update(text).digest('hex');
const pack = await loadSkillPack(root);
const manifest = JSON.parse(await read('codex/sdcorejs-harness.json'));
const contractSource = await read(manifest.source_path);
const contract = JSON.parse(contractSource);
const ids = ['sdcorejs-review', 'sdcorejs-ship'];
const reference = '_refs/shared/review-code.md';
const files = Object.fromEntries(await Promise.all([...ids.map(id => manifest.skills[id].source_path), reference]
  .map(async path => [path, await read(path)])));

// Simulated host pins are external to the downloaded files. The adapter manifest
// hashes the capability contract, not the bodies of the selected skill or refs.
function pin(revision, files) {
  return { revision, ids: [...ids], hashes: Object.fromEntries(
    Object.entries(files).map(([path, text]) => [path, digest(text)])) };
}

const selected = pin('fixture-v2', files);
const bundle = { revision: selected.revision, ids: [...ids], files };

function consume(expected, supplied, capability) {
  if (expected.revision !== supplied.revision) return { blocked: 'revision' };
  if (expected.ids.some((id, index) => supplied.ids[index] !== id) || expected.ids.length !== supplied.ids.length) {
    return { blocked: 'skill order' };
  }
  for (const [path, hash] of Object.entries(expected.hashes)) {
    if (!Object.hasOwn(supplied.files, path) || digest(supplied.files[path]) !== hash) return { blocked: path };
  }
  const action = resolveAction({
    contract, adapter: manifest.adapter, skill: supplied.ids[0], action: 'artifact.write',
    runtimeCapabilities: { artifact_write: capability },
  });
  // An available action is never user authorization. This fixture performs no write.
  return { metadata: { revision: expected.revision, ids: [...supplied.ids] }, action };
}

test('a pinned consumer resolves the real route, actions and selected reference', () => {
  const skill = dispatchPrompt(pack, 'Review code consistency, naming and pagination');
  assert.equal(skill.name, ids[0]);
  assert.equal(manifest.skills[skill.name].source_path, relative(pack.root, skill.path).split(sep).join('/'));
  assert.equal(digest(contractSource), manifest.source_hash);
  assert.ok(files[manifest.skills[skill.name].source_path].includes(reference));
  assert.ok(files[reference].trim());
  for (const id of ids) {
    const entry = manifest.skills[id];
    assert.ok(files[entry.source_path].includes('name: ' + id));
    assert.ok(entry.required_actions.includes('artifact.write'));
    for (const name of entry.required_actions) assert.ok(manifest.actions[name], name);
  }
  assert.equal(consume(selected, bundle, 'supported').action.mode, 'native');
});

test('a missing reference, content drift, wrong revision or reordered IDs block the dependent action', () => {
  const missing = { ...files };
  delete missing[reference];
  const source = manifest.skills[ids[0]].source_path;
  for (const [change, blocked] of [
    [{ revision: 'fixture-v1' }, 'revision'],
    [{ ids: ids.toReversed() }, 'skill order'],
    [{ files: missing }, reference],
    [{ files: { ...files, [source]: files[source] + ' changed' } }, source],
    [{ files: { ...files, [reference]: 'different' } }, reference],
  ]) assert.deepEqual(consume(selected, { ...bundle, ...change }, 'supported'), { blocked });
});

test('unknown or unavailable host capabilities yield a portable fallback without native tools', () => {
  for (const state of ['unknown', 'unsupported']) {
    const { action } = consume(selected, bundle, state);
    assert.equal(action.mode, 'fallback');
    assert.deepEqual(action.native, []);
    assert.equal(action.reason, 'capability ' + state);
    assert.ok(action.fallback);
  }
});

test('rollback restores the previous bytes and preserves historical metadata and the first skill', () => {
  const previousFiles = { ...files, [reference]: '# Earlier review fixture' };
  const previous = pin('fixture-v1', previousFiles);
  const earlier = { ...bundle, revision: previous.revision, files: previousFiles };
  const first = consume(previous, earlier, 'supported').metadata;
  const history = structuredClone(first);
  const upgraded = consume(selected, bundle, 'supported').metadata;
  assert.equal(upgraded.ids[0], first.ids[0]);
  assert.notEqual(upgraded.revision, first.revision);
  assert.deepEqual(consume(previous, { ...earlier, files }, 'supported'), { blocked: reference });
  assert.deepEqual(consume(previous, earlier, 'supported').metadata, history);
  assert.deepEqual(first, history);
});

test('a profile edit starts at unresolved scope and advances when the user confirms the requirement', () => {
  const route = prompt => dispatchPrompt(pack, prompt)?.name;
  const steps = [
    'Improve how names appear. The affected users and scope are unclear.',
    'Write a specification for the confirmed profile name change.',
    'Create the implementation plan for the approved spec.',
    'Execute the approved plan.',
    'Run unit tests for the profile name.',
    'Review the profile name change.',
  ];
  assert.deepEqual(steps.map(route), ['sdcorejs-brainstorming', 'sdcorejs-spec', 'sdcorejs-plan',
    'sdcorejs-execute-plan', 'sdcorejs-test', 'sdcorejs-review']);
});

test('secondary uncertainty preserves the explicit test, documentation or review request', () => {
  for (const [prompt, owner] of [
    ['Run unit tests for the profile change. The UI scope is unclear.', 'sdcorejs-test'],
    ['Document the proposed change. The implementation scope is unclear.', 'sdcorejs-documentation'],
    ['Review the specification for the confirmed profile change.', 'sdcorejs-review'],
    ['Create a UI mockup from the approved specification.', 'sdcorejs-design'],
    ['Create user stories from the approved specification.', 'sdcorejs-product'],
    ['Write a README for the new export specification.', 'sdcorejs-documentation'],
    ['Change the commit message. The scope is unclear.', 'sdcorejs-git'],
    ['Improve the release notes. Scope is unclear.', 'sdcorejs-git'],
  ]) assert.equal(dispatchPrompt(pack, prompt)?.name, owner, prompt);
});
