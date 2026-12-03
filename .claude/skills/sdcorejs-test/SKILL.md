---
name: sdcorejs-test
description: Requirement-driven test executor for planning, authoring, running, TDD, UAT, test coverage analysis, authenticated browser testing, and verified UI evidence across existing project stacks. Use for direct test work; route product requirement/traceability coverage without test work to sdcorejs-product, debugging fixes to sdcorejs-debug, and guide or screenshot documentation to sdcorejs-documentation. Runtime-localized.
allowed-tools: AskUserQuestion, Bash, Edit, Glob, Grep, Read, TodoWrite, Write
metadata:
  author: "SDCoreJS <19191193+sdcorejs@users.noreply.github.com>"
---

<!-- claude-adapter: generated from required-actions; do not edit mirror by hand -->

**Path resolution:** Resolve `../../_refs/...` relative to this `SKILL.md`. Resolve another SDCoreJS skill by opening the sibling folder `../<skill-name>/SKILL.md`.


# Test Track

Choose one `test_action` from the request before opening project files or workflow
references. Resolve each Markdown link from the directory of the file containing it.
Preserve the leading `..` segments in installed links. Resolve shared references
from the installed file even when running tests from the consuming project's cwd.
If a required reference cannot be read, stop the affected action and report the
missing path before running a command, starting a service or editing a file.

| `test_action` | Example request | Permitted work |
|---|---|---|
| `run-only` | Run the existing pricing unit tests. | Discover and run the requested existing command. Leave source and test files untouched. |
| `failing-output-triage` | Explain the failure in this pasted test log. | Classify the supplied sanitized output and stop. |
| `test-plan-readonly` | What should we test before changing checkout? | Propose risks, cases, and discovered commands for future work. |
| `coverage-audit` | Which checkout risks are already covered? | Compare existing cases and current evidence with requirements. Report gaps and stale proof. |
| `uat-cases` | Give our acceptance testers a checkout checklist. | Write manual steps, expected results and sign-off criteria. Human execution needs separate evidence. |
| `write-tests` | Add a test for a rejected coupon. | Edit scoped tests or fixtures. Discover commands without running them. |
| `write-and-run` | Add the coupon test and run it. | Edit scoped tests, then run the focused verified command. |
| `tdd-red` | Prove the missing refund rule with a failing test. | Write one case and demonstrate the intended RED. |
| `tdd-cycle` | Implement the refund rule using TDD. | Prove RED, make the authorized minimal production change, verify GREEN and refactor. |
| `debug-handoff` | Investigate and fix this failing login test. | Give `sdcorejs-debug` the smallest reproduction and available test context, status and evidence. |

For pasted output, identify the failing case or setup step, quote only the first
useful redacted error, and distinguish observation from an unknown cause. Use the
log alone. Skip repository discovery, command execution, installation, startup
and edits. Report the supplied failure as an observation. A new run needs its own request.

## Standalone local unit run

Take this path when the request itself calls for one existing local unit suite
and discovery confirms that scope. Use the matching workflow below for approved
plans, acceptance or Ship requests, unresolved ownership, protected behavior,
fixture or persistent data changes, external effects or required services. Missing plan fields alone never establish standalone scope.

1. Read [command discovery](../../_refs/shared/test-command-discovery.md) and the
   [environment guard](../../_refs/shared/test-environment-guard.md). Verify the owning
   project, revision/diff, runner, exact existing command and cwd. Inspect its
   wrappers, pre/post hooks, setup, writes, network and external effects.
   Hold execution on unresolved scope, unsafe effects or an unreadable guard.
   Block unknown/production state changes. Explicit production smoke uses the guarded workflow.
2. Use the [standalone local unit run contract](../../_refs/shared/test-context.md#standalone-local-unit-run)
   for v2 `test_context`, `test_status` and `test_evidence`. Set
   `classification.evidence_scope` to `local-run` for this verified scope.
   Run the narrowest relevant command from the owning cwd. Report its exact
   exit status, redacted result, skips and blockers. A skipped run supplies no passing evidence.
   Pass current owner, source, config, environment and result identity to the
   consumer. Keep optional plan/map fields absent or empty as permitted.
   Local execution establishes only the observed unit result.

## Other actions

- For planning, authoring, gap analysis, UAT or evidence for a finding, select
  the observable risk and proving layer in [test scope and coverage](../../_refs/shared/test-scope-and-coverage.md).
  Read-only planning and audits stop with their report. Deliver UAT cases in the
  requested medium, recording a manual result only after the tester supplies it.
- For authoring, TDD, runtime-dependent or broader runs, governed work, or
  `ui-evidence-capture` (a direct/internal evidence action), use the matching
  sections of the [test action workflow](../../_refs/shared/test-action-workflow.md).
  An approved validation map also requires the [validation map contract](../../_refs/shared/validation-map.md).
- For affected screens/fixtures, use [UI self-review](../../_refs/shared/ui-self-review.md)
  and return `test_evidence.ui_self_review`. For AI-agent, simplification or
  parallel/delegated results, use the corresponding [downstream contract](../../_refs/shared/test-downstream-context.md).
- Apply [runtime protocols](../../_refs/shared/runtime-protocols.md) when their triggers apply.
  Missing or stale summary never blocks testing. Prefer the current request and evidence.
  For durable evidence or documentation assets apply [artifact lifecycle](../../_refs/shared/artifact-lifecycle.md)
  and return `artifact_context`. Read-only actions leave `.sdcorejs` untouched.
  `sdcorejs-documentation` owns guide prose and image placement. Localize runtime
  prose and preserve schema keys, commands and identifiers.
- Bind evidence to current source with an authorized read-only revision/diff lookup.
  Git writes and Git workflow actions require separate scoped authority.
