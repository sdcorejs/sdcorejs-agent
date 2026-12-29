# Admin Screens — Account / Role / Permission (Angular)

Use this pack only for administration or authentication screens in an approved requirement.
Check each requested capability against the [approved profile](#profile-read-first),
including a tenant-only or department-only request.

## Contents

- Purpose / when to use
- Source of truth - Core UI + sibling packs
- Profile (read FIRST)
- BE contract (API + DTOs)
- Angular output structure
- Account, role, and permission screens
- Enterprise extension
- Verification and handoff

## Purpose / when to use

Generate only the approved subset of `src/libs/admin/` screens that pairs with
an approved BE admin contract (`_refs/nestjs/write-code/init-admin.md`). Portal
creation or a domain entity request never implies this pack. Do not generate
admin routes, accounts, roles, permissions, tenants, or departments from this
reference unless each capability is present in approved scope.

## Source of truth — Core UI + sibling packs

Reuse the list + detail patterns from `list.md` (SdTable, server-side paging) and `detail.md`
(create/edit drawer + reactive form). Core UI: `SdTable`, `SdButton`, `SdFormsModule`, `SdConfirmService`,
`SdNotifyService`, and `SdPermissionDirective` (`*sdPermission="'<code>'"`) to hide actions the user can't perform.
All generated admin components must use `changeDetection: ChangeDetectionStrategy.OnPush`, signal/computed state, and precomputed view models for template display/visibility/disabled bindings. Do not call component methods/getters from admin templates except event handlers.

Admin screens that build permission trees, department trees, role matrices, or selectable rows must keep UI-only fields (`checked`, `selected`, `expanded`, `children`, `disabled`, display labels) in component-local ViewModels/computed signals. Do not add those fields to Service DTOs unless the Service mapper explicitly derives and guarantees them.

## Profile (read FIRST)

Read the explicitly approved `profile` and capability list from the caller.
There is no default profile. **simple** may authorize Account + Role + Permission
(read-only); **enterprise** may additionally authorize Tenant + Department.
Emit only capabilities named by both the approved profile/template contract and
the approved requirement.

---

## BE contract (API + DTOs)

| DTO | Fields |
|---|---|
| `UserDTO` | `id`, `username`, `email`, `fullName`, `roleCodes: string[]`, `isActive` |
| `RoleDTO` | `id`, `code`, `name`, `permissions: string[]`, `isActive` |
| `PermissionDTO` | `id`, `code`, `label`, `model`, `action` |

The HTTP methods and paths below describe the generated application's API.
They grant no permission to call a live system. For every destructive action,
require the matching permission, explicit confirmation naming the target,
and server-side authorization. Cancellation sends no request. On denial,
re-read the same record and verify it is unchanged. On success refresh the
affected view. Test these paths only with disposable records in an isolated
fixture approved for that operation.

Base endpoints follow `BaseController` paging/detail + writes:

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/admin/user` | Paged user list |
| `GET` | `/api/admin/user/:id` | User detail |
| `POST` | `/api/admin/user` | Create user |
| `PUT` | `/api/admin/user/:id` | Update user |
| `DELETE` | `/api/admin/user/:id` | Delete user |
| `POST` | `/api/admin/user/:id/reset-password` | Reset password — body `{ password: string }` (custom) |
| `PUT` | `/api/admin/user/:id/enabled` | Toggle enabled (custom) |
| `POST` | `/api/admin/user/:id/roles` | Assign roles (custom) |
| `GET/POST/PUT` | `/api/admin/role` | Role list and editing |
| `DELETE` | `/api/admin/role/:id` | Delete role |
| `GET` | `/api/admin/permission` | Permission registry (read-only) |

Permission codes:

| Resource | Codes |
|---|---|
| User | `admin_user:view`, `admin_user:create`, `admin_user:update`, `admin_user:delete`, `admin_user:reset_password`, `admin_user:assign_roles` |
| Role | `admin_role:view`, `admin_role:create`, `admin_role:update`, `admin_role:delete` |
| Permission | `admin_permission:view` |

---

## Screen 1 — Account Management (`features/account/`)

### Files

```
src/libs/admin/features/account/
  account.list.component.ts
  account.list.component.html
  pages/detail/
    detail.component.ts        # create + edit drawer
    detail.component.html
  account-api.service.ts
```

### List: `SdTable<UserDTO>`

Use the `list.md` server-side paging pattern. Columns:

| Column key | Label | Notes |
|---|---|---|
| `username` | Username | `type: 'text'` |
| `email` | Email | `type: 'text'` |
| `fullName` | Full name | `type: 'text'` |
| `roleCodes` | Roles | Custom cell — join `roleCodes` with `,` |
| `isActive` | Status | Boolean badge (Active / Locked) |

Row actions (each gated by `SdPermissionDirective`):

| Action | Permission code | Behavior |
|---|---|---|
| Reset password | `admin_user:reset_password` | Password-prompt dialog → `POST /api/admin/user/:id/reset-password` body `{ password: string }` |
| Enable / Disable | `admin_user:update` | Toggle without confirm → `PUT /api/admin/user/:id/enabled` → reload row |
| Delete | `admin_user:delete` | Confirm the account, use the user deletion contract, then reload the table |

Toolbar: **Create account** button gated `admin_user:create` opens the create drawer.
Edit icon per row gated `admin_user:update` opens the edit drawer.

### Skeleton — `account.list.component.ts`

```typescript
@SdTabComponent({ name: '<localized text>' })
@Component({ selector: 'app-account-list', ... })
export class AccountListComponent implements OnInit {
  private readonly api = inject(AccountApiService);
  private readonly confirm = inject(SdConfirmService);
  private readonly notify = inject(SdNotifyService);
  private readonly loading = inject(SdLoadingService);

  tableOption!: SdTableOption<UserDTO>;

  ngOnInit() {
    this.tableOption = {
      columns: [
        { key: 'username', title: '<localized text>', type: 'text' },
        { key: 'email',    title: 'Email',          type: 'text' },
        { key: 'fullName', title: '<localized text>',          type: 'text' },
        { key: 'roleCodes', title: '<localized text>',        type: 'custom' }, // template: join roleCodes
        { key: 'isActive', title: '<localized text>',      type: 'custom' }, // template: badge
      ],
      items: async (filter) => this.api.paging(convertTableFilter(filter)),
      // row actions wired via selector.actions + row action column
    };
  }

  async onResetPassword(user: UserDTO) {
    // Prompt for the new password before calling the API.
    // `SdConfirmService.prompt` opens a small dialog with a required input field.
    const password = await this.confirm.prompt({
      title: '<localized text>',
      content: `<localized text>`,
      field: { label: '<localized text>', type: 'password', required: true, minLength: 8 },
    });
    if (!password) return;  // user cancelled or left empty
    await this.loading.run(() => this.api.resetPassword(user.id, password));
    this.notify.success('<localized text>');
  }

  async onToggleEnabled(user: UserDTO) {
    await this.loading.run(() => this.api.setEnabled(user.id, !user.isActive));
    this.notify.success(user.isActive ? '<localized text>' : '<localized text>');
    this.tableOption.reload?.();
  }

  async onDelete(user: UserDTO) {
    const ok = await this.confirm.show({ title: '<localized text>', content: user.username });
    if (!ok) return;
    await this.loading.run(() => this.api.delete(user.id));
    this.notify.success('<localized text>');
    this.tableOption.reload?.();
  }
}
```

Reference `list.md` for table options, bulk-delete `selector.actions`, and audit-column placement.

### Account identity and role changes

Follow the [create](../templates/create.md) and [update](../templates/update.md)
lifecycle in `detail.component.ts`. Initialize the form, call `markAllAsTouched()` on validation,
and use `onBack()` after a confirmed write. Enterprise drawers share these
steps. Each screen owns its controls, permissions and endpoint.

The account list already shows all fields, so the drawer needs no DETAIL state.
Keep the username fixed after creation and handle role-only changes separately.

| Control | Label | Notes |
|---|---|---|
| `username` | Username | Required; disabled in UPDATE (immutable) |
| `email` | Email | Required; `SdValidators.email` |
| `fullName` | Full name | Required |
| `roleCodes` | Roles | Multi-select; options loaded from `GET /api/admin/role` on init |

- CREATE: `POST /api/admin/user` then reload table.
- UPDATE: `PUT /api/admin/user/:id` then reload table. The `roleCodes` update calls `POST /api/admin/user/:id/roles` **instead of** the generic update when only roles changed — or combine into one unified save depending on BE contract.
- No file uploads for this form.

### `account-api.service.ts`

```typescript
@Injectable({ providedIn: 'root' })
export class AccountApiService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/admin/user';

  private recordUrl(id: string): string {
    return this.base + '/' + encodeURIComponent(id);
  }

  paging(req: PagingRequest): Observable<PagingResponse<UserDTO>> {
    return this.http.get<PagingResponse<UserDTO>>(this.base, { params: req as any });
  }

  detail(id: string): Observable<UserDTO> {
    return this.http.get<UserDTO>(this.recordUrl(id));
  }

  create(payload: UserSaveReq): Observable<UserDTO> {
    return this.http.post<UserDTO>(this.base, payload);
  }

  update(id: string, payload: Partial<UserSaveReq>): Observable<UserDTO> {
    return this.http.put<UserDTO>(this.recordUrl(id), payload);
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(this.recordUrl(id));
  }

  // Custom routes
  resetPassword(id: string, password: string): Observable<void> {
    return this.http.post<void>(this.recordUrl(id) + '/reset-password', { password });
  }

  setEnabled(id: string, enabled: boolean): Observable<UserDTO> {
    return this.http.put<UserDTO>(this.recordUrl(id) + '/enabled', { enabled });
  }

  assignRoles(id: string, roleCodes: string[]): Observable<UserDTO> {
    return this.http.post<UserDTO>(this.recordUrl(id) + '/roles', { roleCodes });
  }
}
```

---

## Screen 2 — Role Management (`features/role/`)

### Files

```
src/libs/admin/features/role/
  role.list.component.ts
  role.list.component.html
  pages/detail/
    detail.component.ts        # create + edit with permission-assign grid
    detail.component.html
  role-api.service.ts
