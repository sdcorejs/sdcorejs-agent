# Test action workflow

Use the sections that apply to the selected action. A pasted-log explanation
stops in the entrypoint. The entrypoint also handles a single existing standalone
unit suite in a verified local environment. Follow links relative to the file
containing them.

## Contents

- [Execution preflight](#execution-preflight)
- [Select the project and test level](#select-the-project-and-test-level)
- [Guard runtime, authentication and data](#guard-runtime-authentication-and-data)
- [Governed evidence](#governed-evidence)
- [Module ownership](#module-ownership)
- [TDD ledger](#tdd-ledger)
- [Direct invocation tail](#direct-invocation-tail)

## Execution preflight

Apply [project context](project-context.md) to the current request, source, diff,
requirements, output and failures. Use targeted reads or a scoped code map when
the summary is absent or stale. It grants no refresh authority. Use [task progress](tasklist.md)
for non-trivial work, [persona](persona.md) for relevant project personas and
[user choices](user-choice-prompt.md) for real approvals or choices.

Before authoring, select the risk and smallest proving layer in [test scope and
coverage](test-scope-and-coverage.md) and apply [testing principles](testing-philosophy.md).
Before edits or execution, build the applicable v2 [test context, status and
evidence](test-context.md). Bind classification, owner, revision/diff, target,
runner/config/cwd, environment/write policy, auth and data ownership/cleanup,
and planned commands/writes. Track planning, authoring, executability, execution,
result, evidence and documentation independently. Pass full typed context to
its consumer, or use its validated portable form. Localize the user-facing summary.

Use [command discovery](test-command-discovery.md) for requested command planning
and execution. Never invent a command, package manager, threshold, service,
seed, browser install, auth bypass or database reset. Retain the existing runner
and supported filter. Run the narrowest relevant command first and broaden only
when required. Record skipped commands and blockers when unresolved.

## Select the project and test level

Identify the `stack_profile` from dependencies, workspace layout, tests,
configuration and approved requirements. Set repository kind independently to
`single-app`, `monorepo`, `multi-project`, `test-only` or `unknown`. Find the behavior
owner and command cwd. Component tests stay with their project. Shared cross-stack
E2E can use an existing shared test project when it owns the behavior.

| Profile | When to load level-specific guidance |
|---|---|
| `core-ui-angular` / `legacy-core-ui-angular` | Angular using `@sdcorejs/angular` / `@sd-angular/core`. Open the matching [unit](../angular/test-unit.md), [integration](../angular/test-integration.md) or [E2E](../angular/test-e2e.md) reference. |
| `sdcorejs-nestjs` | NestJS with detected SDCoreJS conventions. Open the matching [unit](../nestjs/test-unit.md), [integration](../nestjs/test-integration.md) or [E2E](../nestjs/test-e2e.md) reference. |
| `nextjs-build-website` | Use the [website E2E reference](../nextjs/build-website/test-e2e.md) for that detected or approved profile and level. |
| `plain-angular`, `plain-nestjs`, `plain-nextjs` | Without the respective pack conventions, use the [generic reference](test-generic.md). |
| `react-vite`, `react-cra`, `react-next-generic`, `general` | Use that same generic reference for Vite, Create React App, plain Next.js React components, and other ecosystems including Python, Java, .NET, Go and Rust. |

Use [Robot conventions](../angular/e2e-robot-conventions.md) for a detected
Robot project, or the [Playwright reference](test-playwright.md) for a detected
or approved Playwright run. Installed browser tooling alone does not select the
browser runner for unit work.

## Guard runtime, authentication and data

Read the [environment guard](test-environment-guard.md) before edits or commands.
Stop the affected action if a required guard is unreadable or its preconditions
are unresolved. Validate credential key references without reading or printing
secret values. For protected behavior, apply [auth and personas](test-auth-personas.md).
For tests creating or mutating fixtures, accounts or persistent state, use the
[data lifecycle](test-data-lifecycle.md). Prove run ownership and idempotent
cleanup before writes. Block unsafe staging/production effects and real email,
SMS or payments. Unknown environments block state changes. Explicitly requested
production smoke must be scoped, read-only, rate-safe and free of sensitive capture.

For runtime-dependent execution, follow [Explore environment setup](explore-env-setup-actions.md)
on the owning local app. Necessary dependency preparation and startup reuse
existing authority covering their effects. Reuse a healthy matching instance
or the runner's configured server lifecycle. Report blockers for unrelated
listeners. Read-only actions cannot start services or install dependencies.
Server readiness alone cannot establish behavior.

For capture, reuse the existing runner under [UI evidence](test-ui-evidence.md).
Retain verified provenance or classify the capture as diagnostic/local-only.
When an agreed UI handoff applies, use [UI handoff fidelity](ui-handoff-fidelity.md).
For affected screen/fixture pairs, pass [current observations](ui-self-review.md)
to Ship in `test_evidence.ui_self_review`.

## Governed evidence

Use the exact approved `plan_context.validation_map` and its unedited
`projectCoverageMatrix` runtime projection. Preserve approved decision,
goal-backward and architecture context, identities and validation obligations
under [scope and coverage](test-scope-and-coverage.md) and the [validation map](validation-map.md).
Missing required plan inputs block governed proof. Never substitute local-run
status or manufacture a map. Use [project blueprint](project-blueprint.md) and
`selectBehavioralE2E` for changed user journeys, API contracts, CLI flows and
background jobs. Pure logic or documentation-only work needs a suitable check
and an explicit exception reason. Preserve each accepted AC evidence class.

Record actual commands, exact exit codes, case IDs, revision, environment and
sanitized proof. Append runs/cases, explicit skipped commands and applicable
captures with `redactions_applied: true`. Use the [validation evaluator](validation-map.mjs)
to call `evaluateValidationEvidence` and emit `convergence_evidence_refs`
only from current validated approved row IDs. At governed convergence, apply
the [convergence contract](convergence-contract.md) and execute its
[validators](convergence-contract.mjs). Read implementation details only for a validator issue.
Product consumes the same verified evidence. Keep downloaded ticket reference
images separate from real UI evidence. A screenshot or authored case alone
cannot establish a passing result.

## Module ownership

When topology includes modules, nested repositories or submodules, apply the
[module E2E contract](module-e2e-contract.md) and execute its [validators](module-e2e-contract.mjs).
Module behavior owns its tests, fixtures, page objects, selectors, personas and
data contracts in the module repository. Portal-shell behavior stays in the
portal. Cross-module behavior needs an explicit integration owner. Portal may
discover, run or aggregate a module suite. It cannot copy the suite or take over
when the module is missing or non-writable.

Bind owner repository/module, execution host, source fingerprint/revision map,
evidence class, artifact hashes, actual command and portal/module/pinned revisions.
Keep `PASSED`, `FAILED`, `SKIPPED`, `NOT RUN` and `NOT APPLICABLE` distinct.
Only current `full-e2e` satisfies a required module release check.

## TDD ledger

Follow the [TDD cycle and ledger](tdd.md) for `tdd-red` or `tdd-cycle`. Record
case ID, requirement/risk, RED command and intended failure, GREEN command/result,
refactor result and associated diff. Compile, configuration and environment
failures block RED. Production edits require the scoped TDD cycle and write
authority. Hand source failures outside it to `sdcorejs-debug`.

## Direct invocation tail

1. Finalize v2 `test_context`, independent `test_status`, append-oriented
   `test_evidence` and focused verification permitted by the action. Emit
   `ui_capture_context` only after the internal capture action actually ran.
2. Apply the [documentation gate](../documentation/gate.md) only when requested
   or when a reusable harness, user-visible flow evidence or documentation-relevant
   behavior was introduced. With approval, hand guide prose to `sdcorejs-documentation`
   and real screenshot requests to `ui-evidence-capture`.
3. Retain a change-scoped record only for durable decisions or evidence.
   Shared backlog/memory writes belong to the sequential or integration owner
   with durable knowledge to retain. Read-only work stops with runtime context.
4. For approved AC/plan/ledger work pass current evidence to
   `sdcorejs-ship (verify-before-done)` and then its final read-only
   `branch-ready` gate. A later write invalidates that gate.
