---
schema_version: 2
kind: project-summary
generated_at: 2026-12-28T07:57:37.156Z
generator: sdcorejs-explore
target_root_kind: sdcorejs-agent-authoring-repo
tracks:
  - workflow
  - ai-agent
  - angular
  - nestjs
  - nextjs
  - product
  - design
  - test
stack_profiles:
  - node-esm
  - markdown-skill-pack
  - astro-site
summary_scope: skill-pack architecture, mirrors, adapters, and verification
source_roots:
  - _refs
  - authoring
  - plugin
  - scripts
  - site
  - skills
  - test
evidence:
  workspace_configs: []
  package_manifests:
    - package.json
    - site/package.json
    - authoring/evals/detail-page/package.json
  key_entrypoints:
    - AGENTS.md
    - CLAUDE.md
    - skills/orchestration/using-skills.md
    - scripts/sync-skills.mjs
    - plugin/hooks/session-start
    - .github/copilot-instructions.md
    - .cursor/rules/sdcorejs-agent.mdc
    - site/src/pages/index.astro
fingerprints:
  workspace_structure: sha256:44d9390379118559369560c6f65c59fc20d8bfb8a059a73a888912f301acd753
  dependency_manifests: sha256:a2cb68ca59e2e1631d0b1fc37d1e889dd8908a482a6451da069293a980502f57
  source_roots: sha256:508baa56dd6505fd53a32eda54b77fa80c253c0d67e29f6b93e939bafa41cad2
  entrypoint_contract: sha256:37bb58022d576a0464ca7981e86c4d3d568b863a775e91d10a7fd48fb7212f69
redaction_applied: true
artifact_id: project-summary
artifact_kind: summary
change_ref: shared-project-index
source_spec: none
source_plan: none
commit_policy: conditional
owner: integration-owner
---

# Project Summary

## Purpose

The visual library keeps 22 legacy task-indexed families with 42 variants and adds a token-first catalog: 52 templates with 95 layout variants across ops, dashboard and landing surfaces, 50 blocks, 23 domain content packs and 15 themes, with pinned source/license references. Offline HTML, a searchable PNG gallery and native-chat image delivery share content-bound feedback; customized images require matching captures. See `_refs/design/visual-library/README.md` and `thumbnails.md`. These surfaces do not approve final designs or implementation.

Existing-project onboarding discovers root/ancestor instructions and host-specific rule candidates with current hashes; the active skill resolves applicability and conflicts. Explore checks local runtime identity/readiness and executes scoped authorized startup, with Execute/Test hooks. See `_refs/shared/existing-project-onboarding.md` and `_refs/shared/explore-env-setup-actions.md`.

`sdcorejs-agent` is the authoring repository for an engineering skill pack
for developers and technical teams. It defines reusable software-delivery
workflows for governed architecture and AI-agent applications, Angular,
NestJS, Next.js, product, design, test, documentation, review, ship, Git, and
generic execution. The 25th public skill, `sdcorejs-content`, owns social editorial work for personal and product voices with orthogonal channel/format/domain references; drafting never authorizes publication, scheduling or messages. Session authority carries across workflow transitions; bounded fixes retain proportional verification and review. The bounded cleanup utility lives in `skills/shared/workflow/cleanup.md` and `_refs/cleanup/`; it is not an implementation track. A separate internal skill-authoring lifecycle lives under
`authoring/` and is never part of the public pack or generated mirrors.

Cleanup mutation has one canonical policy and platform adapters: pinned Windows PowerShell handles, or an explicitly selected existing CPython stdlib/ctypes helper on admitted Linux ext4/macOS APFS under scoped cooperative maintenance. Exact native profiles, source/parent identities, copy-before-capture recovery and retained transaction journals are part of its approval boundary. Missing native capability remains read-only; no runtime provisioning or permission repair belongs to this utility.

