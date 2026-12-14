---
name: sdcorejs-parallel-dispatch
description: Use when two or more substantial independent investigations, failure groups, review scopes, or codebase explorations can proceed without shared mutation or sequential dependencies, even without explicit parallel wording. Also handles requested parallel audits and approved-plan wave scheduling/fan-in for execute-plan or subagent-driven-development. Keep debug/review/explore as the task owner; assess independence and authority before dispatch. Runtime-localized.
allowed-tools: Agent, AskUserQuestion, Bash, Edit, Glob, Grep, Read, TodoWrite, Write
metadata:
  author: "SDCoreJS <19191193+sdcorejs@users.noreply.github.com>"
---

<!-- claude-adapter: generated from required-actions; do not edit mirror by hand -->

**Path resolution:** Resolve `../../_refs/...` relative to this `SKILL.md`. Resolve another SDCoreJS skill by opening the sibling folder `../<skill-name>/SKILL.md`.


# Parallel Dispatch

## Worked example

**Request** — “Audit the public API and documentation independently. Report findings only.”

**Expected response** — Give one authorized reader the current API surface and another the published examples. Pin both to the same revision. Request evidence by path and merge findings by operation. Preserve conflicting observations for inspection. Do not grant either reader write access.

### Related requests

- “Review access rules and localization independently.” Assign separate read-only scopes with the same revision. Require each reviewer to cite the evidence for its findings.
- “Fix these overlapping handlers at the same time.” Use one writer for overlapping changes. Independent investigation may continue only within the granted scope.

### Troubleshooting

If a worker times out, report the uncovered scope and retry only that unit when permitted. If the host cannot delegate, perform the permitted checks sequentially and identify the missing independent coverage. Do not claim parallel execution.

## Shared Protocols

Read `../../_refs/shared/runtime-protocols.md` and the complete
`../../_refs/orchestration/parallel-protocol.md`; use its deterministic validators
rather than reimplementing them in prompts. For write-capable work, load
`../../_refs/orchestration/workspace-isolation.md` and assign one owner for every
shared artifact. Verify plan identity with
`../../_refs/shared/approved-artifact.mjs`, resolve roles/tracks through
`../../_refs/shared/system-registry.json`, and build every unit envelope with
`../../_refs/orchestration/parallel-protocol.mjs`. Load
`../../_refs/harness/delegation-policy.json` and
`../../_refs/harness/task-brief.md` only after dispatch is feasible.

Run `node ../../_refs/harness/check.mjs parallel-protocol --input dispatch-context.json` with the current workflow input. Use `parallel-protocol --help` on the same CLI for its JSON shape.

## Purpose

This skill is the low-level fail-closed scheduler for parallel work. It validates
a protocol-v2 contract, classifies the dependency topology, schedules only
mechanically safe waves, integrates immutable or exact-diff results
deterministically, and runs global verification plus the final read-only
branch-ready gate. `sdcorejs-subagent-driven-development` owns the higher-level
fresh-worker and two-stage-review lifecycle.

The public compatibility verdicts remain:

- `SEQUENTIAL`
- `PARALLEL-CANDIDATE`
- `ROLE-SPLIT`

The underlying topology is one of `READ_ONLY_FANOUT`,
`INDEPENDENT_WRITE_UNITS`, `CONTRACT_BOUND_ROLES`, or `SEQUENTIAL_DAG`.

Parent write permission is narrow: it may write an approved, change-scoped
protocol artifact under the target `.sdcorejs/` area and may apply validated
unit results in the integration workspace. Runtime `task_brief` and
`review_package` messages stay in the harness/thread and never become mutable
`.sdcorejs/**` checkpoints. The parent does not own implementation files.
Workers may create only approved change-scoped artifacts and must not update
summary, persona, memory, or living track backlogs. The named
integration owner updates shared artifacts once after fan-in and emits the
merged `artifact_context`. Shared implementation paths belong to a concrete
unit; shared/coordinated files and module gitlinks belong only to the named
`integration-unit`. `parent-contract-only` owns contract metadata only.
In the read-only contract, the parent and units make no writes.

## Entry Contracts

### Recognize the opportunity

After a bounded initial pass, evaluate parallel work for two or more substantial
problem domains. Examples include unrelated failing suites, independent module
audits, and separate feature traces. The user need not name this skill or say
"parallel". Keep `sdcorejs-debug`, `sdcorejs-review`, or `sdcorejs-explore` as the
semantic owner; this skill supplies scheduling, not a competing task lifecycle.

