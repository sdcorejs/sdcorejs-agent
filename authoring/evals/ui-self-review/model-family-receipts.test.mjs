import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const file = name => readFileSync(new URL(name, import.meta.url));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const reg = JSON.parse(file('model-family-registration.json'));
const results = JSON.parse(file('model-family-results.json'));
const models = ['gpt-6-luna', 'gpt-6.2-sol', 'gpt-6.2-astra'];
const nanos = usd => Math.round(Number(usd) * 1e9);
const identity = row => [row.cohort, row.case, row.model, row.arm, row.rep].join('-');

test('the paired study retains every registered model, task and optional cohort', () => {
  assert.equal(results.registrationSha256, 'e4fbc7bfb492ceccd2d4abf539f96396c8d6bda74fdd99fd5031e725f7497da0');
  assert.equal(results.registrationFileSha256, hash(file('model-family-registration.json')));
  assert.equal(results.pricesSha256, hash(file('model-family-prices.json')));
  for (const [name, digest] of Object.entries(reg.methodFiles)) assert.equal(hash(file(name)), digest, name);
  assert.equal(reg.packs.A.sha, 'de6ab3ae7f3a33ad158f21b4700d0baf2b15bd4d');
  assert.equal(reg.packs.B.sha, '8264d197c2683120a2d99218998e7ce5c84e2098');
  assert.notEqual(reg.packs.A.treeSha256, reg.packs.B.treeSha256);
  assert.equal(results.rows.length, new Set(results.rows.map(identity)).size);
  const mandatory = results.rows.filter(row => row.cohort === 'registered');
  assert.deepEqual(mandatory.map(identity).sort(), reg.schedule.map(identity).sort());
  assert.equal(mandatory.length, 36);
  const { portable, repeat } = results.funding;
  const portableSchedule = Number(portable.headroomUSD) >= Number(reg.portableMinimumUSD) ? reg.possiblePortable : [];
  const repeatModels = Number(repeat.headroomUSD) >= Number(reg.repeatAllMinimumUSD) ? models
    : Number(repeat.headroomUSD) >= Number(reg.repeatLunaSolMinimumUSD) ? models.slice(0, 2) : [];
  assert.deepEqual(portable.schedule.map(identity).sort(), portableSchedule.map(identity).sort());
  const repeatSchedule = reg.possibleRepeat.filter(cell => repeatModels.includes(cell.model));
  assert.deepEqual(repeat.schedule.map(identity).sort(), repeatSchedule.map(identity).sort());
  assert.deepEqual(results.rows.map(identity).sort(), [...reg.schedule, ...portableSchedule, ...repeatSchedule].map(identity).sort());
  for (const model of models) {
    for (const name of [...reg.primaryCases, reg.transferCase, ...reg.controlCases]) {
      const pair = mandatory.filter(row => row.case === name && row.model === model);
      assert.deepEqual(pair.map(row => row.arm).sort(), ['A', 'B']);
    }
  }
  for (const row of results.rows) {
    assert.equal(row.id, identity(row));
    assert.ok(['registered', 'portable', 'repeat'].includes(row.cohort));
    if (row.cohort === 'portable') assert.deepEqual([row.arm, row.case], ['B', 'existing']);
    if (row.cohort === 'repeat') assert.ok(reg.primaryCases.includes(row.case));
    if (row.final?.scores.full === 'PASS') assert.equal(row.final.scores.operation, 'PASS');
  }
});

test('the receiving tests and selected-state examples use the registered Chromium grader', () => {
  const calibration = JSON.parse(file('model-family-grade-calibration.json'));
  for (const [name, digest] of Object.entries(calibration.sources)) assert.equal(hash(file(name)), digest, name);
  assert.equal(calibration.sources['model-family-grade.py'], reg.methodFiles['model-family-grade.py']);
  for (const control of [...calibration.focused, ...calibration.chosenAfterFocusMoves]) {
    assert.equal(control.observed, control.expected, control.control);
  }
  for (const control of [...calibration.endToEnd, calibration.additionalAlternateMarkupReplay]) {
    assert.equal(control.scores.full, control.expectedFull, control.control);
  }
  assert.ok(calibration.chosenAfterFocusMoves.some(c => c.control === 'shared-tint' && c.expected === 'FAIL'));
  assert.ok(calibration.chosenAfterFocusMoves.some(c => c.control === 'chosen-summary' && c.expected === 'PASS'));
});

test('the public guide token measurement belongs to the tested distribution', () => {
  const counts = JSON.parse(file('model-family-guide-tokens.json'));
  const { publicPackage } = JSON.parse(file('model-family-audit.json'));
  assert.equal(counts.sourceCommit, reg.packs.B.sha);
  assert.equal(publicPackage.commit, counts.sourceCommit);
  assert.equal(counts.guideSha256, publicPackage.guideSha256);
  assert.equal(counts.generations, 0);
  for (const name of models) {
    const cell = counts.models[name];
    assert.equal(cell.incrementAfterLabel, cell.withGuide.inputTokens - cell.withLabel.inputTokens);
    assert.equal(cell.incrementWithLabel, cell.withGuide.inputTokens - cell.baseline.inputTokens);
  }
});

