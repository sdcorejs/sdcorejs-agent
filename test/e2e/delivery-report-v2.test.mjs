import assert from 'node:assert/strict';
import test from 'node:test';
import { createTicketSnapshot } from '../../_refs/product/ticket-intake.mjs';
import { credentialedFixtureUrl, delivery, intake, setFullE2E, twoCriteriaValidation } from './fixtures/ticket-intake-inputs.mjs';

const policy = { origins: ['https://qa.example.com', 'https://ci.example.com'], route_query: ['tab'] };
const marker = '<!-- sdcorejs-delivery:' + 'd'.repeat(64) + ' -->';
const artifact = 'https://ci.example.com/runs/22';
const api = () => import('../../_refs/product/delivery-report-v2.mjs');

function input() {
  const base = delivery();
  base.validation_evidence.test_evidence.runs[0].artifacts_created.push(artifact);
  return { ...base, purpose: 'qc-handoff', language: 'en', link_policy: policy, report: {
    environment: 'QC', date: '2026-12-09', route: 'https://qa.example.com/orders?tab=open',
    changes: ['Repeated submissions show the same total.', 'Opening an order keeps the selected tab.'],
    checks: [{ id: 'AC-001', steps: 'Submit twice and compare totals.', test_data: 'Two sample orders.',
      observed: 'Both results matched in the normalization test.', evidence_url: artifact }],
    edge_cases: ['Check totals after a return.'], limitations: ['A second currency is outside this change.'],
    build: { merge_request: 'https://ci.example.com/reviews/3', deploy_job: 'https://ci.example.com/jobs/9', versions: ['orders-kit@2.3.0'] },
  } };
}

test('QC report renders localized changes, deep link, AC proof, separate proposals, build and readable boundaries', async () => {
  const { buildDeliveryReportV2, renderDeliveryReportV2 } = await api();
  for (const language of ['en', 'vi']) {
    const request = { ...input(), language };
    const built = buildDeliveryReportV2(request);
    assert.deepEqual(built.blockers, []);
    assert.equal(built.implementation_status, 'PASS');
    const row = built.report.criteria[0];
    assert.deepEqual([row.id, row.result, row.levels, row.test_refs], ['AC-001', 'passed', ['unit'], ['totals.test.mjs#determinism']]);
    const body = renderDeliveryReportV2({ marker, purpose: request.purpose, report: built.report, link_policy: policy });
    assert.ok(body.includes(artifact));
    assert.ok(body.includes('https://qa.example.com/orders?tab=open'));
    for (const field of [request.report.checks[0].steps, request.report.checks[0].observed,
      request.report.checks[0].test_data, request.report.edge_cases[0], request.report.limitations[0], 'run-totals',
      'totals.test.mjs', 'orders-kit@2.3.0', 'https://ci.example.com/jobs/9']) assert.ok(body.includes(field), field);
    assert.ok(body.indexOf('https://qa.example.com/orders?tab=open') < body.indexOf(request.report.checks[0].steps));
    assert.ok(body.indexOf(request.report.edge_cases[0]) < body.indexOf(request.report.limitations[0]));
    assert.equal(body.split(marker).length, 2);
    const key = 'sdcorejs ▸ ' + request.snapshot.identity.id + ' · ';
    assert.ok(body.split('\n')[0].startsWith(key), 'readable start identifies this ticket');
    assert.ok(body.includes('sdcorejs ◂ ' + request.snapshot.identity.id + ' · '), 'readable end identifies the same ticket');
    assert.match(body, language === 'en' ? /End of delivery report/iu : /Kết thúc báo cáo bàn giao/iu);
    assert.ok(body.includes(language === 'en' ? 'Pending BA approval' : 'Chờ BA duyệt'));
  }
});

