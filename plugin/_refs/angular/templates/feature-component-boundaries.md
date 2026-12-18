# Angular Feature Component Boundary Templates

Illustrative responsibility boundaries used by `list.md`, `detail.md`, and
`init-entity.md` after `_refs/shared/frontend-architecture.md` is complete.
These are composable examples, not a fixed file tree. Materialize only the units
present in the approved component tree and adapt names, paths, Core UI imports,
forms, state APIs, and tests to the detected project convention.

## Contents

- [Selection Gate](#selection-gate)
- [List Route/Page and Child Contracts](#list-routepage-and-child-contracts)
- [Detail Route/Page and Form Section Contracts](#detail-routepage-and-form-section-contracts)
- [Optional Facade, Form Builder, and Mapper](#optional-facade-form-builder-and-mapper)
- [Declarations, Providers, and Public API](#declarations-providers-and-public-api)
- [Architecture Contract Tests](#architecture-contract-tests)

## Selection Gate

Before extracting a component, record its responsibility in the Frontend architecture plan:

| Candidate | Create when | Do not create when |
|---|---|---|
| Route/page container | The screen is routed | The unit is a non-routed embedded region |
| Feature-local child | Cohesive responsibility, state/lifecycle, contract, accessibility behavior, or test boundary | One-element/pass-through wrapper or line-count-only split |
| Shared component | Stable domain-agnostic or cross-feature consumers exist | Only one feature owns the domain contract |
| Feature facade/store | Multiple services/workflows or child-shared persistent state require coordination | Simple CRUD can call one API service from the page |
| Form builder | Complex typed form creation/validation is reused or independently tested | A small one-section form is clearer inline |
| Mapper | Raw API/domain/view shapes differ materially | The service already returns the exact stable view contract |

The route/page owns route/query parameters, navigation, orchestration, and
screen composition. Child components do not call raw APIs or the router unless
the detected architecture explicitly assigns that responsibility. State has one
owner.

## List Route/Page and Child Contracts

Use this composition shape only when the approved plan includes the matching
regions. A simple one-table page may keep all rendering in the route component.

```text
<[Entity]ListPage>
  <[Entity]Summary />       # optional feature-local
  <[Entity]Filters />       # optional feature-local
  <[Entity]Table />         # optional feature-local
  <[Entity]BulkActions />   # optional feature-local
</[Entity]ListPage>
```

### Route/page orchestration shell

The list page owns the active query and collection request, or delegates both to the existing facade. A filter change, paging action or confirmed save refreshes the same query through that owner. Ignore obsolete responses. Match the service return type when coordinating cancellation, busy state and errors.

The table emits a typed row action and a stable ID. Translate that intent using the owning feature's published commands and route parameter, relative to its mount when appropriate. For example a project might register `:invoiceId/edit` under `billing/invoices`. The word “update” in a table action tells the parent which link to build. The registered route defines the actual segments. See [routes](routes.md) and [service](service.md).

### Feature-local filter contract

```typescript
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

export interface [Entity]FilterVM {
  readonly keyword?: string;
  readonly status?: string;
}

@Component({
  selector: '[entity]-filters',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<section aria-label="<localized filter label>">...</section>`,
})
export class [Entity]FiltersComponent {
  readonly value = input.required<[Entity]FilterVM>();
  readonly valueChange = output<[Entity]FilterVM>();

  onValueChange(value: [Entity]FilterVM): void {
    this.valueChange.emit(value);
  }
}
```

### Feature-local table contract

```typescript
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { [Entity]DTO } from '../../services/[entity].model';

export type [Entity]RowAction =
  | { readonly kind: 'detail'; readonly id: string }
  | { readonly kind: 'update'; readonly id: string };

@Component({
  selector: '[entity]-table',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<sd-table ...></sd-table>`,
})
export class [Entity]TableComponent {
  readonly rows = input.required<readonly [Entity]DTO[]>();
  readonly loading = input(false);
  readonly rowAction = output<[Entity]RowAction>();
}
```

Summary and bulk-action components follow the same rule: accept a stable view
contract, own only local transient interaction state, and emit meaningful events.
Reuse existing Core UI/project components directly when their contracts fit.

## Detail Route/Page and Form Section Contracts

The page owns the overall form/entity state and save workflow. Child form
sections receive typed subgroups; they do not create another source of truth.

```text
<[Entity]DetailPage>
  <[Entity]Header />             # optional
  <[Entity]GeneralForm />        # optional feature-local section
  <[Entity]ShippingForm />       # optional feature-local section
  <[Entity]LineItems />          # optional child collection/editor
  <[Entity]WorkflowPanel />      # optional workflow boundary
</[Entity]DetailPage>
```

### Route/page form owner

On routed detail and update the guard authorizes the action, loads the full record and hands it to the page. A detail page renders read-only values. An update page owns a draft built from the guarded record and enforces field-level write rules. Create initializes its own defaults. A shared container can select these responsibilities from explicit route mode. Extract a form section only when it has a cohesive responsibility.

### Typed form-section child

```typescript
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { FormGroup } from '@angular/forms';

@Component({
  selector: '[entity]-general-form',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<sd-section title="<localized section label>">...</sd-section>`,
})
export class [Entity]GeneralFormComponent {
  readonly form = input.required<FormGroup<[Entity]GeneralControls>>();
}
```

The supplied parent-owned subgroup remains the single source of truth; the child
does not create a duplicate form or entity model.

The child collection may own transient row focus/expansion state, but the parent
form owns submitted rows. An independently persisted collection uses its existing
service and the parent-detail modal/drawer pattern instead of a duplicated
`FormArray`.

## Optional Facade, Form Builder, and Mapper

Materialize only the collaborators approved by the architecture plan.

```typescript
// Route/feature/page scoped when it owns mutable feature state.
@Injectable()
export class [Entity]Facade {
  readonly #api = inject([Entity]Service);
  readonly filters = signal<[Entity]FilterVM>({});
  readonly selection = signal<ReadonlySet<string>>(new Set());
  readonly rows = signal<readonly [Entity]DTO[]>([]);
}

// Pure by default; make injectable only when the project convention or real
// dependencies require it.
export interface [Entity]RowVM {
  readonly id: string;
  readonly displayName: string;
}

export function map[Entity]ToRowVM(dto: [Entity]DTO): [Entity]RowVM {
  return { id: dto.id, displayName: dto.name };
}

export function create[Entity]Form(): FormGroup<[Entity]Controls> {
  return new FormGroup<[Entity]Controls>({ /* approved controls */ });
}
```

Keep raw API mapping in the API/data-access boundary. A facade coordinates
services/state; it does not become a second transport client. A form builder does
not own navigation or save orchestration.

## Declarations, Providers, and Public API

| Symbol | Standalone fallback | NgModule/hybrid adaptation | Public API |
|---|---|---|---|
| Route/page | Lazy route `loadComponent`; imports feature-local children | Follow detected declarations/imports without redeclaring standalone components | Private |
| Feature-local child | Parent `imports` | Detected feature module declaration/import | Private |
| Stateless cross-feature API service | Existing app/root provider convention when justified | Existing module/root provider convention | Export only with external consumers |
| Mutable facade/store | Route/page/feature provider | Closest detected feature provider | Private by default |
| Pure mapper/form builder | Direct local import | Direct local import | Private by default |
| Shared/design-system component | Existing shared import/public API | Existing shared module/public API | Public only through owning boundary |

Never export route pages or feature-local children through a global barrel. Do
not declare a standalone component in an NgModule. Avoid cross-feature deep
imports and `export *` barrels that can introduce cycles.

## Architecture Contract Tests

Generate focused tests for each materialized responsibility, following the
project's existing test style. Tests must contain executable assertions and fail
RED before implementation; comment-only `it()` bodies are not test evidence.

```typescript
import { EnvironmentInjector, createEnvironmentInjector } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';

import { [Entity]DTO } from '../../services/[entity].model';
import { [Entity]Service } from '../../services/[entity].service';
import { [Entity]Facade } from '../../services/[entity].facade';
import { [Entity]FiltersComponent, [Entity]FilterVM } from '../../components/[entity]-filters/[entity]-filters.component';
import { [Entity]GeneralControls, [Entity]GeneralFormComponent } from '../../components/[entity]-general-form/[entity]-general-form.component';
import { [Entity]ListPageComponent } from './list-page.component';

describe('[Entity]ListPageComponent orchestration', () => {
  // This sample project's published detail path is ':invoiceId' under the current mount.
  const route = {} as ActivatedRoute;
  const router = jasmine.createSpyObj<Router>('Router', ['navigate']);
  const service = jasmine.createSpyObj<[Entity]Service>('[Entity]Service', ['search']);

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [[Entity]ListPageComponent],
      providers: [
        { provide: ActivatedRoute, useValue: route },
        { provide: Router, useValue: router },
        { provide: [Entity]Service, useValue: service },
      ],
    }).compileComponents();
    router.navigate.calls.reset();
    service.search.calls.reset();
  });

  it('maps filter changes into one page-owned reload flow', async () => {
    const rows = [{ id: 'id-1' }] as [Entity]DTO[];
    const filters: [Entity]FilterVM = { keyword: 'active' };
    // This fixture's search returns a Promise. For an Observable API, supply its stream.
    service.search.and.resolveTo(rows);
    const component = TestBed.createComponent([Entity]ListPageComponent).componentInstance;

    component.filters.set(filters);
    await component.reload();

    expect(service.search).toHaveBeenCalledOnceWith(filters);
    expect(component.rows()).toEqual(rows);
    expect(component.loading()).toBeFalse();
  });

  it('owns navigation for table row actions', () => {
    const component = TestBed.createComponent([Entity]ListPageComponent).componentInstance;

    component.onRowAction({ kind: 'detail', id: 'id-1' });

    expect(router.navigate).toHaveBeenCalledOnceWith(
      ['id-1'],
      { relativeTo: route },
    );
  });
});

