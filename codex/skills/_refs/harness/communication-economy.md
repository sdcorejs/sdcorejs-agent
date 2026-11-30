# Communication Economy Policy

Use minimal sufficient communication across SDCoreJS runtime messages and
handoffs. Optimize total selected context and user-visible duplication without
weakening approval, safety, verification, artifact lifecycle, evidence, or
downstream contracts.

Load this reference just in time for response-profile resolution, progress
events, typed-context projection, portable handoff, or related-artifact
selection. Do not add it to every always-loaded bootstrap.

## Contents

- [Invariants](#invariants)
- [Response Profiles](#response-profiles)
- [Artifact Boundary](#artifact-boundary)
- [Runtime Envelope](#runtime-envelope)
- [Progress Events](#progress-events)
- [Related Artifact Selection](#related-artifact-selection)
- [Final Projection](#final-projection)
- [Implementation completion](#implementation-completion)
- [Deterministic Contract](#deterministic-contract)

## Invariants

- Select the smallest sufficient evidence set before shortening prose.
- Compact prose remains complete, professional, grammatical, and localized.
- Keep authoritative typed context for the exact consumer, but do not echo it
  to the user by default.
- Preserve approval scope, security/destructive consequences and recovery,
  blockers, failures, skipped checks, and verification evidence.
- Preserve code, commands, paths, identifiers, URLs, hashes, errors, numbers
  and units, exit codes, permission codes, environment variable names,
  acceptance criterion IDs, and finding IDs exactly.
- Never infer a structured channel from conversation memory or create mutable
  runtime/session state under `.sdcorejs/**`.

## Response Profiles

Every message resolves to `compact`, `standard`, or `detailed`; `auto` is only
a resolver input.

### Compact

Default to compact for routine progress, successful bounded fast-fixes,
successful verification, normal handoffs, direct technical answers, and final
results without blockers or complex decisions. Lead with the outcome and use
complete professional sentences. Omit greetings, filler, self-narration, empty
sections, file-read/tool-call histories, repeated plans, full diffs, and full
typed contexts. Show only evidence needed to support the result.

### Standard

Use standard for ordinary design/explanation, review findings, skipped
verification that is not blocking, normal trade-offs, or a request for more
explanation. Keep the same outcome and evidence as compact, with sufficient
rationale.

### Detailed

Use detailed automatically for spec/plan approval, security warnings or policy
decisions, destructive/irreversible actions, ambiguous high-impact decisions,
order-sensitive instructions, migrations, public-contract decisions,
verification failure, conflicting evidence, unresolved blockers, or an
explicit request for detail/full context. State exact scope, consequences,
recovery or rollback, risks, evidence conflict, options, and required decision.

Detailed does not automatically expose a full context block. Show one only
when the user requests it, validation/debugging requires it, no smaller safe
handoff exists, or the workflow requires inspection of that exact structure.

Resolve in this order:

1. explicit user request;
2. mandatory safety, approval, and clarity escalation;
3. workflow or artifact contract;
4. message kind;
5. default compact.

A request for brevity never suppresses safety consequences, recovery, approval
scope, failure, or blockers.

## Artifact Boundary

Profiles govern runtime communication and user projection. They do not force
compact prose onto approved specs/plans, architecture or security docs, user
guides, PR descriptions, changelogs/release notes, durable handoffs, test plans,
or traceability artifacts. Those retain complete templates and prose. A plan
references its approved spec by ID, path, and hash and carries implementation
deltas instead of copying the spec body.

## Runtime Envelope

Keep three separate layers:

1. **Authoritative runtime context.** Preserve complete typed fields required
   for identity, approval, security, freshness, verification, closure, and
   unresolved state. Keep existing context names for compatibility.
2. **User projection.** Show a localized outcome plus material changed paths,
   verification, blockers, risks, skipped checks, next action, or next
   decision. Elide empty fields. Review findings retain severity, evidence,
   file/line or exact scope, risk, and suggested action. Approval projections
   retain scope, acceptance criteria, risks, consequences, and stable numbered
   options. Spec and plan approvals keep `1. Approve`, `2. Change`, and
   `3. Cancel`.
3. **Portable handoff.** When `runtime_context_channel` is `unsupported` or
   `unknown`, pass only the exact consumer-required fields plus context type,
   next consumer/action, relevant `HEAD` or diff fingerprint, artifact
   ID/path/hash references, bounded evidence references, state delta,
   blockers/unresolved items, and redaction status.

Conditional shared runtime fields `cleanup_offer_state`, `cleanup_signals`,
and `cleanup` also travel unchanged when present, including on the portable
fallback. They preserve offer suppression and exact current mutation evidence
across consumers; absent fields remain absent, and they never become project
or session files. `sdcorejs-cleanup` consumes the existing `artifact_context`
contract. Malformed optional shapes and embedded artifact bodies remain
blocking; routine user projections do not echo these runtime fields.

Reference specs, plans, diffs, logs, and repository summaries; never paste
their full bodies into a handoff, including bodies nested inside an otherwise
required context object or disguised inside a string-valued reference, delta,
action, fingerprint, or user-projection field. Reference/action/fingerprint
shape and content signatures are validated without rewriting exact technical
values. Validation fails closed when a required field is absent, empty where
identity/state is required, has the wrong shape, represents an unapproved
spec/plan, or claims passing test evidence without a current run. The matrix
covers typed workflow contexts plus independent `test_status`, append-oriented
`test_evidence`, and `parallel_context` ownership/fan-in state. Full context is
user-visible only under the detailed exceptions above.

`context.pass` is the provider-neutral action.
`runtime_context_channel` is tri-state:

- `supported`: use the mapped structured channel only with host evidence;
- `unsupported`: use the portable handoff;
- `unknown`: use the portable handoff.

## Progress Events

Create or update visible progress when non-trivial work starts, a meaningful
outcome completes, scope changes, a blocker appears, verification completes or
fails, a decision is required, or the user asks for status.

Do not narrate another file read, ordinary action, command transition inside
the same outcome, impending final response, or internal reasoning. If a native
tracker must close and state changed, close it without a duplicate visible
summary. When any meaningful event occurs immediately before a final response,
update required internal tracker state but let the final response be the one
visible projection. Keep a host-required long-task heartbeat short and free of
repeated evidence.

## Related Artifact Selection

Read metadata before bodies and select in this order:

1. same `contract_id`;
2. same `change_ref`;
3. explicit `supersedes` relationship;
4. same requirement or exact module;
5. explicit user selection;
6. canonical template/frontmatter/headings.

Recency only breaks a tie within the same relationship. For style, use the
canonical template or one related artifact's frontmatter/headings. Read a body
only when its content is a dependency. Do not load recent artifacts merely to
copy style.

A user-selected full review scope is different: read every file inside that
scope. Do not reinterpret a full audit as permission to sample.

## Final Projection

Lead with the outcome and include only material changed paths, verification,
risks/skipped checks, blockers, or a required decision. Put blockers before
secondary explanation. Do not repeat the plan, context, diff, or action log.
Do not claim done, ready, fixed, safe, or passing without current evidence;
skipped remains skipped. Do not invent a next step when none is required.

## Early UI review

On the [first runnable UI change](../shared/ui-self-review.md#first-runnable-change), a host can call `runUiReviewLoop` from `_refs/harness/ui-review-loop.mjs` or open the duplex JSON Lines command `sdcorejs-agent review-ui`. Both use the checkout and evidence formats under **Implementation completion**. The host owns the approved targets, current checkout, browser, editing permissions and test runner. Keep the same implementation conversation open for feedback.

Read `sdcorejs-agent review-ui --guide` before building the first runnable slice. Start the command with one JSON line containing `{type:"start", current, test_evidence, repairAllowed, maxRepairs, feedbackFormat:"brief"}`. Use the actual project authorization for `repairAllowed` (default false). Set `skipReview:true` if the user explicitly declines the browser review. Pass the remaining task allowance (zero to two) for any later changed revision. For each outgoing request, reply on stdin with `{"id":<request id>,"result":<value>}` followed by a newline.

| Request | What the host does | Returned value |
| --- | --- | --- |
| `observe` | Open the source revision in the browser, exercise the agreed scope and fixtures, measure the outcome. | `{current, test_evidence, details?}`. Optional redacted details link a locator and symptom to the capture’s `evidence_ref`. Add `checkpoint_id` and `example:{expected,observed}` to illustrate that specific measured failure, such as two distinct labels that render identically. |
| `repair` | Send `request.brief` to the same actor. Attach a representative redacted capture by its exact `evidence_ref` when sharing is authorized. Keep its edits within the approved task and independently identify the resulting checkout. | `{source}` containing the new clean revision or working diff fingerprint. |
| `verify` | Run the relevant behavior tests at the requested source. | Functional test evidence with its executed run, outcome and current source identity. |

Use `feedbackFormat:"brief"` in the JSONL start or programmatic options. The actor receives the current source and a representative observed/expected pair for each distinct failing check that fits the 3072-byte brief. Each issue identifies the check, surface or source location, redacted symptom when supplied, and evidence reference. Repeated fixture failures share a count. `omitted` counts additional distinct checks. Use the original receipt for all blockers. The default detailed callback also includes the earlier `findings` and `blockers` fields.

A current failed focused test can trigger a repair even when the visual checks pass. The independent runner records a nonzero, uninterrupted executed run with a current source, `sha256:v1` output digest and a redacted `runs[].failed_assertion` containing `target_id`, `fixture_id`, `checkpoint_id`, `expected`, `observed` and an optional short `summary`. Set `redactions_applied:true` on the record, run, assertion and shared detail entries. Bind it to an approved checkpoint on a real captured fixture. An unavailable dependency or missing measurement keeps the result partial. A partial capture may produce one read-only `observe` request naming the missing targets. After an edit, rerun the focused test and reopen the approved surface on the new source.

The terminal `result` gives the first inspection, final status, source, evidence references, blockers and attempted repairs. Exit codes are 0 for complete, 1 for partial and 2 for malformed input. Keep images local unless the host is authorized to share redacted captures. A blocked observer can report a temporary collection failure for one retry. On a delivery after further edits, obtain evidence for the new checkout before issuing completion.

## Implementation completion

Before claiming a direct implementation complete, pass the issuer's final checkout, UI scope and redacted evidence to `sdcorejs-agent verify-ui` on standard input. A skill-only installation can run `node <installed _refs>/harness/verify-ui.mjs` with the same input. This read-only command emits a versioned receipt with `status`, `ui_status`, blockers and evidence references. Exit 0 permits the requested completion, 1 leaves it partial, and 2 identifies invalid command input. Continue the usual functional verification. A supplied failed, blocked or unverified required Test result keeps delivery partial, including when the visual checks pass.

When the browser observer and implementer produce separate records, run `sdcorejs-agent verify-ui --current observer.json < review.json`. The observer file supplies the `current` object itself, including `changed_paths`, `ui_captures` and any approved `validation_map`. For an agreed handoff, include its original targets and expected checkpoint values as well as its source hash. The implementer supplies the requested status and `test_evidence`. A competing checkout, path list or changed plan in the review makes the command fail. A trusted host may assemble both records into a single input.

The following input describes a verified clean checkout of a backend change. Replace the example identity with the actual revision or diff fingerprint.

```json
{
  "requestedStatus": "complete",
  "current": {
    "revision": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    "dirty": false,
    "associated_HEAD_or_diff": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    "changed_paths": [{"path": "backend/export.mjs", "status": "M"}]
  }
}
```

Use the source status from the current working tree. For dirty or unknown state, set `fingerprint` and `associated_HEAD_or_diff` to the same locally computed `sha256:v1:<64 lowercase hex>` diff identity. Supply all actual changed paths, including added routes, as `current.changed_paths` or `changedPaths`. Known backend, test and documentation changes need no browser. For an ambiguous module, record the actual impact and reason in `current.ui_self_review`; `none` or `minor` can have `targets: []`.

For material UI, include approved `validation_map` rows, final `current.ui_self_review` targets, `current.stack_profile`, current `config_fingerprint` and `environment_fingerprint`, the independently captured `current.ui_captures` manifest, and critiques in `test_evidence.ui_self_review`. An accepted handoff also needs its `validation_map[].ui_handoff` declaration with `source_ref`, `source_hash` and targets, the same source/hash in `current.ui_handoff_sources`, and `test_evidence.ui_handoff` comparisons linked to real capture references, geometry and checkpoint observations. Keep raw screenshots, logs and diagnostic payloads local. [Running-app evidence](../shared/test-ui-evidence.md)

When an actor submits evidence separately from the observer, use `verify-ui --current <observer-file>`. The observer owns the checkout identity, changed paths, original capture manifest and `validation_map` with the accepted target and checkpoint expectations. The actor can omit that map or echo it exactly. A source hash alone cannot establish what the approved design required. Structured execution also retains its known stack profile, previously declared targets, fixture-specific expectations and source checks.

`projectRuntimeContext` and `buildPortableHandoff` check terminal `execution_context` claims across native and portable handoffs. Supply `completion: {requestedStatus, current, test_evidence}` with the actual final inputs. `requestedStatus` uses the machine values `complete` or `partial` even when the user-facing status is localized. An explicit `complete` in `projection.status` or `stateDelta.status` also invokes the check. Interim Test and Review handoffs can proceed while proof is pending. Consumers receive the checked `implementation_completion` record in authoritative context. Hosts that emit arbitrary chat text rely on the executor invoking the command before its final response.

## Deterministic Contract

`communication-economy.mjs` provides pure helpers for profile resolution,
progress events, projection, portable validation, related-artifact selection,
exact-preserving rendering, rendered semantic coverage, and measurements. Its
consumer-required-field and field-shape matrices are the portable compatibility
contract. The deterministic report reads baseline schema surfaces from the
declared source commit and combines them with sanitized scenario inputs; it is
not a captured live-agent transcript or token-usage result. The helpers perform
no repository writes and create no server, database, or mutable checkpoint.
