// A pure public projection. The ticket owner reopens the source, current evidence
// and project link policy before checking the authorized payload and readback.
import { isIP } from 'node:net';
import { evaluateValidationEvidence, VALIDATION_EVIDENCE_CLASSES, VALIDATION_LEVELS } from '../shared/validation-map.mjs';
import { uiFreshnessFields, uiSurfaceFields } from '../shared/ui-self-review.mjs';
import { assessTestPrerequisites, formatTestPrerequisites, prerequisiteStatus } from './test-prerequisites.mjs';
import { scanSecrets } from './task-breakdown/safety.mjs';

const PURPOSES = ['qc-handoff', 'final-acceptance'];
const LAYERS = { ui: 'browser-e2e', api: 'api-e2e', cli: 'integration', job: 'integration' };
const RESULTS = ['passed', 'pending', 'not-applicable'];
const AC = /^AC-(?!000)\d{3}$/u;
const MARKER = /^<!-- sdcorejs-delivery:[a-f0-9]{64} -->$/u;
const DIGEST = /^sha256:(?:v1:)?[a-f0-9]{64}$/u;
const own = (value, key) => Object.hasOwn(value, key);
const unique = items => [...new Set(items)];
const labels = {
  en: { open: 'Delivery report', close: 'End of delivery report', qc: 'QC handoff', acceptance: 'Final acceptance',
    passed: 'Passed', pending: 'Pending QC', 'not-applicable': 'Not applicable', changes: 'What changed',
    route: 'Where to test', approved: 'Approved acceptance criteria', criterion: 'Criterion', steps: 'How to check',
    data: 'Test data', observed: 'Observed', proof: 'Evidence and test layer', result: 'Result',
    missing: 'No observation recorded', proposals: 'Proposed criteria and edge cases', proposed: 'Pending BA approval',
    limits: 'Remaining work and limitations', build: 'Build and automated tests', revision: 'Code revision',
    specs: 'Mapped spec files', tests: 'Mapped test references', run: 'Runs', mr: 'Merge request', deploy: 'Deployment job', versions: 'Versions',
  },
  vi: { open: 'Báo cáo bàn giao', close: 'Kết thúc báo cáo bàn giao', qc: 'Bàn giao QC', acceptance: 'Nghiệm thu cuối',
    passed: 'Đạt', pending: 'Chờ QC', 'not-applicable': 'Không áp dụng', changes: 'Đã thay đổi',
    route: 'Kiểm ở đâu', approved: 'Tiêu chí nghiệm thu đã chốt', criterion: 'Tiêu chí', steps: 'Kiểm thế nào',
    data: 'Dữ liệu thử', observed: 'Quan sát được', proof: 'Bằng chứng và lớp kiểm thử', result: 'Kết quả',
    missing: 'Chưa ghi nhận quan sát', proposals: 'AC và ca biên đề xuất', proposed: 'Chờ BA duyệt',
    limits: 'Chưa làm và giới hạn', build: 'Build và kiểm thử tự động', revision: 'Phiên bản mã',
    specs: 'File spec gắn với AC', tests: 'Kiểm thử gắn với AC', run: 'Lần chạy', mr: 'Merge request', deploy: 'Job triển khai', versions: 'Phiên bản',
  },
};

