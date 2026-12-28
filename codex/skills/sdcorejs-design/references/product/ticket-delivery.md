# Ticket delivery

Use the current snapshot and validation evidence. See [ticket intake](ticket-intake.md) for capture or refresh. For `presentation: 2`, read [QC handoff and final acceptance](ticket-delivery-qc.md).

## Evidence at completion

For ticket-bound work call `finishTicketHandoff({ identity, input }, host)`
from `ticket-evidence.mjs` on both direct and planned completion. Product
can also call `deliverTicketEvidence` with the same local completion result.
Do this even when the ticket stays open or uses a custom status. A partial
observation can support a handoff. It never closes an AC or grants a write.

The trusted host supplies the canonical ticket, `current()` code revision,
and an explicit user or delegated session grant for that exact ticket hash,
revision and evidence action. Read the complete ticket, attachments and
comments (including all pages). Map the stable key from each file name or
comment marker. Require conditional append and idempotency support. Pass
only reviewed redacted PNG bytes by digest to `attach`. When only comments
are available, use the filtered summary. Never publish local paths, raw
logs, user-provided URLs or reference images.

Reconcile each operation against a fresh read, including after interruptions.
Retry only missing items. Keep edits by others intact. Retain the safe draft,
confirmed IDs and blockers separately from implementation and verification.
An unavailable connector, missing authority or failed readback cannot count
as a confirmed delivery. Status, description and related tickets are outside
this grant. Use the stricter acceptance flow below for final delivery.

## Behavior-based verification and delivery

Load `_refs/shared/output-presentation.md` before building a delivery comment with `presentation: 1`.

