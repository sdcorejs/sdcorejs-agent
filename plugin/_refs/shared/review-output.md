# Review Output

Use for a structured report, a scored result or a handoff to Ship or Repair.

## Output Format

Match the user's language at runtime. Keep identifiers, paths, env keys, route
paths and permission codes exact. Build the complete `review_context` for
its consumer. Do not render the full `review_context` by default. In the
user projection, report findings with severity, gate, evidence, `file:line`
or exact scope, risk, repair tier and suggested action.
For a small diff, summarize the checks and surface material verification gaps.
Keep all required assessment rows internally. Show the full structured context
only when the user requests it or validation requires it.

## Validator and downstream fields

For `sdcorejs-ship` and `sdcorejs-repair-loop`, call
`buildReviewHandoffContext(reviewContext, reviewInput)` in
`_refs/shared/review-contract.mjs` with the consumer context and the actual
input to `evaluateReviewContract`. Set `reviewInput.schema_version` to 1
and submit the observed findings under `reviewInput.reported_findings`.

| Validator input or result | Field in the downstream `review_context` |
|---|---|
| `subject_track`, registry `review_profile` | `track`, `review_profile`. Keep the detected `track_profile` separately. |
| `mode: read-only`, actual `write_actions: []` | `mode`, `write_actions`. Keep the requested presentation in `review_mode`. |
| `owner_repository_id`, `execution_host_repository_id` | `artifact_identity.owner_repository_id`, `artifact_identity.execution_host_repository_id`. Preserve module identity and pins where applicable. |
| `current_revision_map`, `current_diff_hash` | `source_revision_map`, `current_diff_hash`. Bind to the exact reviewed scope. |
| `dimensions` | `dimensions` exactly as requested. |
| `reported_findings` | Copy the validator result's `findings`, including findings derived from evidence. Build `finding_ids` from their stable IDs. |
| `review_baseline_version`, `risk_assessment` | Carry both with every category, evidence locator, reason and finding link. Preserve `risk_coverage` and `risk_gaps` computed by the validator. |

Use the returned canonical context with `projectRuntimeContext` or, when
`runtime_context_channel` is unsupported or unknown, `buildPortableHandoff`
in `_refs/harness/communication-economy.mjs`. Any explicit `currentHeadOrDiff`
must match the assessed diff. Legacy contexts without baseline evidence carry
unknown coverage. An unavailable source or missing required contract remains
a gap. Never reconstruct approvals from passing checks or fill governance
fields with invented objects to satisfy a downstream consumer. If its
required evidence is unavailable, report the missing evidence and withhold
the affected readiness claim.

````markdown
# Authoritative runtime context (not user-visible by default)

The following schema illustrates the governed case. Use actual evidence for
the selected consumer, including upstream authority when the workflow requires it.

# Review - <module/feature> - <track> - <track_profile> - <dimension(s)> - <date>

```yaml
review_context:
  source: sdcorejs-review
  mode: read-only
  write_actions: []
  decision_coverage:
    contract: <exact current decision coverage>
  goal_backward_review:
    contract: <exact current goal-backward review>
  architecture_gate: { valid: true, required: true | false, status: required | not-applicable, signals: [], bypass: <exact bypass object or null>, rationale: <exact normalized rationale> }
  architecture_context: null # exact approved object when required
  validation_map: [] # exact approved plan authority
  convergence_findings: { architecture: { status: <conformant|violated|stale>, violated_invariant_refs: [] }, convention: { accepted_violations: [], observed_findings: [] } }
  track: <central-registry track id>
  review_profile: <track.review_profile from central registry>
  track_profile: <detected stack profile or not-applicable>
  artifact_identity:
    owner_repository_id: <semantic owner>
    owner_module_id: <module identity when applicable>
    execution_host_repository_id: <repository hosting execution>
  approved_artifact:
    contract: <path, approved/current hashes, and freshness>
  source_revision_map: {}
  current_diff_hash: <observed hash of the reviewed diff>
  portal_pinned_module_revision_map: {}
  dimensions: [<requested registry dimension>]
  review_baseline_version: 1
  risk_assessment:
    schema_version: 1
    repository_id: <semantic owner>
    revision: <owner revision from source_revision_map>
    diff_hash: <current_diff_hash>
    dimensions: [<same requested dimension>]
    categories: [<one evidence-backed row or reason for every required category>]
  risk_coverage: complete | incomplete | unknown
  risk_gaps: [<category and reason for each unresolved gap>]
  consistency_scope: complete | applicable | structural | dimension-affecting-only | none
  review_mode: quick-table | table | scored | blocking | site-audit
  approved_frontend_architecture:
    contract: <plan path/hash and compared/unavailable/not-applicable status>
  file_scope: [<path or glob>]
  refs_loaded: [<_refs path>]
  refs_skipped: [<ref and not-applicable reason>]
  package_manager: npm | pnpm | yarn | bun | unknown
  probes_run:
    - <actual command, exit, and redacted notes>
  probes_skipped:
    - <probe and concrete skip reason>
  test_evidence_summary:
    contract: <matrix status, associated HEAD/diff, and gaps>
  finding_ids: [R1, R2]
  findings:
    - <id, severity, gate, dimension, locator, issue, evidence, risk, action, repair tier>
  repair_gate_mapping:
    blocking: Critical/Important or BLOCKER/REQUIRED
    confirm: semantic/non-mechanical fixes
    user_decision: product/contract/security-policy decisions
  convention_context: <read-only block from _refs/shared/convention-context.md>
```

## Findings

| ID | Severity | Dimension | File/Line or Artifact Locator | Repository/Module | Issue | Evidence | Impact | Required fix | Repair tier | Gate |
|---|---|---|---|---|---|---|---|---|---|---|
| R1 | High | security | src/auth.guard.ts:42 | repo-id / module-id | Missing permission check | The guard accepts a signed-in caller without checking the resource permission | Unauthorized access | Add a resource permission check | confirm | REQUIRED |

## Strengths

| File/Line or Scope | What's good | Reuse where |
|---|---|---|

## N/A And Skipped

| Item | Reason |
|---|---|

## Next Action

- Blocking findings -> `sdcorejs-repair-loop` only after explicit user/finish-gate choice.
- User-decision findings -> ask for the decision before editing.
- Probe gaps -> run skipped probes only after prerequisites/approval exist.
````

## Findings rules

- Cite `file:line` for every file-level finding. If no file/line exists, mark
  the finding as scope-level or architecture-level.
- Mark uncertain observations `UNCLEAR` or `Needs verification` and say
  what evidence is missing. Keep preferences advisory. In a full report,
  include reusable strengths, N/A dimensions/refs and skipped probes.
- Do not omit Suggested fix for blocking findings unless the finding is
  `user-decision` or an architecture decision; in those cases, say what decision
  is needed.
- Use `auto` only for mechanical low-risk fixes. Use `confirm` for semantic or
  non-mechanical fixes. Use `user-decision` for product, contract,
  architecture, migration, security-policy, or UX decisions.
- In table mode, accepted gate values are `BLOCKER`, `REQUIRED`, `ADVISORY`,
  and `N/A`.
- For a requested quick-table with separate severity tables, retain the
  required headings and use `_none_` when a table has no rows. A compact
  direct report can state that no findings were found and name any gaps.
