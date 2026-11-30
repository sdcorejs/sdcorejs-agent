// The host owns the checkout, approved scope, browser, test runner and edit authority.
// Only redacted adjudicated findings cross from the observer to the repair actor.
import { isDeepStrictEqual } from 'node:util';
import { evaluateImplementationCompletion } from './communication-economy.mjs';
import { isUiFingerprint, isUiText, preservesUiReviewScope, projectUiCaptureManifest,
  uiFreshnessFields, uiSurfaceFields } from '../shared/ui-self-review.mjs';

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const validSource = source => isUiFingerprint(source) || (typeof source === 'string' && /^[a-f0-9]{40}$/u.test(source));
const invalidInput = result => result.blockers.some(b =>
  ['COMPLETION_INPUT_REQUIRED', 'COMPLETION_SOURCE_UNVERIFIED', 'COMPLETION_REDACTION_REQUIRED'].includes(b.code));
const receipt = (current, test_evidence, changedPaths) =>
  evaluateImplementationCompletion({ requestedStatus: 'complete', current, test_evidence, changedPaths });
const absent = { schema_version: 1, status: 'partial', ui_status: 'UNVERIFIED', blockers: [], evidence_refs: [] };

function partial(code, message, prior = absent) {
  return { ...prior, status: 'partial', blockers: [...prior.blockers, { code, path: 'review_loop', message }] };
}

const safe = (value, limit = 160) => isUiText(value) ? value.slice(0, limit) : undefined;
const scalar = value => typeof value === 'string' ? safe(value) : value;
const currentRecord = (record, current) => uiFreshnessFields.every(k => isUiText(current[k]) && record[k] === current[k]);
const surface = [...uiSurfaceFields, 'content_width_css_px'];
const findingKey = f => JSON.stringify([f.evidence_ref, f.target_id, f.fixture_id, f.checkpoint_id, f.check_id, f.expected, f.observed]);

function retainBlockers(prior, blockers) {
  const extra = blockers.filter(b => !prior.blockers.some(p => p.path === b.path && p.code === b.code));
  return extra.length ? { ...prior, status: 'partial', blockers: [...prior.blockers, ...extra] } : prior;
}

function acceptedCaptures(current, assessed) {
  return (projectUiCaptureManifest(current.ui_captures) ?? []).filter(c => c.source === 'real-browser' &&
    currentRecord(c, current) && isUiFingerprint(c.evidence_hash) && assessed.evidence_refs.includes(c.evidence_ref));
}

function repairFindings(current, evidence, details, assessed, captures) {
  const paths = new Set(assessed.blockers.map(b => b.path));
  const findings = [];
  const seen = new Set();
  const append = (fields, ref) => {
    const finding = { ...fields, evidence_ref: safe(ref, 512) };
    const key = findingKey(finding);
    if (seen.has(key)) return;
    seen.add(key);
    const note = Array.isArray(details) && details.find(d => d?.redactions_applied === true && d.evidence_ref === ref);
    findings.push({ ...finding, ...(note && {
      locator: safe(note.locator), summary: safe(note.summary, 240),
    }) });
  };
  const handoffs = (current.validation_map ?? []).flatMap(row => row.ui_handoff?.targets ?? []);
  for (const c of captures) {
    const ordinary = current.ui_self_review?.targets?.find(t => t.id === c.target_id);
    for (const target of [ordinary, ...handoffs.filter(t => t.id === c.target_id)]) {
      if (!target || !surface.every(k => target[k] === c[k]) || (target.persona !== undefined && target.persona !== c.persona)) continue;
      const fixture = target.fixtures?.find(f => f.id === c.fixture_id);
      const prefix = target === ordinary ? 'ui_self_review.' + target.id + '.' + c.fixture_id
        : 'validation_evidence.test_evidence.ui_handoff.' + target.id;
      for (const point of target.checkpoints) {
        if (!paths.has(prefix + '.' + point.id)) continue;
        const observed = c.observations?.find(p => p.id === point.id);
        const override = fixture?.checkpoints?.find(p => p.id === point.id);
        const expected = override ? override.expected : point.expected;
        if (!observed || observed.observed === expected) continue;
        append({ target_id: safe(c.target_id), fixture_id: safe(c.fixture_id), route: safe(c.route), state: safe(c.state),
          device: safe(c.device), persona: safe(c.persona), content_width_css_px: c.content_width_css_px,
          evidence_hash: c.evidence_hash, checkpoint_id: safe(point.id), expected: scalar(expected), observed: scalar(observed.observed) }, c.evidence_ref);
        if (findings.length >= 12) return findings;
      }
    }
  }
  for (const r of evidence?.ui_self_review ?? []) {
    if (r.kind !== 'source-review' || r.redactions_applied !== true || !currentRecord(r, current) || r.outcome !== 'required-fix' ||
      !paths.has('ui_self_review.' + r.check_id) || !assessed.evidence_refs.includes(r.evidence_ref)) continue;
    append({ check_id: safe(r.check_id), source_ref: safe(r.source_ref), observed: 'required-fix', expected: 'pass' }, r.evidence_ref);
    if (findings.length >= 12) break;
  }
  return findings;
}