The private root workspace distributes the same canonical behavior through
repository/plugin adapters for Codex, Claude Code, Cursor, and GitHub Copilot;
the private workspace itself is not published and has no consumer CLI.
Bare SemVer Git tags drive separately staged npm assets and OpenAI/Claude
plugin ZIPs through `scripts/release.mjs` and `.github/workflows/release.yml`.
Release artifacts use the tag version; source manifests retain snapshot metadata.
The release guide owns npm OIDC setup and the separate OpenAI review boundary.
Source instructions stay English-only; consuming agents localize responses and
generated project artifacts at runtime.

Project initialization inventories engineering decisions in `.sdcorejs/blueprints/`. Product captures immutable sanitized tracker snapshots and reviewed local assets under `.sdcorejs/tickets/`; accepted behavior stays with Spec. Behavioral E2E and current validation-map evidence govern delivery, while tracker write/readback has separate authority. Documentation selects an audience and scope and preserves manual prose. Explore selectively retrieves verified prevention lessons and keeps convention promotion explicit. The end-to-end contract is `_refs/shared/governed-delivery.md`. Authoring prerequisites and independent NVIDIA evaluation are defined in `authoring/prerequisites.md`; they are not consumer dependencies.

## Read First

- `AGENTS.md` is the cross-tool entrypoint and repository policy.
- `MIRROR_POLICY.md` defines canonical files and generated mirrors.
- `skills/orchestration/using-skills.md` owns session dispatch.
- `_refs/shared/project-context.md` owns read-oriented context assembly.
- `_refs/shared/ui-reuse.md` connects scoped control discovery to source review. The comparison lives in `authoring/evals/ui-reuse/`.
- `_refs/shared/artifact-lifecycle.md` owns durable artifact classification.
- `_refs/shared/tasklist.md` keeps execution progress in runtime state.
- `_refs/harness/capability-contract.json` owns portable actions and adapter
  capabilities.
- `skills/tracks/ai-agent/sdcorejs-ai-agent.md` and
  `_refs/ai-agent/manifest.json` own the approved-plan-only AI-agent track.
- `package.json` lists synchronization, test, hygiene, audit, and site commands.

Read only the references selected by a skill. Do not load every reference pack
for routine work.

## Stack and Workspace

- Repository tooling uses Node.js ESM and requires
  `^22.22.3 || ^24.15.0 || >=26.0.0`.
- The root package is private and uses npm.
- Most source assets are Markdown instructions plus small JavaScript helpers.
- Tests use the built-in Node.js test runner.
- The documentation site is an Astro workspace under `site/`, with matching
  `/vi/` and `/en/` guides, skill references and locale-specific search indexes.
  Former unprefixed URLs remain HTML aliases to their Vietnamese counterpart.
- Git hooks are installed through Lefthook during package preparation.
- No package-manager workspace declaration couples the root and site packages.

Dependency evidence:

- Root tooling: `package.json` and `package-lock.json`.
- Angular detail-page behavioral fixtures use an isolated npm package and lockfile under `authoring/evals/detail-page/`. Its `route-entry/portal/main.ts` entry exercises shell recovery and shared save events in Chromium.
- Site tooling: `site/package.json` and `site/package-lock.json`.
- Site configuration: `site/astro.config.mjs` and `site/tsconfig.json`.

## Application and Module Map

