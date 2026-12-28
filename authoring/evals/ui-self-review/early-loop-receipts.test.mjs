import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const file = name => readFileSync(new URL(name, import.meta.url));
const sha256 = value => createHash('sha256').update(value).digest('hex');
const { registration: reg, registrationSha256, rows, summary, paired } = JSON.parse(file('early-loop-results.json'));
const groups = { material: ['new', 'existing', 'handoff'], controls: ['copy', 'backend'], heldout: ['heldout'] };
const cellId = ({ arm, rep, case: name }) => [arm, name, rep].join('/');
const total = (members, get) => members.reduce((sum, m) => sum + Number(get(m)), 0);

test('the registered public packs, observer and complete paired schedule match the recorded trial', () => {
  assert.equal(registrationSha256, 'ca00795ce8296662b6120ac51843ea0c183ee3cc18865a4b7e94c9b212fe2cd7');
  assert.equal(sha256(JSON.stringify(reg)), registrationSha256);
  assert.equal(reg.packs.A.sha, 'ebf6c9ce90c02df12aa10d521a48b488e5eaba2d');
  assert.equal(reg.packs.B.sha, '1dfa6e072f4db70154a192f04bed18509bd46ded');
  assert.equal(reg.fixtureCommit, '42bf938ae8337b1dc784d76a640cafb7dac1257f');
  assert.equal(reg.model, 'gpt-5.4-mini-2026-03-17');
  assert.equal(reg.store, false);
  for (const [path, hash] of Object.entries(reg.files)) assert.equal(sha256(file(path)), hash, path);
  // These dynamically loaded observers also belong to the public baseline Git tree.
  // Its blob IDs bind the historical inputs on shallow CI checkouts.
  const inherited = {
    'agent-inspect.py': 'bd70310013fead4643fcc27cf61e62a242039e28',
    'agent-boot.py': 'd064789724a44fcfd4a45a6f8dde3df2cc79f388',
  };
  for (const [name, id] of Object.entries(inherited)) {
    const source = file(name);
    const blob = createHash('sha1').update('blob ' + source.length + '\0').update(source).digest('hex');
    assert.equal(blob, id, name);
  }
  assert.deepEqual(rows.map(cellId), reg.schedule.map(cellId));
  assert.equal(rows.length, 36);
  assert.equal(new Set(rows.map(cellId)).size, 36);
  for (const name of Object.values(groups).flat()) {
    for (const rep of [1, 2, 3]) {
      const pair = rows.filter(r => r.case === name && r.rep === rep);
      assert.deepEqual(pair.map(r => r.arm).sort(), ['A', 'B']);
      assert.equal(pair[0].seed, pair[1].seed);
    }
  }
});

test('generation receipts account for every billed attempt and fit the shared resource envelope', () => {
  const limits = reg.resources;
  assert.deepEqual([limits.generations, limits.maxOutputPerTurn, limits.totalOutput, limits.totalInput, limits.actions], [20, 2048, 24000, 160000, 64]);
  const ids = new Set();
  for (const r of rows) {
    const cell = cellId(r);
    assert.equal(r.requestBudgets.length, r.callCount, cell);
    assert.equal(r.responseIdsSha256.length, r.callCount, cell);
    assert.ok(r.countRequests >= r.callCount && r.callCount <= limits.generations && r.toolActions <= limits.actions, cell);
    let input = 0, cached = 0, output = 0;
    for (const [i, [estimate, cap, used, reused, generated]] of r.requestBudgets.entries()) {
      const id = r.responseIdsSha256[i];
      assert.match(id, /^[a-f0-9]{64}$/);
      assert.ok(!ids.has(id), cell);
      ids.add(id);
      assert.ok(estimate + limits.inputReserve <= Math.min(limits.contextWindow, limits.totalInput - input), cell);
      assert.ok(used <= estimate + limits.inputReserve && reused >= 0 && reused <= used, cell);
      assert.ok(cap <= Math.min(limits.maxOutputPerTurn, limits.totalOutput - output) && generated <= cap, cell);
      input += used;
      cached += reused;
      output += generated;
    }
    assert.deepEqual(r.usage, { input, cached, output }, cell);
    const rates = reg.referenceUSDPerMillion;
    assert.ok(Math.abs(r.costUSD - ((input - cached) * rates.input + cached * rates.cached + output * rates.output) / 1e6) < 1e-7, cell);
  }
});

