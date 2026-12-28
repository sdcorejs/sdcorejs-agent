---
name: sdcorejs-review
description: Use for read-only reviews of code, diffs, UI changes or artifacts. For a review request, open this SKILL.md before answering, including short questions, pasted evidence and single-dimension checks. Enforce the requested scope for correctness, accessibility, consistency, performance or security findings. Scoring uses a Core UI Angular or repo-defined rubric. No automatic repair or release approval.
allowed-tools: AskUserQuestion, Bash, Glob, Grep, Read, TodoWrite, Write
metadata:
  author: "SDCoreJS <19191193+sdcorejs@users.noreply.github.com>"
---

<!-- claude-adapter: generated from required-actions; do not edit mirror by hand -->

**Path resolution:** Resolve `../../_refs/...` relative to this `SKILL.md`. Resolve another SDCoreJS skill by opening the sibling folder `../<skill-name>/SKILL.md`.


# Review (profile + dimension aware)

## First choose the evidence and scope

Limit findings, checks and progress to the requested dimension and permitted evidence.

An observed pattern is an advisory `CONVENTION_CANDIDATE`. Never auto-repair
it. Blocking requires separate proof of a defect or breach of an accepted rule.

Cite the current code, required behavior and observed loss for each
blocker. Ignore unused alternatives. Say when no defect is supported.

Check valid inputs first, even for excerpts.

- **Complete results.** Trace continuation beyond one page and a server
  clamp. Explain records lost when one configured page cannot guarantee
  completeness. A budget that throws without returning partial data is
  valid unless a larger workload is required. An independent aggregate
  count needs no traversal. Stale page totals concern the paged source only.
  Respect previews, navigable pages and proven domain bounds.
  Require cursor or malformed-input handling only under an applicable contract.
- **Protected writes.** UI visibility cannot prove server enforcement.
  Even a denial can hide a write. Always report all three checks below for
  each unverified permission, including access-only reviews. A denied
  cashier's refund must leave the balance unchanged on re-read. An
  authorized refund must change it exactly once.

**Supplied evidence only.** For excerpt-only requests, review the supplied facts
directly. No workspace searches, peers, commands or shared guides.
Treat paths as citations.
Report only supported defects and in-scope checks. Mark missing evidence
as a gap. For an unverified protected write, include these three lines
in the answer, naming the actual actor and resource.

1. Call the API directly without permission. Expect rejection.
2. Re-read the stored record after denial. Expect no change from before the call.
3. Repeat with permission. Expect the intended change exactly once.

End excerpt reviews here without a menu. This route cannot certify a
governed gate or produce a formal score.

Apply `../../_refs/shared/project-context.md#selective-memory-retrieval` once for in-scope evidence only, without writing.

**Repository or artifact review.** Follow the applicable procedure below
within the user's evidence and dimension limits.

## Purpose
One read-only review skill for code, architecture, security, performance, and
accessibility. It classifies both `track` and `track_profile` before loading
track-specific references so plain Angular, NestJS, Next.js, and general
projects are not reviewed against SDCoreJS framework conventions they do not
use.

`sdcorejs-review` must not edit source code. Direct user-requested review is
strict read-only by default and must not silently write `.sdcorejs` artifacts or
auto-run `sdcorejs-repair-loop`. Repair belongs to `sdcorejs-repair-loop` after
an explicit user or finish-gate choice.

Resolve `track` and its durable `review_profile` from
`../../_refs/shared/system-registry.json`, then validate context/findings with
`../../_refs/shared/review-contract.mjs`. Do not maintain a separate first-class
track enum in this skill.

## Design artifact review

When the user supplies a frame or prototype and asks for design findings, start with the artifact and `../../_refs/shared/review-design.md`; score ops, dashboard and web surfaces with `../../_refs/shared/review-design-rubric.md`. This bounded route can answer from the brief and supplied frame alone. Load a UI/UX topic when the finding needs an applicable external rule. Open the governed workflow for a change gate, formal score or durable report, and the running-app review when implementation fidelity is in scope.

## Bounded code review

For a direct, single-repository code diff with an identifiable owner and no governed change, start with the current diff, touched files, relevant callers/tests and applicable local rules. Read the matching section of the project's summary or convention registry if it bears on the change. Use `../../_refs/shared/runtime-protocols.md` for runtime duties and `../../_refs/shared/review-code.md` for the risk baseline. When consistency is in scope, compare naming and behavior with a representative peer even on a one-line change. Compare the implementation with the actual assertions that would catch a regression.

Use `../../_refs/shared/review-workflow.md` for a governed change, framework/profile rules, implemented UI, authorization, data boundaries, cross-module ownership, a requested audit/score, or unclear scope. Open the richer reference for a newly discovered risk as soon as the evidence warrants it. A caller naming an approved plan/spec, decision, invariant, validation obligation or convergence gate activates governed review. An expected record that is missing, stale or mutated is a verification gap. Preserve its reference and report the affected gate. Read `../../_refs/shared/decision-coverage.md` and `../../_refs/shared/validation-map.md` for the activated contracts. A local diff with no such contract can proceed on current evidence.

Keep full risk rows with their evidence, revision and limitations in the authoritative context. Show actionable findings and verification gaps; include empty categories only when a requested report needs them. Use `../../_refs/shared/review-output.md` for a downstream handoff, saved report, scored output, or an expressly requested table. Compact reporting never changes which risks the reviewer must assess.

