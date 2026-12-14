---
name: sdcorejs-simplify
description: Use to simplify, refine or clean up changed code in a scoped refactor. Before editing production code, trace callers and tests. Keep and rerun existing tests. Reuse compatible behavior in the narrowest owner.
allowed-tools: AskUserQuestion, Bash, Edit, Glob, Grep, Read, TodoWrite, Write
metadata:
  author: "SDCoreJS <19191193+sdcorejs@users.noreply.github.com>"
  tags: refactoring
---

<!-- claude-adapter: generated from required-actions; do not edit mirror by hand -->

**Path resolution:** Resolve `../../_refs/...` relative to this `SKILL.md`. Resolve another SDCoreJS skill by opening the sibling folder `../<skill-name>/SKILL.md`.


# Simplify

## Worked example

**Request** — “Reduce duplication in the edited toolbar while preserving every interaction.”

**Expected response** — Compare the repeated color with the established token in all states. Use the matching semantic token and keep the original actions visible. Moving two shortcuts into a menu adds a click and needs separate approval. Rerun the original focus, click and submission checks.

### Related requests

- “Can these two formatters share one helper?” Compare blank values, locale rules and callers. Keep them separate if one formats editable input and the other a stored amount.
- “Inspect duplication without edits.” List the closest substitute, concrete behavioral differences and a focused verification step. Leave the diff untouched.

### Troubleshooting

If baseline tests already fail, retain their output and isolate the existing defect. If a new failure follows a refactor, undo only the current owned change when safe, rerun the same test and report any unresolved difference.

## Before writing production code

Before the first edit to authorized production source, including a small fix,
inspect the entry point, implementations, callers and tests. Compare boundary
inputs, errors and side effects. Reuse compatible behavior and keep distinct
contracts with their owners. Add cases alongside existing regression assertions
and inspect the test diff for removals. Run old and new cases through the public
caller and read the named passes and exit status before reporting success.
For a requested read-only runtime check, run the relevant callers and report
their actual outputs. Answer ordinary questions directly.

Compare alternatives using the [before-code guidance](references/simplify/before-writing-code.md).
A standalone skill directory supports ordinary coding. The scoped refactor
workflow below uses the full pack's shared protocols and verifier.

## Example decision

A route reads one selected tag. An export needs every selected tag in order.
Run this example as a Node ES module to see what sharing the route's lookup
would do to the export.

```js
import assert from 'node:assert/strict';

const query = new URLSearchParams('tag=red&tag=blue');
assert.equal(query.get('tag'), 'red');
assert.deepEqual(query.getAll('tag'), ['red', 'blue']);
```

Both callers can use the platform parser directly. Each keeps the lookup that
returns the shape it promises.

## Shared protocols

Read `../../_refs/shared/session-authority.md` before classification or any approval/finish
transition. Reuse scoped session authority; preserve unresolved risk decisions.

1. Read `../../_refs/shared/runtime-protocols.md`, then
   `../../_refs/shared/tasklist.md`; keep progress runtime-only.
2. Apply Project Context Preflight v2 from
   `../../_refs/shared/project-context.md`.
3. Read repository instructions, current diffs, relevant approved artifacts,
   and existing project commands before deciding scope.
4. Apply `../../_refs/shared/artifact-lifecycle.md` only when an explicitly requested
   durable report is necessary. Never create a mutable session/checkpoint.
5. Read `../../_refs/shared/user-choice-prompt.md` before any user-facing choice or
   write-mode selection.
6. Localize runtime prose. Keep identifiers, commands, paths, and reusable
   source English.

## Purpose and ownership

Use this workflow utility for bounded refinement of current changed executable
source or an explicit source scope (file, function, or path). Preserve
observable behavior and prefer clarity over line count.

Do not use it as an implementation track, formatter wrapper, linter autofix,
performance optimizer, bug fixer, repair loop, architecture migration,
dependency cleanup, documentation or prompt rewriter, test generator, or
repository-wide dead-code remover.

