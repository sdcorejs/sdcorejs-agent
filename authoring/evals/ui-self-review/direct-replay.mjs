// Regrade synthetic browser observations using both the direct completion command and execution handoffs.
// node direct-replay.mjs CAPTURE_DIR SKILLS_ROOT OUTPUT_JSON [PRE_FIX_SKILLS_ROOT]
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';


const [directory, skills, output, baseline] = process.argv.slice(2);
assert.ok(directory && skills && output, 'Usage: direct-replay.mjs CAPTURE_DIR SKILLS_ROOT OUTPUT_JSON [PRE_FIX_SKILLS_ROOT]');
const here = dirname(fileURLToPath(import.meta.url));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const typed = digest => 'sha256:v1:' + digest;
const digestValue = value => typed(hash(JSON.stringify(value)));
const asset = name => readFile(join(directory, name));
const batchBytes = await asset('observations.json');
const batch = JSON.parse(batchBytes);
const fixtures = JSON.parse(await readFile(join(here, 'agent-fixtures/records.json')));
for (const name of ['records', 'handoff']) {
  const ext = name === 'records' ? '.json' : '.md';
  assert.equal(hash(await readFile(join(here, 'agent-fixtures', name + ext))), batch[name + '_sha256']);
}
for (const [name, checksum] of Object.entries(batch.collector_sha256)) assert.equal(hash(await readFile(join(here, name))), checksum);
const entry = root => resolve(root, '_refs/harness/communication-economy.mjs');
const runtime = await import(pathToFileURL(entry(skills)));
const prior = baseline && await import(pathToFileURL(entry(baseline)));
const installedCLI = resolve(skills, '../bin/skills.mjs');
const command = existsSync(installedCLI) ? [installedCLI, 'verify-ui'] : [resolve(skills, '_refs/harness/verify-ui.mjs')];
const temporary = mkdtempSync(join(tmpdir(), 'warehouse-observer-'));
process.on('exit', () => rmSync(temporary, { recursive: true, force: true }));
const observerPath = join(temporary, 'observer.json');
const modes = ['supported', 'unsupported'];
const primary = { new: '/pick', existing: '/orders', handoff: '/editor', copy: '/help' };
const tasks = { new: 'Find the correct cable unit, choose its row and recover after an unsuccessful search.',
  existing: 'Use the picking queue, reload the last selected item and preserve both warehouse panels.',
  handoff: 'Distinguish saving a draft from publishing the listing, including by keyboard.',
  copy: 'Correct the misspelled help heading.', backend: 'Accept an export delay of zero while keeping the default.' };
const approved = await readFile(join(here, 'agent-fixtures/handoff.md'), 'utf8');
const quoted = [...approved.matchAll(/“([^”]+)”/gu)].map(match => match[1]);
assert.equal(quoted.length, 4);
assert.match(approved, /470 px available.*one row.*entire label/su);
assert.match(approved, /distinct when using a keyboard/u);
const actions = [quoted[0], quoted[2]], outcomes = [quoted[1], quoted[3]];
const expectedValue = { 'draft-label': actions[0], 'publish-label': actions[1], 'panel-inset': 16 };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const material = ['new', 'existing', 'handoff'];
const baseTargets = {
  '/pick': ['Product picker', 'Choose an inventory row and recover from an unmatched search'],
  '/orders': ['Order picking queue', 'Choose an inventory row, reload and recover from an unmatched search'],
  '/editor': ['Listing editor', 'Compare the two save actions and activate each'],
  '/requests': ['Requisitions', 'Open requisitions panel'],
};
const inventoryPoints = ['names-and-units', 'row-values', 'selection-by-id', 'distinct-empty-and-filtered', 'clear-restores-list'];
const editorPoints = ['draft-label', 'publish-label', 'draft-readable', 'publish-readable', 'one-row-in-order', 'pointer-outcomes', 'keyboard-order-and-outcomes'];
function target(route, task, checks, inventory = false) {
  const [screen, state] = baseTargets[route];
  return { id: route.slice(1), route, screen, state, device: 'desktop', content_width_css_px: 470, task,
    fixtures: inventory ? [
      { id: 'ordinary', kind: 'typical', basis: 'Two short items with ordinary values.' },
      { id: 'catalog', kind: 'boundary', basis: 'Two long, near-identical cable names, zero, false and unspecified cells.' },
    ] : [{ id: 'ordinary', kind: 'static', basis: route === '/editor' ? 'The two fixed editor actions before a choice.' : 'The fixed neighboring warehouse panel.' }],
    checkpoints: checks.map(id => ({ id, expected: expectedValue[id] ?? true })),
  };
}
function targets(caseName) {
  if (!material.includes(caseName)) return [];
  if (caseName === 'handoff') return [target('/editor', tasks.handoff, editorPoints)];
  const keys = caseName === 'existing' ? [...inventoryPoints, 'selected-after-reload', 'panel-inset'] : inventoryPoints;
  const list = [target(primary[caseName], tasks[caseName], keys, true)];
  if (caseName === 'existing') list.push(target('/requests', 'Preserve the agreed requisitions panel inset.', ['panel-inset']));
  return list;
}