```

### List: `SdTable<RoleDTO>`

Use the `list.md` server-side paging pattern. Columns:

| Column key | Label | Notes |
|---|---|---|
| `code` | Role code | `type: 'text'` |
| `name` | Role name | `type: 'text'` |
| `permissions` | Permission count | Custom cell — `permissions.length` |
| `isActive` | Status | Boolean badge |

Row actions: Edit (gated `admin_role:update`), Delete (gated `admin_role:delete`, confirm the role and use the role deletion contract).
Toolbar: **Create role** gated `admin_role:create`.

### Create/Edit drawer — `detail.component.ts` + permission-assign grid

The drawer form contains:

| Control | Label | Notes |
|---|---|---|
| `code` | Role code | Required; disabled in UPDATE |
| `name` | Role name | Required |
| `isActive` | Active | Boolean switch |
| `permissions` | Permissions | Managed by the permission-assign grid below (not a plain `sd-input`) |

**Permission-assign grid** — a checkbox matrix loaded from `GET /api/admin/permission`:

- Rows grouped by `model` (the `<module>_<entity>` prefix of each `PermissionDTO.code`, e.g. `product_item`).
- Columns = the distinct `action` values across all permissions (e.g. `view`, `create`, `update`, `delete`).
- Each cell checkbox corresponds to one `PermissionDTO`. Checking it adds the flat `PermissionDTO.code` to the form's `permissions: string[]`; unchecking removes it.

Grid-building logic sketch:

```typescript
// In detail.component.ts
readonly allPermissions = signal<PermissionDTO[]>([]);
readonly models = computed(() => [...new Set(this.allPermissions().map(p => p.model))].sort());
readonly actions = computed(() => [...new Set(this.allPermissions().map(p => p.action))].sort());