| Area | Path | Responsibility | Entry point | Depends on |
|---|---|---|---|---|
| Skill sources | `skills/` | Canonical routing and executor contracts | `skills/orchestration/using-skills.md` | `_refs/` |
| Reference sources | `_refs/` | Shared procedures, templates, and track packs | `_refs/shared/project-context.md` | source skills |
| Architecture gate | `skills/shared/adlc/architecture.md`, `_refs/adlc/architecture.md` | Conditional architecture significance, ownership, approval lineage, and conformance | `skills/shared/adlc/architecture.md` | spec and plan gates |
| AI-agent track | `skills/tracks/ai-agent/`, `_refs/ai-agent/` | Approved engine/capability composition, security contracts, offline fixtures, and executor evidence | `skills/tracks/ai-agent/sdcorejs-ai-agent.md` | ADLC gates, downstream skills |
| Internal skill authoring | `authoring/` | RED/GREEN/REFACTOR records, deterministic pressure scenarios, distribution-leak checks, and explicit live-evidence boundary | `authoring/skills/sdcorejs-skill-authoring/SKILL.md` | canonical contracts; never the sync pipeline |
| Release packaging | `scripts/release.mjs`, `.github/workflows/release.yml` | Clean tagged main commits, reused CI, versioned public artifacts and checksums | `docs/RELEASE_PROCESS.md` | generated mirrors and Python 3 |
| Sync pipeline | `scripts/` | Validate and generate adapter mirrors | `scripts/sync-skills.mjs` | `skills/`, `_refs/` |
| Harness contracts | `_refs/harness/` | Portable actions, capabilities, role/model policy, and bounded delegation envelopes | `_refs/harness/runtime-policy.mjs` | canonical skills, adapters, sentinels |
| Static visual companion | `_refs/adlc/static-visual-composer.mjs` | Validate typed screens and render safe standalone HTML plus Markdown fallback | `_refs/adlc/visual-screen.schema.json` | interaction protocol |
| Plugin adapter | `plugin/` | Package skills, refs, hooks, and manifest | `plugin/hooks/session-start` | generated mirrors |
| Claude adapter | `.claude/` | Generated Claude skills and references | `.claude/skills/` | sync pipeline |
| Codex adapter | `codex/skills/` | Generated Codex skills and references | `codex/skills/` | sync pipeline |
| Cursor adapter | `.cursor/rules/` | Generated repository rule | `.cursor/rules/sdcorejs-agent.mdc` | `AGENTS.md` |
| Copilot adapter | `.github/` | Copilot instructions and chat mode | `.github/copilot-instructions.md` | canonical policy |
| Contract tests | `test/e2e/` | Routing, mirror, protocol, and golden tests | `test/e2e/skill-pack-runner.test.mjs` | all pack surfaces |
| Documentation site | `site/` | Bilingual guides, workflows and skill references | `site/src/pages/[locale]/index.astro`; root `index.astro` is a legacy alias | canonical skill inventory and pinned source snapshots |
| Durable context | `.sdcorejs/` | Approved specs, plans, docs, memories, summary | `.sdcorejs/summary.md` | lifecycle rules |

## Entrypoints and Main Runtime Flows

Debug, review, and explore now assess substantial independent read-only domains
after scoped evidence gathering, without explicit parallel wording. Their
`assessReadOnlyOpportunity` hook reuses the existing parallel scheduler while
retaining semantic ownership, actual session/host authority, no-agent/sequential
choices, bounded fresh contexts, and report-only fan-in. The scheduler checks
typed and hierarchical resources for both read-only and write-capable work.
Parallel fixes still require an approved plan; public skill count remains 25.

Authoring flow:

1. Edit canonical instructions in `skills/`, `_refs/`, or top-level entrypoints.
2. Run `scripts/sync-skills.mjs` through `npm run sync:skills`.
3. The sync script validates source skills and regenerates tool-specific mirrors.
   Claude-layout mirrors (`plugin/`, `.claude/`) write references as
   `../../_refs/...`; codex mirrors use `../_refs/...`; the plugin
   session-start hook injects the bootstrap with absolute reference paths.
4. Contract tests exercise routing, decision and architecture gates, validation
   maps, convergence, generated content, adapters, and fixtures.
5. `npm run check:skills` reconstructs mirrors in a temporary directory and
   reports drift without modifying the repository.

Consumer flow:

1. A tool loads its adapter entrypoint.
2. Dispatch selects one canonical skill by name and description.
3. The adapter maps semantic actions to supported native surfaces or portable
   fallbacks; the skill loads only the references needed for its mode and stack;
   AI-agent execution resolves one engine and one capability profile once.
4. Write-producing work passes runtime artifact context through the finish gate.
5. Ship verifies the plan-owned validation map and compact convergence receipt;
   Git computes artifact closure before explicit staging.

## Source-of-Truth and Generated Boundaries

Canonical, hand-edited sources:

- `skills/**`
- `_refs/**`
- `AGENTS.md`
- `CLAUDE.md`
- `.github/copilot-instructions.md`
- `.github/chatmodes/sdcorejs.chatmode.md`
- plugin hook and manifest sources

Generated surfaces:

- `.claude/skills/**`
- `.claude/_refs/**`
- `plugin/skills/**`
- `plugin/_refs/**`
- `codex/skills/**`
- `codex/skills/_refs/**`
- `.cursor/rules/sdcorejs-agent.mdc`
- `.claude/sdcorejs-harness.json`
- `plugin/sdcorejs-harness.json`
- `codex/sdcorejs-harness.json`
- `.cursor/sdcorejs-harness.json`
- `.github/sdcorejs-harness.json`

Never repair mirror drift by editing generated files directly. Change the
canonical source and rerun synchronization.

## Commands

- `npm run sync:skills` regenerates all mirrors.
- `npm run check:skills` checks mirror parity without repository writes.
- `npm test` runs repository, NestJS contract, and golden-project suites.
- `npm run test:e2e:repository` runs repository-level contract tests, including
  the pinned skill consumer and host fallback simulation.
- `npm run eval:review:offline` checks review routing, single and multi-file
  input projection, and fixture behavior without a model call.
- `npm run test:e2e:decision-coverage` validates decision identities and
  goal-backward task/path/evidence completeness.
- `npm run test:e2e:architecture` validates conditional applicability,
  ownership, approval lineage, module boundaries, and conformance.
- `npm run test:e2e:validation-map` validates plan-owned acceptance evidence.
- `npm run test:e2e:ui-self-review` checks installed UI review routing, the early browser and repair protocol, installed Angular API lookup, delivery evidence and recorded OpenAI benchmark results offline. Real Chromium and Angular fixtures run in the UI self-review CI job.
- `npm run test:e2e:static-analysis` checks that Angular guidance avoids
  self-reported analyzer patterns and that the shared static-analysis
  compatibility reference stays neutral and advisory.
- `npm run test:e2e:convergence` validates delivery closure and compact
  handoffs across execute, test, review, ship, branch-ready, and Git.
- `npm run test:e2e:skill-authoring` validates the internal lifecycle,
  behavioral matrix, public-skill ceiling, and non-distribution boundary.
- `npm run test:e2e:harness` runs behavioral sentinels, summary mutations, and
  static visual safety tests.
- `npm run test:e2e:visual-offer` checks scoped visual preference, consent,
  fallback, handoff behavior, and evaluation-runner integrity.
- `npm run eval:visual-offer` validates the visual-offer scenario inventory
  offline; live dialogue capture requires its explicit `--live` invocation.
- `npm run test:e2e:artifact-paths` runs the Product/Design canonical path
  sentinel, both artifact contracts, and lifecycle closure tests.
- `npm run test:e2e:task-breakdown` runs the `sdcorejs-product` task-breakdown
  helper, read-only check CLI, and flow-gate contract tests.
- `npm run test:e2e:conventions` runs the convention schema/path/precedence
  contract, the consistency review contract, and convention artifact lifecycle
  and closure tests.
- `node --test test/e2e/ai-agent-track-contract.test.mjs` runs the dedicated
  AI-agent contract, fixture, mutation, and downstream checks.
- `npm run test:e2e:nestjs` runs NestJS pack contract and generation tests.
- `npm run test:e2e:nestjs:golden` validates the generated golden project.
- `npm run test:e2e:design-library` runs the visual-library, token, theme,
  chart, template, advisor and handoff tests; `npm run test:e2e:design-benchmark`
  runs the deterministic design-review benchmark offline.
- `npm run check:text-hygiene` checks encoding and source-language hygiene.
- `npm run check:nestjs-pack` performs NestJS pack-specific checks.
- `npm run build:site` builds the Astro documentation site.
- `npm --prefix site run check:links` validates the built VI/EN routes, language
  links, translation structure, local assets and pinned source paths. Run it
  after build with the same `SITE_BASE`.
- `npm run check:audit` audits root production dependencies.
- `npm run check:site:audit` audits site production dependencies.

## Conventions and Invariants

- Canonical skill sources use `name:`, `description:`, and semantic
  `required-actions:` frontmatter.
- Reusable skill and reference prose is English-only and locale-neutral.
- User-facing runtime output follows the user's language.
- Pure Q&A answers directly; bounded low-risk changes may take fast-fix.
- Approval gates separate brainstorming, spec, conditional architecture, plan,
  and execution for governed changes.
