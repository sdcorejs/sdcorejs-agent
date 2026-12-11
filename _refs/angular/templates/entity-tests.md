# Entity Test Templates — init-entity (sdcorejs-angular)

Spec.ts templates for the init-entity reference pack ([`init-entity.md`](../write-code/init-entity.md), loaded on demand by the `sdcorejs-angular` orchestrator), organized by test coverage level. The pack emits the `standard` set by DEFAULT (no question asked, written RED-first); emit `minimal` / `full` only when the user explicitly requested that level.

## Contents
- Test Coverage — default `standard`, no clarify prompt (override only on explicit request)
- `list.component.spec.ts` — standard coverage
- `detail.component.spec.ts` — standard coverage
- page orchestration + feature-local child contract specs — when approved by the component tree
- provider lifecycle spec — when mutable state is route/page/component scoped
- `[module]-[entity].routes.spec.ts` — Permission Validation
- Also see `feature-component-boundaries.md#architecture-contract-tests` for
  page/child/provider boundary tests and `entity-skeleton.md` for inline
  list/detail examples.

---

## 5. Spec Templates (Functional Testing)

### Test Coverage — default `standard`, no question

**Do NOT ask which coverage level before writing specs.** Emit the `standard` set by default (the recommended baseline) and write it RED-first. Switch levels only if the user EXPLICITLY requested one:

> - **minimal**: only `should create` (fastest — prototype/v1; only on explicit request)
> - **standard** (DEFAULT): + permission route tests + data/sort tests + detail save-flow/state — emit this unless told otherwise
> - **full**: + all unit + integration tests for save flow, state transitions, edge cases (only on explicit request)

For every component or collaborator actually extracted by the approved Frontend
architecture plan, add a focused standard-coverage spec for its responsibility:

- route/page orchestration owns navigation, route/query mapping, reload/save, and
  child-event coordination;
- a presentational child accepts typed inputs and emits typed events without
  calling the router or raw data access;
- a child form section edits the parent-owned subgroup without duplicating form
  or entity state;
- a route/page/component-scoped mutable facade/coordinator resets between
  provider instances when that lifecycle matters.

Do not generate placeholder specs for components, facades, or stores the
architecture plan intentionally did not create. Use the literal templates in
[`feature-component-boundaries.md#architecture-contract-tests`](./feature-component-boundaries.md#architecture-contract-tests).

---

### list.component.spec.ts (Standard Coverage)
```typescript
// Arrange-Act-Assert pattern — functional tests for data visibility, filtering, sorting
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';

import { [Entity]Service } from '../../services/[entity].service';
import { ListComponent } from './list.component';

describe('ListComponent ([module]/[entity])', () => {
  let component: ListComponent;
  let fixture: ComponentFixture<ListComponent>;
  let routerSpy: jasmine.SpyObj<Router>;
  let activatedRouteMock: ActivatedRoute;
  let [entity]ServiceMock: Pick<[Entity]Service, 'paging'>;

  beforeEach(async () => {
    routerSpy = jasmine.createSpyObj<Router>('Router', ['navigate'], { url: '/[module]/[entity]/list' });
    [entity]ServiceMock = {
      paging: jasmine.createSpy('paging').and.resolveTo({ items: [], total: 0 }),
    };
    activatedRouteMock = { snapshot: { params: {} } } as ActivatedRoute;

    TestBed.configureTestingModule({
      imports: [ListComponent],
      providers: [
        { provide: Router, useValue: routerSpy },
        { provide: ActivatedRoute, useValue: activatedRouteMock },
        { provide: [Entity]Service, useValue: [entity]ServiceMock },
      ],
    });

    TestBed.overrideComponent(ListComponent, {
      set: { template: '<div>list-test-host</div>' },
    });

    await TestBed.compileComponents();
    fixture = TestBed.createComponent(ListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should initialize tableOption with server-side pagination and external filters', () => {
    const option = component.tableOption();
    expect(option).toBeTruthy();
    expect(option?.type).toBe('server');
    expect(option?.filter?.externalFilters?.length).toBeGreaterThan(0);
  });

  it('should return empty items when required external filter is missing', async () => {
    const option = component.tableOption();
    const result = await option?.items?.({ rawExternalFilter: {} } as any, {} as any);
    expect(result).toEqual({ items: [], total: 0 });
  });

  it('should call paging service when external filter is provided', async () => {
    const option = component.tableOption();
    await option?.items?.({ rawExternalFilter: { filter1: 'value' } } as any, {} as any);
    expect([entity]ServiceMock.paging).toHaveBeenCalled();
  });

  it('should navigate to create page', () => {
    component.onCreate();
    expect(routerSpy.navigate).toHaveBeenCalledWith(['create'], { relativeTo: activatedRouteMock });
  });

  it('should navigate to detail page when row is clicked', () => {
    const option = component.tableOption();
    const codeCol = option?.columns.find(col => col.field === 'code');
    codeCol?.click?.('CODE-001', { id: 'id-1' } as any);
    expect(routerSpy.navigate).toHaveBeenCalledWith(['detail', 'id-1'], { relativeTo: activatedRouteMock });
  });
});
```

### detail.component.spec.ts (Standard Coverage)

Drive the page from the detail DTO prepared by its route. Render new route data for a second ID in the same instance and check that the updated facts or draft belong to that ID. Assert that the page makes zero entry reads. Check read-only facts and permission-aware actions in DETAIL. For CREATE and UPDATE, verify the exact save request, invalid form behavior, upload ordering and post-save navigation through public controls.

Exercise the initial read separately through the real router. Delay the response and assert no target component is instantiated until success. On 403, 404, 500 or 503 assert the configured destination, zero target activations and zero duplicate reads. Cover the app fallback when the feature has no matching error page. See [routes](routes.md).

### [module]-[entity].routes.spec.ts (Permission Validation)
```typescript
import { [Entity]Routes } from './[entity].routes';

describe('[Entity]Routes (permission guards)', () => {
  it('should define permission code for all routes', () => {
    const missingPermission = [Entity]Routes.filter(route => !route.data || !route.data['permission']);
    expect(missingPermission).toEqual([]);
  });

  it('<localized text>', () => {
    // Accepts any of: <MODULE>_<ENTITY>_<ACTION> | <MODULE>_C_<ENTITY>_<ACTION> | <MODULE>_<ENTITY>:<ACTION>
    // Adjust the project's chosen pattern below; the suite verifies all routes use the SAME shape.
    const permissionPattern = /^[A-Z]+(?:_C)?_[A-Z]+[_:][A-Z]+$/;
    const permissions = [Entity]Routes
      .map(route => route.data?.['permission'])
      .filter((x): x is string => typeof x === 'string');
    permissions.forEach(code => {
      expect(code).toMatch(permissionPattern);
    });
  });
});
```
