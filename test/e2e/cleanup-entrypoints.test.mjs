import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, realpath, rm, symlink, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { auditResources } from '../../_refs/cleanup/resource-audit.mjs';

const refs = fileURLToPath(new URL('../../_refs', import.meta.url));
const win = process.platform === 'win32';
const link = win ? 'junction' : 'dir';
const target = 'refs/heads/develop';
const node = (...args) => spawnSync(process.execPath, args, { encoding: 'utf8', timeout: 30000 });
const audit = root => auditResources({ root, target_ref: target });

async function fixture(t) {
  const dir = await realpath(await mkdtemp(path.join(tmpdir(), 'cleanup Ω ')));
  t.after(() => rm(dir, { recursive: true }));
  const root = path.join(dir, 'project');
  await mkdir(root);
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8',
    env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: path.join(dir, 'empty.config') },
    stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git('init', '-b', 'develop');
  git('config', 'user.name', 'Fixture');
  git('config', 'user.email', 'fixture@example.invalid');
  git('commit', '--allow-empty', '-m', 'base');
  const alias = path.join(dir, 'installed refs');
  await symlink(refs, alias, link);
  return { root, dir, alias, git };
}

test('physical and linked CLI entries return the same JSON and diagnose bad arguments', async t => {
  const { root, alias } = await fixture(t);
  let expected;
  for (const base of [refs, alias]) {
    const cli = path.join(base, 'cleanup', 'cli.mjs');
    const result = node(cli, 'resource-audit', '--root', root, '--target', target);
    assert.equal(result.status, 0, result.stderr);
    assert.ok(result.stdout.trim(), 'direct execution must not be silent');
    const report = JSON.parse(result.stdout);
    assert.equal(report.kind, 'resource-audit');
    assert.equal(report.mutation_authorized, false);
    expected ??= report;
    assert.deepEqual(report, expected);
    assert.equal(result.stderr, '');
    const invalid = node(cli, 'resource-audit', '--root', root, '--root', root);
    assert.equal(invalid.status, 1);
    assert.match(invalid.stderr, /INVALID_ARGUMENTS/u);
  }
});

test('linked entry points execute while imports stay inert, including a matching argv[1]', async t => {
  const { alias } = await fixture(t);
  for (const module of ['cleanup/cli', 'shared/approved-artifact', 'shared/artifact-lifecycle',
    'shared/git-secret-screening', 'shared/project-context', 'design/uiux/select-references',
    'angular/core-docs-fetch', 'ai-agent/validate-agent-contract',
    'nestjs/generator/generate-project', 'adlc/visual-companion/cli']) {
    const cli = path.join(alias, module + '.mjs');
    const args = module.startsWith('angular/') ? ['--installed-api'] : ['--invalid'];
    const direct = node(cli, ...args);
    assert.ok(direct.status !== null && (direct.stdout.trim() || direct.stderr.trim()), module);
    const imported = node('--input-type=module', '-e', 'await import(process.argv[2])',
      path.join(refs, module + '.mjs'), pathToFileURL(cli).href);
    assert.deepEqual([imported.status, imported.stdout, imported.stderr], [0, '', ''], module);
  }
});

test('Git root and registered worktrees keep native identities, including unmerged branches', async t => {
  const { root, dir, git } = await fixture(t);
  const tree = path.join(dir, 'other tree');
  git('worktree', 'add', '-b', 'task', tree);
  git('-C', tree, 'commit', '--allow-empty', '-m', 'unmerged');
  for (const spelling of [root, root + path.sep, git('rev-parse', '--show-toplevel'),
    ...(win ? [root[0].toLowerCase() + root.slice(1).replaceAll('\\', '/')] : [])]) {
    const report = await audit(spelling);
    assert.equal(report.repository.root, root);
    assert.equal(report.repository.common_dir, path.join(root, '.git'));
    assert.equal(report.findings.find(f => f.identity === tree).merge, 'unmerged');
  }
  const linked = await audit(tree);
  assert.equal(linked.repository.common_dir, path.join(root, '.git'));
  assert.ok(linked.findings.find(f => f.identity === tree).reasons.includes('current-worktree'));
  assert.ok(linked.findings.find(f => f.identity === root).reasons.includes('primary-worktree'));
});

test('clean tracked timestamps match Git and same-size edits after the index remain held', async t => {
  const { root, dir, git } = await fixture(t);
  const tree = path.join(dir, 'timestamps');
  git('worktree', 'add', '-b', 'tracked', tree);
  const file = path.join(tree, 'data');
  const old = new Date('2024-01-01T00:00:00Z');
  await writeFile(file, 'aaaa');
  // Ensure creation and the final metadata change land on distinct ticks.
  await new Promise(resolve => setTimeout(resolve, 50));
  await utimes(file, old, old);
  git('-C', tree, 'add', 'data');
  git('-C', tree, 'commit', '-m', 'tracked file');
  git('merge', '--ff-only', 'tracked');
  const inspect = async () => (await audit(root)).findings.find(item => item.identity === tree);
  assert.equal((await inspect()).status, 'review');
  await writeFile(file, 'bbbb');
  await utimes(file, old, old);
  assert.ok((await inspect()).reasons.includes('dirty-or-untracked'));
});

test('reject subdirectories, aliases, traversal, foreign Git pointers and invalid target refs', async t => {
  const { dir, root, git } = await fixture(t);
  const child = path.join(root, 'child'), redirect = path.join(dir, 'redirect');
  await mkdir(child);
  await symlink(root, redirect, link);
  const fake = path.join(dir, 'fake');
  await mkdir(fake);
  await writeFile(path.join(fake, '.git'), 'gitdir: ' + path.join(root, '.git') + '\n');
  const copy = path.join(dir, 'copy');
  git('worktree', 'add', '-b', 'side', copy);
  const clone = path.join(dir, 'copied pointer');
  await mkdir(clone);
  await writeFile(path.join(clone, '.git'), await readFile(path.join(copy, '.git')));
  for (const invalid of [child, dir, redirect, fake, clone, child + path.sep + '..',
    ...(win ? ['\\\\invalid\\share\\root', '\\\\?\\' + root] : [])]) {
    await assert.rejects(audit(invalid), undefined, invalid);
  }
  for (const target_ref of ['HEAD', target + '^', 'refs/heads/absent', target + '..x', 'a'.repeat(40)]) {
    await assert.rejects(auditResources({ root, target_ref }));
  }
  git('branch', 'refs/heads/absent');
  git('symbolic-ref', 'refs/heads/alias', target);
  for (const target_ref of ['refs/heads/absent', 'refs/heads/alias', 'refs/heads/DeVeLoP']) {
    await assert.rejects(auditResources({ root, target_ref }));
  }
});

test('junction or symlink storage under a registered worktree stays outside the scan', async t => {
  const { root, dir } = await fixture(t);
  const outside = path.join(dir, 'outside');
  await mkdir(outside);
  await writeFile(path.join(outside, 'keep'), 'separate');
  await symlink(outside, path.join(root, 'node_modules'), link);
  const report = await auditResources({ root, target_ref: target, measure: true });
  assert.equal(report.coverage, 'partial');
  assert.equal(report.findings[0].storage[0].logical_bytes, 0);
  assert.equal(await readFile(path.join(outside, 'keep'), 'utf8'), 'separate');
});
