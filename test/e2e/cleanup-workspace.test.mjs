import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { access, mkdir, mkdtemp, readFile, realpath, rm, symlink, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { runCleanupCli } from '../../_refs/cleanup/cli.mjs';
import { CLEANUP_POSIX_FENCE, cleanupFingerprint } from '../../_refs/cleanup/cleanup-contract.mjs';
import { inspectCleanupPosixCapabilities } from '../../_refs/cleanup/posix-file-operation.mjs';

const python = process.env.SDCOREJS_CLEANUP_PYTHON;
const options = { skip: !python && 'Select SDCOREJS_CLEANUP_PYTHON to run the storage fixtures.' };
const exec = promisify(execFile);
const cutoff = '2026-11-19';
const old = new Date('2026-10-29T10:00:00Z');
const cutoffArgs = ['--as-of', cutoff, '--time-zone', 'Asia/Ho_Chi_Minh'];
const first = '2026-10-29-a/cache';
const second = '2026-10-28-b/cache';

async function fixture(t, parent = tmpdir()) {
  const home = await realpath(await mkdtemp(path.join(parent, 'cleanup-workspace-')));
  t.after(() => rm(home, { recursive: true, force: true }));
  const root = path.join(home, 'collection');
  await mkdir(root);
  const put = async (relative, contents = 'fixture', mtime = old) => {
    const absolute = path.join(root, relative);
    await mkdir(path.dirname(absolute), { recursive: true });
    await writeFile(absolute, contents);
    await utimes(absolute, mtime, mtime);
  };
  const invoke = async (mode, input) => {
    const file = path.join(home, mode + '.json');
    await writeFile(file, JSON.stringify({ python, ...input }));
    return runCleanupCli([mode, '--root', root, '--input', file]);
  };
  const audit = (...args) => runCleanupCli(['storage-audit', '--root', root, '--python', python, ...cutoffArgs, ...args]);
  return { home, root, put, invoke, audit };
}

const proof = { owner: 'fixture producer', producer_status: 'finished', needed_for_evidence: false,
  reproducible: true, evidence: ['Fixture generator and inputs retained. Closed scoped producer.'] };

test('age cutoffs use calendar dates, report mixed content, and sum only disjoint rows', options, async t => {
  const f = await fixture(t);
  for (const day of ['11-09', '11-08', '10-30', '10-29']) {
    await f.put(`2026-${day}-workspace/cache/output.txt`, '12345');
  }
  await f.put('2026-10-29-workspace/delivery/cut.mp4', '123456789', new Date('2026-11-09T18:00:00Z'));
  await f.put('loose.txt', 'root');
  const csv = path.join(f.home, 'inventory.csv');
  const report = await f.audit('--csv', csv);
  const view = report.workspace_inventory;
  assert.equal(view.as_of, cutoff);
  assert.equal(view.time_zone, 'Asia/Ho_Chi_Minh');
  assert.deepEqual(view.age_groups.map(row => row.files), [1, 2, 2, 1]);
  assert.equal(report.logical_bytes, 33);
  assert.equal(view.age_groups.reduce((sum, row) => sum + row.logical_bytes, 0), 33);
  const ws = view.workspaces.find(row => row.name === '2026-10-29-workspace');
  assert.equal(ws.age_days, 21);
  assert.equal(ws.age_basis, 'workspace-date-label');
  assert.equal(ws.recent_activity, true);
  assert.equal(ws.latest_write_known, true);
  assert.equal(ws.reclaimable_bytes, null);
  assert.ok(ws.contents.some(item => item.kind === 'handoff-output' && item.logical_bytes === 9));
  assert.ok(ws.contents.some(item => item.kind === 'build-test-cache' && item.logical_bytes === 5));
  assert.deepEqual(ws.largest_subdirectories.map(({ name, logical_bytes }) => [name, logical_bytes]), [['delivery', 9], ['cache', 5]]);
  assert.equal(view.details.find(row => row.path === path.join(ws.path, 'cache')).logical_bytes, 5);
  assert.match(await readFile(csv, 'utf8'), /keep_signals.*description/u);
});

test('an ordinary workspace reports measured log content', options, async t => {
  const f = await fixture(t);
  await f.put('2026-10-29-experiment/runner.log', 'test output');
  const [workspace] = (await f.audit()).workspace_inventory.workspaces;
  assert.ok(workspace.contents.some(item => item.kind === 'logs' && item.logical_bytes === 11));
});

test('partial scan retains the observed latest write without claiming the subtree maximum', options, async t => {
  const f = await fixture(t);
  await f.put(first + '/output.txt');
  await f.put(first + '/seen.txt');
  const report = await f.audit('--exclude', path.join(f.root, first, 'output.txt'));
  const row = report.workspace_inventory.workspaces[0];
  assert.equal(row.coverage, 'partial');
  assert.equal(row.latest_write_known, false);
  assert.equal(row.latest_write_observed, old.toISOString());
  const plan = await f.invoke('workspace-plan', { inventory: report, age_group: 'over-20', selections: [{ path: first, evidence: { [first + '/output.txt']: proof } }] });
  assert.equal(plan.units.length, 0);
  assert.match(JSON.stringify(plan.held), /partial/u);
});

test('git local changes and mixed delivery data hold a wide selection but allow a separately evidenced cache', options, async t => {
  const f = await fixture(t);
  await f.put(first + '/log.txt');
  await f.put('2026-10-29-a/delivery/cut.mp4', 'video');
  await f.put('2026-10-27-repo/code.txt');
  const repo = path.join(f.root, '2026-10-27-repo');
  for (const args of [['init'], ['add', '.'], ['-c', 'user.name=Fixture', '-c', 'user.email=test@example.invalid', 'commit', '-m', 'fixture']]) {
    await exec('git', args, { cwd: repo });
  }
  await f.put('2026-10-27-repo/code.txt', 'local uncommitted changes');
  const inventory = await f.audit();
  const view = inventory.workspace_inventory;
  assert.ok(view.workspaces.find(row => row.path === repo).keep_signals.includes('dirty-or-untracked'));
  const review = await f.invoke('workspace-plan', { inventory, age_group: 'over-20' });
  assert.equal(review.candidates.length, 2);
  assert.deepEqual(review.units, []);
  await assert.rejects(f.invoke('workspace-plan', { inventory, age_group: 'over-20', selections: [
    { path: '2026-10-29-a', evidence: {} }, { path: first, evidence: {} },
  ] }), /OVERLAPPING_BATCH_SCOPES/u);
  const plan = await f.invoke('workspace-plan', { inventory, age_group: 'over-20', selections: [
    { path: '2026-10-29-a', evidence: { [first + '/log.txt']: proof } },
    { path: '2026-10-27-repo', evidence: {} },
  ] });
  assert.equal(plan.units.length, 0);
  assert.match(JSON.stringify(plan.held), /handoff-output/u);
  assert.match(JSON.stringify(plan.held), /dirty-or-untracked/u);
  const cache = await f.invoke('workspace-plan', { inventory, age_group: 'over-20', selections: [
    { path: first, evidence: { [first + '/log.txt']: proof } },
  ] });
  assert.deepEqual(cache.units[0].plan.actions.map(action => action.path), [first + '/log.txt']);
  assert.equal(cache.mutation_authorized, false);
});

test('inventory cannot account for redirected data and plan keeps that unit', options, async t => {
  const f = await fixture(t);
  const outside = path.join(f.home, 'outside');
  await mkdir(outside);
  await writeFile(path.join(outside, 'external.txt'), 'outside scope');
  await f.put(first + '/output.txt');
  await symlink(outside, path.join(f.root, first, 'outside'), process.platform === 'win32' ? 'junction' : 'dir');
  const inventory = await f.audit();
  assert.equal(inventory.logical_bytes, 7);
  const plan = await f.invoke('workspace-plan', { inventory, age_group: 'over-20',
    selections: [{ path: first, evidence: { [first + '/output.txt']: proof } }] });
  assert.match(JSON.stringify(plan.held), /redirect-not-followed/u);
  assert.deepEqual(plan.units, []);
});

test('a nested cache keeps its recorded content role when re-audited as a delete scope', options, async t => {
  const f = await fixture(t);
  const scope = first + '/webpack';
  const file = scope + '/bundle.js';
  await f.put(file);
  const plan = await f.invoke('workspace-plan', { inventory: await f.audit(), age_group: 'over-20',
    selections: [{ path: scope, evidence: { [file]: proof } }] });
  assert.deepEqual(plan.units[0]?.plan.actions.map(action => action.path), [file], JSON.stringify(plan.held));
});

test('a clean repository can plan ignored cache after engine journals while tracked files stay held', options, async t => {
  const f = await fixture(t);
  const untracked = first + '/generated.txt', tracked = second + '/tracked.txt';
  await f.put('.gitignore', untracked + '\n');
  await f.put(tracked);
  for (const args of [['init'], ['add', '.'], ['-c', 'user.name=Fixture', '-c', 'user.email=test@example.invalid', 'commit', '-m', 'fixture']]) {
    await exec('git', args, { cwd: f.root });
  }
  await f.put(untracked);
  await f.put('.sdcorejs/tmp/cleanup-runtime/transactions/internal/journal.ndjson');
  const plan = await f.invoke('workspace-plan', { inventory: await f.audit(), age_group: 'over-20', selections: [
    { path: first, evidence: { [untracked]: proof } }, { path: second, evidence: { [tracked]: proof } },
  ] });
  assert.deepEqual(plan.units.map(unit => unit.path), [path.join(f.root, first)], JSON.stringify(plan.held));
  assert.match(JSON.stringify(plan.held), /tracked-file/u);
});

test('batch gates exact approval, stale units, producer activity and independent receipts', options, async t => {
  const f = await fixture(t);
  const third = '2026-10-27-c/cache';
  for (const unit of [first, second, third]) await f.put(unit + '/log.txt');
  const inventory = await f.audit();
  const selection = unit => ({ path: unit, evidence: { [unit + '/log.txt']: proof } });
  const result = await f.invoke('workspace-plan', { inventory, age_group: 'over-20', selections: [selection(first), selection(second),
    { path: third, evidence: { [third + '/log.txt']: { ...proof, producer_pid: process.pid } } }] });
  assert.equal(result.units.length, 2);
  assert.match(JSON.stringify(result.held), /active/u);
  await assert.rejects(f.invoke('workspace-apply', { batch: result }), /BATCH_AUTHORITY_REQUIRED/u);
  const approval = { source: 'conversation', decision: 'approve', authority: 'mutation', batch_id: result.batch_id };
  const tampered = structuredClone(result);
  tampered.units[0].path = f.root;
  await assert.rejects(f.invoke('workspace-apply', { batch: tampered, approval }), /BATCH_IDENTITY_CHANGED/u);
  await f.put(first + '/new.txt', 'not approved');
  const receipt = await f.invoke('workspace-apply', { batch: result, approval });
  assert.equal(receipt.items.find(item => item.path === path.join(f.root, first)).status, 'retained');
  assert.match(JSON.stringify(receipt.items), /STALE_PLAN/u);
  assert.ok(receipt.items.some(item => item.path === path.join(f.root, second) && item.receipt));
  assert.ok(receipt.volumes.before?.free > 0);
  assert.ok(receipt.volumes.after?.free > 0);
  await access(path.join(f.root, first, 'new.txt'));
  await access(path.join(f.root, first, 'log.txt'));
  await access(path.join(f.root, third, 'log.txt'));
});

async function partialDeleteFixture(t, { adapter = false, quarantine = false } = {}) {
  const f = await fixture(t, process.env.SDCOREJS_CLEANUP_POSIX_FIXTURE_ROOT || tmpdir());
  const task = { id: 'workspace-fixture', status: 'completed', durable_finalized: true };
  let posix_boundary, maintenance;
  if (process.platform !== 'win32') {
    const caps = adapter ? { supported: true,
      python: { executable: python, version: '3.13.0', sha256: 'a'.repeat(64) }, helper_sha256: 'b'.repeat(64),
      profile: { platform: 'linux', filesystem: 'ext4', primitive: 'renameat2', architecture: 'x64', os_release: 'fixture adapter' },
    } : await inspectCleanupPosixCapabilities({ root: f.root, python });
    if (!caps.supported) return t.skip(`Native sample deletion unavailable: ${caps.errors.map(error => error.code).join(', ')}`);
    maintenance = { root_id: f.root, task_id: task.id, generation: 'fixture-1', source: 'conversation',
      owner: 'fixture-owner', attestation: 'Only this test writes the fixture.',
      participants: [{ id: 'fixture', state: 'quiescent', evidence: 'Awaited writes.', children_quiescent: true, writable_descriptors_closed: true }],
      fence_path: CLEANUP_POSIX_FENCE };
    posix_boundary = { version: 'posix-maintenance-v1', root_id: f.root, python: caps.python, profile: caps.profile, helper_sha256: caps.helper_sha256, maintenance };
  }
  for (const unit of [first, second]) await f.put(unit + '/log.txt');
  const batch = await f.invoke('workspace-plan', { inventory: await f.audit(), age_group: 'over-20', task, posix_boundary,
    selections: [first, second].map(unit => ({ path: unit, action: quarantine ? 'quarantine' : 'delete', evidence: { [unit + '/log.txt']: proof } })) });
  assert.equal(batch.units.length, 2);
  await f.put(first + '/late.txt', 'hold the entire changed unit');
  const input = { batch, maintenance,
    approval: { source: 'conversation', decision: 'approve', authority: 'mutation', batch_id: batch.batch_id } };
  let receipt;
  if (adapter) {
    const request = path.join(f.home, 'workspace-apply-fixture.json');
    await writeFile(request, JSON.stringify(input));
    const script = fileURLToPath(new URL('./fixtures/cleanup-workspace-native-adapter.mjs', import.meta.url));
    const { stdout } = await exec(process.execPath, ['--experimental-test-module-mocks', script, f.root, request, ...(quarantine ? ['preserve-both'] : [])]);
    receipt = JSON.parse(stdout);
  } else {
    receipt = await f.invoke('workspace-apply', input);
  }
  assert.equal(receipt.status, 'partial');
  if (quarantine) {
    const scoped = receipt.items[1].receipt;
    if (adapter) {
      assert.equal(receipt.items[1].status, 'partial');
      assert.deepEqual(receipt.removed_paths, []);
      assert.deepEqual(receipt.quarantined_paths, []);
      assert.equal(receipt.allocation_bytes_removed, 0);
      assert.equal(receipt.logical_bytes_removed, 0);
      assert.equal(scoped.actions[0].recovery_copy, true);
      for (const file of [receipt.items[1].files[0].recovery_path, path.join(f.root, second, 'log.txt')]) {
        assert.equal(await readFile(file, 'utf8'), 'fixture');
      }
      return;
    }
    assert.equal(receipt.items[1].status, 'quarantined');
    assert.deepEqual(receipt.removed_paths, []);
    assert.equal(receipt.logical_bytes_removed, 0);
    assert.equal(receipt.allocation_bytes_removed, 0);
    assert.deepEqual(receipt.quarantined_paths, [path.join(f.root, second, 'log.txt')]);
    const { approveCleanupRestore } = await import('../../_refs/cleanup/cleanup-contract.mjs');
    const { restoreCleanup } = await import('../../_refs/cleanup/cleanup-engine.mjs');
    await assert.rejects(restoreCleanup({ root: f.root, receipt: scoped, maintenance, approval: input.approval }),
      /RESTORE_AUTHORITY_REQUIRED/u);
    const approval = approveCleanupRestore(scoped, { source: 'conversation', decision: 'approve', authority: 'restore' });
    const restored = await restoreCleanup({ root: f.root, receipt: scoped, approval, maintenance });
    assert.equal(restored.status, 'restored', JSON.stringify(restored.errors));
    for (const unit of [first, second]) assert.equal(await readFile(path.join(f.root, unit, 'log.txt'), 'utf8'), 'fixture');
    await access(path.join(f.root, first, 'late.txt'));
    return;
  }
  assert.equal(receipt.logical_bytes_removed, 7);
  assert.deepEqual(receipt.removed_paths, [path.join(f.root, second, 'log.txt')]);
  await assert.rejects(access(path.join(f.root, second, 'log.txt')), { code: 'ENOENT' });
  await access(path.join(f.root, first, 'late.txt'));
  await access(path.join(f.root, first, 'log.txt'));
  assert.equal(cleanupFingerprint(Object.fromEntries(Object.entries(batch).filter(([key]) => key !== 'batch_id'))), batch.batch_id);
}

test('a verified recovery copy with a retained source is a partial batch with zero reclaim', options,
  t => partialDeleteFixture(t, { adapter: true, quarantine: true }));
test('native quarantine preserves the stale unit and requires independent restore approval', options,
  t => partialDeleteFixture(t, { quarantine: true }));
test('native sample batch deletes only unchanged approved files and reports partial success', options, partialDeleteFixture);
test('fixture adapter removes the unchanged file through the batch and engine, accounting for the stale unit', options,
  t => partialDeleteFixture(t, { adapter: true }));

test('file write buckets use the local calendar independently of directory age, including DST', options, async t => {
  const f = await fixture(t);
  const csv = path.join(f.home, 'age.csv');
  for (const [i, utc] of ['2026-03-09T04:00:00Z', '2026-03-09T03:59:59Z', '2026-02-27T04:59:59Z',
    '2026-03-20T04:00:00Z'].entries()) await f.put('2025-01-01-old/cache/' + i, 'x'.repeat(i + 1), new Date(utc));
  const report = await runCleanupCli(['storage-audit', '--root', f.root, '--python', python, '--as-of',
    '2026-03-20T03:59:59Z', '--time-zone', 'America/New_York', '--csv', csv]);
  const view = report.workspace_inventory;
  assert.equal(view.as_of, '2026-03-19');
  assert.equal(view.age_groups[2].logical_bytes, 10);
  assert.deepEqual(view.file_age_groups.map(row => [row.age_group, row.files, row.logical_bytes]),
    [['0-10', 1, 1], ['11-20', 1, 2], ['over-20', 1, 3], ['unknown', 1, 4]]);
  assert.equal(view.age_groups[2].largest_workspaces[0].logical_bytes, 10);
  assert.equal((await readFile(csv, 'utf8')).match(/^"file-write",/gmu).length, 4);
  assert.equal(view.workspaces[0].recent_activity, true);
  for (const bad of ['2026-02-30T01:00:00Z', '2026-03-19T01:00:00', '2026-03-19T24:01:00Z']) {
    await assert.rejects(runCleanupCli(['storage-audit', '--root', f.root, '--python', python, '--as-of', bad,
      '--time-zone', 'UTC']), /EXPLICIT_VALID_CUTOFF_REQUIRED/u);
  }
});

test('a single project can report nested manifests, direct files and partial coverage without double counting', options, async t => {
  const f = await fixture(t);
  const project = '2026-10-25-app';
  await f.put(project + '/package.json', '{}');
  await f.put(project + '/packages/tool/pyproject.toml', 'package');
  await f.put(project + '/cache/skip/x');
  const root = path.join(f.root, project);
  const report = await runCleanupCli(['storage-audit', '--root', root, '--python', python, ...cutoffArgs,
    '--layout', 'project', '--exclude', path.join(root, 'cache/skip')]);
  const view = report.workspace_inventory;
  assert.deepEqual(view.workspaces.map(row => [row.age_group, row.logical_bytes]), [['over-20', 9]]);
  assert.deepEqual(view.root.projects.map(project => project.name), ['2026-10-25-app', 'tool']);
  assert.equal(view.root.largest_entries.find(item => item.name === 'package.json').logical_bytes, 2);
  assert.equal(view.details.find(row => row.name === 'tool').age_days, 25);
  assert.equal(view.file_age_groups[2].coverage, 'partial');
  assert.equal(view.file_age_groups[2].logical_bytes, 9);
  assert.equal(view.root.latest_write_known, false);
});

test('protected session, durable and recovery ancestors survive a narrower audit root', options, async t => {
  const f = await fixture(t);
  for (const scope of ['.sdcorejs/tasks/sessions', 'nested/.sdcorejs/sessions', 'dist/recovery', 'backup',
    'evidence', '.sdcorejs/specs', '.aws', 'public', 'reference-screenshots']) {
    const dir = scope + '/inner';
    await f.put(dir + '/' + first + '/log.txt');
    const root = path.join(f.root, dir);
    const inventory = await runCleanupCli(['storage-audit', '--root', root, '--python', python, ...cutoffArgs]);
    const { planWorkspaceBatch } = await import('../../_refs/cleanup/workspace-batch.mjs');
    const batch = await planWorkspaceBatch({ root, python, inventory, age_group: 'over-20',
      selections: [{ path: first, evidence: { [first + '/log.txt']: proof } }] });
    assert.equal(batch.units.length, 0, scope);
    assert.match(JSON.stringify(batch.held), /evidence|recovery/u, scope);
  }
});

test('a batch binds quarantine separately from deletion and verifies live ownership', options, async t => {
  const f = await fixture(t);
  const file = first + '/log.txt';
  await f.put(file);
  const inventory = await f.audit();
  const select = action => f.invoke('workspace-plan', { inventory, age_group: 'over-20',
    selections: [{ path: first, action, evidence: { [file]: proof } }] });
  const batch = await select('quarantine');
  assert.equal(batch.units[0].operation, 'quarantine');
  assert.equal(batch.units[0].estimated_reclaimable_bytes, 0);
  assert.equal(batch.units[0].plan.actions[0].action, 'quarantine');
  await assert.rejects(select('move'), /INVALID_WORKSPACE_SELECTION/u);
  const { applyWorkspaceBatch } = await import('../../_refs/cleanup/workspace-batch.mjs');
  const receipt = await applyWorkspaceBatch({ root: f.root, batch, approval: {
    source: 'conversation', decision: 'approve', authority: 'mutation', batch_id: batch.batch_id },
    observe: async () => ({ task: null, evidence: { [file]: { ...proof, active: true } } }) });
  assert.match(JSON.stringify(receipt.items[0].errors), /active-producer/u);
  assert.equal(receipt.logical_bytes_removed, 0);
  assert.equal(await readFile(path.join(f.root, file), 'utf8'), 'fixture');
});

test('a Git observation leaves a stale index byte-identical', options, async t => {
  const f = await fixture(t);
  const file = first + '/tracked.txt';
  await f.put(file);
  for (const args of [['init'], ['add', '.'], ['-c', 'user.name=Fixture', '-c', 'user.email=test@example.invalid', 'commit', '-m', 'fixture']]) {
    await exec('git', args, { cwd: f.root });
  }
  const index = path.join(f.root, '.git/index');
  const before = await readFile(index);
  await utimes(path.join(f.root, file), new Date(), new Date());
  const { scanCleanup } = await import('../../_refs/cleanup/cleanup-engine.mjs');
  await scanCleanup({ root: f.root, scope: [first], evidence: {} });
  assert.deepEqual(await readFile(index), before);
});

test('loose file rankings mask private names and preserve the finest supported time boundary', options, async t => {
  const f = await fixture(t);
  const csv = path.join(f.home, 'root.csv');
  await f.put('.env.local', 'synthetic');
  const name = 'nanoseconds.txt';
  await f.put(name, 'x');
  const midnight = BigInt(Date.parse('2026-11-08T17:00:00Z')) * 1000000n;
  const { stdout } = await exec(python, ['-I', '-S', '-B', '-c',
    'import os,sys; n=int(sys.argv[2]); os.utime(sys.argv[1], ns=(n,n)); print(os.stat(sys.argv[1]).st_mtime_ns)',
    path.join(f.root, name), String(midnight - 1n)]);
  const view = (await f.audit('--csv', csv)).workspace_inventory;
  assert.equal(view.file_age_groups[BigInt(stdout) < midnight ? 1 : 0].files, 1);
  assert.deepEqual(view.workspaces[0].largest_entries.map(file => file.name), ['(sensitive entry)', name]);
  assert.doesNotMatch(JSON.stringify(view) + await readFile(csv, 'utf8'), /\.env\.local/u);
});

test('the largest direct directory is visible below the detail cutoff without widening selections', options, async t => {
  const f = await fixture(t);
  const parent = first + '/inner';
  await f.put(parent + '/small.txt', 'a');
  await f.put(parent + '/exports/larger.txt', 'larger');
  const view = (await f.audit()).workspace_inventory;
  const row = view.details.find(row => row.name === 'inner');
  assert.equal(row.largest_entries[0].name, 'exports');
  assert.equal(row.largest_subdirectories[0].logical_bytes, 6);
  assert.equal(view.details.some(row => row.name === 'exports'), false);
});
