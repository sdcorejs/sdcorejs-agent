# Repair Loop - Apply Findings and Re-verify

## Contents

- [Purpose](#purpose)
- [When Invoked](#when-invoked)
- [Inputs](#inputs)
- [External Review Feedback](#external-review-feedback)
- [Parallel Repair Assignment](#parallel-repair-assignment)
- [Working-tree Preflight](#working-tree-preflight)
- [Repair Ledger](#repair-ledger)
- [Verification Discovery](#verification-command-discovery)
- [Fix Tiers](#fix-tiers)
- [Pass Discipline](#pass-discipline)
- [Workflow](#workflow)
- [Convergence Handoff](#convergence-handoff)
- [Rules](#rules)
- [Cross-references](#cross-references)

Reference body for `sdcorejs-repair-loop`. Load this file only after the
skill triggers.

## Purpose

Turn structured review, verification, simplify, lint, typecheck, test, or manual findings
into a deterministic repair loop. The loop validates each finding, applies only
safe fixes, re-runs the source-specific verification, and returns to the caller
tail chain instead of jumping directly to a commit.

## When Invoked

- After `sdcorejs-review` reports findings and the finish gate selected
  "Run review and repair loop".
- After `sdcorejs-ship (verify-before-done mode)` reports failed acceptance
  criteria.
- When the user says "fix findings", "apply review findings", "fix review
  issues", "fix critical issues", or a localized equivalent.
- When linter, typecheck, or test output contains actionable findings with file
  or command evidence.
- When a human, PR reviewer, copied review, or external agent supplies feedback
  that must be technically verified before any edit.

Do NOT invoke for:

- Single unrelated bugs. Use `sdcorejs-debug`.
- Unstructured complaints with no file, scope, source, command, or review
  evidence. First run `sdcorejs-review` or `sdcorejs-debug`.
- Refactoring requests that need a new spec or plan.

Findings with `file:line` but no suggested fix are allowed, but must be
categorized as `user-decision` by default.

## Inputs

Accepted finding shapes:

- Default review format: `severity` (`Critical`, `High`, `Important`, `Medium`, `Minor`, `Low`, `Info`),
  `file:line`, `what`, `why`, `suggested fix`.
- Angular/NestJS code-review table format: `Severity`, `Gate`
  (`BLOCKER`, `REQUIRED`, `ADVISORY`, `N/A`, `RECOMMENDED`, `OPTIONAL`, `PASS`, `INFO`),
  `File/Line`, `Issue`, `Risk`, `Suggested fix`.
- Verification, lint, typecheck, or test output with command, exit code, file
  scope, and failure text.
- Manual findings from the user, with the behavioral expectation recorded.
- A redacted `debug_context` from `sdcorejs-debug` when one repair item became a
  single-bug investigation.

A Critical, High, or Important severity or an explicit BLOCKER or REQUIRED gate
makes a finding blocking. Selection and write authority are checked separately.
Set `subject_track` to the repair-supported registry track of the affected work,
such as product, design, test, documentation, or workflow. Record the producer in
`repair_source.kind`. For example, a simplify finding in documentation has source
`simplify` and subject track `documentation`. The contract also accepts the
existing top-level `source` field. When both fields are present they must agree.

Preserve the original source context before any edits:

```yaml
subject_track: <repair-supported track id from _refs/shared/system-registry.json>
repair_source:
  kind: review-code | external-review-feedback | verify-before-done | simplify | linter | typecheck | test | manual
  track_profile: core-ui-angular | legacy-core-ui-angular | plain-angular | sdcorejs-nestjs | plain-nestjs | nextjs-build-website | plain-nextjs | general | n/a
  dimension: code | architecture | consistency | security | performance | accessibility | site-audit | ALL
  file_scope:
    - src/...
  refs_loaded:
    - _refs/...
  refs_skipped:
    - ref: _refs/...
      reason: not applicable to this track_profile
  original_commands:
    - pnpm lint
    - pnpm test
  package_manager: npm | pnpm | yarn | bun
  review_mode: table | scored | blocking
  probes:
    - security
    - accessibility
  review_context:
    source: sdcorejs-review
    # Reference the original review_context by validated runtime or portable
    # handoff; do not paste or rewrite its full body.
  simplify_context:
    source: sdcorejs-simplify
    # Preserve the original runtime context without rewriting its scope or contract.
  convention_context:
    source: sdcorejs-review
    # Preserve rule source/status, evidence, ownership, and compatibility
    # classification. Repair never edits a convention rule.
```

Rules:

- Validate the source, owner, authority, attempts, and evidence graph with
  `_refs/orchestration/repair-contract.mjs`.
- If the source is `sdcorejs-review`, re-run the same review track,
  `track_profile`, dimension, file scope, mode, loaded refs, skipped refs, and
  probes after repair.
- Do not reclassify a `plain-angular`, `plain-nestjs`, or `plain-nextjs`
  source as an SDCoreJS-specific profile during repair.
- Do not re-run a generic/default code review when the original finding came
  from `security`, `performance`, `architecture`, `accessibility`, or `ALL`.
- If the source is `verify-before-done`, re-run the same acceptance gate, not
  only the failed criterion.
- If the source is `linter`, `typecheck`, or `test`, re-run the discovered
  original commands where possible.
- If `simplify_context` is present, preserve its original selected files/hunks,
  preserved surfaces, baseline commands, and pass ledger. A repair write makes
  affected simplification and test/review evidence stale. Re-run the affected
  focused commands and do not start another simplification pass automatically.
- If `convention_context` is present, classify every convention finding as
  valid, stale, mis-scoped, redundant, unclear, a conflict needing a user
  decision, a public-contract migration, or spec/plan work before editing.
  Automatic repair covers only bounded, behavior-preserving findings with clear
  current authority: a private local name against an accepted rule, a new
  internal method using a clearly wrong accepted action term, a new route in an
  unreleased internal module with no external consumers, or a missing mapper
  field with an unambiguous current contract.
- Never auto-repair a public API route, external event field, database column,
  persisted enum, permission code, environment variable, queue or topic name, or
  public package export rename, nor a conflicting rule, unresolved alias,
  compatibility exception, or migration decision. Report the required migration,
  deprecation, compatibility layer, or specification decision instead.
- After repair, re-read current code/config evidence and append it. Do not
  overwrite the original stale evidence, and do not edit an accepted convention
  rule to make a finding disappear. Pass the final `convention_context` to the
  separate convention sync step.
- Do not widen a behavior-preserving simplification into an architecture,
  public-contract, dependency, configuration, prompt, or agent-contract change.
  Return such work to spec/plan.
- A review finding is not writable merely because it exists. Record explicit
  selection plus matching owner/path write authority before the first repair.
- All supported artifact tracks, including AI-agent, product, design, test,
  documentation, and workflow, use their registry identity
  and semantic repository owner. Never repair a module finding in the portal
  execution host.
- If the source is `manual`, there may be no source-specific automated
  re-review, but build/lint/test verification must still run where available
  and the summary must ask the user to confirm behavioral correctness.

If `repair_source` is not passed by the caller, infer it from current evidence
and record the inference before editing.

## External Review Feedback

External feedback never grants write authority. Preserve human, PR, copied, or
external-agent feedback in this sanitized form before classification:

```yaml
repair_source:
  kind: external-review-feedback
  review_id: <stable id>
  reviewer: <safe identity or source>
  base_revision: <40-character revision>
  file_scope: [<repository-relative path>]
  original_feedback:
    kind: text | reference
    value: <sanitized text or reference>
    sanitized: true
```

Call `evaluateExternalReviewFeedback` from
`_refs/orchestration/repair-contract.mjs`. The required order is:

1. Understand the feedback without assuming it is correct.
2. Re-read the current file/config/test/contract and cited context.
3. Verify the technical claim and whether the cited scope still applies.
4. Classify the feedback; only then select a write tier.
5. Apply a selected, owner/path-authorized `correct` item only.
6. Re-run the exact source-specific review or test command after a write.
7. For incorrect feedback, return technical pushback citing current evidence.

Every evidence item is typed and content-bound:

```yaml
evidence:
  - kind: file | config | test | contract | architecture | convention
    reference: src/example.ts#L42 # derived from path + locator
    repository_id: <semantic owner>
    revision: <current reviewed revision>
    path: src/example.ts
    locator: L42
    sha256: sha256:<64 lowercase hex>
    summary: <current technical observation>
```

Before a write, the finding declares `repair_scope_paths`; every changed path
must be canonical and fall inside the intersection of those paths,
`repair_source.file_scope`, and owner `allowed_paths`. Approval references are
`{artifact_ref, approval_hash}` entries resolved from the supplied
`approval_artifacts` collection and checked against the canonical hash. Owner approval binds actor, finding, base revision, repository,
and scope. A `confirm` tier also requires `explicit-confirmation`; a
`user-decision` tier requires an `owner-decision`. Public-contract migration
approval must resolve to an approved `path#D-###` artifact whose decision ID and
content hash match. Nonexistent references, inline bodies, booleans, and
free-form references do not satisfy any approval tier.

Each attempt contains a nonempty `change_manifest` with distinct pre/post file
hashes and exact `changed_paths`, a distinct result revision, and required
repaired evidence bound to result revision/path/locator/hash. `test_integrity`
uses pre/post contract hashes and stable assertion IDs; changed test paths must
match it exactly, and removing any prior assertion blocks the repair.

The contract checks revisions, paths, locators and file hashes against a
`repair-repository-snapshot:v1` artifact. A `repair-review-assessment:v1`
artifact binds the finding, revision, evidence, normalized conflicts, proposed
change kind, migration decision and re-verification command. An attempt's
`repair-command-receipt:v1` binds the command, reported exit code, change
manifest, repaired evidence, contract hashes, test paths and assertion IDs.
Changing a bound value without updating its receipt fails validation.

### Runtime source checks

The caller supplies the artifact arrays. Anyone who can construct an artifact
can set its producer label and calculate a matching SHA-256 hash.
`trusted-repository-snapshot`, `independent-review-verifier` and
`trusted-command-runner` are self-declared labels. Both evaluators return
`artifact_provenance: not-checked`. Treat `write_eligible`, `repair_authorized`
and `resolved` as results of the contract checks over the supplied inputs.

Before relying on those results, the caller must verify the runtime source:

- Confirm owner and tier approvals against the actual scoped approval in the
  session or the owner's approval system.
- Obtain the snapshot from the owner repository at the cited revision and
  compare the file bytes and locators.
- Obtain the assessment through the independent reviewer's session or repeat
  the review against the cited evidence.
- Observe the command, working directory, revision and exit code in the
  execution tool or its authenticated run record. If needed, rerun the exact
  command on the repaired revision.

When a required source cannot be verified, record the missing evidence and
keep the affected write or resolution pending.

Compatibility mapping:

| `feedback_verdict` | Existing repair status | Write rule |
|---|---|---|
| `correct` | `VALID` | Tier may be `auto`, `confirm`, or `user-decision` after classification. |
| `stale` | `STALE` | No write. |
| `not-applicable` | `MIS-SCOPED` or `REDUNDANT` | No write. |
| `incorrect` | `REDUNDANT` | No write; return evidence-backed pushback. |
| `unclear` | `UNCLEAR` | No write until clarified or re-reviewed. |
| `conflicting` | `CONFLICTING` | No write; surface the approved-contract owner decision. |

A verified observation can be correct while remaining advisory. A
`CONVENTION_CANDIDATE` grants no write tier or repair authority, even when
the owner selected it. A proven breach needs its own finding and evidence.

A conflict with an approved spec, architecture, accepted convention, or public
contract remains `CONFLICTING`. A requested public API rename without an
approved migration/deprecation/compatibility decision is also conflicting.
Pushback cites exact current file/config/test/contract references; it does not
use reviewer agreement or disagreement as evidence. Never weaken tests to make
feedback appear correct.

## Parallel Repair Assignment

When the finding comes from `sdcorejs-parallel-dispatch`, also require:

```yaml
repair_assignment:
  finding_id:
  original_unit_id:
  repair_owner: original-unit | integration-owner
  workspace_path:
  base_result_ref:
  contract_hash:
  allowed_paths: []
  ownership_transfer_approved: false
```

Default to the original unit, workspace, result, contract revision, and path
scope. Do not repair a unit finding in the parent/integration checkout. A
cross-unit finding requires explicit integration classification and ownership
transfer; update scopes and invalidate affected evidence before editing. Any
repair write stales earlier verification for the affected result. A deferred
blocking finding remains `BLOCKED` and cannot be integrated.

## Working-tree Preflight

Before the first repair pass:

1. Run `git status --short`.
2. Capture a diffstat of currently dirty files.
3. Detect dirty files unrelated to the finding scope.
4. Record the files the repair loop is allowed to touch.

If unrelated dirty changes exist and there is no approved dirty baseline from
the same task, stop and ask the user one numbered decision:

```text
I found unrelated dirty changes before repair. How should I proceed?

1. Continue but restrict edits to finding-scoped files.
2. Continue and allow touching all dirty files.
3. Stop so you can clean or stash changes first.

Reply with `1`, `2`, or `3`.
```

## Repair Ledger

Create a visible Repair ledger before edits and update it after each pass:

| ID | Source | Severity/Gate | File:line | Finding | Verification status | Tier | Action | Reverify |
|---|---|---|---|---|---|---|---|---|
| R1 | review:security | High/REQUIRED | src/auth.guard.ts:42 | Missing permission check | VALID | confirm | patched | pending |

Verification status values:

- `VALID`: finding is correct and code needs a change.
- `STALE`: file, line, or snippet no longer matches live code.
- `MIS-SCOPED`: cited convention or gate does not apply to this file/scope.
- `REDUNDANT`: code already satisfies the finding through another mechanism.
- `UNCLEAR`: cannot decide without more context.
- `CONFLICTING`: contradicts approved intent or needs the owning decision.

Rules:

- Every finding must be classified before repair.
- Every `VALID` finding must be categorized as `auto`, `confirm`, or
  `user-decision`.
- `STALE`, `MIS-SCOPED`, `REDUNDANT`, and `CONFLICTING` findings must not be patched.
- `UNCLEAR` findings must not be patched without either rerunning
  review/debug or asking the user.

## Verification Command Discovery

Discover verification commands from package manager, lockfile, workspace
configuration, `package.json` scripts, and the original failing command. Do not
hardcode `npm` or `tsc`. Do not invent missing scripts.

Rules:

- Detect package manager from lockfiles and `package.json`.
- Do not mix `npm`, `yarn`, `pnpm`, and `bun`.
- Use existing `package.json` scripts only.
- Prefer the project's own build, lint, typecheck, and test scripts.
- For monorepos, respect workspace scripts when detectable.
- If a script does not exist, document the skipped verification with evidence,
  such as `no lint script found in package.json`.
- The original failing command is authoritative when it is still available and
  matches the detected package manager.

## Fix Tiers

| Tier | Definition | Default action |
|---|---|---|
| `auto` | Mechanical, low-risk, single-file or tightly scoped fixes with no semantic decision. | Apply in small batches. |
| `confirm` | Semantic but likely correct fix where the tradeoff is small and explainable. | Ask for explicit approval before editing. |
| `user-decision` | Architectural, product, contract, naming, permission, UX, migration, or preference decisions. | Defer until the user explicitly decides. |

Rules:

- Critical or `BLOCKER` findings can be `auto` only when the fix is genuinely
  mechanical.
- Findings without a suggested fix are `user-decision` by default.
- Confirm-tier findings may be grouped and offered to the user with exactly:

```text
1. Apply all
2. Apply selected
3. Defer all
```

Silence is not approval.

## Pass Discipline

The loop has a hard cap of 3 passes.

Each pass must record:

- pass ID;
- findings attempted;
- files touched;
- debug_context IDs or root hypotheses consumed, when debug was used;
- pre/post diffstat;
- verification command and result;
- unresolved findings;
- whether the pass introduced new failures.

Before each pass, capture enough baseline information to revert that pass if it
makes things worse. If a pass increases failures or causes unrelated
regressions, either revert that pass or ask the user before proceeding.

Avoid big-bang batches:

- Batch `auto` fixes only when they are mechanical and low-risk.
- Cap a batch to about 5-8 mechanical findings, or one coherent risk/file group
  per pass.
- Never hide `confirm` or `user-decision` findings inside an auto batch.
- Split large finding sets into sub-passes and verify incrementally.

## Workflow

### 0. Preserve Source Context

Record `repair_source`, current branch, dirty baseline, original commands, file
scope, and review mode before editing.

### 1. Verify Findings

For each finding:

1. Check whether the live file/line still matches the finding.
2. Check whether the cited convention applies to this scope.
3. Check whether existing code already satisfies the intent through another
   mechanism.

Update the Repair ledger with `VALID`, `STALE`, `MIS-SCOPED`, `REDUNDANT`, or
`UNCLEAR`.

If more than 30% of findings are not `VALID`, report that the source may be
stale or low-signal and suggest rerunning the original review/debug/verification
before continuing.

### 2. Categorize Valid Findings

Assign `auto`, `confirm`, or `user-decision` to every `VALID` finding and record
the reason in the ledger.

### 3. Apply One Pass

Apply only the approved scope for the current pass:

- `auto` tier can proceed when it is mechanical and inside the allowed file
  scope.
- `confirm` tier requires the numbered approval prompt.
- `user-decision` tier requires explicit user approval before editing.

Do not edit tests merely to make production code pass. Only edit tests when:

- the finding is explicitly in test code;
- adding regression coverage;
- updating a test to match an approved contract change;
- or the user explicitly approved a test-contract update.

Never weaken assertions, remove coverage, skip tests, or mark tests pending to
make verification pass.

If one `VALID` finding is actually a concrete bug that needs reproduce,
isolate, hypothesize, and root-cause work, call `sdcorejs-debug` for that item
instead of improvising a parallel debug process. Pass the preserved
`repair_source`, original finding ID/source, `review_context` when present,
original commands, package-manager evidence, and any source-specific logs. When
debug returns, carry its redacted `debug_context` into this Repair ledger and
continue with the source-specific re-verification below.

### 4. Re-verify Per Source

After each pass:

| Source | Re-verify action |
|---|---|
| `review-code` | Re-run `sdcorejs-review` with the same track, `track_profile`, dimension, file scope, mode, refs, and probes from `review_context`. |
| `external-review-feedback` | Re-run the exact source-specific review/test command recorded after technical verification. |
| `verify-before-done` | Re-run `sdcorejs-ship (verify-before-done mode)` for the same acceptance gate. |
| `linter` | Re-run the original lint command or discovered lint script. |
| `typecheck` | Re-run the original typecheck command or discovered typecheck/build script. |
| `test` | Re-run the original test command or the smallest matching existing test script. |
| `simplify` | Re-run the affected baseline commands recorded in `simplify_context` for its original file and hunk scope. |
| `manual` | Run discovered build/lint/test commands where available, then ask the user to confirm behavioral correctness. |

Look for:

- resolved findings;
- new failures introduced by the pass;
- findings that remain after the attempted fix.

Do not claim convergence until the source-specific re-verification has run or a
skipped check is explicitly documented with evidence.

### 5. Iterate Or Escalate

Continue until:

- no unresolved blocking findings remain;
- remaining non-blocking findings are explicitly deferred or acknowledged;
- or 3 passes have run.

If the loop does not converge after 3 passes, stop and ask:

```text
The repair loop reached the 3-pass cap and still has blocking findings.

1. Defer these findings with an explicit risk note.
2. Change approach for the stuck findings.
3. Revert the last repair pass and reassess.

Reply with `1`, `2`, or `3`.
```

## Convergence Handoff

After convergence, return to the caller's tail chain.

If invoked from a finish-gate review, continue in this order:

1. `sdcorejs-documentation (code-documentation mode)`, if source changed.
2. `sdcorejs-documentation (write-technical-doc mode)`, if selected.
3. `_refs/orchestration/tail/auto-docs.md`.
4. `sdcorejs-documentation (write-user-guide mode)`, if selected.
5. `_refs/orchestration/tail/auto-task-tracker.md`.
6. `sdcorejs-explore (memories-write-approved) only with memory authority`, if durable knowledge surfaced.
7. `sdcorejs-ship (verify-before-done mode)`.
8. `sdcorejs-ship (branch-ready mode)` as the final read-only gate over the
   final diff.

No writes after branch-ready unless branch-ready is run again.

If invoked directly by the user, run discovered verification commands, then
offer explicit next steps:

```text
Repair summary complete. Choose next step:

1. Run sdcorejs-ship in verify-before-done mode.
2. Stop after this repair summary.
3. Prepare commit only after ship and branch-ready pass for the current `HEAD` or diff.

Reply with `1`, `2`, or `3`.
```

Do not hand off directly to `sdcorejs-git (commit mode)` by default. Direct
commit handoff is allowed only when `sdcorejs-ship (verify-before-done mode)`
and `sdcorejs-ship (branch-ready mode)` passed for the
current `HEAD` or diff, or when the caller explicitly requested a commit after
those gates with any verification deferral recorded.

## Rules

### MUST DO

- Preserve `repair_source` before editing.
- For external feedback, classify from current evidence before selecting a tier
  and return evidence-backed technical pushback when the claim is incorrect.
- Preserve `review_context` exactly when the source is `sdcorejs-review`.
- Preserve `simplify_context` exactly when present and invalidate affected
  evidence after every repair write.
- Run working-tree preflight before the first pass.
- Keep the Repair ledger visible and current.
- Classify every finding before touching code.
- Re-run the source-specific verification after each pass.
- Use package-manager and script discovery instead of hardcoded commands.
- Keep passes small and reversible.
- Require typed, scoped approval artifacts for confirm and user-decision fixes.
- Compare pre/post contract hashes and assertion identities against the observed test changes.

### MUST NOT

- Patch stale, mis-scoped, redundant, unclear, conflicting, or incorrect feedback.
- Apply user-decision tier without asking.
- Treat silence as approval.
- Run more than 3 passes silently.
- Hide new regressions inside a "fixed" summary.
- Commit directly from repair-loop by default.
- Weaken tests, remove coverage, skip tests, or mark tests pending to make
  verification pass.
- Accept traversal paths, empty changes, unbound evidence, or caller-asserted
  `tests_weakened` booleans.

## Cross-references

- `sdcorejs-review` - produces structured review findings.
- `sdcorejs-debug` - handles single-bug investigation.
- `sdcorejs-ship (verify-before-done mode)` - acceptance verification after
  convergence.
- `sdcorejs-ship (branch-ready mode)` - branch hygiene before commit or PR.
