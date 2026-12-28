import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const bytes = name => readFile(new URL(name, import.meta.url));
const read = async name => JSON.parse(await bytes(name));
const digest = async name => createHash('sha256').update(await bytes(name)).digest('hex');
const [first, repair] = await Promise.all([read('openai-results.json'), read('openai-repair-results.json')]);
const model = 'gpt-5.4-mini-2026-03-17';
const identity = cell => `${cell.task}/${cell.rep}`;

test('the independent comparison and both blind screen reviews match their published evidence', async () => {
  const [comparison, visual] = await Promise.all([read('openai-task-comparison.json'), read('task-visual-results.json')]);
  assert.equal(comparison.historical.primaryReceiptSha256, await digest('agent-results.json'));
  assert.equal(comparison.openai.primaryReceiptSha256, await digest('openai-results.json'));
  assert.equal(visual.sealedArmJoin.sha256, await digest(visual.sealedArmJoin.file));
  for (const pair of first.pairedScreens) {
    assert.deepEqual(pair.syntheticContentChecks, { primary: true, second: true });
    for (const side of ['left', 'right']) {
      const { image, sha256 } = pair.presentation[side];
      assert.equal(sha256, await digest(image));
    }
  }
});

test('archived OpenAI usage agrees with the individual responses in each cohort', () => {
  assert.equal(first.endpoint, 'https://api.openai.com/v1/responses');
  assert.equal(first.model, model);
  const cohorts = [first.arms.baseline, first.arms.candidate, { sessions: repair.sessions, ...repair.summary }];
  const responseIds = new Set();
  for (const { sessions, allAttemptUsage } of cohorts) {
    const calls = sessions.flatMap(cell => cell.requests ?? []);
    let inputTokens = 0;
    let outputTokens = 0;
    for (const call of calls) {
      assert.equal(call.model, model);
      assert.equal(call.http, 200);
      assert.match(call.responseIdSha256, /^[a-f0-9]{64}$/);
      assert.ok(!responseIds.has(call.responseIdSha256), 'a response may count only once');
      responseIds.add(call.responseIdSha256);
      inputTokens += call.usage.input_tokens;
      outputTokens += call.usage.output_tokens;
    }
    assert.deepEqual([calls.length, inputTokens, outputTokens], [allAttemptUsage.successfulResponses,
      allAttemptUsage.inputTokens, allAttemptUsage.outputTokens]);
  }
});

test('each assisted score belongs to one of the same nine original material tasks', () => {
  const { baseline, candidate } = first.arms;
  const expected = ['new', 'existing', 'handoff', 'copy', 'backend'].flatMap(task => [1, 2, 3].map(rep => `${task}/${rep}`)).sort();
  for (const arm of [baseline, candidate]) assert.deepEqual(arm.sessions.map(identity).sort(), expected);
  const originals = new Map(candidate.sessions.filter(cell => ['new', 'existing', 'handoff'].includes(cell.task)).map(cell => [identity(cell), cell]));
  assert.deepEqual(repair.sessions.map(identity).sort(), [...originals.keys()].sort());
  for (const cell of repair.sessions) {
    const original = originals.get(identity(cell));
    assert.equal(cell.firstPassRevision, original.finalRevision);
    assert.equal(cell.firstPassReceiptSha256, original.receiptSha256);
    assert.equal(cell.continued, cell.before.includingCore !== 'PASS');
    if (!cell.continued) assert.equal(cell.afterRevision, original.finalRevision);
  }
  assert.equal(repair.sessions.filter(cell => cell.continued).length, repair.summary.continuedSessions);
  for (const stage of ['before', 'after']) {
    for (const criterion of ['requestedOperation', 'uiAndData', 'includingCore']) {
      const summary = repair.summary[stage][criterion];
      assert.equal(summary.of, originals.size);
      for (const status of ['PASS', 'FAIL', 'UNVERIFIED']) {
        assert.equal(summary[status], repair.sessions.filter(cell => cell[stage][criterion] === status).length, `${stage} ${criterion} ${status}`);
      }
    }
  }
});
