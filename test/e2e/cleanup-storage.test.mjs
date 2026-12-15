import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { runCleanupCli } from '../../_refs/cleanup/cli.mjs';
import { validateCleanupPlan } from '../../_refs/cleanup/cleanup-contract.mjs';
import { dispatchPrompt, loadSkillPack } from './support/skill-pack-runner.mjs';

const exec = promisify(execFile);
const python = process.env.SDCOREJS_CLEANUP_PYTHON;
const root = fileURLToPath(new URL('../..', import.meta.url));
const native = { skip: !python && 'Select an existing absolute SDCOREJS_CLEANUP_PYTHON; no runtime is installed.' };

async function fixture(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'sdcorejs-storage-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

test('storage inspection routes to cleanup while security review and teardown keep their owners', async () => {
  const pack = await loadSkillPack(new URL('../..', import.meta.url));
  for (const [prompt, expected] of [
    ['Inspect disk space across this machine, including AppData and Docker WSL disks.', 'sdcorejs-cleanup'],
    ['Why is node_modules using so much disk space in Documents?', 'sdcorejs-cleanup'],
    ['Rà soát dung lượng cả máy, npm cache và node_modules trong Codex.', 'sdcorejs-cleanup'],
    ['Ổ đĩa gần đầy; kiểm tra cả máy, Documents và Docker.', 'sdcorejs-cleanup'],
    ['Máy sắp hết chỗ, xem thư mục Documents chiếm bao nhiêu.', 'sdcorejs-cleanup'],
    ['My disk is nearly full; inspect this whole computer including Documents and Docker.', 'sdcorejs-cleanup'],
    ['Check Docker space usage without starting Docker.', 'sdcorejs-cleanup'],
    ['Inspect disk space and node_modules in my code workspaces.', 'sdcorejs-cleanup'],
    ['Inventory workspace storage by project and age, then export CSV.', 'sdcorejs-cleanup'],
    ['Kiểm kê dung lượng theo dự án và tuổi rồi xuất CSV.', 'sdcorejs-cleanup'],
    ['Delete the workspace items older than 20 days.', 'sdcorejs-cleanup'],
    ['Xóa những mục trên 20 ngày.', 'sdcorejs-cleanup'],
    ['Review the security of the workspace storage inventory implementation.', 'sdcorejs-review'],
    ['Audit security of the cleanup workflow files.', 'sdcorejs-review'],
    ['Write cleanup and data teardown for these integration tests.', 'sdcorejs-test'],
    ['Simplify this modified function without changing behavior.', 'sdcorejs-simplify'],
    ['Run tests that inspect node_modules size and assert a partial storage-audit report.', 'sdcorejs-test'],
    ['Audit node_modules performance.', 'sdcorejs-review'],
    ['Debug why node_modules resolution throws an error.', 'sdcorejs-debug'],
    ['Low disk space.', 'sdcorejs-cleanup'],
    ['My disk is full.', 'sdcorejs-cleanup'],
  ]) assert.equal(dispatchPrompt(pack, prompt)?.name, expected, prompt);
  for (const prompt of [
    'Why does node_modules produce MODULE_NOT_FOUND?',
    'Why does my application crash when reading AppData?',
  ]) assert.notEqual(dispatchPrompt(pack, prompt)?.name, 'sdcorejs-cleanup', prompt);
});

test('storage audit publishes its Windows runtime prerequisite and read-only fallback', async () => {
  const source = await readFile(path.join(root, 'skills/shared/workflow/cleanup.md'), 'utf8');
  const description = source.split('required-actions:')[0];
  assert.match(description, /storage.audit.{0,80}CPython.{0,80}(?:every|all) platform/isu);
  const guide = await readFile(path.join(root, '_refs/cleanup/storage-audit.md'), 'utf8');
  assert.match(guide, /Windows.{0,100}CPython|CPython.{0,100}Windows/isu);
  assert.match(guide, /native metadata tools.+missing coverage/isu);
  await assert.rejects(runCleanupCli(['storage-audit', '--root', root]), /ABSOLUTE_PYTHON_REQUIRED/u);
});

test('storage CLI requires an explicitly selected absolute Python runtime', async () => {
  await assert.rejects(runCleanupCli(['storage-audit', '--root', root, '--python', 'python']), /ABSOLUTE_PYTHON_REQUIRED/u);
});

test('cleanup guidance documents prerequisites, examples and limitations without tool preapproval', async () => {
  const card = await readFile(path.join(root, 'codex/skills/sdcorejs-cleanup/SKILL.md'), 'utf8');
  for (const heading of ['Purpose', 'Prerequisites', 'Instructions', 'Examples', 'Limitations']) {
    assert.ok(card.includes('## ' + heading + '\n'), heading);
  }
  assert.match(card, /^  tags: cleanup/mu);
  assert.doesNotMatch(card, /^(allowed-tools|permissions):/mu);
  assert.ok(card.match(/^description: (.+)$/mu)[1].length <= 200);
});

test('isolated read-only evaluation uses the actual helpers and never changes installed permissions', native, async t => {
  const dir = await fixture(t);
  const profile = path.join(root, 'authoring/evals/cleanup/inspection_profile.py');
  const run = (...args) => exec(python, ['-I', '-S', '-B', profile, ...args]);
  const bundle = path.join(dir, 'bundle');
  await run('build', bundle);
  const skill = path.join(bundle, 'skills/sdcorejs-cleanup');
  const readCard = p => readFile(path.join(p, 'SKILL.md'), 'utf8');
  const installed = await readCard(path.join(root, 'codex/skills/sdcorejs-cleanup'));
  const card = await readCard(skill);
  assert.match(card, /^---\npermissions: \[file_read\]\n/u);
  assert.match(card, /inspection driver calls `run_script\(scripts, case\)`/u);
  assert.equal(card.replace('permissions: [file_read]\n', '').replace(/\nIn this evaluation,.+\n/u, ''), installed);
  for (const name of ['inspect_npm.py', 'storage_inventory.py']) {
    const expected = await readFile(path.join(root, '_refs/cleanup', name));
    assert.ok(card.includes('](../_refs/cleanup/' + name + ')'));
    assert.deepEqual(await readFile(path.join(skill, 'scripts', name)), expected);
    assert.deepEqual(await readFile(path.join(bundle, 'skills/_refs/cleanup', name)), expected);
  }
  await assert.rejects(run('build', bundle));
  const receipt = JSON.parse((await run('verify', bundle)).stdout);
  assert.deepEqual(receipt.inspected, ['inspect_npm.py', 'storage_inventory.py']);
  assert.deepEqual(receipt.blocked, ['write', 'network', 'process']);
  await writeFile(path.join(skill, 'SKILL.md'), card.replace('[file_read]', '[file_read, network]'));
  await assert.rejects(run('verify', bundle), /PROFILE_MISMATCH/u);
});

test('storage CLI audits dependencies by metadata without changing protected content', native, async (t) => {
  const dir = await fixture(t);
  const modules = path.join(dir, 'app', 'node_modules');
  await mkdir(modules, { recursive: true });
  const file = path.join(modules, 'unique-private-data');
  await writeFile(file, 'unique bytes');
  const report = await runCleanupCli(['storage-audit', '--root', dir, '--python', python]);
  assert.equal(report.logical_bytes, 12);
  assert.equal(report.dependency_roots.length, 1);
  assert.equal(report.dependency_roots[0].coverage, 'complete');
  assert.equal(report.mutation_authorized, false);
  assert.equal(await readFile(file, 'utf8'), 'unique bytes');
  assert.throws(() => validateCleanupPlan(report), /INVALID_PLAN/u);
});

test('storage budget records incomplete candidates instead of reporting an empty cache', native, async (t) => {
  const dir = await fixture(t);
  const cache = path.join(dir, 'npm-cache');
  await mkdir(cache); await writeFile(path.join(cache, 'payload'), 'not empty');
  const report = await runCleanupCli(['storage-audit', '--root', cache, '--python', python, '--max-seconds', '0.0000001']);
  assert.equal(report.status, 'partial');
  assert.equal(report.candidates[0].coverage, 'partial');
  assert.equal(report.mutation_authorized, false);
});

test('storage authority and output flags cannot feed a mutation plan', native, async (t) => {
  const dir = await fixture(t);
  await assert.rejects(runCleanupCli(['storage-audit', '--root', dir, '--python', python, '--input', path.join(dir, 'authority.json')]), /INVALID_ARGUMENTS/u);
  await assert.rejects(runCleanupCli(['storage-audit', '--root', dir, '--python', python, '--out', path.join(dir, 'report.json')]), /REPORT_OUTSIDE_ANALYSIS_ROOT_REQUIRED/u);
  if (process.platform === 'win32') {
    const code = 'import ctypes,sys; f=ctypes.WinDLL("kernel32",use_last_error=True).GetShortPathNameW; f.argtypes=[ctypes.c_wchar_p,ctypes.c_wchar_p,ctypes.c_ulong]; f.restype=ctypes.c_ulong; b=ctypes.create_unicode_buffer(32768); n=f(sys.argv[1],b,len(b)); print(b.value if n else sys.argv[1])';
    const { stdout } = await exec(python, ['-I', '-S', '-B', '-c', code, dir], { windowsHide: true });
    const alias = stdout.trim();
    if (alias.toLowerCase() !== dir.toLowerCase()) {
      await assert.rejects(runCleanupCli(['storage-audit', '--root', alias, '--python', python, '--out', path.join(dir, 'alias-report.json')]), /REPORT_OUTSIDE_ANALYSIS_ROOT_REQUIRED/u);
    }
  }
});

test('bundled metadata and npm-recovery regression fixtures execute with the selected runtime', native, async () => {
  const { stdout, stderr } = await exec(python, ['-I', '-S', '-B', path.join(root, 'test/e2e/fixtures/cleanup-storage-tools.py')], { windowsHide: true });
  assert.match(stdout + stderr, /OK/u);
});
