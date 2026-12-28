import { sourceHistorySkip } from './support/host-prerequisites.mjs';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse as parseYaml } from 'yaml';

// Generated plugin/ and .claude/ skill mirrors must resolve every `_refs/` path
// from the SKILL.md directory, and the session-start bootstrap must carry
// absolute reference paths, because the injected text has no base directory.
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const CLAUDE_LAYOUTS = ['plugin/skills', '.claude/skills'];
const PATH_LINE = '**Path resolution:** Resolve `../../_refs/...` relative to this `SKILL.md`. Resolve another SDCoreJS skill by opening the sibling folder `../<skill-name>/SKILL.md`.';
const REF_PATH = /_refs\/([A-Za-z0-9_./<>{}*-]*)/gu;
const TEMPLATED = /[<>{}*]/u;

const read = (file) => readFileSync(path.join(ROOT, file), 'utf8').replace(/\r\n?/gu, '\n');
const skillNames = () => readdirSync(path.join(ROOT, 'plugin/skills')).filter((name) => name.startsWith('sdcorejs-')).sort();
const mirrorFiles = () => CLAUDE_LAYOUTS.flatMap((layout) => skillNames().map((name) => `${layout}/${name}/SKILL.md`));

/** Every problem with `_refs/` paths in one generated Claude-layout mirror. */
function mirrorRefProblems(text, skillDir) {
  const problems = [];
  const lines = text.split('\n').filter((line) => line === PATH_LINE);
  if (lines.length !== 1) problems.push(`expected exactly one path-resolution line, found ${lines.length}`);
  for (const match of text.matchAll(REF_PATH)) {
    const ref = match[1].replace(/[.:,;]+$/u, '');
    if (!/^[A-Za-z0-9<{*]/u.test(match[1])) continue; // a mention such as "contains `_refs/`" is not a path
    const prefix = text.slice(Math.max(0, match.index - 9), match.index);
    if (prefix.endsWith('>/')) continue; // anchored by an explicit placeholder root such as <skill-pack-root>/_refs/
    const tail = text.slice(match.index + match[0].length);
    const scopeExample = (ref === '**' && tail.startsWith('`')) ||
      (ref === 'orchestration/' && /^`[ \t]*->[ \t]*`orchestration`/u.test(tail));
    if (scopeExample) {
      if (prefix.endsWith('../')) problems.push(`Repository scope was rewritten: ${ref}`);
      continue;
    }
    if (!prefix.endsWith('../../') || prefix.endsWith('../../../')) {
      problems.push(`\`_refs/${ref}\` is not written as ../../_refs/ (found "${prefix.slice(-6)}")`);
      continue;
    }
    if (ref === '' || TEMPLATED.test(ref)) continue;
    if (!existsSync(path.resolve(skillDir, '../../_refs', ref))) problems.push(`../../_refs/${ref} does not resolve`);
  }
  return problems;
}

test('case-mirror-refs-rewritten: plugin and .claude mirrors write every _refs path as ../../_refs/ with one path-resolution line', () => {
  const files = mirrorFiles();
  assert.ok(skillNames().length > 20, 'every public skill mirror is checked');
  assert.equal(files.length, CLAUDE_LAYOUTS.length * skillNames().length);
  for (const file of files) {
    const problems = mirrorRefProblems(read(file), path.join(ROOT, path.dirname(file)));
    assert.deepEqual(problems, [], file);
  }
});