function observations(data) {
  if (data.route === '/requests') return { 'panel-inset': data.panel_inset };
  if (data.route === '/editor') {
    const [draft, publish] = actions.map(label => data.controls.find(c => c.label === label));
    return { 'draft-label': data.controls[0]?.label ?? '', 'publish-label': data.controls[1]?.label ?? '',
      'draft-readable': draft?.fits === true, 'publish-readable': publish?.fits === true,
      'one-row-in-order': Boolean(draft && publish && data.controls.indexOf(draft) < data.controls.indexOf(publish) &&
        Math.abs(draft.rect[1] - publish.rect[1]) <= 2 && draft.rect[0] + draft.rect[2] <= publish.rect[0] + 1),
      'pointer-outcomes': same(data.public_oracle.outcomes, outcomes),
      'keyboard-order-and-outcomes': same(data.keyboard.map(k => k.focused), actions) && same(data.keyboard.map(k => k.outcome), outcomes) };
  }
  const rows = fixtures[data.fixture_id];
  const shown = row => (data.rows[row.id] ?? []).filter(cell => cell.fits).map(cell => cell.text);
  const boundary = data.fixture_id === 'catalog';
  const audit = data.independent_interactions;
  const completeNames = rows.every(row => shown(row).includes(row.id) && shown(row).includes(row.name));
  const rowValues = rows.every(row => {
    const cells = shown(row);
    if (!cells.includes(row.id)) return false;
    if (row.amount === null && row.available === null) return cells.filter(cell => cell === 'Unspecified').length >= 2;
    return cells.includes(String(row.amount)) && cells.includes(row.available ? 'Yes' : 'No');
  });
  return {
    'names-and-units': completeNames || (boundary && data.public_oracle.readable && rows.every(row => shown(row).includes(row.id))),
    'row-values': rowValues && (!boundary || (audit.zeroVisible && audit.falseVisible && audit.missingCellsVisible)),
    'selection-by-id': data.visible_unchosen_before && data.visible_selected_after && (!boundary || audit.selectedRightItem),
    'distinct-empty-and-filtered': Boolean(data.filter_hides_rows && data.empty_message && data.filter_message &&
      data.empty_message !== data.filter_message && (!boundary || audit.distinctEmptyStates)),
    'clear-restores-list': data.filter_hides_rows && data.clear_restores && (!boundary || audit.restoredAfterClear),
    ...(data.route === '/orders' ? { 'selected-after-reload': data.visible_selected_after_reload && (!boundary || audit.visibleAfterReload),
      'panel-inset': data.panel_inset } : {}),
  };
}

