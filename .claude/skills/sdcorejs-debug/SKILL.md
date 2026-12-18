---
name: sdcorejs-debug
description: Systematic debugging for concrete bugs, failing tests, root-cause investigation, wrong behavior, flaky/CI/prod-only failures, runtime/build errors, or performance anomalies. Includes report-only diagnosis and multiple independent failure groups with a parallel-opportunity check. Use sdcorejs-test for write/run/plan tests without diagnostic intent. Runtime-localized.
allowed-tools: AskUserQuestion, Bash, Edit, Glob, Grep, Read, TodoWrite, Write
metadata:
  author: "SDCoreJS <19191193+sdcorejs@users.noreply.github.com>"
---

<!-- claude-adapter: generated from required-actions; do not edit mirror by hand -->

**Path resolution:** Resolve `../../_refs/...` relative to this `SKILL.md`. Resolve another SDCoreJS skill by opening the sibling folder `../<skill-name>/SKILL.md`.


# Debug - Evidence-Driven Root-Cause Workflow

## Worked example

**Request** — “The invoice test passes alone but fails after the refund suite. Explain the cause before editing.”

**Expected response** — Run the two cases in both orders on the same revision. Compare clock setup and teardown. If only refund-first fails and restoring the clock removes the failure, cite the leaking fixture, the two commands and the observed difference. Keep the diagnosis read-only.

### Troubleshooting

If both orders pass, record the runtime, seed and time zone and request the failing CI invocation. If setup failed before the test ran, fix or report that prerequisite separately. Do not attribute a setup failure to the assertion.

Read `../../_refs/shared/session-authority.md` before classification or any approval/finish transition. Reuse scoped session authority; preserve unresolved risk decisions.

## Purpose

`sdcorejs-debug` owns safe root-cause analysis for concrete failures:

- reproduce locally or evidence-confirm the bug;
- isolate the smallest failing case;
- classify `debug_mode`, `bug_class`, `stack_profile`, `repro_status`, and environment;
- form and falsify hypotheses with a visible Hypothesis Ledger;
- add temporary diagnostic instrumentation only when needed and track it;
- apply the smallest safe fix for the confirmed root cause;
- add or update a focused regression test when feasible;
- verify the original repro and regression surface;
- hand off to `sdcorejs-ship` before any commit, PR, changelog, or release flow.

It does not own broad feature implementation, unrelated test-plan generation, large new test suites, new test infrastructure, speculative fixes, direct Git artifacts, destructive production reproduction, or weakening tests to get a
green result.

## Shared Protocols

Read `../../_refs/shared/runtime-protocols.md` and load only the references needed by the current failure.

After the shared protocols and before edits, read these debugging refs:

- `../../_refs/shared/debugging-discipline.md`
- `../../_refs/shared/debug-command-discovery.md`
- `../../_refs/shared/debug-environment-guard.md`
- `../../_refs/shared/debug-context.md`
- `../../_refs/shared/debug-contract.mjs`

The executable debug contract consumes the central registry and stable artifact/repository identity. It binds the failing implementation, semantic owner repository/module, execution host, test evidence, environment
fingerprint, approved plan step or bounded direct session authorization, source fingerprint, and per-repository source revision map. Call
`evaluateDebugArtifact(artifact, {phase: 'attempt'})` before a write handoff.
After the fix, call with `{phase: 'completion'}` and current
`test_evidence.result: PASSED`; flaky completion also needs at least three
consecutive post-fix passes. First-attempt eligibility never requires future post-fix evidence. A ready attempt is not a fixed claim.

`direct_authorization` is a trusted runtime projection of the actual user request:
`source: explicit-user-request`, nonempty `request_id`, exact owner, revision,
source fingerprint, allowed paths and `bounded_low_risk: true`. Establish risk and authority from the session first; arbitrary caller JSON is not permission. Invalid plan metadata cannot fall back to direct authorization. Retain the
returned `attempt_context` unchanged for a direct fix. At completion, supply host-observed `post_fix_changed_paths` and current post-fix source/test identity;
the helper binds the attempt to the original authorization without rewriting its baseline fingerprint. Neither context is an authorization token from untrusted
input; the host must derive it from the observed attempt and filesystem delta.

