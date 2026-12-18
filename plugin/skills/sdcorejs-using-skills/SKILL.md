---
name: sdcorejs-using-skills
description: Use at session start, for onboarding, skill lists, help or sdcorejs routing. Match questions, fast fixes and governed workflows. Explaining a workflow grants no execution authority.
allowed-tools: AskUserQuestion, Bash, Edit, Glob, Grep, Read, Write
metadata:
  author: "SDCoreJS <19191193+sdcorejs@users.noreply.github.com>"
---

<!-- claude-adapter: generated from required-actions; do not edit mirror by hand -->

**Path resolution:** Resolve `../../_refs/...` relative to this `SKILL.md`. Resolve another SDCoreJS skill by opening the sibling folder `../<skill-name>/SKILL.md`.


# Using sdcorejs Skills

Read `../../_refs/shared/session-authority.md` before classification or any approval/finish
transition. Reuse scoped session authority; preserve unresolved risk decisions.

## Agentic Development Life Cycle (ADLC)

For every authorized fix or implementation, including fast fixes, set
`workflow` to this pack's absolute `../../_refs/adlc/workflow.mjs` path.
1. Before edits or tests run `node "$workflow" start "feature words"` in the target root.
2. For private drafts, permissions or other selective visibility, **also run**
   `node --input-type=module - | node "$workflow" check-views` before finishing. Write inline
   probes per `../../_refs/adlc/lifecycle.md`. Require `views_match:true` even if tests pass.

For user corrections to shared prerequisites, rerun start with `--file="$check"`
using a stable tracked test or config.
Verify the rule and reason. For a durable team fact, fill only the nulls in
`correction_template`. Set `source` to `user` only for a direct correction of
an earlier approach. A fix request or green test alone never qualifies.
**Copy its recheck unchanged. Never invent a hash.**
Before final checks, pipe the JSON to `../../_refs/shared/memory-session.mjs` via
Node with `--markdown` per `../../_refs/shared/explore-memory-actions.md`.
Keep line one private and show the full localized notice after every save.
For edit, drop or add replies use the same helper and retained receipts.
Never edit note files directly. Exclude tickets and patch summaries.

## Examples

- “Map callers.” sdcorejs-explore, read-only.
- “Diagnose a build.” sdcorejs-debug, log and revision.
- “Review only.” sdcorejs-review, findings only.
- “Build a feature.” sdcorejs-brainstorming without an approved plan.
- “Run approved plan P.” Verify its hash before sdcorejs-execute-plan or authorized delegation.

### Troubleshooting

Clarify uncertain authority. Report missing skills. Stop on hash drift.

## Bootstrap

Match descriptions first. Load `../../_refs/shared/runtime-protocols.md`
and relevant fields of `../../_refs/shared/system-registry.json`. Current evidence
overrides stored context.

Routing priority:

1. Explicit skill named by the user.
2. Approved plan: `sdcorejs-subagent-driven-development` for explicit
   delegation; otherwise `sdcorejs-execute-plan`.
3. Social editorial work: `sdcorejs-content` (brief through draft/review; no
   engineering artifact chain or publishing authority). Product, design, and direct test work: `sdcorejs-product`,
   `sdcorejs-design`, `sdcorejs-test`; failing-test diagnosis uses
   `sdcorejs-debug`.
4. Dedicated intent: `sdcorejs-cleanup`, `sdcorejs-simplify`, `sdcorejs-explore`,
   `sdcorejs-documentation`, `sdcorejs-review`, `sdcorejs-repair-loop`,
   `sdcorejs-debug`, `sdcorejs-ship`, or `sdcorejs-git`.
5. Confirmed implementation: `sdcorejs-ai-agent`, `sdcorejs-angular`,
   `sdcorejs-nestjs`, or `sdcorejs-nextjs`.
6. Open-ended, ambiguous, or under-specified change:
   `sdcorejs-brainstorming`.

Before coding, including fast fixes, apply `../../_refs/simplify/before-writing-code.md`.

## Entry Gate

Choose one path:

- Pure Q&A without write authority: answer directly.
- UI only: `../../_refs/design/uiux/index.md`. Apply `../../_refs/shared/ui-reuse.md` even on fast fixes. Apply `../../_refs/shared/ui-self-review.md` at the first runnable material change.
- Small explicit low-risk fix: bound behavior, acceptance, owner and checks.
  Use targeted reads, minimal edits, focused tests and concise review.
- Ambiguous, architectural, cross-cutting, security-sensitive, destructive,
  concurrency-sensitive, or public-contract change: full workflow.

`implement`, `build` and `create` express write intent, not spec or plan approval.
A fixture, lab, benchmark, disposable repository or scoped prompt never waives
an approval gate, entry requirement or artifact.