test('case-mirror-refs-resolve: concrete references resolve from the SKILL.md directory and templated ones keep the prefix', () => {
  let concrete = 0; let templated = 0;
  const codexFiles = skillNames().map(name => `codex/skills/${name}/SKILL.md`);
  for (const file of [...mirrorFiles(), ...codexFiles]) {
    const refsRoot = file.startsWith('codex/') ? '../_refs' : '../../_refs';
    for (const match of read(file).matchAll(/(?:\.\.\/)+_refs\/([A-Za-z0-9_./<>{}*-]+)/gu)) {
      const ref = match[1].replace(/[.:,;]+$/u, '');
      if (ref === '') continue;
      if (TEMPLATED.test(ref)) { templated += 1; continue; }
      concrete += 1;
      assert.ok(existsSync(path.resolve(ROOT, path.dirname(file), refsRoot, ref)), `${file}: ${refsRoot}/${ref}`);
    }
  }
  assert.ok(concrete > 400, `concrete references checked: ${concrete}`);
  assert.ok(templated > 0, `templated references kept: ${templated}`);
});

test('case-mirror-refs-header: a bare mention of the _refs directory keeps its meaning', () => {
  for (const layout of [...CLAUDE_LAYOUTS, 'codex/skills']) {
    const text = read(`${layout}/sdcorejs-product/SKILL.md`);
    assert.ok(text.includes('nearest ancestor directory of the skill file that contains the `_refs` directory'), layout);
  }
});

function bootstrapContext(env, plugin = path.join(ROOT, 'plugin')) {
  const result = spawnSync(process.execPath, [path.join(plugin, 'hooks/session-start.mjs')], { cwd: ROOT, env, encoding: 'utf8', windowsHide: true });
  assert.equal(result.status, 0, result.stderr);
  const output = JSON.parse(result.stdout);
  return output.additional_context ?? output.hookSpecificOutput?.additionalContext ?? output.additionalContext;
}

test('installed repo scope examples remain rooted while package references resolve', () => {
  for (const layout of [...CLAUDE_LAYOUTS, 'codex/skills']) {
    const explore = read(`${layout}/sdcorejs-explore/SKILL.md`);
    const git = read(`${layout}/sdcorejs-git/SKILL.md`);
    assert.ok(explore.includes('source `skills/**`, `_refs/**`'), layout);
    assert.ok(git.includes('`_refs/orchestration/` -> `orchestration`'), layout);
    const prefix = layout === 'codex/skills' ? '../' : '../../';
    assert.ok(explore.includes(prefix + '_refs/shared/runtime-protocols.md'), layout);
  }
});

test('simplify advertises refactoring intent and bootstrap supplies its own before-code rule', t => {
  for (const layout of [...CLAUDE_LAYOUTS, 'codex/skills']) {
    const desc = parseYaml(read(`${layout}/sdcorejs-simplify/SKILL.md`).split('---')[1]).description;
    assert.match(desc, /^Use.{0,25}simplify.*refine.*clean up.*changed code/i);
  }
  const isolated = mkdtempSync(path.join(tmpdir(), 'sdcorejs bootstrap '));
  t.after(() => rmSync(isolated, { recursive: true, force: true }));
  cpSync(path.join(ROOT, 'plugin/hooks'), path.join(isolated, 'hooks'), { recursive: true });
  cpSync(path.join(ROOT, 'plugin/skills/sdcorejs-using-skills'), path.join(isolated, 'skills/sdcorejs-using-skills'), { recursive: true });
  const completeCatalogEntry = parseYaml(read('plugin/skills/sdcorejs-simplify/SKILL.md').split('---')[1]).description;
  for (const context of [bootstrapContext(process.env), bootstrapContext(process.env, isolated)]) {
    assert.equal(context.includes(completeCatalogEntry), false, 'discovery description was injected at startup');
    assert.equal(context.match(/Before editing production code, trace callers and tests/gu)?.length, 1);
    assert.match(context, /Keep and rerun existing tests/u);
    assert.match(context, /Reuse compatible behavior in the narrowest owner/u);
  }
});

