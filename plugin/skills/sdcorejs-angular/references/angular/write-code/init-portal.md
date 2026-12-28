> **Reference for the `sdcorejs-angular` orchestrator.** Loaded on demand when the
> confirmed plan includes initializing a brand-new portal repo. Not a standalone skill — the
> orchestrator reads this file when its dispatch table routes a step here.

# Init Portal — Angular Portal Project Initialization

## Contents

- [Overview](#overview)
- [Template-first Baseline](#template-first-portal-baseline)
- [Core UI Source Of Truth](#source-of-truth--core-ui-package)
- [When To Use](#when-to-use)
- [Input Resolution](#input-resolution)
- [Generation Steps](#generation-steps)
- [Rules](#3-rules)
- [Template](#4-template)
- [Verification](#verification-steps)
- [Post-init Summary](#post-init--write-the-project-summary)
- [Examples](#5-example-input)

## Overview

Generates a production-ready Angular portal starter from the mapped portal-shell
templates in
[`_refs/angular/templates/init-portal-templates.md`](../templates/init-portal-templates.md).
For an approved `sample-entities` feature, generate its module and entities through `init-module.md` and
`init-entity.md`; the structure tree describes the combined result rather than
an unconditional template inventory. No external baseline directory is required.

The default output is a portal shell with dev tools ready for `npm start`. Sample entities are opt-in. Seed records require separate `seed-data` approval in a technical prototype.

## Template-first portal baseline

This reference is the only portal-shell creation path for explicitly approved
Angular technical prototypes. Render the Core UI starter template first, then
modify only the approved configuration, routes, modules, entities, and optional
mock data inside that generated structure. Do not design a custom portal shell,
bespoke navigation/sidebar/header, standalone dashboard, or alternative
list/detail/form framework before this baseline exists.

---

## Source of truth — Core UI package

Read [Core identity](../core-version.md) and the [shared selection policy](../../shared/greenfield.md).
The executable template renderer is the first step for a new npm workspace:

```bash
node _refs/angular/generator/init-portal.mjs --output <empty-directory>
```

Use `--sample-table` only with explicit approval for synthetic records and the
public Products example. It renders the Core shell and mounts a local paginated
table at `/products`. The empty shell grants no business permissions. Connect
the approved authentication and permission providers before business routes.
Use `--pins` for explicit constraints. Substitute `<CORE_UI_PACKAGE_NAME>` and
`<CORE_VERSION>` from the selected manifest, never the golden fixture.
For the sample, the generator reads the selected archive's public table
filter declaration and checks the archive integrity against the npm lock.
Inspect `selection.json` for the field and declaration digest. An unsupported
or ambiguous filter stops generation. For an explicitly authorized comparison
only, use another empty directory with `--sample-table --core-archive <local-tgz>
--core-sha256 <verified-digest>`. This copies the reviewed archive to
`core-review.tgz` for a relative, reproducible lock. Do not promote the
comparison manifest or change a brownfield dependency.

Verify the installed i18n initializer and await catalog loading before creating
the paginator. Run `npm ci`, `npm run build` and exercise the production output.

---

## When to Use

- "<localized text>"
- "Gen new sales portal starter"
- "Create angular with CRUD module"

---

## Input Resolution

Before generating, clarify with user:

1. **Project Name** (required) — e.g. `hr-portal`, `sales-portal`
2. **Environments** (optional, defaults: `dev`, `qc`, `uat`, `prod`)
3. **Application Title** (optional, default: `Portal`)
4. **Sample entities** (optional, omitted by default). With explicit sample scope,
   use its approved entity names and generate a selector abstraction only if the approved sample contract needs remote/search
   selection and passes the reuse/stability/consumer gate in `./init-module.md`.
5. **Additional Modules** (optional) — answer: "Use the init-module reference (`./init-module.md`) after generation"

> **Port** is fixed at `4200` (Angular default). Do not ask.

### Explicit technical-prototype/no-backend mode

When this reference is used from an explicitly approved `technical-prototype`:

- Generate a portal that boots locally with no backend auth/API dependency.
- Treat the Core UI starter template as the prototype baseline; prototype
  screens are added as modules/entities after the starter has been rendered.
- Set `PermissionConfiguration.disabled = true` only when permission bypass is
  explicitly approved as a demo-only assumption.
- Do not add login, auth redirects, live API base URLs, or permission data
  requirements unless the user explicitly requests them.
- Generate/keep admin screens only when `admin-screens` is an approved optional
  feature. Keep only approved sample/demo routes reachable for review.
- Record any explicitly approved bypass as demo-only and scope it to the
  approved mock routes and data. Keep permission checks enabled otherwise.

---

## Generation Steps

### Step 1: Render Starter From Templates

**Source:** Render every unconditional file plus only the conditional selector
files approved by the frontend architecture plan. Include the sample module, its routes, providers,
aliases, menu entries and selectors only when the approved feature set includes
`sample-entities`. Use the marked snippets to identify the scope of that opt-in. Portal-shell files come from
[`_refs/angular/templates/init-portal-templates.md`](../templates/init-portal-templates.md);
approved sample module/entity files come from `init-module.md` and `init-entity.md`.
Substitute `<CORE_UI_PACKAGE_NAME>` / `<CORE_VERSION>` before writing.

**Brand asset (logo):**
- Copy [`_refs/angular/assets/logo.png`](../../../../../_refs/angular/assets/logo.png) into the generated portal at `public/logo.png`.
- Wire it in [`src/app/configurations/layout.configuration.ts`](../templates/init-portal-templates.md#layoutconfigurationts) as `sidebar.logoUrl: '/logo.png'` (template handles this).
- If the user supplies a project-specific logo later, they only need to replace `public/logo.png` — no code change.

**Render Exclusion Rule (MANDATORY):**
- Never render local AI/tooling folders into the target starter repo
- Exclude at minimum: `.claude`, `.github`, `.git`, `.vscode-test`
- Exclude `.gitkeep` placeholders in generated output, especially under `src/libs/**`
- If these folders appear in output, remove them before returning generation result

Compare the output with the [expected starter structure](#expected-starter-structure). Use the approved layout for each feature, such as AdaptiveSplitDetail for Order or UnifiedCompact for Customer.

### Step 2: Dependency Management

Run `npm install`. See `package.json` template below — pins `<CORE_UI_PACKAGE_NAME>@<CORE_VERSION>` and includes `@sdcorejs/utils` as a direct dependency for shared helpers.

### Step 3: Build Verification

```
npm run build-dev
# Expect: exit code 0, dist/ folder produced
```

### Step 4: Dev Server

```
npm start
# Expect: server at http://localhost:4200/
```

### Step 5: Test Verification (Mandatory)

```bash
# Unit/integration
npm run test -- --watch=false

# E2E (only when project has e2e script/config)
npm run e2e
```

Report pass/fail summary and failing spec names. If E2E missing, report blocker.

---

## 3. Rules

### Starter contract
- Read `_refs/angular/core-version.md` and substitute placeholders BEFORE writing any file
- Render all mapped portal-shell templates from
  [`_refs/angular/templates/init-portal-templates.md`](../templates/init-portal-templates.md),
  then use the module/entity references for an approved sample feature; materialize
  selector files only when the approved conditional gate selects them
- Use this template-first portal baseline for new approved technical prototypes
  before approved module/entity/list/detail/create/update generation; admin
  screens remain conditional
- Copy [`_refs/angular/assets/logo.png`](../../../../../_refs/angular/assets/logo.png) to `<project>/public/logo.png` and ensure `LayoutConfiguration.sidebar.logoUrl === '/logo.png'`
- Create sample entities only from approved sample scope. For an approved Order/Customer example, record whether Order reuses an existing/Core UI customer selector, creates a feature-local domain selector, or keeps the selection UI inline. Sample scope alone creates no mock or seed records.
- For greenfield portals, use `features/` at the lib level: `src/libs/<lib>/features/<entity>/`.
- In an established project, preserve its coherent feature root and naming (`modules/`, `features/`, or another discovered convention). Change it only under an approved migration plan.
- Place a sample selector at module level only after
  `_refs/shared/frontend-architecture.md` and `./init-module.md` prove a stable
  cross-feature contract, no compatible existing/Core UI selector, and an actual
  same-change consumer. Otherwise use a feature-local domain selector or no
  wrapper.
- Keep the layout route lazy-loaded from Core UI: `loadChildren: () => import('<CORE_UI_PACKAGE_NAME>/modules/layout').then(m => m.SdLayoutModule)`
- Permission code convention is **flexible per project, consistent within a project**:
  - Scaffold default: `<MODULE>_<ENTITY>_<ACTION>` (e.g. `SAMPLE_ORDER_LIST`)
  - Acceptable variants: `<MODULE>_C_<ENTITY>_<ACTION>` (e.g. `SAMPLE_C_ORDER_LIST`), `<MODULE>_<ENTITY>:<ACTION>`, etc.
  - REQUIREMENT: Module → Entity → Action order, large-to-small, AND a single convention across the whole portal. Never mix two conventions in one project.
  - When applying to an existing project, detect the established convention and follow it
- Keep checks enabled (`disabled = false`) and grants empty until the backend supplies current permissions. Boot into layout home. Protected routes, actions and API data require matching grants. The [explicit demo exception](#explicit-technical-prototypeno-backend-mode) covers only approved mock data and routes.

### Starter exclusions
- Do not hard-code fixed home/about restrictions; starter may include a customizable `src/app/pages/home` and wire `LayoutConfiguration.homeUrl`
- Do not use local tarball dependency style (`file:sd-angular-core-*.tgz`)
- Do not leave broken path aliases to removed libs in `tsconfig.json`
- Do not generate a starter that requires backend auth, permissions, or APIs to boot locally
- Do not replace `<CORE_UI_PACKAGE_NAME>` with ad-hoc local components
- Do not create a custom portal shell, bespoke navigation/sidebar/header,
  standalone dashboard, or alternative page/form/table framework for a prototype
  instead of rendering the Core UI starter template
- Do not hard-code environment names different from the developer request
- Do not place `SD_PERMISSION_CONFIGURATION` / `SD_UPLOAD_FILE_CONFIGURATION` in module or route providers with `multi: true` and expect root services to consume them
- Do not generate external scaffold-generator files, package scripts, or dependencies beyond the standard template dependencies. Use the references to identify the approved files and responsibilities.

---

## 4. Template

### Preconditions
```text
Required before applying this reference:
- `_refs/angular/templates/init-portal-templates.md` is present (file-content templates)
- `_refs/angular/core-version.md` is present (package identity and shared version policy)
- `_refs/angular/assets/logo.png` is present (default brand logo)
- developer confirmed project name
- developer confirmed environment names
- only for requested samples: approved module/entity names and operations
```

### Clarification Questions
```text
Ask the developer:
1. What is the new portal project name? (example: portal-ops)
2. Which environments are needed? Default: dev, qc, uat, prod
3. What default portal/sidebar title should be used?
4. For an explicitly requested sample scaffold, which entities and operations are approved?
```

### Expected Starter Structure

Include `src/libs/sample/` only for approved sample scope. Show the requested environments and approved entities. The example below illustrates four environments and two entities.
```text
[project-name]/
├── angular.json
├── package.json
├── tsconfig.json
├── tsconfig.app.json
├── tsconfig.spec.json
├── eslint.config.js
├── public/
│   ├── silent-renew.html
│   └── logo.png                    # copied from _refs/angular/assets/logo.png; replace per project
├── src/
│   ├── index.html
│   ├── main.ts
│   ├── styles.scss
│   ├── app/
│   │   ├── app.component.ts
│   │   ├── app.routes.ts
│   │   ├── components/
│   │   │   └── main/
│   │   │       ├── main.component.ts
│   │   │       └── main.component.html
│   │   └── configurations/
│   │       ├── auth.configuration.ts
│   │       ├── layout.configuration.ts
│   │       ├── permission.configuration.ts
│   │       └── index.ts
│   └── environments/
│       ├── environment.model.ts
│       ├── environment.ts
│       ├── environment.dev.ts
│       ├── environment.qc.ts
│       ├── environment.uat.ts
│       └── environment.prod.ts
└── src/libs/
    └── sample/
        ├── sample.configuration.ts
        ├── sample.module.ts
        ├── routes.ts
        ├── index.ts
        ├── configurations/
        │   ├── api.configuration.ts
        │   └── upload-file.configuration.ts
        ├── services/
        │   └── base/
        │       └── base.service.ts
        ├── components/                         # optional; omit when no approved shared selector exists
        │   ├── base-select/                    # conditional stable shared abstraction
        │   │   ├── base-select.component.ts
        │   │   └── base-select.component.html
        │   └── customer-select/                # conditional actual domain consumer
        │       └── customer-select.component.ts
        └── features/                           # greenfield default; use the discovered root in established projects
            ├── order/
            │   ├── routes.ts
            │   ├── services/
            │   │   ├── order.model.ts
            │   │   └── order.service.ts
            │   └── pages/
            │       ├── list/list.component.ts
            │       └── detail/detail.component.ts
            └── customer/
                ├── routes.ts
                ├── services/
                │   ├── customer.model.ts
                │   └── customer.service.ts
                └── pages/
                    ├── list/list.component.ts
                    └── detail/detail.component.ts
```

### Code templates

All file-content templates referenced by the Generation Steps above live in [`_refs/angular/templates/init-portal-templates.md`](../templates/init-portal-templates.md). Read it when writing the corresponding files:

| File to generate | Section in templates ref |
|---|---|
| `package.json` | [`#packagejson`](../templates/init-portal-templates.md#packagejson) |
| `src/app/app.routes.ts` | [`#approutests`](../templates/init-portal-templates.md#approutests) |
| `src/main.ts` | [`#maints`](../templates/init-portal-templates.md#maints) — identify the root router, HTTP chain and Core UI providers supported by the installed version |
| `src/app/configurations/permission.configuration.ts` | [`#permissionconfigurationts-starter-default`](../templates/init-portal-templates.md#permissionconfigurationts-starter-default) |
| `src/app/configurations/layout.configuration.ts` | [`#layoutconfigurationts`](../templates/init-portal-templates.md#layoutconfigurationts) — wires `sidebar.logoUrl: '/logo.png'` |
| `public/logo.png` | copy raw bytes from [`_refs/angular/assets/logo.png`](../../../../../_refs/angular/assets/logo.png) (no substitution) |
| Approved sample only: `src/libs/sample/routes.ts` | [`#sampleroutests`](../templates/init-portal-templates.md#sampleroutests) |

Resolve `<CORE_UI_PACKAGE_NAME>` and `<CORE_VERSION>` from `_refs/angular/core-version.md` **before** materializing any of these files (see §"<localized text>" at the top of this reference).

### Verification Steps

Run [generation steps 2–5](#step-2-dependency-management) and record command results, including route and bootstrap smoke specs. Use these observations for the handoff.

1. Compare package and Angular project names, output path, environment scripts and generated files with the request and approved starter structure. Check placeholder resolution, pinned dependencies, aliases, unresolved imports and workspace-external references. Document any required `baseUrl`. Verify the editor recommends extensions and formats with Prettier on save.
2. Open `/` without grants. Confirm the layout home and sidebar logo render. For approved samples, check that menus are hidden and direct routes deny access before loading data. Record any approved mock-only exception separately from production evidence.
3. For the sample library, inspect the `@sample` and `@sample/*` aliases, lazy mounts in `app.routes.ts` and root wiring in `main.ts` via `SampleModule.useValue({ host: environment.sampleBackendUrl })`. Verify only approved entities under the detected feature root.
4. With matching grants, open each approved list and detail. For Order, verify the create flow populates the chosen customer control. Inspect module-level `base-select/` or `customer-select/` only if the recorded selection decision calls for it and the Order form actually consumes it.
5. Compare the permission keys on routes and buttons against the portal convention and verify that removing one grant disables just its protected operations.

---

## Post-init — write the project summary

An approved project initialization owns the first project index. After the
[verification steps](#verification-steps) pass, the sequential workflow or integration owner may
run `sdcorejs-explore (summary-refresh)` to create summary v2 with
repository-relative evidence and workspace/dependency/source-root fingerprints.
Do not include branch, current HEAD as the freshness key, task/session state, or
current verification. Emit the summary as a conditional shared artifact in
`artifact_context`. If the refresh cannot run safely, leave summary missing and
let later work use targeted reads; project work must not be blocked.

---

## 5. Example Input

```text
Create portal-ops with dev, qc, uat and prod environments and <CORE_UI_PACKAGE_NAME>.
Include a sample module with Order and Customer list/detail screens.
Use an approved customer selector for Order. Omit seed records.
```

## 6. Example Output

For this example, apply the [starter structure](#expected-starter-structure) with all four requested environments, the sample module and both list/detail pairs. Record the chosen customer selector and omit any wrapper without a consumer. Use no seed data. Include actual generated paths and the [verification results](#verification-steps) in the report. List checks that could not run and the reason for each.