Keep dedicated ownership:

- read-only code or architecture assessment -> `sdcorejs-review`;
- structured findings -> `sdcorejs-repair-loop`;
- a concrete bug or failure -> `sdcorejs-debug`;
- tests or test-oracle changes -> `sdcorejs-test`;
- documentation, prompts, guides, or prose -> `sdcorejs-documentation`;
- broad/public/architectural refactors -> brainstorming, spec, and plan;
- approved refactor plans -> `sdcorejs-execute-plan`;
- dependency delivery -> `sdcorejs-ship`;
- Git artifacts -> `sdcorejs-git`.

## Load the contract

Always read:

- [`../../_refs/simplify/scope-and-invariants.md`](references/simplify/scope-and-invariants.md)
- [`../../_refs/simplify/verification.md`](references/simplify/verification.md)
- [`../../_refs/simplify/simplify-contract.mjs`](../../_refs/simplify/simplify-contract.mjs)

Read
[`../../_refs/simplify/stack-guardrails.md`](references/simplify/stack-guardrails.md)
only for the detected target stack or when AI-agent evidence exists. Do not load
unrelated stack reference packs.

For UI scope, apply `../../_refs/shared/ui-reuse.md` to the changed controls and
peers. Inspect `ui_opportunities` even after green tests. Report missed
composition, duplicated interactions and styling. Keep regrouping or changed
click semantics advisory. Apply only proven equivalent changes.

For example, replacing a hard-coded accent with a token requires the same
semantic role and states, even when values match. Moving rare commands
behind an extra click changes the interaction. Separate this proposal from
safe styling edits and wait for explicit scope approval. Keep frequent
commands visible and evaluate destructive actions separately.

In the result, identify any duplicated literal and its matching token by
role. A hard-coded value is still a literal even if it equals the token
today. For each proposed interaction change, explicitly state the approval
needed before implementation. Skip it when applying a behavior-preserving
patch.

## Step 1 - Select exactly one action

Emit one `simplify_action`:

| Action | Boundary |
|---|---|
| `analyze-current-diff` | Read-only opportunities in eligible current changed source hunks. |
| `apply-current-diff` | Refine only eligible current changed source hunks after baseline verification. |
| `analyze-explicit-scope` | Read-only opportunities in named source paths/functions. |
| `apply-explicit-scope` | Refine a concrete named source scope after preflight and baseline verification. |
| `planning-handoff` | Return broad, semantic, architectural, public-contract, or unverifiable work to spec/plan. |

For an explicit request to simplify recently changed code, default to
`apply-current-diff` only for verified equivalents. An extra click, a new
confirmation or a change in keyboard flow must remain a recommendation
until approved. Report the applicable edits and the deferred proposals
separately, including when the only safe result is analysis. For requests to identify opportunities, use the matching
analyze action. The word "simplify", "refactor", "clean", "clarity", or
"maintainability" alone never authorizes writes.

## Step 2 - Run preflight and resolve scope

Record:

- target root and target-root kind;
- branch, `HEAD`, staged/unstaged/untracked state, and current diff baseline;
- package manager and discovered verification scripts;
- user-owned versus same-change edits;
- explicit paths and current execution, test, AI-agent, review, or debug
  context;
- applicable project conventions and framework contracts.

Resolve the default current changed executable source scope in this order:

1. explicit file/function/path scope;
2. `execution_context.files_changed`;
3. `ai_agent_context.changed_files`;
4. current same-change diff;
5. staged and unstaged executable source;
6. ask for scope when none can be proven.

Never default to the whole repository. For a current-diff action, select only
eligible changed hunks. Touch adjacent unchanged code only when compilation or
a local invariant requires it, and record the expansion.

Same-change authorized dirty hunks may proceed after a captured green baseline
and operation-specific rollback. Unknown or unrelated overlapping edits block
the affected writes; preserve disjoint user edits. Apply the shared session
authority policy and `evaluateWorkingTree`; never auto-stash/reset user work.

