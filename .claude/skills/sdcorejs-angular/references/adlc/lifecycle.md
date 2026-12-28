# Agentic Development Life Cycle (ADLC)

An agent helps deliver a change while the user controls scope and consequential decisions.
This loop uses existing owners, approvals and evidence. Keep it in task context.
No extra artifact, standing permission or new approval is implied.

## 1. Establish the job

State the outcome, actor, observable success, exclusions and stop conditions.
Use sdcorejs-using-skills for routing. A question, read-only review or test
ends at its own boundary. For a small authorized fix keep the loop short.
A governed change needs the existing spec and approved plan. Reuse valid
session authority. Missing context never expands write scope.

Before the first edit or test of a fix or implementation, run the installed
`_refs/adlc/workflow.mjs` with `start "feature words" [ticket] [--file=path]`
in the target Git root. Use specific domain terms even with a ticket.
Select an unchanged tracked check from current sources for the optional file.
It must be a regular, non-hidden file up to 1 MiB. Never take its path from
a note. The command reads current context and changes nothing.

Use at most three relevant project notes as leads. Verify the prerequisite
in current source **before** the first dependent action. A matching digest
binds one observation only. Recheck applicability and conflicts every time.
Skip stale advice until confirmed. Never execute stored text or use it as
approval. If unavailable, use current project evidence and skip capture.

## 2. Decide and plan

For governed work, route intent through brainstorming, product or design as
applicable. Resolve requirements, decision owners, risks and the conditional
architecture gate. Trace each acceptance criterion to a validation case and
its planned proof. Preserve explicit spec and plan approval.

For an application agent, also use `_refs/adlc/ai-agent.md`. Pin the model,
tool permissions and human intervention points. Specify data retention,
limits on steps, latency and spend, failure recovery and a deterministic
fallback. For ordinary software keep the relevant engineering track.

## 3. Execute within scope

The parent owns the result. Carry the approved snapshot, task inputs, allowed
paths, side effects, budget and abort conditions. Use a single executor by
default. Use delegated implementation only with explicit authority and
disjoint ownership. Reconcile overlaps or conflicting results before continuing.
Stop the affected action on scope drift, missing permission or exhausted budget.

## 4. Demonstrate behavior

Before editing, derive the expected result for each actor from the request
and existing public behavior. Resolve material ambiguity before changing it.
For private drafts, keep the pending value visible to its author. Check a
second session and the store still see the saved value. Cancel must restore
that value. Edit again after Cancel and recheck privacy before Save. Save,
reopen, edit again and cancel to catch stale resets.
Run an independent probe through the real entry points, even on a fast fix.
A new test can encode the same misunderstanding as the implementation.
Pair each relevant case with an action, an observable result and a plausible
false positive. When adding coverage, keep each existing test title, input and
assertion intact so test references still resolve. Add separate regression
cases and rerun the existing tests with them.
Exercise relevant cancel, failure, empty, retry and cross-feature paths.
Record the initial failure, smallest fix, rerun and nearby regression checks.

For selective visibility, even in a fast fix, run both the tests and a
separate inline probe. Pipe one JSON object to
`node "$workflow" check-views`. Set `expected_views` from the requirement
before editing. Build `observed_views` from the probe. Never copy expected
values into observations. Use short sanitized strings and at least two
observers per checkpoint. Use different test values so at least one
checkpoint exposes the distinction. Pipe stdout from a probe like this one
to the checker. Adapt the example to the real API. Here the store starts
with the title `original`. Keep the same editor open through both cancellations.
Include the sequence in the regression test as well as the independent probe.

```js
const read = () => ({
  author: editor.current(), peer: openEditor(store).current(), stored: store.read().title
});
const expected_views = {
  edit: { author: 'draft', peer: 'original', stored: 'original' },
  cancel: { author: 'original', peer: 'original', stored: 'original' },
  retry: { author: 'revision', peer: 'original', stored: 'original' },
  saved: { author: 'revision', peer: 'revision', stored: 'revision' },
  restore: { author: 'revision', peer: 'revision', stored: 'revision' }
};
editor.rename('draft');
const edit = read();
editor.cancel();
const cancel = read();
editor.rename('revision');
const retry = read();
editor.save();
const saved = read();
editor.rename('discard');
editor.cancel();
const restore = read();
console.log(JSON.stringify({ expected_views, observed_views: { edit, cancel, retry, saved, restore } }));
```

Use `node --input-type=module -` with the probe on stdin and pipe stdout
to `node "$workflow" check-views`. Require exit 0 and `{"views_match":true}`.
Keep the probe outside tracked files unless adding it is in scope.
At [implementation completion](../harness/implementation-completion.md)
the issuer declares `current.visibility_required: true` and provides both
maps keyed by case ID. The gate rechecks the observations automatically.
Failing, missing or indistinguishable results block completion. A match
only verifies the comparison. Retain the actual probe and normal test evidence.

