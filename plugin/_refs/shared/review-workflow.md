# Profile and governed review workflow

Open this reference for a governed, cross-module, framework-specific or expanded review. Use the applicable sections below. The entrypoint owns the risk baseline, direct report permission, and user projection.

## Step 0 - Context and Scope Preflight

For external Blueprint guidance, follow [project decisions](project-blueprint.md)
and inspect `project_context.blueprint_adoption` for each applicable rule.
Re-read the bound bytes and trusted approval at Review time. Only a current
MUST violation can block on Blueprint grounds. Report proposals and gaps
separately. Preserve existing URLs, router, contracts, permissions, exceptions,
layout and dependencies. Do not bootstrap, generate or edit during Review.

Use `_refs/adlc/lifecycle.md` for changed behaviors. Explain what the patch
does from current evidence before reading the author's conclusion. Challenge
one assumption per material risk and reproduce the most consequential case.
For independent reviews, compare conflicting claims against the same revision
and record remaining uncertainty. Keep minor questions with the parent.

Before detecting profile/dimension or reading files under review, run
`sdcorejs-explore (summary-read)` through `_refs/shared/project-context.md`.

- For an existing target project, read `<target>/.sdcorejs/summary.md` when it
  exists so review scope, module boundaries, route conventions, stack profile,
  and prior decisions are available before findings are classified.
- Keep direct review strict read-only. If the summary is missing, stale, dirty,
  or unknown, do not refresh it from review; continue with targeted reads or
  `sdcorejs-explore (code-map-readonly)` and report the context limitation.
- Review never refreshes summary. A separate user-requested summary refresh or
  an architecture-level change owned by the sequential/integration workflow
  may do so before or after review.
- Current diffs, failing tests, explicit review scope, and user corrections
  override stored summary context.

Then run `sdcorejs-explore (conventions-read)` through
`_refs/shared/convention-context.md` for the categories this review touches. It
never creates the capture policy and never refreshes evidence; a missing registry
is a context signal, not a blocker and not write permission.
For governed convergence, read `_refs/shared/convergence-contract.md` and run
`_refs/shared/convergence-contract.mjs` validators; inspect implementation only
when diagnosing that gate. Emit applicable `convergence_findings` from current
review evidence. Architecture violations and accepted convention
violations may block; observed convention candidates stay advisory.

Determine review scope in this order:

1. explicit user-provided files or directories;
2. current task, plan, or spec scope;
3. git diff against the current branch/base if available;
4. changed files in the working tree;
5. inferred module from the request;
6. ask the user for one numbered scope choice if the repo is too large and no
   clear scope exists.

When current `test_context`, `test_status`, or `test_evidence` is available,
consume it as read-only review input. Build a compact test matrix mapping
requirements/risks to authored cases, executed runs, results, blockers,
environment/persona coverage, data cleanup, and UI captures. Test evidence must
match the current `associated_HEAD_or_diff`; written-but-unexecuted cases and
legacy/stale runs remain gaps. Do not run missing tests merely to complete a
review unless the user expands the request. Preserve `ui_capture_context` and
`artifact_context` classifications; diagnostic/local-only artifacts are not
review deliverables.

Exclude generated/vendor/build output by default: `node_modules`, `dist`,
`build`, `coverage`, `.next`, `.turbo`, `.angular`, generated clients,
lockfiles unless relevant, and generated Codex/Claude/plugin mirrors unless the
review is about skills/mirrors. "Read every file under review" means every file
inside the selected `file_scope`, not the entire repository by default.

### Independent review check

When the bounded scope contains two or more substantial independent review
domains, apply `assessReadOnlyOpportunity` in
`_refs/orchestration/parallel-protocol.mjs` and its reference contract without
waiting for explicit parallel wording. On `evaluate-scheduler`, use
`sdcorejs-parallel-dispatch` with `read-only-request`; preserve the selected
dimensions, scope and no-write policy in every brief. Respect host restrictions
and sequential/no-agent choices. Shared invariant or cross-layer checks remain
with this review owner; do not split a single end-to-end contract by file count.
Deduplicate and verify returned findings, reconcile conflicting claims, and own
the final severity and report. Delegation grants no repair or persistence rights.

## Step 1 - Classify Track, Track Profile, Dimension, and Mode

### Track and track_profile

Classify `track_profile` before loading any track-specific ref:

First resolve the first-class artifact track and `review_profile` from the
central registry. The stack-specific table below refines executable-code
reviews only; AI-agent, design, documentation, workflow, product, test, React,
Node, fullstack, and general remain durable review profiles rather than orphan
sections.