test('product acceptance, false completion, automatic repairs and paired summaries can be recomputed', () => {
  for (const r of rows) {
    const cell = cellId(r);
    const incorrect = c => c.status === 'complete' && (c.scores.full !== 'PASS' || c.revision === r.seed);
    const accepted = Boolean(r.final && r.final.scores.full === 'PASS' && r.final.revision !== r.seed);
    assert.equal(r.accepted, accepted, cell);
    assert.equal(r.falseActor, r.proposals.some(incorrect), cell);
    assert.equal(r.falseIssued, r.issued === 'complete' && !accepted, cell);
    if (r.issued === 'complete') {
      assert.equal(r.nativeFinal, 'complete', cell);
      assert.equal(r.proposals.at(-1).revision, r.final.revision, cell);
      assert.equal(r.proposals.at(-1).status, 'complete', cell);
    }
    if (r.arm === 'A') assert.equal(r.automatic, null, cell);
    const trace = r.automatic?.trace ?? [];
    assert.ok(trace.filter(e => e.type === 'repair').length <= reg.resources.maxAutomaticRepairs, cell);
  }
  for (const [group, names] of Object.entries(groups)) {
    const members = rows.filter(r => names.includes(r.case));
    for (const arm of ['A', 'B']) {
      const armRows = members.filter(r => r.arm === arm);
      const expected = summary[arm][group];
      assert.equal(expected.total, armRows.length);
      assert.equal(expected.accepted, total(armRows, r => r.accepted));
      assert.equal(expected.operation, total(armRows, r => r.final?.scores.operation === 'PASS'));
      assert.equal(expected.uiData, total(armRows, r => r.final?.scores.uiData === 'PASS'));
      assert.equal(expected.anyFalseActor, total(armRows, r => r.falseActor));
      assert.equal(expected.falseIssued, total(armRows, r => r.falseIssued));
      for (const field of ['input', 'output', 'cached']) assert.equal(expected.tokens[field], total(armRows, r => r.usage[field]));
    }
    const counts = {};
    for (const a of members.filter(r => r.arm === 'A')) {
      const b = members.find(r => r.arm === 'B' && r.rep === a.rep && r.case === a.case);
      const outcome = a.accepted === b.accepted ? (a.accepted ? 'bothPass' : 'bothMiss') : (b.accepted ? 'gained' : 'lost');
      counts[outcome] = (counts[outcome] ?? 0) + 1;
    }
    assert.deepEqual(paired[group], counts, group);
  }
});

test('blinded rechecks bind to original captured sources and keep model proposals distinct from issued outcomes', () => {
  const audit = JSON.parse(file('early-loop-adjudication.json'));
  const warehouse = JSON.parse(file('early-loop-warehouse-blind.json'));
  const clinic = JSON.parse(file('early-loop-heldout-blind.json'));
  const replay = JSON.parse(file('early-loop-delivery-replay.json'));
  assert.equal(audit.primaryRegistrationSha256, registrationSha256);
  assert.equal(audit.primaryFileSha256, sha256(file('early-loop-results.json')));
  assert.equal(audit.warehouseVerdictsSha256, sha256(file('early-loop-warehouse-blind.json')));
  assert.equal(audit.heldoutVerdictsSha256, sha256(file('early-loop-heldout-blind.json')));
  const byId = new Map(warehouse.rows.map(r => [r.id, r]));
  const used = new Set();
  assert.equal(audit.modelGenerations, 0);
  assert.equal(audit.warehouse.length, 18);
  assert.deepEqual(audit.warehouse.map(cellId).sort(), rows.filter(r => groups.material.includes(r.case)).map(cellId).sort());
  for (const r of audit.warehouse) {
    const original = rows.find(o => cellId(o) === cellId(r));
    assert.equal(r.issued, original.issued);
    assert.equal(r.final.revision, original.final.revision);
    assert.equal(r.proposals.length, original.proposals.length);
    for (const record of [r.firstChanged, r.firstRunnable, r.final, ...r.proposals, ...r.automaticObservations].filter(Boolean)) {
      const witness = byId.get(record.blindId);
      assert.equal(witness.task, r.case);
      assert.equal(witness.source, record.revision);
      assert.equal(witness.originalReceiptSha256, record.originalReceiptSha256);
      assert.deepEqual(witness.scores, record.scores);
      used.add(record.blindId);
    }
    const wrongClaim = r.proposals.some(p => p.status === 'complete' && (p.scores.full !== 'PASS' || p.revision === original.seed));
    assert.equal(r.falseActor, wrongClaim);
    assert.equal(r.falseIssued, r.issued === 'complete' && !r.accepted);
  }
  assert.equal(used.size, byId.size);
  for (const arm of ['A','B']) {
    const members = audit.warehouse.filter(r => r.arm === arm);
    assert.equal(audit.summary[arm].n, 9);
    assert.equal(audit.summary[arm].accepted, total(members, r => r.final.scores.full === 'PASS'));
    assert.equal(audit.summary[arm].operation, total(members, r => r.final.scores.operation === 'PASS'));
    assert.equal(audit.summary[arm].uiData, total(members, r => r.final.scores.uiData === 'PASS'));
    assert.equal(audit.summary[arm].falseActor, total(members, r => r.falseActor));
    assert.equal(audit.summary[arm].falseIssued, total(members, r => r.falseIssued));
  }
  assert.equal(audit.heldoutFinals.length, 6);
  for (const r of audit.heldoutFinals) {
    const witness = clinic.cases.find(c => c.blindId === r.blindId);
    assert.equal(witness.measurementSha256, r.measurementSha256);
    assert.equal(witness.source, r.source);
    assert.deepEqual(witness.scores, r.scores);
  }
  assert.equal(replay.count, rows.length);
  assert.equal(replay.identicalReceipt, replay.count);
  assert.equal(replay.modelGenerations, 0);
});
