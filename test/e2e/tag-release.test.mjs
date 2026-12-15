import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, renameSync, existsSync, writeFileSync, mkdirSync, realpathSync, symlinkSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { parseTag, verifyRelease, buildRelease, findReleasePython, runNpm } from '../../scripts/release.mjs';
import { parse } from 'yaml';

const root = fileURLToPath(new URL('../..', import.meta.url));
// Windows runners can expose TEMP as an 8.3 alias. Create the fixture under
// its physical parent so mirror writes retain the production redirect check.
const temporary = () => mkdtempSync(path.join(realpathSync.native(tmpdir()), 'sdcorejs-release-test-'));
const json = file => JSON.parse(readFileSync(file, 'utf8'));
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

function sourceCheckoutSkip(directory) {
  return existsSync(path.join(directory, '.git')) ? false : 'Requires a source Git checkout with its own .git directory or linked-worktree file.';
}

function commitDocumentationFixture(repo) {
  try {
    git(repo, 'commit', '-m', 'release fixture');
  } catch (cause) {
    throw new Error('Git rejected the documentation fixture commit before tagged ZIP staging. ' + cause.message, { cause });
  }
}

function isolatedCommandPath(directory) {
  // Windows treats Path and PATH as the same key.
  return { ...Object.fromEntries(Object.entries(process.env).filter(([key]) => key.toLowerCase() !== 'path')), PATH: directory };
}

test('release reports its missing Python ZIP capability before packaging', t => {
  const directory = temporary();
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  assert.throws(() => findReleasePython({ cwd: directory, env: isolatedCommandPath(directory) }), /Python 3.*zipfile/iu);
});

test('release uses the Python standard library when the project has its own zipfile module', t => {
  const directory = temporary();
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  writeFileSync(path.join(directory, 'zipfile.py'), '# A project module with no ZIP functionality.\n');
  const python = findReleasePython({ cwd: directory });
  assert.equal(python.run(['-c', 'from zipfile import ZipFile; print(ZipFile.__name__)'], { encoding: 'utf8' }).trim(), 'ZipFile');
});

test('release ZIPs work with only the py -3 launcher on PATH', t => {
  const directory = temporary();
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const env = isolatedCommandPath(directory);
  if (process.platform === 'win32') {
    const launcher = spawnSync('where.exe', ['py.exe'], { encoding: 'utf8' });
    if (launcher.status !== 0) return t.skip('The optional Windows Python launcher is not installed on this host.');
    cpSync(launcher.stdout.trim().split(/\r?\n/u)[0], path.join(directory, 'py.exe'));
  } else {
    env.TEST_PY_EXECUTABLE = findReleasePython().run(['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' }).trim();
    writeFileSync(path.join(directory, 'py'), '#!/bin/sh\n[ "$1" = "-3" ] || exit 3\nshift\nexec "$TEST_PY_EXECUTABLE" "$@"\n', { mode: 0o755 });
  }
  const python = findReleasePython({ cwd: directory, env });
  assert.match(python.version, /^Python 3\./u);
  const archive = path.join(directory, 'portable archive.zip');
  python.run(['-c', 'import sys,zipfile\nwith zipfile.ZipFile(sys.argv[1], "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z: z.writestr("example", b"verified")', archive]);
  assert.equal(python.run(['-c', 'import sys,zipfile; print(zipfile.ZipFile(sys.argv[1]).read("example").decode())', archive], { encoding: 'utf8' }).trim(), 'verified');
});

test('a source archive nested in another checkout is identified before checkout-only release tests run', t => {
  const outer = temporary();
  t.after(() => rmSync(outer, { recursive: true, force: true }));
  git(outer, 'init', '-b', 'fixture');
  const archive = path.join(outer, 'extracted');
  mkdirSync(archive);
  assert.equal(sourceCheckoutSkip(outer), false);
  assert.match(sourceCheckoutSkip(archive), /requires a source Git checkout/iu);
});

test('a refused fixture commit preserves the Git diagnosis before tagged ZIP staging', t => {
  const repo = temporary();
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  git(repo, 'init', '-b', 'fixture');
  git(repo, 'config', 'user.name', 'Release Fixture');
  git(repo, 'config', 'user.email', 'fixture@example.invalid');
  writeFileSync(path.join(repo, 'tracked'), 'fixture');
  git(repo, 'add', 'tracked');
  writeFileSync(path.join(repo, '.git/index.lock'), 'locked in the fixture');
  assert.throws(() => commitDocumentationFixture(repo), error =>
    /before tagged ZIP staging/u.test(error.message) && /index\.lock/u.test(error.cause?.message));
});

