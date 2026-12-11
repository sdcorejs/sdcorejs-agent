import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const trials = JSON.parse(readFileSync(new URL('trials.json', import.meta.url)));
const summaries = {};
const seen = new Set();
let estimatedUsd = 0;
let uncachedCeilingUsd = 0;

for (const trial of trials) {
  const key = [trial.arm, trial.cohort, trial.case].join('/');
  assert.ok(!seen.has(key), key);
  seen.add(key);
  const folder = trial.cohort === 'calibration' ? 'calibration' : trial.cohort + '/frames';
  const image = readFileSync(new URL(folder + '/' + trial.case + '.png', import.meta.url));
  assert.equal(createHash('sha256').update(image).digest('hex'), trial.image_sha256, key);
  for (const grade of trial.grades) {
    for (const field of ['pass', 'false_positive', 'unsupported']) assert.equal(typeof grade[field], 'boolean', key);
  }
  assert.equal(trial.grades.length, 2);
  const pair = trial.grades;
  const passed = pair.every(g => g.pass === true);
  const falsePositive = pair.some(g => g.false_positive === true);
  const unsupported = pair.some(g => g.unsupported === true);
  const rowKey = trial.arm + '/' + trial.cohort;
  const row = summaries[rowKey] ??= { cases: 0, required: 0, fullySupported: 0, withFalseFinding: 0, withUnsupportedClaim: 0 };
  row.cases++;
  if (passed) row.required++;
  if (passed && !falsePositive && !unsupported) row.fullySupported++;
  if (falsePositive) row.withFalseFinding++;
  if (unsupported) row.withUnsupportedClaim++;
  const { input_tokens: input, output_tokens: output, input_tokens_details: { cached_tokens: cached } } = trial.usage;
  assert.ok(cached >= 0 && cached <= input);
  estimatedUsd += (2 * (input - cached) + 0.5 * cached + 8 * output) / 1e6;
  uncachedCeilingUsd += (2 * input + 8 * output) / 1e6;
}
assert.equal(seen.size, 76);
console.log(JSON.stringify({ summaries, estimatedUsd: Number(estimatedUsd.toFixed(6)),
  uncachedCeilingUsd: Number(uncachedCeilingUsd.toFixed(6)) }, null, 2));
