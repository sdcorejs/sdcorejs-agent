---
name: sdcorejs-angular
description: Use for Angular Core UI table state, DTO mapping and update payloads, form/drawer/dialog intake and approved CRUD, portals, prototypes or migrations (@sdcorejs/angular, @sd-angular/core). Exclude plain Angular builds. Admin and auth require approval.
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

## Read-only answers

Lead with the decision and the observable result. For each applicable case
below, include the checks in the answer even when the user wants a short plan.

**Table rows and updates.** Keep the raw response DTO on the API side. The
service contract exposes domain data. Only the screen's view model adds
`checked`, `expanded` and a derived label. Build the update from an allow-list
of writable fields. For a name-only edit with the ID in the URL, assert the
exact request body `{ name: 'Ada' }` and the target ID. Toggle the row flags
and change the label, then expect the same payload. Never spread the row.

**Lazy editors.** Register both upload configurations at the app root with distinct keys.
The root consumer cannot see lazy route providers.
Scope the mutable draft facade per editor. Test direct entry to each editor.
In a fresh session, open its link before loading the other library. Check the
upload key and verify that no draft state carries over between editors.

**Dependent selectors.** Give the fix and two separate regression cases.
On edit hydration, preserve valid saved values. On each user change, clear
options and selection immediately. Advance the request generation even on
clear. An empty parent starts no new request. Only the latest generation may set data, loading state or errors.
- **Clear during load.** Start a request, clear the parent while it is pending,
  then resolve it. Expect empty options and a null selection.
- **Return to a previous parent.** Control the replies. Repeat the first parent
  after another choice (A₁ → B → A₂). Complete the newest request first, then
  the older two. Only A₂ may populate the choices, even when A₁ fails late.

**Independent children.** Use the [mode table](references/angular/write-code/form-sections.md#parent-detail-scoped-child-crud)
for tab and drawer questions. Name both the permission and the API in the DETAIL
row, even if the caller already mentioned one.
- Parent CREATE or UPDATE — hide independent child actions.
- With a loaded parent ID in DETAIL, check each action's own child grant. Parent edit access alone is insufficient. Open a modal or drawer, save through the child API and refresh that collection by parent ID on success. Stay on the same route and tab.

Without a permission registry, lead with **Codes unknown, actions unavailable until mapped**.
Use operation names only. For create, view, update and delete, give the required
child grant in plain language. Give no example identifiers or placeholders.
Confirm custom actions separately.

| Situation | What to verify |
|---|---|
| Saved, submission failed | Lead with the [retry sequence](references/angular/write-code/actions.md#retry-after-a-partial-save). Report the partial failure, keep the saved record and returned ID. Retry only submission after rechecking eligibility and permission. Ignore clicks while pending. Refresh affected data once per confirmed change (one for save, none for failure, one for successful submission). Never create again. |
| New portal | Start with permission checks enabled and an empty grant set. Verify the public Core UI home, layout and sidebar logo. Hide protected menu items and deny a direct link before loading data. Add only the matching grant and retest the menu, direct route and list load. |
| Embedded rows | Submit the parent's `FormArray` with persisted IDs and no local keys. Disable edits on DETAIL. |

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

Apply the [prototype eligibility checks](references/angular/write-code/po-ba-prototype.md#when-to-use)
before choosing demo substitutes. Only an explicitly approved registry
`technical-prototype` can use them. This is demo work, not production evidence.
Never infer approval from a PO/BA role, missing backend or design, or a demo request.
Record the approved assumptions and resolve the portal owner. Follow the
[template-first rules](references/angular/write-code/po-ba-prototype.md#template-first-invariant)
for both new and existing portals.

## Dispatch table

For each approved item from `sdcorejs-execute-plan`, read its matching
reference pack on demand. For UI work also read `../../_refs/design/uiux/index.md`
for focused topics and exact-version Core UI evidence within scope.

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
| Read-only record layout | [`../../_refs/angular/templates/detail.md`](references/angular/templates/detail.md) |
| Independent child actions, permissions and saves on a detail tab | [`form-sections.md`](references/angular/write-code/form-sections.md#parent-detail-scoped-child-crud) |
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