describe('[Entity]FiltersComponent contract', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [[Entity]FiltersComponent],
    }).compileComponents();
  });

  it('emits a typed filter value without calling data access', () => {
    const fixture = TestBed.createComponent([Entity]FiltersComponent);
    const emitted: [Entity]FilterVM[] = [];
    const nextValue: [Entity]FilterVM = { keyword: 'approved' };
    fixture.componentRef.setInput('value', {});
    fixture.componentInstance.valueChange.subscribe(value => emitted.push(value));

    fixture.componentInstance.onValueChange(nextValue);

    expect(emitted).toEqual([nextValue]);
  });
});

describe('[Entity]GeneralFormComponent contract', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [[Entity]GeneralFormComponent],
    }).compileComponents();
  });

  it('edits the supplied subgroup without creating duplicate entity state', () => {
    const fixture = TestBed.createComponent([Entity]GeneralFormComponent);
    const parentOwnedGroup = new FormGroup({
      name: new FormControl('', { nonNullable: true }),
    }) as unknown as FormGroup<[Entity]GeneralControls>;
    fixture.componentRef.setInput('form', parentOwnedGroup);
    fixture.detectChanges();

    expect(fixture.componentInstance.form()).toBe(parentOwnedGroup);
  });
});

describe('[Entity]Facade provider lifecycle', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({});
  });

  it('creates isolated facade and service instances for separate feature injectors', () => {
    const parent = TestBed.inject(EnvironmentInjector);
    const createService = () =>
      jasmine.createSpyObj<[Entity]Service>('[Entity]Service', ['search']);
    const featureProviders = [
      [Entity]Facade,
      { provide: [Entity]Service, useFactory: createService },
    ];
    const firstInjector = createEnvironmentInjector(
      featureProviders,
      parent,
    );
    const secondInjector = createEnvironmentInjector(
      featureProviders,
      parent,
    );

    try {
      const firstFacade = firstInjector.get([Entity]Facade);
      const secondFacade = secondInjector.get([Entity]Facade);
      const firstService = firstInjector.get([Entity]Service);
      const secondService = secondInjector.get([Entity]Service);

      expect(firstFacade).not.toBe(secondFacade);
      expect(firstService).not.toBe(secondService);
    } finally {
      firstInjector.destroy();
      secondInjector.destroy();
    }
  });
});
```

Do not create placeholder specs for components or collaborators that the
architecture plan intentionally did not create. Tests should prove ownership and
boundary behavior, not file count.
