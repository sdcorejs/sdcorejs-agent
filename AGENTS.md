# SDCoreJS ADLC Agent

Agentic Development Life Cycle (ADLC) for developers and technical teams. Follow
`_refs/adlc/lifecycle.md` across 25 public skills. Private Node workspace:
validation-only. Runtime-localized output preserves locale marks. Keep identifiers, permissions, env
keys and routes in English.

Use `sdcorejs-content` for social editorial drafts only. Technical docs,
PRDs and code retain their owners. Drafts grant no publishing, scheduling
or messaging authority. Reuse scoped authority per `_refs/shared/session-authority.md`.

Authors check/restore tools per `authoring/skill-packs.md` and run independent
audit per `authoring/prerequisites.md`. Consumers exempt.

## Skill Source Language

Write `skills/**`, `_refs/**`, prompts, templates, examples and generated mirrors
in English only. Localize at runtime using placeholders like `<localized label>`.
Localization test prompts may use non-English input for dispatch/runtime-localization fixtures.

## Dispatch

Read frontmatter first (`name:`, `description:`), then only the selected body.

Use `_refs/shared/system-registry.json` for routing, artifact kinds and evidence.
Separate track, stack profile, capability profile, artifact owner, repository
role and execution host. Never infer ownership from the working directory.

Resolve overlapping intents in order.

1. User-named skill.
2. Approved spec → architecture if required. Approved plan → `sdcorejs-execute-plan`
   or `sdcorejs-subagent-driven-development` for explicit delegation.
3. `sdcorejs-product`, `sdcorejs-design` or `sdcorejs-test` for direct requests.
   A missing or read-only module checkout blocks module E2E writes, even in a portal.
4. Match utility requests to `sdcorejs-cleanup`, `sdcorejs-explore`, `sdcorejs-simplify`, `sdcorejs-documentation`
   and `sdcorejs-review` by intent. Use `sdcorejs-debug` for failing tests,
   `sdcorejs-repair-loop` for review fixes, `sdcorejs-ship` for readiness
   and Node engine parity, `sdcorejs-git` for Git artifacts after ship evidence.
5. Confirmed tracks use `sdcorejs-ai-agent`, `sdcorejs-nestjs`, `sdcorejs-nextjs`
   or `sdcorejs-angular`. Start concrete Angular forms, drawers and dialogs
   with `sdcorejs-angular` even with missing fields. Confirm stack and details
   there before edits.
6. Use `sdcorejs-brainstorming` for open choices, ambiguous scope, broad
   refactors and under-specified AI-agent work.

Apply `_refs/simplify/before-writing-code.md` before coding.
Keep post-test Simplify edits behavior-preserving and within the current diff.

`sdcorejs-cleanup` owns file hygiene and post-merge resources (default read-only).
Offers grant analysis only; mutations need exact authority. Load
`_refs/cleanup/workflow.md` or `_refs/cleanup/post-merge.md` for rules.

## Workflow

```text
brainstorming -> spec -> architecture when required -> plan -> execute-plan
  -> selected executor or generic harness -> mandatory finish gate
  -> test -> optional simplify -> focused tests -> review -> repair
  -> required docs/traceability -> authorized convention sync
  -> authorized current-task cleanup -> affected verification
  -> validation evidence -> convergence -> final read-only branch-ready
```

Keep one rule per file in `.sdcorejs/conventions/**`. Read-only `sdcorejs-review`
reports naming, API, route, casing, vocabulary, cross-layer and mapping drift.
Only the sequential or fan-in owner runs `sdcorejs-explore (conventions-sync-write-approved)`
after final code writes. See `_refs/shared/convention-context.md` and
`_refs/shared/review-consistency.md`.

Decision identities, conditional architecture, validation-map evidence, and
convergence are executable gates. Repair classifies external feedback before
writes. Internal `authoring/**` skills are never public or mirrored.

No write-producing step may run after final branch-ready unless branch-ready is
run again before any Git artifact handoff.

Approved-plan delegation uses `sdcorejs-subagent-driven-development`, with
parent fallback. Read-only parallel audits use `sdcorejs-parallel-dispatch`.
Debug/review/explore also assess 2+ substantial independent domains without
parallel wording; owner hooks preserve host/session authority, sequential/no-agent
choices and non-recursion. Require safe ownership, isolation and fan-in;
unknown independence stays with the owner. Unapproved writes return to planning.