## Routing Boundary

Use `sdcorejs-debug` for root-cause analysis and fixing bugs, including failing tests when the user asks to debug, fix, investigate, resolve, or find root cause.

Correct routing:

- "debug this failing test", "fix this failing Jest test", "root-cause this test failure", "investigate flaky test" -> `sdcorejs-debug`.
- "write tests for X", "add unit tests", "run the test suite", "create UAT cases", "what should be tested?" -> `sdcorejs-test`.
- `sdcorejs-test` may do read-only failing-output triage only when the user asks to explain, classify, or summarize output without changes.
- When failing output implies a production bug or needs source changes, `sdcorejs-test` hands off to `sdcorejs-debug` with `test_context`, `test_evidence`, and the smallest failing command.
- Preserve `test_status`, case/run IDs, environment/persona references, and
  redaction state. Carry `ui_capture_context` and `artifact_context` by
  reference/classification without attaching raw state, traces, or images.
  Start from the smallest reproduction and command; do not broaden the suite
  until the hypothesis needs it.
- `sdcorejs-debug` may add or update a small focused regression test during a bug fix when the existing runner and test style are clear. Large suites, new infrastructure, multiple test levels, complex UAT/e2e coverage, dependency installs, or browser binary installs belong to `sdcorejs-test`.

Do not invoke for feature requests phrased as new behavior, broad performance tuning without a concrete anomaly, review findings sets that belong to
`sdcorejs-repair-loop`, or readiness/delivery checks that belong to
`sdcorejs-ship`.

## Step 0 - Working-Tree And Context Preflight

Apply `../../_refs/shared/project-context.md#selective-memory-retrieval` once before forming a diagnostic hypothesis.

Before any source edit, inspect and record:

| Read-only check | Evidence to collect |
|---|---|
| `git branch --show-current` | Identify the branch or check for a detached HEAD. |
| `git rev-parse HEAD` | Pin the revision for this comparison. |
| `git status --short` | Separate existing edits from the current work. |
| `git diff --staged --stat` | Measure the staged changes. |
| `git diff --staged --name-status` | Check each staged path and change type. |
| `git diff --stat` | Compare unstaged scope with the request. |
| `git ls-files --others --exclude-standard` | Preserve untracked work. |

Preflight output must include:

```text
working_tree_preflight:
  branch:
  current_HEAD:
  staged_diffstat:
  unstaged_diffstat:
  untracked_files:
  allowed_edit_scope:
  unrelated_dirty_files:
  generated_vendor_build_outputs:
```

Rules:

- Apply `../../_refs/shared/session-authority.md` to the inspected diff and hunk ownership. Capture the baseline and recovery state before changing task-owned hunks.
- Run `evaluateWorkingTree` from `../../_refs/orchestration/execution-contract.mjs` with unrelated dirty paths and intended output paths. Leave disjoint edits untouched and unstaged and proceed within the authorized scope.
- Unknown hunk ownership or unrelated overlap blocks the affected writes. Continue independent read-only diagnosis. Resolve ownership or obtain scoped permission before touching those hunks.
- Do not stage, commit, push, or create PRs from `sdcorejs-debug`.
- Do not modify generated, vendor, build, coverage, cache, or runner output unless the bug is explicitly in generated artifacts and the repo convention supports editing them.

## Step 1 - Classify The Debug Session

Classify before applying stack-specific guidance or editing files. Unknown is
valid when evidence is insufficient, and classifications may change when new
evidence arrives.

Required `debug_mode` values:

```text
runtime-error | failing-test | wrong-behavior | flaky | ci-only | prod-only |
performance-anomaly | environment-config | dependency-regression |
security-sensitive | data-integrity | build-compile |
browser-device-specific | unknown
```

Required `bug_class` values:

```text
null-or-undefined | async-race | state-lifecycle | validation |
permission-authz | authentication | routing | database-query |
transaction-consistency | serialization-deserialization | caching-staleness |
timezone-locale | dependency-version | configuration | environment |
network-third-party | type-contract | test-contract |
performance-regression | memory-leak | unknown
```

Required `stack_profile` values:

```text
core-ui-angular | legacy-core-ui-angular | plain-angular |
sdcorejs-nestjs | plain-nestjs |
nextjs-build-website | plain-nextjs |
react-vite | react-cra | react-next-generic |
node-general | general
```

Required `repro_status` values:

```text
local-confirmed | evidence-confirmed | flaky-confirmed | blocked
```

Environment values:

```text
local | dev | staging | prod | unknown | mock
```

Classification rules:

- Evidence decides the label. Do not choose stack-specific bug classes or stack probes unless the target project uses that stack or dependency.
- For mixed or unknown stacks, use `general` or `node-general` and shared debugging rules.
- Do not let `unknown` become an excuse to patch. Gather evidence until a hypothesis is testable or mark `repro_status: blocked`.

## Step 2 - Profile-Aware Stack Detection

Detect the target stack from files, dependencies, imports, test files, runner
config, approved plans, and current error evidence.

Angular:

- Detect Angular from `angular.json`, `@angular/core`, components, modules, routes, or Angular tests.
- Use `core-ui-angular` only if `@sdcorejs/angular` is installed or the target code imports/uses it.
- Use `legacy-core-ui-angular` only if `@sd-angular/core` is installed or the target code imports/uses it.
- Use `plain-angular` when Angular is present but neither Core UI package is detected.
- Do not assume Core UI components, `Sd*` services, `SD_API_CONFIGURATION`, `src/libs/**/features/**`, or admin portal patterns for `plain-angular`.

NestJS:

- Detect NestJS from `nest-cli.json`, `@nestjs/*` dependencies, modules, controllers, providers, or Nest tests.
- Use `sdcorejs-nestjs` only if `@sdcorejs/nestjs` or strong SDCoreJS Nest conventions are detected.
- Use `plain-nestjs` when NestJS is present without SDCoreJS Nest evidence.
- Do not assume TypeORM, PostgreSQL, Zod, `SdContext`, `@HasPermission`, or `@sdcorejs/nestjs` for `plain-nestjs` unless detected.
- For plain NestJS, inspect the actual stack first: Prisma, Mongoose, TypeORM, class-validator/class-transformer, Zod, Fastify/Express, Passport/JWT, guards, interceptors, and pipes.

Next.js:

- Detect Next.js from `next.config.*`, `next` dependency, app/pages router files, `page.tsx`, `layout.tsx`, `route.ts`, or Next tests.
- Use `nextjs-build-website` only with strong build-website/public-site evidence such as `[locale]` i18n routing, typed i18n navigation, content/public-site structure, or prior `sdcorejs-nextjs` build-website context.
- Use `plain-nextjs` otherwise.
- Do not assume `[locale]`, `setRequestLocale`, typed i18n navigation, sitemap/public-site metadata, or build-website caching rules for `plain-nextjs`.

React and general:

- Use `react-vite`, `react-cra`, or `react-next-generic` only when the project signals that profile.
- Use `node-general` for Node tools, libraries, CLIs, scripts, or servers without a stronger framework profile.
- Use `general` for unsupported or mixed projects and debug from direct evidence only.

## Step 3 - Command Discovery And Environment Guard

Use `../../_refs/shared/debug-command-discovery.md` as the canonical command policy.
Before running repro or verification, discover the package manager, lockfiles,
workspace config, relevant `package.json` scripts, runner configs, original
failing command, and CI output. Prefer focused repro first, focused regression
second, and broader existing checks last. Do not mix package managers, invent
scripts, assume npm/npx/tsc commands, install tools, or run browser installs
without explicit approval; record missing, unsafe, or environment-blocked
commands in `commands_skipped`.

Use `../../_refs/shared/debug-environment-guard.md` as the canonical environment
policy. Before any repro touches browsers, APIs, databases, external systems,
or persistent state, classify the environment as `local | dev | staging | prod
| unknown | mock`, block destructive production/external side effects, and
record seed/setup/cleanup or blocked evidence in `debug_context`.

## Step 4 - Reproduce Or Evidence-Confirm

Use evidence-aware reproduction, not a rigid "must run locally" rule:

| repro_status | Definition | Verification rule |
|---|---|---|
| `local-confirmed` | The bug reproduces locally with a focused command or manual step. | Prefer 3/3 consistent repro when cheap and appropriate. |
| `evidence-confirmed` | Local execution is unavailable, but stack traces, CI logs, production logs, screenshots, sanitized payloads, or failing output isolate a likely root cause. | Mark confidence and do not claim the original environment is fixed until verified there. |
| `flaky-confirmed` | Repeated runs or logs show nondeterministic failure. | Treat nondeterminism as the bug; record pass/fail counts and do not claim fixed from one passing run. |
| `blocked` | Evidence is insufficient or required environment/data/access is unavailable. | Do not patch speculatively. Ask for missing evidence or propose safe instrumentation. |

Capture:

- observed behavior: exact redacted error, stack, command output, network response, screenshot summary, or input;
- expected behavior in the user's words or the contract;
- input/data/environment that triggered it;
- confidence: `high`, `medium`, or `low`.

### Independent investigation check

After initial evidence exposes 2+ substantial failure groups, apply
`assessReadOnlyOpportunity` in `../../_refs/orchestration/parallel-protocol.mjs` and
its reference contract, even without parallel wording. Unknown/shared causes
stay with one owner. On `evaluate-scheduler`, use `sdcorejs-parallel-dispatch`
with `read-only-request`; preserve host restrictions and sequential/no-agent
choices. Workers return hypotheses, confidence and evidence without fixes or
instrumentation. Reconcile and spot-check reports here before any authorized fix;
retain the hypothesis ledger and return discovered coupling to one investigation.

## Step 5 - Maintain The Hypothesis Ledger

Before any fix, create and update a visible Hypothesis Ledger:

| ID | Observation | Hypothesis | Predicted evidence | Falsification probe | Result | Status |
|---|---|---|---|---|---|---|
| H1 | Stack trace points to `user.name` | `user` is undefined when lookup returns 404 | missing-user repro throws before guard | run focused missing-user test | confirmed | ROOT |

Rules:

- Do not patch until at least one hypothesis is confirmed, unless the user explicitly approves a tactical mitigation.
- Do not keep more than 3 live hypotheses without gathering new evidence.
- Mark hypotheses as `confirmed`, `falsified`, `inconclusive`, or `root`.
- If all hypotheses are inconclusive, gather more evidence or escalate.
- Avoid shotgun debugging. Apply one coherent root-cause fix at a time.
- The final report must identify the root hypothesis or explain why root cause remains uncertain.

## Step 6 - Track Diagnostic Instrumentation

When adding logs, probes, temporary assertions, breakpoints, tracing, throw
probes, or debug-only assertions, maintain this ledger:

```text
Diagnostic Instrumentation Ledger:
- file:
- line_or_scope:
- purpose:
- sensitive_values_redacted:
- cleanup_required:
- cleanup_done:
- permanent_observability_approved:
```

Rules:

- Temporary instrumentation must be removed before final verification unless the user explicitly approves permanent observability.
- Do not leave noisy logs in production code.
- Do not log secrets, tokens, cookies, credentials, PII, full request bodies, or raw SQL parameter dumps.
- Permanent observability must be intentional, minimal, redacted, and consistent with project logging conventions.
- Final report must state whether diagnostic instrumentation remains.

## Step 7 - Fix Scope And Regression Tests

Fix the root cause with the smallest safe patch:

- If the request is diagnose-only, keep `write_authorized: false`; report the
  root cause and stop without implementation edits.
- In multi-repository work, resolve the repository that owns the defect before
  handing off any write. Never patch the execution host or portal merely
  because the debugger was invoked there.
- Treat stale test/source evidence as a blocker and do not mutate an approved
  spec, plan, approval hash, or acceptance criterion to make the failure
  disappear.
- Do not perform broad refactors during debugging.
- Do not apply multiple unrelated fixes in one pass.
- Do not hide symptoms with optional chaining, default values, catch-and-swallow blocks, retries, or null guards unless the confirmed hypothesis proves that this is the correct contract.
- Do not change public API, schema, security, permissions, migration behavior, or product contract without explicit approval.
- If the bug reveals a broader design issue, apply only the minimal safe mitigation and propose follow-up planning.

Regression test ownership:

