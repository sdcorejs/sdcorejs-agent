# Implementation completion

Before final checks on every fix, open `_refs/shared/explore-memory-actions.md`.
Check for a user correction or a failed attempt followed by a verified fix.
Run guarded `memories-write-approved` for qualifying facts and include its
notice even in a short final answer. Skip clean runs with nothing new.

Before claiming a direct implementation complete, pass the issuer's final checkout, UI scope and redacted evidence to `sdcorejs-agent verify-ui` on standard input. A skill-only installation can run `node <installed _refs>/harness/verify-ui.mjs` with the same input. This read-only command emits a versioned receipt with `status`, `ui_status`, blockers and evidence references. Exit 0 permits the requested completion, 1 leaves it partial, and 2 identifies invalid command input. Continue the usual functional verification. A supplied failed, blocked or unverified required Test result keeps delivery partial, including when the visual checks pass.

When the browser observer and implementer produce separate records, run `sdcorejs-agent verify-ui --current observer.json < review.json`. The observer file supplies the `current` object itself, including `changed_paths`, `ui_captures` and any approved `validation_map`. For an agreed handoff, include its original targets and expected checkpoint values as well as its source hash. The implementer supplies the requested status and `test_evidence`. A competing checkout, path list or changed plan in the review makes the command fail. A trusted host may assemble both records into a single input.

For private drafts, permissions and other selective visibility, the issuer sets
`current.visibility_required` to true and pins `current.expected_views` by case ID
before editing. The observer supplies `current.observed_views` from the actual
final checkout with the same case, checkpoint and actor keys. Use active
case IDs from the approved validation map when declared. Preserve the
requirements across repairs and collect fresh observations each time. Follow
[`check-views`](../adlc/lifecycle.md) for probe construction. Completion automatically
runs the same comparison for these fields, even for backend changes and native
or portable execution handoffs. Missing, misplaced or mismatched evidence keeps
the result partial. Never supply a `views_match` claim or store raw private data.
Only the observer can determine scope and collect evidence. Without a declaration
or either view map, ordinary changes skip the comparison.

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