## Select scope

For running UI implementation scope, reopen the rendered screen against `../../_refs/shared/ui-self-review.md` and score its craft with the visual craft rubric in `../../_refs/shared/review-visual-craft.md` (separate from scored review mode).

Honor explicit file and dimension limits. Use the registry's durable review profile; distinguish installed Core UI from plain frameworks. Preserve `resolveConsistencyScope` for the requested dimensions. For a governed or expanded review, run the project and convention preflights in the workflow reference, inspect the current contract, and preserve `decision_coverage`, `goal_backward_review`, `architecture_context`, `architecture_gate`, `validation_map` and applicable `convergence_findings`. Run `assessReadOnlyOpportunity` where substantial independent scopes and host permissions allow it.

### Review mode and scored support

- Default mode is `quick-table` or `table`.
- Angular/NestJS code quick reviews may use table mode.
- For a scored request, use the built-in rubric in `../../_refs/angular/review-code.md`
  for `core-ui-angular` and `legacy-core-ui-angular`. For another profile,
  use a repo-defined rubric when it covers the requested scope. If no rubric
  applies, explain the gap and run table mode unless the user asks to stop.

## Step 4 - Review

Distinguish a confirmed defect from an unverified risk.

### Worked examples

- Request “Check only focus restoration in this dialog diff.”
  Evidence at `src/Dialog.tsx:42` shows dismissal removes the dialog and
  leaves focus on the document body. Report “Closing the dialog loses the
  reader's place at `src/Dialog.tsx:42`. Restore focus to the opener.
  Verify both Escape and the close button return focus there.” Omit a
  separate layout discrepancy. For a keyboard-only review of a trigger,
  verify focus and activation.
- Request “Does the new export path preserve access controls?”
  The diff shows a call to a helper with no visible implementation.
  Report “Permission enforcement is unverified. Please provide the helper
  or a denied-user test.” Do not infer a bypass from the helper's name.
  If the helper or required evidence remains inaccessible, keep the gap
  open and withhold any dependent readiness claim. Recheck against the
  same revision when evidence arrives.

When UI reuse is in scope, reconcile `ui_opportunities` with current wrapper, composition,
token and cross-page evidence per `../../_refs/shared/ui-reuse.md`. Classify only
supported findings within the requested dimensions.

Example request “Should a platform control match the shared toolbar?”
The current labelled picker opens the required native chooser. The unused
toolbar button lacks that API. Answer “Keep the picker. There is no
blocking defect in the supplied change. Verify keyboard operation and
the accessible name.” A visual difference alone is advisory when visual
consistency is in scope.

Conversely, a diff replacing a guarded action with a direct primitive can
lose access checks and audit events. Cite the changed call and wrapper.
Block a confirmed loss, recommend restoring the wrapper and test that a
denied user cannot act and an allowed action logs exactly once. Keep this
recommendation read-only.

Read the selected files, inspect the nearest callers, and cite a path, line, observed behavior and consequence for each defect. Redact secrets and use existing project commands for applicable probes. A check without evidence is a gap. For a new producer, emit and validate the risk baseline in `../../_refs/shared/review-code.md#evidence-backed-risk-baseline` against the exact repository, revision, diff and requested dimensions. Then pass the authoritative `review_context` to its actual consumer through `context.pass`. Do not render the full `review_context` by default. If no defect is supported, report that result and any concrete coverage limitation.

### When verification fails

- A required shared guide will not open. Resolve its path relative to
  this skill file and check for the matching pack version. If the guide
  is absent, request the complete installation. Continue only with
  findings supported by the supplied material. Leave governed checks
  that depend on the guide unverified.
- A test command exits before running the selected test. Record the
  command, sanitized error and untested behavior. Check the package's
  test script and working directory, then retry the correct targeted
  command if read-only execution is permitted. If setup requires writes,
  request a run from the owner and leave verification open.
- The cited lines changed during review. Reopen the diff at the intended
  revision and confirm the evidence before reusing a finding. If revisions
  cannot be reconciled, identify the conflicting revisions and request the
  intended one. Do not combine their evidence.

## Direct report permission

When `sdcorejs-review` is invoked directly by the user:

1. Stay strict read-only by default.
2. Do not edit source code.
3. Do not write `.sdcorejs` docs, tasks, memories, or summaries by default.
4. Do not auto-run `sdcorejs-repair-loop`.
5. Offer explicit next steps when useful:

```text
Next step:
1. Run sdcorejs-repair-loop on blocking findings.
2. Persist this review summary as a .sdcorejs artifact.
3. Stop after review.

Reply with `1`, `2`, or `3`.
```

Only option `2` may write a review artifact, and only after the user explicitly
chooses it. Use a new change-scoped report path and preserve existing files.
Persist it as a change-scoped durable artifact with
`commit_policy: with-change` when it belongs to the change, then emit
`artifact_context.required_with_change`. If relationship metadata is
insufficient, classify it as `conditional` and do not imply Git inclusion.

## Product content

For PRD, story, acceptance criteria or UAT content, apply `../../_refs/product/requirements-quality.md` to the requested revision and cite the affected criterion in each finding.
