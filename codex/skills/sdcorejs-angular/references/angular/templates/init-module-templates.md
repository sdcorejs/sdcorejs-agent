# Init Module — Responsibility Guide

Inspect the [module setup criteria](../write-code/init-module.md). The examples illustrate one Core UI library. Preserve the owning app's bootstrap, public imports, route names and provider lifetimes.

Placeholders used throughout: `[module]` / `[Module]` / `[MODULE]` (kebab /
Pascal / SCREAMING_SNAKE forms of the module name), `[entity-a]` / `[entity-b]`
(entity kebab names), `[moduleCamel]` and `[entityCamel]` (TypeScript identifiers), `[featureRoot]` (detected entity-feature directory relative
to the module root; `features` is a greenfield fallback only), and
`<CORE_UI_PACKAGE_NAME>` (resolved from
[`../core-version.md`](../core-version.md)).

## Table of contents

- [\[module\].configuration.ts](#moduleconfigurationts) — InjectionToken + interface
- [configurations/api.configuration.ts](#configurationsapiconfigurationts) — host-scoped HTTP behavior
- [configurations/upload-file.configuration.ts](#configurationsupload-fileconfigurationts) (optional)
- [guards/\[module\].guard.ts](#guardsmoduleguardts) — Core UI route permission guard
- [\[module\].module.ts (canonical — exposes the lib)](#modulemodulets-canonical--exposes-the-lib) — primary public API
- [routes.ts (lib root — guards + lazy children only)](#routests-lib-root--guards--lazy-children-only)
- [main.ts (standalone bootstrap)](#maints-standalone-bootstrap)
- [Legacy NgModule consumer](#legacy-ngmodule-consumer-when-the-app-shell-is-still-ngmodule-based)
- [permission.configuration.ts (keyed)](#permissionconfigurationts-keyed)
- [components/base-select/base-select.component.ts](#componentsbase-selectbase-selectcomponentts-conditional) — conditional template
- [components/base-select/base-select.component.html](#componentsbase-selectbase-selectcomponenthtml-conditional) — conditional companion
- [Route Data Contract (Permission)](#route-data-contract-permission)
- [index.ts (lib barrel)](#indexts-lib-barrel)

---

## [module].configuration.ts

```typescript
import { InjectionToken } from '@angular/core';

export interface I[Module]Configuration {
  host: string;  // API endpoint: http://localhost:3000/api/v1/[module]
  // Add other module-specific configs
}

export const [MODULE]_CONFIGURATION = new InjectionToken<I[Module]Configuration>('[module].configuration');
```

## configurations/api.configuration.ts

Use the installed API configuration type and match only the module's actual backend hosts. Register hooks for required headers, diagnostics or response mapping. Preserve request errors so the feature guard can select a feature, global or generic destination for 403/404/500/503. Assign failure feedback to one owner to avoid a toast as well as a redirect for the same rejected read. Derive hook parameter types from the installed API, including non-HTTP errors where supported.

## configurations/upload-file.configuration.ts (optional)

Add upload configuration when a confirmed consumer needs it. Resolve the endpoint, file limits and allowed types from the backend contract. Register it once in the injector used by the upload consumer and keep the key consistent.

## guards/[module].guard.ts

```typescript
// Core UI preloads the registered configuration on entry and enforces the
// permission and permissionKey of each protected child during navigation.
export { SdPermissionGuard as [moduleCamel]Guard } from '<CORE_UI_PACKAGE_NAME>/modules';
```

## [module].module.ts (canonical — exposes the lib)

This is the SINGLE place where module-scoped providers live. The lib is consumed at app root via `importProvidersFrom([Module]Module.useValue({...}))` (standalone bootstrap) or via `imports: [[Module]Module.useValue(...)]` (legacy NgModule consumers).

```typescript
import { ModuleWithProviders, NgModule, Type } from '@angular/core';
import {
  [MODULE]_CONFIGURATION,
  I[Module]Configuration,
} from './[module].configuration';

@NgModule({
  declarations: [],
  providers: [
    // Include host-specific API or upload registrations only for confirmed consumers.
  ],
})
export class [Module]Module {
  /** Inject a configuration via a class — useful when the configuration has its own deps. */
  static useClass(
    classConfiguration: Type<I[Module]Configuration>,
  ): ModuleWithProviders<[Module]Module> {
    return {
      ngModule: [Module]Module,
      providers: [{ provide: [MODULE]_CONFIGURATION, useClass: classConfiguration }],
    };
  }

  /** Inject a configuration via a plain object — typical for `{ host: environment.baseUrl }`. */
  static useValue(
    valueConfiguration: I[Module]Configuration,
  ): ModuleWithProviders<[Module]Module> {
    return {
      ngModule: [Module]Module,
      providers: [{ provide: [MODULE]_CONFIGURATION, useValue: valueConfiguration }],
    };
  }
}
```

## routes.ts (lib root — guards + lazy children only)

This example uses the pinned starter's neutral grouping behavior. For a fail-closed installed guard, verify the effective data for every child it guards. Use the installed explicit public marker only for deliberately accessible navigation or narrow guard placement to protected actions. A public mount does not authorize its children. Confirm separately that users with only an edit grant can deep-link and that a visitor without that grant cannot.

```typescript
import { Routes } from '@angular/router';
import { [moduleCamel]Guard } from './guards/[module].guard';

// Permission code convention is FLEXIBLE per project, but MUST be consistent.
// Scaffold default uses '[MODULE]_[ENTITY]_<ACTION>'. Variants like
// '[MODULE]_C_[ENTITY]_<ACTION>' or '[MODULE]_[ENTITY]:<ACTION>' are accepted
// as long as a single convention is used across the whole project.
// Each child feature declares the grant on its protected action routes.
export const [moduleCamel]Routes: Routes = [
  {
    path: '',
    canActivate: [[moduleCamel]Guard],
    canActivateChild: [[moduleCamel]Guard],
    children: [
      {
        path: '[entity-a]',
        loadChildren: () => import('./[featureRoot]/[entity-a]').then(m => m.[entityA]Routes),
      },
      {
        path: '[entity-b]',
        loadChildren: () => import('./[featureRoot]/[entity-b]').then(m => m.[entityB]Routes),
      },
      // Add more entities as needed
    ],
  },
];
```

> ⚠️ **No module configuration providers on this lib-root route.** Interceptors,
> configuration tokens, upload configuration, and other root-visible contracts
> belong on `[Module]Module`. An entity child route may still provide an approved
> feature-scoped service/facade; that narrower injector is intentionally not visible
> to root services such as `SdPermissionService`.
>
Follow the existing library's public route export, file naming and mount. For a new project prefer a singular entity URL. A shell may load the remote through its public entry point or the workspace's federation loader. See [routes](routes.md) for guard ownership and [service](service.md) for the lifetime shared by list and editor.

## main.ts (standalone bootstrap)

The lib is consumed at root via `importProvidersFrom`. `useValue` for inline config, `useClass` when the configuration needs its own DI.

```typescript
import { bootstrapApplication } from '@angular/platform-browser';
import { importProvidersFrom } from '@angular/core';
import { SD_PERMISSION_CONFIGURATION } from '<CORE_UI_PACKAGE_NAME>/modules';
import { SdApiModule } from '<CORE_UI_PACKAGE_NAME>/services';
import { [Module]Module } from '@[module]';
import { PermissionConfiguration } from './app/configurations/permission.configuration';
import { environment } from './environments/environment';

bootstrapApplication(AppComponent, {
  providers: [
    importProvidersFrom(
      SdApiModule,
      // Inline value — typical for { host: ... }
      [Module]Module.useValue({ host: environment.[moduleCamel]BackendUrl }),
      // Or class form, when the configuration injects other deps:
      // [Module]Module.useClass([Module]Configuration),
    ),
    // Keep permission configuration at root injector for root-scoped SdPermissionService
    { provide: SD_PERMISSION_CONFIGURATION, useClass: PermissionConfiguration, multi: true },
  ],
});
```

## Legacy NgModule consumer (when the app shell is still NgModule-based)

```typescript
@NgModule({
  imports: [
    [Module]Module.useValue({ host: environment.[moduleCamel]BackendUrl }),
    RouterModule.forRoot([...]),
  ],
  bootstrap: [AppComponent],
})
export class AppModule {}
```

Register the chosen permission configuration with `SD_PERMISSION_CONFIGURATION` in the app root providers for both bootstraps. Use the portal default when the module shares its permission domain.

The same `[Module]Module` works for both flows — that's the point of `ModuleWithProviders`.

## permission.configuration.ts (keyed)

Choose this file only for an independent permission domain. Use the same
identifier for `key`, the route's `data.permissionKey` and the directive's
module key. For a shared domain, use the [portal default](init-portal-templates.md#permissionconfigurationts-starter-default)
and skip the extra provider. A standalone module needs the complete class
below because it may have no host portal to import.

```typescript
import { Injectable } from '@angular/core';
import { ISdPermissionConfiguration } from '<CORE_UI_PACKAGE_NAME>/modules';

@Injectable()
export class PermissionConfiguration implements ISdPermissionConfiguration {
  key = '[module]';

  disabled = false;

  // Replace with the signed-in user's grants when this domain is connected.
  loadPermissions = async () => [];
}
```

## components/base-select/base-select.component.ts (conditional)

Select this option only when confirmed consumers share a stable search contract and the existing Core UI or feature-local selector cannot provide it. Define the selected ID type, label source, query and paging input, and the real lookup service. Preserve selected values across paging, handle late responses and release subscriptions on teardown. Integrate the supported forms API, disabled state and clear behavior. Derive the endpoint and authorization from the feature service.

## components/base-select/base-select.component.html (conditional)

Render the installed selection control with an accessible label, selected value and loading, empty and error states. Use the target's option identity and keyboard interaction. Prove the selection round-trips the approved ID and that results from a previous query cannot replace the active options.

## Route Data Contract (Permission)

```typescript
{
  // Inside the entity route tree: this leaf protects only the collection.
  path: '',
  pathMatch: 'full',
  loadComponent: () => import('./pages/list/list.component').then(m => m.ListComponent),
  data: {
    // Pick ONE convention per project and stay consistent:
    //   '[MODULE]_[ENTITY]_LIST' | '[MODULE]_C_[ENTITY]_LIST' | '[MODULE]_[ENTITY]:LIST'
    permission: '[MODULE]_[ENTITY]_LIST',
    permissionKey: '[module]',
  },
}
```

## index.ts (lib barrel)

This is an intentional public API, not an inventory of every internal file.
Keep route pages, feature-local children, facades/stores, mappers, validators,
and conditional UI helpers private unless verified external consumers require
them. Prefer named exports and do not add broad `export *` entries that can hide
cycles.

```typescript
export { [Module]Module } from './[module].module';
export { [MODULE]_CONFIGURATION, type I[Module]Configuration } from './[module].configuration';
export { [moduleCamel]Routes } from './routes';
```