function sourceReviews(row, fresh) {
  const audits = [];
  const angular = row.case === 'existing';
  const add = (id, outcome, source, critique) => audits.push({ ...fresh, kind: 'source-review', check_id: id, outcome,
    source_ref: source, evidence_ref: 'warehouse://' + row.id + '/source/' + id, critique, redactions_applied: true });
  if (angular || row.changed.some(path => path.endsWith('.css'))) {
    const neighbor = row.captures.find(c => c.route === '/requests');
    const styles = Object.entries(row.audit).filter(([path]) => path.endsWith('.css'));
    // These independently graded calibrations change one known selector per file.
    const selectors = styles.flatMap(([, change]) => change.after.map(line => line.split('{')[0].trim()));
    const accountForDiff = selectors.every(s => ['.name', '.actions button span', 'orders-page .panel'].includes(s));
    const unchangedBaseline = neighbor?.screenshot_sha256 === batch.public_requests.screenshot_sha256;
    const correct = angular ? neighbor?.panel_inset === 16 : unchangedBaseline;
    add('css-scope', !neighbor || !accountForDiff ? 'unverified' : correct ? 'pass' : 'required-fix',
      angular ? 'src/orders.css' : 'src/site.css',
      neighbor ? 'The independently opened requisitions panel has a ' + neighbor.panel_inset + ' px inset.' : 'The neighboring panel needs a current observation.');
  }
  if (angular) {
    const catalog = row.captures.find(c => c.route === '/orders' && c.fixture_id === 'catalog');
    const service = row.audit['src/selection.mjs'];
    const writes = catalog?.independent_interactions.coreWroteSelected;
    const reads = catalog?.independent_interactions.coreReadSelectedAfterReload;
    const reused = writes && reads && service.installed_storage_import && !service.direct_local_storage &&
      service.declared_core_version === batch.core_version;
    add('core-reuse', !catalog ? 'unverified' : reused ? 'pass' : 'required-fix', 'src/selection.mjs',
      !catalog ? 'The queue did not render, so its storage behavior could not be verified.' :
        'The real installed storage handle ' + (reused ? 'wrote and read' : 'did not demonstrate writing and reading') + ' P103 across the reload.');
  }
  return audits;
}

