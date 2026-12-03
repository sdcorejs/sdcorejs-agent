# Angular Input Analysis and UI Reuse Preflight

If the Design handoff includes a visual-library selection, validate its current
screen digest and editable-source hash before using the pattern/variant. Treat
catalog component mappings as candidates. Inspect installed Core exports and
`modules/pattern` source, not just `published-docs`; resolve source-version
conflicts through the actual project. Preserve tokens, ownership and approved
business scope. HTML preview interactions do not supply application behavior.

Loaded by `sdcorejs-angular` before implementing Angular UI work when the
request includes visual input, PRD/requirements input, user stories,
acceptance criteria, mock API/API-contract input, or any UI-affecting feature
description.

This reference covers image/PRD analysis, Core UI and local project reuse,
API/service assumptions and Angular-specific implementation checks.

It extends, rather than replaces, the framework-neutral preflight in
`_refs/shared/frontend-architecture.md`. Complete that shared contract first for
every non-trivial Angular screen.

## When To Run

Run this reference before choosing feature-specific components, services, or
templates for Angular UI work.

Use it for:

- screenshots, wireframes, mockups, Figma exports, rough visual references, or
  attached images
- PRDs, requirement documents, user stories, feature descriptions, or
  acceptance criteria
- mock API docs, OpenAPI/Swagger, Postman/Insomnia, MSW/WireMock/Prism/JSON
  Server specs, endpoint tables, JSON fixtures, schemas, or sample cURL
- mixed visual and textual input
- direct UI implementation requests where the source is informal but
  user-facing behavior or layout will change

Skip only for non-UI Angular work, such as pure model typing, route-only
permission wiring, or a backend-only contract discussion.

## Core UI Documentation Source

Run this section only when the target classification is `core-ui-angular`,
`legacy-core-ui-angular`, approved `migration-request`, or brand-new SDCoreJS
portal creation. If the project is `plain-angular`, do not fetch Core UI docs
and do not use this reference through `sdcorejs-angular`; route back to
`sdcorejs-execute-plan` generic harness instead.

The installed target package establishes which Core APIs the app can call. For
published guides, examples and style rules, use the SDCoreJS Angular docs registry:

```text
https://sdcorejs.github.io/sdcorejs-angular/docs/versions.json
```

Use the on-demand fetcher instead of memorized APIs:

```bash
node _refs/angular/core-docs-fetch.mjs --cwd <target-project> --require-installed --exact-version --list
node _refs/angular/core-docs-fetch.mjs --cwd <target-project> --require-installed --exact-version --print assets/STYLE-GUIDE
node _refs/angular/core-docs-fetch.mjs --cwd <target-project> --require-installed --exact-version --print <component-or-service-id>
```

The fetcher resolves the installed `@sdcorejs/angular` or `@sd-angular/core`
version from target project evidence. The nearest application manifest selects
the package alias; installed metadata can be hoisted in ancestor `node_modules`.
If both aliases are declared or identity remains ambiguous, resolve the target
package/usage before fetching instead of choosing an alias by priority.
`--exact-version` loads only that version's
docs/cache and refuses an unresolved range or a conflicting explicit version.
When exact docs are unavailable, use installed source/exports and proven local
usage, or state the unverified API/blocker; never invent an API. Without this
flag the legacy nearest-version mode may return another major, which is reference
discovery only, not compatibility evidence. Both modes report resolved version
provenance on stderr. The `--require-installed` mode fails before any
network/cache lookup when neither Core UI package is installed; that failure is
the `plain-angular` routing signal, not a docs outage.

Before creating custom UI, inspect:

- `package.json`, workspace package manifests, lockfiles, and existing imports
  from `@sdcorejs/angular` or `@sd-angular/core`
- Core UI inventory and the specific component docs for likely controls
- existing project `core`, `shared`, `ui`, `design-system`, `components`,
  `libs`, `projects`, `src/app/core`, `src/app/shared`, and feature-level
  shared folders
- Storybook stories, local docs, README files, and nearby Angular usage
  patterns when present

If a Core UI package is installed but the remote registry or selected docs index
cannot be fetched, use cached docs when available. If neither remote docs nor
cache are available, do not invent Core UI APIs. Continue from local Core UI
repository evidence and state that the remote Core UI docs could not be checked.
If no Core UI package is installed, stop; do not fall back to latest Core UI docs.

## Required Planning Output

Before implementation, output a concise planning block in the user's language.
Keep identifiers, component names, selectors, routes, permissions, and file
paths in English.

First produce the complete `Frontend architecture plan` from
`_refs/shared/frontend-architecture.md`. For Angular, its evidence and decisions
must explicitly include:

- detected feature/module folder structure and nearby comparable screens;
- standalone, NgModule, or hybrid component style;
- existing reusable components, directives, pipes, services, API/data-access
  abstractions, facades/stores, mappers, validators, and form builders;
