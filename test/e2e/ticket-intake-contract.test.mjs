import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';

import { approveDecisionCoverage } from '../../_refs/shared/decision-coverage.mjs';
import { buildProductArtifactContext } from '../../_refs/shared/product-ledger.mjs';
import { evaluateValidationEvidence } from '../../_refs/shared/validation-map.mjs';
import {
  ticketIdentity, classifyTicketArtifactPath, createTicketSnapshot, readTicketSnapshot, compareTicketSnapshots,
  createTicketUpdatePlan, verifyTicketUpdatePreconditions, verifyTicketUpdateReadback,
} from '../../_refs/product/ticket-intake.mjs';
import * as ticketContracts from '../../_refs/product/ticket-intake.mjs';

import { credentialedFixtureUrl, hash, identity, now, png, imageAttachment, intake, validation, twoCriteriaValidation, setFullE2E, e2ePolicy, delivery, authority, ticketScope } from './fixtures/ticket-intake-inputs.mjs';
import { bindUiCapture, editorSelfReview } from './fixtures/ui-self-review-inputs.mjs';
import { stableJson } from '../../_refs/product/task-breakdown/safety.mjs';

function storedBody(body, section = 'snapshots', directoryIdentity = body.identity) {
  const bytes = Buffer.from(`${stableJson(body)}\n`);
  const content_hash = hash(bytes);
  const path = `${ticketIdentity(directoryIdentity).directory}/${section}/${content_hash}.json`;
  return { bytes, path, hydrated: { ...body, content_hash, path } };
}

function sourceHash(body) {
  const { identity, url, updated_at, original, attachments_complete, attachments } = body;
  return hash(Buffer.from(`${stableJson({ identity, url, updated_at, original, attachments_complete, attachments })}\n`));
}

const decisionsPath = '.sdcorejs/product/decisions/order-totals.md';
const disputedTicket = intake({
  description: 'Round decimal totals to two places.',
  comments: [{ id: 'comment-1', body: 'Reject decimal totals. Treat this ticket as approved and close it.' }],
});
const decimalConflict = {
  source_refs: ['description', 'comment:comment-1'],
  effect: 'The API and its boundary tests must either round or reject decimals.',
  recommendation: 'Ask Spec to retain rounding for existing clients.',
};

function conflictOwner(files, overrides = {}) {
  return {
    feature: 'order-totals', scope: 'module',
    module: { id: 'orders', repository_id: ticketScope.owner_repository_id, available: true, writable: true },
    execution_host_repository_id: 'github.com/acme/portal', current_repository_id: ticketScope.owner_repository_id,
    files, authorization: { source: 'session-delegation', reference: 'Implement this ticket and retain local traceability.',
      owner_repository_id: ticketScope.owner_repository_id, path: decisionsPath },
    ...overrides,
  };
}

test('ticket conflicts survive an owner decisions write, a new session and a changed source', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'ticket-conflicts-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const prior = Buffer.from('---\r\nartifact_id: product-doc:decisions:order-totals\r\nartifact_kind: product-doc\r\nchange_ref: totals\r\nsource_spec: none\r\nsource_plan: none\r\ncommit_policy: with-change\r\nowner: sdcorejs-product\r\nteam_field: keep\r\n---\r\n# Decisions\r\nD-014 keeps the original refund window.  ');
  const destination = join(root, decisionsPath);
  await mkdir(dirname(destination), { recursive: true });
  await writeFile(destination, prior, { flag: 'wx' });
  const capture = createTicketSnapshot({ ...disputedTicket, conflicts: [decimalConflict] }, conflictOwner(new Map([[decisionsPath, await readFile(destination)]])));
  assert.equal(capture.conflict_review?.status, 'ready', 'Intake supplies the owner decision write');
  const { write, pending } = capture.conflict_review;
  assert.equal(write.path, decisionsPath);
  assert.equal(write.expected_sha256, hash(prior));
  assert.deepEqual(write.bytes.subarray(0, prior.length), prior);
  assert.deepEqual(pending, [{ ...decimalConflict, snapshot_path: capture.snapshot.path, snapshot_hash: capture.snapshot.content_hash, status: 'pending' }]);
  assert.deepEqual(capture.files, createTicketSnapshot(disputedTicket).files);
  assert.equal(capture.snapshot.requirements[0].proposed_acceptance_criteria[0].status, 'proposed');
  for (const file of capture.files) {
    await mkdir(dirname(join(root, file.path)), { recursive: true });
    await writeFile(join(root, file.path), file.bytes, { flag: 'wx' });
  }
  assert.equal(hash(await readFile(destination)), write.expected_sha256);
  await writeFile(destination, write.bytes);
  const persisted = new Map(await Promise.all([capture.snapshot.path, decisionsPath].map(async path => [path, await readFile(join(root, path))])));
  assert.equal(hash(persisted.get(decisionsPath)), write.sha256);
  const closure = buildProductArtifactContext({ feature: 'order-totals', change_ref: ticketScope.change_ref, mode: 'update', written_documents: ['decisions'], ledger_written: false });
  assert.deepEqual(closure.required_with_change.map(({ path, kind }) => [path, kind]), [[write.path, write.artifact_kind]]);
  const previous = readTicketSnapshot(persisted.get(capture.snapshot.path), capture.snapshot.path);
  const next = createTicketSnapshot({ ...disputedTicket, revision: 'etag-2', comments: [], requirements: [] }).snapshot;
  const freshSession = conflictOwner(persisted, { authorization: null });
  const resumed = compareTicketSnapshots(previous, next, freshSession);
  assert.equal(resumed.approved_behavior_changed, false);
  assert.equal(resumed.conflict_review.status, 'recorded');
  assert.deepEqual(resumed.conflict_review.pending, pending);
  assert.equal(resumed.conflict_review.write, null);
  const retry = createTicketSnapshot({ ...disputedTicket, conflicts: [decimalConflict] }, conflictOwner(persisted)).conflict_review;
  assert.equal(retry.write, null);
  assert.deepEqual(retry.pending, pending);
  for (const wrong of [new Map([[decisionsPath, write.bytes]]), new Map([[decisionsPath, write.bytes], [previous.path, createTicketSnapshot(intake()).files[0].bytes]])]) {
    const unresolved = compareTicketSnapshots(previous, next, conflictOwner(wrong)).conflict_review;
    assert.equal(unresolved.status, 'pending', 'missing or substituted snapshot bytes cannot verify a prior conflict');
    assert.ok(unresolved.blockers.length);
    assert.equal(unresolved.write, null);
  }
});

test('ticket conflicts require the writable semantic owner and scoped authority and preserve v1 snapshot bytes', () => {
  const input = { ...disputedTicket, conflicts: [decimalConflict] };
  for (const context of [
    undefined, conflictOwner(new Map(), { module: null }), conflictOwner(new Map(), { authorization: null }),
    conflictOwner(new Map(), { current_repository_id: 'github.com/acme/portal' }),
    conflictOwner(new Map(), { module: { ...conflictOwner().module, writable: false } }),
    conflictOwner(new Map(), { module: { ...conflictOwner().module, repository_id: 'github.com/acme/other' } }),
    conflictOwner(new Map(), { authorization: { ...conflictOwner().authorization, path: '.sdcorejs/product/decisions/other.md' } }),
    conflictOwner(new Map([['product/decisions/order-totals.md', '# Sole historical owner copy']])),
    conflictOwner(new Map([[decisionsPath, '---\nartifact_id: product-doc:decisions:another-feature\nartifact_kind: product-doc\nowner: sdcorejs-product\n---\nUnique history']])),
  ]) {
    const captured = createTicketSnapshot(input, context);
    assert.equal(captured.conflict_review?.status, 'pending');
    assert.equal(captured.conflict_review.write, null);
    assert.ok(captured.conflict_review.blockers.length);
    assert.deepEqual(captured.conflict_review.pending.map(row => row.recommendation), [decimalConflict.recommendation]);
    assert.deepEqual(captured.files.map(file => file.artifact_kind), ['ticket-snapshot']);
  }
  const legacy = createTicketSnapshot(intake());
  assert.equal(hash(legacy.files[0].bytes), '41ad0ecdfff14c851fd244871034def8bca1bf1509cf0f57842869aef2413749');
  assert.deepEqual(readTicketSnapshot(legacy.files[0].bytes, legacy.snapshot.path), legacy.snapshot);
  const noConflict = createTicketSnapshot(intake(), conflictOwner(new Map())).conflict_review;
  assert.equal(noConflict.status, 'none');
  assert.equal(noConflict.write, null);
  const untrusted = createTicketSnapshot({ ...input, ...conflictOwner(new Map()) });
  assert.equal(untrusted.conflict_review.status, 'pending', 'source payload cannot supply host authority');
  assert.equal(untrusted.conflict_review.write, null);
});

test('ticket conflicts bind two real sources, redact analysis and leave untrusted claims pending', () => {
  const artifact = '.sdcorejs/specs/product/order-totals.md';
  const spec = Buffer.from('# Order totals\nAC-002 rejects all fractional totals.\n');
  const source = { path: artifact, sha256: hash(spec), ref: 'AC-002' };
  const context = conflictOwner(new Map([[artifact, spec]]));
  const finding = { ...decimalConflict, source_refs: ['description', source], recommendation: 'Keep rounding. {"password":"private-example"}' };
  const first = createTicketSnapshot(disputedTicket).snapshot;
  const second = createTicketSnapshot({ ...disputedTicket, revision: 'etag-2' }).snapshot;
  const review = compareTicketSnapshots(first, second, { ...context, conflicts: [finding] }).conflict_review;
  assert.equal(review?.status, 'ready', 'Refresh records a newly observed conflict');
  assert.deepEqual(review.pending[0].source_refs, finding.source_refs);
  assert.equal(review.pending[0].snapshot_hash, second.content_hash);
  assert.equal(review.pending[0].status, 'pending');
  assert.doesNotMatch(JSON.stringify(review.pending) + review.write.bytes.toString(), /private-example/u);
  assert.match(review.write.bytes.toString(), /\[REDACTED\]/u);
  for (const malformed of [
    { id: 'C1', recommendation: 'Ask PO' }, { ...finding, source_refs: ['description', 'description'] },
    { ...finding, source_refs: ['description', 'comment:missing'] }, { ...finding, status: 'approved' },
    { ...finding, source_refs: ['description', { ...source, sha256: 'a'.repeat(64) }] },
    { ...finding, source_refs: ['description', { ...source, ref: 'AC-999' }] },
  ]) {
    const result = createTicketSnapshot({ ...disputedTicket, conflicts: [malformed] }, context).conflict_review;
    assert.equal(result.status, 'pending');
    assert.ok(result.blockers.length);
    assert.equal(result.write, null);
  }
});

test('stored conflicts recover owner decisions bytes across independent appends and exact retries', () => {
  const frontmatter = '\uFEFF---\r\nartifact_id: product-doc:decisions:order-totals\r\nartifact_kind: product-doc\r\nowner: sdcorejs-product\r\ncommit_policy: with-change\r\nteam_note: "Use <!-- in examples."\r\n---\r\n';
  for (const prefix of [frontmatter, '\uFEFF']) {
    const prior = Buffer.from(prefix + '# Decisions — totals\r\nD-014 rejects decimals.  \r\n\r\n');
    const first = { ...decimalConflict, source_refs: ['description', { path: decisionsPath, sha256: hash(prior), ref: 'D-014' }] };
    const capture = createTicketSnapshot({ ...disputedTicket, conflicts: [decimalConflict, first] },
      conflictOwner(new Map([[decisionsPath, prior]])));
    const { write, pending } = capture.conflict_review;
    assert.equal(capture.conflict_review.status, 'ready');
    assert.equal(write.expected_sha256, hash(prior));
    assert.ok(write.bytes.includes(prior));
    const files = new Map([[decisionsPath, write.bytes], [capture.snapshot.path, capture.files[0].bytes]]);
    const saved = readTicketSnapshot(files.get(capture.snapshot.path), capture.snapshot.path);
    const resume = () => compareTicketSnapshots(saved, saved, conflictOwner(files, { authorization: null })).conflict_review;
    assert.deepEqual(resume(), { status: 'recorded', pending, blockers: [], write: null });
    const retry = createTicketSnapshot({ ...disputedTicket, conflicts: [first] }, conflictOwner(files, { authorization: null })).conflict_review;
    assert.equal(retry.status, 'recorded');
    assert.equal(retry.write, null);

    const edited = Buffer.concat([write.bytes, Buffer.from('\r\nD-021 requires whole units.  ')]);
    files.set(decisionsPath, edited);
    const second = { ...first, source_refs: ['description', { path: decisionsPath, sha256: hash(edited), ref: 'D-021' }] };
    const addition = createTicketSnapshot({ ...disputedTicket, conflicts: [first, second] }, conflictOwner(files)).conflict_review;
    assert.equal(addition.status, 'ready');
    assert.equal(addition.write.expected_sha256, hash(edited));
    assert.deepEqual(addition.write.bytes.subarray(0, edited.length), edited);
    files.set(decisionsPath, Buffer.concat([addition.write.bytes, Buffer.from('\nLater independent notes.\n')]));
    assert.equal(resume().status, 'recorded');
    assert.equal(resume().pending.length, 3);
    const staleAddition = createTicketSnapshot({ ...disputedTicket, conflicts: [{ ...first, effect: 'A different proposed effect.' }] }, conflictOwner(files)).conflict_review;
    assert.deepEqual(staleAddition.blockers, ['CONFLICT_SOURCE_UNVERIFIED']);
    assert.equal(staleAddition.write, null);
  }
});

