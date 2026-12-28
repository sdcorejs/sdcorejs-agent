---
name: sdcorejs-test
description: Use for module E2E ownership questions and to plan, write or run tests, including write-only requests, TDD, UAT, coverage analysis, authenticated browser tests and verified UI evidence. Route failure diagnosis to sdcorejs-debug.
allowed-tools: AskUserQuestion, Bash, Edit, Glob, Grep, Read, TodoWrite, Write
metadata:
  author: "SDCoreJS <19191193+sdcorejs@users.noreply.github.com>"
---

<!-- claude-adapter: generated from required-actions; do not edit mirror by hand -->

**Path resolution:** Resolve `../../_refs/...` relative to this `SKILL.md`. Resolve another SDCoreJS skill by opening the sibling folder `../<skill-name>/SKILL.md`.


# Test Track

## Worked example

**Request** — “Add and run a regression test for the Save action when a request is already pending.”

**Expected response** — Exercise the public form. Trigger two rapid submissions and assert one request, disabled state during the request and recovery after rejection. Repeat with a denied user and assert no request. Report the actual case names and command exit status.

### Related requests

- “Run only the existing authentication tests.” Use the repository filter and report selected cases and failures. Do not edit the tests.
- “Write a UAT checklist for the refund limit.” Return input amounts below, at and above the threshold with the expected visible result for each role.

### Troubleshooting

- A test filter selects zero cases. Compare the configured test root with the supplied path, list the package tests and rerun the exact selected case. Confirm its name appears in the result.
- A browser fixture opens the login page. Verify the target origin and authorized fixture role. Request fresh authorized setup if unavailable. Keep the protected behavior unverified.
- A rapid-click case times out. Record the last observed state and pending request count. Run the isolated case with the same timeout to distinguish a setup failure from an application failure. Preserve the assertion.

## Purpose and ownership

Apply `../../_refs/shared/project-context.md#selective-memory-retrieval` once before selecting coverage.

Resolve E2E ownership before choosing a test directory. Use
`resolveE2EAuthoringOwner` in `../../_refs/shared/module-e2e-contract.mjs`.
Only the module repository owns its tests and fixtures. A portal may run
them but must never host a fallback copy, even as the only writable runner.
Apply this also to location questions. If the module checkout is missing,
ambiguous or read-only, report **blocked** with no write target and request
the writable owner checkout. Portal-shell tests stay in the portal.
Cross-module tests require an explicit integration owner.

Choose the requested test action and scope before loading its references. Localize results to the user. Keep commands, identifiers and schema keys exact. Test must not invoke Git without separate scoped authority.

## Choose an action

Choose the requested output and respect any limit on running commands or editing files. If two actions would produce different results and the request leaves that choice open, ask one focused question.

| `test_action` | Boundary | Example request |
|---|---|---|
| `run-only` | Run existing tests and return the result. | Run the existing invoice unit tests. |
| `write-tests` | Edit scoped tests or fixtures, confirm the edit, and leave execution to the user. | Add invoice tests for zero totals. I’ll run them myself. |
| `write-and-run` | Edit scoped tests, execute them and report the result. | Add invoice tests for zero totals and run them. |
| `test-plan-readonly` | Plan future coverage, risks and commands in the response. | Which invoice cases should we test next, and how? |
| `coverage-audit` | Compare existing tests and evidence with expected behavior. | Which invoice rules do our current tests leave uncovered? |
| `uat-cases` | Deliver human acceptance steps and expected results. | Give billing staff a UAT checklist they can follow before sign-off. |
| `tdd-red` | Write a test and prove it fails for the intended behavior. | Show the failing rounding test and stop there. |
| `tdd-cycle` | Prove RED, implement minimal GREEN, then refactor and verify. | Start with a failing rounding test, make it pass and tidy up. |
| `failing-output-triage` | Explain the supplied sanitized failure. | Explain the assertion in this invoice test log. |
| `debug-handoff` | Transfer root-cause investigation or repair to `sdcorejs-debug`. | Investigate why the invoice test fails and fix the cause. |