- Stable `A-*`, `D-*`, `R-*`, `AC-*`, and `INV-*` identities connect approved
  intent to goal-backward plan tasks, paths, symbols, and evidence.
- Planning owns the validation map; test records exact current evidence and
  ship rejects unrelated, stale, deferred, or incomplete proof.
- Convergence is receipt-bound and non-vacuous across approved intent,
  implementation trace, validation, review, ledgers, revisions, toolchain, and
  artifact closure.
- External review feedback remains read-only until trusted snapshot,
  assessment, approval, command-receipt, scope, and test-integrity contracts all
  authorize a bounded repair.
- Internal skill authoring is excluded from `skills/**`, mirrors, manifests,
  catalog, installation guidance, and the public inventory.
- AI-agent source selects lifecycle and business capability independently,
  defaults provider storage off, forbids generic raw tools, and keeps offline
  evidence separate from live verification.
- Non-trivial execution uses a runtime task list; no mutable session checkpoint
  belongs in the repository.
- Project context assembly is read-only unless a distinct artifact write is
  explicitly authorized.
- Static-analysis guidance in `_refs/shared/static-analysis-compatibility.md`
  is tool- and project-neutral and advisory; analyzer configuration, lint/CI
  configuration and dependencies change only with explicit user approval.
- `_refs/adlc/visual-offer-policy.md` owns when to invite or present a preview.
  Scoped responses and consent pass through runtime context across skills;
  visual feedback never grants implementation approval or runtime permission.
- Summary freshness uses bounded workspace, dependency, source-root, and
  declared/discovered entrypoint fingerprints rather than branch/commit
  identity.
- Durable `.sdcorejs/**` producers declare ownership and commit policy.
- Canonical artifact roots live once in `_refs/shared/system-registry.json` and
  resolve through `_refs/shared/artifact-paths.mjs`. Product documents use
  `.sdcorejs/product/**`, Design artifacts use `.sdcorejs/design/**`, and their
  ledgers stay under `.sdcorejs/docs/product/**` and `.sdcorejs/docs/design/**`.
  Root-level `product/**` and `design/**` are legacy read-only compatibility
  inputs only.
- Project workspaces live under `.sdcorejs/projects/<slug>/` as shared
  `project-config` and `task-breakdown` artifacts written only by the
  `sdcorejs-product` task-breakdown mode. Connector actions `source.read` and
  `tracker.write` resolve only from host-observed tools, and tracker writes need
  an approved write plan of the same run.
- Project conventions live under `.sdcorejs/conventions/**`, one rule per file,
  resolved through `_refs/shared/convention-paths.mjs`. They are shared durable
  artifacts: `sdcorejs-review` reads them and reports drift read-only, and only
  `sdcorejs-explore (conventions-sync-write-approved)` persists them. An
  inferred pattern is never auto-accepted, and a module-owned rule is never
  written into a portal.
- Artifact discovery is binary-safe: durable images are hashed, never parsed as
  frontmatter, never text-scanned, and never printed.
- Parallel workers do not mutate shared summary, memory, or backlog artifacts.
- Git stages explicit paths only after artifact closure succeeds.
- Verification evidence is required before completion or ship claims.
- Mojibake and reusable non-English prose are blocking defects.

## Task-to-Path Navigation

