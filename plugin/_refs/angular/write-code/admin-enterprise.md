# Enterprise administration screens

First read the [shared administration contract](admin-screens.md). Require the
specific tenant or department permission and confirmation before deletion.
Keep the tenant boundary enforced on the server for every request.

> **[enterprise]** — Everything in this section applies ONLY when `profile = enterprise`. The simple
> profile screens are untouched. Enterprise adds Tenant + Department management screens, and extends
> the Account + Role create/edit drawers with tenant + department selectors.

---

### BE contract — enterprise additions

| DTO | Fields |
|---|---|
| `TenantDTO` | `id`, `code`, `name`, `realm`, `clientId` (`clientSecret` write-only — never returned) |
| `DepartmentDTO` | `id`, `tenantCode`, `code`, `name`, `parentCode` (nullable) |

| Method | Path | Purpose |
|---|---|---|
| `GET/POST/PUT` | `/api/admin/tenant` | Tenant list and editing |
| `DELETE` | `/api/admin/tenant/:id` | Delete tenant |
| `GET/POST/PUT` | `/api/admin/department` | Department list and editing |
| `DELETE` | `/api/admin/department/:id` | Delete department |

Permission codes (enterprise):

| Resource | Codes |
|---|---|
| Tenant | `admin_tenant:view`, `admin_tenant:create`, `admin_tenant:update`, `admin_tenant:delete` |
| Department | `admin_department:view`, `admin_department:create`, `admin_department:update`, `admin_department:delete` |

---

### Screen 4 — Tenant Management (`features/tenant/`) [enterprise]

#### Files

```
src/libs/admin/features/tenant/
  tenant.list.component.ts
  tenant.list.component.html
  pages/detail/
    detail.component.ts        # create + edit drawer
    detail.component.html
  tenant-api.service.ts
```

#### List: `SdTable<TenantDTO>`

Use the `list.md` server-side paging pattern. Columns:

| Column key | Label | Notes |
|---|---|---|
| `code` | Tenant code | `type: 'text'` |
| `name` | Tenant name | `type: 'text'` |
| `realm` | Keycloak realm | `type: 'text'` |
| `clientId` | Client ID | `type: 'text'` |
| `isActive` | Status | Boolean badge (Active / Locked) |

> `clientSecret` is **never displayed** in any column or detail view — it is write-only.

Row actions (each gated by `SdPermissionDirective`):

| Action | Permission code | Behavior |
|---|---|---|
| Edit | `admin_tenant:update` | Opens edit drawer |
| Delete | `admin_tenant:delete` | Confirm the tenant, use the tenant deletion contract, then reload |

Toolbar: **Create tenant** gated `admin_tenant:create`.
Gate the entire list with `*sdPermission="'admin_tenant:view'"`.

#### Tenant credentials in `detail.component.ts`

