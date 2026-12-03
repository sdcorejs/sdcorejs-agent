# Review workflow by scope

Open the section selected by the Review entrypoint. Keep current source and
approved evidence tied to the semantic owner, module and revision under review.

## Scope and project evidence

Use explicit files/directories first, then the current task, plan or spec,
the diff against the requested base, working-tree changes or the module named
in the request. Ask one numbered scope question when the repository is too
large and the request leaves the subject ambiguous. Read every file within
`file_scope` and follow the bounded semantic neighbors needed to establish a
finding. Exclude vendor, build and generated output, generated clients,
irrelevant lockfiles and generated skill mirrors unless they are the subject.

When resolving project structure or prior decisions, use
`sdcorejs-explore (summary-read)` and `_refs/shared/project-context.md`. Read
only the related, fresh sections of `.sdcorejs/summary.md`. A missing, stale,
dirty or unknown summary calls for targeted reads or
`sdcorejs-explore (code-map-readonly)` and a concrete context limitation.
Only a separately authorized owner may refresh it. Current scope, diffs,
failing tests and user corrections take precedence over stored context.

## Governed evidence

Apply each contract when the requested review, upstream workflow or related
approved artifact requires it, including when the artifact itself is absent.
Bind documents by change, owner, approved hashes and current source. Report
missing, mutated or stale required evidence as a finding and keep the affected
verification open. Record optional context gaps with their effect on coverage.

- Use `_refs/shared/decision-coverage.md` for decision or goal-backward review.
  Carry exact `decision_coverage` and `goal_backward_review`. Check for drift,
  missing task/evidence mappings, invariant gaps and unresolved critique
  blockers. Preserve approved identifiers.
- Apply the approved plan's exact `architecture_gate` and
  `architecture_context`. Compare changed boundaries, ownership, public
  contracts, profile blocks and verification evidence with approved `INV-*`.
  A missing, stale or mutated required context is a finding.
- Use `_refs/shared/validation-map.md` for planned case or acceptance
  coverage. Compare the approved `validation_map` with current executed
  evidence, preserve exact rows and report drift, unexecuted cases and gaps.
- For governed convergence, use `_refs/shared/convergence-contract.md` and
  the validators in `_refs/shared/convergence-contract.mjs`. Emit applicable
  `convergence_findings` from current evidence. Violated architectural
  invariants and accepted conventions can block. Observed conventions stay
  advisory. Inspect validator implementation only to diagnose the gate.
- Verify approved artifact hashes, semantic ownership, current generated and
  test references, traceability, cross-repository provenance and portal-pinned
  module revisions where applicable. A portal checkout cannot stand in for
  the module owner. Review has no authority to rewrite plans or rules.
- For PRD, story, acceptance criteria or UAT content, apply
  `_refs/product/requirements-quality.md` to the requested revision and cite
  the affected criterion.

## Conventions

When comparing identifiers, routes or other contract boundaries, use
`sdcorejs-explore (conventions-read)` through
`_refs/shared/convention-context.md` for the affected categories. Follow the
dimension scope and evidence rules in `_refs/shared/review-consistency.md`.
Compare current authoritative config/contracts, accepted rules and approved
specs/plans with semantic neighbors. Account for exceptions, deprecations,
stale or conflicted rules. Classify concept, role, layer, boundary, ownership,
tense and compatibility before comparing. Preserve the consistency dimension.
An optional registry may be absent. Review never creates a capture policy,
refreshes evidence, promotes candidates or persists rules.

## Test and UI evidence

When `test_context`, `test_status` or `test_evidence` is available, consume it
read-only. Build a compact test matrix from requirements/risks, authored cases, executed runs, results,
blockers, environment/persona, data cleanup and UI captures. Match current
`associated_HEAD_or_diff`. Keep unexecuted cases and legacy/stale runs as gaps.
Only an expanded request authorizes running missing tests. Preserve
`ui_capture_context` and `artifact_context` classifications. Diagnostic and
local-only captures stay outside review deliverables.

For UI/UX scope, use `_refs/design/uiux/index.md` for topic selection and the
existing finding contract's UI/UX fields. Use `_refs/shared/ui-self-review.md`
to inspect the implementer's rendered observations. Report applicable Core/CSS
source findings within the requested dimensions. Keep aesthetic preferences
advisory and identify behavior still unverified by rendering.

## Independent review check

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

## Profiles and dimensions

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

For that build-website site audit use the read-only checks in
`_refs/nextjs/build-website/audit-existing-site.md`. A request to inspect a
site grants no authority for repairs or saving a report.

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

## Profile references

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

Use the matching section of `_refs/shared/review-consistency.md` for
an applicable naming, route, contract or cross-layer comparison. An explicit
consistency audit uses its full taxonomy. Preserve the scope returned by
`resolveConsistencyScope` for narrow dimensions.

When frontend architecture comparison is active, load
`_refs/shared/frontend-architecture.md` and compare the implementation with the
approved component tree, reuse decisions, responsibilities, state/service
ownership, provider lifecycle, registration, public exports, and architecture
tests. Framework-specific refs add detail; they do not replace the shared
comparison.

Compare file decisions, route/page and child trees, service/data flow,
declarations and private/public exports with the approved architecture.
Record justified deviations and flag drift without an approved change or
compatibility reason.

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

## Probes and redaction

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

Use only verification already within the review's scope and read-only authority.
If a script makes workspace or external changes, use a documented, non-writing
mode or record the skipped probe and its effect.

## Post-review Behavior

On a finish-gate invocation, return the complete review to the caller. It owns
repair, acceptance verification, branch-ready, documentation, task artifacts
and memories. Run `sdcorejs-repair-loop` only after an explicit user or
finish-gate choice. If a finding is a single bug, keep it in `review_context`.
Repair may route that finding to `sdcorejs-debug` and consume its
`debug_context`.

Return convention candidates and the existing policy's `after-review` status.
Pass `convention_context` through the finish chain. Only the sequential or fan-in
owner invokes `sdcorejs-explore (conventions-sync-write-approved)` after final
code writes. Complete authorized docs, tracker, memory, convention, changelog
and release-note writes before final branch-ready. Any later write requires a
new branch-ready check.

For a direct review, return the report in chat. Do not write `.sdcorejs` docs,
tasks, memories or summaries by default. If useful, offer repair of the
blocking findings, “Persist this review summary as a .sdcorejs artifact”, or
stop. A choice to repair routes to its owner. Only an explicit request to save
a report permits resolving the report write. Follow the entrypoint's save
route and `_refs/shared/artifact-lifecycle.md`. Classify a persisted report as
`commit_policy: with-change` and emit `artifact_context.required_with_change`
when its relationship is proven. For an insufficient relationship use
`conditional`. Saving a report authorizes no Git operation.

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