function assertBootstrapRefs(context, plugin) {
  // Windows TEMP may contain an 8.3 alias; the hook emits the native long path.
  const pluginPath = `${realpathSync.native(plugin).replaceAll('\\', '/')}/`;
  assert.match(context, /sdcorejs-using-skills/u);
  assert.ok(!context.includes('../../_refs/'), 'bootstrap still has relative refs');
  const refs = [...context.matchAll(/_refs\/([A-Za-z0-9_][A-Za-z0-9_./-]*)/gu)];
  assert.ok(refs.length > 0, 'the bootstrap must expose concrete references');
  for (const match of refs) {
    const pathStart = context.lastIndexOf('`', match.index) + 1;
    assert.equal(context.slice(pathStart, match.index), pluginPath, match[0]);
    const ref = match[1].replace(/\.+$/u, '');
    assert.ok(existsSync(path.join(plugin, '_refs', ref)), ref);
  }
}

test('case-mirror-refs-bootstrap-absolute: every hook branch injects absolute _refs paths that exist', () => {
  const base = Object.fromEntries(Object.entries(process.env).filter(([key]) => !['CURSOR_PLUGIN_ROOT', 'CLAUDE_PLUGIN_ROOT', 'COPILOT_CLI'].includes(key)));
  for (const env of [{}, { CURSOR_PLUGIN_ROOT: 'x' }, { CLAUDE_PLUGIN_ROOT: 'x' }, { CLAUDE_PLUGIN_ROOT: 'x', COPILOT_CLI: '1' }]) {
    const context = bootstrapContext({ ...base, ...env });
    assertBootstrapRefs(context, path.join(ROOT, 'plugin'));
  }
});