Apply `assessReadOnlyOpportunity` from `../../_refs/orchestration/parallel-protocol.mjs`
using the evidence contract in that reference. A candidate is not dispatch
permission: preserve host/session restrictions, user sequential/no-agent choices,
current capability attestation, and the complete protocol below. Workers never
evaluate another fan-out. Do not ask for an execution-mode choice when current
authority already covers safe read-only delegation.

Group by the problem being investigated, not by file count. A shared fixture,
common regression, unknown relationship, dependent output, conflicting resource,
or cheap lookup stays with the owner. Reassess only after new evidence changes
the grouping. Read-only source overlap is allowed; mutable test/cache/database
state is not a shared-readonly resource. No worker may run a mutating repro under
the report-only contract.

### Select the authority branch

Accept exactly one discriminated contract branch:

1. `approved-plan` for every write-capable unit. It requires a contract ID,
   immutable approved-plan path and hash, frozen-contract identity, working-tree
   preflight, per-unit workspace/result protocol, and mandatory final tail.
2. `read-only-request` for report/evidence-only fan-out. It requires request and
   scope hashes plus `write_policy: deny`. It must not invent approved-plan
   fields. Every unit uses `shared-readonly`, has no writable paths, returns a
   report, and fails if the before/after changed-path snapshot is non-empty.

Unapproved implementation returns to `sdcorejs-plan`. A direct write-capable
invocation must run the same working-tree preflight as `sdcorejs-execute-plan`;
direct invocation is not a bypass.

A bug-fix request can delegate its evidence-only investigation without delegating
the fix. Return findings to `sdcorejs-debug`; bounded parent fixes retain their
existing session authority. Write-capable parallel fixes still require an
approved plan through `sdcorejs-subagent-driven-development`. Read-only results
never upgrade to repair permission.

## Workflow

### 1. Precheck

1. Assemble read-only `project_context`. Use valid summary sections when
   available; otherwise continue with targeted reads or a scoped code map. Do
   not refresh the summary merely because execution is write-approved.
2. For writes verify the immutable approved artifact; for read-only work verify
   request/scope identity with no plan fields. Validate the contract union,
   artifact ID/hash, repository owner, registry role, and source revision.
3. Capture current branch, HEAD, staged, unstaged, untracked, dirty-diff hash,
   unrelated dirty paths, and intended-output overlap.
4. Build current-session evidence through
   `../../_refs/harness/runtime-attestation.mjs`; static values in
   `../../_refs/harness/capability-contract.json` are defaults, not runtime proof.
   Unknown capability never enables dispatch. Return a blocked parallel verdict
   to the caller so delegated execution can use sequential fresh workers before
   considering parent execution.
5. Derive paths, stacks, executors, commands, roles, and resources from the
   approved plan for writes or the read-only request scope for reports, plus target evidence. Do not assume a framework or directory
   layout.
6. Call `compileParallelContext({plan_context, runtime_capabilities})` for writes,
   or `compileParallelContext({read_only_context, runtime_capabilities})` for a
   validated read-only context. Preserve empty writable paths, report results
   and denied mutations. The helper produces dependency waves and the parallel
   opportunity report, then complete every dispatch-readiness field.
7. Emit the complete `parallel_context` from the protocol reference. Keep it
   authoritative and internal by default; pass it to the execute-plan parent or
   final ship consumer through `context.pass`. If
   `runtime_context_channel` is `unsupported` or `unknown`, use the validated
   portable matrix so contract identity, ownership, unit result identity,
   deterministic fan-in state, global verification, and final-tail state are
   preserved without embedding plan, diff, or log bodies.
8. Carry one runtime `artifact_context` per change. Workers return only their
   owned change-scoped entries; the integration owner performs deterministic
   merge and owns shared entries.

The emitted context begins with:

```yaml
parallel_context:
  schema_version: 2
  contract: <approved-plan or read-only-request>
  target:
    stack_profile: <detected or plan-provided profile>
  units: []
  global_verification: {}
```

For consumers that still read `allowed_paths_by_unit`, provide it only as a
derived compatibility projection of `units[].ownership.allowed_paths`. The
protocol-v2 unit records, `prohibited_paths`, and `shared_files` ownership are
authoritative; the projection cannot grant write permission.

If the working tree, contract, runtime, or target boundary cannot be proven
safe, return `SEQUENTIAL`, return to the appropriate plan/execution decision,
or mark the run `BLOCKED`; do not dispatch optimistically.

### 2. Classify And Wave

Build a dependency/resource graph from each unit's `depends_on`, `produces`,
`consumes`, repository ID, Git root, allowed/prohibited paths, generated
outputs, shared config, module gitlinks, exclusive resources, shared read-only
resources, ports, database namespace, temp/cache/coverage roots, and expected
cost. The same relative path in different repository identities is disjoint;
different repository identities may never share one physical Git root.