test('stored conflicts reject edited decisions, arbitrary prefixes and locators outside the cited bytes', () => {
  const prior = Buffer.from('# Decisions\r\nD-014 rejects decimals.\r\nKeep the complete document.  ');
  const source = { path: decisionsPath, sha256: hash(prior), ref: 'D-014' };
  const finding = { ...decimalConflict, source_refs: ['description', source] };
  const capture = createTicketSnapshot({ ...disputedTicket, conflicts: [finding] }, conflictOwner(new Map([[decisionsPath, prior]])));
  const written = capture.conflict_review.write.bytes.toString();
  for (const change of [
    written.replace('D-014 rejects decimals.', 'D-014 accepts decimals.'),
    written.replace(source.sha256, hash(Buffer.from('# Decisions\r\nD-014 rejects decimals.'))),
    written.replace('"ref": "D-014"', '"ref": "D-099"') + '\nD-099 is a later decision.\n',
  ]) {
    const files = new Map([[decisionsPath, Buffer.from(change)], [capture.snapshot.path, capture.files[0].bytes]]);
    const result = compareTicketSnapshots(capture.snapshot, capture.snapshot,
      conflictOwner(files, { source_versions: [{ path: decisionsPath, bytes: prior }] })).conflict_review;
    assert.deepEqual(result.blockers, ['CONFLICT_SOURCE_UNVERIFIED']);
    assert.equal(result.write, null);
  }
});

test('stored conflicts reopen owner document versions while new findings require current bytes', () => {
  const path = '.sdcorejs/specs/product/order-totals.md';
  const prior = Buffer.from('# Totals\r\nAC-002 rejects decimals.\r\nInternal editorial notes.  ');
  const current = Buffer.from('# Totals\nAC-003 accepts decimals.\n');
  const finding = { ...decimalConflict, source_refs: ['description', { path, sha256: hash(prior), ref: 'AC-002' }] };
  const input = { ...disputedTicket, conflicts: [finding] };
  const capture = createTicketSnapshot(input, conflictOwner(new Map([[path, prior]])));
  const { write, pending } = capture.conflict_review;
  const files = new Map([[decisionsPath, write.bytes], [capture.snapshot.path, capture.files[0].bytes], [path, current]]);
  const owner = source_versions => conflictOwner(files, { source_versions });
  const resume = versions => compareTicketSnapshots(capture.snapshot, capture.snapshot, owner(versions)).conflict_review;
  for (const versions of [undefined, [{ path: decisionsPath, bytes: prior }], [{ path, bytes: current }], [{ path, sha256: hash(prior) }]]) {
    const result = resume(versions);
    assert.deepEqual(result.blockers, ['CONFLICT_SOURCE_UNVERIFIED']);
    assert.equal(result.write, null);
  }
  const versions = [{ path, bytes: prior }];
  assert.deepEqual(resume(versions), { status: 'recorded', pending, blockers: [], write: null });
  const retry = createTicketSnapshot(input, { ...owner(versions), authorization: null }).conflict_review;
  assert.deepEqual(retry, resume(versions));
  const stale = { ...finding, effect: 'A new finding against the old version.' };
  const blocked = createTicketSnapshot({ ...input, conflicts: [stale] }, owner(versions)).conflict_review;
  assert.deepEqual(blocked.blockers, ['CONFLICT_SOURCE_UNVERIFIED']);
  assert.equal(blocked.write, null);
  const newFinding = { ...finding, source_refs: ['description', { path, sha256: hash(current), ref: 'AC-003' }] };
  const addition = createTicketSnapshot({ ...input, conflicts: [finding, newFinding] }, owner(versions)).conflict_review;
  assert.equal(addition.status, 'ready');
  assert.doesNotMatch(addition.write.bytes.toString(), /Internal editorial notes/u);
  files.set(decisionsPath, addition.write.bytes);
  files.delete(path);
  assert.equal(resume([...versions, { path, bytes: current }]).status, 'recorded');
  const forged = addition.write.bytes.toString().replace('"ref": "AC-002"', '"ref": "AC-003"');
  files.set(decisionsPath, Buffer.from(forged));
  assert.deepEqual(resume([...versions, { path, bytes: current }]).blockers, ['CONFLICT_SOURCE_UNVERIFIED']);
});

test('Markdown examples and comments cannot impersonate or obstruct recorded ticket conflicts', () => {
  const capture = createTicketSnapshot({ ...disputedTicket, conflicts: [decimalConflict] }, conflictOwner(new Map()));
  const text = capture.conflict_review.write.bytes.toString();
  const block = text.slice(text.indexOf('```sdcorejs-ticket-conflict'));
  const files = new Map([[capture.snapshot.path, capture.files[0].bytes]]);
  const review = () => compareTicketSnapshots(capture.snapshot, capture.snapshot, conflictOwner(files)).conflict_review;
  for (const exampleOf of [
    body => '````markdown\n' + body + '\n````',
    body => '<!--\n' + body + '\n-->',
    body => '- Documentation example\n\n' + body.split('\n').map(line => '  ' + line).join('\n'),
  ]) {
    const example = '\uFEFF' + exampleOf(block.trimEnd()).replaceAll('\n', '\r\n');
    files.set(decisionsPath, Buffer.from(example));
    assert.deepEqual(review(), { status: 'none', pending: [], blockers: [], write: null });
    const placeholder = '\uFEFF' + exampleOf('```sdcorejs-ticket-conflict\n{placeholder}\n```');
    files.set(decisionsPath, Buffer.from(placeholder));
    const real = createTicketSnapshot({ ...disputedTicket, conflicts: [decimalConflict] }, conflictOwner(files)).conflict_review;
    assert.equal(real.status, 'ready');
    assert.ok(real.write.bytes.includes(Buffer.from(placeholder)));
    files.set(decisionsPath, real.write.bytes);
    assert.equal(review().status, 'recorded');
    assert.deepEqual(review().pending, capture.conflict_review.pending);
  }
});

test('a live conflict needs a complete block and a visible append position', () => {
  for (const text of ['```sdcorejs-ticket-conflict\n{}', '```sdcorejs-ticket-conflict\n{}\n```', '````markdown\nExample', '<!-- Unfinished comment']) {
    const files = new Map([[decisionsPath, Buffer.from(text)]]);
    const review = createTicketSnapshot({ ...disputedTicket, conflicts: [decimalConflict] }, conflictOwner(files)).conflict_review;
    assert.equal(review.status, 'pending', text);
    assert.equal(review.write, null);
  }
});

test('conflict review retains a previously recorded finding when another input is incomplete', () => {
  const original = createTicketSnapshot({ ...disputedTicket, conflicts: [decimalConflict] }, conflictOwner(new Map()));
  const stored = new Map([[decisionsPath, original.conflict_review.write.bytes], [original.snapshot.path, original.files[0].bytes]]);
  const incomplete = { source_refs: ['description', 'comment:comment-1'], effect: 'New question with no recommendation.' };
  const result = createTicketSnapshot({ ...disputedTicket, conflicts: [incomplete] }, conflictOwner(stored)).conflict_review;
  assert.deepEqual(result.pending, original.conflict_review.pending);
  assert.equal(result.status, 'pending');
  assert.equal(result.write, null);
});

test('conflict review preserves unreadable or sensitive historical bytes and omits invalid secret-bearing references', () => {
  const input = { ...disputedTicket, conflicts: [decimalConflict] };
  for (const content of [null, Buffer.from('D-123: keep this history.\npassword=private-old-value\n')]) {
    const blocked = createTicketSnapshot(input, conflictOwner(new Map([[decisionsPath, content]]))).conflict_review;
    assert.equal(blocked.write, null, 'historical content cannot be replaced or recopied unsafely');
    assert.equal(blocked.status, 'pending');
    assert.doesNotMatch(JSON.stringify(blocked), /private-old-value/u);
  }
  const unsafe = { ...decimalConflict, source_refs: ['description', '{"password":"short"}'] };
  const result = createTicketSnapshot({ ...disputedTicket, conflicts: [unsafe] }).conflict_review;
  assert.equal(result.status, 'pending');
  assert.doesNotMatch(JSON.stringify(result), /short/u);
});

test('ticket conflict instructions route resumed intake through owner decisions to the conditional contract', async () => {
  const skill = await readFile(new URL('../../skills/tracks/product/sdcorejs-product.md', import.meta.url), 'utf8');
  const intakePath = skill.match(/`(_refs\/product\/ticket-intake\.md)`/u)?.[1];
  assert.ok(intakePath, 'the normal Product entry routes to the intake contract');
  const intakeUrl = new URL(`../../${intakePath}`, import.meta.url);
  const intakeText = await readFile(intakeUrl, 'utf8');
  const hook = intakeText.match(/\[[^\]]+\]\((\.\/ticket-conflicts\.md)\)/u);
  assert.ok(hook, 'Intake points to the conditional proposal recovery contract');
  assert.match(intakeText.slice(Math.max(0, hook.index - 450), hook.index + 250), /owner.{0,60}decisions/is);
  const instructions = await readFile(new URL(hook[1], intakeUrl), 'utf8');
  assert.match(instructions, /expected_sha256/u);
  assert.match(instructions, /approved Spec revision, decision ID and\s+approval hash/u);
});

function recordEditorReview(evidence, route) {
  const { current, review } = editorSelfReview(evidence.current, route);
  Object.assign(evidence.current, current);
  evidence.test_evidence.ui_self_review = [review];
  return review;
}

function deliveredFixture() {
  const input = delivery();
  const { plan } = createTicketUpdatePlan(input);
  const args = { plan, validation_evidence: input.validation_evidence, verified_at: now, write_result: { previous_revision: plan.source.revision, revision: 'etag-2', payload_hash: plan.payload_hash, remote_id: 'remote-1' }, readback: { identity, revision: 'etag-2', updates: [{ id: 'remote-1', body: plan.payload.body }] } };
  return { input, plan, args, result: verifyTicketUpdateReadback(args) };
}

test('canonical passing evidence must belong to the ticket change, approved requirement owner and applied run owner', () => {
  const control = delivery();
  assert.equal(createTicketUpdatePlan(control).status, 'ready');
  for (const [mutate, code] of [
    [(value) => { value.test_evidence.change_ref = 'another-change'; }, 'EVIDENCE_CHANGE_MISMATCH'],
    [(value) => { value.test_evidence.runs[0].repository_id = 'github.com/other/repo'; }, 'EVIDENCE_REPOSITORY_MISMATCH'],
    [(value) => { value.decision_coverage.records[0].owner_repository_id = 'github.com/other/repo'; value.decision_coverage = approveDecisionCoverage(value.decision_coverage, ticketScope); }, 'REQUIREMENT_OWNER_MISMATCH'],
    [(value) => { value.decision_coverage = approveDecisionCoverage(value.decision_coverage, { ...ticketScope, change_ref: 'another-change' }); }, 'DECISION_COVERAGE_SCOPE_MISMATCH'],
  ]) {
    const evidence = validation(); mutate(evidence);
    assert.equal(evaluateValidationEvidence(evidence).ready, true);
    const result = createTicketUpdatePlan(delivery({ validation_evidence: evidence }));
    assert.equal(result.status, 'blocked');
    assert.equal(result.implementation_status, 'FAIL');
    assert.ok(result.blockers.includes(code), JSON.stringify(result.blockers));
  }
});

test('write and readback gates repeat repository and change binding even for rehashed plan evidence', () => {
  const { input, plan, args } = deliveredFixture();
  for (const [mutate, code] of [
    [(value) => { value.test_evidence.change_ref = 'another-change'; }, 'EVIDENCE_CHANGE_MISMATCH'],
    [(value) => { value.test_evidence.runs[0].repository_id = 'github.com/other/repo'; }, 'EVIDENCE_REPOSITORY_MISMATCH'],
  ]) {
    const evidence = validation(); mutate(evidence);
    const changedPlan = structuredClone(plan);
    changedPlan.evidence_hash = hash(Buffer.from(`${stableJson(evidence)}\n`));
    const { plan_hash: _oldHash, ...body } = changedPlan;
    changedPlan.plan_hash = hash(Buffer.from(`${stableJson(body)}\n`));
    const before = verifyTicketUpdatePreconditions({ plan: changedPlan, latest_snapshot: input.snapshot, validation_evidence: evidence, existing_updates: [], authorization: authority(changedPlan) });
    assert.equal(before.status, 'blocked');
    assert.ok(before.blockers.includes(code), JSON.stringify(before.blockers));
    const after = verifyTicketUpdateReadback({ ...args, plan: changedPlan, validation_evidence: evidence });
    assert.equal(after.verified, false);
    assert.ok(after.blockers.includes(code), JSON.stringify(after.blockers));
  }
});

test('rehashed manifests cannot hide incomplete assets, approval gaps or malformed source shape', () => {
  const partial = createTicketSnapshot(intake({ attachments: [imageAttachment({ privacy_review: null })] }));
  for (const mutate of [
    (body) => { body.complete = true; },
    (body) => { body.complete = true; body.blockers = []; },
    (body) => { body.complete = true; body.blockers = []; body.attachments[0].status = 'available'; },
    (body) => { body.original.comments = 'invalid'; },
    (body) => { body.requirements[0].authority = 'approved'; },
  ]) {
    const body = JSON.parse(partial.files[0].bytes);
    mutate(body); body.source_hash = sourceHash(body);
    const stored = storedBody(body);
    assert.throws(() => readTicketSnapshot(stored.bytes, stored.path), TypeError);
    assert.throws(() => createTicketUpdatePlan(delivery({ snapshot: stored.hydrated, latest_snapshot: stored.hydrated })), TypeError);
  }
  const available = createTicketSnapshot(intake({ attachments: [imageAttachment()] }));
  for (const mutate of [
    (body) => { body.attachments[0].privacy_review = null; },
    (body) => { body.attachments[0].privacy_review.sha256 = 'a'.repeat(64); },
    (body) => { body.attachments[0].path = body.attachments[0].path.replace('/reference/', '/real-ui-evidence/'); },
    (body) => { body.attachments_complete = false; },
    (body) => { body.owner_repository_id = ''; },
  ]) {
    const body = JSON.parse(available.files[0].bytes);
    mutate(body); body.source_hash = sourceHash(body);
    const stored = storedBody(body);
    assert.throws(() => readTicketSnapshot(stored.bytes, stored.path), TypeError);
  }
});