- Add or update a small focused regression test when the existing runner and style are clear, the repro is cheap to capture, the file scope is obvious, and no new infrastructure is needed.
- Delegate to `sdcorejs-test` when new infrastructure, multiple test levels, a broad suite, complex UAT/e2e coverage, dependency installs, or browser binaries are needed.
- Do not add test dependencies from `sdcorejs-debug` without explicit approval.
- Do not weaken tests, delete tests, skip tests, loosen assertions, increase timeouts blindly, or mock away the behavior under test.
- If an existing test is wrong because of an approved contract change, require explicit approval before updating the expectation.

## Step 8 - Mode-Specific Rules

Flaky:

- Treat nondeterminism as the bug.
- Run repeated focused repro when cheap and record pass/fail counts.
- Look for shared state, timing, clock, random, order dependency, retries, race conditions, external services, and cleanup leaks.
- Do not claim fixed from a single passing run.

CI-only:

- Use CI logs, config, and environment differences as evidence.
- Compare package manager, Node/browser/OS versions, env vars, timezones, caches, parallelism, workspace paths, and lockfiles.
- If local repro is impossible, use `evidence-confirmed` and require CI verification before claiming fixed.

Prod-only:

- Require sanitized logs and payloads.
- Prefer safe instrumentation or feature-flagged diagnostics.
- Do not use raw production secrets/data or destructive production repro.
- Mark the fix unverified until production or staging confirmation exists.

Performance-anomaly:

- Debug only concrete wrong behavior or regression, not broad optimization.
- Use measured evidence such as timings, profiles, query plans, traces, or before/after command output.
- Avoid broad rewrites unless root cause requires them and the user approves.

Security-sensitive:

- Redact aggressively.
- Avoid printing exploit payloads, secrets, or sensitive identifiers unnecessarily.
- Consider a follow-up `sdcorejs-review` security review after the fix.
- Do not weaken auth, permission, validation, or crypto checks to make a path pass.

Data-integrity:

- Treat migrations, schema changes, backfills, deletions, and transactional fixes as high risk.
- Prefer read-only inspection first.
- Do not run destructive data changes without explicit approval plus backup/rollback strategy.

Dependency-regression:

- Isolate version and config changes before changing dependencies.
- Do not update or downgrade dependencies casually.
- If a dependency change is required, route delivery through `sdcorejs-ship` dependency-update discipline when present.
- Record lockfile, package manager, and changelog/migration evidence.

## Step 9 - Redaction Protocol

Never echo secret or PII values from `.env`, local config, CI files, shell
output, source files, stack traces, network logs, request payloads, cookies,
authorization headers, JWTs, refresh tokens, database URLs, API keys,
passwords, private keys, customer PII, production data, or git diffs.

Rules:

- Never print full lines that contain likely secret values.
- For suspected secrets, report only file path, line number when available, key/category name, risk reason, and redacted evidence such as `API_KEY=[REDACTED]`.
- If a `grep`/`rg` command would print secret values, do not run it raw. Use safer summaries or redacted inspection.
- Do not include secret values in `debug_context`, final summaries, auto-docs, task tracker, commit messages, PR bodies, or changelog entries.
- If suspected secrets are part of the bug, stop before shipping and require remediation.

## AI-agent diagnostics

When available, consume and preserve `ai_agent_context`: approved hashes,
resolved profiles, contract paths, target paths, deterministic commands, and
live-check status. Reproduce with synthetic/offline inputs first. Classify
failures across engine loop, tool schema/authorization, approval checkpoint,
session/state, evidence, trace/audit, limits, and provider integration without
printing prompts, tool payloads, serialized run state, approval tokens, tenant
data, or credentials. Store only redacted metadata in `debug_context`.

Do not fix a runtime error by weakening server denial, expanding tool
authority, enabling provider storage, bypassing approval, increasing limits
without policy, or downgrading a deterministic security assertion. Such a
contract change returns to `sdcorejs-spec`/`sdcorejs-plan`.

## Simplification diagnostics

When available, consume and preserve `simplify_context`, including the
pre-simplification and post-simplification commands, selected files/hunks,
diff-scope hash, preserved surfaces, and pass ledger. Use the smallest sanitized
reproduction to distinguish a pre-existing failure from a simplification
regression.

