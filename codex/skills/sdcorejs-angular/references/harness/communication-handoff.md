# Runtime context and portable handoffs

## Runtime Envelope

For UI work, pass the scoped `ui_capabilities` projection across native and
portable consumers, including Simplify and Review. Carry choices in `ui_reuse`
(fingerprint and decisions). Match the refreshed map and source audit before
final completion. See [UI reuse](../shared/ui-reuse.md).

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
