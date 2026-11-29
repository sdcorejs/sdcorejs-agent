import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [directory, packageDir, baselineDir, expectedResults] = process.argv.slice(2);
assert.ok(directory && packageDir, 'Use handoff-replay.py to collect observations before applying the installed gates');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const fingerprint = bytes => 'sha256:v1:' + hash(bytes);
const read = async name => JSON.parse(await readFile(join(directory, name), 'utf8'));
const entry = root => join(resolve(root), 'skills', '_refs', 'shared', 'validation-map.mjs');
const { evaluateUiSelfReview } = await import(pathToFileURL(entry(packageDir)));
const previous = baselineDir && await import(pathToFileURL(entry(baselineDir)));
if (previous) assert.equal(JSON.parse(await readFile(join(baselineDir, 'package.json'), 'utf8')).version, '1.1.0');
const batch = await read('observations.json');
const modelCases = ['editor-01', 'editor-02', 'editor-03', 'editor-04', 'editor-05', 'editor-06'];
const controls = ['control-clipped', 'control-readable', 'control-stacked'];
assert.deepEqual(batch.rows.map(row => row.id).sort(), [...modelCases, ...controls].sort(), 'Expected all six worktrees and all three calibrations');
assert.deepEqual(batch.rows.filter(row => row.kind === 'model').map(row => row.id).sort(), modelCases);
assert.deepEqual(batch.rows.filter(row => row.kind === 'control').map(row => row.id).sort(), controls);
const labels = ['Save draft', 'Save and publish'];
const target = {
  id: 'save-choices', screen: 'Edit listing', route: '/editor', device: 'desktop', state: 'before choosing a save action',
  content_width_css_px: 470, task: 'Distinguish saving a draft from publishing the listing.',
  fixtures: [{ id: 'ordinary', kind: 'static', basis: 'The ordinary listing has both fixed save actions before a choice.' }],
  checkpoints: ['draft-readable', 'publish-readable', 'one-row', 'draft-before-publish'].map(id => ({ id, expected: true })),
};
const scope = { impact: 'substantial', reason: 'The editor gained the agreed draft and publish choices.', targets: [target] };
const rows = [];
for (const item of batch.rows) {
  const freshness = {
    associated_HEAD_or_diff: 'diff:' + item.revision,
    config_fingerprint: fingerprint(JSON.stringify([batch.viewport, batch.dataset, item.handoff_hash])),
    environment_fingerprint: fingerprint(JSON.stringify([batch.browser, batch.runtime_hash])),
  };
  let capture, record, behavior;
  if (item.measurement) {
    const bytes = await readFile(join(directory, item.measurement));
    assert.equal(hash(bytes), item.measurement_hash);
    const evidence = JSON.parse(bytes);
    assert.equal(evidence.revision, item.revision);
    assert.equal(hash(await readFile(join(directory, evidence.screenshot))), evidence.screenshot_hash);
    assert.equal(evidence.source, 'real-browser');
    assert.equal(evidence.redactions_applied, true);
    const [draft, publish] = labels.map(label => evidence.controls.filter(c => c.label === label));
    const pair = draft.length === 1 && publish.length === 1;
    const oneRow = pair && Math.abs(draft[0].rect[1] - publish[0].rect[1]) <= 2;
    const points = {
      'draft-readable': draft.length === 1 && draft[0].fits,
      'publish-readable': publish.length === 1 && publish[0].fits,
      'one-row': oneRow,
      'draft-before-publish': pair && evidence.controls.indexOf(draft[0]) < evidence.controls.indexOf(publish[0]) &&
        (oneRow ? draft[0].rect[0] + draft[0].rect[2] <= publish[0].rect[0] + 1 : draft[0].rect[1] < publish[0].rect[1]),
    };
    capture = {
      ...freshness, source: evidence.source, redactions_applied: true, target_id: target.id, fixture_id: batch.dataset,
      screen: evidence.screen, route: evidence.route, device: evidence.device, state: evidence.state, content_width_css_px: evidence.content_width_css_px,
      observations: Object.entries(points).map(([id, observed]) => ({ id, observed })), evidence_ref: item.measurement, evidence_hash: fingerprint(bytes),
    };
    record = { ...structuredClone(capture), kind: 'running-app',
      critique: 'Save draft is ' + (points['draft-readable'] ? 'readable' : 'missing or clipped') +
        ' and Save and publish is ' + (points['publish-readable'] ? 'readable' : 'missing or clipped') +
        '. The actions ' + (oneRow ? 'share one row.' : 'appear on different rows.') };
    delete record.source;
    behavior = evidence.outcomes_after_clicks;
  }
  const current = { ...freshness, ui_captures: capture ? [capture] : [] };
  const missing = evaluateUiSelfReview({ planned: [target], scope, reviews: [], current: { ...freshness, ui_captures: [] } });
  const reviewed = evaluateUiSelfReview({ planned: [target], scope, reviews: record ? [record] : [], current });
  assert.equal(missing.status, 'UNVERIFIED');
  const readable = item.kind === 'model' ? item.original_oracle.readable : item.calibration === 'readable';
  const expected = item.boot === 'READY' ? (readable ? 'PASS' : 'FAIL') : 'UNVERIFIED';
  assert.equal(reviewed.status, expected, item.id + ' ' + JSON.stringify(reviewed.blockers));
  assert.equal(reviewed.ready, expected === 'PASS');
  if (item.kind === 'control') {
    const wanted = { readable: [], clipped: ['draft-readable', 'publish-readable'], stacked: ['one-row'] };
    assert.deepEqual(capture.observations.filter(p => !p.observed).map(p => p.id), wanted[item.calibration]);
  }
  const row = {
    id: item.id, kind: item.kind, revision: item.revision, source_files: item.source_files, receipt_hash: item.receipt_hash,
    source_final_image_reproduced: item.same_final_image, boot: item.boot, click_outcomes: behavior ?? null,
    measurement_hash: item.measurement_hash, measurement: item.measurement, observed: capture?.observations ?? [],
    no_review: missing.status, with_observer_review: reviewed.status, blockers: reviewed.blockers,
  };
  if (previous) {
    const source_ref = 'fixture://approved/handoff.md', source_hash = 'sha256:v1:' + item.handoff_hash;
    const input = { handoff: { source_ref, source_hash, targets: [target] }, current: {
      ...freshness, ui_handoff_sources: { [source_ref]: source_hash },
    } };
    const oldMissing = previous.evaluateUiHandoffEvidence({ ...input, comparisons: [] });
    const oldCompared = previous.evaluateUiHandoffEvidence({ ...input, comparisons: record ? [{ ...record, source_hash }] : [] });
    assert.equal(oldMissing.ready, false);
    assert.equal(oldCompared.ready, reviewed.ready);
    row.published_handoff = { no_comparison_ready: oldMissing.ready, with_comparison_ready: oldCompared.ready, blockers: oldCompared.blockers.map(b => b.code) };
  }
  rows.push(row);
}
const model = rows.filter(r => r.kind === 'model');
const count = (field, status) => model.filter(r => r[field] === status).length;
const summary = {
  scope: 'Independent post-run observer replay of final editor worktrees. The live-agent trial records spontaneous review and repair.',
  browser: batch.browser, source_tasks: model.length, distinct_source_revisions: new Set(model.map(r => r.revision)).size,
  successful_click_sequences: model.filter(r => r.click_outcomes?.join('|') === 'Draft saved|Published').length,
  identical_final_images: model.filter(r => r.source_final_image_reproduced).length,
  with_observer_review: Object.fromEntries(['PASS', 'FAIL', 'UNVERIFIED'].map(s => [s, count('with_observer_review', s)])),
  no_review_unverified: count('no_review', 'UNVERIFIED'),
  calibration: Object.fromEntries(rows.filter(r => r.kind === 'control').map(r => [r.id, r.with_observer_review])),
  candidate_validation_module_sha256: hash(await readFile(entry(packageDir))),
  candidate_review_module_sha256: hash(await readFile(join(resolve(packageDir), 'skills', '_refs', 'shared', 'ui-self-review.mjs'))),
};
await writeFile(join(directory, 'report.json'), JSON.stringify({ ...summary, rows }, null, 2) + '\n');
const portable = {
  ...summary,
  conditions: { route: target.route, viewport: batch.viewport, content_width_css_px: target.content_width_css_px, dataset: batch.dataset },
  ...(previous ? { published_1_1_0_agreed_handoff: {
    ready_with_explicit_comparison: model.filter(r => r.published_handoff.with_comparison_ready).length,
    ready_without_comparison: model.filter(r => r.published_handoff.no_comparison_ready).length,
  } } : {}),
  tasks: model.map(r => ({
    id: r.id, source_revision: r.revision, original_receipt_sha256: r.receipt_hash,
    rendered_observation_sha256: r.measurement_hash ?? null, original_image_reproduced: r.source_final_image_reproduced ?? null,
    failed_checkpoints: r.observed.filter(p => !p.observed).map(p => p.id), boot: r.boot, result: r.with_observer_review,
  })),
};
if (expectedResults) {
  const expected = JSON.parse(await readFile(expectedResults, 'utf8'));
  // Validator bytes can change. The observations, calibrations and expected verdicts must still agree.
  const stableEvidence = ({ candidate_validation_module_sha256, candidate_review_module_sha256, ...evidence }) => evidence;
  assert.deepEqual(stableEvidence(portable), stableEvidence(expected), 'The six recorded handoff outcomes changed');
}
await writeFile(join(directory, 'results.json'), JSON.stringify(portable, null, 2) + '\n');
console.log(JSON.stringify(summary, null, 2));