| Task | Start path | Follow-up evidence |
|---|---|---|
| Change dispatch behavior | `skills/orchestration/using-skills.md` | adapter entrypoints |
| Change action/capability mapping | `_refs/harness/capability-contract.json` | generated adapter manifests and behavioral sentinels |
| Change delegation tiers/roles | `_refs/harness/delegation-policy.json` | task-brief contract and behavioral sentinels |
| Change static visual behavior | `_refs/adlc/static-visual-composer.mjs` | screen schema and safety tests |
| Change visual offers or scoped preferences | `_refs/adlc/visual-offer-policy.md`, `_refs/harness/runtime-policy.mjs` | `test/e2e/visual-offer-policy.test.mjs`, `authoring/evals/visual-offer/` |
| Change project context | `_refs/shared/project-context.md` | `_refs/shared/project-context.mjs` |
| Change artifact closure | `_refs/shared/artifact-lifecycle.md` | `_refs/shared/artifact-lifecycle.mjs` |
| Change an ADLC gate | `skills/shared/adlc/` | `_refs/adlc/` |
| Change architecture applicability or lineage | `skills/shared/adlc/architecture.md` | `_refs/adlc/architecture.md`, `_refs/shared/architecture-contract.mjs` |
| Change decision or plan coverage | `_refs/shared/decision-coverage.md` | `_refs/shared/decision-coverage.mjs`, validation-map contracts |
| Change convergence or delivery proof | `_refs/shared/convergence-contract.md` | `_refs/shared/convergence-contract.mjs`, ship and Git contracts |
| Change internal skill authoring | `authoring/skills/sdcorejs-skill-authoring/SKILL.md` | `authoring/evals/`, distribution-boundary tests |
| Change Angular generation | `skills/tracks/angular/` | `_refs/angular/` |
| Change NestJS generation | `skills/tracks/nestjs/` | `_refs/nestjs/` |
| Change Next.js generation | `skills/tracks/nextjs/` | `_refs/nextjs/` |
| Change AI-agent authoring | `skills/tracks/ai-agent/` | `_refs/ai-agent/`, `_refs/adlc/ai-agent.md`, dedicated contract tests |
| Change product/design/test | `skills/tracks/` | matching track references |
| Change finish behavior | `_refs/shared/finish-gate.md` | `_refs/orchestration/tail/` |
| Change mirror generation | `scripts/sync-skills.mjs` | `MIRROR_POLICY.md` |
| Add repository contracts | `test/e2e/` | support fixtures and adapters |
| Change public documentation | `site/src/`, `site/README.md` | `npm run build:site`; `npm --prefix site run check:links`; corresponding VI/EN content and browser checks |

## Known Unknowns

- Some consumer environments expose extra graph or search providers; detect
  them from target-project configuration before use.
- Optional infrastructure tooling varies by generated target and must be
  inferred from that target rather than this authoring repository.
- Generated target applications may use libraries outside the SDCoreJS stack;
  project context must report actual evidence instead of assuming a profile.

## Refresh Triggers

Refresh this summary only when durable project structure changes:

- source roots, workspace boundaries, or adapter boundaries are added or removed;
- dependency manifests materially change the detected stack or commands;
- canonical/generated ownership changes;
- primary entrypoints or synchronization flows move;
- a named architecture owner explicitly approves a shared index refresh.

Ordinary feature edits, unrelated commits, verification results, and live work
progress do not require a summary refresh.

## Review Behavior and Project Bootstrap

The review baseline covers semantic naming, route consistency, effective guard
protection, screen patterns, hardcoded assumptions, data completeness, and test
adequacy. Evidence is scoped to the repository, revision, diff and reviewed
surfaces. Missing evidence remains a gap; legacy contexts remain unknown.

- `_refs/shared/review-risk-contract.mjs` validates assessment coverage and
  actionable findings; `review-code.md` owns the review instructions.
- `_refs/shared/review-data-completeness.md` covers pagination continuation,
  server limits, partial errors and legitimate bounded or partial results.
- `_refs/shared/project-bootstrap.mjs` supports an opt-in managed block in
  the owning project's `AGENTS.md`. Detailed rules stay in convention files.
  Review stays read-only. Writes require verified owner authority, unchanged
  bytes and an admitted cooperative-writer boundary; otherwise only propose.
- `_refs/harness/runtime-policy.mjs` carries a risk baseline for small changes
  and escalates sensitive behavior independently of line count.
- `authoring/evals/review-behavior/` separates deterministic fixtures from
  live reviewer evidence. Passing fixtures does not prove agent judgment.

Focused commands are `npm run test:e2e:review-behavior`,
`npm run test:e2e:project-bootstrap`, and `npm run eval:review:offline`.
They exercise real synthetic paging and HTTP-denial paths, mutation controls,
filesystem preservation, evidence integrity and distribution contracts without
provider calls or consumer-project writes.
