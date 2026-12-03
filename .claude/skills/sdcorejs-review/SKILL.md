---
name: sdcorejs-review
description: Read-only code and artifact reviews on every registry track. Use for scoped findings or an audit of architecture, consistency, security, performance or accessibility. Built-in scoring covers current and legacy Core UI Angular. Checks parallel opportunities for substantial independent scopes. Runtime-localized.
allowed-tools: AskUserQuestion, Bash, Glob, Grep, Read, TodoWrite
metadata:
  author: "SDCoreJS <19191193+sdcorejs@users.noreply.github.com>"
---

<!-- claude-adapter: generated from required-actions; do not edit mirror by hand -->

**Path resolution:** Resolve `../../_refs/...` relative to this `SKILL.md`. Resolve another SDCoreJS skill by opening the sibling folder `../<skill-name>/SKILL.md`.


# Review

Select the scope and requested dimensions before opening references. Direct
review defaults to strict read-only. Return findings in chat. Source edits and
repair belong to a separately authorized workflow.

| Request | First action |
|---|---|
| Bounded code, such as “review this diff” | Inspect every file in the named scope or selected diff, then relevant callers and tests. Use applicable checks in `../../_refs/shared/review-code.md` for generic or plain code. Return a compact `quick-table` or `table` report. |
| Named dimension, full audit or site audit | Keep the requested dimensions. A security review starts with `../../_refs/shared/review-security.md`. Use `../../_refs/shared/review-workflow.md#profiles-and-dimensions` when classifying a specialized scope. |
| Scored review | Use `../../_refs/angular/review-code.md` for `core-ui-angular` or `legacy-core-ui-angular`. Else use an applicable repository-defined rubric. Without a rubric explain the limit and continue in table mode unless the user asked to stop. |
| Governed review, including a finish gate or a request to verify approved decisions | Open `../../_refs/shared/review-workflow.md#governed-evidence` and read the section headed `## Governed evidence`, even on a one-line diff. Report missing or stale required evidence as a finding. |

A governed relationship applies in any presentation mode. Resolve the artifact
track and `review_profile` from `../../_refs/shared/system-registry.json`. Detect
`track_profile` from the actual packages and conventions. For a specialized
profile choose its dimension reference in `../../_refs/shared/review-workflow.md#profile-references`.
Plain Angular, NestJS and Next.js use their installed stack. A
generic change needs only the relevant shared checks. Use current files,
diffs, failing tests and explicit corrections first. For an unclear scope or
missing project context use `../../_refs/shared/review-workflow.md#scope-and-project-evidence`.
Apply the JIT triggers in `../../_refs/shared/runtime-protocols.md`.

## Risk baseline

Before reporting findings, use `requiredRiskCategories` in
`../../_refs/shared/review-risk-contract.mjs` for the exact dimensions. Every new
review emits `review_baseline_version: 1` and a `risk_assessment`, even on one
line. Invoke the installed validators directly. Code needs seven rows for
naming, routing, protection, screen patterns,
hardcoded assumptions, data completeness and test adequacy. Security alone
needs two for protection and test adequacy. Inspect the changed behavior,
its producers/consumers, comparable peers and assertions needed to prove it.
Bind each checked row to the owner, revision, diff, source line and rule.
When several categories share a line and rule, identify what that line proves for each one.
Record a reason for `not-applicable`, `no-evidence` or `gap`. For row fields
and finding links see `../../_refs/shared/review-code.md#evidence-backed-risk-baseline`.

## Additional reads when applicable

- When a spec, plan or upstream workflow requires decision coverage, use
  `../../_refs/shared/decision-coverage.md` for `decision_coverage` and
  `goal_backward_review`. For mapped cases or approved acceptance evidence use
  `../../_refs/shared/validation-map.md`. Follow the governed section for required
  architecture or convergence. Identify the missing contract, case or
  invariant when a comparison cannot be made.
- For changed names, routes or convention boundaries, compare authoritative
  rules and semantic neighbors. Use `../../_refs/shared/review-workflow.md#conventions`
  when loading project conventions or reporting drift. Optional summary or
  convention data may be absent. Use targeted reads and report material gaps.
- For current test evidence, `test_context` or a UI/UX audit, use
  `../../_refs/shared/review-workflow.md#test-and-ui-evidence`. For UI scope, inspect
  applicable rendered observations through `../../_refs/shared/ui-self-review.md`.
  Frontend architecture comparison applies to frontend `code`, `architecture` or `ALL` scope.
  For specialized profiles, `ai_agent_context` or `simplify_context`, open the
  matching section in that workflow. For PRD, stories, AC or UAT apply
  `../../_refs/product/requirements-quality.md`.
- With two or more substantial independent review domains, apply
  `assessReadOnlyOpportunity` as directed in
  `../../_refs/shared/review-workflow.md#independent-review-check`. Keep shared
  invariants with the owner and respect sequential/no-agent choices.
- Use scoped read-only probes discovered from the local tools and scripts.
  Redact secret values from commands, findings and reports. For probe selection
  or sensitive evidence, use `../../_refs/shared/review-workflow.md#probes-and-redaction`.

## Findings and handoff

Give each finding a stable ID, severity, gate, dimension, exact locator,
observed evidence, impact, suggested action and repair tier. Validate with
`evaluateReviewContract` in `../../_refs/shared/review-contract.mjs`. A bounded
report shows actionable findings and material gaps, including skipped probes
and unavailable evidence. A clean report says what was inspected and verified.
Keep every baseline row in the internal record. Unknown or incomplete coverage
prevents a reviewed-complete claim.

Use `../../_refs/shared/review-output.md` for the structured report, scored output or
a Ship/Repair handoff. Pass the complete validated `review_context` through
`context.pass` or the validated portable handoff. The caller owns the
finish-gate tail. Do not auto-run `sdcorejs-repair-loop` from direct review.

## Save a report

Only an explicit request to persist the report authorizes this step. Apply
`../../_refs/shared/artifact-lifecycle.md` and resolve `artifact.write` with
`resolveAction` in `../../_refs/harness/runtime-policy.mjs` using the installed
`../../_refs/harness/capability-contract.json`, live action overrides and observed
`runtimeCapabilities.artifact_write` (`unknown` when unobserved). On native
support use the host's normal permission flow. Write only the authorized report
in its owning repository and verify the saved path. Classify it in
`artifact_context` using its actual relationship
to the change. If capability is unknown, unavailable or denied, including a
refusal at the write itself, return the report as Markdown in chat and state
that it was not saved. A report request never authorizes source, conventions,
summary, task or memory changes.