function matchingScope(prior, current) {
  return preservesUiReviewScope(prior.ui_self_review, current.ui_self_review) &&
    ['config_fingerprint', 'environment_fingerprint', 'stack_profile', 'ui_handoff_sources', 'validation_map']
      .every(k => isDeepStrictEqual(prior[k], current[k]));
}

// Callback absence, cancellation, and host failures carry no diagnostics into the public receipt.
async function callHost(callback, request, signal) {
  if (typeof callback !== 'function' || signal?.aborted) return;
  let cancel;
  try {
    const work = Promise.resolve().then(() => signal?.aborted ? undefined : callback(request, { signal }));
    if (!signal) return await work;
    const cancelled = new Promise(resolve => { cancel = () => resolve(); signal.addEventListener('abort', cancel, { once: true }); });
    return await Promise.race([work, cancelled]);
  } catch {
    return;
  } finally {
    if (cancel) signal.removeEventListener('abort', cancel);
  }
}

// A focused callback supplies functional fields only. An observation's unresolved failure still stands.
function withFocusedRun(current, observed, tests, paths, prior) {
  if (!object(tests) || tests.status?.result === 'not-applicable' || !tests.status) {
    return partial('COMPLETION_TEST_UNVERIFIED', 'Supply the current focused test result and executed run.', prior);
  }
  const checked = receipt(current, { ...tests, ui_self_review: observed?.ui_self_review, ui_handoff: observed?.ui_handoff }, paths);
  return retainBlockers(prior, checked.blockers);
}

