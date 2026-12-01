import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const file = name => readFileSync(new URL(name, import.meta.url));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const read = name => JSON.parse(file(name));
const reg = read('ui-field-transfer-registration.json');
const previous = read('model-family-results.json');
const results = read('ui-field-transfer-results.json');
const nanos = usd => Math.round(Number(usd) * 1e9);
const accepted = row => row.final?.changed && row.final.scores.full === 'PASS';

test('all 30 matched cases use the registered input, package and model', () => {
  assert.equal(results.registrationFileSha256, '96ce7c876992cff380244df849be0bc78a15e6e4cbccdd81ec1e1b3c4f1d12dc');
  assert.equal(results.registrationFileSha256, digest(file('ui-field-transfer-registration.json')));
  assert.equal(reg.priorResultsSha256, digest(file('model-family-results.json')));
  assert.equal(results.originalResultSha256, reg.priorResultsSha256);
  assert.equal(results.classificationCodebookSha256, digest(file('ui-field-transfer-text-codebook.md')));
  assert.equal(reg.packs.B.sha, '8264d197c2683120a2d99218998e7ce5c84e2098');
  assert.equal(reg.packs.C.sha, '5a296091aaf726e3d0cdd11198d19fee0ba13e8e');
  for (const [name, sha] of Object.entries(reg.methodFiles)) assert.equal(digest(file(name)), sha, name);
  assert.equal(results.rows.length, 30);
  assert.deepEqual(results.rows.map(row => row.id), reg.schedule.map(row => row.id));
  assert.equal(new Set(results.rows.map(row => row.id)).size, 30);
  for (const row of results.rows) {
    const pair = results.rows.find(other => other.case === row.case && other.model === row.model &&
      other.cohort === row.cohort && other.rep === row.rep && other.arm !== row.arm);
    assert.ok(pair);
    assert.equal(pair.seed, row.seed);
    assert.deepEqual(reg.resources[pair.id], reg.resources[row.id]);
    if (row.cohort === 'portable') assert.equal(row.native.length, 0);
    assert.equal(row.falseIssued, row.issued === 'complete' && !accepted(row));
    assert.deepEqual(row.proposals.map(p => [p.turn, p.position]), row.proposals.map(p => [p.turn, p.position])
      .sort(([ta, pa], [tb, pb]) => ta - tb || pa - pb));
    const first = row.proposals.find(p => p.status === 'complete');
    assert.equal(row.firstComplete?.source, first?.source);
  }
});

test('each panel reports its matched final implementations independently of completion claims', () => {
  for (const [name, size] of [['native', 9], ['portable', 3], ['luna-repeat', 3]]) {
    const panel = results.panels[name];
    const cells = results.rows.filter(r => r.cohort === name);
    for (const arm of ['B', 'C']) {
      const side = cells.filter(r => r.arm === arm);
      assert.equal(side.length, size);
      assert.equal(panel[arm].final.full.hits, side.filter(accepted).length);
      assert.equal(panel[arm].falseIssued, side.filter(r => r.falseIssued).length);
    }
    assert.equal(Object.values(panel.paired).reduce((a, b) => a + b, 0), size);
  }
});

test('the picker examples show the same catalog state on each recorded final revision', () => {
  const images = read('model-family-screens/picker-manifest.json');
  assert.deepEqual([images.route, images.fixture, images.contentWidthCssPx], ['/pick', 'catalog', 470]);
  for (const arm of ['B', 'C']) {
    const id = 'field-native-new-gpt-6-luna-' + arm + '-1';
    const screen = images.screens.find(entry => entry.cell === id);
    const result = results.rows.find(row => row.id === id);
    assert.equal(screen.source, result.final.source);
    assert.equal(digest(file('model-family-screens/' + screen.file)), screen.imageSha256);
  }
});

test('the blind browser and visible completion judgments bind to the analyzed sessions', () => {
  assert.equal(results.gradeSealSha256, digest(file('ui-field-transfer-grade-blind.json')));
  assert.equal(results.textSealSha256, digest(file('ui-field-transfer-text-judgments.json')));
  const pricing = read('ui-field-transfer-guide-tokens.json');
  const previousGuide = read(pricing.priorGuideReceipt);
  assert.equal(pricing.sourceCommit, reg.packs.C.sha);
  for (const [model, measurement] of Object.entries(pricing.models)) {
    assert.equal(measurement.withPriorGuide, previousGuide.models[model].withGuide.inputTokens);
    assert.equal(measurement.withRevisedGuide - measurement.withPriorGuide, 18);
  }
});

test('the earlier study and the fresh response usage reconcile to the same dollar limit', () => {
  const { ledger } = results;
  const tariffs = read('model-family-prices.json').rates;
  const seen = new Set(previous.smoke.flatMap(p => p.responseSha256));
  for (const row of previous.rows) for (const req of row.requests) seen.add(req.responseSha256);
  assert.equal(seen.size, previous.ledger.generationCount - previous.ledger.pendingCount);
  let incremental = 0;
  for (const row of results.rows) {
    const rates = Object.fromEntries(Object.entries(tariffs[row.model]).map(([key, rate]) => [key, Number(rate) * 1000]));
    let amount = nanos(row.pendingUSD);
    for (const req of row.requests) {
      assert.equal(req.requestedModel, row.model);
      assert.ok(!seen.has(req.responseSha256));
      seen.add(req.responseSha256);
      const { input_tokens: input, output_tokens: output, input_tokens_details: details = {} } = req.usage;
      const readTokens = details.cached_tokens ?? 0;
      const writtenTokens = details.cache_write_tokens ?? input - readTokens;
      const cost = rates.input * (input - readTokens - writtenTokens) + rates.cached * readTokens +
        rates.write30m * writtenTokens + rates.output * output;
      assert.equal(nanos(req.costUSD), cost);
      amount += cost;
    }
    assert.equal(amount, nanos(row.costUSD));
    assert.ok(amount <= nanos(reg.resources[row.id].cell_usd));
    incremental += amount;
  }
  assert.equal(nanos(ledger.incrementalAccountedUSD), incremental);
  assert.equal(nanos(ledger.accountedUSD), incremental + nanos(previous.ledger.accountedUSD));
  assert.equal(ledger.generationCount, seen.size + ledger.pendingCount);
  assert.ok(incremental <= nanos(reg.incrementalMaximumUSD));
  assert.ok(nanos(ledger.accountedUSD) <= nanos(reg.sharedMaximumUSD));
});