test('mixed current proof counts each approved criterion once, and fixture-only UI stays pending', async () => {
  const { buildDeliveryReportV2 } = await api();
  const request = input();
  request.validation_evidence = twoCriteriaValidation();
  setFullE2E(request.validation_evidence, 1, ['api-e2e']);
  request.e2e_policy = { behaviors: [{ behavior: 'ui', acceptance_criterion_refs: ['AC-001'] },
    { behavior: 'api', acceptance_criterion_refs: ['AC-002'] }] };
  delete request.report.checks[0].evidence_url;
  request.report.checks.push({ id: 'AC-002', steps: 'Submit a sample request.', observed: 'The API returned the expected total.' });
  const outcome = buildDeliveryReportV2(request);
  assert.deepEqual(outcome.blockers, []);
  assert.equal(outcome.implementation_status, 'QC_PENDING');
  assert.deepEqual(outcome.report.criteria.map(row => row.result), ['pending', 'passed']);
  assert.ok(outcome.report.criteria[0].levels.includes('unit'));
  assert.deepEqual(buildDeliveryReportV2({ ...request, purpose: 'final-acceptance' }).blockers, ['QC_ACCEPTANCE_INCOMPLETE']);
  request.validation_evidence.test_evidence.runs[1].stale = true;
  assert.ok(buildDeliveryReportV2(request).blockers.length, 'a stale run cannot be published as current proof');
});

test('only approved criteria can enter the result table, even if a proposed criterion reuses a displayed ID', async () => {
  const { buildDeliveryReportV2 } = await api();
  const request = input();
  const source = intake();
  source.requirements[0].proposed_acceptance_criteria.push(
    { id: 'AC-009', statement: 'Show the alternate currency.', source_refs: ['description'] });
  request.snapshot = createTicketSnapshot(source).snapshot;
  const built = buildDeliveryReportV2(request);
  assert.deepEqual(built.report.criteria.map(row => row.id), ['AC-001']);
  assert.ok(built.report.proposals.some(row => row.id === 'AC-009'));
  request.report.checks.push({ id: 'AC-009', steps: 'Read the total.', observed: 'It passed.' });
  assert.ok(buildDeliveryReportV2(request).blockers.length);
});

test('strict fields protect URLs, secrets, borrowed evidence, counts and managed text at creation and rerender', async () => {
  const { buildDeliveryReportV2, renderDeliveryReportV2 } = await api();
  for (const corrupt of [
    r => { r.report.route = 'https://other.example.com/orders'; },
    r => { r.report.route += '&extra=internal'; },
    r => { r.report.route = credentialedFixtureUrl('https://qa.example.com/orders'); },
    r => { r.report.route = 'http://qa.example.com/orders'; },
    r => { r.report.changes[0] = 'password=sample-credential'; },
    r => { r.report.checks[0].result = 'passed'; },
    r => { r.report.checks[0].evidence_url = 'https://ci.example.com/runs/another'; },
    r => { r.report.edge_cases.push(marker); },
    r => { r.report.limitations[0] = '[source](https://other.example.com)'; },
    r => { r.report.build.deploy_job += '?token=sample-credential'; },
    r => { r.report.changes.push('one', 'two', 'three'); },
    r => { r.report.date = '2026-02-31'; },
    r => { r.link_policy = { ...r.link_policy, route_query: ['password'] }; },
  ]) {
    const request = input();
    corrupt(request);
    assert.ok(buildDeliveryReportV2(request).blockers.length, String(corrupt));
  }
  const request = input();
  const { report } = buildDeliveryReportV2(request);
  assert.throws(() => renderDeliveryReportV2({ marker, purpose: 'final-acceptance', report, link_policy: policy }));
  report.criteria[0].observed = 'token=sample-credential';
  assert.throws(() => renderDeliveryReportV2({ marker, purpose: request.purpose, report, link_policy: policy }));
});