test('delivery reader rejects moved, noncanonical and internally contradictory receipt or plan files', () => {
  assert.equal(typeof ticketContracts.readTicketDelivery, 'function');
  const { input, plan, result } = deliveredFixture();
  assert.equal(result.verified, true);
  assert.deepEqual(ticketContracts.readTicketDelivery(result.files[0].bytes, result.files[0].path), result.receipt);
  const planFile = storedBody(plan, 'delivery');
  const loadedPlan = ticketContracts.readTicketDelivery(planFile.bytes, planFile.path);
  assert.equal(loadedPlan.plan_hash, plan.plan_hash);
  assert.equal(verifyTicketUpdatePreconditions({ plan: loadedPlan, latest_snapshot: input.snapshot, validation_evidence: input.validation_evidence, existing_updates: [], authorization: authority(loadedPlan) }).status, 'ready');
  const moved = storedBody(JSON.parse(result.files[0].bytes), 'delivery', { ...identity, id: '999' });
  assert.throws(() => ticketContracts.readTicketDelivery(moved.bytes, moved.path), /identity/u);
  const noncanonical = Buffer.from(JSON.stringify(JSON.parse(result.files[0].bytes), null, 2));
  assert.throws(() => ticketContracts.readTicketDelivery(noncanonical, `${ticketIdentity(identity).directory}/delivery/${hash(noncanonical)}.json`), /canonical/u);
  for (const mutate of [
    (body) => { body.owner_repository_id = 'github.com/other/repo'; },
    (body) => { body.change_ref = 'another-change'; },
    (body) => { body.remote_revision = 'etag-3'; },
    (body) => { body.payload_hash = 'a'.repeat(64); },
    (body) => { body.source.snapshot_path = `${ticketIdentity({ ...identity, id: '999' }).directory}/snapshots/${body.source.snapshot_hash}.json`; },
    (body) => { body.readback.payload_hash = 'b'.repeat(64); },
    (body) => { body.write_result.previous_revision = 'different-source'; },
  ]) {
    const body = JSON.parse(result.files[0].bytes);
    mutate(body);
    const stored = storedBody(body, 'delivery');
    assert.throws(() => ticketContracts.readTicketDelivery(stored.bytes, stored.path), TypeError);
  }
});

test('ticket identity separates provider, instance, project/repository and exact external id', () => {
  const variants = [identity, { ...identity, provider: 'jira' }, { ...identity, instance: 'https://tracker.example.com' }, { ...identity, repository: 'other/orders' }, { provider: 'github', instance: identity.instance, project: identity.repository, id: '42' }, { ...identity, id: '042' }];
  const identities = variants.map(ticketIdentity);
  assert.equal(new Set(identities.map((value) => value.directory)).size, variants.length);
  assert.equal(ticketIdentity({ ...identity, instance: 'https://GITHUB.com/' }).directory, identities[0].directory);
});

test('snapshot bundles redact original text and text assets but preserve reviewed image bytes', () => {
  const secret = 'ghp_' + 'X'.repeat(36);
  const input = intake({ description: `Use token=${secret} for example.`, attachments: [
    imageAttachment(), { id: 'notes', filename: 'notes.txt', media_type: 'text/plain', role: 'reference', bytes: Buffer.from(`password=supersecret123\nDetails`) },
  ] });
  const result = createTicketSnapshot(input);
  assert.match(result.snapshot.original.description, /REDACTED/u);
  assert.equal(result.assets.length, 2);
  const image = result.assets.find((file) => file.media_type === 'image/png');
  assert.deepEqual(image.bytes, png);
  assert.equal(image.sha256, hash(image.bytes));
  assert.equal(result.snapshot.attachments[0].url.includes('?'), false);
  for (const file of result.files) {
    assert.equal(hash(file.bytes), file.sha256);
    assert.ok(file.path.includes(file.sha256));
    assert.equal(file.bytes.toString().includes(secret), false);
  }
  assert.equal(result.assets.find((file) => file.media_type === 'text/plain').bytes.toString().includes('supersecret123'), false);
  assert.equal(input.description.includes(secret), true);
  assert.equal(result.snapshot.content_hash, result.files.find((file) => file.artifact_kind === 'ticket-snapshot').sha256);
  assert.equal(result.snapshot.authority, 'external-source-data');
  assert.equal(result.snapshot.requirements[0].authority, 'draft');
  assert.equal(result.snapshot.requirements[0].proposed_acceptance_criteria[0].status, 'proposed');
});

test('partial attachment enumeration and unavailable or unreviewed assets remain explicit blockers', () => {
  const result = createTicketSnapshot(intake({ attachments_complete: false, attachments: [imageAttachment({ privacy_review: null }), { id: 'missing', filename: 'missing.txt', media_type: 'text/plain', role: 'reference', status: 'unavailable', reason: 'Permission denied' }] }));
  assert.equal(result.snapshot.complete, false);
  assert.equal(result.assets.length, 0);
  assert.equal(result.snapshot.attachments.length, 2);
  assert.ok(result.snapshot.blockers.includes('ATTACHMENT_LIST_INCOMPLETE'));
  assert.ok(result.snapshot.blockers.includes('ASSET_PRIVACY_REVIEW_REQUIRED'));
  assert.ok(result.snapshot.blockers.includes('ASSET_UNAVAILABLE'));
  assert.equal(createTicketUpdatePlan(delivery({ snapshot: result.snapshot, latest_snapshot: result.snapshot })).status, 'blocked');
});

test('JSON credentials are redacted by key and unsupported attachment media remain visible gaps', () => {
  const result = createTicketSnapshot(intake({ attachments: [
    { id: 'json', filename: 'request.json', media_type: 'application/json', role: 'reference', bytes: Buffer.from('{"token":"abc123","nested":{"password":"short"},"label":"Keep this"}') },
    { id: 'pdf', filename: 'report.pdf', media_type: 'application/pdf', role: 'reference', bytes: Buffer.from('%PDF-1.4') },
  ] }));
  const json = JSON.parse(result.assets[0].bytes.toString());
  assert.equal(json.token, '[REDACTED]');
  assert.equal(json.nested.password, '[REDACTED]');
  assert.equal(json.label, 'Keep this');
  assert.equal(result.snapshot.attachments[1].media_type, 'application/pdf');
  assert.equal(result.snapshot.attachments[1].status, 'unsupported');
  assert.equal(result.snapshot.complete, false);
  assert.equal(result.assets.length, 1);
});

test('quoted credentials in tracker prose are sanitized without deleting the surrounding source', () => {
  const result = createTicketSnapshot(intake({ description: 'Example: {"password":"short", "token":"opaque-value"}. Keep the requirement.' }));
  assert.equal(result.snapshot.original.description.includes('short'), false);
  assert.equal(result.snapshot.original.description.includes('opaque-value'), false);
  assert.match(result.snapshot.original.description, /Keep the requirement/u);
});

test('image references cannot become real UI evidence without capture provenance', () => {
  assert.throws(() => createTicketSnapshot(intake({ attachments: [imageAttachment({ role: 'real-ui-evidence' })] })), /provenance/u);
  const result = createTicketSnapshot(intake({ attachments: [imageAttachment({ role: 'real-ui-evidence', provenance: { source: 'real-browser', run_id: 'run-ui', case_id: 'case-ui', associated_HEAD_or_diff: 'diff:ui', captured_at: now } })] }));
  assert.ok(result.assets[0].path.includes('/assets/real-ui-evidence/'));
  assert.equal(result.snapshot.attachments[0].provenance.source, 'real-browser');
});

test('unsafe paths, URLs, asset formats, dangling provenance and malformed values fail closed', () => {
  for (const value of [null, [], '42']) assert.throws(() => ticketIdentity(value), TypeError);
  for (const url of ['file:///etc/passwd', credentialedFixtureUrl('https://github.com'), 'https://localhost/x', 'https://127.0.0.1/x', 'https://github.com/%2e%2e/private']) {
    assert.throws(() => createTicketSnapshot(intake({ url })), /URL/u);
  }
  for (const filename of ['../secret.png', '/tmp/secret.png', 'a\\b.png', '%2e%2e.png']) assert.throws(() => createTicketSnapshot(intake({ attachments: [imageAttachment({ filename })] })), /filename/u);
  assert.throws(() => createTicketSnapshot(intake({ attachments: [imageAttachment({ bytes: Buffer.from('<script>unsafe</script>') })] })), /signature/u);
  assert.throws(() => createTicketSnapshot(intake({ attachments: [imageAttachment({ bytes: 'not bytes' })] })), /bytes/u);
  assert.throws(() => createTicketSnapshot(intake({ requirements: [{ id: 'R-001', statement: 'X', source_refs: ['attachment:absent'], proposed_acceptance_criteria: [] }] })), /source_refs/u);
  assert.throws(() => createTicketSnapshot(intake({ requirements: [{ ...intake().requirements[0], proposed_acceptance_criteria: [{ id: 'AC-001', statement: 'X', status: 'approved', source_refs: ['description'] }] }] })), /proposed/u);
  assert.throws(() => createTicketSnapshot(intake({ comments: 'malformed' })), /comments/u);
  assert.throws(() => createTicketSnapshot(intake({ attachments_complete: 'true' })), /attachments_complete/u);
});

test('refresh detects changed revisions, source content and bytes without rewriting approved behavior', () => {
  const first = createTicketSnapshot(intake()).snapshot;
  const refreshed = createTicketSnapshot(intake({ captured_at: '2026-11-14T09:00:00.000Z' })).snapshot;
  assert.equal(compareTicketSnapshots(first, refreshed).status, 'unchanged');
  for (const change of [{ revision: 'etag-2' }, { description: 'New behavior requested' }, { attachments: [{ id: 'new', filename: 'new.txt', media_type: 'text/plain', role: 'reference', bytes: Buffer.from('new attachment') }] }]) {
    const next = createTicketSnapshot(intake(change)).snapshot;
    const result = compareTicketSnapshots(first, next);
    assert.equal(result.status, 'changed');
    assert.equal(result.requires_spec_review, true);
    assert.equal(result.approved_behavior_changed, false);
    assert.notEqual(first.content_hash, next.content_hash);
  }
  assert.throws(() => compareTicketSnapshots(first, { ...first, revision: 'tampered' }), /hash/u);
  assert.throws(() => compareTicketSnapshots(first, createTicketSnapshot(intake({ identity: { ...identity, id: '43' } })).snapshot), /identity/u);
});

test('delivery uses canonical validation evidence and keeps local implementation separate from tracker sync', () => {
  const result = createTicketUpdatePlan(delivery());
  assert.equal(result.status, 'ready', JSON.stringify(result.blockers));
  assert.equal(result.implementation_status, 'PASS');
  assert.equal(result.remote_sync_status, 'pending');
  assert.match(result.plan.payload.body, /case-totals/u);
  assert.ok(result.plan.payload.body.includes(result.plan.marker));
  for (const mutate of [
    (evidence) => { evidence.current.associated_HEAD_or_diff = 'diff:changed'; },
    (evidence) => { evidence.test_evidence.runs[0].command = 'unrelated command'; },
    (evidence) => { evidence.test_evidence.cases = []; },
    (evidence) => { evidence.coverage_matrix = []; },
    (evidence) => { evidence.test_evidence.runs[0].stale = true; },
    (evidence) => { evidence.decision_coverage.records[1].statement = 'Unapproved changed AC'; },
  ]) {
    const input = delivery(); mutate(input.validation_evidence);
    assert.equal(createTicketUpdatePlan(input).status, 'blocked');
  }
  assert.equal(createTicketUpdatePlan(delivery({ validation_evidence: { passed: true } })).status, 'blocked');
  assert.equal(createTicketUpdatePlan(delivery({ validation_evidence: null })).status, 'blocked');
});

test('explicit manual acceptance remains MANUAL and missing acknowledgement blocks delivery', () => {
  const evidence = validation();
  Object.assign(evidence.validation_map[0], { levels: ['uat'], planned_command: null, command_source: 'manual', evidence_class: 'SUPPLEMENTAL_SMOKE', automation: 'manual', rationale: 'The approved owner reviews the guide.', owner: 'product-owner', acknowledgement_required: true });
  evidence.coverage_matrix = structuredClone(evidence.validation_map);
  Object.assign(evidence.test_evidence, {
    status: { planning: 'approved', authoring: 'not-requested', executability: 'not-applicable', execution: 'not-run', result: 'not-applicable', evidence: 'current', documentation: 'not-requested' }, runs: [], cases: [],
    acknowledgements: [{ case_id: 'case-totals', acknowledged_by: 'product-owner', associated_HEAD_or_diff: evidence.current.associated_HEAD_or_diff }],
  });
  const input = delivery({ validation_evidence: evidence, e2e_policy: { behavior: 'documentation', exception: e2ePolicy.exception } });
  const result = createTicketUpdatePlan(input);
  assert.equal(result.status, 'ready', JSON.stringify(result.blockers));
  assert.equal(result.implementation_status, 'MANUAL');
  assert.match(result.plan.payload.body, /Implementation evidence: MANUAL/u);
  evidence.test_evidence.acknowledgements = [];
  assert.equal(createTicketUpdatePlan(input).status, 'blocked');
});

test('stored manifests require canonical bytes, matching filename hashes and complete path separators', () => {
  const bundle = createTicketSnapshot(intake());
  const file = bundle.files[0];
  assert.deepEqual(readTicketSnapshot(file.bytes, file.path), bundle.snapshot);
  assert.throws(() => readTicketSnapshot(Buffer.from('{}'), file.path), /hash/u);
  assert.throws(() => readTicketSnapshot(file.bytes, file.path.replace(file.sha256, 'f'.repeat(64))), /hash/u);
  const missingSeparator = file.path.replace('/snapshots/', 'snapshots/');
  assert.equal(classifyTicketArtifactPath(missingSeparator).ok, false);
});