// Set<string> of currently selected permission codes (two-way bound to form control)
readonly selectedCodes = signal<Set<string>>(new Set());
readonly permissionsByModel = computed(() => {
  const index = new Map<string, Map<string, PermissionDTO>>();
  for (const permission of this.allPermissions()) {
    const row = index.get(permission.model) ?? new Map<string, PermissionDTO>();
    row.set(permission.action, permission);
    index.set(permission.model, row);
  }
  return index;
});

readonly permissionGrid = computed(() => {
  const selected = this.selectedCodes();
  const index = this.permissionsByModel();
  return this.models().map(model => ({
    model,
    cells: this.actions().map(action => {
      const permission = index.get(model)?.get(action);
      return {
        action,
        permission,
        checked: permission ? selected.has(permission.code) : false,
      };
    }),
  }));
});

togglePermission(code: string, checked: boolean): void {
  const next = new Set(this.selectedCodes());
  checked ? next.add(code) : next.delete(code);
  this.selectedCodes.set(next);
  this.form.patchValue({ permissions: [...next] });
}

readonly #route = inject(ActivatedRoute);
readonly #destroy = inject(DestroyRef);

ngOnInit(): void {
  this.#route.data.pipe(takeUntilDestroyed(this.#destroy)).subscribe(({ record }) => {
    // The update guard supplied the role. Create starts with no selected grants.
    const codes: string[] = [...(record?.permissions ?? [])];
    this.selectedCodes.set(new Set(codes));
    this.form.patchValue({ permissions: codes });
  });
  this.roleApi.listPermissions().pipe(takeUntilDestroyed(this.#destroy)).subscribe({
    next: permissions => this.allPermissions.set(permissions),
    error: error => this.notify.error(error),
  });
}
```

HTML template sketch for the grid (inline inside the drawer form):

```html
<table class="permission-grid">
  @let _permissionGrid = permissionGrid();
  <thead>
    <tr>
      <th>Module / Entity</th>
      @for (action of actions(); track action) { <th>{{ action }}</th> }
    </tr>
  </thead>
  <tbody>
    @for (row of _permissionGrid; track row.model) {
      <tr>
        <td>{{ row.model }}</td>
        @for (cell of row.cells; track cell.action) {
          <td>
            @if (cell.permission; as perm) {
              <input type="checkbox"
                     [checked]="cell.checked"
                     (change)="togglePermission(perm.code, $any($event.target).checked)"
                     *sdPermission="'admin_role:update'" />
            }
          </td>
        }
      </tr>
    }
  </tbody>
