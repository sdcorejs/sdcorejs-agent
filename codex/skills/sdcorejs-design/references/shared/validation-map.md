# Validation Map Contract

This contract extends `_refs/shared/test-scope-and-coverage.md`; it does not
replace that risk-selection guide or create a second coverage authority. The
approved `plan_context.validation_map` is the planning authority. At runtime,
`test_context.coverage_matrix` is its exact structured projection, while
`test_evidence` appends actual runs, cases, and acknowledgements.
The decision coverage used as boundary authority must match its verified
`decision-coverage:v1` approved artifact; a caller cannot co-mutate the row and
decision record to downgrade authorization.

Use `_refs/shared/validation-map.mjs` for deterministic validation, projection,
and current-evidence evaluation. Do not reproduce its rules in another helper.

## Canonical row

```yaml
validation_map:
  - requirement_id: R-001
    acceptance_criterion_id: AC-001
    invariant_refs: [INV-001]
    risk: authorization
    boundary:
      kind: authorization # authorization | none
      approval_ref: D-001
      source_refs: [R-001, AC-001, INV-001]
    authorization_boundary: true
    levels: [api-e2e, browser-e2e]
    case_ids: [case-orders-viewer-denied]
    planned_command: npm run test:api -- orders-viewer-denied
    command_source: package.json # package.json | ci | project-doc | manual
    cwd: packages/orders
    evidence_class: FULL_E2E # UNIT | GOLDEN | CONTAINER | FULL_E2E | LIVE_AGENT | SUPPLEMENTAL_SMOKE
    automation: automated # automated | manual | deferred | not-applicable
    expected_proof: The server denies an unauthorized viewer.
    status: covered # covered | partial | deferred | missing | not-applicable
    evidence_refs: [EVIDENCE-001]
    rationale: null
    owner: null
    acknowledgement_required: false
    module_e2e: false
    module_id: null
    owner_repository_id: null
```

Rows preserve canonical `R-###`, `AC-###`, and `INV-###` identities from
`decision_coverage`. Every active acceptance criterion needs a row; references
must resolve, the AC must belong to the requirement, and case IDs are globally
unique. `partial` or `missing` blocks plan approval.

## Selection rules

- Choose the smallest proving layer. Do not force every behavior into E2E.
- Pure transformations normally use unit evidence; adapters and data boundaries
  use integration evidence; public HTTP behavior uses API E2E; critical user
  journeys may add browser E2E; UAT remains human evidence.
- Declare `authorization_boundary` explicitly and bind it to the structured
  approved `boundary` projection. `approval_ref` must resolve to a current
  `D-###` record whose `validation_boundary.kind` and typed `source_refs`
  exactly match the row; free-form prose and risk labels never decide the gate.
  The decision record itself is accepted only when the whole decision-coverage
  projection matches its approved artifact body and hash.
  `authorization_boundary` must agree with that approved projection, and an
  authorization boundary requires server/API denial evidence.
  A hidden or disabled client control cannot prove authorization.
- Discover exact commands, source, and cwd. Use `null` only when no automated
  command applies; do not invent a script or silently change package manager.
- Do not invent a numeric coverage threshold. Preserve a project threshold only
  as discovered configuration evidence outside this row contract.
- `not-applicable` and `deferred` need a concrete rationale. Manual and deferred
  rows also need an owner and an explicit acknowledgement requirement.

## Agreed UI handoff

