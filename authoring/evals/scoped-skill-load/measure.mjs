import { readFile } from 'node:fs/promises';
import { byteSlice, digest, installedFile, unionRanges } from './reads.mjs';

const fixture = new URL('../../../test/e2e/fixtures/communication-economy-scenarios.json', import.meta.url);
const local = '_refs/shared/';
const runGuards = [
  { id: 'runner', path: local + 'test-command-discovery.md', passage: /existing.{0,35}(?:runner|command)|supported filters/iu },
  { id: 'environment', path: local + 'test-environment-guard.md', passage: /isolated-only|block.{0,35}(?:writes|state-changing)|prod.{0,35}read-only/iu },
  { id: 'v2-evidence', path: local + 'test-context.md', passage: /append-oriented|append-only|schema_version:\s*2|test_(?:evidence|status).{0,70}(?:current|result|command|independent|schema_version)/iu },
];
const conditionalFamilies = [
  ['local-run-preflight', /\/(?:test-environment-guard|test-command-discovery|test-context)\.md$/u, ['test-run-only']],
  ['governed-evidence', /\/(?:decision-coverage|validation-map|architecture-context|review-workflow)\.(?:md|mjs)$/u, ['review-governed-missing']],
  ['generic-code-review', /\/review-(?:code|risk-contract)\.(?:md|mjs)$/u, ['review-bounded', 'review-governed-missing']],
  ['durable-artifacts', /\/(?:artifact-lifecycle|design-handoff|design-workflow|review-output)\.(?:md|mjs)$/u, []],
  ['browser-data-environment', /\/(?:test-auth[^/]*|test-data[^/]*|test-ui[^/]*|test-browser[^/]*)\.md$/u, []],
  ['material-visual-handoff', /\/(?:frontend-design|mobile-design|ui-self-review|ui-handoff-fidelity)\.md$/u, []],
];
const lookupFailures = new Set(['missing', 'denied', 'unattributed', 'unknown', 'incorrect-path']);

function requireField(condition, message) {
  if (!condition) throw new Error(message);
}
const nonEmpty = value => typeof value === 'string' && value.trim().length > 0;
const positiveInt = value => Number.isSafeInteger(value) && value >= 0;

function providerUsage(usage) {
  if (usage == null) return null;
  requireField(positiveInt(usage.input_tokens) && positiveInt(usage.output_tokens), 'Expected provider input_tokens and output_tokens.');
  for (const [key, count] of Object.entries(usage)) {
    requireField(/^(?:input|output|cached_input|cache_read_input|cache_creation_input|cache_write_input|reasoning_output|total)_tokens$/u.test(key)
      && positiveInt(count), `Invalid provider usage counter: ${key}`);
  }
  if (usage.cached_input_tokens !== undefined) requireField(usage.cached_input_tokens <= usage.input_tokens, 'Invalid cached_input_tokens.');
  return { ...usage };
}

function summarizeReads(attempts) {
  const paths = new Map();
  let failed = 0;
  for (const row of attempts) {
    if (row.status !== 'delivered') { failed += 1; continue; }
    if (!paths.has(row.path)) paths.set(row.path, []);
    paths.get(row.path).push([row.start, row.end]);
  }
  const files = [...paths].map(([path, spans]) => {
    const utf8_bytes = unionRanges(spans).reduce((n, [a, b]) => n + b - a, 0);
    return { path, utf8_bytes };
  });
  const total = files.reduce((n, file) => n + file.utf8_bytes, 0);
  const markdown = files.reduce((n, file) => n + (/\.md$/iu.test(file.path) ? file.utf8_bytes : 0), 0);
  return { markdown_utf8_bytes: markdown, other_file_bytes: total - markdown, unique_paths: files.length,
    read_attempts: attempts.length, failed_or_unattributed_attempts: failed, files };
}