- Read-only audits may share one checkout.
- Two expensive independent write units are enough to justify parallelism.
- Heterogeneous independent units may run together when ownership is disjoint.
- Contract-bound roles run as plan-derived DAG waves, not as an unconditional
  Product/Design/Backend/Frontend/QC flat wave.
- Resource or path conflicts force separate waves or sequential execution.
- Cross-stack test authoring may run early; execution waits for required
  integrated implementation results.

Do not dispatch approval gates, contract drafting, shared-file mutation, or a
single cheap task.

### 3. Isolate And Brief

Each write unit must have a known workspace strategy, path, branch when
applicable, common base HEAD, ownership scope, resource allocation,
verification command/cwd, result type, failure policy, and current contract
hash. Supported strategies are:

- `shared-readonly`
- `disjoint-same-tree`, only after mechanical path and resource checks
- `worktree`, with a distinct unit worktree/result and separate integration
  workspace

Create the exact runtime `task_brief` from `../../_refs/harness/task-brief.md`.
Its immutable `dispatch_envelope` carries contract ID, plan artifact ID/hash,
repository ID/role, module ID, Git root, source revision, allowed/prohibited
paths, read/write authority, required validations, and output evidence
contract. Reference only the bounded approved plan step needed by the unit.
Never paste a full spec, full plan, or repository summary into each worker. A
unit may not self-certify path compliance, cross into another Git root, edit an
unassigned shared path, mutate approved artifacts, stage, commit, push, or
spawn subagents. If a commit result is selected, the primary integration agent
creates the immutable snapshot from the mechanically validated worker diff.

Start a fresh isolated worker context with only its brief; do not fork the full
parent conversation. Include exact failures or questions, scoped paths, expected
versus observed behavior, relevant evidence, constraints, and the required report.
If history isolation cannot be established, keep the investigation in the parent.
For read-only work use the request/scope envelope branch and report output, not
invented plan approval fields; see `../../_refs/harness/task-brief.md`.

Select one role (`explorer`, `test_writer`, `docs_writer`, `reviewer`, or
`implementation_worker`) and semantic model tier (`fast`, `balanced`, or
`deep`) from `../../_refs/harness/delegation-policy.json`.

- Fast workers are limited to bounded documentation or test scaffolding after
  behavior, acceptance criteria, test layer, and owned paths are confirmed.
- Test writing is not inherently simple. Security, concurrency, flaky,
  integration-root-cause, and public-contract tests use balanced or deep.
- Architecture, security review, public-contract decisions, and final
  acceptance remain with the primary integration agent or a deep reviewer.
- Runtime may select a semantic tier by role, but security, schema, and
  integration decisions remain with the primary integration agent.
- When model override is unsupported or unknown, inherit the parent model and
  record the limitation. Never require a provider model ID.
- Do not create a worker just to run one command. Delegate execution only for
  independent suites or substantial log analysis.

### 4. Dispatch And Collect

Dispatch only units whose dependencies are satisfied. Respect the runtime's
effective concurrency. If calls serialize, run explicit sequential waves and
report that real concurrency was unavailable.

Each result returns the exact runtime `review_package` plus its commit, patch,
exact working-tree diff, or report; expected base; actual changed paths
computed by the parent; exit code; blockers; and evidence digest. A missing
result, non-zero claimed success, wrong cwd/base, timeout, deterministic
path/contract violation, or unexpected write fails or blocks the unit under the
protocol state machine. Evidence repeats repository ID/role, module ID, and
source revision; partial failure remains visible in the collected unit matrix.

### 5. Review, Repair, And Fan In

For `read-only-request`, follow the report fan-in in the protocol: verify source
identity and unchanged paths, spot-check evidence, reconcile and deduplicate
reports, preserve partial failures, then return to the semantic owner. Do not
apply the implementation repair/merge or ship tail to report-only work.

For `approved-plan` write results:

For each result:

1. Recompute changed paths from Git/filesystem evidence.
2. Run the mandatory path-boundary validator from the protocol reference.
3. Validate base ancestry/result identity and Stage A scope compliance.
4. Run Stage B `sdcorejs-review` for changed code.
5. Prefer `agent.resume` to return valid findings to the original implementer,
   using an explicit `repair_assignment` bound to the original owner,
   workspace, base result, current contract hash, and allowlist. Permit at most
   three scoped repair rounds; then escalate to the parent/deeper role. Escalate
   immediately if a finding changes architecture, security, or public behavior.