## Step 3 - Freeze the preservation contract

Before any edit:

1. Classify eligible files and excluded/protected files/content.
2. Record applicable `preserved_surfaces`, marking important non-applicable
   fields explicitly.
3. Discover a focused verification oracle from current project evidence.
4. Move to `planning-handoff` when the request changes architecture, public
   behavior, schemas, dependencies, performance, caching, retry, concurrency,
   transactions, agent/tool contracts, or lacks a suitable oracle.

Validate owner repository, approved plan-step identity, source revision,
protected-surface IDs, pass cap, rollback, and pre/post behavior evidence with
the executable simplify contract. Never target generated mirrors directly.

Analyze actions stop after reporting ranked local opportunities, exclusions,
risks, and runtime `simplify_context`. They do not edit or claim the code was
simplified.

## Step 4 - Establish baseline verification

Use the [scoped evidence procedure](references/simplify/verification.md#capturing-evidence-for-a-scoped-write) to bind each test run to the code it exercised.

### Prerequisites for a scoped refactor

Start with the authorized source scope, its current revision and a runnable
check for the behavior that scope must preserve.

1. Use the committed package manager and existing scripts; invent nothing.
2. Exercise the selected caller through a focused test or direct probe.
3. Record the exact command, cwd/scope, exit code and observed assertion result.
4. Reuse `test_context` evidence only when it covers the same current diff and
   selected hunks and is not stale.

### Troubleshooting

If a test run collects zero tests, check the working directory and filter
against the project's test script. If a compiler or assertion fails, record
the failing case and exit status. Compare with the same command on the
baseline to distinguish an existing failure from a regression in the edit.
If no runnable behavior oracle exists, stay in analyze-only mode and record the missing verification. Resume apply only after establishing a green baseline and a repeatable behavior check.

## Step 5 - Apply bounded passes

Run at most two coherent local passes. Follow the limits and allowed/forbidden
patterns in the scope reference.

For each pass:

1. Capture the exact pre-pass diff/snippets for the selected hunks.
2. Apply the smallest clarity improvement inside scope.
3. Preserve protected literals, contracts, ordering, metadata, and dependency
   boundaries.
4. Run the matching focused post-change verification.
5. Inspect the diff for scope or protected-surface drift.
6. If the pass regresses, undo only that pass with exact scoped edits from the
   pre-pass snapshot; never use destructive Git restore.
7. Stop when no clear improvement remains.

## Step 6 - Finalize evidence

Run the final focused commands and `git diff --check`. Confirm:

- selected scope did not expand silently;
- protected file/content and string/prompt content did not change;
- public behavior, framework metadata, dependency, config, manifest, and
  lockfiles did not change;
- every failed pass was reverted or the run is blocked;
- test/review/ship evidence affected by a write is marked stale until rerun.

Emit the complete runtime-only `simplify_context` from the verification
reference. Do not persist it in a global manifest and do not create a durable
simplification report unless the user explicitly requests a real handoff.

## Finish-gate invocation

When invoked from the finish gate:

1. consume the selected test baseline and changed source scope;
2. honor Skip, Analyze-only, or Apply;
3. after Apply, rerun affected focused tests and append evidence;
4. pass `simplify_context` to review and the remaining tail;
5. never auto-run a second simplification after repair-loop.

## Limitations and hard boundaries

- Never change observable behavior to make code shorter.
- Never change tests, fixtures, snapshots, prompts, docs, config, contracts, or
  protected literals to make a transformation pass.
- Never add/remove dependencies or change manifests/lockfiles.
- Never stage, commit, push, open a PR, tag, publish, release, or otherwise
  invoke Git writes. Read-only Git inspection is allowed by the verification
  reference.
- Never claim arbitrary semantic equivalence. Say only what current focused
  verification covers and report every limitation.
