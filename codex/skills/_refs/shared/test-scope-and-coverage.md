# Test Scope and Coverage

## Contents

- [Scope inputs](#scope-inputs)
- [Risk matrix](#risk-matrix)
- [Risk-to-test adequacy](#risk-to-test-adequacy)
- [Coverage matrix](#coverage-matrix)
- [Status rules](#status-rules)
- [Parallel ownership](#parallel-ownership)

## Scope inputs

Use `_refs/adlc/lifecycle.md` to map each changed feature to its real entry
points and observable outcomes. Select the narrowest relevant checks, then
exercise the journey across affected features. Include applicable cancellation,
empty, error, recovery and persistence cases. Name a likely false positive and
show the observation that ruled it out. For governed features, run the behavior
check with the current validation evidence. Retain failing or missing cases.

Build scope from current requirements, acceptance criteria, changed behavior,
repository conventions, and current evidence. A framework pattern is never a
requirement by itself. Record:

- target paths and owning project;
- user-visible behavior, API contracts, authorization boundaries, and data
  lifecycle affected by the change;
- required levels (`unit`, `component`, `integration`, `api-e2e`,
  `browser-e2e`, `uat`, or `ui-evidence-capture`);
- explicit exclusions and deferred risks;
- the current `associated_HEAD_or_diff`.

Missing or stale project summary is not a blocker. Use current files, the diff,
requirements, and targeted discovery.

Read `_refs/shared/decision-coverage.md`. Treat the approved
`decision_coverage` and `goal_backward_review` as authoritative coverage input:
preserve exact `R-###`, `AC-###`, `D-###`, `INV-###`, `TASK-###`, and
`EVIDENCE-###` identities, and surface any missing task, evidence, or invariant
mapping as a coverage gap. Test planning and execution may attach current run
evidence, but they do not renumber or silently replace approved identities.
For plan-backed work, also read `_refs/shared/validation-map.md`; it turns the
risk choices below into the single approved row-level validation authority.

## Risk matrix

Choose tests from observable risk rather than a fixed stack checklist.

| Risk | Prefer | Add when applicable |
|---|---|---|
| Pure transformation or branch logic | unit | property/boundary cases |
| Rendering and interaction | component | accessibility and keyboard cases |
| Adapter, database, queue, or external boundary | integration | failure, retry, and idempotency |
| HTTP contract or authorization | API e2e | server-side denial and tenant isolation |
| Critical user journey | browser e2e | real UI auth and cross-page state |
| Requirement sign-off | UAT | evidence link or explicit manual result |
| Guide screenshot | `ui-evidence-capture` | provenance, PII screening, artifact closure |

## Risk-to-test adequacy

Trace the finding or changed behavior to its trigger, expected failure, assertion,
case ID and exact command on the current revision/diff. Use the smallest layer
that observes the consequence. A formatting-only change with no behavior risk
needs no new tests.

- **Complete data.** Determine the effective bound `N`, including configured
  caps and server clamps. Check the exact results, last record and order at
  N-1, N and N+1. Exercise continuation and later-page errors. A correct
  page size alone proves only the request shape.
- **Protection.** Call the real enforcement boundary with unauthenticated,
  wrong permission, wrong owner and cross-tenant identities. Keep a permitted
  identity as a control. A hidden control proves only UI visibility.
- **Sensitivity.** For a targeted mutation that removes continuation or
  enforcement, confirm that the relevant behavior assertion fails. An import,
  build or setup failure leaves this check unproved.

Distinguish unit/contract results, executable fixture/integration runs and
fresh reviewer evidence. Preserve negative controls and current case/run IDs.
Unknown or stale results remain evidence gaps.

## Coverage matrix

For plan-backed work, create `coverage_matrix` only by exact runtime projection
of `plan_context.validation_map`:

```yaml
validation_map: <exact approved plan_context.validation_map>
coverage_matrix: <projectCoverageMatrix(validation_map) without edits>
```

Use `_refs/shared/validation-map.mjs`; do not merge, drop, infer, or rewrite rows
at test time. Every in-scope AC or material risk needs a status.
`not-applicable` and `deferred` require a rationale. Do not invent a numeric
coverage threshold. If the project already enforces one, preserve it and report
the discovered source.

Coverage reports are fresh only when tied to the current
`associated_HEAD_or_diff`, command, workspace, and runner configuration.

## Status rules

- A planned case is not authored.
- An authored test is not executable proof.
- Written does not mean executed.
- Executed does not mean passed.
- A passing command does not cover requirements absent from the matrix.
- A stale report is historical context, never current verification.
- A blocked test records the blocker and skipped commands; it is not a failure.

## Parallel ownership

Partition by module or non-overlapping test path. Assign exactly one coordinator
as writer for shared runner configuration, persona catalogs, environment
manifests, global setup, snapshots, and aggregate reports. Workers must not edit
shared configuration or shared `.sdcorejs` summary/persona/memory/backlog
artifacts. Assign one auth setup writer per persona/environment state.
The coordinator merges case IDs, coverage rows, run IDs, artifact contexts, and
shared configuration after deterministic fan-in without dropping prior
evidence. Global verification and any Git handoff happen only after fan-in.