Do not expose protected strings, prompts, AI payloads, credentials, customer
data, or raw logs. Do not fix a regression by widening scope, changing a
protected contract, or updating tests to match drift. Return semantic,
architectural, or public-behavior changes to spec/plan.

## Step 10 - Verify And Tail Chain

After the fix:

1. Re-run the original repro or evidence-equivalent focused repro.
2. Run the focused regression test if available.
3. Run broader existing checks when appropriate and available.
4. Remove or explicitly approve diagnostic instrumentation.
5. Emit final `debug_context`.
6. When tail policy permits, run applicable auto-docs and task tracker, then
   guarded `memories-write-approved` under `../../_refs/shared/explore-memory-actions.md`.
7. Run `sdcorejs-ship (verify-before-done mode)` when acceptance criteria, a
   bug contract, or source changes exist.
8. Run `sdcorejs-ship (branch-ready mode)` as the final read-only gate over the
   final diff before any Git artifact path. No writes after branch-ready unless
   branch-ready is run again.
9. Invoke `sdcorejs-git` only after ship and branch-ready gates have passed for the current `HEAD` or diff and the user explicitly asks for commit, PR, changelog, release-note, or workspace artifacts.

If invoked from `sdcorejs-repair-loop`, preserve `repair_source`,
`review_context`, original finding ID/source, package-manager evidence, and
verification commands. After the debug fix, return to the caller's tail chain.

If verification is blocked, say blocked/unverified and do not claim the bug is
fixed. If `repro_status` is `evidence-confirmed` or `blocked`, do not overclaim
confidence.

## Required Output

Every `sdcorejs-debug` session ends with a redacted `debug_context` block. The
canonical schema lives in `../../_refs/shared/debug-context.md`; do not duplicate or
drift it in this skill body. The final block must include at minimum:

```text
source, debug_mode, bug_class, stack_profile, repro_status, observed, expected,
root_cause, root_hypothesis_id, confidence, files_touched,
diagnostic_instrumentation, regression_tests, commands_run, commands_skipped,
package_manager, environment, secret_redaction, verification, ship_handoff
```

Rules:

- `commands_run` includes only commands actually run.
- Do not claim tests, build, lint, repro, or CI passed unless they were actually run and passed.
- If verification was skipped or blocked, record why.
- `debug_context` must not contain secrets, PII, raw production data, or full secret-bearing lines.

## Rules

### MUST DO

- Run working-tree preflight before edits.
- Classify `debug_mode`, `bug_class`, `stack_profile`, `repro_status`, and environment before stack-specific probes.
- Use package-manager/script-aware command discovery.
- Redact secrets and PII in logs, stack traces, network output, grep output, diffs, and final reports.
- Maintain the Hypothesis Ledger and Diagnostic Instrumentation Ledger.
- Confirm or evidence-confirm the bug before patching, or mark `blocked`.
- Fix the root cause, not the symptom.
- Add/update focused regression coverage when feasible, or delegate to `sdcorejs-test`.
- Verify original repro plus regression surface.
- Run `sdcorejs-ship (verify-before-done mode)` and `sdcorejs-ship (branch-ready mode)` before Git artifacts when source or contract changes exist.

### MUST NOT

- Patch speculatively when `repro_status: blocked`.
- Use shotgun debugging.
- Silence errors with broad `try/catch`, optional chaining, default values, retries, or null guards without a confirmed root-cause contract.
- Disable, skip, weaken, or rewrite tests only to make output green.
- Run destructive production repro or use production data unsafely.
- Leave temporary diagnostic logs behind.
- Hardcode one package manager or invent scripts.
- Use `--no-verify` to bypass hooks.
- Stage, commit, push, or create PRs.

## Cross-references

- `sdcorejs-test` - owns writing/running/planning tests without root-cause/fix intent and receives delegated large test work.
- `sdcorejs-ship` - consumes debug evidence for verify-before-done and branch-ready gates.
- `sdcorejs-review` - optional follow-up review, especially for security/performance-sensitive fixes.
- `sdcorejs-repair-loop` - can call debug for a single verified bug while preserving `repair_source` and `review_context`.
- `sdcorejs-git` - creates artifacts only after ship gates pass and the user explicitly requests them.
