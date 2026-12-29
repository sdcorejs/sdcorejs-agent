---
name: sdcorejs-angular
description: Use for Angular form, drawer or dialog intake and approved Core UI work in @sdcorejs/angular or @sd-angular/core apps, portal setup, CRUD, prototypes and migrations. Exclude plain Angular implementation. Admin and auth require approval.
allowed-tools: AskUserQuestion, Bash, Edit, Glob, Grep, Read, TodoWrite, WebFetch, Write
metadata:
  author: "SDCoreJS <19191193+sdcorejs@users.noreply.github.com>"
---

<!-- claude-adapter: generated from required-actions; do not edit mirror by hand -->

**Path resolution:** Resolve `../../_refs/...` relative to this `SKILL.md`. Resolve another SDCoreJS skill by opening the sibling folder `../<skill-name>/SKILL.md`.


# 07 — Write Code (Orchestrator)

For a concrete Angular UI request, keep this skill for intake. Check the
installed stack and a peer component. Ask only for missing fields, actions
or placement. Use brainstorming when the user still needs to choose an
approach. Intake grants no write approval. Plain Angular implementation
stays on the generic harness.

For read-only design questions, open with the applicable [answer](#read-only-answers).
Give the fix and its regression checks together before code, links or
workspace notes. Label proposed checks clearly when no app was tested.

For existing apps, first run `core-docs-fetch.mjs --cwd <app> --inspect`
locally. Match imports, the app's lock importer and local metadata.
Defer `--list` and network discovery until the installed identity agrees.
On disagreement, recommend no version, even for a proposed next install.
Report both observations and stop generation. Reconcile the intended state
with the owner, then recheck. Preserve the manifest, lock and dependencies.

## Worked example

**Request** — “Add a secondary export action beside the existing primary action on the approved Orders screen.”

**Expected response** — Inspect the installed Core UI exports, declarations and a peer screen. If the pinned version supports projected actions, reuse the existing button and its item projection. Keep the primary click direct. Test keyboard access, disabled state and the original permission check.

### Related requests

- “Build a plain Angular page.” Check dependencies and a nearby page first. A plain Angular project without Core UI stays on its existing library. Describe any feature gap before introducing a package.
- “Fix one misaligned label.” Inspect the local field layout and theme spacing. A small styling request does not authorize rebuilding the form.

### Troubleshooting

If declarations disagree with the peer, compare their package versions and public exports. Report the exact missing capability. Use a verified local fallback or request a dependency decision. Never suggest an unverified input or event name.

## Approval preflight — first action, fail closed

First classify scope and risk using `../../_refs/shared/session-authority.md` and
`classifyTask` in `../../_refs/harness/runtime-policy.mjs`. A bounded authorized
low-risk fix may inspect the project, preserve the installed stack and perform
targeted edits, focused tests and concise review without spec/plan artifacts.
Plain Angular uses the generic harness and existing libraries, never Core UI
installation by inference. Permission/tenant/public-contract changes are not
fast-fixes merely because the diff is small.

For non-trivial work, locate and verify the approved spec, plan and required
`frontend_architecture` before implementation-reference reads or writes. The
verbs `implement`, `build` or `create` alone are not document approval. Explicit
delegation of spec/plan authoring and execution follows the session authority
policy and records its real provenance. Missing required authority keeps the
affected writes read-only; continue independent discovery needed to resolve it.
A fixture, lab or disposable repository does not bypass the risk/authority gate.

For unresolved visual decisions, apply `../../_refs/adlc/visual-offer-policy.md`.
Use the context.pass action to forward `requirement_context.visual_companion`
to the owning workflow. The portable field is `state_delta.visual_companion`.

## Shared Protocols

Read `../../_refs/shared/runtime-protocols.md` and `../../_refs/shared/artifact-lifecycle.md`; merge producer `artifact_context` through the finishing tail.

## Purpose

Generate SDCoreJS/Core UI Angular portal code from an approved `sdcorejs-execute-plan`
and confirmed Core UI portal scope, producing complete CRUD entity code:
- Domain and transport contracts where required (DTO, SaveReq, validators)
- Data-access services and justified feature collaborators
- Lazy route/page containers
- Feature-local components derived from cohesive responsibilities
- Reused shared/Core UI components where justified
- Workflow / bulk / custom action buttons

List and detail route containers are minimum screen boundaries, not a maximum component count. A route must not own all summary, filters, result table, selection, bulk actions, and workflow responsibilities; the approved architecture must name meaningful feature-local boundaries.
A simple cohesive screen may remain one page component; shared or public promotion requires stronger ownership and consumer evidence. Feature-local extraction does not require multiple consumers.

## Eligibility preflight

Before reading any Angular write-code reference or generating files, classify the
target project using the same vocabulary as `sdcorejs-execute-plan`:

| Classification | This skill behavior |
|---|---|
| `core-ui-angular` | Continue. Use `@sdcorejs/angular` imports and fetch version-matched Core UI docs with `--require-installed`. |
| `legacy-core-ui-angular` | Continue. Preserve `@sd-angular/core` imports and fetch version-matched Core UI docs with `--require-installed`. |
| New SDCoreJS portal creation | Continue through `init-portal.md`; use `../../_refs/angular/core-version.md` as the install/version source before the package exists. |
| Approved `migration-request` | Continue only when the approved spec/plan explicitly includes installing or migrating to SDCoreJS Core UI. |
| `plain-angular` | Stop and return to `sdcorejs-execute-plan` generic harness. Do not fetch Core UI docs, import Core UI APIs, emit Core UI summaries, force admin screens, or assume `src/libs/**/features/**`. |

Plain Angular includes existing Angular apps with an Angular CLI workspace manifest,
`@angular/core`, components, routes, Angular Material, Bootstrap, PrimeNG,
Tailwind, or local/shared components, but do not depend on either
`@sdcorejs/angular` or `@sd-angular/core`. For those projects, reuse existing
local/shared/design-system components first and use installed UI libraries only
when they are already direct dependencies. Ask for explicit approval before
adding `@sdcorejs/angular`, `@sd-angular/core`, or `@angular/material`.

This executor defaults to the `developer` production profile. A user's
nontechnical role, a vague request, or missing backend/design evidence never
switches profiles or authorizes inferred screens, seed data, auth, or admin
features.

For normal feature implementation from PRDs, user stories, or acceptance
criteria, resolve any supplied handoff with `../../_refs/shared/ui-handoff-fidelity.md`.
The UI preflight also searches `.sdcorejs/design/specs/**` and
`.sdcorejs/design/wireframes/**`. If there is no matching handoff and the approved profile is not
`technical-prototype`, route the work to `sdcorejs-design` first so layout,
states, copy, and visual direction are settled before code generation.

For direct and planned UI work, apply `../../_refs/shared/ui-self-review.md` before
editing. Use `../../_refs/shared/ui-implementation-brief.md` to plan the first runnable
change, then exercise that change in the browser.

Apply `../../_refs/shared/ui-reuse.md` to project wrappers first. Check projected
children and services in the installed Core declarations.

For example, compare a flat mockup with a visible primary action and
projected secondary items for infrequent commands. Explain which fits
frequency and keyboard access. Preserve any explicit design constraint.
Verify the editor's read-only flag and content input separately. When docs
are offline, inspect pinned exports, declarations and a local caller or
story. Keep search terms separate from confirmed API names. Omit guessed
bindings and identify missing evidence. Use only names from actual project
evidence in proposed code. A visual mockup alone does not mandate a particular
component, literal styles or three equally prominent commands.

In a Core app, before the first edit, read the action's handler and state
owner. Search the installed package by capability, then open the matching
public declaration. On a miss, retry with a public subpath. Follow the
[Core-first policy](references/angular/write-code/input-analysis.md#core-first-implementation-policy).
Wire the first working slice through that owner, preserving its callers and
Angular bootstrap. Exercise the action and read back the result, including
after reload when it must persist.

## Explicit `technical-prototype` profile

Enter this profile only when the approved spec/plan or current user request
explicitly opts into the registry profile `technical-prototype`. Record that
approval and its assumptions before writing. A prototype is demo-only and not
production-eligible evidence. Missing API/backend/design may be handled only
inside the approved assumptions; it is never itself a trigger. Do not infer this
profile from PO/BA/nontechnical identity, a PRD, stakeholder notes, or phrases
such as "quick screen" or "show a demo".

Template-first is mandatory for an approved technical prototype:
- New portal: run `init-portal.md` first, preserve the Core UI starter template
  shell/layout/sidebar/permission bootstrap, then add only approved
  module/entity screens inside that baseline.
- Existing portal: extend the existing Core UI portal shell, routes, menu, and
  local component conventions instead of creating a second shell.
- Do not create a parallel custom portal shell, bespoke navigation system,
  landing/dashboard layout, or hand-built list/detail/form primitives when the
  Core UI starter template and screen refs already cover the need.

This skill is an **orchestrator**: it does NOT inline the full generation rules for every file type. It picks the right **reference pack** for each scope item and reads it on demand. The detailed rules + code-template links for each concern live in `../../_refs/angular/write-code/*.md` (formerly the 10/11/12/20/21/31 sub-skills — consolidated here so the track exposes one skill instead of seven).

## Dispatch table

For each scope item in the approved plan dispatched by
`sdcorejs-execute-plan`, READ the matching reference pack; UI work also reads `../../_refs/design/uiux/index.md` for focused topics and exact-version Core UI evidence within existing approval/eligibility boundaries:

| Scope item | Reference pack to read |
|---|---|
| New portal (no existing project yet) | [`../../_refs/angular/write-code/init-portal.md`](references/angular/write-code/init-portal.md) (template baseline; run FIRST before any module work) |
| Approved admin/auth/account/role/permission scope only | [`../../_refs/angular/write-code/admin-screens.md`](references/angular/write-code/admin-screens.md) (conditional; never a portal default) |
| New module (`src/libs/<module>/`) | [`../../_refs/angular/write-code/init-module.md`](references/angular/write-code/init-module.md) |
| New entity with full CRUD (domain/data contracts + data-access services and justified collaborators + routes/page containers + architecture-derived feature components) | [`../../_refs/angular/write-code/init-entity.md`](references/angular/write-code/init-entity.md) |
| Shared frontend architecture preflight before non-trivial UI generation | [`../../_refs/shared/frontend-architecture.md`](references/shared/frontend-architecture.md) |
| Image/PRD/UI reuse preflight before UI-affecting work | [`../../_refs/angular/write-code/input-analysis.md`](references/angular/write-code/input-analysis.md) |
| Explicitly approved `technical-prototype` profile | [`../../_refs/angular/write-code/po-ba-prototype.md`](references/angular/write-code/po-ba-prototype.md) |
| Mock API/OpenAPI/Postman/cURL contract to UI/service mapping | [`../../_refs/angular/write-code/mock-api-input.md`](references/angular/write-code/mock-api-input.md) |
| Entity/model/service reuse preflight before generating or extending entity contracts | [`../../_refs/angular/write-code/reuse-existing-entities.md`](references/angular/write-code/reuse-existing-entities.md) |
| List and collection query | [`../../_refs/angular/templates/list.md`](references/angular/templates/list.md) |
| Create a new record | [`../../_refs/angular/templates/create.md`](references/angular/templates/create.md) |
| Read-only record view and parent detail-scoped child CRUD | [`../../_refs/angular/templates/detail.md`](references/angular/templates/detail.md) |
| Update an existing record | [`../../_refs/angular/templates/update.md`](references/angular/templates/update.md) |
| Route declarations, permissions, record guards and status redirects | [`../../_refs/angular/templates/routes.md`](references/angular/templates/routes.md) |
| Entity models, DTOs and request types | [`../../_refs/angular/templates/model.md`](references/angular/templates/model.md) |
| Entity service and transport mapping | [`../../_refs/angular/templates/service.md`](references/angular/templates/service.md) |
| Action buttons — workflow transitions, bulk operations, custom side-effects (export, re-sync, etc.) | [`../../_refs/angular/write-code/actions.md`](references/angular/write-code/actions.md) |

Read ON DEMAND only. Select the guide for the responsibility being changed. Use its evidence and verification steps to adapt the implementation to the target feature.

## Execution and finish routing

For non-trivial Core UI generation, read `../../_refs/angular/orchestrator-workflow.md`
for read-oriented context, frontend architecture, execution order, Core UI usage
summary and finish handoff. Bounded fixes read only the affected implementation
reference and use the shared proportional finish gate. Never infer architecture,
backend contracts, optional admin scope or new dependencies from a short request.

## When to Use

When user requests a new entity in a module, or any of the dispatch-table scope items:
- "Generate product CRUD in sample module" → init-entity
- "Initialize portal-shop with dev/qc/uat/prod" → init-portal
- "Create catalog module" → init-module
- "Create user list screen" → list.md
- "Add validator to product form" → the matching create or update guide
- "Add an approval button for orders" → actions
- "Use the explicit technical-prototype profile approved in this plan" → po-ba-prototype
- "Build this demo-only mock-first module; I approve technical-prototype assumptions" → po-ba-prototype

## Generation invariants

For entity/schema generation or prototypes, read
`../../_refs/angular/orchestrator-generation.md` for input resolution, EntitySchema,
workflow, rules, validation and a complete example. Load
`../../_refs/angular/write-code/generation-rules.md` only for affected source concerns.
Treat Angular templates as responsibility guides. Match worked examples to the host route tree, verified API shape, actual service return type and injector shared by the screens. Use the same contracts in generated tests.

Reuse exact installed Core UI package/version, confirmed DTO/SaveReq fields and
existing service/state boundaries. Do not invent fields, permissions, screens,
API contracts or tests that only mirror declarations. Preserve tenant/auth,
complete-data, list/detail state and meaningful assertion coverage. Use the
agreed TDD/post-hoc strategy, then mandatory finish assessment; carry existing
session choices without reconfirmation.

## Read-only answers

**Dependent selectors.** Open with two short bullets, one for the fix and
one for both tests. On edit hydration, preserve valid saved values. On each
user change, clear options and selection immediately. Advance the request
generation even on clear. Only the latest generation may apply data, errors
or loading state. Comparing parent IDs alone fails on a return visit.
With controlled replies, repeat the first parent after another choice.
Resolve the newest request first, then older ones. Only the newest options
should remain. Separately, clear the parent while a request is pending,
then resolve it. Expect empty options and a null selection.

For a child collection, identify the save owner first. If the child has its
own API, consult the [child CRUD guide](references/angular/write-code/form-sections.md#parent-detail-scoped-child-crud).
Start the answer with both conditions for each independent child action, even when the question concerns only the UI flow. Require the child's own verified grant for that operation and a loaded record ID from parent DETAIL. A route value alone proves neither.

Without a supplied permission registry, lead with **Codes unknown, actions unavailable until mapped**.
Use operation names only. List create, view, update and delete in plain
language with the required child grant for each. Give no example identifiers,
even as placeholders. Remove any code absent from the registry before replying.
Never extrapolate admin grants or equate a custom action with update or delete.
Explain mode restrictions, editor placement and the refresh that keeps the route and tab.

For short design answers, give the relevant state change and its verification together.

- Save ownership determines the form. Submit embedded rows through the parent's `FormArray`. Keep persisted IDs, strip local keys and disable edits on DETAIL. For independent records, save through the child API and refresh the tab after success.
- If saving succeeds but submission fails, report the partial result and retain the ID. Retry only submission after rechecking eligibility and permission. Disable repeats while pending and refresh affected data once per confirmed change.
- Verify direct entry before relying on menu visibility. With permissions enabled and no grants, render the public shell and logo, hide protected links and deny access before data loads. Repeat with a matching grant.
- Test direct navigation to each lazy editor. A root consumer needs distinct registrations at the root. Keep mutable drafts local to each editor.