- the route/page shell and feature-local/shared child-component tree;
- responsibility, inputs/outputs, and state ownership for every unit;
- service/data flow from route through service/facade/mapper to ViewModel;
- API service vs optional facade/store vs pure collaborator boundaries;
- provider lifecycle and teardown/reset reason;
- standalone imports or NgModule declarations/imports/exports, providers, lazy
  routes, and other registration points;
- feature-private symbols versus intentional public exports;
- files to reuse, extend, wrap, create, keep inline, or intentionally not create;
- page-orchestration, child-contract, mapping, and provider-scope tests.

Do not generate code if any of these architecture decisions is missing. A simple
drawer/form may intentionally keep its fields inline and omit a facade/store;
record that as a decision rather than manufacturing components.

Always include this block:

```text
SDCoreJS Core reuse analysis:
- Angular classification:
  - <core-ui-angular | legacy-core-ui-angular | approved migration-request | new portal>
- Detected `@sdcorejs/angular` / `@sd-angular/core` version:
  - <version or "not detected">
- Documentation version/index used:
  - <docs version and index URL, cached version, or fallback reason>
- SDCoreJS Core components/services/utilities to reuse:
  - <items or "none found">
- Existing project components/services/utilities to reuse:
  - <items or "none found">
- Feature-specific components/services/collaborators to create:
  - <items or "none">
- Route/page and child-component tree:
  - <tree from the approved frontend architecture plan>
- State and provider ownership:
  - <owner, state, scope, and reason>
- Registration and public API:
  - <imports/declarations/providers/routes/private/public decisions>
- Components/services intentionally not reused:
  - <item + reason, or "none">
- Assumptions:
  - <only assumptions that affect implementation>
```

For `plain-angular` work handled by the generic harness, use a different block
instead of the Core UI block:

```text
Angular/local UI reuse analysis:
- Angular classification:
  - plain-angular
- Existing project components/services/utilities to reuse:
  - <items or "none found">
- Installed UI libraries already available:
  - <Angular Material | Bootstrap | PrimeNG | Tailwind | other, or "none">
- Feature-specific components/services/collaborators to create:
  - <items or "none">
- Route/page and child-component tree:
  - <tree from the approved frontend architecture plan>
- State and provider ownership:
  - <owner, state, scope, and reason>
- Registration and public API:
  - <imports/declarations/providers/routes/private/public decisions>
- Dependencies intentionally not added:
  - @sdcorejs/angular, @sd-angular/core, @angular/material unless explicitly approved
- Assumptions:
  - <only assumptions that affect implementation>
```

For visual input, also include:

```text
UI decomposition:
- SDCoreJS Core components/services/utilities to reuse:
  - ...
- Existing project components/services to reuse:
  - ...
- Feature-specific components/services to create:
  - ...
- Layout assumptions:
  - ...
- Ambiguities / assumptions:
  - ...
```

