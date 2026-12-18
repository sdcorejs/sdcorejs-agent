// The host owns the checkout, approved scope, browser, test runner and edit authority.
// Only redacted adjudicated findings cross from the observer to the repair actor.
import { readFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { evaluateImplementationCompletion } from './communication-economy.mjs';
import { isUiFingerprint, isUiObservation, isUiText, preservesUiReviewScope, projectUiCaptureManifest, reconcilesUiReuse,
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
const scalar = value => short(value, 160);
const observable = value => value === null || value === '' || isUiObservation(value);
const comparison = value => object(value) && observable(value.expected) && observable(value.observed) && value.expected !== value.observed;
const currentRecord = (record, current) => uiFreshnessFields.every(k => isUiText(current[k]) && record[k] === current[k]);
const surface = [...uiSurfaceFields, 'content_width_css_px'];
const findingKey = f => JSON.stringify([f.evidence_ref, f.target_id, f.fixture_id, f.checkpoint_id, f.check_id, f.output_digest, f.expected, f.observed]);

function retainBlockers(prior, blockers) {
  const extra = blockers.filter(b => !prior.blockers.some(p => p.path === b.path && p.code === b.code));
  return extra.length ? { ...prior, status: 'partial', blockers: [...prior.blockers, ...extra] } : prior;
}

function acceptedCaptures(current, assessed) {
  return (projectUiCaptureManifest(current.ui_captures) ?? []).filter(c => c.source === 'real-browser' &&
    currentRecord(c, current) && isUiFingerprint(c.evidence_hash) && assessed.evidence_refs.includes(c.evidence_ref));
}

function approvedTargets(current, capture, includePlanned = false) {
  const targets = current.ui_self_review?.targets;
  const ordinary = Array.isArray(targets) ? targets : [];
  const declared = includePlanned ? (current.validation_map ?? []).flatMap(row => Array.isArray(row.ui_self_review) ? row.ui_self_review : []) : [];
  const handoffs = (current.validation_map ?? []).flatMap(row => {
    const h = row.ui_handoff;
    return h?.source_hash && h.source_hash === current.ui_handoff_sources?.[h.source_ref] && Array.isArray(h.targets) ? h.targets : [];
  });
  return [...ordinary, ...declared, ...handoffs].filter(t => t?.id === capture.target_id && Array.isArray(t.checkpoints) &&
    (t.fixtures === undefined || Array.isArray(t.fixtures)) && surface.every(k => t[k] === capture[k]) && (t.persona === undefined || t.persona === capture.persona));
}

function approvedCheckpoint(target, fixtureId, checkpointId) {
  const point = target.checkpoints.find(p => p?.id === checkpointId);
  const fixture = target.fixtures?.find(f => f?.id === fixtureId);
  if (!point || (target.fixtures && !fixture)) return;
  return fixture?.checkpoints?.find(p => p.id === checkpointId) ?? point;
}

function repairFindings(current, evidence, details, assessed, captures, approved = current, sourceAuthority = assessed) {
  const paths = new Set(assessed.blockers.map(b => b.path));
  const findings = [];
  const seen = new Set();
  const append = (fields, ref) => {
    const finding = { ...fields, evidence_ref: safe(ref, 512) };
    const key = findingKey(finding);
    if (seen.has(key)) return;
    seen.add(key);
    const notes = Array.isArray(details) ? details.filter(d => d?.redactions_applied === true && d.evidence_ref === ref) : [];
    const scoped = finding.checkpoint_id && notes.find(d => d.checkpoint_id === finding.checkpoint_id);
    const note = scoped || notes.find(d => d.checkpoint_id === undefined);
    findings.push({ ...finding, ...(note && { locator: safe(note.locator), summary: safe(note.summary, 240) }),
      ...(scoped && comparison(scoped.example) && { example: { expected: scalar(scoped.example.expected), observed: scalar(scoped.example.observed) } }) });
  };
  for (const c of captures) {
    const permitted = approvedTargets(approved, c, true);
    for (const target of approvedTargets(current, c)) {
      const ordinary = current.ui_self_review?.targets?.includes(target);
      const fixture = target.fixtures?.find(f => f.id === c.fixture_id);
      const prefix = ordinary ? 'ui_self_review.' + target.id + '.' + c.fixture_id
        : 'validation_evidence.test_evidence.ui_handoff.' + target.id;
      for (const point of target.checkpoints) {
        if (!paths.has(prefix + '.' + point.id)) continue;
        const observed = c.observations?.find(p => p.id === point.id);
        const override = fixture?.checkpoints?.find(p => p.id === point.id);
        const expected = override ? override.expected : point.expected;
        if (!observed || observed.observed === expected || !permitted.some(t => approvedCheckpoint(t, c.fixture_id, point.id)?.expected === expected)) continue;
        append({ target_id: safe(c.target_id), fixture_id: safe(c.fixture_id), route: safe(c.route), state: safe(c.state),
          device: safe(c.device), persona: safe(c.persona), content_width_css_px: c.content_width_css_px,
          evidence_hash: c.evidence_hash, checkpoint_id: safe(point.id), expected: scalar(expected), observed: scalar(observed.observed) }, c.evidence_ref);
      }
    }
  }
  const sourcePaths = new Set(sourceAuthority.blockers.filter(b => b.code === 'UI_REVIEW_SOURCE_FINDING').map(b => b.path));
  for (const r of evidence?.ui_self_review ?? []) {
    if (r.kind !== 'source-review' || r.redactions_applied !== true || !currentRecord(r, current) || r.outcome !== 'required-fix' ||
      !sourcePaths.has('ui_self_review.' + r.check_id) || !assessed.evidence_refs.includes(r.evidence_ref)) continue;
    append({ check_id: safe(r.check_id), source_ref: safe(r.source_ref), summary: safe(r.critique, 240), observed: 'required-fix', expected: 'pass' }, r.evidence_ref);
  }
  return findings;
}

// An aggregate red test can mean an unavailable dependency. Only an executed app assertion
// on an approved checkpoint and independently captured fixture is actionable for this actor.
function focusedFindings(current, approved, records, captures) {
  const findings = new Map();
  for (const record of records) {
    if (record?.schema_version !== 2 || record.redactions_applied !== true || record.associated_HEAD_or_diff !== current.associated_HEAD_or_diff ||
      record.status?.result !== 'fail' || record.status.execution !== 'executed' || record.status.evidence !== 'current' || !Array.isArray(record.runs)) continue;
    for (const run of record.runs) {
      const a = run?.failed_assertion;
      if (run?.redactions_applied !== true || run.stale !== false || run.interrupted !== false || !Number.isInteger(run.exit_code) ||
        run.exit_code <= 0 || ![run.run_id, run.command, run.cwd].every(isUiText) || !isUiFingerprint(run.output_digest) ||
        a?.redactions_applied !== true || !comparison(a)) continue;
      const capture = captures.find(c => c.target_id === a.target_id && c.fixture_id === a.fixture_id &&
        c.observations?.some(p => p.id === a.checkpoint_id) && approvedTargets(approved, c, true).some(t =>
          approvedCheckpoint(t, a.fixture_id, a.checkpoint_id)));
      if (!capture) continue;
      const finding = { test_run_id: safe(run.run_id), output_digest: run.output_digest, target_id: safe(a.target_id),
        fixture_id: safe(a.fixture_id), checkpoint_id: safe(a.checkpoint_id), expected: scalar(a.expected), observed: scalar(a.observed),
        summary: safe(a.summary, 240), route: safe(capture.route), state: safe(capture.state), content_width_css_px: capture.content_width_css_px,
        evidence_ref: capture.evidence_ref, evidence_hash: capture.evidence_hash };
      findings.set(findingKey(finding), finding);
    }
  }
  return [...findings.values()];
}

// Limit the serialized actor message in bytes, including JSON escaping and non-ASCII text.
// Preserve exact proof references. A long reference can use its content digest for lookup.
function short(value, limit) {
  if (typeof value !== 'string' || Buffer.byteLength(value) <= limit) return value;
  const bytes = Buffer.from(value);
  const half = Math.floor((limit - 3) / 2);
  return bytes.toString('utf8', 0, half).replace(/�+$/u, '') + '…' + bytes.toString('utf8', bytes.length - half).replace(/^�+/u, '');
}

function actorFeedback(source, findings) {
  const kinds = { test: new Map(), source: new Map(), visual: new Map() };
  for (const f of findings) {
    const kind = f.test_run_id ? 'test' : f.check_id ? 'source' : 'visual';
    const check = f.check_id || f.checkpoint_id;
    const key = JSON.stringify([f.target_id, check, f.test_run_id, f.expected]);
    const group = kinds[kind].get(key);
    if (group) {
      group.occurrences++;
      if (!group.f.example && f.example) group.f = f;
    } else kinds[kind].set(key, { kind, check, f, occurrences: 1 });
  }
  // One of each responsibility first. Repeated fixtures for one check share their representative.
  const buckets = Object.values(kinds).map(groups => [...groups.values()]);
  const groups = buckets.map(bucket => bucket.shift()).filter(Boolean).concat(...buckets);
  const brief = { source, issues: [], omitted: groups.length };
  for (const { kind, check, f, occurrences } of groups) {
    const where = [f.source_ref || f.route, f.fixture_id, f.state, f.content_width_css_px && f.content_width_css_px + 'px', f.locator].filter(Boolean).join(' ');
    const issue = { kind, check: short(check, 96), where: short(where, 144), expected: short(f.expected, 96), observed: short(f.observed, 96),
      ...(f.summary && { symptom: short(f.summary, 160) }), ...(f.example && { example: {
        expected: short(f.example.expected, 80), observed: short(f.example.observed, 80) } }),
      evidence_ref: Buffer.byteLength(f.evidence_ref) <= 256 ? f.evidence_ref : f.evidence_hash || f.output_digest || f.evidence_ref,
      ...(kind === 'test' && { run: f.output_digest }), ...(occurrences > 1 && { occurrences }) };
    brief.issues.push(issue);
    brief.omitted--;
    if (Buffer.byteLength(JSON.stringify(brief)) > 3072) { brief.issues.pop(); brief.omitted++; }
  }
  const representatives = new Set(groups.map(group => group.f));
  return { brief, findings: [...representatives, ...findings.filter(f => !representatives.has(f))].slice(0, 12) };
}

function matchingScope(prior, current) {
  return preservesUiReviewScope(prior.ui_self_review, current.ui_self_review) &&
    (prior.ui_reuse === undefined || prior.associated_HEAD_or_diff !== current.associated_HEAD_or_diff ||
      isDeepStrictEqual(prior.ui_reuse, current.ui_reuse)) &&
    (!prior.ui_capabilities || (prior.associated_HEAD_or_diff === current.associated_HEAD_or_diff
      ? isDeepStrictEqual(prior.ui_capabilities, current.ui_capabilities)
      : Boolean(current.ui_capabilities))) &&
    ['config_fingerprint', 'environment_fingerprint', 'stack_profile', 'ui_handoff_sources', 'validation_map',
      'visibility_required', 'expected_views']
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
  skipReview = false, feedbackFormat = 'detailed', observe, repair, verify, signal } = {}) {
  if (!object(current) || typeof repairAllowed !== 'boolean' || typeof skipReview !== 'boolean' || !['detailed', 'brief'].includes(feedbackFormat) ||
    !Number.isInteger(maxRepairs) || maxRepairs < 0 || maxRepairs > 2) {
    throw new TypeError('Supply the host checkout, boolean permissions, a valid feedbackFormat and an integer maxRepairs from 0 to 2.');
  }
  const approved = structuredClone(current);
  let scope = approved;
  test_evidence = structuredClone(test_evidence);
  let source = scope.associated_HEAD_or_diff;
  let changedPaths = scope.changed_paths;
  const before = receipt(scope, test_evidence);
  // Recapture may fill missing observations, but only a new checkout can supersede a mismatch.
  const viewFailure = (checkout, result) => checkout.observed_views === undefined ? undefined :
    result.blockers.find(b => b.code === 'BEHAVIOR_VIEWS');
  let failedViews = viewFailure(scope, before);
  let lastFailure = before.ui_status === 'FAIL' && !invalidInput(before) ? { ...before, source } : undefined;
  let repairs = 0, collectedAgain = false, missing, initial, tests;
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
    const o = await callHost(observe, { round: repairs, source, ...(missing?.length && { missing }) }, signal);
    missing = undefined;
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
    failedViews ??= viewFailure(o.current, assessed);
    if (failedViews) assessed = { ...retainBlockers(assessed, [failedViews]), views_match: false };
    if (repairs === 0) {
      const sameSource = test_evidence?.associated_HEAD_or_diff === undefined || test_evidence.associated_HEAD_or_diff === source;
      if (sameSource && !reconcilesUiReuse(test_evidence, o.current, o.test_evidence?.ui_self_review)) {
        assessed = partial('UI_REVIEW_SOURCE_UNVERIFIED', 'Reconcile the supplied UI decisions with this observation.',
          { ...assessed, ui_status: assessed.ui_status === 'FAIL' ? 'FAIL' : 'UNVERIFIED' });
      }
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
    const functional = focusedFindings(scope, approved, [o.test_evidence, tests, repairs === 0 && test_evidence], captures);
    if (functional.length) assessed = { ...assessed, evidence_refs: [...new Set([...assessed.evidence_refs, ...functional.map(f => f.output_digest)])] };
    initial ??= { ...assessed, source };
    if (visual === 'FAIL' || functional.length) lastFailure = { ...assessed, source };
    if (visual === 'UNVERIFIED' && !collectedAgain && !signal?.aborted) {
      missing = assessed.blockers.filter(b => ['UI_REVIEW_NOT_VERIFIED', 'UI_REVIEW_CAPTURE_UNVERIFIED'].includes(b.code))
        .slice(0, 12).map(b => ({ code: b.code, path: safe(b.path, 240) }));
      if (o.retryable === true || (captures.length && missing.length)) { collectedAgain = true; continue; }
    }
    if (!(visual === 'FAIL' || (visual === 'PASS' && functional.length)) || !repairAllowed || repairs >= maxRepairs ||
      typeof repair !== 'function' || signal?.aborted || (hasBrowserTargets && !captures.length)) return finish(assessed);
    // Additional diagnostic surfaces can hold delivery open. The original declaration
    // governs edits, including source checks inferred by the completion gate from actual changes.
    const expanded = !isDeepStrictEqual(approved.ui_self_review, scope.ui_self_review);
    const sourceAuthority = expanded ? receipt({ ...scope, ui_self_review: approved.ui_self_review }, o.test_evidence, changedPaths) : assessed;
    const permittedCaptures = expanded ? captures.filter(c => approvedTargets(approved, c, true).some(t =>
      t.fixtures === undefined || t.fixtures.some(f => f?.id === c.fixture_id))) : captures;
    if (hasBrowserTargets && !permittedCaptures.length) return finish(assessed);
    const findings = [...functional, ...repairFindings(scope, o.test_evidence, o.details, assessed, permittedCaptures, approved, sourceAuthority)];
    if (!repairs) {
      const seen = new Set(findings.map(findingKey));
      findings.push(...startingFailures.filter(f => !seen.has(findingKey(f))));
    }
    if (!findings.length) return finish(assessed);
    const feedback = actorFeedback(source, findings);
    if (!feedback.brief.issues.length) return finish(assessed);
    const actionablePaths = new Set(findings.flatMap(f => f.check_id ? ['ui_self_review.' + f.check_id] : f.test_run_id ? ['test_evidence.status'] : [
      'ui_self_review.' + f.target_id + '.' + f.fixture_id + '.' + f.checkpoint_id,
      'validation_evidence.test_evidence.ui_handoff.' + f.target_id + '.' + f.checkpoint_id,
    ]));
    const legacyBlockers = expanded ? assessed.blockers.filter(b => actionablePaths.has(b.path)) : assessed.blockers;
    const blockers = legacyBlockers.slice(0, 16).map(b => ({ code: safe(b.code), path: safe(b.path, 240), message: safe(b.message, 240) }));
    const update = await callHost(repair, { round: ++repairs, source, brief: feedback.brief,
      ...(feedbackFormat === 'detailed' && { blockers, findings: feedback.findings }) }, signal);
    if (!validSource(update?.source) || sources.has(update.source)) {
      return finish(partial('UI_REVIEW_REPAIR_UNCONFIRMED', 'A repair needs an independently identified new source before further verification.', assessed));
    }
    source = update.source;
    failedViews = undefined;
    sources.add(source);
    tests = structuredClone(await callHost(verify, { round: repairs, source }, signal));
  }
}

const usage = 'Usage: sdcorejs-agent review-ui --guide | sdcorejs-agent review-ui < JSONL host session (start, then correlated observe/repair/verify replies)';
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
  if (args.length === 1 && args[0] === '--guide') {
    output.write(await readFile(new URL('../shared/ui-implementation-brief.md', import.meta.url), 'utf8'));
    return 0;
  }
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
      maxRepairs: start.maxRepairs, skipReview: start.skipReview, feedbackFormat: start.feedbackFormat, signal: controller.signal,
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
