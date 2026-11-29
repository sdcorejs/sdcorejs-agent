import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const [baselineRoot, candidateRoot, tokenizerPrefix] = process.argv.slice(2);
assert.ok(baselineRoot && candidateRoot && tokenizerPrefix,
  'Usage: node source-tokens.mjs <1.1.0-skills-root> <candidate-skills-root> <js-tiktoken-prefix>');
const requireTokenizer = createRequire(resolve(tokenizerPrefix, 'package.json'));
const version = JSON.parse(readFileSync(resolve(tokenizerPrefix, 'node_modules/js-tiktoken/package.json'), 'utf8')).version;
const encoding = 'o200k_base';
const encoder = requireTokenizer('js-tiktoken').getEncoding(encoding);

const skill = name => `sdcorejs-${name}/SKILL.md`;
const paths = {
  dispatch: skill('using-skills'), plan: skill('plan'), execute: skill('execute-plan'),
  angular: skill('angular'), next: skill('nextjs'), design: skill('design'), test: skill('test'),
  review: skill('review'), ship: skill('ship'), nest: skill('nestjs'),
  runtime: '_refs/shared/runtime-protocols.md', architecture: '_refs/shared/frontend-architecture.md',
  uiIndex: '_refs/design/uiux/index.md', ui: '_refs/shared/ui-self-review.md',
  input: '_refs/angular/write-code/input-analysis.md', styles: '_refs/angular/styling.md',
  coreReview: '_refs/angular/review-code.md', handoff: '_refs/shared/ui-handoff-fidelity.md',
  map: '_refs/shared/validation-map.md', evidence: '_refs/shared/test-ui-evidence.md',
  finish: '_refs/shared/finish-gate.md', verify: '_refs/orchestration/tail/verify-before-done.md',
  branch: '_refs/orchestration/tail/branch-ready.md',
};

function measure(path) {
  const bytes = readFileSync(path);
  return {
    tokens: encoder.encode(bytes.toString('utf8'), [], []).length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  };
}

const sources = {};
for (const [id, path] of Object.entries(paths)) {
  const oldPath = join(baselineRoot, path);
  const baseline = id === 'ui' && !existsSync(oldPath) ? null : measure(oldPath);
  const candidate = measure(join(candidateRoot, path));
  sources[id] = { path, baseline, candidate, delta: candidate.tokens - (baseline?.tokens ?? 0) };
}
assert.equal(sources.ui.baseline, null, 'The 1.1.0 baseline predates ui-self-review.md');

// Each list represents the relevant whole files read once in this scenario.
const scenarios = [
  ['bootstrap', ['dispatch', 'runtime'], []],
  ['direct_backend', ['nest', 'finish'], []],
  ['governed_backend', ['plan', 'execute', 'nest', 'test', 'review', 'ship', 'map', 'finish', 'verify', 'branch'], []],
  ['direct_next_ui', ['next', 'uiIndex'], ['ui']],
  ['direct_core_ui', ['angular', 'uiIndex', 'input', 'styles'], ['ui']],
  ['generic_frontend', ['execute', 'architecture'], ['ui']],
  ['ui_runtime', ['plan', 'execute', 'next', 'uiIndex', 'test', 'review', 'ship', 'map', 'finish', 'verify', 'branch'], ['ui', 'evidence']],
  ['handoff_runtime', ['angular', 'input', 'styles', 'uiIndex', 'test', 'review', 'ship', 'handoff', 'evidence', 'map', 'finish', 'verify', 'branch'], ['ui']],
];
const total = (ids, side) => ids.reduce((sum, id) => sum + sources[id][side].tokens, 0);
const groups = {};
for (const [id, shared, candidateOnly] of scenarios) {
  const baseline = total(shared, 'baseline');
  const candidate = total([...shared, ...candidateOnly], 'candidate');
  groups[id] = { shared, candidate_only: candidateOnly, baseline, candidate, delta: candidate - baseline };
}

console.log(JSON.stringify({
  measurement: 'Source tokens for the listed Codex reads. The runtime scenarios include whole conditional references. Provider, message, project, tool and output tokens are outside this measure.',
  tokenizer: { package: 'js-tiktoken', version, encoding }, groups, sources,
}, null, 2));
