import { createHash } from 'node:crypto';
import { evidenceCopy } from './project-evidence.mjs';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { platform, arch } from 'node:os';

const [profile, root, checkout, pin, coreSha256] = process.argv.slice(2);
const nest = ['simple', 'enterprise'].includes(profile);
if (!nest && !['angular', 'nextjs'].includes(profile)) throw Error('Choose an application profile');
const base = process.cwd();
const dir = resolve(root, profile);
const app = join(dir, 'app');
const evidence = join(dir, 'evidence');
if (existsSync(dir)) throw Error('Use a new output root');
mkdirSync(evidence, { recursive: true });
const npm = process.env.npm_execpath;
if (!npm) throw Error('Set npm_execpath to npm-cli.js');
const git = cwd => execFileSync('git', ['rev-parse', 'HEAD'], { cwd, encoding: 'utf8' }).trim();
const read = f => JSON.parse(readFileSync(f, 'utf8'));
const save = (f, data) => writeFileSync(join(evidence, f), JSON.stringify(data, null, 2) + '\n');
const receipt = {
  profile, agent: git(base), blueprint: checkout ? git(checkout) : null, pin: profile === 'angular' ? coreSha256 ?? null : pin ?? null,
  os: platform(), arch: arch(), node: process.version, npm: execFileSync(process.execPath, [npm, '-v'], { encoding: 'utf8' }).trim(),
  steps: [],
};
function run(name, args, cwd = app) {
  const { status, stdout, stderr } = spawnSync(process.execPath, args, {
    cwd, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1', NG_CLI_ANALYTICS: 'false' },
  });
  const step = { name, exit: status };
  if (name === 'tests') {
    for (const key of ['tests', 'pass', 'fail', 'skipped', 'cancelled']) {
      step[key] = Number(stdout.match(new RegExp('\\b' + key + ' (\\d+)', 'u'))?.[1] ?? -1);
    }
  }
  receipt.steps.push(step);
  save('receipt.json', receipt);
  console.log(profile, name, status, step);
  if (status !== 0) {
    console.error((stderr + stdout).slice(-2500));
    process.exit(status || 1);
  }
  if (name === 'tests' && (step.tests <= 0 || step.fail || step.skipped || step.cancelled || step.pass !== step.tests)) throw Error('Incomplete profile test evidence');
  if (['preflight', 'runtime'].includes(name)) save(name + '.json', JSON.parse(stdout));
}

const script = nest ? '_refs/nestjs/generator/generate-project.mjs'
  : profile === 'angular' ? '_refs/angular/generator/init-portal.mjs' : '_refs/nextjs/build-website/write-code/init-site.mjs';
const args = nest ? ['--profile', profile] : profile === 'angular' ? ['--sample-table'] : [];
if (profile === 'angular' && (pin || coreSha256)) {
  if (!pin || !coreSha256) throw Error('Supply both the reviewed archive and its SHA-256');
  args.push('--core-archive', resolve(pin), '--core-sha256', coreSha256);
} else if (pin) args.push('--pins', JSON.stringify({ '@sdcorejs/nestjs': pin }));
run('generate', [script, ...args, '--output', app], base);
if (!existsSync(join(app, 'package-lock.json'))) run('lock', [npm, 'install', '--package-lock-only', '--strict-peer-deps']);
for (const file of ['package.json', 'package-lock.json', 'selection.json']) {
  const bytes = readFileSync(join(app, file));
  const data = JSON.parse(bytes);
  const copy = evidenceCopy(data);
  if (file === 'package-lock.json') {
    receipt.installLockSha256 = createHash('sha256').update(bytes).digest('hex');
    receipt.contactNoticesRedacted = JSON.stringify(copy) !== JSON.stringify(data);
  }
  save(file, copy);
}
run('ci', [npm, 'ci']);
if (profile === 'nextjs') {
  run('adoption', [join(base, 'scripts/verify-blueprint-adoption.mjs'), app, resolve(checkout), evidence]);
  run('brownfield', [join(base, 'scripts/verify-existing-scope.mjs'), resolve(checkout), evidence]);
}
run('build', [npm, 'run', 'build']);
if (nest) {
  run('tests', ['--test', '--test-concurrency=2', 'dist/test/**/*.spec.js', 'dist/test/**/*.e2e-spec.js']);
  run('runtime', [join(base, '_refs/nestjs/generator/verify-installed.mjs'), app]);
  run('preflight', [resolve(checkout, 'validation/nestjs-consumer/preflight.mjs'), app]);
} else if (profile === 'angular') {
  run('browser', [join(base, 'test/e2e/portal-browser.mjs'), app, join(evidence, 'ui')]);
} else {
  run('typecheck', [npm, 'run', 'typecheck']);
  run('lint', [npm, 'run', 'lint']);
  run('browser', [join(base, 'test/e2e/site-browser.mjs'), app, join(evidence, 'ui')]);
}