Use the optional `ui_handoff` field on the affected row when
[implementation fidelity](ui-handoff-fidelity.md#implementation-fidelity) establishes
an agreed handoff. Use a stable bundle reference and hash a manifest of every
accepted source by path or immutable revision and content digest. Include the
accepted README, PROMPT and visual files. A changed or missing input requires
rechecking the bundle. Record target IDs once across the map. Checkpoint values
are comparable strings, numbers or booleans.

```yaml
ui_handoff:
  source_ref: design/case-list/handoff-manifest.json
  source_hash: <sha256:v1 hash of the agreed sources>
  targets:
    - id: test-case-list-expanded
      screen: Test case list
      route: /test-cases
      device: desktop
      state: first test case expanded, sidebar open
      content_width_css_px: 960
      checkpoints:
        - { id: expand-icon-placement, expected: inline-with-row-content }
        - { id: detail-expanded, expected: true }
```

Test publishes one active `test_evidence.ui_handoff` record per checked target.
After a recapture, replace the active record and retain earlier captures and
outcomes as local history outside the handoff. Resolve conflicting results
before selecting current evidence. Evaluation requires one unambiguous record
for the current code, configuration, environment and approved scope. A
wrong-width or wrong-state attempt cannot satisfy the target.
Copy the observed screen, route, device and state. Measure usable content
width in CSS pixels using the same precision as the recorded reference.
Keep the actual observation of each checkpoint, including discrepancies.
Carry only redacted evidence references.

```yaml
ui_handoff:
  - target_id: test-case-list-expanded
    source_hash: <same source hash>
    associated_HEAD_or_diff: <tested code identity>
    config_fingerprint: <tested configuration hash>
    environment_fingerprint: <tested environment hash>
    kind: running-app
    screen: Test case list
    route: /test-cases
    device: desktop
    state: first test case expanded, sidebar open
    content_width_css_px: 960
    evidence_ref: <sanitized capture or rendered observation>
    redactions_applied: true
    observations:
      - { id: expand-icon-placement, observed: inline-with-row-content }
      - { id: detail-expanded, observed: true }
```

Ship independently rechecks the handoff bytes and passes the results in
`current.ui_handoff_sources`, a map from source reference to verified hash.
`evaluateValidationEvidence` also evaluates every declared comparison through
`evaluateUiHandoffEvidence`. A successful behavioral case stays passed even
when a visual comparison blocks readiness. A bounded change can call the same
comparison helper directly with its recorded `handoff`, `comparisons` and
`current` inputs.

When the observer supplies `current.ui_captures`, link each selected comparison
to a current capture. An empty inventory leaves the comparison unverified. A
failing repeat at the same source, configuration, environment, target, state,
fixture and usable width keeps delivery open, even when the cited capture passes.
Apply this rule to both agreed handoffs and implementation self-review.

## UI self-review

For required [running UI checks](ui-self-review.md), declare targets on each
affected row's `ui_self_review` array. A target has a unique `id`, `screen`,
`route`, `device`, `state`, `content_width_css_px`, `task`, `fixtures`
(`id`, `kind`, `basis`) and `checkpoints` (`id`, `expected`). Use distinct
`typical` and `boundary` fixtures for data-dependent layout, or one justified
`static` fixture. Optional `fixture.checkpoints` entries use an existing target
checkpoint's `id` and override its `expected` value for that fixture, including
explicit `null` or an empty string. Add applicable `source_checks`. Test delivers
`test_evidence.ui_self_review` and Ship independently resolves `current.ui_captures`
using the [implementation evidence contract](test-ui-evidence.md#implementation-observations).
When you write a custom control, declare a separate target with `state: keyboard-focus` and a checkpoint describing the indicator's expected shape and extent, including any icon inside the control.

Ship derives `current.ui_self_review` independently from the request,
`current.changed_paths` or convergence's `changes[].path`, and actual screen
consumers. Record `impact` (`none`, `minor` or `substantial`), `reason`,
`targets` and applicable `source_checks`. Keep the verified
`current.stack_profile` when known. Execution and Test can carry the owner's
scope in `execution_context.ui_self_review` and `test_context.ui_self_review`.

`evaluateValidationEvidence` reconciles current and approved targets. For
direct or legacy work pass any available `validation_map`, `test_evidence`,
`current` and actual `changedPaths` to `evaluateChangeUiSelfReview` in
`validation-map.mjs`. It calls `evaluateUiSelfReview`. Carry newly discovered
targets at runtime and preserve the approved snapshot. Existing non-UI rows
keep their usual evidence requirements.

## Lifecycle and evidence

The states are deliberately distinct: planned is not authored, authored is not
executed, executed is not passed, and a passed command cannot cover an AC whose
mapped case is absent. Manual acknowledgement produces `MANUAL`, never an
automated `PASS`; deferred evidence remains `DEFERRED`. A manual-only evidence
envelope uses `executability: not-applicable`, `execution: not-run`,
`result: not-applicable`, and `evidence: current`; its current owner-bound
acknowledgement is the proof, so no fabricated automated run is required.

Each automated case must name its exact test reference and actual run. A
successful exit with zero passes or any failed specs cannot prove a pass.
Preserve an unavailable pass count as `null` and require a case-level result.
Unrelated skips do not invalidate a verified case. Current evidence binds
all of the following:

- exact `associated_HEAD_or_diff`;
- exact planned command, command source, and cwd;
- runner configuration and environment fingerprints;
- planned evidence class;
- non-interrupted zero-failure execution and a passing mapped case;
- explicit `stale: false`.

A write affecting any bound input makes prior evidence stale. Every row must
explicitly declare `module_e2e`. A true value also requires `module_id` and
`owner_repository_id`; evaluation consumes `current.module_e2e` discovery
scope and delegates to `_refs/shared/module-e2e-contract.mjs`. That canonical
contract binds repository identity, source fingerprint, portal/module/pinned
revisions, manifest argument-array command, and artifact hashes. It also maps
the validation-map `FULL_E2E` spelling to the module contract's `full-e2e`
spelling at the boundary. Omitting module scope cannot bypass provenance.
Golden, container, live-agent, and supplemental-smoke evidence never substitute
for a required class.

## Runtime handoff

1. Plan calls `validateValidationMap`/`assertValidationMap` against the approved
   `decision_coverage` before approval.
2. Test calls `projectCoverageMatrix` without rewriting, merging, dropping, or
   inferring rows, then appends actual runs/cases and validated current
   `test_evidence.convergence_evidence_refs`.
3. Review preserves the map and reports traceability or freshness findings; it
   does not change planning authority.
4. Ship calls `evaluateValidationEvidence` with the approved map, exact runtime
   projection, current evidence, and current fingerprints. Drift, stale proof,
   missing cases, manual acknowledgement gaps, or deferred evidence block an
   automated ready verdict.

Legacy coverage lists are historical input only. They may inform a new approved
map, but they are not silently treated as complete or current evidence.

## UI reuse evidence

For affected controls, plan `ui-reuse` in applicable target `source_checks`.
For direct work, including a single control, the observer supplies refreshed
`current.ui_capabilities` from [scoped discovery](ui-reuse.md#discover-before-design-or-code).
This activates the same source check automatically, including with minor
impact and no browser targets. Preserve any existing CSS, Core and rendered
checks. No additional artifact or approval. Old inputs without applicable
discovery or a planned check retain their contract.

In `test_evidence.ui_self_review` supply one current redacted `source-review`
with `check_id: ui-reuse`, the same freshness fields, `source_ref`, `evidence_ref`,
`critique`, the map's `fingerprint` and one decision per intent. Cover every
affected control within the intent and cite distinct treatments in the evidence.
Use the same fingerprint and decisions for Simplify's `ui_reuse` on apply.

```json
{"intent":"secondary-actions","choice":"compose","symbol":"MoreActions","composition":"AppButton with projected menu items","reason":"Export is infrequent. Save stays visible.","evidence_ref":"src/orders/edit.html:12"}
```

Every decision has `intent`, `choice`, `reason` and `evidence_ref`. For
`reuse`, `extend` or `compose`, verify the candidate `symbol` and public entry.
Include `composition` when composing. For `custom` include the unmet `gap`
after checking alternatives, `owner` (feature-local or shared) and maintenance
`risk`. Record an intentional native choice as `exception`. Record advisory
duplication or UX findings as `recommendation`. A replacement also requires
`replacement: true` and `behavior` with `result: preserved` and the focused
comparison's `evidence_ref`. For a deliberately changed interaction use the
approved new expectations and retain proof for all unaffected behavior.

A demonstrated mandatory `violation` needs `rule_ref` and `impact` and sets
the audit outcome to `required-fix`. Otherwise missing required proof uses
`unverified`. Reviewed remaining choices use `pass`. Missing, stale or
contradictory evidence leaves delivery partial. The issuer checks the actual
source and results. Validation checks attribution and coverage, never the
truth of a prose claim.