function requireValue(condition, code = 'QC_REPORT_INVALID') {
  if (!condition) throw new TypeError(code);
}
function object(value, allowed, required = allowed) {
  requireValue(value && Object.getPrototypeOf(value) === Object.prototype &&
    Object.keys(value).every(key => allowed.includes(key)) && required.every(key => own(value, key)));
  return value;
}
function list(value, mapper, min = 0, max = Infinity) {
  requireValue(Array.isArray(value) && value.length >= min && value.length <= max);
  return Array.from(value, mapper);
}
function safeText(value) {
  requireValue(typeof value === 'string' && value.length > 0 && value === value.trim() &&
    !/[\p{Cc}\p{Cf}<>]|(?:sdcorejs[-:]delivery|sdcorejs\s*[▸◂]|[a-z][a-z\d+.-]*:\/\/|https?:|www\.|\]\s*\()/iu.test(value) &&
    !/\b(?:password|passwd|api[_-]?key|access[_-]?token|client[_-]?secret|authorization|cookie|token)["']?\s*[:=]\s*\S/iu.test(value) &&
    !scanSecrets(value, { publicOutput: true }).findings.length);
  return value;
}
function optional(value, check) {
  return value == null ? null : check(value);
}
function criterionId(value) {
  requireValue(typeof value === 'string' && AC.test(value));
  return value;
}
function date(value) {
  requireValue(typeof value === 'string' && /^\d{4}-\d\d-\d\d$/u.test(value));
  const parsed = new Date(value);
  requireValue(!Number.isNaN(parsed.valueOf()) && parsed.toISOString().startsWith(value + 'T'));
  return value;
}

// Only a separate host-supplied policy may authorize sites and route parameters.
// Reject invalid raw values entirely because the write plan also stores the input.
function publicUrl(raw) {
  requireValue(typeof raw === 'string' && /^https:\/\//u.test(raw) &&
    !/[\s\\<>`|#\p{Cf}]/u.test(raw) && !/%(?:2e|2f|5c|25|00)/iu.test(raw) &&
    !/(?:^|\/)\.{1,2}(?:\/|\?|$)/u.test(raw) && !raw.slice(8).includes('://'));
  const url = new URL(raw);
  requireValue(!url.username && !url.password && !raw.slice(8).split(/[/?]/u)[0].includes('@') &&
    url.hostname.includes('.') && !isIP(url.hostname.replace(/^\[|\]$/gu, '')) &&
    !/(?:^|\.)(?:localhost|local|internal|test|invalid)\.?$/iu.test(url.hostname));
  requireValue(!scanSecrets(url.hostname, { publicOutput: true }).findings.length);
  safeText(decodeURIComponent(url.pathname));
  return url;
}
function linkPolicy(input) {
  object(input, ['origins', 'route_query']);
  const origins = list(input.origins, raw => {
    const url = publicUrl(raw);
    requireValue(raw === url.origin);
    return raw;
  }, 1);
  const keys = list(input.route_query, key => {
    requireValue(typeof key === 'string' && /^[a-z][a-z\d_-]*$/iu.test(key) &&
      !/(?:token|secret|password|session|auth|cookie|credential|api.?key|signature|redirect|callback|url)/iu.test(key));
    return safeText(key);
  });
  requireValue(unique(origins).length === origins.length && unique(keys).length === keys.length);
  return { origins, keys };
}
function link(raw, policy, route = false) {
  const url = publicUrl(raw);
  requireValue(policy.origins.includes(url.origin));
  const seen = new Set();
  for (const [key, value] of url.searchParams) {
    requireValue(route && policy.keys.includes(key) && !seen.has(key) &&
      /^[\p{L}\p{N}][\p{L}\p{N}_.~-]{0,127}$/u.test(value));
    safeText(value);
    seen.add(key);
  }
  return url.href;
}
function buildFields(input, policy) {
  object(input, ['merge_request', 'deploy_job', 'versions'], []);
  return {
    merge_request: optional(input.merge_request, value => link(value, policy)),
    deploy_job: optional(input.deploy_job, value => link(value, policy)),
    versions: list(input.versions ?? [], safeText),
  };
}

export function validateDeliveryReportInputV2(input, link_policy) {
  const policy = linkPolicy(link_policy);
  object(input, ['environment', 'date', 'changes', 'route', 'checks', 'edge_cases', 'limitations', 'build'],
    ['environment', 'date', 'changes', 'route', 'checks', 'limitations']);
  const checks = list(input.checks, check => {
    object(check, ['id', 'steps', 'observed', 'test_data', 'evidence_url'], ['id', 'steps']);
    return { id: criterionId(check.id), steps: safeText(check.steps), observed: optional(check.observed, safeText),
      test_data: optional(check.test_data, safeText), evidence_url: optional(check.evidence_url, value => link(value, policy)) };
  });
  requireValue(unique(checks.map(row => row.id)).length === checks.length);
  const changes = list(input.changes, safeText, 2, 4);
  requireValue(unique(changes).length === changes.length);
  return { environment: safeText(input.environment), date: date(input.date), changes,
    route: link(input.route, policy, true), checks, edge_cases: list(input.edge_cases ?? [], safeText),
    limitations: list(input.limitations, safeText), build: buildFields(input.build ?? {}, policy) };
}

function requiredBehaviors(policy, ids, records) {
  const result = new Map(ids.map(id => [id, []]));
  requireValue(policy && !('behavior' in policy && 'behaviors' in policy));
  const grouped = 'behaviors' in policy;
  for (const entry of list(grouped ? policy.behaviors : [policy], value => value, 1)) {
    requireValue(entry && (own(LAYERS, entry.behavior) || ['pure-logic', 'documentation'].includes(entry.behavior)));
    const refs = list(entry.acceptance_criterion_refs ?? (grouped ? [] : ids), criterionId, 1);
    requireValue(unique(refs).length === refs.length && refs.every(id => result.has(id)));
    if (!own(LAYERS, entry.behavior)) {
      const decision = records.find(row => row.id === entry.exception?.decision_ref && row.type === 'decision' && row.status === 'approved');
      requireValue(decision && refs.every(id => decision.downstream_refs.includes(id)));
      safeText(entry.exception.reason);
    }
    for (const id of refs) result.get(id).push(entry.behavior);
  }
  requireValue([...result.values()].every(scopes => scopes.length > 0));
  return result;
}

function failedCase(evidence, id) {
  const claim = evidence.test_evidence.cases.find(item => item.case_id === id && item.result === 'fail');
  const run = claim && evidence.test_evidence.runs.find(item => item.run_id === claim.evidence_run_id);
  return Boolean(run && run.stale === false && run.interrupted === false && run.redactions_applied === true &&
    run.failed > 0 && run.associated_HEAD_or_diff === evidence.current.associated_HEAD_or_diff);
}

// A failing suite cannot satisfy final acceptance. For QC, its named pass is
// attributable only when this same run also records a distinct, mapped failure.
function mixedRunPasses(evidence) {
  const mapped = new Set(evidence.validation_map.filter(row => row.automation === 'automated').flatMap(row => row.case_ids));
  const { runs, cases } = evidence.test_evidence;
  const mixed = new Map(runs.filter(run => run.exit_code !== 0 && run.passed > 0 && run.failed > 0 &&
    run.stale === false && run.interrupted === false && run.redactions_applied === true &&
    run.associated_HEAD_or_diff === evidence.current.associated_HEAD_or_diff)
    .map(run => [run.run_id, { mappedFailure: false, nonPassingRefs: new Set() }]));
  for (const claim of cases) {
    const run = mixed.get(claim.evidence_run_id);
    if (!run || claim.result === 'pass') continue;
    run.nonPassingRefs.add(claim.test_ref);
    if (claim.result === 'fail' && mapped.has(claim.case_id)) run.mappedFailure = true;
  }
  return new Set(cases.filter(claim => {
    const run = mixed.get(claim.evidence_run_id);
    return claim.result === 'pass' && mapped.has(claim.case_id) && run?.mappedFailure && !run.nonPassingRefs.has(claim.test_ref);
  }).map(claim => claim.case_id));
}

function contradictsObservedRunCounts(evidence) {
  const packet = evidence?.test_evidence;
  if (!Array.isArray(evidence?.validation_map) || !Array.isArray(packet?.runs) || !Array.isArray(packet?.cases)) return false;
  const mapped = new Set(evidence.validation_map.flatMap(row =>
    row?.automation === 'automated' && Array.isArray(row.case_ids) ? row.case_ids : []));
  const mappedRuns = new Set(packet.cases.flatMap(claim =>
    claim?.evidence_run_id && mapped.has(claim.case_id) ? [claim.evidence_run_id] : []));
  const runs = new Map(packet.runs.filter(run => run?.run_id && mappedRuns.has(run.run_id)).map(run => [
    run.run_id, { run, passed: new Set(), failed: new Set(), skipped: new Set() },
  ]));
  const countFields = new Map([['pass', 'passed'], ['fail', 'failed'], ['skipped', 'skipped']]);
  for (const claim of packet.cases) {
    if (!claim?.case_id || typeof claim.test_ref !== 'string' || !claim.test_ref.trim()) continue;
    const entry = runs.get(claim.evidence_run_id);
    const field = countFields.get(claim.result);
    if (!entry || !field || !Number.isInteger(entry.run[field])) continue;
    // One test can prove several ACs; the suite can also contain unrelated tests.
    entry[field].add(claim.test_ref);
    if (entry[field].size > entry.run[field]) return true;
  }
  return false;
}

/** QC can report missing cases and attributable outcomes inside an honestly recorded failed run. */
export function deliveryEvidenceBlockersV2(purpose, evidence, evaluated) {
  const issues = evaluated?.blockers;
  if (!Array.isArray(issues)) return ['VALIDATION_EVIDENCE_INVALID'];
  if (contradictsObservedRunCounts(evidence)) return unique([...issues.map(issue => issue.code), 'RUN_CASE_COUNT_MISMATCH']);
  const qcIssues = ['AC_EVIDENCE_MISSING', 'TEST_STATUS_NOT_READY', 'EXECUTION_NOT_PASSED'];
  if (purpose !== 'qc-handoff' || issues.some(issue => !qcIssues.includes(issue.code))) {
    return unique(issues.map(issue => issue.code));
  }
  const status = evidence?.test_evidence?.status ?? {};
  const failedEnvelope = ['planned', 'approved'].includes(status.planning) && status.evidence === 'current' &&
    ['written', 'updated', 'existing'].includes(status.authoring) && status.executability === 'ready' &&
    status.execution === 'executed' && status.result === 'fail' && status.documentation !== 'blocked';
  const mappedCaseId = issue => {
    const id = /^validation_evidence\.(case-[a-z0-9-]+)$/u.exec(issue.path)?.[1];
    return id && evidence?.validation_map?.some(row => row.automation === 'automated' && row.case_ids?.includes(id)) ? id : null;
  };
  const reportedFailure = issue => {
    const id = mappedCaseId(issue);
    return id && failedCase(evidence, id);
  };
  const hasFailure = issues.some(issue => issue.code === 'EXECUTION_NOT_PASSED' && reportedFailure(issue));
  const mixedPasses = failedEnvelope && hasFailure ? mixedRunPasses(evidence) : new Set();
  const hasCurrentCase = hasFailure || evaluated.lifecycle?.some(item => item.state === 'passed' &&
    evidence.test_evidence.cases.some(claim => claim.case_id === item.case_id &&
      evidence.test_evidence.runs.some(run => run.run_id === claim.evidence_run_id && run.stale === false &&
        run.interrupted === false && run.associated_HEAD_or_diff === evidence.current.associated_HEAD_or_diff)));
  return unique(issues.filter(issue => {
    if (issue.code === 'AC_EVIDENCE_MISSING') {
      const id = /^validation_evidence\.(case-[a-z0-9-]+)$/u.exec(issue.path)?.[1];
      return !id || !hasCurrentCase || !evidence.validation_map.some(row => row.automation === 'automated' && row.case_ids?.includes(id));
    }
    if (issue.code === 'TEST_STATUS_NOT_READY') return !failedEnvelope || !hasFailure;
    if (issue.code === 'EXECUTION_NOT_PASSED') return !failedEnvelope || !(reportedFailure(issue) || mixedPasses.has(mappedCaseId(issue)));
    return true;
  }).map(issue => issue.code));
}

function criterionReport(record, check, context) {
  const { evidence, evaluated, behaviors, language, passed } = context;
  const rows = evidence.validation_map.filter(row => row.acceptance_criterion_id === record.id);
  requireValue(rows.length > 0);
  const active = rows.filter(row => row.automation !== 'not-applicable');
  const ids = unique(active.filter(row => row.automation === 'automated').flatMap(row => row.case_ids));
  const failed = ids.filter(id => failedCase(evidence, id));
  const missing = ids.filter(id => !evidence.test_evidence.cases.some(item => item.case_id === id));
  const executed = ids.filter(id => passed.has(id) || failed.includes(id))
    .map(id => evidence.test_evidence.cases.find(item => item.case_id === id));
  const executedIds = new Set(executed.map(item => item.case_id));
  // With several levels on one approved row, a partial run cannot attribute a level to an individual case.
  const attainedLevels = active.filter(row => row.automation === 'automated' && row.case_ids.length &&
    (row.levels.length === 1 ? row.case_ids.some(id => executedIds.has(id)) : row.case_ids.every(id => executedIds.has(id))))
    .flatMap(row => row.levels);
  const runs = unique(executed.map(item => item.evidence_run_id))
    .map(id => evidence.test_evidence.runs.find(run => run.run_id === id));
  const covered = behaviors.get(record.id).every(scope => !own(LAYERS, scope) || active.some(row =>
    row.levels.includes(LAYERS[scope]) && row.evidence_class === 'FULL_E2E' && row.automation === 'automated' &&
    row.case_ids.every(id => passed.has(id))));
  const automated = active.length > 0 && active.every(row => row.automation === 'automated' &&
    row.case_ids.length > 0 && row.case_ids.every(id => passed.has(id)));
  const result = !active.length && covered ? 'not-applicable' : automated && covered && check?.observed ? 'passed' : 'pending';
  const url = check?.evidence_url ?? null;
  if (url) {
    const matches = runs.filter(run => run.redactions_applied === true && run.artifacts_created.includes(url));
    requireValue(matches.length > 0, 'QC_EVIDENCE_LINK_UNBOUND');
    if (/\.(?:png|webp|jpe?g)$/iu.test(new URL(url).pathname)) {
      const targetIds = new Set(active.flatMap(row => [...(row.ui_self_review?.targets ?? []), ...(row.ui_handoff?.targets ?? [])]).map(target => target.id));
      const publicSamples = [...(evaluated.ui_handoff ?? []), ...(evaluated.ui_self_review?.samples ?? [])];
      requireValue(publicSamples.some(sample => sample.result === 'PASS' && targetIds.has(sample.target_id) && sample.evidence_ref === url),
        'QC_CAPTURE_REDACTION_UNVERIFIED');
    }
  }
  const notes = [];
  if (failed.length) notes.push((language === 'vi' ? 'Kiểm thử trượt · ' : 'Failed test · ') + failed.join(', '));
  if (missing.length) notes.push((language === 'vi' ? 'Chưa có bằng chứng · ' : 'Missing current case evidence · ') + missing.join(', '));
  if (!active.length) notes.push(...rows.map(row => row.rationale));
  const observed = failed.length || missing.length ? null : (check?.observed ?? null);
  return { id: record.id, statement: safeText(record.statement), steps: safeText(check?.steps ?? record.behavior),
    test_data: check?.test_data ?? null, observed, evidence_url: url, result,
    levels: unique(attainedLevels), classes: unique(runs.map(run => run.evidence_class)),
    test_refs: unique(executed.map(item => safeText(item.test_ref))), run_refs: runs.map(run => safeText(run.run_id)),
    proof_refs: unique(runs.map(run => { requireValue(DIGEST.test(run.output_digest)); return run.output_digest; })),
    reason: notes.length ? safeText(notes.join(' · ')) : null };
}
function checkPrerequisiteProjection(preparation, ids, environment) {
  object(preparation, ['observed_at', 'environment', 'rows']);
  const { observed_at: observed, rows } = preparation;
  requireValue(typeof observed === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/u.test(observed),
    'PREREQ_EVIDENCE_INVALID');
  const iso = observed.includes('.') ? observed : observed.replace(/Z$/u, '.000Z');
  requireValue(Number.isFinite(Date.parse(observed)) && new Date(observed).toISOString() === iso, 'PREREQ_EVIDENCE_INVALID');
  requireValue(safeText(preparation.environment) === environment && Array.isArray(rows), 'PREREQ_EVIDENCE_INVALID');
  const assessment = assessTestPrerequisites(rows, { criterionIds: ids });
  if (assessment.errors.length) throw new TypeError(assessment.errors.find(error => error.code === 'PREREQ_SECRET')?.code ?? assessment.errors[0].code);
  for (const row of rows) {
    safeText(row.content);
    if (row.env !== undefined) requireValue(safeText(row.env) === environment, 'PREREQ_SCOPE_MISMATCH');
    if (row.owner !== undefined) safeText(row.owner);
  }
  return new Set(assessment.blocked_criteria);
}

function currentPrerequisites(packet, snapshot, current, ids, environment) {
  const scope = { owner_repository_id: snapshot.owner_repository_id, change_ref: snapshot.change_ref,
    source_revision: snapshot.revision, associated_HEAD_or_diff: current.associated_HEAD_or_diff,
    config_fingerprint: current.config_fingerprint, environment_fingerprint: current.environment_fingerprint };
  object(packet, [...Object.keys(scope), 'observed_at', 'environment', 'rows']);
  requireValue(Object.entries(scope).every(([key, expected]) => typeof expected === 'string' && expected.length > 0 &&
    packet[key] === expected), 'PREREQ_SCOPE_MISMATCH');
  const preparation = { observed_at: packet.observed_at, environment: packet.environment, rows: structuredClone(packet.rows) };
  const blocked = checkPrerequisiteProjection(preparation, ids, environment);
  for (const row of preparation.rows) if (row.status === 'ready') row.status = prerequisiteStatus(row);
  return { preparation, blocked };
}

function reportStatus(criteria) {
  return criteria.some(row => row.result === 'pending') ? 'QC_PENDING' : 'PASS';
}

/** The caller still verifies snapshot identity, ownership and authorization at write/readback. */
export function buildDeliveryReportV2({ purpose, report: input, link_policy, validation_evidence: evidence, e2e_policy, snapshot, language = 'en', visual_rows = [], differences = [] }) {
  try {
    requireValue(PURPOSES.includes(purpose) && own(labels, language));
    const source = validateDeliveryReportInputV2(input, link_policy);
    const evaluated = evaluateValidationEvidence(evidence);
    const blockers = deliveryEvidenceBlockersV2(purpose, evidence, evaluated);
    if (blockers.length) return { report: null, implementation_status: 'QC_PENDING', blockers };
    const records = evidence.decision_coverage.records;
    const accepted = records.filter(record => record.type === 'acceptance-criterion');
    const ids = accepted.map(record => criterionId(record.id));
    requireValue(ids.length > 0 && source.checks.every(row => ids.includes(row.id)));
    const behaviors = requiredBehaviors(e2e_policy, ids, records);
    const passed = new Set(evaluated.lifecycle.filter(item => item.state === 'passed').map(item => item.case_id));
    if (purpose === 'qc-handoff') for (const id of mixedRunPasses(evidence)) passed.add(id);
    const criteria = accepted.map(record => criterionReport(record, source.checks.find(check => check.id === record.id), { evidence, evaluated, behaviors, language, passed }));
    const observed = own(evidence, 'test_prerequisites') ?
      currentPrerequisites(evidence.test_prerequisites, snapshot, evidence.current, ids, source.environment) : null;
    if (observed) for (const row of criteria) if (observed.blocked.has(row.id)) row.result = 'pending';
    const status = reportStatus(criteria);
    if (purpose === 'final-acceptance' && status === 'QC_PENDING') throw new TypeError('QC_ACCEPTANCE_INCOMPLETE');
    const proposals = snapshot.requirements.flatMap(requirement => requirement.proposed_acceptance_criteria.map(proposal => {
      requireValue(proposal.status === 'proposed');
      return { id: criterionId(proposal.id), statement: safeText(proposal.statement) };
    }));
    const report = { purpose, implementation_status: status, language, ticket_id: safeText(snapshot.identity.id), environment: source.environment,
      date: source.date, changes: source.changes, route: source.route, criteria,
      proposals: [...proposals, ...source.edge_cases.map(statement => ({ id: null, statement }))],
      limitations: source.limitations, revision: safeText(evidence.current.associated_HEAD_or_diff), build: source.build,
      visual_rows: projectVisual(visual_rows, differences, evaluated, evidence, linkPolicy(link_policy)),
      ...(observed ? { test_prerequisites: observed.preparation } : {}) };
    return { report, implementation_status: status, blockers: [] };
  } catch (error) {
    const known = ['QC_ACCEPTANCE_INCOMPLETE', 'QC_EVIDENCE_LINK_UNBOUND', 'QC_CAPTURE_REDACTION_UNVERIFIED',
      'PREREQ_SECRET', 'PREREQ_INVALID', 'PREREQ_EVIDENCE_INVALID', 'PREREQ_SCOPE_MISMATCH'];
    return { report: null, implementation_status: 'QC_PENDING', blockers: [known.includes(error.message) ? error.message : 'QC_REPORT_INVALID'] };
  }
}

function displayReference(value, policy) {
  if (/^https:\/\//u.test(value)) return link(value, policy);
  if (typeof value === 'string' && DIGEST.test(value)) return value;
  requireValue(typeof value === 'string');
  const path = value.replace(/^artifact:\/\//u, '');
  requireValue(path.split('/').every(segment => /^[\p{L}\p{N}._~ -]+$/u.test(segment) && segment !== '..' && segment !== '.'));
  safeText(path);
  return value;
}

function validateVisual(row, policy) {
  const keys = ['section', 'screen', 'route', 'device', 'state', 'width', 'fixture', 'result', 'reference'];
  object(row, [...keys, 'remaining_differences'], keys);
  requireValue(['handoff', 'self-review', 'source'].includes(row.section));
  safeText(row.screen);
  requireValue(['PASS', 'MANUAL', 'NOT_APPLICABLE'].includes(row.result));
  displayReference(row.reference, policy);
  if (row.section === 'source') {
    requireValue([row.route, row.device, row.state, row.width, row.fixture].every(value => value === null));
  } else {
    requireValue(safeText(row.route).startsWith('/') && !/[?#]/u.test(row.route));
    safeText(row.device);
    safeText(row.state);
    requireValue(Number.isFinite(row.width) && row.width > 0);
    optional(row.fixture, safeText);
  }
  list(row.remaining_differences ?? [], safeText);
  return row;
}

function projectVisual(rows, differences, evaluated, evidence, policy) {
  const expected = [
    ...(evaluated.ui_handoff ?? []).map(sample => ['handoff', sample]),
    ...(evaluated.ui_self_review?.samples ?? []).map(sample => ['self-review', sample]),
    ...(evaluated.ui_self_review?.source_checks ?? []).map(sample => ['source', sample]),
  ];
  requireValue(Array.isArray(rows) && rows.length === expected.length);
  const visual = rows.map((value, index) => {
    const row = validateVisual(value, policy);
    const [section, sample] = expected[index];
    const ref = sample.evidence_ref.split(/[?#]/u, 1)[0];
    requireValue(row.section === section && row.screen === (sample.screen ?? sample.check_id) &&
      row.reference === displayReference(ref, policy) && row.result === sample.result);
    if (section !== 'source') requireValue(row.route === new URL(sample.route, 'https://route.invalid').pathname &&
      row.device === sample.device && row.state === sample.state && row.width === sample.content_width_css_px &&
      row.fixture === (sample.fixture_id ?? null));
    const current = section === 'self-review' ? (evidence.test_evidence.ui_self_review ?? []).find(record =>
      record.kind === 'running-app' && record.redactions_applied === true && record.target_id === sample.target_id &&
      record.fixture_id === sample.fixture_id && record.evidence_ref === sample.evidence_ref &&
      uiSurfaceFields.every(key => record[key] === sample[key]) && record.content_width_css_px === sample.content_width_css_px &&
      uiFreshnessFields.every(key => record[key] === evidence.current[key])) : null;
    requireValue(JSON.stringify(row.remaining_differences ?? []) === JSON.stringify(unique(current?.remaining_differences ?? [])));
    return row;
  });
  requireValue(JSON.stringify(differences) === JSON.stringify(unique(visual.flatMap(row => row.remaining_differences ?? []))));
  return visual;
}

function validateStoredReport(report, purpose, policy) {
  const keys = ['purpose', 'implementation_status', 'language', 'ticket_id', 'environment', 'date', 'changes', 'route',
    'criteria', 'proposals', 'limitations', 'revision', 'build', 'visual_rows'];
  object(report, [...keys, 'test_prerequisites'], keys);
  requireValue(PURPOSES.includes(purpose) && report.purpose === purpose && own(labels, report.language));
  safeText(report.ticket_id);
  safeText(report.environment);
  date(report.date);
  list(report.changes, safeText, 2, 4);
  requireValue(unique(report.changes).length === report.changes.length);
  requireValue(link(report.route, policy, true) === report.route);
  list(report.limitations, safeText);
  safeText(report.revision);
  buildFields(report.build, policy);
  list(report.visual_rows, row => validateVisual(row, policy));
  list(report.proposals, row => {
    object(row, ['id', 'statement']);
    optional(row.id, criterionId);
    safeText(row.statement);
  });
  list(report.criteria, row => {
    object(row, ['id', 'statement', 'steps', 'test_data', 'observed', 'evidence_url', 'result', 'levels',
      'classes', 'test_refs', 'run_refs', 'proof_refs', 'reason']);
    criterionId(row.id);
    safeText(row.statement);
    safeText(row.steps);
    optional(row.test_data, safeText);
    optional(row.observed, safeText);
    optional(row.reason, safeText);
    optional(row.evidence_url, value => link(value, policy));
    requireValue(RESULTS.includes(row.result));
    list(row.levels, value => requireValue(VALIDATION_LEVELS.includes(value)));
    list(row.classes, value => requireValue(VALIDATION_EVIDENCE_CLASSES.includes(value)));
    list(row.test_refs, safeText);
    list(row.run_refs, safeText);
    list(row.proof_refs, value => requireValue(typeof value === 'string' && DIGEST.test(value)));
    if (row.result === 'passed') requireValue(row.observed && row.levels.length && row.classes.length &&
      row.test_refs.length && row.run_refs.length && row.proof_refs.length);
    if (row.result === 'not-applicable') requireValue(row.reason && !row.levels.length && !row.run_refs.length);
  }, 1);
  if (own(report, 'test_prerequisites')) {
    const blocked = checkPrerequisiteProjection(report.test_prerequisites, report.criteria.map(row => row.id), report.environment);
    requireValue(report.criteria.every(row => !blocked.has(row.id) || row.result === 'pending'));
    requireValue(report.test_prerequisites.rows.every(row => row.status !== 'ready' || prerequisiteStatus(row) === 'ready'));
  }
  requireValue(unique(report.criteria.map(row => row.id)).length === report.criteria.length &&
    report.implementation_status === reportStatus(report.criteria) &&
    (purpose !== 'final-acceptance' || report.implementation_status === 'PASS'));
}

function escape(value) {
  return value.replaceAll('&', '&amp;').replace(/[\\|`*_#[\]~]/gu, '\\$&')
    .replaceAll('@', '&#64;').replace(/^(?:[-+>]|\d+[.)])(?=\s)/u, '\\$&');
}
function literal(value) {
  return /[`|\\]/u.test(value) ? escape(value) : '`' + value + '`';
}
function reference(value) {
  return value.startsWith('https://') ? '<' + value + '>' : literal(value);
}
function tableLine(values) {
  return '| ' + values.join(' | ') + ' |';
}

/** Validate the stored public projection and emit the exact Markdown used for write/readback. */
export function renderDeliveryReportV2({ marker, report, purpose, link_policy }) {
  requireValue(typeof marker === 'string' && MARKER.test(marker));
  validateStoredReport(report, purpose, linkPolicy(link_policy));
  const l = labels[report.language];
  const totals = RESULTS.map(result => l[result] + ' ' + report.criteria.filter(row => row.result === result).length).join(' · ');
  const output = ['sdcorejs ▸ ' + escape(report.ticket_id) + ' · **' + l.open + ' · ' + (purpose === 'qc-handoff' ? l.qc : l.acceptance) + '**',
    escape(report.environment) + ' · ' + report.date + ' · ' + totals,
    '#### ' + l.changes, report.changes.map(change => '- ' + escape(change)).join('\n'),
    '#### ' + l.route, reference(report.route)];
  const preparation = report.test_prerequisites;
  const formatted = formatTestPrerequisites(preparation?.rows, report.language);
  if (formatted?.markdown) {
    output.push('#### ' + formatted.title, escape(preparation.environment) + ' · ' + preparation.observed_at, formatted.markdown);
  }
  const headings = ['AC', l.criterion, l.steps, l.data, l.observed, l.proof, l.result];
  const rows = report.criteria.map(row => {
    const proof = [...row.levels, ...row.classes, ...row.run_refs].map(literal);
    if (row.evidence_url) proof.push(reference(row.evidence_url));
    else proof.push(...row.proof_refs.map(literal));
    return tableLine([row.id, escape(row.statement), escape(row.steps), row.test_data ? escape(row.test_data) : '—',
      row.observed ? escape(row.observed) : (row.reason ? escape(row.reason) : l.missing),
      proof.join(' · ') || '—', l[row.result]]);
  });
  output.push('#### ' + l.approved, [tableLine(headings), tableLine(headings.map(() => '---')), ...rows].join('\n'));
  if (report.visual_rows.length) {
    const screens = report.visual_rows.map(row => {
      const surface = [row.screen, row.route, row.device, row.state, row.width ? row.width + ' CSS px' : null, row.fixture]
        .filter(Boolean).map(escape).join(' · ');
      const differences = (row.remaining_differences ?? []).map(item => '  - ' + escape(item));
      return ['- ' + surface + ' · ' + literal(row.result) + ' · ' + reference(row.reference), ...differences].join('\n');
    });
    output.push('#### ' + (report.language === 'vi' ? 'Đối chiếu giao diện' : 'UI comparisons'), screens.join('\n'));
  }
  if (report.proposals.length) output.push('#### ' + l.proposals + ' · ' + l.proposed,
    report.proposals.map(row => '- ' + (row.id ? row.id + ' · ' : '') + escape(row.statement)).join('\n'));
  if (report.limitations.length) output.push('#### ' + l.limits, report.limitations.map(item => '- ' + escape(item)).join('\n'));
  const tests = unique(report.criteria.flatMap(row => row.test_refs));
  const specs = unique(tests.map(ref => ref.split('#', 1)[0]));
  const runs = unique(report.criteria.flatMap(row => row.run_refs));
  const build = ['- ' + l.revision + ' · ' + literal(report.revision),
    '- ' + l.specs + ' (' + specs.length + ')' + (specs.length ? ' · ' + specs.map(literal).join(', ') : ''),
    '- ' + l.tests + ' (' + tests.length + ')' + (tests.length ? ' · ' + tests.map(literal).join(', ') : ''),
    ...[[l.run, runs], [l.versions, report.build.versions]].filter(([, values]) => values.length)
      .map(([label, values]) => '- ' + label + ' · ' + values.map(literal).join(', ')),
    ...[[l.mr, report.build.merge_request], [l.deploy, report.build.deploy_job]].filter(([, url]) => url)
      .map(([label, url]) => '- ' + label + ' · ' + reference(url))];
  if (formatted?.checked_none) build.push('- ' + formatted.checked_none + ' ' + preparation.observed_at);
  output.push('<details>\n<summary>' + l.build + '</summary>\n\n' + build.join('\n') + '\n\n</details>',
    'sdcorejs ◂ ' + escape(report.ticket_id) + ' · ' + l.close, marker);
  return output.join('\n\n');
}