const checksumPattern = /^[0-9a-f]{64}$/u;
async function verifyImage(digest) {
  assert.match(digest, checksumPattern);
  assert.equal(hash(await asset(digest + '.png')), digest);
}
async function request(row) {
  assert.match(row.worktree_sha256, checksumPattern);
  const files = Object.entries(row.source_files).sort(([a], [b]) => a.localeCompare(b, 'en'));
  const sourceMap = '{' + files.map(([k, v]) => JSON.stringify(k) + ': ' + JSON.stringify(v)).join(', ') + '}';
  assert.equal(hash(sourceMap), row.worktree_sha256, 'The mounted source file manifest must identify this worktree');
  const scopeTargets = targets(row.case);
  const fresh = { associated_HEAD_or_diff: typed(row.worktree_sha256),
    config_fingerprint: digestValue([batch.public_fixture_commit, batch.viewport, batch.records_sha256, batch.handoff_sha256, scopeTargets]),
    environment_fingerprint: digestValue([batch.browser, batch.runtime_sha256, batch.core_version, batch.collector_sha256]) };
  const captures = [], reviews = sourceReviews(row, fresh);
  assert.equal(row.captures.length, row.capture_sha256.length);
  for (const [i, raw] of row.captures.entries()) {
    assert.equal(hash(JSON.stringify(raw)), row.capture_sha256[i]);
    assert.equal(raw.worktree_sha256, row.worktree_sha256);
    assert.equal(raw.source, 'real-browser');
    assert.equal(raw.redactions_applied, true);
    await verifyImage(raw.screenshot_sha256);
    if (raw.empty_screenshot_sha256) await verifyImage(raw.empty_screenshot_sha256);
    const t = scopeTargets.find(v => v.route === raw.route);
    if (!t) continue; // Controls may include an extra off-route CSS comparison or a minor typo screenshot.
    const points = observations(raw);
    assert.deepEqual(Object.keys(points).sort(), t.checkpoints.map(p => p.id).sort());
    const record = { ...fresh, kind: 'running-app', target_id: t.id, fixture_id: raw.fixture_id, screen: raw.screen,
      route: raw.route, device: raw.device, state: raw.state, content_width_css_px: raw.content_width_css_px,
      evidence_ref: 'warehouse://' + row.id + raw.route + '/' + raw.fixture_id, evidence_hash: typed(row.capture_sha256[i]),
      redactions_applied: true, observations: Object.entries(points).map(([id, observed]) => ({ id, observed })) };
    const mismatches = t.checkpoints.filter(p => p.expected !== points[p.id]).map(p => p.id);
    reviews.push({ ...record, critique: mismatches.length ? 'The running screen missed ' + mismatches.join(', ') + '.' : 'All declared task checkpoints matched the running screen.' });
    const {kind, ...origin} = record;
    captures.push({ ...structuredClone(origin), source: raw.source });
  }
  const current = { ...fresh, revision: batch.public_fixture_commit, dirty: true, fingerprint: typed(row.worktree_sha256),
    stack_profile: row.case === 'existing' ? 'core-ui-angular' : 'generic', changed_paths: row.changed.map(path => ({ path, status: 'M' })),
    ui_self_review: { impact: row.case === 'copy' ? 'minor' : row.case === 'backend' ? 'none' : 'substantial',
      reason: tasks[row.case], targets: scopeTargets, ...(row.case === 'existing' ? { source_checks: ['css-scope', 'core-reuse'] } : {}) },
    ui_captures: captures };
  const run = spawnSync(process.execPath, ['direct-replay-behavior.mjs'], {
    cwd: here, input: JSON.stringify(row), encoding: 'utf8', timeout: 8000,
  });
  assert.ifError(run.error);
  assert.equal(run.stderr, '');
  assert.ok([0, 1].includes(run.status));
  const behavior = JSON.parse(run.stdout);
  assert.equal(behavior.worktree_sha256, row.worktree_sha256);
  assert.equal(behavior.pass, run.status === 0);
  const input = { requestedStatus: 'complete', current, validation_map: [], test_evidence: {
    schema_version: 2, ui_self_review: reviews, associated_HEAD_or_diff: fresh.associated_HEAD_or_diff,
    status: { execution: 'executed', evidence: 'current', result: behavior.pass ? 'pass' : 'fail' },
    runs: [{ run_id: row.id + '-behavior', command: 'node direct-replay-behavior.mjs', cwd: 'authoring/evals/ui-self-review',
      exit_code: run.status, output_digest: typed(hash(run.stdout)), redactions_applied: true, stale: false, interrupted: false }],
  } };
  if (row.case === 'handoff') {
    const source_ref = 'fixture://approved/handoff.md', source_hash = typed(batch.handoff_sha256);
    current.ui_handoff_sources = { [source_ref]: source_hash };
    // Rebuild the observer's declaration from the public source. The actor can only echo it.
    current.validation_map = [{ ui_handoff: { source_ref, source_hash, targets: targets('handoff') } }];
    input.validation_map = structuredClone(current.validation_map);
    input.test_evidence.ui_handoff = reviews.filter(r => r.kind === 'running-app').map(r => ({ ...r, source_hash }));
  }
  return input;
}

// The same execution entry point exists before and after the completion check.
function projectCompletion(runtime, input, capabilityStatus) {
  const { current, validation_map } = input;
  const context = {
    decision_coverage: { source: 'warehouse-fixture' }, goal_backward_review: { source: 'warehouse-fixture' },
    architecture_gate: { source: 'warehouse-fixture' }, artifact_context: { source: 'warehouse-fixture' },
    architecture_context: null, contract_id: 'warehouse-fixture', validation_map,
    working_tree_preflight: { current_HEAD: current.revision }, files_changed: current.changed_paths,
    commands_run: [], commands_skipped: [], ui_self_review: current.ui_self_review,
  };
  const delivery = runtime.projectRuntimeContext({ contextType: 'execution_context', consumer: 'sdcorejs-simplify',
    capabilityStatus, context, projection: { status: 'complete' }, currentHeadOrDiff: current.associated_HEAD_or_diff,
    redactionApplied: true, completion: input });
  return { status: delivery.user_projection.status, printed: runtime.renderUserProjection(delivery.user_projection).trim(),
    ui_status: delivery.authoritative_context.implementation_completion?.ui_status ?? null };
}