`ui-evidence-capture` is a direct/internal evidence action for documentation,
ship, or an explicit capture request. It is not a general routing target.

At direct or planned completion for a ticket, use `completeTicketWork`
from `../../_refs/harness/communication-economy.mjs`. Reuse verified, current
browser captures or observe missing states when authorized. Pass sanitized
test results, environment, screen, state and gaps to Product regardless of
ticket status. A design reference or empty screen cannot prove a completed
business action. Do not change data or request broader access for a capture.

Requests to debug, fix, repair, investigate, or root-cause a failing test select
`debug-handoff`. Pass the smallest reproduction plus current `test_context`,
`test_status`, and `test_evidence`.

### Confirm test edits

Before editing, read each authorized target's starting contents or absence, including any existing user changes. After the last write, read back that path and compare it with its starting state. Locate the requested assertion or fixture change in the actual file. This works for new, untracked and non-Git files. With scoped Git authority, a path-limited diff can help identify the change.

If coverage was already present, identify it and report that no new edit was needed. If the intended edit is missing, finish it within scope and check again. If the change cannot be confirmed, report it as unverified. For `write-tests`, keep execution `not-run` even after verifying the file.

## Choose the workflow

Use the local paths below for one existing isolated unit test or a supplied failure log, with no governed acceptance or downstream evidence request. Check scope from the current request and available repository and runner evidence. An expected but missing plan, uncertain ownership, shared environment, UI, auth, persistent data, external effects or multiple repositories requires the full workflow. A short request can still have these effects.

### One existing local unit test

Read `../../_refs/shared/test-command-discovery.md` and `../../_refs/shared/test-environment-guard.md`. Identify the owning repository, file, command source, cwd, runner/config and local environment. Verify the selected command actually targets that unit and inspect its setup. If it starts an app, installs tools, changes persistent state or includes other targets, use the full workflow with the existing scope of authority. An unresolved command stays unrun.

Before running, retain `test_context` v2 with the observed owner, revision/diff, scope, runner, environment and execution plan. Keep `test_status` separate. Append the actual command, exit, case IDs, redacted result, skips and available source/config/environment fingerprints to `test_evidence` v2. Return the command, cwd, outcome and any blocker. Report the unit result for its observed scope.

### Explain supplied output

Classify the first useful failure from the sanitized input. Quote the failing case or assertion and identify missing context. Leave execution `not-run` for this action. Attribute any prior output to its source. Missing command, exit, environment or revision stays unknown. Do not run commands, start the app, edit files or create a delivery claim. If the user asks for a fix, transfer the available evidence to Debug.

## Planning, delivery and other test work

For UI controls, use `../../_refs/shared/ui-reuse.md` to compare permissions, timing,
focus and interaction behavior before and after replacement.

For example, after changing a submit control, compare event order and
propagation, native form submission, single and rapid activations, pending
and disabled states, keyboard input, focus return, access checks and audit
counts. A second save is a failure. Reproduce it with the original
assertions and withhold acceptance until the cause is fixed and retested.
State which failing test and assertion must remain intact in the handoff.

For material UI work, verify the running screen against `../../_refs/shared/ui-self-review.md`.

Read `../../_refs/shared/test-workflow.md` for all remaining actions, or when promoting a local result for Review, Product, Ship or another consumer. Preserve the exact command, owner, revision, run/case identity, execution status and environment. Open `../../_refs/shared/test-context.md` for the typed handoff and pass v2 context, status and evidence through `context.pass`. Reuse observations while current, rerun under existing authority when needed, or report missing proof. Never infer an approved plan/map from a passing local unit or a supplied log. For governed acceptance use `../../_refs/shared/validation-map.md` and the existing `convergence_evidence_refs`.

For AI-agent, Simplify or parallel handoffs, load the matching section in `../../_refs/shared/test-downstream-context.md`. When creating durable artifacts, apply `../../_refs/shared/artifact-lifecycle.md` and emit `artifact_context`. Read-only actions leave the repository untouched. Follow `../../_refs/shared/runtime-protocols.md` at the applicable runtime transitions.