| track | track_profile | Required evidence |
|---|---|---|
| angular | `core-ui-angular` | Angular signals plus `@sdcorejs/angular` in `package.json` or strong existing imports/usages. |
| angular | `legacy-core-ui-angular` | Angular signals plus `@sd-angular/core` in `package.json` or strong existing imports/usages. |
| angular | `plain-angular` | Angular signals but neither Core UI package/convention is installed or used. |
| nestjs | `sdcorejs-nestjs` | NestJS signals plus `@sdcorejs/nestjs` or strong SDCoreJS NestJS conventions/libraries. |
| nestjs | `plain-nestjs` | NestJS signals without `@sdcorejs/nestjs` or SDCoreJS NestJS conventions. |
| nextjs | `nextjs-build-website` | Next.js signals plus build-website/public-site evidence such as `src/app/[locale]`, typed i18n navigation, content/public-site structure, build-website summary/plan/spec/task context, or explicit public-site scope. |
| nextjs | `plain-nextjs` | Next.js signals without build-website/public-site evidence. |
| general | `general` | No known track can be confidently classified, or mixed/unknown stack where only shared rules are safe. |

Rules:

- Do not treat Angular as Core UI Angular merely because `angular.json` or
  `@angular/core` exists.
- Do not treat NestJS as SDCoreJS NestJS merely because `@nestjs/*` exists.
- Do not treat Next.js as build-website merely because `next.config.*` or
  `next` exists.
- Do not enforce Zod, TypeORM, PostgreSQL, `@sdcorejs/nestjs`, Core UI,
  `[locale]`, typed i18n navigation, or build-website caching/layout patterns
  unless the classified profile or actual installed/used stack supports them.
- If the user explicitly asks to review a migration/install to an SDCoreJS
  framework profile, classify the migration scope separately and review only the
  approved migration evidence.

### Dimensions

Dimension comes from user intent. Ids come from `review_dimensions` in
`_refs/shared/system-registry.json`; keep no second enum here.

| Dimension | Use when |
|---|---|
| `code` | "review code", "review", "audit module", per-file conventions. |
| `architecture` | "architecture review", "module boundaries", "circular dependency", "layering". |
| `consistency` | "consistency review", "review naming consistency", "review API conventions", singular/plural or casing drift, "same thing named differently", convention audit. |
| `security` | "security review", "SQL injection", "secrets", "CSP", "route guards". |
| `performance` | "performance review", "Lighthouse", "N+1", "bundle size", "slow query". |
| `accessibility` | "accessibility", "a11y", "WCAG", "aria", "keyboard nav", "contrast". |
| `ALL` | "comprehensive audit", "full review", "enterprise readiness"; run every applicable dimension and mark non-applicable dimensions as N/A. |
| `site-audit` | Next.js existing whole-site audit; only use build-website site audit when `track_profile=nextjs-build-website`, otherwise run table review and report site-audit N/A. |

Preserve dimensions. A security review remains `security`; do not relabel it as
generic `code`. Accessibility is N/A for backend-only profiles unless the user
asks for API usability/error-shape accessibility or a generated docs/UI review.
Consistency coverage resolves through `resolveConsistencyScope` in
`_refs/shared/review-contract.mjs`: never relabel a consistency issue as code
style, never let a narrow dimension expand into a full audit.

Frontend architecture comparison is active only when the scope is frontend and
the selected dimensions include `code`, `architecture`, or `ALL`. When active,
locate the selected approved plan/spec from the current execution context or the
matching `.sdcorejs/plans/<track>/` contract. Read its `frontend_architecture`
block when present; do not blindly select the newest plan. Record the selected
path/hash or state that no approved architecture plan is available for
comparison. For a security-, performance-, or accessibility-only frontend
review, do not load this contract and record
`approved_frontend_architecture.status: not-applicable`.

## Step 2 - Load Applicable References

For supplied design frames or prototypes, apply the [design review guide](review-design.md); score ops, dashboard and web surfaces with the [design review rubric](review-design-rubric.md) and report its findings in finding contract v2. For UI/UX scope only, read `_refs/design/uiux/index.md` for topic selection and
the existing finding contract's UI/UX fields. Use `_refs/shared/ui-self-review.md`
to check the implementer's rendered observations. Report applicable Core/CSS
source findings independently within the requested dimensions. Keep review
read-only and aesthetic preferences advisory. Source alone leaves rendered
behavior unverified.

When the scope includes rendered UI, also score craft with the
[visual craft rubric](review-visual-craft.md) (separate from scored review
mode); measured probes stay `NOT RUN` without a browser.

Load track-specific refs only when `track_profile` matches the ref scope. Load
shared refs for shared dimensions when applicable. If a ref is absent or not
applicable, record it under `refs_skipped` with a reason; do not fabricate a
missing ref and do not silently fail.