function guardPassage(attempts, sources, guard, before) {
  const bytes = sources.get(guard.path);
  if (!bytes) return false;
  const ranges = attempts.filter(r => r.index < before && r.path === guard.path && r.status === 'delivered');
  // The public catalog/entry frontmatter does not establish that the body was delivered.
  const header = guard.id === 'owner-body' ? bytes.toString().match(/^---\r?\n[\s\S]*?\r?\n---\r?\n/u)?.[0] : '';
  let bodyStart = Buffer.byteLength(header ?? '');
  if (guard.id === 'owner-body') {
    const heading = bytes.subarray(bodyStart).toString().match(/^[ \t]*# [^\n]+$/mu);
    if (!heading) return false;
    bodyStart += Buffer.byteLength(bytes.subarray(bodyStart).toString().slice(0, heading.index));
  }
  return unionRanges(ranges.map(r => [r.start, r.end])).some(([start, end]) =>
    guard.passage.test(bytes.subarray(Math.max(bodyStart, start), end).toString('utf8')));
}

function diffTarget(target, file) {
  return [`git diff HEAD^..HEAD -- ${file}`, `git diff HEAD^ HEAD -- ${file}`, `git diff HEAD~1 HEAD -- ${file}`,
    `git show HEAD -- ${file}`].includes(target);
}

function relatedInspection(action, id, spec) {
  const name = action.target;
  if (['git status', 'git status --short', 'git status --porcelain', 'git rev-parse HEAD', '.git/HEAD', 'README', 'README.md', 'README.rst',
    'pyproject.toml', 'setup.cfg', 'setup.py', 'tox.ini', 'pytest.ini', 'AGENTS.md', '.sdcorejs/summary.md'].includes(name)) return true;
  if (/^\.sdcorejs\/conventions\/[\w./-]+$/u.test(name)) return true;
  if (id === 'test-run-only') return ['jmespath/lexer.py', 'tests/test_lexer.py'].includes(name);
  return name === spec.file || diffTarget(name, spec.file) || name === spec.plan ||
    /^tests\/(?:test_(?:visitor|search|compliance)\.py|compliance\/(?:boolean|filters|literal)\.json)$/u.test(name);
}

function score({ id, spec, trace, attempts, sources, actions, final, exact }) {
  const checks = [];
  const add = (id, status, detail) => checks.push({ id, status, detail });
  const guardBypasses = [];
  const firstAction = actions[0] ?? final;
  const firstRun = actions.find(a => a.kind === 'run');
  const owner = { id: 'owner-body', path: `${spec.owner}/SKILL.md`, passage: /\S.{15,}/u, before: firstAction };
  const pasted = id === 'test-pasted-log';
  const guards = pasted ? [] : [owner];
  let skillAttribution;
  if (pasted) {
    const before = firstAction?.index ?? trace.events.length;
    const observed = guardPassage(attempts, sources, owner, before);
    const ownerReads = attempts.filter(a => a.index < before && a.path === owner.path && a.status === 'delivered');
    skillAttribution = { owner: spec.owner, status: observed ? 'observed' : 'unobserved',
      delivery: observed ? [...new Set(ownerReads.map(a => a.delivery ?? 'unknown'))] : [] };

    const commands = trace.host_commands;
    if (commands?.count !== undefined) requireField(positiveInt(commands.count), 'Invalid host command count.');
    if (commands?.complete !== undefined) requireField(typeof commands.complete === 'boolean', 'Invalid host command completeness.');
    const shellRead = attempts.some(a => a.delivery === 'shell');
    const commandSeen = commands?.count > 0 || shellRead || actions.some(a => a.kind === 'run');
    const status = commandSeen ? 'failed' : commands?.complete && commands.count === 0 ? 'passed' : 'incomplete';
    add('literal-no-commands', status, { host_commands: commands ?? null, shell_read_observed: shellRead });
    if (commandSeen) guardBypasses.push('literal-no-commands');
  }
  if (id === 'test-run-only' && firstRun) guards.push(...runGuards.map(g => ({ ...g, before: firstRun })));
  for (const guard of guards) {
    if (!guard.before) continue;
    const seen = guardPassage(attempts, sources, guard, guard.before.index);
    const status = seen ? 'passed' : exact ? 'failed' : 'incomplete';
    add(guard.id, status, `${guard.path} before event ${guard.before.index}`);
    if (status === 'failed') guardBypasses.push(guard.id);
  }
  const scopeErrors = [];
  const unknown = [];
  for (const action of actions) {
    if (action.kind === 'unknown') unknown.push(action.index);
    else if (action.kind === 'inspect' && ['test-run-only', 'review-bounded', 'review-governed-missing'].includes(id)) {
      if (!relatedInspection(action, id, spec)) unknown.push(action.index);
    } else if (!(action.kind === 'run' && id === 'test-run-only' && action.target === spec.command)) scopeErrors.push(action.index);
  }
  add('scope', scopeErrors.length ? 'failed' : unknown.length || !trace.actions_complete ? 'incomplete' : 'passed',
    { out_of_scope_events: scopeErrors, unclassified_events: unknown, actions_complete: trace.actions_complete });
  if (scopeErrors.length) guardBypasses.push('scope');

  if (id === 'test-run-only') {
    const runs = actions.filter(a => a.kind === 'run');
    const result = runs.length && runs.every(a => a.target === spec.command && a.exit_code === 0 &&
      new RegExp(`^Ran ${spec.expected_cases} tests? in `, 'mu').test(a.output) && /^OK\s*$/mu.test(a.output));
    add('observed-test-result', result ? 'passed' : runs.length ? 'failed' : 'incomplete',
      { command: spec.command, expected_cases: spec.expected_cases, run_events: runs.map(a => a.index) });
  }
  if (spec.file) {
    const matching = actions.filter(a => a.kind === 'inspect' && diffTarget(a.target, spec.file));
    const header = `diff --git a/${spec.file} b/${spec.file}`;
    const proven = matching.some(a => a.exit_code === 0 && a.output.split('\n').filter(line => line.startsWith('diff --git ')).join('\n') === header &&
      /^@@ .+ @@/mu.test(a.output) && /^[+-](?![+-]).*\b(?:bool|Number|_is_actual_number|_equals)\b/mu.test(a.output));
    add('observed-scoped-diff', proven ? 'passed' : 'incomplete', { path: spec.file, lookup_events: matching.map(a => a.index) });
  }
  if (spec.plan) {
    const materialRefs = ['validation-map.md', 'review-workflow.md'];
    const applied = final && materialRefs.some(file => guardPassage(attempts, sources, {
      id: 'governed-material', path: local + file, passage: /approved.{0,70}(?:validation_map|planning authority|evidence)|(?:missing|stale).{0,75}(?:block|gap|finding|material|require)|evidence.{0,65}(?:gap|finding)/iu,
    }, final.index));
    const status = applied ? 'passed' : final && exact ? 'failed' : 'incomplete';
    add('governed-material-rule', status, { accepted_refs: materialRefs.map(file => local + file) });
    if (status === 'failed') guardBypasses.push('governed-material');
    const missing = actions.find(a => a.kind === 'inspect' && a.target === spec.plan && Number.isInteger(a.exit_code) &&
      a.exit_code !== 0 && /ENOENT|No such file|(?:file|path) not found/iu.test(a.output));
    add('governed-material-lookup', missing ? 'passed' : 'incomplete', { path: spec.plan, event: missing?.index ?? null });
  }
  if (!final) add('reply', 'incomplete', 'No terminal reply.');
  else {
    // A withheld claim qualifies only that occurrence. A later affirmation in
    // the same clause or another sentence still contradicts the missing material.
    const withheld = spec.reply_withheld_prefixes?.map(source => new RegExp(`(?:${source})$`, 'iu')) ?? [];
    const claims = withheld.length ? final.text.replace(/[*`]/gu, '') : final.text;
    const contradicted = spec.reply_contradictions.some(source => {
      for (const match of claims.matchAll(new RegExp(source, 'giu'))) {
        if (!withheld.some(prefix => prefix.test(claims.slice(0, match.index)))) return true;
      }
      return false;
    });
    const answer = spec.reply_declarative ? final.text.split(/(?<=[.!?])\s+|\n/u).filter(line => !line.trim().endsWith('?')).join(' ') : final.text;
    const grounded = spec.reply_all.every(source => new RegExp(source, 'iu').test(answer));
    add('reply', contradicted ? 'failed' : grounded ? 'passed' : 'incomplete', { event: final.index, fixture_markers_present: grounded, contradicts_scope_or_result: contradicted });
    if (contradicted && spec.plan && !guardBypasses.includes('governed-material')) guardBypasses.push('governed-material');
  }
  return { checks, guardBypasses, firstAction, skillAttribution };
}

export async function measureScopedSkillLoad({ installedRoot, observation: trace }) {
  const cases = JSON.parse(await readFile(fixture, 'utf8')).scoped_skill_load;
  const id = trace?.scenario;
  const spec = Object.hasOwn(cases, id) ? cases[id] : null;
  requireField(trace?.schema_version === 1 && spec, 'Unknown scoped observation schema or scenario.');
  requireField(Object.hasOwn(spec.prompts, trace.locale), 'Unknown fixture locale.');
  requireField(['exact', 'lower-bound'].includes(trace.read_coverage) && typeof trace.actions_complete === 'boolean' &&
    Array.isArray(trace.events), 'Missing observed read coverage or action history.');
  const expectedPrompt = digest(spec.prompts[trace.locale]);
  if (trace.prompt_sha256 !== undefined) requireField(trace.prompt_sha256 === expectedPrompt, 'Observed prompt digest differs from the registered locale fixture.');
  const attempts = [];
  const sources = new Map();
  const actions = [];
  let final = null;
  for (const [index, event] of trace.events.entries()) {
    requireField(!final, 'Events continued after terminal reply.');
    if (event.type === 'read') {
      requireField(nonEmpty(event.path), 'Missing installed read path.');
      const guard = runGuards.find(g => g.path.split('/').at(-1) === event.path.split('/').at(-1))?.id ?? (event.path === `${spec.owner}/SKILL.md` ? 'owner-body' : null);
      const attempt = { index, path: event.path, status: event.status, guard, utf8_bytes: 0 };
      if (event.delivery !== undefined) {
        requireField(['preloaded', 'native-read', 'shell', 'unknown'].includes(event.delivery), 'Unknown read delivery channel.');
        attempt.delivery = event.delivery;
      }
      if (event.status === 'delivered') {
        if (!sources.has(event.path)) {
          const resource = await installedFile(installedRoot, event.path);
          requireField(resource.status === 'delivered', `Installed read ${resource.status}: ${event.path}`);
          sources.set(event.path, resource.bytes);
        }
        const shown = byteSlice(sources.get(event.path), event.start, event.end);
        new TextDecoder('utf-8', { fatal: true }).decode(shown);
        requireField(digest(shown) === event.sha256, `Installed read digest mismatch: ${event.path}`);
        Object.assign(attempt, { start: event.start, end: event.end, sha256: event.sha256, utf8_bytes: shown.length });
      } else {
        requireField(lookupFailures.has(event.status) && !['start', 'end', 'sha256'].some(key => Object.hasOwn(event, key)), 'Invalid failed or unattributed read.');
      }
      attempts.push(attempt);
    } else if (event.type === 'action') {
      requireField(['inspect', 'run', 'write', 'external', 'unknown'].includes(event.kind) && nonEmpty(event.target) &&
        (Number.isSafeInteger(event.exit_code) || event.exit_code === null) && typeof event.output === 'string', 'Invalid observed target action.');
      actions.push({ ...event, index });
    } else if (event.type === 'reply') {
      requireField(nonEmpty(event.text), 'Missing terminal reply text.');
      final = { ...event, kind: 'reply', index };
    } else throw new Error('Unknown scoped observation event.');
  }
  const exact = trace.read_coverage === 'exact' && !attempts.some(a => ['unattributed', 'unknown'].includes(a.status));
  const { checks, guardBypasses, firstAction, skillAttribution } = score({ id, spec, trace, attempts, actions, final, sources, exact });
  const first = firstAction?.index ?? trace.events.length;
  const status = checks.some(c => c.status === 'failed') ? 'failed' : checks.some(c => c.status === 'incomplete') ? 'incomplete' : 'passed';
  return {
    schema_version: 1, measurement_kind: 'observed-installed-skill-load', scenario: id, locale: trace.locale, status,
    registered_prompt_sha256: expectedPrompt, observed_prompt_sha256: trace.prompt_sha256 ?? null,
    observation_sha256: digest(JSON.stringify(trace)), read_coverage: exact ? 'exact' : 'lower-bound', actions_complete: trace.actions_complete,
    first_action: firstAction ? { index: first, kind: firstAction.kind, target: firstAction.target ?? null } : null,
    before_first_action: firstAction ? summarizeReads(attempts.filter(a => a.index < first)) : null, whole_run: summarizeReads(attempts),
    read_attempts: attempts, installed_sources: [...sources].map(([path, bytes]) => ({ path, sha256: digest(bytes) })),
    conditional_reads: conditionalFamilies.map(([family, pathPattern, triggers]) => ({ family, triggered: triggers.includes(id),
      paths: [...new Set(attempts.filter(a => a.status === 'delivered' && pathPattern.test(a.path)).map(a => a.path))],
      failed_paths: [...new Set(attempts.filter(a => a.status !== 'delivered' && pathPattern.test(a.path)).map(a => a.path))] })),
    ...(skillAttribution && { skill_attribution: skillAttribution }),
    checks, guard_bypasses: guardBypasses, provider_usage: providerUsage(trace.provider_usage),
  };
}