test('bootstrap validates concrete references when the installed plugin path contains spaces', t => {
  const install = mkdtempSync(path.join(tmpdir(), 'sdcorejs plugin '));
  t.after(() => rmSync(install, { recursive: true, force: true }));
  cpSync(path.join(ROOT, 'plugin'), install, { recursive: true });
  const context = bootstrapContext(process.env, install);
  assertBootstrapRefs(context, install);
  const wrongRoot = context.replace(/`([^`\n]+\/_refs\/shared\/session-authority\.md)`/u, '`/unrelated$1`');
  assert.throws(() => assertBootstrapRefs(wrongRoot, install), /session-authority\.md/u);
  assert.throws(() => assertBootstrapRefs(context.replaceAll('/_refs/shared/session-authority.md', '/_refs/shared/missing-fixture.md'), install), /missing-fixture\.md/);
});

// A property check rather than a byte comparison with one base revision, so later
// changes to sources or refs keep it valid; the byte-identical proof of the mirror
// change itself stays in its evidence record.
function pathStyleProblems(files) {
  const problems = [];
  for (const [file, text] of files) {
    if (text.includes(PATH_LINE)) problems.push(`${file} carries the Claude-layout path-resolution line`);
    if (/^codex\/skills\/sdcorejs-[^/]+\/SKILL\.md$/u.test(file)) {
      if (text.includes('../../_refs/')) problems.push(`${file} uses the Claude-layout ../../_refs/ prefix`);
      if (!text.includes('../_refs/')) problems.push(`${file} lost the codex ../_refs/ prefix`);
    }
  }
  return problems;
}

test('case-mirror-refs-unchanged: sources, codex mirrors and AGENTS.md outputs keep their own path style', { skip: sourceHistorySkip(ROOT) }, () => {
  const tracked = execFileSync('git', ['ls-files', '--', 'skills', 'codex/skills'], { cwd: ROOT, encoding: 'utf8', windowsHide: true })
    .split(/\r?\n/u).filter((file) => file.endsWith('.md'));
  assert.ok(tracked.length > 40);
  const files = new Map([...tracked, 'AGENTS.md', '.cursor/rules/sdcorejs-agent.mdc', '.github/copilot-instructions.md'].map((file) => [file, read(file)]));
  const codexSkills = [...files.keys()].filter((file) => /^codex\/skills\/sdcorejs-[^/]+\/SKILL\.md$/u.test(file));
  assert.equal(codexSkills.length, skillNames().length);
  assert.deepEqual(pathStyleProblems(files), []);
  const codexFile = 'codex/skills/sdcorejs-product/SKILL.md';
  const leaked = new Map(files).set(codexFile, `${files.get(codexFile)}\n${PATH_LINE}\n`);
  assert.ok(pathStyleProblems(leaked).some((problem) => problem.includes('path-resolution line')), 'a leaked Claude header is detected');
  const deepened = new Map(files).set(codexFile, files.get(codexFile).replaceAll('../_refs/', '../../_refs/'));
  assert.ok(pathStyleProblems(deepened).some((problem) => problem.includes('../../_refs/')), 'a Claude-layout prefix in codex is detected');
  const source = 'skills/tracks/product/sdcorejs-product.md';
  assert.ok(pathStyleProblems(new Map(files).set(source, `${files.get(source)}\n${PATH_LINE}\n`)).length > 0, 'a header in a source skill is detected');
});

test('case-mirror-refs-mutation: the checker rejects bare, wrong-depth and header-less mirrors', () => {
  const file = 'plugin/skills/sdcorejs-product/SKILL.md';
  const original = read(file);
  const dir = path.join(ROOT, path.dirname(file));
  assert.deepEqual(mirrorRefProblems(original, dir), []);
  const first = original.indexOf('../../_refs/product/');
  assert.ok(first > 0);
  const bare = `${original.slice(0, first)}${original.slice(first + 6)}`;
  assert.ok(mirrorRefProblems(bare, dir).some((problem) => problem.includes('is not written as ../../_refs/')));
  const shallow = `${original.slice(0, first)}${original.slice(first + 3)}`;
  assert.ok(mirrorRefProblems(shallow, dir).some((problem) => problem.includes('is not written as ../../_refs/')));
  const headerless = original.replace(`${PATH_LINE}\n`, '');
  assert.ok(mirrorRefProblems(headerless, dir).some((problem) => problem.includes('path-resolution line')));
  const broken = original.replace('../../_refs/product/task-breakdown.md', '../../_refs/product/missing-ref.md');
  assert.ok(mirrorRefProblems(broken, dir).some((problem) => problem.includes('does not resolve')));
});

test('review risk and bootstrap runtime resources resolve in generated distributions', () => {
  for (const base of ['plugin/_refs', 'codex/skills/_refs']) {
    for (const name of ['review-risk-contract.mjs', 'project-bootstrap.mjs', 'project-bootstrap-template.md', 'review-data-completeness.md', 'review-screen-patterns.md']) {
      assert.equal(existsSync(path.join(ROOT, base, 'shared', name)), true, base + '/' + name);
    }
  }
});

test('startup and resumed coding sessions receive a usable decision before opening a skill', t => {
  const { hooks } = JSON.parse(read('plugin/hooks/hooks.json'));
  const matcher = new RegExp('^(?:' + hooks.SessionStart[0].matcher + ')$');
  for (const event of ['startup', 'resume', 'clear', 'compact']) assert.ok(matcher.test(event), event);
  const pluginRoot = mkdtempSync(path.join(tmpdir(), 'sdcorejs hook '));
  t.after(() => rmSync(pluginRoot, { recursive: true, force: true }));
  cpSync(path.join(ROOT, 'plugin'), pluginRoot, { recursive: true });
  const manifestCommand = hooks.SessionStart[0].hooks[0].command;
  const command = process.platform === 'win32'
    ? manifestCommand.replaceAll('${CLAUDE_PLUGIN_ROOT}', '%CLAUDE_PLUGIN_ROOT%')
    : manifestCommand;
  const env = { ...process.env, CLAUDE_PLUGIN_ROOT: pluginRoot };
  delete env.CURSOR_PLUGIN_ROOT;
  delete env.COPILOT_CLI;
  // The manifest supplies a complete shell command, including its own quoted path.
  const result = spawnSync(command, { shell: true, cwd: ROOT, env, encoding: 'utf8', windowsHide: true });
  assert.equal(result.status, 0, result.stderr);
  const injected = JSON.parse(result.stdout).hookSpecificOutput.additionalContext;
  const native = read('codex/skills/sdcorejs-simplify/SKILL.md');
  const catalogEntry = native.split('\n').find(line => line.startsWith('description:'));
  for (const context of [injected, catalogEntry]) {
    assert.match(context, /before editing production code, trace callers and tests/i);
    assert.match(context, /reuse compatible behavior/i);
    assert.match(context, /narrowest owner/i);
    assert.match(context, /keep and rerun existing\s+tests/i);
  }
  const ordinary = native.split('## Before writing production code')[1].split('\n## ')[0];
  assert.match(ordinary, /before the first edit/i);
  assert.match(ordinary, /read-only/i);
  assert.doesNotMatch(ordinary, /\]\(\.\.\//u, 'ordinary coding decisions work when only this skill is staged');
});

for (const skillName of skillNames()) {
  test(`installed ${skillName} declares the plugin publisher as its author`, () => {
    const { author } = JSON.parse(read('plugin/.claude-plugin/plugin.json'));
    for (const layout of [...CLAUDE_LAYOUTS, 'codex/skills']) {
      const skill = read(`${layout}/${skillName}/SKILL.md`);
      assert.equal(parseYaml(skill.split('---')[1]).metadata?.author, `${author.name} <${author.email}>`, layout);
    }
  });
}

test('installed Execute Plan fits the 500-line SkillEvaluator limit with publisher metadata', () => {
  for (const layout of [...CLAUDE_LAYOUTS, 'codex/skills']) {
    const lines = read(`${layout}/sdcorejs-execute-plan/SKILL.md`).trimEnd().split('\n').length;
    assert.ok(lines <= 500, `${layout} has ${lines} lines`);
  }
});

test('a standalone Simplify skill carries its ordinary guide; full-pack protocols resolve from shared refs', async () => {
  const { name, email } = JSON.parse(read('plugin/.claude-plugin/plugin.json')).author;
  for (const root of [...CLAUDE_LAYOUTS, 'codex/skills']) {
    const skill = path.join(ROOT, root, 'sdcorejs-simplify');
    const entry = readFileSync(path.join(skill, 'SKILL.md'), 'utf8');
    const { metadata } = parseYaml(entry.split('---')[1]);
    assert.equal(metadata?.author, `${name} <${email}>`);
    assert.equal(metadata.tags, 'refactoring');
    const links = [...entry.matchAll(/\]\(([^)#]+)(?:#[^)]*)?\)/g)].map(match => match[1]);
    for (const link of links) assert.ok(existsSync(path.resolve(skill, link)), link);
    assert.ok(links.includes('references/simplify/before-writing-code.md'));
    const contract = links.find(link => link.endsWith('/simplify-contract.mjs'));
    assert.match(contract, /^(?:\.\.\/)+_refs\/simplify\//);
    await import(pathToFileURL(path.resolve(skill, contract)).href);
    assert.equal(existsSync(path.join(skill, 'references/simplify/simplify-contract.mjs')), false);

    const ordinaryRoot = path.join(skill, 'references');
    const pending = new Set([path.join(ordinaryRoot, 'simplify/before-writing-code.md')]);
    for (const file of pending) {
      assert.ok(file.startsWith(ordinaryRoot + path.sep), file);
      const guide = readFileSync(file, 'utf8');
      for (const [, link] of guide.matchAll(/\]\((?![a-z]+:)([^)#\s]+)(?:#[^)]*)?\)/gi)) {
        pending.add(path.resolve(path.dirname(file), link));
      }
    }
  }
});

test('the installed Simplify example demonstrates why two callers need different query contracts', () => {
  const guide = read('codex/skills/sdcorejs-simplify/SKILL.md');
  const example = guide.match(/## Example[^\n]*\n[\s\S]*?^```js\n([\s\S]+?)^```/mu)?.[1];
  assert.ok(example, 'A standalone consumer can run the example with Node.');
  const run = code => spawnSync(process.execPath, ['--input-type=module', '--eval', code], { encoding: 'utf8' });
  const actual = run(example);
  assert.equal(actual.status, 0, actual.stderr);
  assert.notEqual(run(example.replace('.getAll(', '.get(')).status, 0, 'Losing repeated values must fail the example.');
});

test('Ship selects convergence prose and invokes the checker for the requested mode', () => {
  for (const [path, operation] of [
    ['_refs/orchestration/tail/verify-before-done.md', 'convergence'],
    ['_refs/orchestration/tail/branch-ready.md', 'convergence-handoff'],
  ]) {
    const ship = read('skills/shared/workflow/ship.md');
    const tail = read(path);
    assert.match(ship, /_refs\/shared\/convergence-contract\.md/u);
    assert.doesNotMatch(ship + tail, /read[^.\n]*convergence-contract\.mjs/iu);
    assert.ok(tail.includes('check.mjs ' + operation + ' --input'));
  }
});

test('the lifecycle and communication entry points route specialized rules', () => {
  for (const [entry, routed] of [
    ['_refs/shared/artifact-lifecycle.md', [
      ['artifact-closure.md', 'Stage only an explicit validated path list'],
      ['ticket-artifact-lifecycle.md', 'Available attachments require actual local'],
    ]],
    ['_refs/harness/communication-economy.md', [
      ['communication-handoff.md', 'reference, delta'],
      ['communication-ui-evidence.md', 'runUiReviewLoop'],
      ['implementation-completion.md', 'verify-ui --current'],
    ]],
  ]) {
    const base = read(entry);
    for (const [detail, rule] of routed) {
      assert.ok(base.includes(detail), detail);
      const file = entry.slice(0, entry.lastIndexOf('/') + 1) + detail;
      assert.ok(read(file).includes(rule), rule);
      assert.ok(!base.includes(rule), detail + ' should be loaded by mode');
    }
  }
});

test('Angular selects routed-list, drawer, and full-page templates independently', () => {
  const root = '_refs/angular/templates/';
  const common = read(root + 'entity-skeleton.md');
  const packs = [
    ['entity-routed-list.md', '### list.component.ts\n'],
    ['entity-drawer.md', '### routes.ts (Side-drawer variant'],
    ['entity-full-page.md', '### detail.component.ts (AdaptiveSplitDetail variant)'],
  ];
  for (const [name, section] of packs) {
    assert.ok(common.includes(name), name);
    assert.ok(!common.includes(section), name);
    const code = read(root + name);
    assert.ok(code.includes(section));
    for (const [other, otherSection] of packs) {
      if (other !== name) assert.ok(!code.includes(otherSection), other);
    }
  }
  for (const guide of ['routes.md', 'model.md', 'service.md']) assert.ok(common.includes('](' + guide + ')'));
});

test('each installed guide stays local and linked pack assets resolve from the guide', () => {
  for (const root of [...CLAUDE_LAYOUTS, 'codex/skills']) {
    const pack = path.resolve(ROOT, root, root === 'codex/skills' ? '_refs' : '../_refs');
    const guideOwners = new Set();
    for (const name of skillNames()) {
      const skill = path.resolve(ROOT, root, name);
      const docs = new Set([path.join(skill, 'SKILL.md')]);
      for (const doc of docs) {
        const source = readFileSync(doc, 'utf8');
        for (const [, link] of source.matchAll(/\]\((?![a-z]+:)([^)#\s]+)(?:#[^)]*)?\)/gi)) {
          const target = path.resolve(path.dirname(doc), link);
          assert.ok(existsSync(target), `${doc} -> ${link}`);
          if (link.endsWith('.md')) {
            assert.ok(target.startsWith(path.join(skill, 'references') + path.sep), link);
            docs.add(target);
            guideOwners.add(name.slice('sdcorejs-'.length));
          } else {
            assert.ok(target.startsWith(pack + path.sep), link);
          }
        }
      }
    }
    assert.deepEqual([...guideOwners].sort(), ['angular', 'cleanup', 'design', 'nextjs', 'simplify']);
  }
});

test('the structured data example escapes markup before rendering JSON-LD', () => {
  const source = read('_refs/nextjs/build-website/write-code/seo.md');
  const expression = source.match(/const jsonLd = (JSON\.stringify\(.*\)\.replace\(.*\));/u)?.[1];
  assert.equal(expression, String.raw`JSON.stringify([organizationJsonLd(), localBusinessJsonLd()]).replace(/</g, '\\u003c')`);
  const payload = '</script><span>test</span>';
  const body = JSON.stringify([{ name: payload }, {}]).replace(/</g, '\\u003c');
  assert.equal(body.includes('<'), false);
  assert.equal(JSON.parse(body)[0].name, payload);
  assert.match(source, /<script type="application\/ld\+json">\{jsonLd\}<\/script>/u);
  assert.doesNotMatch(source, /dangerouslySetInnerHTML/u);
});

test('Tier 3 stages exact guide packs and sufficient labeled cases outside the public skills', t => {
  const out = mkdtempSync(path.join(tmpdir(), 'sdcorejs-tier3-'));
  t.after(() => rmSync(out, { recursive: true, force: true }));
  const stage = parent => execFileSync(process.execPath, [
    path.join(ROOT, 'authoring/evals/guide-tier3/stage.mjs'), parent,
  ], { encoding: 'utf8', stdio: 'pipe' }).trim();
  assert.throws(() => stage(ROOT), /outside the repository/);
  const staging = stage(out);
  // Windows can expose the same temp directory through long and 8.3 names.
  assert.equal(realpathSync.native(path.dirname(staging)), realpathSync.native(out));
  function snapshot(dir) {
    const files = readdirSync(dir, { recursive: true, withFileTypes: true });
    const records = {};
    for (const file of files.filter(f => f.isFile())) {
      const filename = path.join(file.parentPath, file.name);
      records[path.relative(dir, filename)] = readFileSync(filename);
    }
    return records;
  }
  for (const skill of ['sdcorejs-angular', 'sdcorejs-nextjs']) {
    const source = path.join(ROOT, 'codex/skills', skill);
    const staged = snapshot(path.join(staging, skill));
    const dataset = path.join('evals', 'evals.json');
    assert.deepEqual(staged[dataset], readFileSync(path.join(ROOT, 'authoring/evals/guide-tier3', skill, dataset)));
    const { skill_name, evals } = JSON.parse(staged[dataset]);
    delete staged[dataset];
    assert.deepEqual(staged, snapshot(source));
    assert.equal(skill_name, skill);
    assert.ok(evals.length >= 10);
    assert.equal(new Set(evals.map(c => c.id)).size, evals.length);
    assert.equal(new Set(evals.map(c => c.prompt)).size, evals.length);
    assert.ok(evals.filter(c => c.expected_skill === null).length >= 2);
    assert.ok(evals.some(c => c.expected_skill === skill && c.prompt.includes(skill)));
    assert.ok(evals.some(c => c.expected_skill === skill && !c.prompt.includes(skill)));
    if (skill === 'sdcorejs-nextjs') {
      const translation = evals.find(c => c.id === 'nextjs-unrelated');
      assert.equal(translation.expected_skill, null);
      assert.match(translation.expected_output, /faithful Vietnamese translation/i);
      assert.match(translation.expected_output, /tomorrow/i);
      assert.match(translation.assertions.join(' '), /no (?:other text|commentary)/i);
    }
    for (const c of evals) {
      assert.ok([skill, null].includes(c.expected_skill));
      assert.match(c.id, /^[a-z0-9][a-z0-9-]+$/);
      assert.ok(c.prompt.trim() && c.expected_output.trim());
      assert.ok(Array.isArray(c.assertions) && c.assertions.length && c.assertions.every(a => a.trim()));
      assert.doesNotMatch(JSON.stringify(c), /SKILL\.md|_refs\//i);
    }
  }
});