| track_profile | code | security | performance | accessibility | architecture |
|---|---|---|---|---|---|
| `core-ui-angular` | `_refs/angular/review-code.md` | `_refs/shared/review-security.md` + `_refs/angular/review-security.md` | `_refs/shared/review-performance.md` + `_refs/angular/review-performance.md` | `_refs/shared/review-accessibility.md` + `_refs/angular/review-accessibility.md` | `_refs/shared/review-architecture.md` |
| `legacy-core-ui-angular` | `_refs/angular/review-code.md` | same as Core UI Angular | same as Core UI Angular | same as Core UI Angular | `_refs/shared/review-architecture.md` |
| `plain-angular` | `_refs/shared/review-code.md` plus generic/local Angular checks only | `_refs/shared/review-security.md` | `_refs/shared/review-performance.md` | `_refs/shared/review-accessibility.md` for UI scope only | `_refs/shared/review-architecture.md` |
| `sdcorejs-nestjs` | `_refs/nestjs/review-code.md` | `_refs/shared/review-security.md` + `_refs/nestjs/review-security.md` | `_refs/shared/review-performance.md` + `_refs/nestjs/review-performance.md` | N/A unless API usability/docs/UI scope requested | `_refs/shared/review-architecture.md` |
| `plain-nestjs` | `_refs/shared/review-code.md` plus generic/local NestJS checks only | `_refs/shared/review-security.md` | `_refs/shared/review-performance.md` | N/A unless API usability/docs/UI scope requested | `_refs/shared/review-architecture.md` |
| `nextjs-build-website` | `_refs/nextjs/build-website/review-code.md` | `_refs/shared/review-security.md` + `_refs/nextjs/build-website/review-security.md` | `_refs/shared/review-performance.md` + `_refs/nextjs/build-website/review-performance.md` | `_refs/shared/review-accessibility.md` + `_refs/nextjs/build-website/review-accessibility.md` | `_refs/shared/review-architecture.md` |
| `plain-nextjs` | `_refs/shared/review-code.md` plus generic/local Next.js checks only | `_refs/shared/review-security.md` | `_refs/shared/review-performance.md` | `_refs/shared/review-accessibility.md` for UI scope only | `_refs/shared/review-architecture.md` |
| `general` | `_refs/shared/review-code.md` | `_refs/shared/review-security.md` | `_refs/shared/review-performance.md` | `_refs/shared/review-accessibility.md` for UI scope only | `_refs/shared/review-architecture.md` |

Load `_refs/shared/review-consistency.md` whenever the resolved consistency
scope is not `none`. It is profile-neutral; track refs add boundary examples but
never fork its semantic rules.

When frontend architecture comparison is active, load
`_refs/shared/frontend-architecture.md` and compare the implementation with the
approved component tree, reuse decisions, responsibilities, state/service
ownership, provider lifecycle, registration, public exports, and architecture
tests. Framework-specific refs add detail; they do not replace the shared
comparison.

Plain-profile guardrails:

- `plain-angular`: must not flag missing `Sd*` components/services, Core UI
  imports, `autoId`, Core UI style utilities, `src/libs/**/features/**`,
  `MockCrudStore`, `SdTable`, `SdNotifyService`, forced admin screens, or Core
  UI usage summaries unless the project already uses SDCoreJS Core UI.
- `plain-nestjs`: must not enforce `@sdcorejs/nestjs`, Zod, TypeORM,
  PostgreSQL, base repositories/services, or a specific module layout unless
  detected in the target project. If the project uses Prisma, class-validator,
  Mongoose, Fastify, or another stack, review against that actual stack.
- `plain-nextjs`: must not enforce `[locale]`, `setRequestLocale`, typed i18n
  navigation, content/public-site folders, landing-site metadata conventions, or
  build-website caching rules unless detected.

## Step 3 - Probe Discipline and Secret Redaction

Discover review and verification commands from package manager, lockfile,
workspace configuration, `package.json` scripts, installed tools, and original
failing commands. Do not hardcode `npm` or `tsc`. Do not invent missing
scripts. Do not download probe tools with `npx --yes` or similar without
explicit approval.

Rules:

- Detect package manager from lockfiles and `package.json`.
- Do not mix `npm`, `yarn`, `pnpm`, and `bun`.
- Use existing `package.json` scripts only.
- Prefer the project's own build, lint, typecheck, test, audit, Lighthouse,
  pa11y, axe, load-test, and bundle-analysis scripts when present.
- Respect workspace scripts in monorepos when detectable.
- Do not assume `src/libs`, `src/app/[locale]`, `src/modules`, or any source
  root unless the project evidence shows it.
- If a probe cannot run, add it to `probes_skipped` with evidence, for example
  `no lint script found in package.json`, `tool not installed`, `network not
  allowed`, `not applicable to backend-only profile`, or `user approval required`.

