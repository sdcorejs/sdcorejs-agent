import { realpathSync } from 'node:fs';
import { normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { apiPath, routePath, coversUiChanges, uiReuseOutcome, validUiReuseHandoff } from './ui-reuse-policy.mjs';

// The caller supplies observations from the running app and an independent final diff scope.
export const uiSurfaceFields = ['screen', 'route', 'device', 'state'];
export const uiFreshnessFields = ['associated_HEAD_or_diff', 'config_fingerprint', 'environment_fingerprint'];
export const isUiText = value => typeof value === 'string' && value.trim() !== '' && !/[\r\n\0]/u.test(value);
export const isUiObservation = value => typeof value === 'boolean' || Number.isFinite(value) || isUiText(value);
export const isUiFingerprint = value => typeof value === 'string' && /^sha256:v1:[a-f0-9]{64}$/u.test(value);

const reviewValue = value => value === null || value === '' || isUiObservation(value);

// Only the fields used to attribute and compare a capture cross a handoff.
// Collector diagnostics stay local even when the selected observations are redacted.
export function projectUiCaptureManifest(captures) {
  if (!Array.isArray(captures)) return null;
  const entries = [];
  const textFields = ['source', 'evidence_ref', 'evidence_hash', 'target_id', 'fixture_id', 'persona', ...uiSurfaceFields, ...uiFreshnessFields];
  for (const capture of captures) {
    if (!capture || !Object.hasOwn(capture, 'redactions_applied') || capture.redactions_applied !== true) return null;
    const entry = { redactions_applied: true };
    for (const field of textFields) {
      if (!Object.hasOwn(capture, field)) continue;
      if (!isUiText(capture[field])) return null;
      entry[field] = capture[field];
    }
    if (Object.hasOwn(capture, 'content_width_css_px')) {
      if (!Number.isFinite(capture.content_width_css_px)) return null;
      entry.content_width_css_px = capture.content_width_css_px;
    }
    if (Object.hasOwn(capture, 'observations')) {
      if (!Array.isArray(capture.observations) || !capture.observations.every(p => isUiText(p?.id) && reviewValue(p.observed))) return null;
      entry.observations = capture.observations.map(({ id, observed }) => ({ id, observed }));
    }
    entries.push(entry);
  }
  return entries;
}

const fixtureExpectation = (fixture, checkpoint) => {
  const override = fixture.checkpoints?.find(point => point.id === checkpoint.id);
  return override ? override.expected : checkpoint.expected;
};

const sourceKinds = new Set(['core-reuse', 'css-scope', 'ui-reuse']);
const coreProfiles = new Set(['core-ui-angular', 'legacy-core-ui-angular']);
export const isCoreUiProfile = profile => coreProfiles.has(profile);
const point = (code, path, message) => ({ code, path, message });
const sourceList = values => Array.isArray(values) && new Set(values).size === values.length &&
  values.every(value => sourceKinds.has(value));
const distinct = (rows, valid) => Array.isArray(rows) && rows.length > 0 &&
  rows.every(row => row && isUiText(row.id) && valid(row)) && new Set(rows.map(row => row.id)).size === rows.length;

export function validateUiReviewTargets(targets, path, seen = new Set()) {
  if (!Array.isArray(targets) || targets.length === 0) {
    return [point('UI_REVIEW_TARGET_INVALID', path, 'declare at least one review target')];
  }
  const blockers = [];
  for (const [index, t] of targets.entries()) {
    const location = path + '[' + index + ']';
    if (!t || !isUiText(t.id) || seen.has(t.id) || !isUiText(t.task) ||
        (t.persona !== undefined && !isUiText(t.persona)) || !uiSurfaceFields.every(key => isUiText(t[key])) || !Number.isFinite(t.content_width_css_px) ||
        t.content_width_css_px <= 0 || !distinct(t.checkpoints, p => reviewValue(p.expected)) ||
        (t.source_checks !== undefined && !sourceList(t.source_checks))) {
      blockers.push(point('UI_REVIEW_TARGET_INVALID', location, 'use a unique target, task, screen, route, state, device, usable width and observable checkpoints'));
      continue;
    }
    seen.add(t.id);
    if (!distinct(t.fixtures, f => isUiText(f.basis) && ['typical', 'boundary', 'static'].includes(f.kind))) {
      blockers.push(point('UI_REVIEW_FIXTURE_INVALID', location, 'each fixture needs a distinct id, kind and plausible basis'));
      continue;
    }
    const ids = new Set(t.checkpoints.map(p => p.id));
    if (t.fixtures.some(f => f.checkpoints !== undefined &&
        !distinct(f.checkpoints, p => ids.has(p.id) && reviewValue(p.expected)))) {
      blockers.push(point('UI_REVIEW_FIXTURE_INVALID', location, 'fixture expectations must name distinct target checkpoints and observable values'));
    }
    const kinds = new Set(t.fixtures.map(f => f.kind));
    if (kinds.has('static') ? t.fixtures.length !== 1 : !(kinds.has('typical') && kinds.has('boundary'))) {
      blockers.push(point('UI_REVIEW_FIXTURE_INVALID', location, 'use typical and boundary records for data-dependent UI or one justified static fixture'));
    }
  }
  return blockers;
}

const stylePath = /\.(?:css|scss|sass|less|styl)$/iu;
const uiPath = /\.(?:html?|tsx|jsx|vue|svelte|astro|razor|xaml|cshtml)$|\.(?:component|view|screen)\.[jt]s$/iu;
const auxiliaryPath = /(?:^|\/)(?:node_modules|__tests__|__fixtures__|fixtures|e2e|tests?|stories)(?:\/|$)|\.(?:test|spec|stories)\.[^.]+$/iu;
const documentationRoot = /^(?:docs?|documentation)\//iu;
const nonProductRoot = /^(?:tests?|e2e|fixtures|__fixtures__|examples?\/fixtures)\//iu;
const rootRepositoryFile = /^(?:\.\/)?(?:(?:readme|changelog|contributing|code_of_conduct|security)\.md|(?:license|notice)(?:\.(?:md|txt))?|\.(?:gitignore|gitattributes|mailmap|editorconfig))$/iu;
const angularRoutes = /(?:^|\/)(?:[^/]+\.routes|[^/]+-routing\.module)\.ts$|(?:^|\/)app\/(?:.*\/)?routes\.ts$/iu;
const backendPath = /(?:^|\/)(?:backend|server|api)\/|\.(?:controller|resolver)\.[jt]s$/iu;

function inspectPaths(changes) {
  let visible = false, style = false, addedRoute = false;
  let onlyKnownNonVisual = changes.length > 0;
  for (const change of changes) {
    const path = (typeof change === 'string' ? change : change.path).replaceAll('\\', '/');
    if (rootRepositoryFile.test(path) || nonProductRoot.test(path) || apiPath.test(path)) continue;
    const route = routePath.test(path);
    if (documentationRoot.test(path)) {
      const projectPrefix = path.split(/\/(?:app|pages|routes)\//iu)[0];
      if ((!route && !angularRoutes.test(path)) || auxiliaryPath.test(projectPrefix)) continue;
    }
    if (!route && auxiliaryPath.test(path)) continue;
    const visiblePath = route || angularRoutes.test(path) || uiPath.test(path) || stylePath.test(path);
    visible ||= visiblePath;
    if (visiblePath || !backendPath.test(path)) onlyKnownNonVisual = false;
    style ||= stylePath.test(path);
    addedRoute ||= route && ['A', 'add', 'added'].includes(change.status);
  }
  return { visible, style, addedRoute, onlyKnownNonVisual };
}

function preservesApproved(approved, actual) {
  if (!actual || ![...uiSurfaceFields, 'task', 'content_width_css_px'].every(k => approved[k] === actual[k])) return false;
  if (approved.persona !== undefined && approved.persona !== actual.persona) return false;
  return approved.checkpoints.every(p => actual.checkpoints.some(q => q.id === p.id && q.expected === p.expected)) &&
    approved.fixtures.every(f => actual.fixtures.some(g => g.id === f.id && g.kind === f.kind && g.basis === f.basis &&
      approved.checkpoints.every(p => fixtureExpectation(f, p) === fixtureExpectation(g, p)))) &&
    (approved.source_checks ?? []).every(k => actual.source_checks?.includes(k));
}

export function preservesUiReviewScope(required, actual) {
  if (required === undefined) return true;
  const impacts = ['none', 'minor', 'substantial'];
  if (!impacts.includes(required?.impact) || !impacts.includes(actual?.impact) ||
      impacts.indexOf(actual.impact) < impacts.indexOf(required.impact) ||
      !Array.isArray(required.targets) || !Array.isArray(actual.targets) ||
      (required.targets.length && validateUiReviewTargets(required.targets, 'execution.ui_self_review').length) ||
      (actual.targets.length && validateUiReviewTargets(actual.targets, 'current.ui_self_review').length)) return false;
  const checks = required.source_checks ?? [];
  const currentChecks = actual.source_checks ?? [];
  return sourceList(checks) && sourceList(currentChecks) &&
    checks.every(kind => currentChecks.includes(kind) || actual.targets.some(t => t.source_checks?.includes(kind))) &&
    required.targets.every(t => preservesApproved(t, actual.targets.find(other => other.id === t.id)));
}

function currentProof(records, current) {
  if (!isUiText(current?.associated_HEAD_or_diff) || !isUiFingerprint(current.config_fingerprint) ||
      !isUiFingerprint(current.environment_fingerprint)) return [];
  return records.filter(record => uiFreshnessFields.every(k => record?.[k] === current[k]));
}

// Match artifact identity, not pixel hashes: an independent app can render the design exactly.
function artifactLocation(ref) {
  if (!isUiText(ref)) return null;
  // Installed browser observers also emit content-addressed capture identifiers.
  const digest = /^capture:\/\/(sha256:v1:[a-f0-9]{64})(?:#.*)?$/u.exec(ref);
  if (digest) return 'capture://' + digest[1];
  try {
    const path = ref.replaceAll('\\', '/');
    const base = pathToFileURL(process.cwd() + '/');
    const url = new URL(/^[a-z]:\//iu.test(path) ? 'file:///' + path : path, base);
    url.hash = '';
    if (url.protocol === 'file:' && !url.hostname) {
      // File queries and fragments do not distinguish filesystem entries. Resolve
      // existing local links; portable receipts can also reference files offline.
      const localPath = normalize(fileURLToPath(url));
      try {
        return pathToFileURL(realpathSync.native(localPath)).href;
      } catch {
        return pathToFileURL(localPath).href;
      }
    }
    // Query parameters can identify different assets served by the same endpoint.
    return url.href.replace(/%[\da-f]{2}/giu, encoded => {
      const decoded = String.fromCharCode(parseInt(encoded.slice(1), 16));
      return /[a-z0-9._~-]/iu.test(decoded) ? decoded : encoded.toUpperCase();
    });
  } catch {
    return null;
  }
}

export function appEvidenceFilter(current, sourceRef) {
  const sources = Object.keys(current?.ui_handoff_sources ?? {});
  if (sourceRef) sources.push(sourceRef);
  const designLocations = new Set(sources.map(artifactLocation));
  const checked = new Map();
  return record => {
    const ref = record.evidence_ref;
    if (!checked.has(ref)) {
      const location = artifactLocation(ref);
      checked.set(ref, Boolean(location) &&
        !/(?:^|\/)\.sdcorejs\/design\/(?:exports|wireframes)\//iu.test(location) &&
        !designLocations.has(location));
    }
    return checked.get(ref);
  };
}

// Interim decisions may evolve. At completion every supplied projection must match the final audit.
export function reconcilesUiReuse(projection, current, reviews) {
  if (projection?.ui_capabilities !== undefined &&
      !isDeepStrictEqual(projection.ui_capabilities, current?.ui_capabilities)) return false;
  const decision = projection?.ui_reuse;
  if (decision === undefined) return true;
  if (!validUiReuseHandoff(current?.ui_capabilities, decision) || !Array.isArray(reviews)) return false;
  const audits = currentProof(reviews, current).filter(r => r.kind === 'source-review' && r.check_id === 'ui-reuse');
  const audit = audits[0];
  return audits.length === 1 && audit.fingerprint === decision.fingerprint && Array.isArray(audit.decisions) &&
    decision.decisions.every(d => audit.decisions.some(actual => isDeepStrictEqual(actual, d)));
}

export function currentBrowserCaptures(current) {
  if (current?.ui_captures === undefined) return [];
  const manifest = projectUiCaptureManifest(current.ui_captures);
  return manifest && currentProof(manifest, current)
    .filter(capture => capture.source === 'real-browser').filter(appEvidenceFilter(current));
}

const attributable = record => isUiText(record.evidence_ref) && record.redactions_applied === true && isUiText(record.critique);

function compareSample(target, fixture, record, observations) {
  const path = 'ui_self_review.' + target.id + '.' + fixture.id;
  const blockers = target.checkpoints.filter(p => observations.has(p.id) && observations.get(p.id) !== fixtureExpectation(fixture, p))
    .map(p => point('UI_REVIEW_CHECKPOINT_MISMATCH', path + '.' + p.id, 'the running UI failed the expected observation'));
  const { screen, route, state, device, content_width_css_px, evidence_ref } = record;
  return { blockers, sample: { target_id: target.id, fixture_id: fixture.id, screen, route, state, device,
    content_width_css_px, evidence_ref, result: blockers.length ? 'FAIL' : 'PASS' } };
}

// An independent browser measurement can disprove a claim even when its reviewer never supplied a critique.
function independentFailures(target, fixture, captures, selected) {
  const failures = [];
  for (const capture of captures) {
    if (capture.target_id !== target.id || capture.fixture_id !== fixture.id || capture.evidence_ref === selected?.evidence_ref ||
        capture.source !== 'real-browser' || !isUiFingerprint(capture.evidence_hash) || !isUiText(capture.evidence_ref) ||
        ![...uiSurfaceFields, 'content_width_css_px'].every(k => capture[k] === target[k]) ||
        (target.persona !== undefined && target.persona !== capture.persona) ||
        !distinct(capture.observations, p => reviewValue(p.observed))) continue;
    const observed = new Map(capture.observations.map(p => [p.id, p.observed]));
    const comparison = compareSample(target, fixture, capture, observed);
    if (comparison.blockers.length) failures.push(comparison);
  }
  return failures;
}

function reviewSample(target, fixture, records, captures) {
  const path = 'ui_self_review.' + target.id + '.' + fixture.id;
  const matches = records.filter(r => r.kind === 'running-app' && r.target_id === target.id && r.fixture_id === fixture.id);
  const [record] = matches;
  if (matches.length !== 1 || !attributable(record) ||
      !uiSurfaceFields.every(k => record[k] === target[k]) || record.content_width_css_px !== target.content_width_css_px ||
      !distinct(record.observations, p => reviewValue(p.observed)) || record.observations.length !== target.checkpoints.length) {
    return { blockers: [point('UI_REVIEW_NOT_VERIFIED', path, 'requires one current redacted capture, critique and observations at the specified route, state, device and usable width')] };
  }
  const origins = captures.filter(c => c.evidence_ref === record.evidence_ref && c.target_id === target.id && c.fixture_id === fixture.id);
  const [origin] = origins;
  if (origins.length !== 1 || origin.source !== 'real-browser' ||
      !isUiFingerprint(record.evidence_hash) || record.evidence_hash !== origin.evidence_hash ||
      ![...uiSurfaceFields, 'content_width_css_px', 'persona'].every(k => origin[k] === record[k]) ||
      (target.persona !== undefined && target.persona !== record.persona) ||
      !distinct(origin.observations, p => reviewValue(p.observed)) || origin.observations.length !== record.observations.length) {
    return { blockers: [point('UI_REVIEW_CAPTURE_UNVERIFIED', path, 'the independent browser manifest must attribute this evidence to the reviewed surface and fixture')] };
  }
  const observations = new Map(record.observations.map(o => [o.id, o.observed]));
  if (!origin.observations.every(p => observations.get(p.id) === p.observed)) {
    return { blockers: [point('UI_REVIEW_CAPTURE_UNVERIFIED', path, 'review observations must agree with the content-bound capture measurements')] };
  }
  if (!target.checkpoints.every(p => observations.has(p.id))) {
    return { blockers: [point('UI_REVIEW_NOT_VERIFIED', path, 'an expected checkpoint has no observation')] };
  }
  return compareSample(target, fixture, record, observations);
}

function reviewSource(kind, records, capabilities, changedPaths) {
  const path = 'ui_self_review.' + kind;
  const matches = records.filter(r => r.kind === 'source-review' && r.check_id === kind);
  const [record] = matches;
  if (matches.length !== 1 || !attributable(record) || !isUiText(record.source_ref) ||
      !['pass', 'required-fix', 'unverified'].includes(record.outcome) ||
      (kind === 'ui-reuse' && (!coversUiChanges(capabilities,record,changedPaths) ||
        uiReuseOutcome(capabilities, record) !== record.outcome))) {
    return { blockers: [point('UI_REVIEW_SOURCE_UNVERIFIED', path, 'requires one current redacted source audit with an attributable finding')] };
  }
  const result = { pass: 'PASS', 'required-fix': 'FAIL', unverified: 'UNVERIFIED' }[record.outcome];
  const source = { check_id: kind, result, source_ref: record.source_ref, evidence_ref: record.evidence_ref };
  if (result === 'PASS') return { source, blockers: [] };
  const code = result === 'FAIL' ? 'UI_REVIEW_SOURCE_FINDING' : 'UI_REVIEW_SOURCE_UNVERIFIED';
  return { source, blockers: [point(code, path, record.critique)] };
}

export function evaluateUiSelfReview({
  planned = [], current, scope = current?.ui_self_review, reviews = [], changedPaths = current?.changed_paths ?? [], uiSignal = false,
} = {}) {
  const blockers = [], samples = [], source_checks = [];
  const result = status => ({ ready: ['PASS', 'NOT_APPLICABLE'].includes(status), status, blockers, samples, source_checks });
  const invalid = (code, message) => {
    blockers.push(point(code, 'ui_self_review', message));
    return result('UNVERIFIED');
  };
  if (!Array.isArray(changedPaths) || changedPaths.some(c => !isUiText(typeof c === 'string' ? c : c?.path)) ||
      !Array.isArray(planned) || !Array.isArray(reviews) || reviews.some(r => r === null || typeof r !== 'object' || Array.isArray(r))) {
    return invalid('UI_REVIEW_SCOPE_INVALID', 'provide explicit changed paths, planned targets and review records');
  }
  const manifest = current?.ui_captures === undefined ? [] : projectUiCaptureManifest(current.ui_captures);
  if (!manifest) return invalid('UI_REVIEW_CAPTURE_UNVERIFIED', 'capture manifests require explicitly redacted observation values and references');
  const paths = inspectPaths(changedPaths);
  const reuse = current?.ui_capabilities !== undefined || reviews.some(r => r.check_id === 'ui-reuse');
  if (reuse && (!scope || scope.impact === 'none')) {
    return invalid('UI_REVIEW_SCOPE_REQUIRED', 'Reconcile UI capability evidence with the affected controls.');
  }
  if (scope === undefined) {
    if ((uiSignal && !(uiSignal === 'browser' && paths.onlyKnownNonVisual)) || paths.visible || planned.length || reviews.length) {
      return invalid('UI_REVIEW_SCOPE_REQUIRED', 'reconcile visible impact and targets against the actual change');
    }
    return result('NOT_APPLICABLE');
  }
  if (!['none', 'minor', 'substantial'].includes(scope?.impact) || !isUiText(scope.reason) ||
      !Array.isArray(scope.targets) || (scope.source_checks !== undefined && !sourceList(scope.source_checks))) {
    return invalid('UI_REVIEW_SCOPE_INVALID', 'classify current impact, give its reason, review targets and applicable source checks');
  }
  if ((scope.impact === 'substantial' && !scope.targets.length) || (paths.addedRoute && scope.impact !== 'substantial') ||
      (scope.impact === 'none' && (scope.targets.length || scope.source_checks?.length || planned.length))) {
    return invalid('UI_REVIEW_SCOPE_INVALID', 'the declared impact must account for new routes and required review targets');
  }
  if (planned.length) blockers.push(...validateUiReviewTargets(planned, 'planned.ui_self_review'));
  if (scope.targets.length) blockers.push(...validateUiReviewTargets(scope.targets, 'current.ui_self_review.targets'));
  if (blockers.length) return result('UNVERIFIED');
  if (!planned.every(t => preservesApproved(t, scope.targets.find(actual => actual.id === t.id)))) {
    return invalid('UI_REVIEW_PLAN_DRIFT', 'current targets must preserve all approved fixtures, expected observations and source checks');
  }
  const sourceKindsInScope = new Set([...(scope.source_checks ?? []), ...scope.targets.flatMap(t => t.source_checks ?? [])]);
  if (scope.impact !== 'none') {
    if (reuse) sourceKindsInScope.add('ui-reuse');
    if (paths.style) sourceKindsInScope.add('css-scope');
    if (scope.impact === 'substantial' && coreProfiles.has(current?.stack_profile)) sourceKindsInScope.add('core-reuse');
  }
  if (!scope.targets.length && !sourceKindsInScope.size) return result('NOT_APPLICABLE');
  const records = currentProof(reviews, current);
  const captures = currentProof(manifest, current).filter(appEvidenceFilter(current));
  for (const t of scope.targets) {
    for (const f of t.fixtures) {
      const { blockers: issues, sample } = reviewSample(t, f, records, captures);
      blockers.push(...issues);
      if (sample) samples.push(sample);
      for (const failure of independentFailures(t, f, captures, sample)) {
        samples.push(failure.sample);
        blockers.push(...failure.blockers);
      }
    }
  }
  for (const k of sourceKindsInScope) {
    const { blockers: issues, source } = reviewSource(k, records, current?.ui_capabilities, changedPaths);
    blockers.push(...issues);
    if (source) source_checks.push(source);
  }
  const failed = [...samples, ...source_checks].some(r => r.result === 'FAIL');
  return result(failed ? 'FAIL' : blockers.length ? 'UNVERIFIED' : 'PASS');
}