test('tag version is exact SemVer; prereleases never use latest', () => {
  assert.deepEqual(parseTag('1.0.0'), { version: '1.0.0', distTag: 'latest', prerelease: false });
  assert.deepEqual(parseTag('1.2.3-rc.1'), { version: '1.2.3-rc.1', distTag: 'next', prerelease: true });
  for (const tag of ['v1.0.0', '01.0.0', '1.0', '1.0.0+build', '1.0.0-01', '1.0.0\n', '1.0.0;echo bad', '--help', '../1.0.0']) {
    assert.throws(() => parseTag(tag), /tag/i, tag);
  }
});

function sourceManifests(repo, version) {
  const metadata = {
    'package.json': { name: 'sdcorejs-agent', private: true, version },
    'plugin/.claude-plugin/plugin.json': { name: 'sdcorejs-agent', version },
    '.claude-plugin/marketplace.json': { plugins: [{ name: 'sdcorejs-agent', source: './plugin/', version }] },
  };
  for (const [file, manifest] of Object.entries(metadata)) {
    mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
    writeFileSync(path.join(repo, file), JSON.stringify(manifest));
  }
}

test('a stable tag matches the versions served by the GitHub marketplace and workspace', t => {
  const repo = temporary();
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  git(repo, 'init', '-b', 'main');
  git(repo, 'config', 'user.name', 'Release Fixture');
  git(repo, 'config', 'user.email', 'fixture@example.invalid');
  const paths = ['package.json', 'plugin/.claude-plugin/plugin.json', '.claude-plugin/marketplace.json'];
  for (const [index, file] of paths.entries()) {
    const tag = `2.0.${index}`;
    sourceManifests(repo, tag);
    const target = path.join(repo, file);
    const manifest = json(target);
    (manifest.plugins?.[0] ?? manifest).version = '0.8.0';
    writeFileSync(target, JSON.stringify(manifest));
    git(repo, 'add', '.'); git(repo, 'commit', '-m', 'fixture');
    git(repo, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
    git(repo, 'tag', tag);
    assert.throws(() => verifyRelease(repo, tag), error => error.message.includes(file) && error.message.includes(tag), file);
  }
  sourceManifests(repo, '2.0.3');
  git(repo, 'add', '.'); git(repo, 'commit', '-m', 'stable');
  git(repo, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
  git(repo, 'tag', '2.0.3');
  git(repo, 'tag', '2.1.0-rc.1');
  assert.equal(verifyRelease(repo, '2.0.3').distTag, 'latest');
  assert.equal(verifyRelease(repo, '2.1.0-rc.1').distTag, 'next');
});

test('release requires the tag at HEAD, clean source, and main ancestry', () => {
  const repo = temporary();
  git(repo, 'init', '-b', 'main');
  git(repo, 'config', 'user.name', 'Release Fixture');
  git(repo, 'config', 'user.email', 'fixture@example.invalid');
  sourceManifests(repo, '1.0.0');
  writeFileSync(path.join(repo, 'source'), 'one');
  git(repo, 'add', '.'); git(repo, 'commit', '-m', 'fixture');
  git(repo, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
  git(repo, 'tag', '-a', '1.0.0', '-m', 'fixture');
  assert.equal(verifyRelease(repo, '1.0.0').sourceCommit, git(repo, 'rev-parse', 'HEAD'));
  writeFileSync(path.join(repo, 'source'), 'dirty');
  assert.throws(() => verifyRelease(repo, '1.0.0'), /clean/i);
  git(repo, 'add', '.'); git(repo, 'commit', '-m', 'unmerged');
  assert.throws(() => verifyRelease(repo, '1.0.0'), /HEAD/i);
  git(repo, 'tag', '1.0.1');
  assert.throws(() => verifyRelease(repo, '1.0.1'), /main/i);
});

test('staging refuses a symlink in the tracked skill inputs before creating output', { skip: process.platform === 'win32' && 'File symlink privileges are not assumed on Windows' }, () => {
  const work = temporary();
  const repo = path.join(work, 'repo'); mkdirSync(repo);
  git(repo, 'init', '-b', 'main');
  git(repo, 'config', 'user.name', 'Release Fixture');
  git(repo, 'config', 'user.email', 'fixture@example.invalid');
  mkdirSync(path.join(repo, 'codex/skills'), { recursive: true });
  writeFileSync(path.join(work, 'private.md'), 'do not distribute');
  symlinkSync(path.join(work, 'private.md'), path.join(repo, 'codex/skills/leak.md'));
  git(repo, 'add', '.'); git(repo, 'commit', '-m', 'fixture');
  const out = path.join(work, 'output');
  assert.throws(() => buildRelease({ root: repo, tag: '1.0.0', out, preview: true }), /symlink/i);
  assert.equal(existsSync(out), false);
});

test('real archives carry tag versions, all public skills and refs, without authoring or install hooks', { skip: sourceCheckoutSkip(root) }, t => {
  const work = temporary();
  t.after(() => rmSync(work, { recursive: true, force: true }));
  const before = readFileSync(path.join(root, 'package.json'));
  const result = buildRelease({ root, tag: '1.0.0', out: path.join(work, 'first'), preview: true });
  const second = buildRelease({ root, tag: '1.0.0', out: path.join(work, 'second'), preview: true });
  assert.equal(result.version, '1.0.0');
  assert.equal(result.preview, true);
  assert.equal(result.skillCount, 25);
  assert.deepEqual(result.artifacts, second.artifacts, 'reproducible bytes');
  const extracted = path.join(work, 'installed'); mkdirSync(extracted);
  execFileSync('tar', ['-xzf', path.join(work, 'first', 'sdcorejs-agent-1.0.0.tgz'), '-C', extracted]);
  const pkgRoot = path.join(extracted, 'package');
  const pkg = json(path.join(pkgRoot, 'package.json'));
  assert.equal(pkg.name, 'sdcorejs-agent');
  assert.equal(pkg.version, '1.0.0');
  assert.deepEqual(pkg.publishConfig, { access: 'public' });
  assert.equal(pkg.private, undefined);
  assert.equal(pkg.scripts, undefined);
  assert.deepEqual(pkg.bin, { 'sdcorejs-agent': './bin/skills.mjs' });
  assert.equal(pkg.dependencies, undefined);
  assert.equal(json(path.join(pkgRoot, 'plugin.json')).version, '1.0.0');
  assert.equal(json(path.join(pkgRoot, 'plugin.json')).name, 'sdcorejs-agent');
  assert.ok(existsSync(path.join(pkgRoot, 'skills/sdcorejs-design/SKILL.md')));
  assert.ok(existsSync(path.join(pkgRoot, 'skills/_refs/design/visual-library/select-patterns.mjs')));
  const command = path.join(pkgRoot, 'bin/skills.mjs');
  const noProof = spawnSync(process.execPath, [command, 'verify-ui'], {
    input: JSON.stringify({ current: { changed_paths: [{ path: 'src/app/orders/page.tsx', status: 'A' }] } }), encoding: 'utf8',
  });
  assert.equal(noProof.status, 1, noProof.stderr);
  assert.equal(JSON.parse(noProof.stdout).status, 'partial');
  assert.equal(JSON.parse(noProof.stdout).ui_status, 'UNVERIFIED');
  const earlyHelp = spawnSync(process.execPath, [command, 'review-ui', '--help'], { encoding: 'utf8' });
  assert.equal(earlyHelp.status, 0, earlyHelp.stderr);
  assert.match(earlyHelp.stdout, /observe/i);
  const startGuide = spawnSync(process.execPath, [command, 'review-ui', '--guide'], {
    cwd: work, input: 'private-project-context', encoding: 'utf8',
  });
  assert.equal(startGuide.status, 0, startGuide.stderr);
  assert.equal(startGuide.stdout, readFileSync(path.join(pkgRoot, 'skills/_refs/shared/ui-implementation-brief.md'), 'utf8'));
  assert.ok(Buffer.byteLength(startGuide.stdout) <= 1250, 'first-turn guidance must fit the compact host budget');
  assert.doesNotMatch(startGuide.stdout, /private-project-context/);
  const brokenFrame = spawnSync(process.execPath, [command, 'review-ui'], {
    input: 'invalid-private-fixture-label\n', encoding: 'utf8',
  });
  assert.equal(brokenFrame.status, 2);
  assert.doesNotMatch(brokenFrame.stderr + brokenFrame.stdout, /invalid-private-fixture-label/);
  // Exercise a shipped helper using only the extracted payload.
  execFileSync(process.execPath, [path.join(pkgRoot, 'skills/_refs/design/visual-library/select-patterns.mjs'), 'business-app', 'manage-records']);
  for (const name of ['authoring', 'node_modules', '.git', 'hooks', 'site', 'test', '.sdcorejs']) {
    assert.equal(existsSync(path.join(pkgRoot, name)), false, name);
  }
  const python = findReleasePython();
  const zipped = python.run(['-c', 'import zipfile,sys,json; z=zipfile.ZipFile(sys.argv[1]); print(z.read("plugin.json").decode()); assert len([n for n in z.namelist() if n.endswith("/SKILL.md")]) == 25; assert not any(n.startswith(("hooks/", "authoring/")) for n in z.namelist())', path.join(work, 'first', 'sdcorejs-agent-openai-1.0.0.zip')], { encoding: 'utf8' });
  const openai = JSON.parse(zipped);
  assert.equal(openai.$schema, 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json');
  assert.equal(openai.version, '1.0.0');
  assert.equal(openai.name, pkg.name);
  assert.equal(openai.extensions['com.openai'].interface.logo, './assets/logo.png');
  const checksums = readFileSync(path.join(work, 'first', 'SHA256SUMS'), 'utf8').trimEnd().split('\n');
  const expectedAssets = ['SHA256SUMS', ...checksums.map(line => line.split('  ')[1])];
  assert.ok(expectedAssets.includes('release-notes.md'));
  const workflow = parse(readFileSync(path.join(root, '.github/workflows/release.yml'), 'utf8'));
  const attach = workflow.jobs.publish.steps.find(step => step.run?.includes('gh release create'));
  // The release body can change on GitHub. Only positional file arguments become downloadable assets.
  const upload = attach.run.split('gh release create')[1].replace(/--notes-file\s+"[^"]+"/u, '');
  const assets = Array.from(upload.matchAll(/"\$RELEASE_DIR\/([^"]+)"/gu),
    ([, name]) => name.replace('$RELEASE_TAG', result.version));
  assert.deepEqual(assets.sort(), expectedAssets.sort(), 'GitHub Release downloads must verify with SHA256SUMS');
  const claude = python.run(['-c', 'import zipfile,sys; z=zipfile.ZipFile(sys.argv[1]); assert {"README.md",".claude-plugin/icon.png"} <= set(z.namelist()); print(z.read(".claude-plugin/plugin.json").decode())', path.join(work, 'first', 'sdcorejs-agent-claude-1.0.0.zip')], { encoding: 'utf8' });
  assert.equal(JSON.parse(claude).version, '1.0.0');
  // Claude invokes the polyglot wrapper through the platform shell.
  const claudeRoot = path.join(work, 'claude-installed'); mkdirSync(claudeRoot);
  python.run(['-c', 'import zipfile,sys,os; z=zipfile.ZipFile(sys.argv[1]); z.extractall(sys.argv[2]); [(os.chmod(os.path.join(sys.argv[2],i.filename), i.external_attr >> 16)) for i in z.infolist()]', path.join(work, 'first', 'sdcorejs-agent-claude-1.0.0.zip'), claudeRoot]);
  // The published ZIP omits authoring material referenced by historical entries.
  const changelog = readFileSync(path.join(claudeRoot, 'CHANGELOG.md'), 'utf8');
  for (const [, href] of changelog.matchAll(/\]\(([^\s)]+)\)/gu)) {
    if (/^(?:https?:\/\/|#)/u.test(href)) continue;
    const target = path.resolve(claudeRoot, decodeURIComponent(href.split(/[?#]/u)[0]));
    assert.ok(target.startsWith(claudeRoot + path.sep) && existsSync(target),
      `Claude ZIP is missing the changelog target ${href}`);
  }
  const hookOptions = { cwd: claudeRoot, encoding: 'utf8', env: { ...process.env, CLAUDE_PLUGIN_ROOT: claudeRoot } };
  const bootstrap = process.platform === 'win32'
    ? execFileSync(process.env.ComSpec || 'cmd.exe', ['/d', '/c', 'hooks\\run-hook.cmd', 'session-start'], hookOptions)
    : execFileSync('sh', ['hooks/run-hook.cmd', 'session-start'], hookOptions);
  assert.match(bootstrap, /sdcorejs-using-skills/);
  assert.deepEqual(readFileSync(path.join(claudeRoot, 'hooks/session-start.mjs')), readFileSync(path.join(root, '_refs/harness/session-start.mjs.tpl')));
  assert.equal(bootstrap.match(/Before editing production code, trace callers and tests/gu)?.length, 1);
  testTarballInstallation(work, path.join(work, 'first', 'sdcorejs-agent-1.0.0.tgz'));
  assert.deepEqual(readFileSync(path.join(root, 'package.json')), before);
  assert.equal(execFileSync('tar', ['-tzf', path.join(work, 'first', 'sdcorejs-agent-1.0.0.tgz')], { encoding: 'utf8' }).split(/\r?\n/).filter(file => file.endsWith('/SKILL.md')).length, 25);
  assert.throws(() => buildRelease({ root, tag: '1.0.0', out: path.join(work, 'first'), preview: true }), /exist/i);
  assert.throws(() => buildRelease({ root, tag: '1.0.0', out: path.join(root, 'dist-release'), preview: true }), /outside/i);
});

test('release workflow binds publishing to validated tags and complete CI', () => {
  const workflow = parse(readFileSync(path.join(root, '.github/workflows/release.yml'), 'utf8'));
  assert.deepEqual(Object.keys(workflow.on), ['push']);
  assert.ok(workflow.on.push.tags.length);
  assert.equal(workflow.permissions.contents, 'read');
  assert.match(workflow.concurrency.group, /github\.ref/);
  assert.equal(workflow.concurrency['cancel-in-progress'], false);
  assert.equal(workflow.jobs.ci.uses, './.github/workflows/ci.yml');
  assert.ok(workflow.jobs.publish.needs.includes('ci'));
  assert.ok(workflow.jobs.publish.needs.includes('validate'));
  assert.equal(workflow.jobs.publish.permissions['id-token'], 'write');
  const steps = workflow.jobs.publish.steps;
  const run = steps.filter(s => s.run).map(s => s.run).join('\n');
  assert.match(run, /release\.mjs build --tag "\$RELEASE_TAG"/);
  assert.match(run, /npm publish "\$RELEASE_DIR\/sdcorejs-agent-\$RELEASE_TAG\.tgz"/);
  assert.match(steps.find(s => s.run?.includes('npm publish ')).run, /--access public\b/);
  assert.doesNotMatch(run, /--preview|continue-on-error|\|\| true/);
  assert.match(run, /npm view sdcorejs-agent versions --json/);
  assert.match(run, /published.includes\(process.env.RELEASE_TAG\)/);
  assert.match(run, /--verify-tag/);
  const uploadIndex = steps.findIndex(s => s.uses?.startsWith('actions/upload-artifact@'));
  const publishIndex = steps.findIndex(s => s.run?.includes('npm publish '));
  assert.ok(uploadIndex >= 0 && publishIndex > uploadIndex, 'retain archives before external publication');
  assert.ok(workflow.jobs.ci.needs === 'validate');
  assert.match(workflow.jobs.validate.if, /github\.repository == 'sdcorejs\/sdcorejs-agent'/);
  assert.match(workflow.jobs.validate.if, /github\.ref_type == 'tag'/);
  assert.match(workflow.jobs.validate.steps.filter(s => s.run).map(s => s.run).join('\n'), /release\.mjs verify --tag "\$RELEASE_TAG"/);
  assert.equal(workflow.jobs.publish.environment, 'npm');
  assert.doesNotMatch(JSON.stringify(workflow.jobs.publish.env), /runner\./,
    'runner context is unavailable in job-level env');
  assert.match(run, /RELEASE_DIR="\$RUNNER_TEMP\/sdcorejs-release"/);
  assert.match(run, />> "\$GITHUB_ENV"/);
  assert.match(run, /npm@11\.15\.0/);
  assert.doesNotMatch(readFileSync(path.join(root, 'scripts/release.mjs'), 'utf8'), /['"]publish['"]|\bnpm publish\b/, 'builder cannot publish');
  assert.equal(parse(readFileSync(path.join(root, '.github/workflows/ci.yml'), 'utf8')).on.workflow_call, null);
});

function testTarballInstallation(work, tarball) {
  const consumer = path.join(work, 'clean project');
  const home = path.join(work, 'fake home');
  mkdirSync(consumer);
  mkdirSync(home);
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  writeFileSync(path.join(consumer, 'package.json'), '{"private":true}');
  writeFileSync(path.join(consumer, 'AGENTS.md'), 'user instructions');
  writeFileSync(path.join(consumer, 'CLAUDE.md'), 'user instructions');
  runNpm(['install', '--offline', '--ignore-scripts', '--no-audit', '--no-fund', tarball], consumer, { env });
  const cli = (...args) => {
    const bin = path.join('node_modules', '.bin', 'sdcorejs-agent');
    const options = { cwd: consumer, env, encoding: 'utf8' };
    return process.platform === 'win32'
      ? spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/c', `${bin}.cmd`, ...args], options)
      : spawnSync(path.join(consumer, bin), args, options);
  };
  function check(expected, ...args) {
    const result = cli(...args);
    assert.equal(result.status, expected, result.stderr || String(result.error || ''));
    return result.stdout;
  }

  const codex = ['--agent', 'codex', '--scope', 'project'];
  const claude = ['--agent', 'claude-code', '--scope', 'user'];
  const target = path.join(consumer, '.agents/skills');
  const claudeTarget = path.join(home, '.claude/skills');
  assert.equal(check(0, 'list').trim().split(/\r?\n/).length, 25);
  assert.equal(existsSync(target), false, 'npm install has no agent side effects');
  check(0, 'install', ...codex, '--dry-run');
  assert.equal(existsSync(target), false);
  symlinkSync(home, path.join(consumer, '.agents'), process.platform === 'win32' ? 'junction' : 'dir');
  check(1, 'install', ...codex);
  assert.equal(existsSync(path.join(home, 'skills')), false);
  rmSync(path.join(consumer, '.agents'));
  mkdirSync(path.join(target, '_refs'), { recursive: true });
  check(1, 'install', ...codex);
  assert.equal(existsSync(path.join(target, 'sdcorejs-design')), false);
  rmSync(path.join(target, '_refs'), { recursive: true });
  mkdirSync(path.join(target, 'unrelated-skill'));
  check(0, 'install', ...codex);
  check(0, 'install', ...claude);
  assert.match(check(0, 'install', ...codex), /already installed/);
  for (const folder of [target, claudeTarget]) {
    const skills = readdirSync(folder).filter(name => name.startsWith('sdcorejs-'));
    assert.equal(skills.length, 25);
    for (const skill of skills) {
      const directory = path.join(folder, skill);
      for (const [, ref] of readFileSync(path.join(directory, 'SKILL.md'), 'utf8').matchAll(/\.\.\/_refs\/([A-Za-z0-9_./<>{}*-]+)/g)) {
        if (/[<>{}*]/.test(ref)) continue;
        assert.ok(existsSync(path.resolve(directory, '../_refs', ref.replace(/[.]+$/, ''))), `${skill}: ${ref}`);
      }
    }
    execFileSync(process.execPath, [path.join(folder, '_refs/design/visual-library/select-patterns.mjs'), 'business-app', 'manage-records']);
  }
  const opencode = ['--agent', 'opencode', '--scope', 'project'];
  const native = path.join(consumer, '.opencode');
  const ownedConfig = path.join(native, 'opencode.jsonc');
  const customConfig = path.join(native, 'opencode.json');
  const customText = '{ "instructions": ["project-rules.md"] }';
  const rootConfig = path.join(consumer, 'opencode.jsonc');
  const rootText = ['{', '  // Team settings', '  "instructions": ["team.md"],', '}', ''].join('\n');
  writeFileSync(rootConfig, rootText);
  check(0, 'install', ...opencode, '--dry-run');
  assert.equal(existsSync(native), false);
  mkdirSync(native);
  writeFileSync(customConfig, customText);
  check(0, 'install', ...opencode);
  const originalConfig = readFileSync(ownedConfig, 'utf8');
  const { $schema, instructions: [rule] } = JSON.parse(originalConfig);
  // OpenCode inserts this key on first launch if it is missing, changing
  // the owned file and breaking idempotent install and removal.
  assert.equal($schema, 'https://opencode.ai/config.json');
  assert.equal(rule, '.opencode/skills/_refs/simplify/before-writing-code.md');
  assert.match(readFileSync(path.join(consumer, rule), 'utf8'), /Trace the requested behavior/);
  assert.match(check(0, 'install', ...opencode), /already installed/);
  writeFileSync(ownedConfig, '{"instructions":["my-rule.md"]}');
  check(1, 'uninstall', ...opencode);
  assert.ok(existsSync(path.join(consumer, rule)));
  writeFileSync(ownedConfig, originalConfig);
  // Emulate an editor saving at the move boundary, after uninstall's inventory.
  const editor = path.join(work, 'edit-during-uninstall.cjs');
  writeFileSync(editor, `
    const fs = require('node:fs');
    const move = fs.renameSync;
    fs.renameSync = (from, to) => {
      if (from === process.env.SAVED_FILE) fs.writeFileSync(from, 'saved during uninstall');
      return move(from, to);
    };
    require('node:module').syncBuiltinESMExports();
  `);
  const packedCli = path.join(consumer, 'node_modules/sdcorejs-agent/bin/skills.mjs');
  const race = spawnSync(process.execPath, ['--require', editor, packedCli, 'uninstall', ...opencode], {
    cwd: consumer, env: { ...env, SAVED_FILE: realpathSync(ownedConfig) }, encoding: 'utf8',
  });
  assert.equal(race.status, 1, race.stderr);
  assert.equal(readFileSync(ownedConfig, 'utf8'), 'saved during uninstall');
  assert.ok(existsSync(path.join(consumer, rule)));
  writeFileSync(ownedConfig, originalConfig);
  check(0, 'uninstall', ...opencode);
  assert.equal(existsSync(ownedConfig), false);
  assert.equal(readFileSync(customConfig, 'utf8'), customText);
  assert.equal(readFileSync(rootConfig, 'utf8'), rootText);
  writeFileSync(ownedConfig, '{}');
  check(1, 'install', ...opencode);
  assert.equal(existsSync(path.join(consumer, rule)), false);

  const globalOpenCode = ['--agent', 'opencode', '--scope', 'user'];
  check(0, 'install', ...globalOpenCode);
  const globalConfig = path.join(home, '.opencode/opencode.json');
  assert.deepEqual(JSON.parse(readFileSync(globalConfig, 'utf8')).instructions, ['~/.opencode/skills/_refs/simplify/before-writing-code.md']);
  check(0, 'uninstall', ...globalOpenCode);
  assert.equal(existsSync(globalConfig), false);
  const changed = path.join(target, 'sdcorejs-design/SKILL.md');
  const original = readFileSync(changed);
  writeFileSync(changed, 'local edits');
  check(1, 'uninstall', ...codex);
  assert.equal(readFileSync(changed, 'utf8'), 'local edits');
  writeFileSync(changed, original);
  check(0, 'uninstall', ...codex, '--dry-run');
  assert.ok(existsSync(changed));
  check(0, 'uninstall', ...codex);
  check(0, 'uninstall', ...claude);
  assert.equal(existsSync(changed), false);
  assert.equal(existsSync(path.join(claudeTarget, '_refs')), false);
  assert.ok(existsSync(path.join(target, 'unrelated-skill')));
  for (const file of ['AGENTS.md', 'CLAUDE.md']) {
    assert.equal(readFileSync(path.join(consumer, file), 'utf8'), 'user instructions');
  }
}

test('Claude install documentation is discoverable and matches both canonical files', () => {
  const readme = readFileSync(path.join(root, 'plugin/README.md'), 'utf8');
  assert.equal(readme, readFileSync(path.join(root, 'scripts/release-claude-readme.md'), 'utf8'));
  assert.match(readme, /claude --plugin-dir \.\/plugin/u);
  assert.match(readme, /\]\(\.\/CHANGELOG\.md\)/u);
  assert.match(readme, /\]\(https:\/\/github\.com\/sdcorejs\/sdcorejs-agent\/issues\)/u);
  assert.deepEqual(readFileSync(path.join(root, 'plugin/CHANGELOG.md')), readFileSync(path.join(root, 'CHANGELOG.md')));
});

test('Claude install documentation survives tagged ZIP staging and stale package input is rejected', (t) => {
  const work = temporary();
  t.after(() => rmSync(work, { recursive: true, force: true }));
  const repo = path.join(work, 'fixture');
  mkdirSync(repo);
  const inputs = [
    'LICENSE', 'package.json', 'images/plugin-icon.png', 'CHANGELOG.md',
    'plugin/README.md', 'plugin/CHANGELOG.md', 'plugin/.claude-plugin/plugin.json', 'plugin/hooks/run-hook.cmd',
    'scripts/release.mjs', 'scripts/install-skills.mjs', 'scripts/release-package-readme.md', 'scripts/release-claude-readme.md',
  ];
  for (const name of inputs) {
    const dest = path.join(repo, name);
    mkdirSync(path.dirname(dest), { recursive: true });
    cpSync(path.join(root, name), dest);
  }
  // The packaging gate counts skill entrypoints. The full-archive test exercises their actual contents.
  for (const entry of readdirSync(path.join(root, 'codex/skills'), { withFileTypes: true })) {
    if (!entry.isDirectory() || !existsSync(path.join(root, 'codex/skills', entry.name, 'SKILL.md'))) continue;
    const dest = path.join(repo, 'codex/skills', entry.name);
    mkdirSync(dest, { recursive: true });
    writeFileSync(path.join(dest, 'SKILL.md'), '# ' + entry.name + '\n');
  }
  git(repo, 'init', '-b', 'fixture');
  git(repo, 'config', 'user.name', 'Release Fixture');
  git(repo, 'config', 'user.email', 'fixture@example.invalid');
  git(repo, 'add', '.');
  const staged = git(repo, 'diff', '--cached', '--name-only', '-z').split('\0').filter(Boolean);
  assert.ok(staged.length <= 40, `Documentation-only release fixture staged ${staged.length} paths; use the release inputs for this check.`);
  commitDocumentationFixture(repo);
  git(repo, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
  const tag = '1.1.1-docs-fixture';
  git(repo, 'tag', tag);
  const out = path.join(work, 'out');
  buildRelease({ root: repo, tag, out });
  const archive = path.join(out, `sdcorejs-agent-claude-${tag}.zip`);
  const python = findReleasePython();
  for (const [entry, source] of [['README.md', 'scripts/release-claude-readme.md'], ['CHANGELOG.md', 'CHANGELOG.md']]) {
    const bytes = python.run(['-c', 'import sys,zipfile; sys.stdout.buffer.write(zipfile.ZipFile(sys.argv[1]).read(sys.argv[2]))', archive, entry]);
    assert.deepEqual(bytes, readFileSync(path.join(repo, source)), entry);
  }
  writeFileSync(path.join(repo, 'plugin/CHANGELOG.md'), 'stale fixture');
  assert.throws(() => buildRelease({ root: repo, tag, out: path.join(work, 'drift'), preview: true }), /documentation.*out of sync/iu);
});

test('Claude install documentation and startup hook drift are found and repaired by the mirror generator', { skip: sourceCheckoutSkip(root) }, (t) => {
  const repo = temporary();
  t.after(() => rmSync(repo, { recursive: true, force: true }));
  assert.ok(repo === realpathSync.native(repo), 'Mirror writes require a physical fixture root, including on Windows with short TEMP paths.');
  git(repo, 'clone', '--quiet', '--shared', root, '.');
  for (const file of ['scripts/sync-skills.mjs', 'scripts/release.mjs', 'scripts/release-claude-readme.md', '_refs/harness/session-start.mjs.tpl', '_refs/harness/skill-resource-paths.mjs', 'CHANGELOG.md']) {
    cpSync(path.join(root, file), path.join(repo, file));
  }
  const sync = (...args) => spawnSync(process.execPath, ['scripts/sync-skills.mjs', ...args], { cwd: repo, encoding: 'utf8' });
  const generated = sync();
  assert.equal(generated.status, 0, generated.stderr);
  const target = path.join(repo, 'plugin/CHANGELOG.md');
  const hook = path.join(repo, 'plugin/hooks/session-start.mjs');
  const expectedHook = readFileSync(path.join(repo, '_refs/harness/session-start.mjs.tpl'));
  assert.deepEqual(readFileSync(hook), expectedHook);
  const obsolete = path.join(repo, 'codex/skills/sdcorejs-review/references');
  mkdirSync(obsolete, { recursive: true });
  writeFileSync(path.join(obsolete, 'old-guide.md'), '# Previously linked guide');
  writeFileSync(hook, '// stale isolated hook fixture');
  writeFileSync(target, 'edited in this isolated mirror fixture');
  const drift = sync('--check');
  assert.equal(drift.status, 1);
  assert.match(drift.stderr, /plugin\/CHANGELOG\.md is OUT OF SYNC/u);
  assert.match(drift.stderr, /plugin\/hooks\/session-start\.mjs is OUT OF SYNC/u);
  assert.equal(readFileSync(hook, 'utf8'), '// stale isolated hook fixture');
  assert.equal(readFileSync(target, 'utf8'), 'edited in this isolated mirror fixture');
  assert.ok(existsSync(obsolete), '--check must preserve the stale guide');
  assert.equal(sync('--clean').status, 0);
  assert.equal(existsSync(obsolete), false, 'no guides remain after removing the last link');
  assert.deepEqual(readFileSync(target), readFileSync(path.join(repo, 'CHANGELOG.md')));
  assert.deepEqual(readFileSync(hook), expectedHook);
  assert.equal(sync('--check').status, 0);

  const skillDir = path.dirname(obsolete);
  const outside = path.join(repo, 'outside-mirror');
  renameSync(skillDir, outside);
  symlinkSync(outside, skillDir, process.platform === 'win32' ? 'junction' : 'dir');
  const sentinel = path.join(outside, 'references', 'preserve.md');
  mkdirSync(path.dirname(sentinel));
  writeFileSync(sentinel, 'unmanaged');
  const redirected = sync();
  assert.equal(redirected.status, 1);
  assert.match(redirected.stderr, /redirected mirror directory/iu);
  assert.equal(readFileSync(sentinel, 'utf8'), 'unmanaged');
});