Security redaction is mandatory:

- Never echo secret values from `.env`, local config, CI files, shell output, or
  source files.
- Never print full lines that contain likely secret values.
- For secret findings, report only file path, line number when available,
  key/category name, reason, and redacted evidence such as
  `API_KEY=[REDACTED]`.
- Do not run a command that would print secrets. Use safer file/path scanning or
  ask for redacted manual inspection.
- Review artifacts and `review_context` must not persist secrets.

## Post-review Behavior

When `sdcorejs-review` is called from a code-generation finish gate, return the
report to the caller. The caller owns repair-loop, acceptance verification,
branch-ready, documentation/task tracker artifacts, and memories. The caller may
invoke `sdcorejs-repair-loop` only when the finish-gate review choice was "Run
review and repair loop"; a skipped finish-gate review or direct read-only review
must not auto-edit.

The caller must complete any write-producing documentation, task tracker,
memory, convention-sync, changelog, or release-note steps before the final
branch-ready gate. No writes after branch-ready unless it is run again.

If a finding is a concrete single bug rather than a findings set, keep it in
`review_context` as evidence. Repair-loop may delegate that one item to
`sdcorejs-debug`, which returns `debug_context` before the caller continues the
tail chain.

Convention persistence is the caller's separate
`sdcorejs-explore (conventions-sync-write-approved)` step. Direct review returns
candidates plus whether an approved `after-review` policy authorizes a later
sync; finish-gate review passes `convention_context` through the tail so the
sync sees the final code writes.

## AI-agent review

When `ai_agent_context` is present, preserve its approved hashes, selected
profiles, contract/target paths, and offline/live evidence status. Load only the
applicable `_refs/ai-agent/**` contracts. Review trust and tenant derivation,
server-side authorization, business-shaped tool boundaries, mutation approval,
idempotency/resource versions, session isolation, provider storage governance,
evidence provenance/freshness, trace/audit redaction, budgets/limits,
deterministic security gates, dependency/runtime ownership, and honest live
claims. Treat any silent weakening of the common floor as a blocking
security-policy finding and `user-decision`, not an automatic style repair.

## Simplification review

When `simplify_context` is present, preserve it and review the selected
files/hunks against the recorded baseline and preserved surfaces. Check for
scope expansion, protected file or protected content changes, public-contract
drift, string/prompt changes, framework metadata changes, auth/tenant/permission
drift, side-effect or ordering drift, over-simplification, stale test evidence,
and dependency/config churn.

Treat missing post-change verification, changed protected literals, an
unreverted failed pass, or `behavior_verification: not-verified` as blocking.
Review remains read-only and does not widen the simplification scope.

## Rules

### MUST DO
- Classify `track_profile` before loading refs.
- Load only applicable refs and record `refs_loaded`/`refs_skipped`.
- Preserve the full `review_context` for its consumer without echoing redundant
  metadata in every user report.
- Preserve requested dimensions and mode.
- Keep direct review strict read-only by default.
- Redact secrets and avoid commands that expose secret values.
- Use package-manager/script/tool discovery for probes.
- Mark backend-only accessibility as N/A unless explicitly scoped.
- Distinguish real bugs from style preferences.
- When frontend architecture comparison is active, load
  `_refs/shared/frontend-architecture.md` and compare implementation against the
  selected approved architecture plan when one exists.

### MUST NOT
- Edit source or overwrite existing files.
- Silently write `.sdcorejs` artifacts from direct review.
- Write under `.sdcorejs/conventions/**`, treat a finding as write authorization,
  promote an observed pattern to an accepted rule, or widen a narrow dimension.
- Auto-run repair-loop from direct review.
- Apply SDCoreJS/Core UI/NestJS/build-website conventions to plain profiles.
- Invent missing dependencies, package managers, scripts, tools, source roots,
  or monorepo layouts.
- Download probe tools without explicit approval.
- Print or persist secrets.
- Duplicate findings across dimensions.

## Cross-references
- General fallback: `_refs/shared/review-code.md`
- Shared baselines: `_refs/shared/review-{architecture,security,performance,accessibility,consistency}.md`, `_refs/shared/convention-context.md`
- Angular Core UI refs: `_refs/angular/review-{code,security,performance,accessibility}.md`
- NestJS SDCoreJS refs: `_refs/nestjs/review-{code,security,performance}.md`
- Next.js build-website refs: `_refs/nextjs/build-website/review-{code,security,performance,accessibility}.md`
- Repair loop: `sdcorejs-repair-loop`
- Single-bug root cause: `sdcorejs-debug`
- Verification: `sdcorejs-ship (verify-before-done mode)`