Use the [account drawer's form lifecycle](admin-screens.md#account-identity-and-role-changes)
with the tenant API. Keep the tenant identifier, realm and client ID fixed after creation.
Only this form accepts a replacement client secret.

| Control | Label | Notes |
|---|---|---|
| `code` | Tenant code | Required; disabled in UPDATE (immutable) |
| `name` | Tenant name | Required |
| `realm` | Keycloak realm | Required; disabled in UPDATE (realm cannot be renamed) |
| `clientId` | Client ID | Required; disabled in UPDATE |
| `clientSecret` | Client Secret | Required in CREATE; write-only password field in UPDATE (placeholder `<localized text>`); if left blank on UPDATE the BE skips re-encrypting |
| `isActive` | Active | Boolean switch |

> Never pre-fill `clientSecret` on the edit form — the BE never returns this field. Render it as
> `type="password"` and add helper text: "<localized text>" (UPDATE state).

- CREATE: `POST /api/admin/tenant`
- UPDATE: `PUT /api/admin/tenant/:id` (omit `clientSecret` from payload when blank)

#### `tenant-api.service.ts`

```typescript
@Injectable({ providedIn: 'root' })
export class TenantApiService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/admin/tenant';

  private recordUrl(id: string): string {
    return this.base + '/' + encodeURIComponent(id);
  }

  paging(req: PagingRequest): Observable<PagingResponse<TenantDTO>> {
    return this.http.get<PagingResponse<TenantDTO>>(this.base, { params: req as any });
  }
  detail(id: string): Observable<TenantDTO> {
    return this.http.get<TenantDTO>(this.recordUrl(id));
  }
  create(payload: TenantSaveReq): Observable<TenantDTO> {
    return this.http.post<TenantDTO>(this.base, payload);
  }
  update(id: string, payload: Partial<TenantSaveReq>): Observable<TenantDTO> {
    return this.http.put<TenantDTO>(this.recordUrl(id), payload);
  }
  delete(id: string): Observable<void> {
    return this.http.delete<void>(this.recordUrl(id));
  }
}
```

---

### Screen 5 — Department Management (`features/department/`) [enterprise]

#### Files

```
src/libs/admin/features/department/
  department.tree.component.ts
  department.tree.component.html
  pages/detail/
    detail.component.ts        # create + edit drawer
    detail.component.html
  department-api.service.ts
```

#### Tree view: parent/child on `parentCode`

Use a tree layout (Angular CDK `<cdk-tree>` or the Core UI `SdTree` component if available).
Each node displays `code` + `name`. Root nodes have `parentCode === null`.

> If `SdTree` is not in the Core UI catalog, fall back to a flat `SdTable` with an indented
> `name` column that prefixes child rows with `<localized text>`. Mark the fallback with a
> `// CUSTOM_UI: flat SdTable until SdTree is available` comment and list it in the
> generation summary; do not add an alert or a TODO tag.

Tree-building logic sketch:

```typescript
readonly allDepts = signal<DepartmentDTO[]>([]);
readonly roots = computed(() => this.allDepts().filter(d => !d.parentCode));
readonly childrenByParent = computed(() => {
  const groups = new Map<string, DepartmentDTO[]>();
  for (const dept of this.allDepts()) {
    if (!dept.parentCode) continue;
    groups.set(dept.parentCode, [...(groups.get(dept.parentCode) ?? []), dept]);
  }
  return groups;
});
```

Load via `<localized text>` — add a **tenant selector** at the top
of the page (dropdown loaded from `GET /api/admin/tenant`) to filter by tenant.

Row / node actions:

| Action | Permission code | Behavior |
|---|---|---|
| Add child | `admin_department:create` | Opens create drawer pre-filled `parentCode` |
| Edit | `admin_department:update` | Opens edit drawer |
| Delete | `admin_department:delete` | Confirm the department and use the department deletion contract |

Toolbar: **Create root department** gated `admin_department:create`.
Gate the entire screen with `*sdPermission="'admin_department:view'"`.

#### Department hierarchy in `detail.component.ts`

Apply the [shared drawer lifecycle](admin-screens.md#account-identity-and-role-changes)
to department fields. Keep parent choices within the selected tenant. Changing the
tenant in CREATE invalidates a pending parent lookup and clears its selection.

| Control | Label | Notes |
|---|---|---|
| `tenantCode` | Tenant | Required; select loaded from `GET /api/admin/tenant`; disabled in UPDATE |
| `code` | Department code | Required; disabled in UPDATE |
| `name` | Department name | Required |
| `parentCode` | Parent department | Optional; select filtered to same `tenantCode`; null = root |

- CREATE: `POST /api/admin/department`
- UPDATE: `PUT /api/admin/department/:id`

#### `department-api.service.ts`

```typescript
@Injectable({ providedIn: 'root' })
export class DepartmentApiService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/admin/department';

  private recordUrl(id: string): string {
    return this.base + '/' + encodeURIComponent(id);
  }

  paging(req: PagingRequest): Observable<PagingResponse<DepartmentDTO>> {
    return this.http.get<PagingResponse<DepartmentDTO>>(this.base, { params: req as any });
  }
  detail(id: string): Observable<DepartmentDTO> {
    return this.http.get<DepartmentDTO>(this.recordUrl(id));
  }
  create(payload: DepartmentSaveReq): Observable<DepartmentDTO> {
    return this.http.post<DepartmentDTO>(this.base, payload);
  }
  update(id: string, payload: Partial<DepartmentSaveReq>): Observable<DepartmentDTO> {
    return this.http.put<DepartmentDTO>(this.recordUrl(id), payload);
  }
  delete(id: string): Observable<void> {
    return this.http.delete<void>(this.recordUrl(id));
  }
}
```

---

### Enterprise extensions to Account + Role drawers [enterprise]

**[enterprise]** adds **tenant** and **department** selectors to both the Account
(`features/account/pages/detail/`) and Role (`features/role/pages/detail/`) create/edit drawers.
These controls are bound to the `@Scoped` fields added to `user` and `role` in the BE.

#### Account create/edit drawer — additional controls

Use this handler for user changes. Hydrate an existing record separately and
validate the selected department against the current tenant before saving.
These example requests load only the first page. Supply server-side search
or further navigation whenever a selector can have more results.

```typescript
// detail.component.ts — [enterprise] additions to the reactive form
// Load tenant list once on init; department list is filtered reactively on tenantCode change.
readonly tenants = signal<TenantDTO[]>([]);
readonly departments = signal<DepartmentDTO[]>([]);

ngOnInit(): void {
  // existing init logic ...
  // Keep the lifecycle hook synchronous; the loader handles its own rejection.
  this.loadTenants().catch(() => this.notify.error('<localized text>'));
}

private async loadTenants(): Promise<void> {
  const [tenantList] = await Promise.all([
    firstValueFrom(this.tenantApi.paging({ page: 1, size: 200 })),
    // existing calls ...
  ]);
  this.tenants.set(tenantList.data);
}

private departmentRequest = 0;

async onTenantChange(tenantCode: string | null): Promise<void> {
  const request = ++this.departmentRequest;
  this.form.patchValue({ departmentCode: null });
  this.departments.set([]);
  if (!tenantCode) return;
  try {
    const res = await firstValueFrom(this.deptApi.paging({ tenantCode, page: 1, size: 500 }));
    if (request === this.departmentRequest) this.departments.set(res.data);
  } catch {
    if (request === this.departmentRequest) this.notify.error('<localized text>');
  }
}
```

| Control | Label | Notes |
|---|---|---|
| `tenantCode` | Tenant | Optional select (null = global); options from `GET /api/admin/tenant` |
| `departmentCode` | Department | Optional select; options filtered by selected `tenantCode` |

#### Role create/edit drawer — additional controls

Same pattern: add `tenantCode` + `departmentCode` selectors. These scope the role to a specific
tenant/department pair. `tenantCode = null` = global role (same as simple profile behaviour).

| Control | Label | Notes |
|---|---|---|
| `tenantCode` | Tenant | Optional select; null = global role |
| `departmentCode` | Department | Optional select; filtered by `tenantCode` |

---

### Routes — enterprise additions

Append to `admin.routes.ts`:

```typescript
// [enterprise] tenant routes
{
  path: 'tenant',
  data: { permission: 'admin_tenant:view', permissionKey: 'admin' },
  loadComponent: () =>
    import('./features/tenant/tenant.list.component').then(m => m.TenantListComponent),
},
{
  path: 'tenant/create',
  data: { mode: 'CREATE', permission: 'admin_tenant:create', permissionKey: 'admin' },
  loadComponent: () =>
    import('./features/tenant/pages/detail/detail.component').then(m => m.DetailComponent),
},
{
  path: 'tenant/update/:id',
  canActivate: [tenantEntryGuard],
  resolve: { record: guardedTenant },
  data: { mode: 'UPDATE', permission: 'admin_tenant:update', permissionKey: 'admin' },
  loadComponent: () =>
    import('./features/tenant/pages/detail/detail.component').then(m => m.DetailComponent),
},
// [enterprise] department routes
{
  path: 'department',
  data: { permission: 'admin_department:view', permissionKey: 'admin' },
  loadComponent: () =>
    import('./features/department/department.tree.component').then(m => m.DepartmentTreeComponent),
},
{
  path: 'department/create',
  data: { mode: 'CREATE', permission: 'admin_department:create', permissionKey: 'admin' },
  loadComponent: () =>
    import('./features/department/pages/detail/detail.component').then(m => m.DetailComponent),
},
{
  path: 'department/update/:id',
  canActivate: [departmentEntryGuard],
  resolve: { record: guardedDepartment },
  data: { mode: 'UPDATE', permission: 'admin_department:update', permissionKey: 'admin' },
  loadComponent: () =>
    import('./features/department/pages/detail/detail.component').then(m => m.DetailComponent),
},
```

---

### Sidebar "<localized text>" — enterprise additions

Append two items to the existing "<localized text>" group (after "<localized text>"):

```typescript
// [enterprise] additions to the sidebar menu group
{
  label: 'Tenant',
  route: '/admin/tenant',
  permission: 'admin_tenant:view',
},
{
  label: '<localized text>',
  route: '/admin/department',
  permission: 'admin_department:view',
},
```

Gate each item with `*sdPermission="'admin_tenant:view'"` / `*sdPermission="'admin_department:view'"`.

---

### Expected additional file tree (enterprise)

```
src/libs/admin/
  features/
    tenant/
      tenant.list.component.ts
      tenant.list.component.html
      tenant-api.service.ts
      pages/
        detail/
          detail.component.ts
          detail.component.html
    department/
      department.tree.component.ts
      department.tree.component.html
      department-api.service.ts
      pages/
        detail/
          detail.component.ts
          detail.component.html
```

---

### Verification checklist (enterprise)

- [ ] `clientSecret` never appears in GET responses or pre-filled form fields — network tab confirms.
- [ ] Tenant selector in Account/Role drawers updates the Department options reactively when changed.
- [ ] Department tree correctly shows root nodes + child nodes; a department with `parentCode` renders indented.
- [ ] Tenant + Department sidebar items are hidden for users lacking `admin_tenant:view` / `admin_department:view`.
- [ ] Navigating to `/admin/tenant` without `admin_tenant:view` redirects (route guard blocks).
- [ ] Creating a role with `tenantCode` set scopes it correctly; global roles (`tenantCode = null`) remain accessible cross-tenant.

---

### Anti-patterns (enterprise)

- Displaying or pre-filling `clientSecret` in any GET or DETAIL view — it is write-only.
- Building the department dropdown without filtering by `tenantCode` — departments from other tenants must never appear in the selector.
- Hard-coding tenant codes in permission checks — always resolve from the live `GET /api/admin/tenant` response.
- Allowing `departmentCode` to be set without first setting `tenantCode` — the combination must always be consistent.