export async function runUiReviewLoop({ current, test_evidence, repairAllowed = false, maxRepairs = 2,
  skipReview = false, observe, repair, verify, signal } = {}) {
  if (!object(current) || typeof repairAllowed !== 'boolean' || typeof skipReview !== 'boolean' ||
    !Number.isInteger(maxRepairs) || maxRepairs < 0 || maxRepairs > 2) {
    throw new TypeError('Supply the host checkout, boolean permissions and an integer maxRepairs from 0 to 2.');
  }
  let scope = structuredClone(current);
  test_evidence = structuredClone(test_evidence);
  let source = scope.associated_HEAD_or_diff;
  let changedPaths = scope.changed_paths;
  const before = receipt(scope, test_evidence);
  let lastFailure = before.ui_status === 'FAIL' && !invalidInput(before) ? { ...before, source } : undefined;
  let repairs = 0, collectedAgain = false, initial, tests;
  const sources = new Set([source]);
  const previousConditions = new Set();
  const finish = result => ({ ...result, initial: initial ?? lastFailure ?? { ...result, source }, source, repairs,
    ...(result.status === 'partial' && result.ui_status !== 'FAIL' && lastFailure && { last_failure: lastFailure }) });
  if (before.ui_status === 'NOT_APPLICABLE' || invalidInput(before)) return finish(before);
  if (skipReview) return finish(partial('UI_REVIEW_SKIPPED', 'The user declined a running-app review for this change.',
    before.ui_status === 'FAIL' ? before : absent));
  const startingFailures = before.ui_status === 'FAIL' ? repairFindings(scope, test_evidence, [], before, acceptedCaptures(scope, before)) : [];
  const startingBlockers = before.blockers.filter(b => b.code === 'COMPLETION_TEST_BLOCKED' ||
    ['UI_HANDOFF_CHECKPOINT_MISMATCH', 'UI_REVIEW_CHECKPOINT_MISMATCH', 'UI_REVIEW_SOURCE_FINDING'].includes(b.code));
  for (;;) {
    const o = await callHost(observe, { round: repairs, source }, signal);
    if (!object(o?.current) || o.current.associated_HEAD_or_diff !== source || !matchingScope(scope, o.current)) {
      const unavailable = partial('UI_REVIEW_OBSERVATION_REQUIRED', 'Collect the current checkout at the approved route, state, fixture, width and environment.',
        repairs === 0 && before.ui_status === 'FAIL' ? before : absent);
      initial ??= { ...unavailable, source };
      if (!o?.current && o?.retryable === true && !collectedAgain && !signal?.aborted) { collectedAgain = true; continue; }
      return finish(unavailable);
    }
    if (!Array.isArray(o.current.changed_paths) || !o.current.changed_paths.length) {
      return finish(partial('UI_REVIEW_OBSERVATION_REQUIRED', 'Supply the actual changed paths for this revision.'));
    }
    let assessed = receipt(o.current, o.test_evidence, changedPaths);
    if (invalidInput(assessed)) return finish(assessed);
    if (repairs === 0) {
      assessed = retainBlockers(assessed, startingBlockers);
      if (before.ui_status === 'FAIL') assessed = { ...assessed, status: 'partial', ui_status: 'FAIL',
        evidence_refs: [...new Set([...assessed.evidence_refs, ...before.evidence_refs])] };
    }
    const captures = acceptedCaptures(o.current, assessed);
    const conditions = new Set(captures.map(c => JSON.stringify(['target_id', 'fixture_id', 'persona', ...surface].map(k => c[k]))));
    if (assessed.status === 'complete' && [...previousConditions].some(s => !conditions.has(s))) {
      assessed = partial('UI_REVIEW_RECAPTURE_REQUIRED', 'Reopen the previously reviewed UI with the same fixture, persona, state and usable width.');
      assessed.evidence_refs = captures.map(c => c.evidence_ref);
    }
    scope = structuredClone(o.current);
    changedPaths = [...changedPaths, ...scope.changed_paths];
    for (const condition of conditions) previousConditions.add(condition);
    const visual = assessed.ui_status;
    const hasBrowserTargets = scope.ui_self_review?.targets?.length > 0 || scope.validation_map?.some(row => row.ui_handoff?.targets?.length);
    const supplied = o.test_evidence?.status;
    if (repairs > 0) {
      assessed = withFocusedRun(scope, o.test_evidence, tests, changedPaths, assessed);
    } else if (hasBrowserTargets && visual === 'PASS' && (!supplied || supplied.result === 'not-applicable')) {
      const existing = test_evidence?.associated_HEAD_or_diff === source ? test_evidence : undefined;
      tests = existing?.status && existing.status.result !== 'not-applicable' ? existing
        : await callHost(verify, { round: 0, source }, signal);
      assessed = withFocusedRun(scope, o.test_evidence, tests, changedPaths, assessed);
    } else if (test_evidence?.status && test_evidence.associated_HEAD_or_diff === source && test_evidence.status.result !== 'not-applicable') {
      assessed = withFocusedRun(scope, o.test_evidence, test_evidence, changedPaths, assessed);
    }
    initial ??= { ...assessed, source };
    if (visual === 'FAIL') lastFailure = { ...assessed, source };
    if (visual === 'UNVERIFIED' && o.retryable === true && !collectedAgain && !signal?.aborted) {
      collectedAgain = true;
      continue;
    }
    if (visual !== 'FAIL' || !repairAllowed || repairs >= maxRepairs || typeof repair !== 'function' ||
      signal?.aborted || (hasBrowserTargets && !captures.length)) return finish(assessed);
    const findings = repairFindings(scope, o.test_evidence, o.details, assessed, captures);
    if (!repairs) for (const f of startingFailures) {
      if (findings.length < 12 && !findings.some(other => findingKey(other) === findingKey(f))) findings.push(f);
    }
    if (!findings.length) return finish(assessed);
    const blockers = assessed.blockers.slice(0, 16).map(b => ({ code: safe(b.code), path: safe(b.path, 240), message: safe(b.message, 240) }));
    const update = await callHost(repair, { round: ++repairs, source, blockers, findings }, signal);
    if (!validSource(update?.source) || sources.has(update.source)) {
      return finish(partial('UI_REVIEW_REPAIR_UNCONFIRMED', 'A repair needs an independently identified new source before further verification.', assessed));
    }
    source = update.source;
    sources.add(source);
    tests = structuredClone(await callHost(verify, { round: repairs, source }, signal));
  }
}