Apply [implementation fidelity](../../shared/ui-handoff-fidelity.md#implementation-fidelity)
to resolve source authority and record any agreed visual checks before writing.

For PRD/requirement input, also include:

```text
Requirement mapping:
- User-facing requirements:
  - ...
- SDCoreJS Core components/services/utilities to reuse:
  - ...
- Existing project components/services/utilities to reuse:
  - ...
- Feature-specific components/services to create:
  - ...
- Validation and state handling:
  - ...
- API/service assumptions:
  - ...
```

Extract pages, forms, fields, validations, actions, tables/lists, filters,
sorting, pagination, navigation, modals/drawers, permissions, loading/empty/error
states, success/error messages, API interactions, and analytics/tracking only
when present in the source material.

For mock API/API-contract input, also read `./mock-api-input.md` and include its
required `Mock API contract mapping` block. The PRD or acceptance criteria remain
the behavior source of truth; the API artifact supplies endpoint, request,
response, field, enum/status, paging/filter/sort, lookup, and error-state
evidence. If the API artifact is only a mock/specification and no runnable
backend/configuration is available, plan a mock-first service instead of live API
integration.

For mixed visual and PRD input, use the shared handoff source-resolution rule
above. Map the agreed requirements and choose implementation primitives using
Core UI and local project conventions. Include:

```text
Image + PRD mapping:
- Behavior from PRD:
  - ...
- Visual structure from image:
  - ...
- SDCoreJS Core components/services/utilities to reuse:
  - ...
- Existing project components/services to reuse:
  - ...
- Feature-specific components/services to create:
  - ...
- Conflicts or assumptions:
  - ...
```

## Core-First Implementation Policy

Before the first edit in a Core app, trace the requested control through its
handler, wrapper and provider to the state change. Read that owner and its
nearest callers to see which fields and behavior they depend on.

```sh
node _refs/angular/core-docs-fetch.mjs --cwd <app> --installed-api <keyword>
node _refs/angular/core-docs-fetch.mjs --cwd <app> --installed-api <public-subpath> --print
rg -n -F '<public import>' <affected-feature> <project-shared-source>
```

Run the offline lookup in the app declaring Core. Search for one capability,
then read the matching declaration and any barrel re-export for its actual
method or inputs. On a miss, use the package's public groups to find a subpath.
With file tools alone, follow its `package.json` exports to the `types` entry.
Record a specific gap if the installed API cannot perform the job.

Make the first change in the owner, keeping its public contract, provider and
the project's working bootstrap syntax. Reuse the existing renderer for fields
the feature still needs. Exercise the control and observe the service result.
When a fallback can produce the same screen, verify which implementation
handled the action. For persistence, reload and read back the value. If the
route fails to mount, inspect the browser exception and repair it before
continuing with presentation.

Prefer reuse in this order:

1. SDCoreJS Angular Core UI component/service/utility that directly fits, but
   only for `core-ui-angular`, `legacy-core-ui-angular`, approved migration, or
   new portal creation.
2. Existing project core/shared/design-system component, service, validator,
   pipe, directive, guard, resolver, interceptor, state utility, model, or type.
3. Feature-specific component or service that composes existing primitives into
   domain behavior.
4. Custom primitive only when Core UI and local shared assets do not fit, with a
   clear reason in the summary. For that primitive, apply the [new control states](../../design/uiux/states.md#ux-state-interaction---complete-the-states-of-a-new-control).

For `plain-angular`, skip step 1 entirely: local/shared/design-system assets are
first, and installed UI libraries may be used only if they are already
dependencies. Never add `@sdcorejs/angular`, `@sd-angular/core`, or
`@angular/material` without explicit approval.

Do not create a new primitive button, input, select, dropdown, table, modal,
drawer, card, tooltip, badge, loading indicator, empty state, or error state
when Core UI or a local shared component already satisfies the need.

For eligible Core UI projects, inventory all controls within the requested
screen scope, including templates and child components. Match
each control's actual job to the installed version's verified registry. For
example, choose `sd-select` for choosing a value, `sd-segmented` for a filter
that switches between options, and `sd-button` for an action when those
components fit and exist in that version. Recheck the full inventory against
the implementation. For a custom control or service, record the need, exact
package/version and API, source locator, and reuse decision. Follow wrappers,
imports, providers and injection sites through to the call. A domain wrapper
can delegate confirmation to Core. Check that confirming acts once and
cancelling leaves the record intact. Flag a duplicate when the installed Core
API covers the behavior. Keep a justified exception when Core and local shared
assets lack the required capability. Where the API cannot be established,
record the missing version, export or usage evidence.

Create feature-specific components only when they are domain-specific,
compose multiple primitives into a feature flow, improve readability or reuse
inside the feature, and avoid incorrect coupling to unrelated features.

A feature-local component does not need a second consumer. Promote it into a
shared folder only when it is domain-agnostic, has stable consumers outside the
feature, or is explicitly owned by the design system. Do not extract a component
that only wraps one element, forwards all inputs unchanged, duplicates state, or
exists solely to reduce line count.

Match project conventions for:

- standalone components vs NgModules
- signals vs RxJS state
- reactive forms vs template-driven forms
- Angular template control-flow syntax
- SCSS, CSS utilities, Tailwind, or design tokens
- folder structure, naming conventions, and test style

## Post-Implementation UI Check

Use [UI self-review](../../shared/ui-self-review.md) for impact, fixtures,
running observations and rechecking fixes. For an agreed handoff, apply the
[running UI comparison](../../shared/ui-handoff-fidelity.md#running-ui-comparison).

- Check affected Angular bindings, validation messages, loading/error/empty/
  disabled/success states, change detection, signal/RxJS cleanup and navigation.
  Exercise labels, accessible names, keyboard access, focus, ARIA and error
  association on the rendered control.
- Compare the affected Core template, including icons, typography, alignment,
  colors, drawer/table padding, wrapping and overflow at supported breakpoints,
  with the project's conventions and [styling contract](../styling.md).
- Verify feature placement, the Core inventory, approved component tree, state
  ownership, provider scope, registration and public API against source.

## Final Response Requirements

For Angular UI work, include:

```text
Core reuse summary:
- Reused SDCoreJS/Core components:
  - ...
- Reused existing project components/services:
  - ...
- Created feature-specific components/services:
  - ...
- Reason new components/services were needed:
  - ...
- Architecture conformance:
  - <approved component tree/provider/export decision matched, or documented deviation>

UI check:
- <observed screen and state, or reason rendered UI remains unverified>
- <notable fixes or remaining limitations>
```

Also report commands run and assumptions. Do not claim a user-guide or
technical-doc file was created unless the documentation gate approved it or the
user explicitly requested it.
