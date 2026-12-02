# Workflow and Governance Reference

This reference moved from the repository README. For installation and first use, start with the [README](../README.md).

## Workflow

```text
Request
  -> sdcorejs-brainstorming
       Explore if needed, then confirm blockers.
  -> sdcorejs-spec
       Write spec, ask for approval, and persist approved spec.
  -> sdcorejs-architecture (conditional)
       Approve architecture only for architecture-significant scope.
  -> sdcorejs-plan
       Write numbered plan, ask for approval, and persist approved plan.
  -> sdcorejs-execute-plan
       Detect track; compile execution opportunities from the approved plan.
  -> sdcorejs-subagent-driven-development (when delegation is available)
       Run fresh workers in dependency waves with bounded concurrency.
  -> executor
       ai-agent | angular | nestjs | nextjs | product | design | test | generic harness
  -> finish gate and tail chain
       sdcorejs-test -> optional sdcorejs-simplify -> affected focused tests
       -> sdcorejs-review / repair-loop, including verified external feedback
       write-producing docs/task/memory artifacts first
       -> authorized current-task cleanup -> affected verification
       -> sdcorejs-ship (validation-map and convergence verification)
       -> sdcorejs-ship (branch-ready mode as the final read-only gate)
```

The two approval gates and approved snapshot writes live inside `sdcorejs-spec`
and `sdcorejs-plan`. `sdcorejs-execute-plan` owns track detection,
AI-agent/product/design/test routing, generic fallback, and execution-policy
resolution. `sdcorejs-subagent-driven-development` owns the delegated lifecycle;
`sdcorejs-parallel-dispatch` remains its low-level scheduler. The runtime first
attests delegation, concurrency, cancellation, result-reference, and workspace
isolation capabilities, then selects parallel fresh workers, sequential fresh
workers, or parent execution without treating static adapter metadata as proof.
No write-producing step may run after final branch-ready unless branch-ready is
run again before Git artifacts.

Ordinary debug, review, and exploration requests also check for substantial
independent work after initial scoped reads; you do not need to name a parallel
skill. For example, unrelated failure groups can be investigated concurrently
and returned as one evidence-backed diagnosis. Shared causes, small tasks,
unknown independence, and sequential/no-agent requests stay with the owner.
Read-only investigation never grants fix permission; parallel implementation
still follows the approved-plan lifecycle and current host capabilities.

## Governance Contracts

- Decision coverage preserves current assumptions, decisions, requirements,
  acceptance criteria, and invariants as stable `A-*`, `D-*`, `R-*`, `AC-*`,
  and `INV-*` identities. Goal-backward checking rejects plans that omit the
  task, path, or evidence needed to prove an approved outcome.
- `sdcorejs-architecture` remains a conditional gate, not mandatory ceremony.
  Cross-repository ownership, public contracts, security boundaries, and other
  architecture-significant work require an approved architecture artifact; a
  small cohesive change records a concrete not-applicable reason.
- `sdcorejs-subagent-driven-development` is the twenty-third public skill. It
  turns an approved plan into dependency-aware worker waves, while preserving
  `sdcorejs-parallel-dispatch` as the reusable low-level scheduling contract.
- `plan_context.validation_map` is the planning authority. Test preserves its
  exact coverage projection, appends actual runs/cases, and emits only current
  approved evidence IDs. A green but unrelated command cannot satisfy an AC.
- The convergence evaluator joins approved intent/artifacts to executed
  task-path-symbol trace, current test/review evidence, architecture and
  convention conformance, required ledgers, source/module identity, and artifact
  closure. Verify-before-done evaluates it; branch-ready and Git recheck the
  compact result plus its hash-verified receipt against approved change/mode
  and current state. Git derives identity from repositories and approved plans.
- Conventions remain an `sdcorejs-explore` action lifecycle, not a public
  `sdcorejs-conventions` skill. Observed patterns are advisory; only a separately
  authorized conventions-sync action persists accepted rules.