6. Re-run Stage A, Stage B, path validation, and unit verification after writes.
7. The parent re-reads the current diff and fresh evidence; then fan in only a
   `PASSED` unit, one at a time, in declared merge order using the
   declared cherry-pick, patch, or disjoint-same-tree strategy.
8. Run required integration probes after each accepted result.

Deferred blocking findings produce `BLOCKED`, never `PASSED`. A cross-unit
repair requires recorded integration ownership transfer and invalidates all
affected evidence.

### 6. Contract Change Control

Never mutate an approved plan or frozen contract in place.

- A non-semantic erratum creates a new revision/hash record and re-evaluates
  affected evidence.
- A material change transitions to `PLAN_REVISION_REQUIRED`, stops affected
  dispatch/fan-in, returns to `sdcorejs-plan`, obtains approval for a new
  immutable plan revision, marks dependent old results/evidence `STALE`, and
  re-briefs affected units.

### 7. Global Verification And Final Tail

This implementation tail applies to write-capable work. Read-only work finishes
with report verification and the owning workflow's response.

After deterministic fan-in, run every discovered global command against the
exact integrated HEAD/diff. Each evidence record contains command, cwd,
timestamps, exit code, associated result identity, output digest, and
environment fingerprint.

Run `sdcorejs-git` only after fan-in. Before final verification, the integration
owner updates any authorized summary, persona, memory, or living backlog once;
workers never write those shared artifacts.

For write-capable work, `verify_before_done`, `branch_ready_final_gate`, and
`no_writes_after_branch_ready` are always true. Run all write-producing tail
steps before `sdcorejs-ship (verify-before-done mode)`, then run
`sdcorejs-ship (branch-ready mode)` as the last read-only gate. Any later write
invalidates the corresponding evidence and requires rerunning the gate.
No writes after branch-ready are permitted without that invalidation and rerun.

## Reporting

Report the topology, compatibility verdict, runtime capability/fallback,
per-unit status/result/evidence, integration order and atomicity outcome,
global checks, final gate, and genuine blockers. Distinguish deterministic
local simulation from real runtime concurrency evidence.

## Rules

### Must do

- Validate protocol v2 before dispatch.
- Validate every dispatch envelope and worker action mechanically.
- Fail closed on unknown write-heavy capability, ownership, base, workspace, or
  result identity for parallel dispatch; return evidence so the caller can use
  sequential fresh workers before parent fallback.
- Mechanically compute actual changed paths and store the normalized list.
- Use plan-derived DAG waves and deterministic integration.
- Keep approved snapshots immutable and stale old evidence after revision.
- Keep live progress in runtime task state; never coordinate through a session
  checkpoint file.
- Require explicit ownership for shared artifacts and merge `artifact_context`
  deterministically after fan-in.
- Route repairs to an explicit owner/workspace.
- Keep task briefs and review packages runtime-only and bounded.
- Surface partial failures and unsupported cancellation honestly.
- Run global verification and final branch-ready on the final write-capable state;
  validate report-only evidence without introducing write-producing tail steps.

### Must not

- Require fake approved-plan fields for read-only requests.
- Treat disjoint application files as sufficient isolation proof.
- Let a prompt allowlist replace mechanical path validation.
- Use `parent` as an implementation-file owner; use a concrete unit,
  `integration-unit`, or `parent-contract-only`.
- Retry deterministic path or contract violations automatically.
- Fan in failed, blocked, cancelled, or stale units.
- Hard-code one framework, package manager, directory layout, or five-role wave.
- Hard-code a provider or model name in the canonical contract.
- Let a worker expand Git roots, own coordinated integration paths, mutate
  approved artifacts, stage, commit, or push.
- Promise timeout/cancellation/concurrency a runtime cannot provide.
- Write after final branch-ready without invalidating and rerunning it.

## Cross-references

- `../../_refs/orchestration/parallel-protocol.md` - normative schema, validators,
  state machine, fan-in, failure, repair, and evidence semantics.
- `../../_refs/orchestration/parallel-protocol.mjs` - distributed deterministic
  validator implementation used by runtime automation and tests.
- `../../_refs/orchestration/workspace-isolation.md` - safe unit/integration workspace
  creation and cleanup ownership.
- `sdcorejs-execute-plan` - approved-plan execution entrypoint.
- `sdcorejs-subagent-driven-development` - fresh-worker lifecycle and fallback owner.
- `sdcorejs-plan` - immutable plan creation and revision approval.
- `sdcorejs-review`, `sdcorejs-repair-loop`, and `sdcorejs-ship` - per-unit
  review/repair and final verification gates.