For an agreed UI handoff, include [ticket evidence](../shared/ui-handoff-fidelity.md#ticket-evidence) in the authorized update. Keep the verified screen, state and an evidence reference accessible to ticket readers in the current validation input and delivery plan.
Hosted links use the same URL sanitation as ticket attachments. Supply a
durable link usable without its query string. The legacy comment includes only the
route path. Record filter and interaction details in the sanitized state.
For an explicitly verified remaining difference that ticket readers may see, use the redacted delivery summary. The opt-in format also accepts public `remaining_differences` sentences on the current, matching `running-app` UI self-review evidence record. Include only observed differences outside the agreed acceptance checkpoints. An unmet checkpoint still blocks delivery.

Pass the actual approved `validation_map`, its exact `coverage_matrix`, current
v2 `test_evidence`, current HEAD/diff/config/environment fingerprints, and
`decision_coverage` as `validation_evidence`. Canonical evaluation must accept
the current data. Do not pass a convenience `passed: true` or reuse a stale
result. The delivery comment preserves `MANUAL` when canonical evidence is
manual; missing acknowledgements, deferred evidence and absent mapped cases
cannot become `PASS`.

Delivery additionally binds `test_evidence.change_ref` and the approved decision
coverage artifact's `change_ref` to the snapshot's change. The approval artifact,
all applied requirement owners, applicable map owner fields and every run used
by the mapped cases must belong to `snapshot.owner_repository_id`. This binding
is checked at planning, immediately before writing and during read-back. Passing
evidence from another change/repository cannot support this ticket's delivery.
Separate repository scopes explicitly rather than borrowing another owner's
passing run. Manual evidence retains the same approval/requirement scope checks.

Declare the actual behavior and its accepted AC identities. Each affected AC
requires its own mapped proving row; a passing row for an unrelated criterion
cannot satisfy it. These levels and evidence classes come from the existing
canonical validation map:

- `ui` requires an automated `browser-e2e` row with `FULL_E2E` evidence.
- `api` requires an automated `api-e2e` row with `FULL_E2E` evidence.
- `cli` and `job` require an automated `integration` row with `FULL_E2E`
  evidence proving the real command or job boundary. UNIT, GOLDEN or smoke
  evidence does not satisfy that behavior policy.
- `pure-logic` or `documentation` requires an explicit exception with `reason`
  and `decision_ref` resolving to an approved decision in current coverage.
  That decision's `downstream_refs` must include every AC scoped to the exception.

For a uniform feature, the compatible single form
`e2e_policy: {behavior: 'api'}` applies that behavior to **every** accepted AC.
For mixed work, use an additive array with explicit `acceptance_criterion_refs`:

```js
e2e_policy: {
  behaviors: [
    { behavior: 'ui', acceptance_criterion_refs: ['AC-001'] },
    { behavior: 'api', acceptance_criterion_refs: ['AC-002'] },
    { behavior: 'job', acceptance_criterion_refs: ['AC-003'] },
    {
      behavior: 'pure-logic', acceptance_criterion_refs: ['AC-004'],
      exception: { reason: 'This criterion is a pure mapper.', decision_ref: 'D-004' },
    },
  ],
}
```

The scopes must collectively cover all accepted AC in the current approved
decision coverage. Missing, empty, duplicate-in-entry or unknown refs block the
plan. Do not combine the single `behavior` and additive `behaviors` forms.
An AC may appear under several behaviors when all apply; each declared layer
then becomes required. An exception does not cancel another behavior's E2E
requirement. Ready plans store the explicit normalized array, which is checked
again before writing and when verifying read-back.

Use approved coverage to enumerate all required journeys and risks and split
distinct behaviors into clear AC. This policy checks the required layer and AC
association; it does not discover missing behavior from an underspecified plan.
Canonical evidence evaluation still owns case execution, approval and freshness.
For this authoring helper, behavioral contracts are
UNIT, temporary-target persistence is GOLDEN, and browser E2E is not applicable
under the documented pure-logic decision. Fixture connector records do not
constitute live Jira/GitHub E2E or a live agent benchmark.

`createTicketUpdatePlan` takes `snapshot`, a fresh `latest_snapshot`, stable
`delivery_id`, a sanitized `summary`, `validation_evidence`, and `e2e_policy`.
Optional `presentation: 1` produces a reader-facing delivery comment. `language` accepts `en` (the default) and `vi`. Select supported `rendering` capabilities for this destination. The verdict and any remaining visual differences come first, followed by the summary, screen comparisons, individual AC results and source references. Manual ACs remain visible. An explicitly nonapplicable criterion keeps its ID and rationale in the trace and is excluded from the automated pass count. Each public visual difference identifies its observed screen and state. Unsupported callouts and disclosures use plain Markdown. The legacy format starts with the managed marker. Version 1 places the same single marker on its last line. Both formats use the same plan and receipt schema. Changing the format changes the exact payload to be authorized.

It blocks changed source or incomplete intake. Ready output includes the exact
append-only comment payload, `payload_hash`, `plan_hash`, source revision/hash,
evidence hash, a stable `sdcorejs-delivery` marker, and immutable plan `files`.
The plan has `record_type: plan`; its source reference also binds repository
owner and change. It does not change status,
transition, delete, or replace a ticket description. Manual source content stays
outside the managed comment.

Immediately before executing, call `verifyTicketUpdatePreconditions` with:

```js
const authorization = {
  source: 'session-delegation', // or explicit-user
  reference: scopedAuthorityReference,
  plan_hash: plan.plan_hash,
  payload_hash: plan.payload_hash,
};
verifyTicketUpdatePreconditions({
  plan,
  latest_snapshot: refreshedSnapshot,
  validation_evidence: currentCanonicalEvidence,
  existing_updates: allCurrentTicketComments,
  authorization,
});
```

The host supplies real session authority and complete comment enumeration; a
locally asserted field is not a permission grant. Existing scoped permission
may suffice; do not create a redundant approval question. Any changed payload
requires authority covering that exact new plan. Re-evaluate canonical evidence
and compare source version/hash immediately before the write. Execute the
returned payload only with an atomic connector conditional write against
`expected_revision` (for example, an equivalent of `If-Match`). If the provider
cannot enforce that condition, leave sync pending and provide the exact draft;
name the current connector or missing write tool and the unavailable atomic revision condition. A successful submission still needs independent readback.

An existing exact marker and exact payload yields `already-applied`; write
nothing again. An edited managed comment or duplicate marker yields `conflict`.
Preserve manual edits and return to the owner; do not overwrite or create a
second comment. A changed intended result uses a separately authorized delivery
identity. Never treat an unknown timeout as successful or retry blindly.

After a conditional write, fetch the exact target again and call
`verifyTicketUpdateReadback` with the plan, current canonical evidence,
`verified_at`, `readback: {identity, revision, updates: [{id, body}]}`, and the
actual connector `write_result: {previous_revision, revision, payload_hash,
remote_id}`. The prior revision must match the plan; the resulting revision
must match read-back; the remote id and body must match the exact payload.
On retry, reuse the verified original write result. A lost/unverifiable result
remains unverified until the host can establish those facts; never fabricate it.

Only a successful read-back with current evidence emits receipt bytes. An old
receipt is a historical observation, not ongoing proof of current code, source
or tracker state. Re-evaluate before using it for a current claim. Keep
`implementation_status` and `remote_sync_status` independent: implementation may
be `PASS` while sync is pending/conflicted, or the exact remote comment may be
verified while implementation evidence has since become stale. Do not claim
the ticket was updated from connector success alone, and do not claim a live
tracker test from the local contract tests.

Receipts have `record_type: receipt` and embed the exact `plan`, a normalized
`write_result`, and `readback: {identity, revision, remote_id, payload_hash}`.
Use `readTicketDelivery(bytes, path)` when consuming persisted plans or receipts.
It returns their body plus `content_hash` and `path`, verifies the file bytes and
canonical encoding, binds the body identity to its directory, verifies the plan
and payload hashes, and rejects ownership/change/source/remote-version conflicts
between the plan and receipt. Loaded plans remain usable by the precondition
gate, which still requires current evidence and actual session authority.

Before durable lifecycle promotion, resolve `source.snapshot_path` in the target
repository with `readTicketSnapshot`. Require the same ticket identity, snapshot
hash, source hash, revision, owner and change. A missing or mismatching source
blocks promotion. File integrity and internally consistent recorded read-back
do not prove today's tracker or execution state; current claims still use the
runtime gates. Legacy loose receipts without the bound plan and read-back proof
must be re-established from actual source/connector evidence, never upgraded by
inventing verification fields.