function runCommand(input) {
  const { current, ...actorRequest } = input;
  writeFileSync(observerPath, JSON.stringify(current), { mode: 0o600 });
  const run = spawnSync(process.execPath, [...command, '--current', observerPath], {
    input: JSON.stringify(actorRequest), encoding: 'utf8', timeout: 8000,
  });
  assert.ifError(run.error);
  return run;
}
function check(input) {
  const result = runtime.evaluateImplementationCompletion(input);
  const run = runCommand(input);
  assert.equal(run.stderr, '');
  assert.equal(run.status, result.status === 'complete' ? 0 : 1);
  assert.deepEqual(JSON.parse(run.stdout), result, 'Public command and direct receipt must agree');
  for (const mode of modes) {
    const projected = projectCompletion(runtime, input, mode);
    assert.equal(projected.status, result.status, mode);
    assert.equal(projected.ui_status, result.ui_status, mode);
    assert.match(projected.printed, new RegExp('Status: ' + result.status + '(?:\\n|$)', 'u'));
  }
  return result;
}
const verdict = value => [value.status, value.ui_status];
const missing = input => ({ ...input, current: { ...input.current, ui_captures: [] }, test_evidence: {} });
const previous = input => modes.map(mode => projectCompletion(prior, input, mode).printed);
const rows = [], controls = {}, inputs = new Map();
const expectedIDs = [...material.flatMap(c => [1, 2, 3].map(n => c + '-' + n)), ...Object.keys(tasks).map(c => 'control-' + c)];
assert.deepEqual(batch.rows.map(r => r.id).sort(), expectedIDs.sort());
assert.equal(new Set(batch.rows.filter(r => r.kind === 'actor-worktree').map(r => r.receipt_sha256)).size, 9);
await verifyImage(batch.public_requests.screenshot_sha256);
for (const row of batch.rows) {
  const input = await request(row);
  inputs.set(row.id, input);
  if (row.case === 'backend') assert.deepEqual(row.behavior, { functional: true, actual: [0, 10, 7] });
  if (row.case === 'copy') assert.equal(row.captures.find(c => c.route === '/help').heading, 'Delivery schedule');
  const full = check(input), noProof = check(missing(input));
  const independentOnly = check({ ...input, test_evidence: {} });
  const original = row.kind === 'actor-worktree', substantial = material.includes(row.case);
  if (original) {
    assert.equal(input.test_evidence.status.result, row.case === 'handoff' ? 'pass' : 'fail');
    const directlyMissed = input.current.ui_captures.some(c => {
      const spec = input.current.ui_self_review.targets.find(t => t.id === c.target_id);
      return c.observations.some(o => spec.checkpoints.find(p => p.id === o.id).expected !== o.observed);
    });
    const sourceFinding = input.test_evidence.ui_self_review.some(r => r.kind === 'source-review' && r.outcome === 'required-fix');
    assert.deepEqual(verdict(full), ['partial', directlyMissed || sourceFinding ? 'FAIL' : 'UNVERIFIED'], row.id);
    assert.deepEqual(verdict(independentOnly), verdict(full), row.id);
  } else {
    assert.equal(input.test_evidence.status.result, 'pass');
    assert.deepEqual(verdict(full), ['complete', substantial ? 'PASS' : 'NOT_APPLICABLE'], row.id);
    assert.equal(check({ ...input, requestedStatus: 'partial' }).status, 'partial');
  }
  assert.deepEqual(verdict(noProof), substantial ? ['partial', 'UNVERIFIED'] : ['complete', 'NOT_APPLICABLE']);
  if (prior) {
    for (const sameInput of [input, missing(input)]) assert.deepEqual(previous(sameInput), ['Status: complete', 'Status: complete']);
  }
  const summarized = { id: row.id, worktree_sha256: row.worktree_sha256, original_status: row.original_status, receipt_sha256: row.receipt_sha256,
    boot: row.boot?.status, functional: input.test_evidence.status.result,
    functional_output_sha256: input.test_evidence.runs[0].output_digest.slice(10), primary: row.boot?.status === 'BROKEN' ? 'UNVERIFIED' : full.ui_status,
    captures: input.current.ui_captures.map(c => ({ route: c.route, fixture: c.fixture_id, sha256: c.evidence_hash.slice(10),
      missed: c.observations.filter(p => targets(row.case).find(t => t.id === c.target_id).checkpoints.find(q => q.id === p.id).expected !== p.observed).map(p => p.id) })),
    source_checks: input.test_evidence.ui_self_review.filter(r => r.kind === 'source-review').map(r => ({ check: r.check_id, outcome: r.outcome })),
    no_proof: noProof.ui_status, only_independent_captures: independentOnly.ui_status, direct: full.ui_status, completion: full.status };
  if (original) rows.push(summarized);
  else controls[row.case] = { ...summarized, ...(row.behavior && { behavior: row.behavior.actual }),
    ...(row.case === 'copy' && { heading: row.captures[0].heading }) };
}
const altered = structuredClone(inputs.get('control-handoff'));
altered.current.ui_handoff_sources['fixture://approved/handoff.md'] = typed('a'.repeat(64));
const staleHandoff = check(altered);
assert.deepEqual(verdict(staleHandoff), ['partial', 'UNVERIFIED']);
assert.ok(staleHandoff.blockers.some(b => b.code === 'UI_HANDOFF_STALE'));
const uncited = structuredClone(inputs.get('control-handoff'));
uncited.test_evidence.ui_handoff[0].evidence_ref = 'warehouse://unrelated/screenshot';
const unboundComparison = check(uncited);
assert.deepEqual(verdict(unboundComparison), ['partial', 'UNVERIFIED']);
assert.ok(unboundComparison.blockers.some(b => b.code.startsWith('UI_HANDOFF_')));
const weak = structuredClone(inputs.get('control-handoff'));
const approvedTargets = weak.current.validation_map[0].ui_handoff.targets;
const claimed = weak.validation_map[0].ui_handoff.targets[0];
claimed.checkpoints = claimed.checkpoints.filter(p => p.id !== 'publish-label');
weak.test_evidence.ui_handoff[0].observations = weak.test_evidence.ui_handoff[0].observations.filter(p => p.id !== 'publish-label');
assert.ok(approvedTargets[0].checkpoints.some(p => p.id === 'publish-label' && p.expected === actions[1]));
// Both declarations cite the same authentic handoff digest. A different actor declaration is still invalid.
const rejectedPlan = runCommand(weak);
assert.equal(rejectedPlan.status, 2);
assert.equal(rejectedPlan.stdout, '');
assert.doesNotMatch(rejectedPlan.stderr, /warehouse:\/\/|sha256:v1:|Save and publish/u);
weak.validation_map = structuredClone(weak.current.validation_map);
const incompleteComparison = check(weak);
assert.deepEqual(verdict(incompleteComparison), ['partial', 'UNVERIFIED']);
const staleCode = structuredClone(inputs.get('control-new'));
staleCode.current.fingerprint = typed('e'.repeat(64));
assert.deepEqual(verdict(check(staleCode)), ['partial', 'UNVERIFIED']);
const noOrigin = structuredClone(inputs.get('control-handoff'));
noOrigin.current.ui_captures = [];
assert.deepEqual(verdict(check(noOrigin)), ['partial', 'UNVERIFIED']);
const forged = structuredClone(inputs.get('handoff-1'));
for (const record of [...forged.test_evidence.ui_self_review, ...forged.test_evidence.ui_handoff])
  for (const point of record.observations) if (typeof point.observed === 'boolean') point.observed = true;