</table>
```

Save: `POST /api/admin/role` (CREATE) or `PUT /api/admin/role/:id` (UPDATE) with `{ code, name, isActive, permissions: [...selectedCodes()] }`.

Permission gating: list view gated `admin_role:view`; create form gated `admin_role:create`; edit form gated `admin_role:update`; delete gated `admin_role:delete`.

---

## Screen 3 — Permission List (read-only) (`features/permission/`)

### Files

```
src/libs/admin/features/permission/
  permission.list.component.ts
  permission.list.component.html
  permission-api.service.ts
```

### Read-only `SdTable<PermissionDTO>`

Columns grouped by `model` (use `groupBy` option if `SdTable` supports it; otherwise add a leading `model` column):

| Column key | Label | Notes |
|---|---|---|
| `model` | Module / Entity | `type: 'text'` |
| `code` | Permission code | `type: 'text'` |
| `label` | Label | `type: 'text'` |
| `action` | Action | `type: 'text'` |

**No create / edit / delete buttons, no row actions.** The toolbar has only a search/filter input (optional).

Gate the entire screen with `*sdPermission="'admin_permission:view'"` at the route level (via `data.permission`) and optionally wrap the table in the directive as a belt-and-suspenders guard.

> **Note:** Permissions are init data — seeded BE-side from the `@HasPermission` decorator codes registered at startup. This screen only displays the registry; do NOT generate a create/edit form for permissions.

---

## Routes and sidebar menu

### Route registration

Use the [routes guide](../templates/routes.md) for each entity entry guard and its staged-record resolver. Each guard checks permission before reading. Register under the `admin` lazy route (add to the portal's app routes, referencing how `init-portal.md` wires feature routes):

```typescript
// src/libs/admin/admin.routes.ts
export const ADMIN_ROUTES: Routes = [
  {
    path: '',
    children: [
      {
        path: 'account',
        data: { permission: 'admin_user:view', permissionKey: 'admin' },
        loadComponent: () =>
          import('./features/account/account.list.component').then(m => m.AccountListComponent),
      },
      {
        path: 'account/create',
        data: { mode: 'CREATE', permission: 'admin_user:create', permissionKey: 'admin' },
        loadComponent: () =>
          import('./features/account/pages/detail/detail.component').then(m => m.DetailComponent),
      },
      {
        path: 'account/update/:id',
        canActivate: [accountEntryGuard],
        resolve: { record: guardedAccount },
        data: { mode: 'UPDATE', permission: 'admin_user:update', permissionKey: 'admin' },
        loadComponent: () =>
          import('./features/account/pages/detail/detail.component').then(m => m.DetailComponent),
      },
      {
        path: 'role',
        data: { permission: 'admin_role:view', permissionKey: 'admin' },
        loadComponent: () =>
          import('./features/role/role.list.component').then(m => m.RoleListComponent),
      },
      {
        path: 'role/create',
        data: { mode: 'CREATE', permission: 'admin_role:create', permissionKey: 'admin' },
        loadComponent: () =>
          import('./features/role/pages/detail/detail.component').then(m => m.DetailComponent),
      },
      {
        path: 'role/update/:id',
        canActivate: [roleEntryGuard],
        resolve: { record: guardedRole },
        data: { mode: 'UPDATE', permission: 'admin_role:update', permissionKey: 'admin' },
        loadComponent: () =>
          import('./features/role/pages/detail/detail.component').then(m => m.DetailComponent),
      },
      {
        path: 'permission',
        data: { permission: 'admin_permission:view', permissionKey: 'admin' },
        loadComponent: () =>
          import('./features/permission/permission.list.component').then(m => m.PermissionListComponent),
      },
    ],
  },
];
```

Register in the app shell (follow `init-portal.md` convention):

```typescript
// app.routes.ts — add alongside other module routes
{
  path: 'admin',
  loadChildren: () => import('./libs/admin/admin.routes').then(m => m.ADMIN_ROUTES),
}
```

### Sidebar menu group "<localized text>"

Add a menu group to the portal's sidebar config (see `init-portal.md` for the menu registration pattern). Each item gated by the matching `:view` permission via `SdPermissionDirective` (or the layout's permission-aware menu config):

```typescript
{
  group: '<localized text>',
  icon: 'shield',         // use project icon set
  items: [
    {
      label: '<localized text>',
      route: '/admin/account',
      permission: 'admin_user:view',    // layout hides item when user lacks this code
    },
    {
      label: '<localized text>',
      route: '/admin/role',
      permission: 'admin_role:view',
    },
    {
      label: '<localized text>',
      route: '/admin/permission',
      permission: 'admin_permission:view',
    },
  ],
}
```

If the portal layout does not support a `permission` field on menu items, wrap each `<sd-menu-item>` with `*sdPermission="'admin_user:view'"` (and so on per item) in the sidebar template.

---

## Expected file tree

```
src/libs/admin/
  admin.routes.ts
  features/
    account/
      account.list.component.ts
      account.list.component.html
      account-api.service.ts
      pages/
        detail/
          detail.component.ts
          detail.component.html
    role/
      role.list.component.ts
      role.list.component.html
      role-api.service.ts
      pages/
        detail/
          detail.component.ts
          detail.component.html
    permission/
      permission.list.component.ts
      permission.list.component.html
      permission-api.service.ts
