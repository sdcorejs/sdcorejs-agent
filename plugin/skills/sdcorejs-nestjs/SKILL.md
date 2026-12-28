---
name: sdcorejs-nestjs
description: Use when implementing confirmed NestJS backend changes, including modules, entities, controllers, endpoints, CRUD, workflows, bulk operations and exports. Applies after execute-plan or a direct scoped request, with or without @sdcorejs/utils. Route unresolved requirements, planning and review to their owners.
allowed-tools: AskUserQuestion, Bash, Edit, Glob, Grep, Read, TodoWrite, WebFetch, Write
metadata:
  author: "SDCoreJS <19191193+sdcorejs@users.noreply.github.com>"
---

<!-- claude-adapter: generated from required-actions; do not edit mirror by hand -->

**Path resolution:** Resolve `../../_refs/...` relative to this `SKILL.md`. Resolve another SDCoreJS skill by opening the sibling folder `../<skill-name>/SKILL.md`.


# SDCoreJS NestJS Executor

## Worked example

**Request** — “Implement the confirmed paginated invoice endpoint in this existing NestJS module.”

**Expected response** — Resolve the backend profile and existing module, DTO validation, authorization guard and query service. Reuse the project pagination contract. Verify an allowed request, rejected page size, denied caller and tenant isolation through the public controller.

### Related requests

- “Add a new endpoint to the existing admin module.” Locate its controller, route prefix and permission guard before extending the module. Prove the denied route stays inaccessible.
- “Create an export that uses the approved list filter.” Reuse the query policy and tenant boundary. Check the selected columns and empty-result response. A request to investigate a failing export belongs to Debug.

### Troubleshooting

- For a dependency resolution error, map the constructor position to the provider token. Check that the owning module exports that token and the consuming module imports it. Verify by bootstrapping the affected testing module.
- For a 400 before the handler, compare the failing payload with the public DTO and active validation pipe. Add a failing case for the mismatched field and keep unknown fields rejected.
- For a 403, verify the caller fixture, route metadata and guard decision. Test permitted and denied roles through HTTP. Preserve the guard.

Read `../../_refs/shared/session-authority.md` before classification or any approval/finish
transition. Reuse scoped session authority; preserve unresolved risk decisions.

## Shared protocols

Before execution:

1. Read `../../_refs/shared/runtime-protocols.md`, then apply
   `../../_refs/shared/tasklist.md`.
2. Read and apply `../../_refs/shared/project-context.md` as a read-only,
   relevance-first context assembler.
3. Read `../../_refs/shared/artifact-lifecycle.md` and merge producer
   `artifact_context` through the finishing tail.
4. Read and apply `../../_refs/shared/user-choice-prompt.md` before any user-facing
   choice, approval, or finish gate.
5. Use valid summary sections when available. Missing or stale summary never
   blocks generation; continue with targeted reads or a scoped code map.
6. Read `../../_refs/nestjs/pack-manifest.json`,
   `../../_refs/nestjs/profile-contract.json`, and
   `../../_refs/nestjs/core-catalog.md`.
7. Before authoring a helper, read `../../_refs/shared/sdcorejs-utils.md`.

For bounded low-risk existing-code fixes, use the shared fast-fix policy with
only affected references, installed dependencies and current tests. Do not infer
a generation profile or auth/tenant scope from a small request.

## Resolve the generation contract once

Resolve `profile` exactly once from the approved plan or fresh project summary.
Default to `simple` only without a declared profile or tenant isolation.
Tenant isolation requires `enterprise` with `--tenant-required`, trusted
tenant context and tenant-scoped queries. If an explicit `simple` conflicts,
stop before writing. Preserve the isolation requirement and ask the owner
to approve the enterprise profile. Validate the resolved profile
against `profile-contract.json`, store it in the run context, and pass the same
resolved profile unchanged to every dispatched pack. A pack must not infer,
override, or downgrade the profile.

Fail before writing when:

- the manifest/profile schema is invalid;
- required pack inputs are missing;
- an output would escape the target root or overwrite undeclared files;
- an enterprise operation lacks trusted tenant context;
- authentication or permission metadata cannot be generated.

## Dispatch graph

Read packs on demand in manifest dependency order:

1. `../../_refs/nestjs/write-code/init-project.md` for a new backend.
2. `../../_refs/nestjs/write-code/init-admin.md` for the required authn/authz authority.
3. `../../_refs/nestjs/write-code/init-module.md` for each bounded context.
4. `../../_refs/nestjs/write-code/init-entity.md` for explicit entity routes and stacks.
5. `../../_refs/nestjs/write-code/actions.md` for workflow, import, export, or custom actions.

The deterministic golden generator is
`../../_refs/nestjs/generator/generate-project.mjs`. It proves the canonical sample
contract; packs explain how to generalize that contract to the approved domain.

## Verification strategy and safety gates

For a new backend, include both checks even in a verification plan or answer.
After `npm ci`, build and tests, run these separately on the same output.

1. Installed runtime — `node ../../_refs/nestjs/generator/verify-installed.mjs <output>`.
2. Independent Blueprint preflight — `node <blueprint>/validation/nestjs-consumer/preflight.mjs <output>` from the trusted Blueprint revision.

Report each result. A missing or failed check blocks acceptance even if the other passes.

For changed behavior, invoke `sdcorejs-test` with the agreed TDD/post-hoc
strategy and meaningful risk coverage. When TDD is selected:

1. Add a focused test and observe the intended RED failure.
2. Add the minimum implementation and observe GREEN.
3. Refactor and rerun the focused test.

Generated controllers explicitly enumerate every route. Protected routes carry
authentication, stable permission metadata, request/parameter validation, and
fail closed when metadata is missing. Do not inherit `BaseController` when doing
so would make the route surface implicit.

## Completion

Create a progress checklist that includes the finishing steps (tests,
optional behavior-preserving simplification, review, code-documentation, technical-doc, user-guide).
Apply the mandatory finish assessment from `../../_refs/shared/finish-gate.md`, then run
`sdcorejs-documentation (documentation-gate mode)` with
`../../_refs/documentation/gate.md`. Load saved user-guide and technical-doc preferences
from `.sdcorejs/documentation/preferences.md`; code-documentation remains automatic
for touched source.

After the selected test/review/documentation work, apply
`../../_refs/orchestration/tail/auto-docs.md` and
`../../_refs/orchestration/tail/auto-task-tracker.md` only when the sequential
workflow or integration owner is authorized to update the durable backlog.
Hand durable project knowledge to
`sdcorejs-explore (memories-write-approved)` for guarded capture under `../../_refs/shared/explore-memory-actions.md`. Honor Defer by stopping the remaining tail without completion claims.
Review-only never authorizes repair. Otherwise finish with
`sdcorejs-ship (verify-before-done mode)` followed by
`sdcorejs-ship (branch-ready mode)`. Do not invoke `sdcorejs-git` until both
gates pass or a verification deferral is explicitly recorded.