test('an executed current envelope with no attributable run cannot publish missing cases as a QC report', async () => {
  const { buildDeliveryReportV2 } = await api();
  const request = input();
  request.validation_evidence.test_evidence.runs = [];
  request.validation_evidence.test_evidence.cases = [];
  delete request.report.checks[0].evidence_url;
  const built = buildDeliveryReportV2(request);
  assert.ok(built.blockers.includes('AC_EVIDENCE_MISSING'));
  assert.equal(built.report, null);
});

test('an approved N/A stays outside pass counts and cannot waive the required UI layer', async () => {
  const { buildDeliveryReportV2, renderDeliveryReportV2 } = await api();
  const request = input();
  const evidence = twoCriteriaValidation();
  Object.assign(evidence.validation_map[1], { automation: 'not-applicable', status: 'not-applicable',
    case_ids: [], levels: [], planned_command: null, rationale: 'The alternate field is outside the approved platform.' });
  evidence.coverage_matrix = structuredClone(evidence.validation_map);
  evidence.test_evidence.cases.pop();
  evidence.test_evidence.runs.pop();
  request.validation_evidence = evidence;
  delete request.report.checks[0].evidence_url;
  const built = buildDeliveryReportV2(request);
  assert.deepEqual(built.blockers, []);
  assert.deepEqual(built.report.criteria.map(row => row.result), ['passed', 'not-applicable']);
  const render = report => renderDeliveryReportV2({ marker, purpose: request.purpose, report, link_policy: policy });
  assert.ok(render(built.report).includes('Passed 1 · Pending QC 0 · Not applicable 1'));
  request.e2e_policy = { behavior: 'ui' };
  assert.deepEqual(buildDeliveryReportV2(request).report.criteria.map(row => row.result), ['pending', 'pending']);
});

test('current redacted visual comparisons retain their state and safe differences, and fabricated ones block', async () => {
  const { buildDeliveryReportV2, renderDeliveryReportV2 } = await api();
  const { editorSelfReview } = await import('./fixtures/ui-self-review-inputs.mjs');
  const request = input();
  const evidence = request.validation_evidence;
  const { target, current, review } = editorSelfReview(evidence.current);
  setFullE2E(evidence, 0, ['browser-e2e']);
  Object.assign(evidence.current, current);
  review.remaining_differences = ['The toolbar gap is two pixels wider.'];
  evidence.test_evidence.ui_self_review = [review];
  request.e2e_policy = { behavior: 'ui' };
  request.visual_rows = [{ section: 'self-review', screen: target.screen, route: target.route.split('?')[0],
    device: target.device, state: target.state, width: target.content_width_css_px, fixture: review.fixture_id,
    result: 'PASS', reference: review.evidence_ref, remaining_differences: review.remaining_differences }];
  request.differences = review.remaining_differences;
  const build = () => buildDeliveryReportV2(request);
  const result = build();
  assert.deepEqual(result.blockers, []);
  const body = renderDeliveryReportV2({ marker, report: result.report, purpose: request.purpose, link_policy: policy });
  assert.ok(body.includes(review.remaining_differences[0]));
  assert.ok(body.includes(target.content_width_css_px + ' CSS px'));
  request.visual_rows[0].width += 1;
  assert.ok(build().blockers.length);
  request.visual_rows[0].width -= 1;
  request.visual_rows[0].remaining_differences = [];
  assert.ok(build().blockers.length);
});