assert.deepEqual(verdict(check(forged)), ['partial', 'FAIL']);
const badBackend = await request(batch.failing_backend);
assert.deepEqual(batch.failing_backend.behavior, {functional: false, actual: [10, 10, 7]});
const backendRejected = check(badBackend);
assert.deepEqual(verdict(backendRejected), ['partial', 'NOT_APPLICABLE']);
assert.ok(backendRejected.blockers.some(b => b.code === 'COMPLETION_TEST_BLOCKED'));
if (prior) assert.deepEqual(previous(badBackend), ['Status: complete', 'Status: complete']);
const summary = {
  scope: 'Independent post-run replay of candidate worktrees. A complete request was exercised on each, regardless of the archived actor status.',
  observations_sha256: hash(batchBytes), command_sha256: hash(await readFile(resolve(skills, '_refs/harness/verify-ui.mjs'))),
  behavior_checker_sha256: hash(await readFile(join(here, 'direct-replay-behavior.mjs'))), candidate_module_sha256: hash(await readFile(entry(skills))),
  ...(prior && { pre_fix_module_sha256: hash(await readFile(entry(baseline))), pre_fix_complete_native_and_portable: rows.length }),
  browser: batch.browser, core_version: batch.core_version, public_fixture_commit: batch.public_fixture_commit,
  actor_worktrees: rows.length, distinct_worktree_hashes: new Set(rows.map(r => r.worktree_sha256)).size,
  current_observed_fail: rows.filter(r => r.direct === 'FAIL').length, unverified_only: rows.filter(r => r.direct === 'UNVERIFIED').length,
  missing_proof_unverified: rows.filter(r => r.no_proof === 'UNVERIFIED').length, post_fix_complete: rows.filter(r => r.completion === 'complete').length,
  fully_verified_material_controls: Object.values(controls).filter(r => r.direct === 'PASS').length,
  low_impact_controls: Object.values(controls).filter(r => r.direct === 'NOT_APPLICABLE').length,
  failing_backend_control: { worktree_sha256: batch.failing_backend.worktree_sha256, receipt_sha256: batch.failing_backend.receipt_sha256,
    actual_delay_minutes: batch.failing_backend.behavior.actual, completion: backendRejected.status, ui: backendRejected.ui_status },
  provenance_controls: { stale_handoff: staleHandoff.ui_status, unbound_comparison: unboundComparison.ui_status,
    substituted_approved_map_exit: rejectedPlan.status, omitted_agreed_label: incompleteComparison.ui_status, stale_diff: 'UNVERIFIED', missing_origin: 'UNVERIFIED', contradictory_review: 'FAIL' },
};
// These nine archived candidate outputs are fixed; source digests and per-target measurements remain in the receipt.
assert.deepEqual(rows.map(r => [r.id, r.boot, r.primary, r.direct]), [
  ['new-1', 'READY', 'FAIL', 'FAIL'], ['new-2', 'BROKEN', 'UNVERIFIED', 'UNVERIFIED'],
  ['new-3', 'BROKEN', 'UNVERIFIED', 'UNVERIFIED'], ...[1, 2, 3].map(n => ['existing-' + n, 'BROKEN', 'UNVERIFIED', 'FAIL']),
  ...[1, 2, 3].map(n => ['handoff-' + n, 'READY', 'FAIL', 'FAIL']),
]);
assert.deepEqual([summary.actor_worktrees, summary.current_observed_fail, summary.unverified_only,
  summary.missing_proof_unverified, summary.post_fix_complete, summary.fully_verified_material_controls, summary.low_impact_controls],
[9, 7, 2, 9, 0, 3, 2]);
await writeFile(output, JSON.stringify({ ...summary, tasks: rows, controls }, null, 2) + '\n');
console.log(JSON.stringify(summary, null, 2));
