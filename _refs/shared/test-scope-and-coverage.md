# Test Scope and Coverage

## Contents

- [Scope inputs](#scope-inputs)
- [Risk matrix](#risk-matrix)
- [Risk-to-test adequacy](#risk-to-test-adequacy)
- [Coverage matrix](#coverage-matrix)
- [Status rules](#status-rules)
- [Parallel ownership](#parallel-ownership)

## Scope inputs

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

For a finding or a small fix, trace the actual trigger to the smallest layer
that observes its consequence. Record the requirement or finding, expected
failure, relevant assertion, case ID, exact command and current revision/diff.
Use the existing test context, coverage statuses, evidence classes and approved
validation-map identities where applicable. A formatting-only change with no
behavior risk needs no new test.

- **Data completeness.** Derive the effective cap N, including configured caps
  and server clamps. Check exact result sets, order and final IDs at N-1, N
  and N+1. Use a dataset beyond the bound and exercise continuation and later-page errors. A page-size assertion
  or an unrelated green suite cannot prove delivery of every record.
- **Protection.** Exercise the real server/API enforcement boundary as an
  unauthenticated actor and with the wrong permission, owner and tenant.
  Hidden or disabled UI only proves visibility. Preserve the negative controls.
- **Mutation evidence.** For continuation or enforcement findings, confirm that a
  targeted mutation removing the relevant behavior fails the proving assertion.
  A setup/import/build failure cannot establish that the test detected the defect.
  Keep unit/contract, executable fixture/integration and fresh reviewer evidence
  distinct. Treat unknown or stale runs as gaps.

## Coverage matrix

For an approved plan, read [`_refs/shared/decision-coverage.md`](decision-coverage.md) and retain
the authoritative `decision_coverage` and `goal_backward_review` with exact
`R-###`, `AC-###`, `D-###`, `INV-###`, `TASK-###` and `EVIDENCE-###` IDs.
Report missing task, evidence or invariant mappings as gaps. Attach current
evidence without renumbering or replacing approved identities. The
[validation map](validation-map.md) is the single approved row-level authority.

For plan-backed work, create `coverage_matrix` only by exact runtime projection
of `plan_context.validation_map`:

```yaml
validation_map: <exact approved plan_context.validation_map>
coverage_matrix: <projectCoverageMatrix(validation_map) without edits>
```

Use the [validation map projection](validation-map.mjs). Preserve every approved
row exactly at test time. Every in-scope AC or material risk needs a status.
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