Answer pure Q&A directly. Bounded low-risk fixes use targeted context, minimal
edits, focused verification and concise review without spec/plan artifacts.
Scope, ownership, risk or behavior growth requires the full workflow.

Canonical skills declare semantic `required-actions`; provider mappings and
tri-state capabilities live in `_refs/harness/capability-contract.json`.
Unsupported or unknown capabilities use portable Markdown and sequential
fallbacks.

Use compact, complete professional sentences. Use detailed output for approval,
security, destructive actions, ambiguity, conflicts, blockers and failed checks.
Load `_refs/harness/communication-economy.md` for profiles, progress and handoffs.
Preserve exact identifiers, evidence and typed context. Use validated portable
handoffs when runtime context channels are unsupported or unknown.

## Production ADLC Scope Decision

Current approved scope is an engineering-focused ADLC skill pack: governed
product/design/test evidence, supported code generation, AI-agent application
contracts, technical security guidance, branch hygiene, Git artifacts, and
recovery memory.

Do **not** add new production-ADLC skills or refs for CI/CD pipelines, IaC, staging/production promotion, observability, incident response, SRE runbooks, migration rollout, compliance gates, or release governance until the user explicitly approves that expansion. If requested, start with `sdcorejs-brainstorming` and an approved spec/plan before authoring new skill/ref surfaces.

## Mandatory Execution Discipline

For non-trivial work, create outcome-based runtime progress per
`_refs/shared/tasklist.md`. Update on meaningful events. Disclose skipped checks.

## Mandatory Rules

1. Project context first when needed: apply the read-only
   `_refs/shared/project-context.md`; use summary when valid and targeted reads
   when it is missing or stale.
2. Requirements before code: use `sdcorejs-brainstorming` until minimum blockers are confirmed.
3. Spec/plan gates use explicit approval or scoped session delegation; silence is neither.
4. Approved snapshots: `sdcorejs-spec` and `sdcorejs-plan` write approved snapshots themselves before the next phase.
5. Execute approved plans through `sdcorejs-execute-plan`; it owns track,
   profile, generic fallback, and execution-mode resolution.
6. Finish gate is mandatory after every code-generation run, including direct track executor requests.
7. Evidence before claims: never say pass, fixed, built, or done without current verification output.
8. Durable execution records and explicitly owned backlog artifacts write to
   the target project, not to this agent repo. Live task progress remains in
   the thread/harness.
9. Mojibake is a blocking defect in prompts, docs, skills, comments, and user-facing strings.
10. Use supported native interaction when available and portable numbered
    Markdown otherwise. Written replies remain authoritative.
11. Keep source English-only and localize generated runtime output.
12. Do not author new skills without explicit user approval.
13. Do not expand into production ADLC skill/ref coverage without the explicit approval described in **Production ADLC Scope Decision**.
14. Local runtime/Visual Companion state needs purpose-bound consent and stays
    `local_only`. Capability and visual selection are not approval; browser
    opening has separate consent.

## Session-Start Ritual

Apply `_refs/shared/project-context.md`: explicit/current evidence first, then
valid summary sections and relationship-matched artifacts. Ignore legacy session
checkpoints. Read persona only when relevant; live progress stays in the runtime.

## Reference Loading

Apply the JIT hooks in `_refs/shared/runtime-protocols.md`. Load:

- `_refs/harness/capability-contract.json` for capability resolution.
- `_refs/shared/artifact-lifecycle.md` before artifact writes or Git closure.
- `_refs/shared/user-choice-prompt.md` before choices or approvals.
- Relevant `_refs/adlc/*.md` for brainstorming, architecture, spec or plan.
- `_refs/shared/testing-philosophy.md` for tests.
- Decision coverage, validation-map and convergence references at their gates.
- `_refs/simplify/**` for refinement.
- `_refs/angular/core-docs-fetch.mjs` before Core UI.
- `_refs/<track>/review-*.md` during review.
- `_refs/orchestration/workspace-isolation.md` for isolation.
- `_refs/orchestration/tail/verify-before-done.md` for verify-before-done.
- `_refs/orchestration/tail/branch-ready.md` for branch-ready.

## Shared reference

Before track execution or its finish chain, read the relevant executor/provider and tail sections of `AGENTS.reference.md`.

For small edits, apply the risk baseline in `_refs/shared/finish-gate.md`.