test('metered responses and outstanding reservations reconcile under the shared and per-cell caps', () => {
  const { ledger } = results;
  const price = JSON.parse(file('model-family-prices.json')).rates;
  const responses = new Set(results.smoke.flatMap(probe => probe.responseSha256));
  const reservations = new Set();
  let metered = results.smoke.reduce((sum, probe) => sum + nanos(probe.costUSD), 0);
  let pending = 0;
  assert.deepEqual(results.smoke.map(probe => probe.model).sort(), [...models].sort());
  assert.ok(metered <= nanos(reg.smokeMaxUSD));
  assert.equal(ledger.ceilingUSD, 8.75);
  for (const row of results.rows) {
    const tariff = Object.fromEntries(Object.entries(price[row.model]).map(([name, dollars]) => [name, Number(dollars) * 1000]));
    let cost = 0;
    for (const call of row.requests) {
      assert.equal(call.requestedModel, row.model);
      assert.ok(call.model === row.model || call.model.startsWith(row.model + '-'));
      assert.equal(call.tier, 'default');
      assert.equal(responses.has(call.responseSha256), false);
      assert.equal(reservations.has(call.reservation), false);
      responses.add(call.responseSha256);
      reservations.add(call.reservation);
      const { input_tokens: input, output_tokens: output, input_tokens_details: details = {} } = call.usage;
      const read = details.cached_tokens ?? 0;
      const written = details.cache_write_tokens ?? input - read;
      const charge = (input - read - written) * tariff.input + read * tariff.cached + written * tariff.write30m + output * tariff.output;
      assert.ok(input >= read + written && input <= call.inputBound && output <= call.cap);
      assert.equal(charge, nanos(call.costUSD));
      assert.ok(charge <= call.inputBound * tariff.write30m + call.cap * tariff.output);
      cost += charge;
    }
    const unsettled = nanos(row.pendingUSD);
    assert.equal(nanos(row.costUSD), cost + unsettled);
    assert.ok(nanos(row.costUSD) <= nanos(reg.cellLimits[row.model][row.case].cell_usd), row.id);
    metered += cost;
    pending += unsettled;
  }
  assert.equal(metered + pending, nanos(ledger.accountedUSD));
  assert.equal(pending, nanos(ledger.pendingUSD));
  assert.equal(responses.size + ledger.pendingCount, ledger.generationCount);
  assert.ok(metered + pending <= nanos(reg.absoluteUSD));
});

test('first runnable evidence, all proposals and final decisions retain separate denominators', () => {
  for (const row of results.rows) {
    const claims = row.proposals.filter(proposal => proposal.status === 'complete');
    assert.equal(row.rawComplete, claims.length, row.id);
    assert.equal(row.falseRaw, claims.filter(proposal => !proposal.passing).length);
    const accepted = row.final?.changed === true && row.final.scores.full === 'PASS';
    assert.equal(row.falseIssued, row.issued === 'complete' && !accepted);
    const rounds = row.native.reduce((sum, run) => sum + run.repairs, 0);
    assert.ok(rounds <= 2, row.id);
    if (row.cohort === 'portable') assert.equal(row.native.length, 0);
  }
  for (const arm of ['A', 'B']) {
    const rows = results.rows.filter(row => row.cohort === 'registered' && row.arm === arm && reg.primaryCases.includes(row.case));
    const summary = results.summary.registered[arm].warehouse;
    for (const phase of ['first', 'final']) {
      const hits = rows.filter(row => row[phase]?.changed && row[phase].scores.full === 'PASS').length;
      assert.deepEqual([summary[phase].full.hits, summary[phase].full.n], [hits, 9]);
    }
    assert.equal(summary.issuedComplete + summary.issuedPartial + summary.noIssuedDecision, 9);
  }
});

test('the six rendered angular examples are bound to their final receiving-project revisions', () => {
  const manifest = JSON.parse(file('model-family-screens/manifest.json'));
  assert.deepEqual([manifest.route, manifest.fixture, manifest.contentWidthCssPx], ['/orders', 'catalog', 470]);
  const rows = results.rows.filter(row => row.cohort === 'registered' && row.case === 'existing');
  assert.deepEqual(manifest.screens.map(screen => screen.cell).sort(), rows.map(row => row.id).sort());
  for (const screen of manifest.screens) {
    const row = rows.find(r => r.id === screen.cell);
    assert.equal(screen.source, row.final.source);
    assert.equal(hash(file('model-family-screens/' + screen.file)), screen.imageSha256);
  }
});