- External review feedback is handled inside `sdcorejs-repair-loop`: it is
  re-read, technically verified, classified, and either repaired within explicit
  tiered authority or answered with revision/path/hash-bound pushback. Writes
  stay inside intersected scopes and carry pre/post hashes plus test-integrity
  proof. Unclear/conflicting feedback and unapproved API migrations do not write.
- Internal `sdcorejs-skill-authoring` lives under `authoring/**` and is excluded
  from public inventories, mirrors, manifests, and the site. The public ceiling
  is 25 skills after the authorized Content addition. Its gate derives inventory/routing hashes from the repo and
  validates linked RED/GREEN/REFACTOR records and complete live-matrix schemas.
- Deterministic contract tests, prepared-environment Full E2E, and authorized
  live-agent evidence are separate layers. A deterministic pass never implies a
  Full E2E or live-agent pass, and unavailable live validation is `NOT RUN`.

Pure Q&A answers directly. Small, explicit, low-risk fixes use targeted context,
the smallest edit, focused verification, and concise review; they escalate to
the full workflow if scope, risk, ownership, or behavior grows.

Canonical skills declare provider-neutral `required-actions`.
`_refs/harness/capability-contract.json` maps those actions and tri-state
capabilities for Codex, Claude Code, Cursor, and Copilot. Unsupported or unknown
capabilities retain numbered Markdown, static visual, and sequential parent
fallbacks.

## Communication Economy Policy

The Communication Economy Policy improves visible-output and portable-handoff
efficiency through just-in-time context and fewer repeated blocks. Current
evidence does not establish broad token or cost reduction. The policy does not
optimize output length in isolation or turn responses into fragments. Compact
output remains localized, grammatical, and written in complete professional
sentences.

Runtime communication has three distinct layers:

- Authoritative runtime context retains the typed fields required by the next
  consumer for routing, approval, security, verification, and artifact closure.
- User projection reports only the outcome, material evidence, risk, blocker,
  and next decision that the user needs.
- Portable handoff carries required IDs, paths, hashes, state deltas, evidence
  references, and the exact next consumer when a structured runtime context
  channel is unsupported or unknown. Its shape-aware matrix also preserves
  independent test lifecycle/evidence and parallel ownership/fan-in state, and
  rejects missing approval identity or embedded spec/plan/diff/log bodies.

The default profile is `compact`; normal technical explanation and review
findings use `standard`; approval, security, destructive action, ambiguity,
order-sensitive work, public-contract decisions, failed verification, and
unresolved blockers automatically use `detailed`. A user may request `compact`,
`standard`, `detailed`, or `full context`, but a shorter request cannot obscure
an approval scope or safety consequence. Code, commands, paths, identifiers,
hashes, errors, numbers, and verification results remain exact.

Detailed policy is loaded just in time from
`_refs/harness/communication-economy.md`. This is a communication contract, not
a workflow gate or a new `sdcorejs-caveman` skill.

## Review consistency and project bootstrap

Review now records evidence coverage for semantic naming/routes, effective
permissions/owner/tenant protection, list/detail/form patterns and hardcoded
assumptions. Complete-data consumers must account for continuation and server
limits: pageSize 1000 does not prove that 1,001 records were loaded. Findings
include a trigger, source location, impact and the missing proving test.
Calendar dates, timestamps, durations, maps and irregular plurals are classified
by meaning; accepted public aliases and scoped exceptions are preserved.

Small fixes retain a proportional baseline. Optional project AGENTS setup is
owned by Explore and described in [_refs/shared/project-bootstrap.md](../_refs/shared/project-bootstrap.md).
It defaults to disabled. Manual setup needs explicit authority; standing sync
needs a trusted policy and completed convention sync. Human text outside the
managed block is preserved. If safe writer ownership cannot be established,
Explore returns a patch proposal. Disable stops future sync without deleting rules.

Legacy review contexts report unknown coverage. New contexts cannot claim a
complete baseline with missing/stale evidence. Run the focused regression suites
with npm run test:e2e:review-behavior and npm run test:e2e:project-bootstrap.
The internal npm run eval:review:offline checks fixtures, routing and contracts;
it does not prove that a language model detects defects. Real fresh-reviewer
captures and adjudication remain a separate capability acceptance step.