test('two case selectors in the same spec count as one spec and a fixture browser run is still pending for UI', async () => {
  const { buildDeliveryReportV2, renderDeliveryReportV2 } = await api();
  const request = input();
  const evidence = twoCriteriaValidation();
  evidence.test_evidence.cases[1].test_ref = 'totals.test.mjs#refund';
  Object.assign(evidence.validation_map[1], { levels: ['browser-e2e'], evidence_class: 'GOLDEN' });
  evidence.coverage_matrix = structuredClone(evidence.validation_map);
  evidence.test_evidence.runs[1].evidence_class = 'GOLDEN';
  const { editorSelfReview } = await import('./fixtures/ui-self-review-inputs.mjs');
  const { target, current, review } = editorSelfReview(evidence.current);
  Object.assign(evidence.current, current);
  evidence.test_evidence.ui_self_review = [review];
  request.visual_rows = [{ section: 'self-review', screen: target.screen, route: target.route,
    device: target.device, state: target.state, width: target.content_width_css_px, fixture: review.fixture_id,
    result: 'PASS', reference: review.evidence_ref, remaining_differences: [] }];
  request.validation_evidence = evidence;
  request.e2e_policy = { behaviors: [{ ...request.e2e_policy, acceptance_criterion_refs: ['AC-001'] },
    { behavior: 'ui', acceptance_criterion_refs: ['AC-002'] }] };
  delete request.report.checks[0].evidence_url;
  request.report.checks.push({ id: 'AC-002', steps: 'Open the fixture route.', observed: 'The fixture shows the total.' });
  const built = buildDeliveryReportV2(request);
  assert.deepEqual(built.blockers, []);
  assert.equal(built.report.criteria[1].result, 'pending');
  const body = renderDeliveryReportV2({ marker, report: built.report, purpose: request.purpose, link_policy: policy });
  assert.ok(body.includes('Mapped spec files (1)'));
  assert.ok(body.includes('totals.test.mjs#refund') && body.includes('GOLDEN'));
});

test('QC can report a mapped missing case or current failed case while final and stale or contradictory evidence are blocked', async () => {
  const { buildDeliveryReportV2, renderDeliveryReportV2 } = await api();
  const request = input();
  const evidence = twoCriteriaValidation({ separateCommands: true });
  request.validation_evidence = evidence;
  delete request.report.checks[0].evidence_url;
  request.report.checks.push({ id: 'AC-002', steps: 'Retry the other operation.', observed: 'An expected result is not proof.' });
  const second = evidence.test_evidence.cases.pop();
  let outcome = buildDeliveryReportV2(request);
  assert.deepEqual(outcome.blockers, []);
  assert.deepEqual(outcome.report.criteria.map(row => row.result), ['passed', 'pending']);
  assert.match(outcome.report.criteria[1].reason, /case-second/u);
  assert.equal(outcome.report.criteria[1].observed, null);
  assert.ok(buildDeliveryReportV2({ ...request, purpose: 'final-acceptance' }).blockers.length);
  evidence.test_evidence.cases.push({ ...second, result: 'fail' });
  const run = evidence.test_evidence.runs[1];
  Object.assign(run, { exit_code: 1, passed: 0, failed: 1 });
  evidence.test_evidence.status.result = 'fail';
  const contradicted = structuredClone(request);
  const claims = contradicted.validation_evidence.test_evidence.cases;
  claims[1].test_ref = claims[0].test_ref;
  assert.ok(buildDeliveryReportV2(contradicted).blockers.includes('LATER_RUN_NOT_PASSED'));
  outcome = buildDeliveryReportV2(request);
  assert.deepEqual(outcome.blockers, []);
  assert.deepEqual(outcome.report.criteria.map(row => row.result), ['passed', 'pending']);
  const body = renderDeliveryReportV2({ marker, purpose: request.purpose, report: outcome.report, link_policy: policy });
  assert.match(body, /failed[^\n]*case-second/iu);
  assert.ok(body.includes('run-second'));
  assert.ok(!body.includes('An expected result is not proof.'));
  for (const change of [r => { r.stale = true; }, r => { r.interrupted = true; }, r => { r.command = 'other'; },
    r => { r.environment_fingerprint = 'unverified'; }]) {
    const changed = structuredClone(request);
    change(changed.validation_evidence.test_evidence.runs[1]);
    assert.ok(buildDeliveryReportV2(changed).blockers.length);
  }
  evidence.test_evidence.status.result = 'pass';
  assert.ok(buildDeliveryReportV2(request).blockers.length, 'envelope cannot claim pass over a recorded failure');
});