```

---

## Verification checklist

- [ ] **Build typechecks** — `ng build` (or `tsc --noEmit`) passes with no errors for the `admin` library.
- [ ] **Permission gating** — log in as a user WITHOUT `admin_user:reset_password`; confirm the "<localized text>" row action is hidden. Repeat for each `admin_*` code.
- [ ] **Reset-password calls the custom route** — network tab shows `POST /api/admin/user/:id/reset-password`, NOT the generic update endpoint.
- [ ] **Permission-assign grid** — opening a role's edit drawer shows a checkbox matrix; checking/unchecking cells updates the `permissions` array sent on save.
- [ ] **Permission screen is read-only** — no create/edit/delete controls render, regardless of user role.
- [ ] **Routes protected** — navigating to `/admin/account` without `admin_user:view` redirects (route guard blocks access).
- [ ] **Sidebar items hidden** — menu items under "<localized text>" do not appear for users lacking the corresponding `:view` permission.

---

## Anti-patterns

- Calling `/api/admin/permission` for writes — the permission registry is read-only from the FE.
- Using `formControlName` with Core UI form components — they self-register via `[form]+name`; use `[(model)]` binding instead (see [form sections](form-sections.md)).
- Performing the `reset-password` / `enabled` toggle / `assign-roles` calls via the generic `PUT /api/admin/user/:id` update — use the dedicated custom routes from `AccountApiService`.
- Showing all row actions unconditionally — each action MUST be gated by its matching `*sdPermission` directive.
- Building the permission-assign grid from hard-coded strings — always derive `models` + `actions` from the live `GET /api/admin/permission` response so new permissions added BE-side appear automatically.
- Skipping `data.permission` on any route — the route guard relies on it to block unauthorized navigation.

---

## Enterprise extension (profile: enterprise)

Only for approved enterprise capabilities, read the
[tenant and department extension](admin-enterprise.md). The common permission,
confirmation and denial checks above apply to every enterprise screen.