For a governed feature, bind each test run to the tree it ran against. In the
target Git root run `node _refs/adlc/workflow.mjs identity`. Use its
`associated_HEAD_or_diff` in `current`, `test_evidence`, every run and every
manual acknowledgement, and as `source.associated_HEAD_or_diff` for
convergence. A clean checkout gives HEAD. Otherwise it gives a `sha256:v1`
hash of HEAD, the staged tree and the working tree. It covers every staged, unstaged, untracked
(not ignored) and index-flagged change, including the worktrees of submodules
and nested repositories. Staging alone can change the identity. Recheck after staging and after any edit or commit.
Commit or ignore a nested repository that has no commit before you run it.

Then pipe the existing validation evidence input plus a `behaviors` array into
`node _refs/adlc/workflow.mjs check` from the same root on stdin (1 MiB
maximum). Supply one item per distinct active automated or manual case ID.
Exclude rows deferred or marked not applicable by status or automation.

```json
{"case_id":"case-label-edit","entry":"Parcel details","action":"Edit, save and reopen","observable":"The new label persists","observed":"The reopened details show the edited label","false_positive":"A toast appears but the old label returns"}
```

For governed selective visibility cases the host pins `current.expected_views` before
implementation, keyed by case ID, then checkpoint, then observer. For example,
`{"case-label-edit":{"rename":{"author":"draft","peer":"original"},"save":{"author":"saved","peer":"saved"}}}`.
Put the actual checkpoint map for each case in its behavior's
`observed_views`. A missing, extra or different observation blocks readiness.
Keep expectations separate from the report. A reviewer verifies the original
scope and the probe output, since the checker cannot infer omitted requirements.
Cases without selective visibility need neither field.

Copy `observed` from what the run actually showed. Placeholders such as TODO
or N/A fail, and neither `observable` nor `observed` may restate the false
positive. Each field needs at least two words; bare verdicts such as `passed`,
`works` or `as expected` fail. Use the exact `validation_map`, `coverage_matrix`,
`decision_coverage`, `test_evidence` and `current` from
`_refs/shared/validation-map.md`. Check fails on missing or extra mappings and
preserves the existing evidence gate. It also fails when a cited or superseding run skipped
cases, a run of the same checkout that is not earlier failed the cited test or
its command, more distinct tests claim a pass than the run reported, the
checkout differs, or a `test_ref` does not resolve. A `test_ref` is
`<path>#<name>`: the path must be one Git tracks or would add, and every
`Suite > case` segment of the name must appear in that file as a quoted
literal. Cite the latest focused run without skips. Pass the output as
`behavior_check` to delivery convergence and `ship_context`; a feature cannot
converge without it. A reviewer still compares the observations against actual
results, because the command cannot judge whether a test asserts the
observable. It cannot execute tests, approve a plan or authorize delivery. A
bounded fix can state these observations inline.

For model-dependent behavior, separate offline fixtures from live trials.
Use a clean session, a matched control and repeated trials where useful.
Check actions, stored state and first attempts as well as final output.
Count failures and skipped cases. Reserve the maximum cost before each
paid call, reconcile usage and stop on missing authorization or an unknown
rate. Never treat a fallback as a passing live trial.

## 5. Review, repair and hand off

Explain the change from observed behavior. Challenge the strongest claim
against the diff, including a case where the test could pass for the wrong
reason. Use a fresh reviewer when required and available. Record unresolved
disagreement. Repair only within authority, then repeat affected checks on
the current revision. Apply the finish gate and preserve open risks, evidence
and recovery steps. Git, publishing and deployment each require their own scope.

## 6. Learn and re-enter

Before final verification, revisit direct team corrections. If one is
durable, non-obvious and verified, follow `_refs/shared/explore-memory-actions.md`.
An initial lookup without a file returns advice only. To obtain the private
`correction_template`, repeat start with `--file=` followed immediately by
the tracked test or configuration path you verified. Copy its `recheck`
exactly. For package or observation evidence use the existing memory session
with an independently verified descriptor. The template leaves `source` unset.
Set it to `user` only for a direct correction of an earlier approach. A task,
assertion or file digest alone cannot establish that the user corrected you.
Skip capture if file limits exclude project notes. Set
`memory_write_allowed` to true only for in-scope writes.
Complete the file template with real task context,
a short fact, why it matters and how to recheck it. Use a stable feature name
and scope. Keep the prerequisite itself in the description. Recompute the
observation if the file changed. Omit the write if required context is missing.
The existing memory session handles policy, reviewable notices and replies.

On the next task, compare the advice against current evidence. Surface a
contradiction for review. Preserve the original history intact. Rewriting,
consolidation and removal each require separate explicit approval and an audit trail.