test('QC preserves a named pass and a named failure in the same current run', async () => {
  const { createTicketUpdatePlan } = await import('../../_refs/product/ticket-intake.mjs');
  const request = { ...input(), presentation: 2, validation_evidence: twoCriteriaValidation() };
  delete request.report.checks[0].evidence_url;
  request.report.checks.push({ id: 'AC-002', steps: 'Check the refund.' });
  const packet = request.validation_evidence.test_evidence;
  packet.runs.pop();
  Object.assign(packet.runs[0], { exit_code: 1, passed: 1, failed: 1 });
  Object.assign(packet.cases[1], { result: 'fail', evidence_run_id: packet.runs[0].run_id, test_ref: 'totals.test.mjs#refund' });
  packet.status.result = 'fail';

  const qc = createTicketUpdatePlan(request);
  assert.deepEqual(qc.blockers, []);
  const [passed, pending] = qc.plan.presentation.report.criteria;
  assert.deepEqual([passed.result, pending.result], ['passed', 'pending']);
  assert.deepEqual(passed.test_refs, ['totals.test.mjs#determinism']);
  assert.deepEqual(pending.test_refs, ['totals.test.mjs#refund']);
  assert.deepEqual(passed.run_refs, [packet.runs[0].run_id]);
  assert.match(pending.reason, /case-second/);
  assert.equal(createTicketUpdatePlan({ ...request, purpose: 'final-acceptance' }).status, 'blocked');

  // An out-of-scope case cannot prove a pass. It can contradict the exact test
  // result that this QC handoff attributes to the same run.
  for (const result of ['fail', 'skipped', 'blocked', 'not-run']) {
    const disputed = structuredClone(request);
    const evidence = disputed.validation_evidence.test_evidence;
    evidence.cases.push({ ...evidence.cases[0], case_id: 'case-unmapped-alias', result });
    if (result === 'fail') evidence.runs[0].failed++;
    if (result === 'skipped') evidence.runs[0].skipped++;
    assert.equal(createTicketUpdatePlan(disputed).status, 'blocked', result);
  }
  for (const [result, countField] of [['pass', 'passed'], ['fail', 'failed'], ['skipped', 'skipped']]) {
    const overcount = structuredClone(request);
    const evidence = overcount.validation_evidence.test_evidence;
    const other = { ...evidence.cases[0], case_id: 'case-extra-outcome', test_ref: 'totals.test.mjs#other', result };
    evidence.cases.push(other);
    assert.ok(createTicketUpdatePlan(overcount).blockers.includes('RUN_CASE_COUNT_MISMATCH'), result);
    evidence.runs[0][countField]++;
    evidence.cases.push({ ...other, case_id: 'case-extra-mapping' });
    assert.equal(createTicketUpdatePlan(overcount).status, 'ready', 'several mappings can reference the same outcome');
  }
  const unrelated = structuredClone(request);
  const evidence = unrelated.validation_evidence.test_evidence;
  evidence.runs[0].failed++;
  evidence.cases.push({ ...evidence.cases[0], case_id: 'case-unmapped-ref', result: 'fail', test_ref: 'totals.test.mjs#other' });
  evidence.runs.push({ ...evidence.runs[0], run_id: 'run-other', passed: 0, failed: 1 });
  evidence.cases.push({ ...evidence.cases[0], case_id: 'case-unmapped-run', result: 'fail', evidence_run_id: 'run-other' });
  evidence.cases.push({ ...evidence.cases[1], case_id: 'case-unmapped-run-other', evidence_run_id: 'run-other' });
  // Relabeling a conflicting outcome as an unmapped case cannot erase it.
  assert.ok(createTicketUpdatePlan(unrelated).blockers.includes('LATER_RUN_NOT_PASSED'));
  evidence.runs.at(-1).command = 'node --test other.test.mjs';
  evidence.cases.at(-2).test_ref = 'other.test.mjs#different';
  evidence.cases.at(-1).test_ref = 'other.test.mjs#different';
  assert.equal(createTicketUpdatePlan(unrelated).plan.presentation.report.criteria[0].result, 'passed');

  for (const change of [
    p => { p.cases.push(null); },
    p => { p.runs[0].passed = null; },
    p => { p.runs[0].passed = 0; },
    p => { p.cases[1].test_ref = p.cases[0].test_ref; },
    p => { p.runs[0].interrupted = true; },
    p => { p.runs[0].config_fingerprint = 'sha256:v1:' + '0'.repeat(64); },
  ]) {
    const changed = structuredClone(request);
    change(changed.validation_evidence.test_evidence);
    assert.equal(createTicketUpdatePlan(changed).status, 'blocked', String(change));
  }
});