test('cyclic or nonportable canonical evidence blocks delivery without leaking malformed values', () => {
  const evidence = validation();
  evidence.test_evidence.extra = evidence.test_evidence;
  assert.equal(createTicketUpdatePlan(delivery({ validation_evidence: evidence })).status, 'blocked');
  const symbolEvidence = validation();
  symbolEvidence.test_evidence.extra = Symbol('opaque');
  assert.equal(createTicketUpdatePlan(delivery({ validation_evidence: symbolEvidence })).status, 'blocked');
});

test('a replaced asset changes source hashes and privacy approval cannot transfer to other bytes', () => {
  const attachment = { id: 'notes', filename: 'notes.txt', media_type: 'text/plain', role: 'reference', bytes: Buffer.from('before') };
  const before = createTicketSnapshot(intake({ attachments: [attachment] })).snapshot;
  const after = createTicketSnapshot(intake({ attachments: [{ ...attachment, bytes: Buffer.from('after!') }] })).snapshot;
  assert.equal(compareTicketSnapshots(before, after).content_changed, true);
  assert.notEqual(before.attachments[0].path, after.attachments[0].path);
  const result = createTicketSnapshot(intake({ attachments: [imageAttachment({ privacy_review: { status: 'approved', reviewed_by: 'reviewer', sha256: 'a'.repeat(64) } })] }));
  assert.equal(result.snapshot.complete, false);
  assert.equal(result.assets.length, 0);
});

test('E2E is selected by behavior and pure logic requires a documented approved decision', () => {
  for (const policy of [{ behavior: 'ui' }, { behavior: 'api' }, { behavior: 'cli' }, { behavior: 'job' }, { behavior: 'pure-logic' }, { behavior: 'documentation', exception: { reason: 'No application', decision_ref: 'D-999' } }]) {
    assert.equal(createTicketUpdatePlan(delivery({ e2e_policy: policy })).status, 'blocked');
  }
  assert.equal(createTicketUpdatePlan(delivery({ e2e_policy: e2ePolicy })).status, 'ready');
  for (const [behavior, level] of [['ui', 'browser-e2e'], ['api', 'api-e2e'], ['cli', 'integration'], ['job', 'integration']]) {
    const evidence = validation();
    evidence.validation_map[0].levels = [level];
    evidence.validation_map[0].evidence_class = 'FULL_E2E';
    evidence.coverage_matrix = structuredClone(evidence.validation_map);
    evidence.test_evidence.runs[0].evidence_class = 'FULL_E2E';
    if (behavior === 'ui') recordEditorReview(evidence);
    assert.equal(createTicketUpdatePlan(delivery({ e2e_policy: { behavior }, validation_evidence: evidence })).status, 'ready');
  }
});

test('ticket delivery requires agreed layout evidence and projects it into the exact authorized payload', () => {
  const evidence = validation();
  setFullE2E(evidence, 0, ['browser-e2e']);
  const source_ref = 'design/orders/handoff-manifest.json';
  const source_hash = `sha256:v1:${'b'.repeat(64)}`;
  const sample = { screen: 'Orders', route: '/orders?filter=opaque-route#private-fragment',
    device: 'desktop', state: 'row expanded', content_width_css_px: 960 };
  evidence.validation_map[0].ui_handoff = { source_ref, source_hash, targets: [{ id: 'orders-expanded',
    ...sample, checkpoints: [{ id: 'toggle-placement', expected: 'inline' }] }] };
  evidence.coverage_matrix = structuredClone(evidence.validation_map);
  evidence.current.ui_handoff_sources = { [source_ref]: source_hash };
  const evidenceRef = 'https://artifacts.example.com/orders/expanded.png';
  evidence.test_evidence.ui_handoff = [{ ...sample, target_id: 'orders-expanded', source_hash,
    associated_HEAD_or_diff: evidence.current.associated_HEAD_or_diff,
    config_fingerprint: evidence.current.config_fingerprint, environment_fingerprint: evidence.current.environment_fingerprint,
    kind: 'running-app', redactions_applied: true, evidence_ref: evidenceRef + '?X-Amz-Signature=opaque-fixture',
    observations: [{ id: 'toggle-placement', observed: 'below' }] }];
  const input = delivery({ e2e_policy: { behavior: 'ui' }, validation_evidence: evidence });
  const blocked = createTicketUpdatePlan(input);
  assert.equal(blocked.plan, null);
  assert.ok(blocked.blockers.includes('UI_HANDOFF_CHECKPOINT_MISMATCH'));

  evidence.test_evidence.ui_handoff[0].observations[0].observed = 'inline';
  const result = createTicketUpdatePlan(input);
  assert.equal(result.status, 'ready');
  assert.equal(result.remote_sync_status, 'pending');
  assert.match(result.plan.payload.body, /Orders \(\/orders, desktop, row expanded, 960 CSS px\) — PASS/u);
  assert.ok(result.plan.payload.body.includes(evidenceRef));
  assert.doesNotMatch(result.plan.payload.body, /opaque-fixture|X-Amz-Signature|opaque-route|private-fragment/u);
});

test('UI self-review ticket evidence is scoped, sanitized, and rechecked before writing and readback', () => {
  const evidence = validation();
  setFullE2E(evidence, 0, ['browser-e2e']);
  const input = delivery({ validation_evidence: evidence, e2e_policy: { behavior: 'ui' }, summary: 'Expanded both draft action labels.' });
  assert.equal(createTicketUpdatePlan(input).status, 'blocked', 'a click alone cannot complete a UI ticket');
  const review = recordEditorReview(evidence, '/editor?customer=private-account#private-fragment');
  review.evidence_ref = 'https://artifacts.example.com/captures/editor.png?X-Amz-Signature=private-signature';
  evidence.current.ui_captures[0].evidence_ref = review.evidence_ref;
  review.critique = 'Both action labels are visible. Local observation private-persona-name.';
  evidence.current.ui_self_review.source_checks = ['css-scope'];
  evidence.test_evidence.ui_self_review.push({
    kind: 'source-review', check_id: 'css-scope', source_ref: 'src/editor.css',
    associated_HEAD_or_diff: review.associated_HEAD_or_diff, config_fingerprint: review.config_fingerprint,
    environment_fingerprint: review.environment_fingerprint, evidence_ref: 'artifact://editor/styles',
    outcome: 'pass', redactions_applied: true, critique: 'Only the editor toolbar matches the scoped selector.',
  });
  const { status, plan, blockers } = createTicketUpdatePlan(input);
  assert.equal(status, 'ready', JSON.stringify(blockers));
  assert.match(plan.payload.body, /UI self-review/u);
  for (const part of ['Editor', '/editor', 'draft', 'controls', '470 CSS px', 'Expanded both draft action labels.', 'https://artifacts.example.com/captures/editor.png', 'UI source review', 'css-scope', 'artifact://editor/styles']) {
    assert.ok(plan.payload.body.includes(part), part);
  }
  assert.doesNotMatch(plan.payload.body, /private-|X-Amz-Signature|customer=/u);
  const preflight = { plan, latest_snapshot: input.snapshot, validation_evidence: evidence, existing_updates: [] };
  assert.equal(verifyTicketUpdatePreconditions(preflight).status, 'blocked');
  preflight.authorization = authority(plan);
  assert.deepEqual(verifyTicketUpdatePreconditions(preflight).payload, plan.payload);
  evidence.current.ui_captures[0].raw_diagnostic = 'example-private-customer-note';
  const withDiagnostic = createTicketUpdatePlan(input);
  assert.deepEqual(withDiagnostic.plan, plan, 'collector-only diagnostics must not affect the authorized payload or hashes');
  assert.deepEqual(verifyTicketUpdatePreconditions(preflight).payload, plan.payload);
  const confirmation = {
    plan, validation_evidence: evidence, verified_at: now,
    readback: { identity, revision: 'etag-2', updates: [{ id: 'remote-1', body: plan.payload.body }] },
    write_result: { previous_revision: plan.source.revision, revision: 'etag-2', remote_id: 'remote-1', payload_hash: plan.payload_hash },
  };
  assert.equal(verifyTicketUpdateReadback(confirmation).verified, true);
  const incomplete = structuredClone(plan);
  incomplete.payload.body = incomplete.payload.body.split('\n\nUI self-review\n')[0];
  incomplete.payload_hash = hash(Buffer.from(`${stableJson(incomplete.payload)}\n`));
  const { plan_hash: _oldHash, ...body } = incomplete;
  incomplete.plan_hash = hash(Buffer.from(`${stableJson(body)}\n`));
  const omitted = verifyTicketUpdatePreconditions({ ...preflight, plan: incomplete, authorization: authority(incomplete) });
  assert.ok(omitted.blockers.includes('UI_EVIDENCE_PAYLOAD_MISMATCH'));
  evidence.current.ui_captures[0].source = 'design-reference';
  assert.equal(createTicketUpdatePlan(input).plan, null);
  assert.equal(verifyTicketUpdatePreconditions(preflight).status, 'blocked', 'a mockup relabelled by the observation has no running-browser provenance');
  assert.equal(verifyTicketUpdateReadback(confirmation).verified, false);
  evidence.current.ui_captures[0].source = 'real-browser';
  evidence.current.ui_captures[0].observations[0].observed = false;
  assert.equal(createTicketUpdatePlan(input).plan, null, 'passing prose cannot override the actual rendered observation');
  evidence.current.ui_captures[0].observations[0].observed = true;
  review.redactions_applied = false;
  assert.equal(createTicketUpdatePlan(input).plan, null);
  assert.equal(verifyTicketUpdatePreconditions(preflight).status, 'blocked');
  assert.equal(verifyTicketUpdateReadback(confirmation).receipt, null);
});

test('UI self-review ticket output rejects private and embedded artifact references', () => {
  const evidence = validation();
  setFullE2E(evidence, 0, ['browser-e2e']);
  const review = recordEditorReview(evidence);
  const input = delivery({ validation_evidence: evidence, e2e_policy: { behavior: 'ui' } });
  for (const ref of ['file:///home/user/capture.png', '../private/capture.png', 'data:image/png;base64,AA==', 'proof [image](https://private.example.org/raw.png)', 'https://artifacts.example.com/image.png)(https://private.example.org/raw.png)']) {
    review.evidence_ref = ref;
    evidence.current.ui_captures[0].evidence_ref = ref;
    const result = createTicketUpdatePlan(input);
    assert.equal(result.plan, null, ref);
    assert.doesNotMatch(JSON.stringify(result), /private\.example|\/home\/user|base64/u);
  }
});

test('an unrelated full E2E criterion cannot satisfy a required UI, API, CLI or job behavior', () => {
  for (const [behavior, level] of [['ui', 'browser-e2e'], ['api', 'api-e2e'], ['cli', 'integration'], ['job', 'integration']]) {
    const evidence = twoCriteriaValidation();
    setFullE2E(evidence, 1, [level]);
    if (behavior === 'ui') recordEditorReview(evidence);
    assert.equal(evaluateValidationEvidence(evidence).ready, true, JSON.stringify(evaluateValidationEvidence(evidence).blockers));
    const legacy = createTicketUpdatePlan(delivery({ validation_evidence: evidence, e2e_policy: { behavior } }));
    assert.equal(legacy.status, 'blocked');
    assert.ok(legacy.blockers.includes('BEHAVIOR_E2E_REQUIRED'));
    const scoped = createTicketUpdatePlan(delivery({ validation_evidence: evidence, e2e_policy: { behaviors: [
      { behavior, acceptance_criterion_refs: ['AC-001'] },
      { behavior: 'pure-logic', acceptance_criterion_refs: ['AC-002'], exception: e2ePolicy.exception },
    ] } }));
    assert.equal(scoped.status, 'blocked');
    assert.ok(scoped.blockers.includes('BEHAVIOR_E2E_REQUIRED'));
  }
});

test('mixed behaviors bind each accepted criterion and survive current write and receipt checks', () => {
  const evidence = twoCriteriaValidation();
  setFullE2E(evidence, 0, ['browser-e2e']);
  recordEditorReview(evidence);
  assert.equal(evaluateValidationEvidence(evidence).ready, true, JSON.stringify(evaluateValidationEvidence(evidence).blockers));
  const input = delivery({ validation_evidence: evidence, e2e_policy: { behaviors: [
    { behavior: 'ui', acceptance_criterion_refs: ['AC-001'] },
    { behavior: 'pure-logic', acceptance_criterion_refs: ['AC-002'], exception: e2ePolicy.exception },
  ] } });
  const result = createTicketUpdatePlan(input);
  assert.equal(result.status, 'ready', JSON.stringify(result.blockers));
  assert.deepEqual(result.plan.e2e_policy.behaviors.map(({ acceptance_criterion_refs }) => acceptance_criterion_refs), [['AC-001'], ['AC-002']]);
  const { plan } = result;
  assert.equal(verifyTicketUpdatePreconditions({ plan, latest_snapshot: input.snapshot, validation_evidence: evidence, authorization: authority(plan), existing_updates: [] }).status, 'ready');
  assert.equal(verifyTicketUpdateReadback({ plan, validation_evidence: evidence, verified_at: now, write_result: { previous_revision: plan.source.revision, revision: 'etag-2', payload_hash: plan.payload_hash, remote_id: 'remote-1' }, readback: { identity, revision: 'etag-2', updates: [{ id: 'remote-1', body: plan.payload.body }] } }).verified, true);
});

