import assert from 'node:assert/strict';
import test from 'node:test';
import { createTicketSnapshot } from '../../_refs/product/ticket-intake.mjs';
import { delivery, intake, setFullE2E, twoCriteriaValidation } from './fixtures/ticket-intake-inputs.mjs';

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
    r => { r.report.route = 'https://user:pass@qa.example.com/orders'; },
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
  const evidence = twoCriteriaValidation();
  request.validation_evidence = evidence;
  delete request.report.checks[0].evidence_url;
  request.report.checks.push({ id: 'AC-002', steps: 'Retry the other operation.', observed: 'An expected result is not proof.' });
  evidence.test_evidence.cases.pop();
  let outcome = buildDeliveryReportV2(request);
  assert.deepEqual(outcome.blockers, []);
  assert.deepEqual(outcome.report.criteria.map(row => row.result), ['passed', 'pending']);
  assert.match(outcome.report.criteria[1].reason, /case-second/u);
  assert.equal(outcome.report.criteria[1].observed, null);
  assert.ok(buildDeliveryReportV2({ ...request, purpose: 'final-acceptance' }).blockers.length);
  evidence.test_evidence.cases.push({ ...twoCriteriaValidation().test_evidence.cases[1], result: 'fail' });
  const run = evidence.test_evidence.runs[1];
  Object.assign(run, { exit_code: 1, passed: 0, failed: 1 });
  evidence.test_evidence.status.result = 'fail';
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