function preparation(request, rows) {
  const current = request.validation_evidence.current;
  return { owner_repository_id: request.snapshot.owner_repository_id, change_ref: request.snapshot.change_ref,
    source_revision: request.snapshot.revision, associated_HEAD_or_diff: current.associated_HEAD_or_diff,
    config_fingerprint: current.config_fingerprint, environment_fingerprint: current.environment_fingerprint,
    environment: request.report.environment, observed_at: '2026-12-09T08:00:00.000Z', rows };
}
const grant = { type: 'permission', content: 'Grant order view to the sample role.', env: 'QC',
  owner: 'Identity team', status: 'pending', blocks_test: true, ac_refs: ['AC-001'] };

test('only linked AC wait for an unfinished prerequisite and a current ready row restores its original result', async () => {
  const { buildDeliveryReportV2, renderDeliveryReportV2 } = await api();
  const request = input();
  request.validation_evidence = twoCriteriaValidation();
  delete request.report.checks[0].evidence_url;
  request.report.checks.push({ id: 'AC-002', steps: 'Compare the second total.', observed: 'The two records match.' });
  request.validation_evidence.test_prerequisites = preparation(request, [structuredClone(grant)]);
  const render = report => renderDeliveryReportV2({ marker, purpose: request.purpose, report, link_policy: policy });
  for (const language of ['en', 'vi']) {
    request.language = language;
    const pending = buildDeliveryReportV2(request);
    assert.deepEqual(pending.blockers, []);
    assert.deepEqual(pending.report.criteria.map(row => row.result), ['pending', 'passed']);
    const body = render(pending.report);
    const section = language === 'en' ? 'Test prerequisites' : 'Chuẩn bị trước khi test';
    const criteria = language === 'en' ? 'Approved acceptance criteria' : 'Tiêu chí nghiệm thu đã chốt';
    assert.ok(body.indexOf(request.report.route) < body.indexOf(section));
    assert.ok(body.indexOf(section) < body.indexOf(criteria));
    assert.ok(body.includes(grant.owner) && body.includes('2026-12-09T08:00:00.000Z'));
    assert.ok(body.includes('The two records match.'), 'the independent AC retains its observation');
    pending.report.criteria[0].result = 'passed';
    pending.report.implementation_status = 'PASS';
    assert.throws(() => render(pending.report), 'an optimistic stored grade cannot override blocking preparation');
  }
  assert.ok(buildDeliveryReportV2({ ...request, purpose: 'final-acceptance' }).blockers.length);
  const unknownOwner = structuredClone(request);
  delete unknownOwner.validation_evidence.test_prerequisites.rows[0].owner;
  unknownOwner.validation_evidence.test_prerequisites.rows[0].status = 'ready';
  assert.equal(buildDeliveryReportV2(unknownOwner).report.criteria[0].result, 'pending');
  assert.equal(buildDeliveryReportV2(unknownOwner).report.test_prerequisites.rows[0].status, 'unknown');
  unknownOwner.validation_evidence.test_prerequisites.rows[0].blocks_test = false;
  assert.deepEqual(buildDeliveryReportV2(unknownOwner).report.criteria.map(row => row.result), ['passed', 'passed']);
  request.validation_evidence.test_prerequisites.rows[0].status = 'ready';
  const ready = buildDeliveryReportV2({ ...request, purpose: 'final-acceptance' });
  assert.deepEqual(ready.blockers, []);
  assert.deepEqual(ready.report.criteria.map(row => row.result), ['passed', 'passed']);
});