A non-trivial implementation request without a valid approved plan must
route to `sdcorejs-brainstorming`. It is not confirmed implementation.

At real project entry/resume, run `sdcorejs-cleanup (lifecycle-assess)` via
`../../_refs/cleanup/resource-lifecycle.md` once for bounded legacy proposals.
Share offer suppression; bootstrap/Q&A starts no scan.
On resume, call `recoverGitLabMerges` for pending requests before legacy offers.

## Governed Workflow

```text
brainstorming
  -> spec (explicit approval + immutable approved snapshot)
  -> plan (explicit approval + immutable approved snapshot)
  -> execute-plan (track detection + execution policy)
  -> delegated or parent executor/generic harness
  -> finish gate and mandatory tail
```

Silence is never spec or plan approval; ambiguous/unconfirmed scope cannot
generate code. Product/design/test/AI-agent stay first-class; unsupported
stacks use the generic execute-plan harness.

`sdcorejs-subagent-driven-development` owns approved-plan delegation.
Debug/review/explore assess 2+ substantial independent read-only domains via
`sdcorejs-parallel-dispatch` without parallel wording. Owner hooks retain
authority, execution-choice and non-recursion gates.

## Invariants

- Verify before claiming pass, fixed, built, or done.
- Apply `../../_refs/harness/communication-economy.md` just in time for response
  profiles, progress, runtime-context handoff, or related-artifact selection.
  Default routine output to compact professional sentences; expand for
  approval, security, destructive action, ambiguity, failure, or blockers.
- Send authoritative typed context only to its consumer. For unknown or
  unsupported `runtime_context_channel`, use validated portable `context.pass`.
- Track progress in runtime, never in `.sdcorejs/**` session files.
- Every durable `.sdcorejs/**` producer propagates `artifact_context`.
- Finish gates, verification-before-done, and no-writes-after-branch-ready stay
  mandatory where the selected workflow requires them.
- Open user choices, including direct Design: apply
  `../../_refs/adlc/visual-offer-policy.md` before deciding; preserve `visual_companion`
  across routing. Fixed work needs no visual loading or invitation.
- Use `../../_refs/shared/user-choice-prompt.md` only for decisions. Offer native
  options where supported or numbered Markdown.
- Match the user’s language. Keep reusable prose and identifiers in English.
- Scope changes, dependencies, migrations, environment changes, commits,
  pushes, tags, releases and new skills require contract authority.
- Separate `track`, `stack_profile`, `capability_profile`, `repository_role`,
  `artifact_owner_repository_id` and `execution_host_repository_id` (execution host).
  Never infer artifact ownership from the current working directory.
- Resolve aliases via `../../_refs/shared/system-registry.mjs`. Use generic harness
  and portable contract fallbacks for unknown stacks and capabilities.

## Track Map

Resolve `../../_refs/shared/system-registry.json` directly. Never copy this
checked table into durable artifacts.

| Canonical track | Executor |
|---|---|
| `ai-agent` | `sdcorejs-ai-agent` |
| `angular` | `sdcorejs-angular` |
| `design` | `sdcorejs-design` |
| `documentation` | `sdcorejs-documentation` |
| `fullstack` | `sdcorejs-execute-plan` generic harness |
| `general` | `sdcorejs-execute-plan` generic harness |
| `nestjs` | `sdcorejs-nestjs` |
| `nextjs` | `sdcorejs-nextjs` |
| `node` | `sdcorejs-execute-plan` generic harness |
| `product` | `sdcorejs-product` |
| `react` | `sdcorejs-execute-plan` generic harness |
| `test` | `sdcorejs-test` |
| `workflow` | `sdcorejs-execute-plan` generic harness |

Output/asset/doc hygiene -> `sdcorejs-cleanup` (default read-only); offers grant
analysis only. Load `../../_refs/cleanup/workflow.md` for exact mutation authority.
Source refinement -> `sdcorejs-simplify`; test/data teardown -> `sdcorejs-test`;
quality review -> `sdcorejs-review`.

Broad simplification/refactor, under-specified AI-agent work, or unapproved
production ADLC expansion returns to brainstorming. Project summary/code-map
work belongs to `sdcorejs-explore`; documentation does not own project context.

Consistency and convention intent - "consistency review", "review naming
consistency", "review API conventions", singular/plural or casing drift - routes
to `sdcorejs-review` with the `consistency` dimension. Review stays read-only.
Reading or persisting `.sdcorejs/conventions/**` belongs to `sdcorejs-explore`
(`conventions-read` and `conventions-sync-write-approved`); `sdcorejs-git` never
generates or updates conventions.

Keep the risk baseline in `../../_refs/shared/finish-gate.md` on fast-fix paths.