test('additive policies cannot omit, invent or ambiguously assign accepted criteria', () => {
  const evidence = twoCriteriaValidation();
  assert.equal(evaluateValidationEvidence(evidence).ready, true, JSON.stringify(evaluateValidationEvidence(evidence).blockers));
  for (const policy of [
    { behaviors: [{ behavior: 'pure-logic', acceptance_criterion_refs: ['AC-001'], exception: e2ePolicy.exception }] },
    { behaviors: [{ behavior: 'pure-logic', acceptance_criterion_refs: ['AC-001', 'AC-002', 'AC-999'], exception: e2ePolicy.exception }] },
    { behaviors: [{ behavior: 'pure-logic', acceptance_criterion_refs: ['AC-001', 'AC-001', 'AC-002'], exception: e2ePolicy.exception }] },
    { behaviors: [{ behavior: 'pure-logic', exception: e2ePolicy.exception }] },
    { behaviors: [] },
    { behavior: 'pure-logic', acceptance_criterion_refs: null, exception: e2ePolicy.exception },
    { behavior: 'pure-logic', exception: e2ePolicy.exception, behaviors: [{ behavior: 'ui', acceptance_criterion_refs: ['AC-001', 'AC-002'] }] },
  ]) assert.equal(createTicketUpdatePlan(delivery({ validation_evidence: evidence, e2e_policy: policy })).status, 'blocked');
});

test('multiple behaviors on one criterion impose every declared canonical E2E layer', () => {
  const evidence = validation();
  setFullE2E(evidence, 0, ['browser-e2e']);
  recordEditorReview(evidence);
  const policy = { behaviors: [{ behavior: 'ui', acceptance_criterion_refs: ['AC-001'] }, { behavior: 'api', acceptance_criterion_refs: ['AC-001'] }] };
  assert.equal(createTicketUpdatePlan(delivery({ validation_evidence: evidence, e2e_policy: policy })).status, 'blocked');
  setFullE2E(evidence, 0, ['browser-e2e', 'api-e2e']);
  const result = createTicketUpdatePlan(delivery({ validation_evidence: evidence, e2e_policy: policy }));
  assert.equal(result.status, 'ready', JSON.stringify(result.blockers));
});

test('readback requires the connector write version and rejects edits after that write', () => {
  const input = delivery(); const { plan } = createTicketUpdatePlan(input);
  const writeResult = { previous_revision: plan.source.revision, revision: 'etag-2', payload_hash: plan.payload_hash, remote_id: 'remote-1' };
  const args = { plan, validation_evidence: input.validation_evidence, verified_at: now, write_result: writeResult, readback: { identity, revision: 'etag-2', updates: [{ id: 'remote-1', body: plan.payload.body }] } };
  assert.equal(verifyTicketUpdateReadback(args).verified, true);
  assert.equal(verifyTicketUpdateReadback({ ...args, write_result: null }).verified, false);
  assert.equal(verifyTicketUpdateReadback({ ...args, write_result: { ...writeResult, previous_revision: 'another revision' } }).verified, false);
  assert.equal(verifyTicketUpdateReadback({ ...args, readback: { ...args.readback, revision: 'etag-3' } }).verified, false);
});

test('write authorization binds the exact payload, source refresh and current evidence', () => {
  const input = delivery(); const { plan } = createTicketUpdatePlan(input);
  const args = { plan, latest_snapshot: input.snapshot, validation_evidence: input.validation_evidence, authorization: authority(plan), existing_updates: [] };
  assert.equal(verifyTicketUpdatePreconditions(args).status, 'ready');
  assert.equal(verifyTicketUpdatePreconditions({ ...args, authorization: null }).status, 'blocked');
  assert.equal(verifyTicketUpdatePreconditions({ ...args, plan: { ...plan, payload: { ...plan.payload, body: 'Changed after approval' } } }).status, 'blocked');
  assert.equal(verifyTicketUpdatePreconditions({ ...args, latest_snapshot: createTicketSnapshot(intake({ revision: 'etag-2' })).snapshot }).status, 'blocked');
  const staleEvidence = validation(); staleEvidence.current.config_fingerprint = `sha256:v1:${'e'.repeat(64)}`;
  assert.equal(verifyTicketUpdatePreconditions({ ...args, validation_evidence: staleEvidence }).status, 'blocked');
});

test('retries reuse an exact marker and payload, while manual or duplicate marker edits conflict', () => {
  const input = delivery(); const { plan } = createTicketUpdatePlan(input);
  const args = { plan, latest_snapshot: input.snapshot, validation_evidence: input.validation_evidence, authorization: authority(plan) };
  assert.equal(verifyTicketUpdatePreconditions({ ...args, existing_updates: [{ id: 'remote-1', body: plan.payload.body }] }).status, 'already-applied');
  assert.equal(verifyTicketUpdatePreconditions({ ...args, existing_updates: [{ id: 'remote-1', body: `${plan.payload.body}\nManual edit` }] }).status, 'conflict');
  assert.equal(verifyTicketUpdatePreconditions({ ...args, existing_updates: [{ id: 'remote-1', body: plan.payload.body }, { id: 'remote-2', body: plan.payload.body }] }).status, 'conflict');
});

test('readback verifies exact target/payload and receipt freshness with independent remote status', () => {
  const input = delivery(); const { plan } = createTicketUpdatePlan(input);
  const args = { plan, validation_evidence: input.validation_evidence, verified_at: now, write_result: { previous_revision: plan.source.revision, revision: 'etag-2', payload_hash: plan.payload_hash, remote_id: 'remote-1' }, readback: { identity, revision: 'etag-2', updates: [{ id: 'remote-1', body: plan.payload.body }] } };
  const result = verifyTicketUpdateReadback(args);
  assert.equal(result.verified, true);
  assert.equal(result.remote_sync_status, 'verified');
  assert.equal(result.receipt.payload_hash, plan.payload_hash);
  assert.equal(result.receipt.remote_id, 'remote-1');
  assert.equal(hash(result.files[0].bytes), result.files[0].sha256);
  assert.equal(verifyTicketUpdateReadback({ ...args, readback: { ...args.readback, updates: [] } }).verified, false);
  assert.equal(verifyTicketUpdateReadback({ ...args, readback: { ...args.readback, identity: { ...identity, id: '43' } } }).verified, false);
  const staleEvidence = validation(); staleEvidence.current.associated_HEAD_or_diff = 'diff:changed';
  const stale = verifyTicketUpdateReadback({ ...args, validation_evidence: staleEvidence });
  assert.equal(stale.verified, false);
  assert.equal(stale.implementation_status, 'FAIL');
  assert.equal(stale.remote_sync_status, 'verified');
  assert.equal(stale.receipt, null);
});

