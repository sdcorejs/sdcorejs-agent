> **Reference for the `sdcorejs-angular` orchestrator.** Loaded on demand when the
> confirmed plan includes creating a new feature module. Not a standalone skill — the
> orchestrator reads this file when its dispatch table routes a step here.

# Init Module — Feature Module Configuration

## Contents

- [Feature module](#1-reference-name) and [configuration choices](#2-description)
- [Providers and injection scope](#3-rules)
- [Module configuration templates](#4-templates)
- [New portal example](#5-example-input)
- [Application integration](#integration-points)
- [Refresh the project summary](#post-init--refresh-the-project-summary)

## 1. Reference Name
**Feature Module Configuration Setup**

## 2. Description
Generates the complete feature module configuration including route setup, module-level interceptors, guards, and configuration providers following sdcorejs patterns. This is the foundation that ties all entities together.

In a brand-new portal repo, this is the first generation step whenever the target module does not exist yet.

Default mode is standalone-first, but this reference can generate hybrid-compatible structure when the target application still uses NgModule with standalone components.

For an explicitly approved `technical-prototype`, generate only the approved
route and menu wiring. Prefer the approved module path, use the target
project's existing sidebar/menu convention, and preserve existing permission
behavior unless a demo-only bypass is explicitly approved for the technical prototype and its mock data.

### Required vs Optional

| File | Required | Notes |
|---|---|---|
| `[module].configuration.ts` | ✅ Always | Token + interface |
| `[module].module.ts` | ✅ Always | `@NgModule` + `useClass()` / `useValue()` statics — primary public API |
| `configurations/api.configuration.ts` | Conditional | Host-specific HTTP behavior when the installed API or the project requires it |
| `guards/[module].guard.ts` | ✅ Always | Route protection |
| `routes.ts` | ✅ Always | Guards + lazy-load entity children. Detect the feature root and entity-route naming convention from nearby code; use `features/` only as a labeled greenfield fallback. Keep module configuration/interceptor providers off this lib-root route; approved entity services/facades may be registered on their entity feature route. |
| `configurations/permission.configuration.ts` | ⚙️ Optional | Only when module has its own permission domain |
| `configurations/upload-file.configuration.ts` | ⚙️ Optional | Only when module entities use file upload |
| `components/base-select/base-select.component.ts` + `.html` | ⚙️ Conditional | Generate only when a confirmed feature needs searchable/remote selection, no compatible Core UI/project/module component exists, multiple consumers share a stable loading/search contract, and the abstraction has a consumer in this change. |

When generating a new module, ask the developer:
```
1. Does this module have its own permission domain? (add permission.configuration.ts)
2. Do any entities in this module use file upload? (add upload-file.configuration.ts)
3. Does the approved frontend architecture require a shared searchable/remote
   select contract after Core UI and project-local reuse discovery? If not, do
   not generate base-select.
If unsure, skip optional files and generate the minimal module first.
```

## 3. Rules

### Module boundary
- Apply this reference before entity CRUD when the module does not exist
- Expose `useClass()` and `useValue()` through `[module].module.ts`. Put configuration and interceptor providers on `@NgModule({ providers: [...] })`. Wire the root through `importProvidersFrom([Module]Module.useValue({...}))` in `main.ts` or legacy `imports: [[Module]Module.useValue(...)]`. Never register module tokens on a route.
- At the library root, `routes.ts` owns guards and lazy loading. A root service cannot read a feature-route provider. Reserve entity-route providers for approved feature-scoped services or facades.
- Do not modify global CSS/SCSS while creating module structure/configuration
- Create `permission.configuration.ts` and `upload-file.configuration.ts` only for confirmed needs. Register `SD_PERMISSION_CONFIGURATION` and `SD_UPLOAD_FILE_CONFIGURATION` at the app root directly or through one root-imported module. Child `multi: true` providers do not merge upward into `SdPermissionService` or root upload consumers.
- Give each configuration a unique `key` within its domain. Match `data.permissionKey` on module routes to the permission configuration.
- Define the interface and `InjectionToken` in `[module].configuration.ts`. Root-provided entity services require `[MODULE]_CONFIGURATION` through the root module wiring. Inject host URLs. For module HTTP behavior, use the installed `SD_API_CONFIGURATION` contract with `multi: true` and error handling. Avoid global interceptors.
- Use `canActivate` to load permissions and `canActivateChild` to enforce each protected route’s permission code. Keep checks enabled and return an empty grant list until the current user’s grants are available. Protected pages and actions require matching grants, including when the module runs standalone.
- Add `api.configuration.ts` when the module actually contributes interceptor logic
- Lazy load all child entities with `loadChildren()`
- Follow the existing public route export and use a valid TypeScript identifier for multiword module names
- Support `skeleton module` generation when business details are missing: generate minimum routes/config/guard/index/spec scaffolding first
- Complete `_refs/shared/frontend-architecture.md` before generating any
  module-level UI abstraction
- For a select need, record `reuse`, `extend`, `wrap`,
  `create_feature_local`, `create_shared`, or `keep_inline` with the exact
  candidate path and compatibility reason
- Generate module-level `base-select` only when all of these are true:
  - a confirmed feature in this change needs searchable or remote selection;
  - no compatible Core UI, project-shared, or existing module component fits;
  - at least two selects share a stable loading/search contract, or equivalent
    project evidence proves the abstraction stable;
  - the new base select has an actual consumer in the same change
- Otherwise reuse the existing select, create a domain-specific feature-local
  selector, or generate no wrapper
- Keep module internals private. Add only symbols with verified external
  consumers to `index.ts`/`public-api.ts`; do not use broad export-all entries
  for components, providers, or implementation collaborators. Avoid cross-feature deep imports and circular barrel dependencies.
- Generate module unit tests (`routes.spec.ts`, `guard.spec.ts`, and configuration smoke spec) in the same pass
- If project is hybrid NgModule + standalone, generate compatibility wiring without forcing full migration
- Run a post-generation double-check: token wiring, provider scope, route key consistency, and unresolved imports
- Run tests immediately after module generation and report result:
  - preferred: `npm run test -- --watch=false --include=src/libs/<module>/**/*.spec.ts`
  - fallback: `npm run test -- --watch=false`
  - include pass/fail summary and failing spec names
- Keep output token-efficient:
  - load this reference file only after request intake confirms module init is needed
  - reuse existing templates and avoid regenerating unchanged boilerplate explanations

### Verification before handoff

Resolve the configured API through a root-provided consumer and navigate to a lazy child with a different injector. Test two keyed domains to catch configuration collisions. Record a blocked test run explicitly and leave verification pending.

## 4. Templates

### Hybrid Compatibility Note
```text
If target codebase uses NgModule root/module wiring:
- keep existing NgModule bootstrap/module boundaries intact
- generate standalone components/routes that can be imported or lazy-loaded from NgModule routes
- avoid breaking changes in app bootstrap path unless developer asks for migration
```

### Code templates

For each required or selected module responsibility, consult [`_refs/angular/templates/init-module-templates.md`](../templates/init-module-templates.md). Adapt each example to the selected bootstrap, permission domain and installed APIs.

| File to generate | Section in templates ref |
|---|---|
| `[module].configuration.ts` (token + interface) | [`#moduleconfigurationts`](../templates/init-module-templates.md#moduleconfigurationts) |
| `configurations/api.configuration.ts` (interceptor) | [`#configurationsapiconfigurationts`](../templates/init-module-templates.md#configurationsapiconfigurationts) |
| `configurations/upload-file.configuration.ts` (optional) | [`#configurationsupload-fileconfigurationts-optional`](../templates/init-module-templates.md#configurationsupload-fileconfigurationts-optional) |
| `guards/[module].guard.ts` | [`#guardsmoduleguardts`](../templates/init-module-templates.md#guardsmoduleguardts) |
| `[module].module.ts` (primary public API) | [`#modulemodulets-canonical--exposes-the-lib`](../templates/init-module-templates.md#modulemodulets-canonical--exposes-the-lib) |
| `routes.ts` (lib root — guards + lazy children; no module configuration providers) | [`#routests-lib-root--guards--lazy-children-only`](../templates/init-module-templates.md#routests-lib-root--guards--lazy-children-only) |
| `main.ts` wiring (standalone bootstrap) | [`#maints-standalone-bootstrap`](../templates/init-module-templates.md#maints-standalone-bootstrap) |
| Legacy NgModule consumer (hybrid apps) | [`#legacy-ngmodule-consumer-when-the-app-shell-is-still-ngmodule-based`](../templates/init-module-templates.md#legacy-ngmodule-consumer-when-the-app-shell-is-still-ngmodule-based) |
| `permission.configuration.ts` (keyed, optional) | [`#permissionconfigurationts-keyed`](../templates/init-module-templates.md#permissionconfigurationts-keyed) |
| `components/base-select/base-select.component.ts` (conditional; materialize only after the gate above passes) | [`#componentsbase-selectbase-selectcomponentts-conditional`](../templates/init-module-templates.md#componentsbase-selectbase-selectcomponentts-conditional) |
| `components/base-select/base-select.component.html` (conditional companion) | [`#componentsbase-selectbase-selectcomponenthtml-conditional`](../templates/init-module-templates.md#componentsbase-selectbase-selectcomponenthtml-conditional) |
| Route data contract (`data: { permission, permissionKey }`) | [`#route-data-contract-permission`](../templates/init-module-templates.md#route-data-contract-permission) |
| `index.ts` (lib barrel) | [`#indexts-lib-barrel`](../templates/init-module-templates.md#indexts-lib-barrel) |

Resolve `<CORE_UI_PACKAGE_NAME>` from `_refs/angular/core-version.md` before materializing any of these files.

## 5. Example Input

```
Set up feature module "Sample" with:
- API host: http://localhost:3000/api/v1/sample
- Will contain: Order, Customer entities (Order form uses <customer-select>)
- Error handling: Show notification on API errors
- File upload support with 10MB limit
```

### Example Input for a new portal repo

```text
Create Product CRUD screens, but there is no module yet.

Expected agent decision:
1. Ask which module should own Product.
2. If user has no module yet, create module "catalog" or user-approved module first.
3. Then continue with entity CRUD generation inside that module.
```

---

## Integration Points

- Register lib's child routes in root `app.routes.ts`:
  ```typescript
  export const routes: Routes = [
    // ... other routes
    {
      path: '[module]',
      loadChildren: () => import('@[module]').then(m => m.[module]Routes),
    },
  ];
  ```
- Bootstrap the lib in `main.ts`:
  ```typescript
  importProvidersFrom([Module]Module.useValue({ host: environment.[module]BackendUrl }))
  ```
  This wires `[MODULE]_CONFIGURATION` + interceptors + upload config into the
  app's root injector. The lib-root route does not provide those contracts;
  entity feature routes may still own approved feature-scoped services/facades.

## Post-init — refresh the project summary

A new module is an architecture-level change. The sequential workflow or
integration owner may refresh summary v2 after validation, updating only the
invalidated module/route/navigation sections and fingerprints. Workers do not
edit summary. If ownership or safe fingerprint evidence is unavailable, leave
the summary partially stale and let callers use targeted reads.