test('explicitly checked empty preparations receive only a reference note and absent inputs retain v1 and v2 bytes', async () => {
  const { createHash } = await import('node:crypto');
  const { createTicketUpdatePlan } = await import('../../_refs/product/ticket-intake.mjs');
  const { buildDeliveryReportV2, renderDeliveryReportV2 } = await api();
  const base = delivery();
  const scope = { origins: ['https://qa.example.com'], route_query: [] };
  const request = { ...base, language: 'en', purpose: 'qc-handoff', link_policy: scope, report: {
    environment: 'QC', date: '2026-12-09', changes: ['Normalize submitted totals.', 'Keep decimal places stable.'],
    route: 'https://qa.example.com/orders', checks: [{ id: 'AC-001', steps: 'Submit twice.', observed: 'The totals matched.' }], limitations: [] } };
  const digest = value => createHash('sha256').update(value).digest('hex');
  const render = () => renderDeliveryReportV2({ marker: '<!-- sdcorejs-delivery:' + 'e'.repeat(64) + ' -->',
    purpose: request.purpose, report: buildDeliveryReportV2(request).report, link_policy: scope });
  assert.equal(digest(createTicketUpdatePlan({ ...base, presentation: 1 }).plan.payload.body), '68439193847c77cd94cca139ba29c6514c26a52cf5f79c87dbb4e23a4a72065c');
  assert.equal(digest(render()), '139908cbd3ebc6ba105566faec19a762c2ce869f315365ab3204c0c5a84a9740');
  assert.equal(Object.hasOwn(buildDeliveryReportV2(request).report, 'test_prerequisites'), false);
  request.validation_evidence.test_prerequisites = preparation(request, []);
  assert.doesNotMatch(render(), /#### Test prerequisites/u);
  assert.match(render(), /<details>[\s\S]*Checked: no test prerequisites\.[\s\S]*<\/details>/u);
});

test('prerequisites require independent fresh scoped observations and never echo unsafe evidence on refusal', async () => {
  const { buildDeliveryReportV2 } = await api();
  for (const corrupt of [
    packet => { packet.owner_repository_id = 'github.com/example/other'; },
    packet => { packet.change_ref = 'elsewhere'; },
    packet => { packet.source_revision = 'stale-ticket'; },
    packet => { packet.associated_HEAD_or_diff = 'stale-diff'; },
    packet => { packet.config_fingerprint = 'stale-config'; },
    packet => { packet.environment_fingerprint = 'stale-environment'; },
    packet => { packet.environment = 'production'; },
    packet => { packet.observed_at = '2026-02-31T10:00:00Z'; },
    packet => { packet.rows[0].ac_refs = ['AC-999']; },
    packet => { packet.rows[0].content = 'password=sample-credential'; },
    packet => { packet.rows[0].env = 'other'; },
  ]) {
    const request = input();
    const packet = preparation(request, [structuredClone(grant)]);
    corrupt(packet);
    request.validation_evidence.test_prerequisites = packet;
    const built = buildDeliveryReportV2(request);
    assert.ok(built.blockers.length, String(corrupt));
    assert.equal(built.report, null);
    assert.ok(!JSON.stringify(built).includes('sample-credential'));
  }
  const request = input();
  request.report.test_prerequisites = preparation(request, [{ ...grant, status: 'ready' }]);
  assert.ok(buildDeliveryReportV2(request).blockers.length);
});