const usage = 'Usage: sdcorejs-agent review-ui < JSONL host session (start, then correlated observe/repair/verify replies)';
const maxLineBytes = 4 * 1024 * 1024;
async function* frames(input) {
  let pending = Buffer.alloc(0);
  for await (const chunk of input) {
    let bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    for (;;) {
      const end = bytes.indexOf(10);
      const part = end < 0 ? bytes : bytes.subarray(0, end);
      if (pending.length + part.length > maxLineBytes) throw new RangeError();
      pending = Buffer.concat([pending, part]);
      if (end < 0) break;
      yield JSON.parse(pending.toString('utf8'));
      pending = Buffer.alloc(0);
      bytes = bytes.subarray(end + 1);
    }
  }
  if (pending.length) yield JSON.parse(pending.toString('utf8'));
}

export async function runUiReviewBridge(args = process.argv.slice(2), { input = process.stdin, output = process.stdout, error = process.stderr } = {}) {
  if (args.length === 1 && ['--help', '-h'].includes(args[0])) { output.write(usage + '\n'); return 0; }
  if (args.length || input.isTTY) { error.write(usage + '\n'); return 2; }
  const stream = frames(input);
  let nextId = 0, invalid = false;
  const controller = new AbortController();
  const send = event => output.write(JSON.stringify(event) + '\n');
  try {
    const { value: start } = await stream.next();
    if (start?.type !== 'start' || !object(start.current)) throw new TypeError();
    const host = type => async request => {
      const id = ++nextId;
      send({ type, id, ...request });
      try {
        const reply = await stream.next();
        if (reply.done) { controller.abort(); return; }
        if (!object(reply.value) || reply.value.id !== id || !Object.hasOwn(reply.value, 'result')) throw new TypeError();
        return reply.value.result;
      } catch { invalid = true; controller.abort(); }
    };
    const result = await runUiReviewLoop({ current: start.current, test_evidence: start.test_evidence, repairAllowed: start.repairAllowed,
      maxRepairs: start.maxRepairs, skipReview: start.skipReview, signal: controller.signal,
      observe: host('observe'), repair: host('repair'), verify: host('verify') });
    if (invalid) throw new TypeError();
    send({ type: 'result', ...result });
    return result.status === 'complete' ? 0 : 1;
  } catch {
    error.write('Invalid UI review session. Supply a start record and one correlated reply per request.\n');
    return 2;
  } finally {
    await stream.return();
  }
}

if (import.meta.main) process.exitCode = await runUiReviewBridge();
