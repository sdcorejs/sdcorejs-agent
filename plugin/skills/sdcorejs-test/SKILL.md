---
name: sdcorejs-test
description: Requirement-driven test executor for planning, authoring, running, TDD, UAT, test coverage analysis, authenticated browser testing, and verified UI evidence across existing project stacks. Use for direct test work; route product requirement/traceability coverage without test work to sdcorejs-product, debugging fixes to sdcorejs-debug, and guide or screenshot documentation to sdcorejs-documentation. Runtime-localized.
allowed-tools: AskUserQuestion, Bash, Edit, Glob, Grep, Read, TodoWrite, Write
---

<!-- claude-adapter: generated from required-actions; do not edit mirror by hand -->

**Path resolution:** Resolve `../../_refs/...` relative to this `SKILL.md`. Resolve another SDCoreJS skill by opening the sibling folder `../<skill-name>/SKILL.md`.


# Test Track

## Purpose and ownership

Choose the requested test action and scope before loading its references. Localize results to the user. Keep commands, identifiers and schema keys exact. Test must not invoke Git without separate scoped authority.

## Choose an action

Pick exactly one public action:

| `test_action` | Boundary |
|---|---|
| `run-only` | Discover and run existing commands; no edits. |
| `write-tests` | Edit scoped tests/fixtures; discovery only, no run. |
| `write-and-run` | Edit scoped tests, then run focused discovered commands. |
| `test-plan-readonly` | Read-only risk, case, and command plan. |
| `coverage-audit` | Read-only current coverage and requirement gaps unless tests are requested. |
| `uat-cases` | Produce requested UAT cases/checklists; no source implementation. |
| `tdd-red` | Write the smallest failing test and prove RED; no production code. |
| `tdd-cycle` | RED, minimal GREEN implementation, then refactor and verify. |
| `failing-output-triage` | Explain/classify sanitized output without edits. |
| `debug-handoff` | Stop and transfer fix/root-cause work to `sdcorejs-debug`. |

`ui-evidence-capture` is a direct/internal evidence action for documentation,
ship, or an explicit capture request. It is not a general routing target.

Requests to debug, fix, repair, investigate, or root-cause a failing test select
`debug-handoff`. Pass the smallest reproduction plus current `test_context`,
`test_status`, and `test_evidence`.

## Choose the workflow

Use the local paths below for one existing isolated unit test or a supplied failure log, with no governed acceptance or downstream evidence request. Check scope from the current request and available repository and runner evidence. An expected but missing plan, uncertain ownership, shared environment, UI, auth, persistent data, external effects or multiple repositories requires the full workflow. A short request can still have these effects.

### One existing local unit test

Read `../../_refs/shared/test-command-discovery.md` and `../../_refs/shared/test-environment-guard.md`. Identify the owning repository, file, command source, cwd, runner/config and local environment. Verify the selected command actually targets that unit and inspect its setup. If it starts an app, installs tools, changes persistent state or includes other targets, use the full workflow with the existing scope of authority. An unresolved command stays unrun.

Before running, retain `test_context` v2 with the observed owner, revision/diff, scope, runner, environment and execution plan. Keep `test_status` separate. Append the actual command, exit, case IDs, redacted result, skips and available source/config/environment fingerprints to `test_evidence` v2. Return the command, cwd, outcome and any blocker. Report the unit result for its observed scope.

### Explain supplied output

Classify the first useful failure from the sanitized input. Quote the failing case or assertion and identify missing context. Leave execution `not-run` for this action. Attribute any prior output to its source. Missing command, exit, environment or revision stays unknown. Do not run commands, start the app, edit files or create a delivery claim. If the user asks for a fix, transfer the available evidence to Debug.

## Planning, delivery and other test work

For material UI work, verify the running screen against `../../_refs/shared/ui-self-review.md`.

Read `../../_refs/shared/test-workflow.md` for all remaining actions, or when promoting a local result for Review, Product, Ship or another consumer. Preserve the exact command, owner, revision, run/case identity, execution status and environment. Open `../../_refs/shared/test-context.md` for the typed handoff and pass v2 context, status and evidence through `context.pass`. Reuse observations while current, rerun under existing authority when needed, or report missing proof. Never infer an approved plan/map from a passing local unit or a supplied log. For governed acceptance use `../../_refs/shared/validation-map.md` and the existing `convergence_evidence_refs`.

For AI-agent, Simplify or parallel handoffs, load the matching section in `../../_refs/shared/test-downstream-context.md`. When creating durable artifacts, apply `../../_refs/shared/artifact-lifecycle.md` and emit `artifact_context`. Read-only actions leave the repository untouched. Follow `../../_refs/shared/runtime-protocols.md` at the applicable runtime transitions.

## Prove the affected risk

When testing review or a small fix, map the actual failure trigger to the smallest
layer that observes its consequence. Reuse the approved validation-map and test
context; do not introduce a parallel coverage enum. For complete-data claims,
derive the effective cap N and assert exact results/final IDs at N-1, N and N+1,
including configured caps, server clamps and later-page errors.
For protection, call the real enforcement boundary with unauthenticated, wrong
permission, wrong owner and cross-tenant identities. UI visibility is not denial.
A targeted mutation removing continuation or enforcement must fail the relevant
assertion, not an import/build/setup step. Preserve negative controls, current
revision/diff, exact command and test case IDs. Do not require new tests for a
formatting-only change with no behavior risk.
