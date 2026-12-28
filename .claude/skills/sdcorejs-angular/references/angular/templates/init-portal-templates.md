# Init Portal — Code Templates

Use the [portal setup guide](../write-code/init-portal.md) to identify shell responsibilities. The snippets illustrate one standalone Core UI starter. Match the installed APIs, bootstrap style and public host routes. Resolve the Core UI package from [the version guide](../core-version.md).

Render the shell without sample entities by default. Include code between the
`// {{#SAMPLE_ENTITIES}}` and `// {{/SAMPLE_ENTITIES}}` lines only when
`sample-entities` is approved. Remove the marker lines in either case.
The sample routes file belongs to the same opt-in. Render links and routes only
for the approved entity names. Order and Customer illustrate a two-entity
request. Seed records require separate `seed-data` approval.

## Table of contents
- [package.json](#packagejson)
- [app.routes.ts](#approutests)
- [main.ts](#maints) — root providers
- [permission.configuration.ts (starter default)](#permissionconfigurationts-starter-default)
- [layout.configuration.ts](#layoutconfigurationts) — sidebar branding, wires `/logo.png`
- [Shell menu](#shell-menu)
- [sample/routes.ts](#sampleroutests)

> Brand asset: copy [`../assets/logo.png`](../../../../../_refs/angular/assets/logo.png) verbatim to `<project>/public/logo.png`. The layout template below references it as `sidebar.logoUrl: '/logo.png'`.

---

## package.json

For new projects use the [portal renderer](../../../../../_refs/angular/generator/init-portal.mjs) and the adjacent `portal/*.tpl` files. These own the current public Core shell. Keep existing manifests and locks unchanged. Select matching framework, CLI, builder and compiler versions. Verify TypeScript and RxJS against the compiler and Core UI peer ranges. Define build targets and scripts for the environments this project actually uses. Check the resulting dependency graph and run a production build.

## app.routes.ts

The routes below fit the pinned starter guard, which admits a neutral grouping route. Check the installed guard before reusing that shape. Some versions deny every guarded child without an explicit permission. In that case, use the installed public-route marker (for example `SD_PERMISSION_PUBLIC`) only for an intentionally accessible shell, home or grouping route, or place the guard at the protected action boundary. Keep every business leaf protected by its actual grant. Test home with zero grants, a denied list deep link, and an independently granted edit deep link.

```typescript
import { Routes } from '@angular/router';
import { SdAuthGuard, SdPermissionGuard, SdPortalGuard } from '<CORE_UI_PACKAGE_NAME>/modules';

import { MainComponent } from './components/main/main.component';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'layout/home',
    pathMatch: 'full',
  },
  {
    path: '',
    component: MainComponent,
    canActivate: [SdAuthGuard, SdPermissionGuard],
    canActivateChild: [SdPermissionGuard],
    children: [
      {
        path: '',
        canActivate: [SdPortalGuard],
        children: [
          {
            // Layout shell (sidebar, breadcrumb, not-found, etc.) ships inside
            // <CORE_UI_PACKAGE_NAME>/modules/layout — lazy-loaded so the bundle
            // only pulls it when needed.
            path: 'layout',
            loadChildren: () => import('<CORE_UI_PACKAGE_NAME>/modules/layout').then(m => m.SdLayoutModule),
          },
          // {{#SAMPLE_ENTITIES}}
          {
            // Sample lib — providers are wired at root via SampleModule.useValue(...)
            // in main.ts, so the route itself carries no providers array.
            path: 'sample',
            loadChildren: () => import('../libs/sample/routes').then(m => m.sampleRoutes),
          },
          // {{/SAMPLE_ENTITIES}}
        ],
      },
    ],
  },
  {
    path: '**',
    redirectTo: 'layout/not-found',
    pathMatch: 'full',
  },
];
```

## main.ts

The executable starter waits for the installed I18nService.initialize() in provideAppInitializer before rendering Core tables. For a protected host, register the router, authentication, layout, permission source and Core API client at the owning app root. In the pinned starter example below, SdApiModule provides the HTTP client with its DI interceptors. Inspect the installed module and the host bootstrap to determine who supplies the client. Compose any project-specific authentication interceptors in the same chain. A separate default client can replace that chain. Register each multi-provider once, including those contributed by a root-imported feature module.

```typescript
import { importProvidersFrom } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { SD_CORE_CONFIGURATION } from '<CORE_UI_PACKAGE_NAME>/configurations';
import { SD_AUTH_CONFIGURATION, SD_LAYOUT_CONFIGURATION, SD_PERMISSION_CONFIGURATION } from '<CORE_UI_PACKAGE_NAME>/modules';
import { SdApiModule } from '<CORE_UI_PACKAGE_NAME>/services';
import { AppComponent } from './app/app.component';
import { routes } from './app/app.routes';
import { AuthConfiguration, LayoutConfiguration, PermissionConfiguration } from './app/configurations';
// {{#SAMPLE_ENTITIES}}
import { SampleModule } from '@sample';
import { environment } from './environments/environment';
// {{/SAMPLE_ENTITIES}}

bootstrapApplication(AppComponent, {
  providers: [
    provideRouter(routes),
    importProvidersFrom(
      SdApiModule,
      // {{#SAMPLE_ENTITIES}}
      SampleModule.useValue({ host: environment.sampleBackendUrl }),
      // {{/SAMPLE_ENTITIES}}
    ),
    { provide: SD_CORE_CONFIGURATION, useValue: { licenseKey: '<your-license-key>' } },
    { provide: SD_AUTH_CONFIGURATION, useClass: AuthConfiguration },
    { provide: SD_LAYOUT_CONFIGURATION, useClass: LayoutConfiguration },
    { provide: SD_PERMISSION_CONFIGURATION, useClass: PermissionConfiguration, multi: true },
  ],
}).catch(err => console.error(err));
```

## Host-owned HTTP client

Some Core UI versions register the API interceptor but expect the host to provide the HTTP client. In that profile the host includes `provideHttpClient(withInterceptorsFromDi())` once in its root providers. If it already owns a client, extend that registration to include the required interceptor chain. Check that a real feature request reaches both the backend and the expected interceptor once.

## permission.configuration.ts (starter default)

```typescript
import { Injectable } from '@angular/core';
import { ISdPermissionConfiguration } from '<CORE_UI_PACKAGE_NAME>/modules';

@Injectable()
export class PermissionConfiguration implements ISdPermissionConfiguration {
  // The layout home needs no business grant. Protected routes require grants
  // returned for the signed-in user once the permission backend is connected.
  disabled = false;

  loadPermissions = async () => [];
}
```

## layout.configuration.ts

Configure sidebar branding and user actions through the installed layout configuration. The baseline serves the supplied brand asset at `/logo.png`. Resolve the asset against the deployment base if the shell is mounted elsewhere.

```typescript
import { Injectable, inject } from '@angular/core';
import { ISdLayoutConfiguration, SdAuthService } from '<CORE_UI_PACKAGE_NAME>/modules';

@Injectable()
export class LayoutConfiguration implements ISdLayoutConfiguration {
  private readonly auth = inject(SdAuthService);
  sidebar = { version: 1 as const, logoUrl: '/logo.png', defaultTitle: 'Portal' };
  userInfo = () => ({ username: this.auth.getAuthInfo?.()?.username });
  signout = () => this.auth.signout();
  changePassword = () => this.auth.changePassword();
}
```

## Shell menu

Supply the approved menu to the host's layout. For a Core UI component exposing `menus`, the shell binds `<sd-layout [menus]="menus">` and owns the menu collection. Use the real host mount and permission key for each link. The same grants must protect direct navigation. A shell-only starter has no sample menus.

```typescript
import type { SdLayoutMenu } from '<CORE_UI_PACKAGE_NAME>/modules/layout';

export const menus: SdLayoutMenu[] = [
  // {{#SAMPLE_ENTITIES}}
  { path: '/sample/order', title: 'Order', permission: 'SAMPLE_ORDER_LIST' },
  { path: '/sample/customer', title: 'Customer', permission: 'SAMPLE_CUSTOMER_LIST' },
  // {{/SAMPLE_ENTITIES}}
];
```

## sample/routes.ts

Render this file for approved sample entities only. Match the host's permission domain. These list-only samples use the host's default permission source. For a separate keyed domain, register its configuration once at the root and use its key on both menu and protected action. When actions have independent permissions, keep their common mount neutral and put the matching grant on each action route. The remote owns its action permissions and guarded ID reads. The host owns the mount and global error fallback.

```typescript
import { Routes } from '@angular/router';

export const sampleRoutes: Routes = [
  {
    path: '',
    redirectTo: 'order',
    pathMatch: 'full',
  },
  {
    path: 'order',
    children: [
      {
        path: '',
        pathMatch: 'full',
        data: { permission: 'SAMPLE_ORDER_LIST' },
        loadComponent: () => import('./features/order/pages/list/list.component').then(m => m.ListComponent),
      },
    ],
  },
  {
    path: 'customer',
    children: [
      {
        path: '',
        pathMatch: 'full',
        data: { permission: 'SAMPLE_CUSTOMER_LIST' },
        loadComponent: () => import('./features/customer/pages/list/list.component').then(m => m.ListComponent),
      },
    ],
  },
];
```