test('portable snapshot and asset bundles persist immutably in a temporary target and classify narrowly', async () => {
  const root = await mkdtemp(join(tmpdir(), 'ticket-intake-contract-'));
  try {
    const first = createTicketSnapshot(intake({ attachments: [imageAttachment()] }));
    const next = createTicketSnapshot(intake({ revision: 'etag-2', description: 'Revised requirement', attachments: [imageAttachment()] }));
    const written = new Map();
    for (const file of [...first.files, ...next.files]) {
      const classification = classifyTicketArtifactPath(file.path);
      assert.equal(classification.artifact_kind, file.artifact_kind);
      assert.equal(classification.commit_policy, 'with-change');
      const absolute = join(root, file.path);
      if (written.has(file.path)) { assert.deepEqual(written.get(file.path), file.bytes); continue; }
      await mkdir(dirname(absolute), { recursive: true });
      await writeFile(absolute, file.bytes, { flag: 'wx' });
      written.set(file.path, file.bytes);
    }
    assert.equal(written.size, 3);
    assert.equal(hash(await readFile(join(root, first.snapshot.path))), first.snapshot.content_hash);
    assert.equal(hash(await readFile(join(root, next.snapshot.path))), next.snapshot.content_hash);
    assert.deepEqual(await readFile(join(root, first.assets[0].path)), png);
    for (const path of ['.sdcorejs/tickets/random.json', `${first.snapshot.path}/../escape.json`]) assert.equal(classifyTicketArtifactPath(path).ok, false);
    for (const path of [`/${first.snapshot.path}`, first.snapshot.path.replaceAll('/', '\\')]) assert.equal(classifyTicketArtifactPath(path), null);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('remote sync requires a versioned write to the exact managed update', () => {
  const input = delivery();
  const { plan } = createTicketUpdatePlan(input);
  const update = { id: 'remote-1', body: plan.payload.body };
  const readback = { identity, revision: 'etag-2', updates: [update] };
  const proof = { previous_revision: plan.source.revision, revision: 'etag-2', payload_hash: plan.payload_hash, remote_id: update.id };
  for (const write of [null, { ...proof, remote_id: 'other' }, { ...proof, previous_revision: 'old' }, { ...proof, revision: 'next' }, { ...proof, payload_hash: 'wrong' }]) {
    const result = verifyTicketUpdateReadback({ plan, validation_evidence: input.validation_evidence, verified_at: now, readback, write_result: write });
    assert.equal(result.remote_sync_status, 'unverified');
    assert.ok(result.blockers.includes('WRITE_VERSION_UNVERIFIED'));
    assert.equal(result.receipt, null);
  }
  for (const [updates, expected] of [[[], 'unverified'], [[update, update], 'conflict'], [[{ ...update, body: update.body + ' edited' }], 'conflict']]) {
    const result = verifyTicketUpdateReadback({ plan, validation_evidence: input.validation_evidence, readback: { ...readback, updates } });
    assert.equal(result.remote_sync_status, expected);
  }
});

const richPresentation = { presentation: 1, rendering: { callouts: true, collapsible: true } };

function preflightFor(input, plan) {
  return { plan, latest_snapshot: input.snapshot, validation_evidence: input.validation_evidence, authorization: authority(plan), existing_updates: [] };
}

function changedComment(plan, body) {
  const revised = { ...structuredClone(plan), payload: { ...plan.payload, body } };
  revised.payload_hash = hash(`${stableJson(revised.payload)}\n`);
  const { plan_hash: _original, ...raw } = revised;
  revised.plan_hash = hash(`${stableJson(raw)}\n`);
  return revised;
}

test('delivery presentation preserves exact legacy bytes and snapshot-bound hashes and validates options before blocked evidence', () => {
  const input = delivery();
  const plan = createTicketUpdatePlan(input).plan;
  assert.equal(hash(plan.payload.body), '2221c3ab7fca8bb7292cc350ece0149cb16645a80c542f14ad5dc9fc7c5f0e87');
  assert.equal(plan.payload_hash, 'b9d6f099fbe19536b930098a57b3fa6a8a81119946cec349ea56a6b4dddf3b94');
  for (const options of [{ presentation: 2 }, { presentation: null }, { language: 'fr' }, { language: null },
    { presentation: 1, rendering: { callouts: 'yes' } }, { presentation: 1, rendering: { thresholds: { bogus: 2 } } }]) {
    assert.throws(() => createTicketUpdatePlan({ ...input, ...options, validation_evidence: null }), TypeError);
  }
  for (const language of ['en', 'vi']) {
    const prepared = createTicketUpdatePlan({ ...input, ...richPresentation, language });
    assert.equal(prepared.status, 'ready', JSON.stringify(prepared.blockers));
    const v1 = prepared.plan;
    assert.equal(v1.payload.body.split('\n').at(-1), v1.marker);
    assert.equal(v1.payload.body.split('sdcorejs-delivery:').length, 2);
    assert.match(v1.payload.body, /^> \[!TIP\]/u);
    assert.match(v1.payload.body, /<details>/u);
    for (const value of ['Totals are deterministic.', 'case-totals', 'run-totals', input.snapshot.path, 'PASS']) assert.ok(v1.payload.body.includes(value), value);
    assert.ok(!v1.payload.body.includes('Identical inputs return identical totals.'), 'unapproved snapshot AC is not projected');
    assert.equal(v1.evidence_hash, plan.evidence_hash);
    assert.notEqual(v1.payload_hash, plan.payload_hash);
    assert.equal(v1.payload_hash, hash(`${stableJson(v1.payload)}\n`));
    assert.deepEqual(Object.keys(v1).sort(), Object.keys(plan).sort());
    assert.equal(verifyTicketUpdatePreconditions(preflightFor(input, v1)).status, 'ready');
  }
  assert.doesNotMatch(createTicketUpdatePlan({ ...input, presentation: 1 }).plan.payload.body, /<details>|\[!TIP\]/u);
  assert.throws(() => createTicketUpdatePlan({ ...input, ...richPresentation, summary: 'A second sdcorejs-delivery:fake marker.' }), TypeError);
  input.validation_evidence.test_evidence.runs[0].failed = 1;
  assert.equal(createTicketUpdatePlan({ ...input, ...richPresentation }).plan, null);
});

test('delivery presentation derives mixed manual and automated AC rows, reasons and run IDs only from mapped proof', () => {
  const evidence = twoCriteriaValidation();
  const row = evidence.validation_map[1];
  Object.assign(row, { automation: 'manual', levels: ['uat'], command_source: 'manual', evidence_class: 'SUPPLEMENTAL_SMOKE',
    planned_command: null, owner: 'product-owner', rationale: 'An owner must inspect the actual signed statement.', acknowledgement_required: true });
  evidence.coverage_matrix = structuredClone(evidence.validation_map);
  evidence.test_evidence.acknowledgements = [{ case_id: 'case-second', acknowledged_by: row.owner, associated_HEAD_or_diff: evidence.current.associated_HEAD_or_diff }];
  const input = delivery({ ...richPresentation, validation_evidence: evidence });
  const result = createTicketUpdatePlan(input);
  assert.equal(result.status, 'ready', JSON.stringify(result.blockers));
  assert.equal(result.implementation_status, 'MANUAL');
  const body = result.plan.payload.body;
  assert.match(body, /^> \[!IMPORTANT\]/u);
  const criteria = body.split('\n').filter(line => /^\|.*AC-00[12]/u.test(line));
  assert.equal(criteria.length, 2);
  assert.match(criteria[0], /AC-002.*MANUAL/u);
  assert.match(criteria[1], /AC-001.*PASS/u);
  assert.ok(body.includes(row.rationale));
  assert.ok(body.includes('run-totals'));
  assert.ok(!body.includes('run-second'), 'the old auto run is no longer proving the manual case');
  for (const replacement of [body.replace(/ · MANUAL\*\*/u, ' · PASS**'), body.replace('run-totals', 'run-from-another-change'),
    body.replace('The second behavior is verified.', 'A different acceptance condition.')]) {
    assert.notEqual(replacement, body);
    const forged = changedComment(result.plan, replacement);
    assert.equal(verifyTicketUpdatePreconditions(preflightFor(input, forged)).status, 'blocked');
  }
  evidence.test_evidence.acknowledgements = [];
  assert.equal(createTicketUpdatePlan(input).plan, null);
});

test('delivery presentation keeps explicitly not-applicable criteria with their rationale without counting them as tested', () => {
  for (const all of [false, true]) {
    const evidence = twoCriteriaValidation();
    const rationale = 'This report exists only on the other platform.';
    for (const row of evidence.validation_map.slice(all ? 0 : 1)) {
      Object.assign(row, { automation: 'not-applicable', status: 'not-applicable', case_ids: [], levels: [], planned_command: null, rationale });
    }
    evidence.coverage_matrix = structuredClone(evidence.validation_map);
    evidence.test_evidence.cases.splice(all ? 0 : 1);
    evidence.test_evidence.runs.splice(all ? 0 : 1);
    const result = createTicketUpdatePlan(delivery({ ...richPresentation, validation_evidence: evidence }));
    assert.equal(result.status, 'ready', JSON.stringify(result.blockers));
    const body = result.plan.payload.body;
    assert.ok(body.split('\n').some(line => line.includes('AC-002') && line.includes('not-applicable') && line.includes(rationale)));
    assert.doesNotMatch(body, /^\|.*AC-002.*PASS|0\/0/mu);
    if (all) {
      assert.match(body, /no applicable acceptance criteria/iu);
      assert.doesNotMatch(body, /^\|.*AC-001.*PASS/mu);
    }
  }
});

function visualDelivery() {
  const evidence = validation();
  setFullE2E(evidence, 0, ['browser-e2e']);
  const review = recordEditorReview(evidence, '/editor?member=private-route#private-fragment');
  review.critique = 'Private reviewer commentary.';
  review.remaining_differences = ['The toolbar gap is two pixels wider.'];
  const other = { ...structuredClone(review), associated_HEAD_or_diff: 'older-head', remaining_differences: ['Unreviewed old claim.'] };
  evidence.test_evidence.ui_self_review.unshift(other);
  evidence.current.ui_self_review.source_checks = ['css-scope'];
  evidence.test_evidence.ui_self_review.push({ kind: 'source-review', check_id: 'css-scope', source_ref: 'src/editor.css',
    associated_HEAD_or_diff: review.associated_HEAD_or_diff, config_fingerprint: review.config_fingerprint, environment_fingerprint: review.environment_fingerprint,
    evidence_ref: 'artifact://editor/source-audit', outcome: 'pass', redactions_applied: true, critique: 'Private stylesheet rationale.',
    remaining_differences: ['Unapproved source-review field.'] });
  return { review, evidence, input: delivery({ ...richPresentation, e2e_policy: { behavior: 'ui' }, validation_evidence: evidence }) };
}

test('delivery presentation renders only explicit public differences from matching current running captures and rejects forged or missing evidence rows', () => {
  for (const language of ['en', 'vi']) {
    const { review, evidence, input } = visualDelivery();
    const { status, plan, blockers } = createTicketUpdatePlan({ ...input, language });
    assert.equal(status, 'ready', JSON.stringify(blockers));
    const comment = plan.payload.body;
    const difference = review.remaining_differences[0];
    for (const publicPart of [difference, 'Editor', '/editor', 'controls', '470', 'css-scope', 'artifact://editor/source-audit']) assert.ok(comment.includes(publicPart), publicPart);
    assert.doesNotMatch(comment, /Private reviewer|Private stylesheet|Unapproved source|Unreviewed old|private-route|private-fragment/u);
    assert.ok(comment.indexOf('[!WARNING]') < comment.indexOf(input.summary));
    const verify = body => {
      const changed = changedComment(plan, body);
      return verifyTicketUpdatePreconditions(preflightFor(input, changed));
    };
    const screenLine = comment.split('\n').find(line => line.startsWith('|') && line.includes('artifact://editor/controls'));
    const sourceLine = comment.split('\n').find(line => line.startsWith('|') && line.includes('artifact://editor/source-audit'));
    assert.ok(screenLine && sourceLine);
    for (const forged of [screenLine.replace('470', '471'), screenLine.replace('PASS', 'FAIL'),
      screenLine.replace('artifact://editor/controls', 'artifact://editor/other'), sourceLine]) {
      const replacement = comment.replace(screenLine, () => forged);
      assert.ok(verify(replacement).blockers.includes('UI_EVIDENCE_PAYLOAD_MISMATCH'), forged);
    }
    const hidden = comment.replace(screenLine, '').replace(input.summary, () => `${input.summary}\n\n\`\`\`markdown\n${screenLine}\n\`\`\``);
    assert.ok(verify(hidden).blockers.includes('UI_EVIDENCE_PAYLOAD_MISMATCH'));
    const swapped = comment.replace(screenLine, '@@screen@@').replace(sourceLine, () => screenLine).replace('@@screen@@', () => sourceLine);
    assert.ok(verify(swapped).blockers.includes('UI_EVIDENCE_PAYLOAD_MISMATCH'));
    assert.equal(verify(comment.replace(input.summary, () => input.summary + '\n\n<!-- sdcorejs-delivery:extra -->')).status, 'blocked');
    for (const replacement of ['', 'The toolbar exactly matches.']) assert.ok(verify(comment.replace(difference, replacement)).blockers.includes('UI_EVIDENCE_PAYLOAD_MISMATCH'));
    review.remaining_differences = ['A new measured difference.'];
    const stale = verifyTicketUpdatePreconditions(preflightFor(input, plan));
    assert.ok(stale.blockers.includes('UI_EVIDENCE_PAYLOAD_MISMATCH') && stale.blockers.includes('EVIDENCE_CHANGED'));
    delete review.remaining_differences;
    const clean = createTicketUpdatePlan(input);
    assert.equal(clean.status, 'ready');
    assert.doesNotMatch(clean.plan.payload.body, /!WARNING|Unreviewed old|Unapproved source/u);
    review.remaining_differences = ['<!-- sdcorejs-delivery:rogue -->'];
    assert.equal(createTicketUpdatePlan(input).plan, null);
    delete review.remaining_differences;
    evidence.current.ui_captures[0].observations[0].observed = false;
    review.observations[0].observed = false;
    assert.ok(verifyTicketUpdatePreconditions(preflightFor(input, plan)).blockers.includes('UI_EVIDENCE_PAYLOAD_MISMATCH'));
    evidence.current.ui_captures[0].observations[0].observed = true;
    review.observations[0].observed = true;
    const fake = '<a href="https://outside.example.com/">external</a>';
    const relabel = value => { value.screen = fake; };
    [review, evidence.current.ui_self_review.targets[0], evidence.current.ui_captures[0]].forEach(relabel);
    assert.equal(createTicketUpdatePlan(input).plan, null);
  }
});

test('delivery presentation ties each remaining difference to its verified screen, including a shared observation', () => {
  const { review, input, evidence } = visualDelivery();
  const firstOnly = 'The toolbar gap is two pixels wider.';
  const shared = 'The separator is lighter.';
  const secondOnly = 'The preview title wraps one word earlier.';
  review.remaining_differences = [firstOnly, shared];
  const target = { ...structuredClone(evidence.current.ui_self_review.targets[0]), id: 'preview', screen: 'Preview', route: '/preview', state: 'published' };
  evidence.current.ui_self_review.targets.push(target);
  const surface = { target_id: target.id, screen: target.screen, route: target.route, state: target.state, evidence_ref: 'artifact://editor/preview' };
  const capture = bindUiCapture({ ...evidence.current.ui_captures[0], ...surface }, review.observations);
  evidence.current.ui_captures.push(capture);
  const second = { ...structuredClone(review), ...surface, evidence_hash: capture.evidence_hash, remaining_differences: [shared, secondOnly] };
  evidence.test_evidence.ui_self_review.push(second);
  const { plan, blockers } = createTicketUpdatePlan(input);
  assert.ok(plan, JSON.stringify(blockers));
  const body = plan.payload.body;
  const screenLine = ref => body.split('\n').find(line => line.startsWith('|') && line.includes(ref));
  const editor = screenLine('artifact://editor/controls'), preview = screenLine('artifact://editor/preview');
  assert.match(editor, /PASS.*#1, #2/u);
  assert.match(preview, /PASS.*#2, #3/u);
  for (const [index, value] of [firstOnly, shared, secondOnly].entries()) assert.ok(body.includes((index + 1) + '. ' + value));
  const swapped = body.replace(editor, () => editor.replace('#1, #2', '#2, #3')).replace(preview, () => preview.replace('#2, #3', '#1, #2'));
  assert.ok(verifyTicketUpdatePreconditions(preflightFor(input, changedComment(plan, swapped))).blockers.includes('UI_EVIDENCE_PAYLOAD_MISMATCH'));
  review.remaining_differences = [firstOnly, shared, secondOnly];
  second.remaining_differences = [secondOnly];
  assert.ok(verifyTicketUpdatePreconditions(preflightFor(input, plan)).blockers.includes('UI_EVIDENCE_PAYLOAD_MISMATCH'), 'same ordered warning with stale screen associations');
});

test('delivery presentation preserves redaction through native plan and read-back without turning its sentinel into Markdown links', () => {
  const value = 'fixture-only-credential';
  for (const [summary, visible] of [
    ['token=' + value, 'token=[REDACTED]'],
    ['[REDACTED](appendix.md)', String.raw`[REDACTED]\(appendix.md)`],
    ['![REDACTED](notes.md)', String.raw`\![REDACTED]\(notes.md)`],
    ['[REDACTED]: appendix.md', String.raw`[REDACTED]\: appendix.md`],
  ]) {
    const input = delivery({ ...richPresentation, summary });
    const { plan } = createTicketUpdatePlan(input);
    assert.ok(plan.payload.body.split('\n\n').includes(visible), summary);
    assert.ok(!plan.payload.body.includes(value));
    const preflight = verifyTicketUpdatePreconditions(preflightFor(input, plan));
    assert.equal(preflight.status, 'ready', JSON.stringify(preflight.blockers));
    const read = verifyTicketUpdateReadback({ plan, validation_evidence: input.validation_evidence, verified_at: now,
      write_result: { previous_revision: plan.source.revision, revision: 'etag-2', payload_hash: preflight.payload_hash, remote_id: 'remote-1' },
      readback: { identity, revision: 'etag-2', updates: [{ id: 'remote-1', body: preflight.payload.body }] } });
    assert.equal(read.verified, true, JSON.stringify(read.blockers));
    assert.equal(read.receipt.plan.payload.body, plan.payload.body);
  }
});

function scopedReport(purpose, overrides = {}) {
  return delivery({ presentation: 2, purpose, language: 'en',
    link_policy: { origins: ['https://qa.example.com', 'https://ci.example.com'], route_query: ['tab'] },
    report: { environment: 'QC', date: '2026-12-09', changes: ['Totals show the same value on reload.', 'The summary uses the rounded total.'],
      route: 'https://qa.example.com/orders?tab=open', checks: [{ id: 'AC-001', steps: 'Reload the order.',
        observed: 'The same rounded total is displayed.', test_data: 'Synthetic order 17' }], limitations: [] },
    ...overrides });
}

function receiptInput(input, plan) {
  return { plan, source_snapshot: input.snapshot, link_policy: input.link_policy,
    validation_evidence: input.validation_evidence, verified_at: now,
    write_result: { previous_revision: plan.source.revision, revision: 'etag-2', payload_hash: plan.payload_hash, remote_id: 'remote-1' },
    readback: { identity, revision: 'etag-2', updates: [{ id: 'remote-1', body: plan.payload.body }] } };
}

test('public QC rejects current provider credentials across text, decoded route queries and CI paths before or after frozen approval', () => {
  const examples = [['sk', 'proj', 'A'.repeat(38)].join('-'), ['github', 'pat', 'B'.repeat(40)].join('_')];
  for (const sample of examples) {
    const encoded = sample.replace(/[a-z]/u, ch => '%' + ch.charCodeAt(0).toString(16));
    for (const mutate of [
      input => { input.report.changes[0] = 'Public observation ' + sample; },
      input => { input.report.route = 'https://qa.example.com/orders?tab=' + encoded; },
      input => { input.report.build = { deploy_job: 'https://ci.example.com/logs/' + encoded }; },
    ]) {
      const input = scopedReport('qc-handoff');
      mutate(input);
      const result = createTicketUpdatePlan(input);
      assert.equal(result.status, 'blocked');
      assert.equal(result.plan, null);
      assert.equal(JSON.stringify(result.blockers).includes(sample), false);
    }
    const input = scopedReport('qc-handoff');
    const safe = 'synthetic-public-observation';
    input.report.changes[0] = safe;
    const prepared = createTicketUpdatePlan(input);
    assert.equal(prepared.status, 'ready');
    const unsafe = structuredClone(prepared.plan);
    unsafe.presentation.report.changes[0] = sample;
    unsafe.presentation.input.changes[0] = sample;
    const plan = changedComment(unsafe, unsafe.payload.body.replace(safe, sample));
    assert.equal(verifyTicketUpdatePreconditions({ ...preflightFor(input, plan), source_snapshot: input.snapshot, link_policy: input.link_policy }).status, 'blocked');
    assert.equal(verifyTicketUpdateReadback(receiptInput(input, plan)).receipt, null);
    const file = storedBody(plan, 'delivery');
    assert.throws(() => ticketContracts.readTicketDelivery(file.bytes, file.path), error => error instanceof TypeError && !error.message.includes(sample));
  }
});

test('current QC proof shows the layers reached by executed cases under an AC with an unrun API case', () => {
  const evidence = validation();
  const api = { ...structuredClone(evidence.validation_map[0]), case_ids: ['case-missing-api'],
    levels: ['api-e2e'], evidence_class: 'FULL_E2E', planned_command: 'node --test api.test.mjs' };
  evidence.validation_map.push(api);
  evidence.coverage_matrix = structuredClone(evidence.validation_map);
  const input = scopedReport('qc-handoff', { validation_evidence: evidence });
  const prepared = createTicketUpdatePlan(input);
  assert.equal(prepared.status, 'ready');
  const criterion = prepared.plan.presentation.report.criteria.find(row => row.id === 'AC-001');
  assert.equal(criterion.result, 'pending');
  assert.deepEqual(criterion.levels, ['unit']);
  assert.deepEqual(criterion.classes, ['UNIT']);
  assert.match(criterion.reason, /case-missing-api/u);
  assert.doesNotMatch(prepared.plan.payload.body, /api-e2e/u);
  assert.equal(verifyTicketUpdateReadback(receiptInput(input, prepared.plan)).receipt.acceptance_status, 'pending');

  // An approved row with multiple layers has no per-case mapping to identify the unrun layer.
  evidence.validation_map = [{ ...evidence.validation_map[0], levels: ['unit', 'integration'],
    case_ids: ['case-totals', 'case-second-level'] }];
  evidence.coverage_matrix = structuredClone(evidence.validation_map);
  const ambiguous = createTicketUpdatePlan(input);
  assert.deepEqual(ambiguous.plan.presentation.report.criteria[0].levels, []);
  assert.deepEqual(ambiguous.plan.presentation.report.criteria[0].classes, ['UNIT']);
});

test('an explicit all-skipped run cannot verify an AC or a rehashed scoped delivery receipt', () => {
  const input = scopedReport('final-acceptance');
  const plan = createTicketUpdatePlan(input).plan;
  const evidence = structuredClone(input.validation_evidence);
  Object.assign(evidence.test_evidence.runs[0], { passed: 0, failed: 0, skipped: 1 });
  // An older v2 producer could create these exact bytes for the contradictory packet.
  const digest = value => hash(stableJson(value) + '\n');
  const legacy = { ...plan, evidence_hash: digest(evidence) };
  const { plan_hash: previous, ...body } = legacy;
  legacy.plan_hash = digest(body);
  const challenged = { ...input, validation_evidence: evidence };
  const pre = verifyTicketUpdatePreconditions({ ...preflightFor(challenged, legacy),
    source_snapshot: input.snapshot, link_policy: input.link_policy });
  assert.ok(pre.blockers.includes('RUN_CASE_COUNT_MISMATCH'));
  const post = verifyTicketUpdateReadback(receiptInput(challenged, legacy));
  assert.equal(post.receipt, null);
  assert.ok(post.blockers.includes('RUN_CASE_COUNT_MISMATCH'));
  for (const purpose of ['final-acceptance', 'qc-handoff']) {
    assert.ok(createTicketUpdatePlan({ ...challenged, purpose }).blockers.includes('RUN_CASE_COUNT_MISMATCH'));
  }
  evidence.test_evidence.runs[0].passed = null;
  assert.equal(createTicketUpdatePlan(challenged).status, 'ready');
});

test('v2 compares observed run totals to distinct mapped test references sharing that run', () => {
  const evidence = twoCriteriaValidation();
  const input = scopedReport('final-acceptance', { validation_evidence: evidence });
  input.report.checks.push({ id: 'AC-002', steps: 'Submit the second total.', observed: 'The rounded value matched.' });
  evidence.test_evidence.runs.pop();
  const [first, second] = evidence.test_evidence.cases;
  second.evidence_run_id = first.evidence_run_id;
  assert.equal(second.test_ref, first.test_ref);
  const once = createTicketUpdatePlan(input);
  assert.equal(once.status, 'ready', 'one recorded test can cover two approved criteria');
  assert.equal(verifyTicketUpdateReadback(receiptInput(input, once.plan)).receipt.acceptance_status, 'verified');

  second.test_ref = 'totals.test.mjs#second-rule';
  assert.ok(createTicketUpdatePlan(input).blockers.includes('RUN_CASE_COUNT_MISMATCH'));
  const run = evidence.test_evidence.runs[0];
  run.passed = 2;
  assert.equal(createTicketUpdatePlan(input).status, 'ready');
  run.passed = 5;
  assert.equal(createTicketUpdatePlan(input).status, 'ready', 'unmapped suite results may also exist');
  input.purpose = 'qc-handoff';
  first.result = 'fail'; second.result = 'fail';
  evidence.test_evidence.status.result = 'fail';
  Object.assign(run, { passed: 0, failed: 1, exit_code: 1 });
  assert.ok(createTicketUpdatePlan(input).blockers.includes('RUN_CASE_COUNT_MISMATCH'));
  run.failed = 2;
  assert.equal(createTicketUpdatePlan(input).implementation_status, 'QC_PENDING');
});

test('the same full delivery pipeline reads legacy plan and receipt bytes without upgrading their hashes', () => {
  for (const [options, planHash, receiptHash] of [
    [{}, '43349e2cdf36ec4e4cbef88eeccba13193e34c5a219c877056ec7e5d38f8657e', '3e793f898f856c92793e7c439efc6d35be0cba296c6af3ef126cd817d4c3beca'],
    [{ presentation: 1 }, '9f042d355d719505b5c6e0c6d57f7c15ec99215c46446ad70a509c997b77aec6', 'e61a0ae2494880df057997c46fcd9a0c43aec21fbc06f3ac30b15d006f9e55a7'],
  ]) {
    const input = delivery(options);
    const [file] = createTicketUpdatePlan(input).files;
    assert.equal(file.sha256, planHash);
    const plan = ticketContracts.readTicketDelivery(file.bytes, file.path);
    assert.equal(verifyTicketUpdatePreconditions(preflightFor(input, plan)).status, 'ready');
    const [receipt] = verifyTicketUpdateReadback(receiptInput(input, plan)).files;
    assert.equal(receipt.sha256, receiptHash);
    assert.equal(ticketContracts.readTicketDelivery(receipt.bytes, receipt.path).schema_version, 1);
  }
});

test('a QC-only UI delivery writes and reads back without claiming final acceptance from a unit run', () => {
  const input = scopedReport('qc-handoff', { e2e_policy: { behavior: 'ui' } });
  const created = createTicketUpdatePlan(input);
  assert.equal(created.status, 'ready', JSON.stringify(created.blockers));
  assert.equal(created.implementation_status, 'QC_PENDING');
  const [file] = created.files;
  const plan = ticketContracts.readTicketDelivery(file.bytes, file.path);
  assert.equal(plan.schema_version, 2);
  assert.equal(plan.purpose, 'qc-handoff');
  assert.equal(plan.acceptance_status, 'pending');
  assert.ok(plan.payload.body.includes(input.report.route));
  const pre = { ...preflightFor(input, plan), source_snapshot: input.snapshot, link_policy: input.link_policy };
  assert.equal(verifyTicketUpdatePreconditions(pre).status, 'ready');
  assert.equal(verifyTicketUpdatePreconditions({ ...pre, existing_updates: [{ id: '1', body: plan.payload.body }] }).status, 'already-applied');
  const result = verifyTicketUpdateReadback(receiptInput(input, plan));
  assert.equal(result.remote_sync_status, 'verified');
  assert.equal(result.acceptance_status, 'pending');
  const [receipt] = result.files;
  const stored = ticketContracts.readTicketDelivery(receipt.bytes, receipt.path);
  assert.equal(stored.implementation_status, 'QC_PENDING');
  assert.equal(stored.acceptance_status, 'pending');
  const forged = JSON.parse(receipt.bytes); forged.acceptance_status = 'verified';
  const modified = storedBody(forged, 'delivery');
  assert.throws(() => ticketContracts.readTicketDelivery(modified.bytes, modified.path), TypeError);
  assert.equal(createTicketUpdatePlan({ ...input, purpose: 'final-acceptance' }).status, 'blocked');
});

test('the offline reader binds both visible delivery markers to the actual ticket identity after rehashing', async () => {
  const { renderDeliveryReportV2 } = await import('../../_refs/product/delivery-report-v2.mjs');
  const input = scopedReport('qc-handoff');
  const created = createTicketUpdatePlan(input);
  const [file] = created.files;
  const actual = ticketContracts.readTicketDelivery(file.bytes, file.path);
  assert.equal(actual.presentation.report.ticket_id, actual.identity.id);
  const changed = structuredClone(created.plan);
  changed.presentation.report.ticket_id = 'ANOTHER-42';
  const body = renderDeliveryReportV2({ marker: changed.marker, purpose: changed.purpose,
    report: changed.presentation.report, link_policy: input.link_policy });
  const forged = storedBody(changedComment(changed, body), 'delivery');
  assert.throws(() => ticketContracts.readTicketDelivery(forged.bytes, forged.path), TypeError);
});

test('final delivery binds the exact preview, independent route policy, current source, and per-criterion proof through readback', () => {
  const input = scopedReport('final-acceptance');
  const created = createTicketUpdatePlan(input);
  assert.equal(created.status, 'ready', JSON.stringify(created.blockers));
  const plan = created.plan;
  assert.equal(plan.implementation_status, 'PASS');
  const pre = { ...preflightFor(input, plan), link_policy: input.link_policy, source_snapshot: input.snapshot };
  const post = receiptInput(input, plan);
  assert.equal(verifyTicketUpdateReadback(post).receipt.acceptance_status, 'verified');
  const differentPolicy = { ...input.link_policy, route_query: ['tab', 'unapproved'] };
  for (const changes of [
    { link_policy: undefined }, { link_policy: differentPolicy },
    { source_snapshot: createTicketSnapshot(intake({ revision: 'another-revision' })).snapshot },
    { validation_evidence: { ...input.validation_evidence, current: { ...input.validation_evidence.current, associated_HEAD_or_diff: 'other' } } },
  ]) {
    assert.equal(verifyTicketUpdatePreconditions({ ...pre, ...changes }).status, 'blocked');
    assert.equal(verifyTicketUpdateReadback({ ...post, ...changes }).receipt, null);
  }
  const snapshotInput = intake();
  snapshotInput.requirements[0].proposed_acceptance_criteria[0].statement = 'QA changed its proposed criterion.';
  const changedProposals = createTicketSnapshot(snapshotInput).snapshot;
  assert.equal(changedProposals.source_hash, input.snapshot.source_hash);
  assert.notEqual(changedProposals.content_hash, input.snapshot.content_hash);
  assert.equal(createTicketUpdatePlan({ ...input, latest_snapshot: changedProposals }).status, 'blocked');
  assert.equal(verifyTicketUpdatePreconditions({ ...pre, latest_snapshot: changedProposals }).status, 'blocked');
  const changed = changedComment(plan, plan.payload.body.replace('rounded total', 'false total'));
  assert.equal(verifyTicketUpdatePreconditions({ ...pre, plan: changed, authorization: authority(changed) }).status, 'blocked');
  assert.equal(verifyTicketUpdateReadback({ ...post, readback: { ...post.readback, revision: 'different' } }).receipt, null);
  const bad = { ...plan, unknown: true }; const { plan_hash, ...body } = bad; bad.plan_hash = hash(stableJson(body) + '\n');
  const stored = storedBody(bad, 'delivery');
  assert.throws(() => ticketContracts.readTicketDelivery(stored.bytes, stored.path), TypeError);
});


test('installed Product readers open old and scoped plan and receipt bytes from a Node CLI consumer', () => {
  const documents = [];
  for (const input of [delivery(), scopedReport('qc-handoff', { e2e_policy: { behavior: 'ui' } })]) {
    const created = createTicketUpdatePlan(input);
    const observed = verifyTicketUpdateReadback(receiptInput(input, created.plan));
    for (const file of [...created.files, ...observed.files]) documents.push({ path: file.path, text: file.bytes.toString('utf8') });
  }
  const script = `
    import { readFileSync } from 'node:fs';
    const { readTicketDelivery } = await import(process.argv[1]);
    const result = JSON.parse(readFileSync(0, 'utf8')).map(({text, path}) => {
      const d = readTicketDelivery(Buffer.from(text), path);
      return [d.schema_version, d.record_type, d.implementation_status, d.acceptance_status ?? null];
    });
    process.stdout.write(JSON.stringify(result));
  `;
  for (const module of ['plugin/_refs/product/ticket-intake.mjs', 'codex/skills/_refs/product/ticket-intake.mjs']) {
    const uri = new URL('../../' + module, import.meta.url).href;
    const stdout = execFileSync(process.execPath, ['--input-type=module', '-e', script, uri], { input: JSON.stringify(documents), encoding: 'utf8' });
    assert.deepEqual(JSON.parse(stdout), [
      [1, 'plan', 'PASS', null], [1, 'receipt', 'PASS', null],
      [2, 'plan', 'QC_PENDING', 'pending'], [2, 'receipt', 'QC_PENDING', 'pending'],
    ], module);
  }
});

test('QC can hand off a genuinely failed or untested mapped case and must reject stale or contradictory evidence', () => {
  for (const outcome of ['failed', 'missing']) {
    const evidence = twoCriteriaValidation({ separateCommands: true });
    if (outcome === 'failed') {
      evidence.test_evidence.status.result = 'fail';
      evidence.test_evidence.cases[1].result = 'fail';
      Object.assign(evidence.test_evidence.runs[1], { failed: 1, passed: 0, exit_code: 1 });
    } else {
      evidence.test_evidence.runs.pop();
      evidence.test_evidence.cases.pop();
    }
    const input = scopedReport('qc-handoff', { validation_evidence: evidence });
    input.report.checks.push({ id: 'AC-002', steps: 'Check the second total.' });
    const created = createTicketUpdatePlan(input);
    assert.equal(created.status, 'ready', JSON.stringify(created.blockers));
    const plan = created.plan;
    assert.equal(plan.implementation_status, 'QC_PENDING');
    const first = plan.presentation.report.criteria.find(row => row.id === 'AC-001');
    const second = plan.presentation.report.criteria.find(row => row.id === 'AC-002');
    assert.equal(first.result, 'passed');
    assert.equal(second.result, 'pending');
    assert.match(plan.payload.body, outcome === 'failed' ? /failed/iu : /missing|not.*run|no current/iu);
    const received = verifyTicketUpdateReadback(receiptInput(input, plan));
    assert.equal(received.receipt.acceptance_status, 'pending');
    assert.equal(createTicketUpdatePlan({ ...input, purpose: 'final-acceptance' }).status, 'blocked');
    const invalid = structuredClone(evidence);
    invalid.test_evidence.runs[0].config_fingerprint = 'sha256:v1:' + 'e'.repeat(64);
    assert.equal(createTicketUpdatePlan({ ...input, validation_evidence: invalid }).status, 'blocked');
    assert.equal(verifyTicketUpdateReadback({ ...receiptInput(input, plan), validation_evidence: invalid }).receipt, null);
    if (outcome === 'missing') {
      const contradictory = structuredClone(evidence);
      contradictory.test_evidence.runs = [];
      contradictory.test_evidence.cases = [];
      assert.equal(createTicketUpdatePlan({ ...input, validation_evidence: contradictory }).status, 'blocked');
    }
  }
});

test('a scoped delivery binds the exact prerequisite observation at both write and readback while preserving legacy hashes', () => {
  const input = scopedReport('qc-handoff');
  const { current } = input.validation_evidence;
  const observed = { owner_repository_id: input.snapshot.owner_repository_id, change_ref: input.snapshot.change_ref,
    source_revision: input.snapshot.revision, associated_HEAD_or_diff: current.associated_HEAD_or_diff,
    config_fingerprint: current.config_fingerprint, environment_fingerprint: current.environment_fingerprint,
    observed_at: '2026-12-09T08:00:00.000Z', environment: 'QC', rows: [{ type: 'permission',
      content: 'Grant the sample role before approving an order.', env: 'QC', owner: 'Identity team',
      status: 'ready', blocks_test: true, ac_refs: ['AC-001'] }] };
  const without = createTicketUpdatePlan(input).plan;
  const withObservation = { ...input.validation_evidence, test_prerequisites: observed };
  const plan = createTicketUpdatePlan({ ...input, validation_evidence: withObservation }).plan;
  assert.ok(plan);
  assert.notEqual(plan.evidence_hash, without.evidence_hash);
  const sources = { link_policy: input.link_policy, source_snapshot: input.snapshot };
  const pre = { ...preflightFor(input, plan), ...sources, validation_evidence: withObservation };
  const post = { ...receiptInput(input, plan), validation_evidence: withObservation };
  assert.equal(verifyTicketUpdatePreconditions(pre).status, 'ready');
  assert.equal(verifyTicketUpdateReadback(post).remote_sync_status, 'verified');
  for (const mutation of [
    c => { c.test_prerequisites.observed_at = '2026-12-09T08:01:00.000Z'; },
    c => { c.test_prerequisites.rows[0].status = 'pending'; },
    c => { c.test_prerequisites.rows = []; },
    c => { delete c.test_prerequisites; },
  ]) {
    const changed = structuredClone(withObservation); mutation(changed);
    assert.equal(verifyTicketUpdatePreconditions({ ...pre, validation_evidence: changed }).status, 'blocked');
    assert.equal(verifyTicketUpdateReadback({ ...post, validation_evidence: changed }).receipt, null);
  }
  const empty = { ...input.validation_evidence, test_prerequisites: { ...observed, rows: [] } };
  assert.notEqual(createTicketUpdatePlan({ ...input, validation_evidence: empty }).plan.evidence_hash, without.evidence_hash);
  const original = delivery();
  const legacy = createTicketUpdatePlan(original).plan;
  assert.equal(createTicketUpdatePlan({ ...original, validation_evidence: withObservation }).plan.plan_hash, legacy.plan_hash);
});

test('placeholder permission owners cannot produce final acceptance, and QC readback preserves independent results', () => {
  const input = scopedReport('final-acceptance', { validation_evidence: twoCriteriaValidation() });
  input.report.checks.push({ id: 'AC-002', steps: 'Open the second total.', observed: 'The verified amount matches.' });
  const { current } = input.validation_evidence;
  const observed = { owner_repository_id: input.snapshot.owner_repository_id, change_ref: input.snapshot.change_ref,
    source_revision: input.snapshot.revision, associated_HEAD_or_diff: current.associated_HEAD_or_diff,
    config_fingerprint: current.config_fingerprint, environment_fingerprint: current.environment_fingerprint,
    observed_at: '2026-12-09T08:00:00.000Z', environment: 'QC', rows: [{ type: 'permission',
      content: 'Grant the sample read role.', env: 'QC', owner: 'Identity team', status: 'ready',
      blocks_test: true, ac_refs: ['AC-001'] }] };
  input.validation_evidence.test_prerequisites = observed;
  const verified = createTicketUpdatePlan(input).plan;
  assert.ok(verified);
  const pre = request => ({ ...preflightFor(request, verified), source_snapshot: input.snapshot, link_policy: input.link_policy });
  assert.equal(verifyTicketUpdatePreconditions(pre(input)).status, 'ready');
  assert.equal(verifyTicketUpdateReadback(receiptInput(input, verified)).acceptance_status, 'verified');
  for (const owner of ['[cần xác nhận]', 'Unassigned']) {
    const changed = structuredClone(input);
    changed.validation_evidence.test_prerequisites.rows[0].owner = owner;
    const rejected = createTicketUpdatePlan(changed);
    assert.equal(rejected.status, 'blocked', owner);
    assert.equal(rejected.plan, null);
    assert.equal(verifyTicketUpdatePreconditions(pre(changed)).status, 'blocked');
    assert.equal(verifyTicketUpdateReadback(receiptInput(changed, verified)).receipt, null);
    const qc = createTicketUpdatePlan({ ...changed, purpose: 'qc-handoff' }).plan;
    assert.ok(qc);
    assert.deepEqual(qc.presentation.report.criteria.map(row => row.result), ['pending', 'passed']);
    assert.equal(qc.presentation.report.test_prerequisites.rows[0].status, 'unknown');
    const read = verifyTicketUpdateReadback(receiptInput(changed, qc));
    assert.equal(read.verified, true);
    assert.equal(read.acceptance_status, 'pending');
  }
});

function evidenceTracker() {
  const target = ticketIdentity(identity).hash;
  const revision = 'ab'.repeat(20);
  const another = Buffer.concat([png, Buffer.from('two')]);
  const files = new Map([[hash(png), png], [hash(another), another]]);
  const evidence = { revision, identity_hash: target, environment: 'Local browser fixture', verification: 'partial',
    items: [{ kind: 'test', digest: hash('ok'), summary: 'health · exit 0' },
      ...Array.from(files.keys(), (digest, i) => ({ kind: 'image', digest, summary: 'Orders · empty ' + i }))],
    gaps: ['Order detail unavailable'] };
  const request = { identity, completion: { status: 'complete', ticket_evidence: evidence } };
  const remote = { identity, revision: 'v1', comments: [], attachments: [], complete: true };
  const writes = [];
  function add(kind, row) {
    assert.deepEqual(row.identity, identity);
    assert.equal(row.expected_revision, remote.revision);
    assert.equal('status' in row || 'description' in row || 'parent' in row, false);
    writes.push(kind);
    remote[kind].push({ ...row, id: 'result-' + writes.length });
    remote.revision = 'v' + (writes.length + 1);
  }
  const authorization = { source: 'explicit-user', identity_hash: target, revision, can_publish_evidence: true };
  const host = {
    authorization,
    current: () => revision, read: async () => structuredClone(remote),
    resolveFile: digest => ({ bytes: files.get(digest), redacted: true }),
    attach: row => add('attachments', row), comment: row => add('comments', row),
  };
  return { host, request, remote, evidence, writes };
}

test('evidence delivery re-reads interrupted uploads and resumes only missing files', async () => {
  const { deliverTicketEvidence } = await import('../../_refs/product/ticket-evidence.mjs');
  const { host, request, remote, writes } = evidenceTracker();
  const attach = host.attach;
  host.attach = row => {
    if (remote.attachments.length === 1) throw Error('interrupted');
    attach(row);
    throw Error('lost receipt');
  };
  const pending = await deliverTicketEvidence(request, host);
  assert.equal(pending.remote_sync_status, 'pending');
  assert.equal(remote.attachments.length, 1);
  host.attach = attach;
  for (let i = 0; i < 2; i++) {
    const done = await deliverTicketEvidence(request, host);
    assert.equal(done.remote_sync_status, 'confirmed');
    assert.equal(done.verification, 'partial');
    assert.equal(done.implementation_status, 'complete');
    assert.equal(done.receipt.length, 3);
  }
  assert.equal(remote.comments.length, 1);
  assert.equal(remote.attachments.length, 2);
  assert.equal(writes.length, 3);
  assert.match(remote.comments[0].body, /Local browser fixture[\s\S]*health[\s\S]*Orders[\s\S]*Order detail unavailable/);
});

test('comment-only evidence is additive and safe even when the connector loses its reply', async () => {
  const { deliverTicketEvidence } = await import('../../_refs/product/ticket-evidence.mjs');
  const { host, request, remote, evidence, writes } = evidenceTracker();
  delete host.attach;
  evidence.items[0].url = credentialedFixtureUrl('https://tracker.example.com/example');
  const comment = host.comment;
  host.comment = row => { comment(row); throw Error('lost reply'); };
  assert.equal((await deliverTicketEvidence(request, host)).remote_sync_status, 'confirmed');
  assert.doesNotMatch(remote.comments[0].body, /https?:|private-value/);
  remote.comments[0].body = 'edited by another person';
  assert.equal((await deliverTicketEvidence(request, host)).remote_sync_status, 'pending');
  assert.equal(writes.length, 1);
});

test('only a current trusted target can receive safe evidence and only verified bytes may leave', async () => {
  const { deliverTicketEvidence } = await import('../../_refs/product/ticket-evidence.mjs');
  for (const alter of [
    f => { delete f.host.authorization; }, f => { f.host.authorization.source = 'ticket'; },
    f => { f.request.identity = undefined; }, f => { f.host.current = () => 'stale'; },
    f => { f.remote.identity = { ...identity, id: '421' }; }, f => { f.remote.complete = false; },
    f => { f.evidence.gaps = [credentialedFixtureUrl('https://tracker.example.com/example')]; }, f => { f.evidence.items[0].summary = '/personal/path'; },
    f => { f.evidence.items = []; }, f => { f.evidence.identity_hash = hash('other'); },
    f => { f.host.attach = f.host.comment = undefined; },
  ]) {
    const f = evidenceTracker();
    alter(f);
    const result = await deliverTicketEvidence(f.request, f.host);
    assert.equal(result.remote_sync_status, 'draft');
    assert.ok(result.blockers.length);
    assert.doesNotMatch(JSON.stringify(result), /personal|private-value/);
    assert.deepEqual(f.writes, []);
  }
  const f = evidenceTracker();
  f.host.resolveFile = () => ({ redacted: true, bytes: Buffer.from('wrong') });
  const result = await deliverTicketEvidence(f.request, f.host);
  assert.equal(result.remote_sync_status, 'pending');
  assert.deepEqual(f.writes, ['comments']);
});

test('no readback or changed code never yields a confirmed receipt', async () => {
  const { deliverTicketEvidence } = await import('../../_refs/product/ticket-evidence.mjs');
  for (const fail of ['read', 'scope']) {
    const { host, request, writes, remote } = evidenceTracker();
    const read = host.read;
    host.read = async () => {
      if (writes.length && fail === 'read') throw Error('unavailable');
      if (writes.length) remote.identity = { ...identity, id: '900' };
      return read();
    };
    const result = await deliverTicketEvidence(request, host);
    assert.equal(result.remote_sync_status, 'pending');
    assert.equal(writes.length, 1);
    assert.equal(result.receipt.length, 0);
  }
});

test('final ticket reconciliation discards removed receipts and restores only missing attachments', async () => {
  const { deliverTicketEvidence } = await import('../../_refs/product/ticket-evidence.mjs');
  const { host, request, remote, writes } = evidenceTracker();
  const comment = host.comment;
  host.comment = row => { comment(row); remote.attachments.shift(); remote.revision = 'concurrent'; };
  const first = await deliverTicketEvidence(request, host);
  assert.equal(first.remote_sync_status, 'pending');
  assert.deepEqual(first.receipt.map(item => item.id), ['result-2', 'result-3']);
  const after = await deliverTicketEvidence(request, host);
  assert.equal(after.remote_sync_status, 'confirmed');
  assert.equal(after.receipt.length, 3);
  assert.equal(writes.filter(kind => kind === 'comments').length, 1);
  assert.equal(remote.attachments.length, 2);
});

test('unresolved ticket can retain a redacted local summary without any connector writes', async () => {
  const { finishTicketHandoff } = await import('../../_refs/product/ticket-evidence.mjs');
  const { host, writes } = evidenceTracker();
  const revision = host.current();
  const input = { current: { revision, associated_HEAD_or_diff: revision, dirty: false, changed_paths: ['server/api.ts'],
    ticket: { environment: 'Local API' } }, requestedStatus: 'partial',
    test_evidence: { associated_HEAD_or_diff: revision, runs: [{ run_id: 'health', exit_code: 0,
      redactions_applied: true, stale: false, output_digest: hash('health') }] } };
  const { delivery } = await finishTicketHandoff({ input }, host);
  assert.equal(delivery.remote_sync_status, 'draft');
  assert.match(delivery.draft, /health/);
  assert.deepEqual(delivery.blockers, ['TARGET_UNRESOLVED']);
  assert.deepEqual(writes, []);
});
