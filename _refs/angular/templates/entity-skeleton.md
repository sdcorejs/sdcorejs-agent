# Entity Skeleton Templates — init-entity (sdcorejs-angular)

<!-- executable-reference-default: partial-example -->

Use this common contract with the approved layout selected by
[init-entity](../write-code/init-entity.md). It covers preconditions, model,
service, permissions, selects, tests, public exports and the layout decision.
Load the selected template only when generating that part of the feature.

## Contents

- [Preconditions](#preconditions)
- [Permission routes](#permission-routes)
- [Layout selection](#detail-ui-pattern-selection)
- [Model](model.md) and [service](service.md)

| Approved surface | Template |
|---|---|
| List navigating to detail routes | [Routed list](./entity-routed-list.md) |
| CRUD in a drawer on the list's single route | [Embedded drawer and routes](./entity-drawer.md) |
| Routed detail screen using UnifiedCompact or AdaptiveSplitDetail | [Full-page detail](./entity-full-page.md) |

### Preconditions
```text
Required before applying this skill:
- module name is known
- module exists, or the agent has already created it
- entity name is known
- minimum display fields are known: code, name, status or equivalent
- `_refs/angular/write-code/reuse-existing-entities.md` preflight is complete for the primary entity and every related entity
- reuse/extend/create-new decisions are recorded for related models/services before writing DTOs or service calls
- `_refs/shared/frontend-architecture.md` is complete for non-trivial UI work
- detected project conventions, component tree, responsibilities, state owners,
  provider scope, registration, public/private exports, and architecture tests
  are approved before selecting templates
- default test coverage = `standard` (write specs RED-first, no question; override to minimal/full only on explicit request)

If permission is key-based:
- permissionKey is known (or explicitly use default key = undefined)
```

### Permission routes

Follow [routes](routes.md) for permission metadata, the detail/update guard and the pre-activation DTO handoff.

### Permission Directive Template
```html
<!-- Keyed permission -->
<button
  *sdPermission="'[MODULE]_[ENTITY]_CREATE'; sdPermissionKey: '[module]'"
  mat-flat-button
  color="primary"
>
  <localized create label>
</button>

<!-- Default key (undefined) -->
<button *sdPermission="'[MODULE]_[ENTITY]_EXPORT'" mat-stroked-button>
  <localized export label>
</button>
```

### Test Coverage Selection
```text
Default to `standard` coverage and RED-first generation unless the user already
asked for another level. If an explicit override is needed, ask with
`_refs/shared/user-choice-prompt.md`:

```text
Test coverage override?

1. Minimal (minimal) - only `should create` test; fastest for demos/prototypes.
2. Standard (standard) - permission route tests plus data visibility/sort tests. [Recommended]
3. Full (full) - all unit/integration tests for state, save flow, and edge cases.

Reply with `1`, `2`, or `3`.
```

Based on the chosen or default level, generate spec templates from Section 5 accordingly.
```

### Detail UI Mode Selection
```text
If user does not specify UI mode:
- default `side-drawer` when detail form has around 5-6 common fields
- ensure no vertical scroll in normal desktop viewport for common screens
- switch to `page` when workflow includes:
  - multiple business sections
  - approval actions and timeline
  - heavy file areas and large child table

### Workflow Extension Points
```text
If entity includes workflow (submit/approve/reject):
- detail: render state-based action buttons in headerRight
- list: add selector bulk actions only if business asks for mass operation
- service: expose transition methods (submit, approve, reject, bulkSubmit...)
```
```

### Detail UI Pattern Selection
```text
Choose ONE based on entity complexity:

1. Side-drawer  (<=6 fields, simple form)
   - All CRUD embedded in list page via <sd-side-drawer>
   - No sub-routes (create/detail/update); only one list route
   - Use viewChild.required<SdSideDrawer>('drawer') to open/close
   - Template reference: _refs/angular/templates/entity-drawer.md

2. UnifiedCompact  (full page, same layout for CREATE/UPDATE/DETAIL)
   - Sub-routes: list + create + detail/:id + update/:id
   - Same component handles all 3 states via [viewed]="state === 'DETAIL'"
   - Template reference: _refs/angular/templates/entity-full-page.md UnifiedCompact variant

3. AdaptiveSplitDetail  (full page, DETAIL differs from CREATE/UPDATE)
   - Sub-routes: list + create + detail/:id + update/:id
   - DETAIL renders sd-section + sd-section-item (read-only label-value pairs)
   - CREATE/UPDATE renders editable sd-input / sd-select / sd-textarea
   - Import SdSectionItem from `<CORE_UI_PACKAGE_NAME>/components/section`
   - Template reference: _refs/angular/templates/entity-full-page.md AdaptiveSplitDetail variant
```

### components/[entity]-select/[entity]-select.component.ts

This template is conditional. Use it only after the reuse decision proves that
no compatible Core UI/project selector exists, the domain contract is stable,
and the component has a real consumer in this change. If it wraps the conditional
module `base-select`, that base abstraction must also pass the gate in
[`init-module.md`](../write-code/init-module.md). A one-screen selector may use a
feature-local component instead; a simple relation may need no wrapper.

**Scaffold rule for `url`:**
- Default scaffold uses `url="[entity]"` — agent should NOT hardcode `v1/` or any version prefix.
- When generating for a real project, read the actual API convention from the existing module's service files (e.g. `BaseService.register('v1/booking')` in `portal-agency`) and substitute the matching prefix.
- The skill's job is to produce the wrapper; the URL prefix is project-specific.

```typescript
import { CommonModule } from '@angular/common';
import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  model,
  output,
} from '@angular/core';
import { FormGroup } from '@angular/forms';
import { BaseSelectComponent } from '@[module]/components';
import { [Entity]DTO } from '@[module]/services';
import { SdFilter } from '<CORE_UI_PACKAGE_NAME>/utilities';

/**
 * Reusable [Entity] dropdown.
 *
 * Usage from any form in any module:
 *   <[entity]-select
 *     [(model)]="form.value.[entity]Id"
 *     [form]="form"
 *     [filters]="[{ field: 'someField', operator: 'EQUAL', data: someValue }]"
 *   />
 *
 * Built-in business filters (e.g. `status = ACTIVE`) are added via
 * `combinedFilters` so callers don't have to remember them every time.
 */
@Component({
  selector: '[entity]-select',
  imports: [CommonModule, BaseSelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: true,
  template: `
    <base-select
      url="[entity]"
      [mode]="mode()"
      [label]="label()"
      [model]="valueModel()"
      (modelChange)="onModelChange($event)"
      (sdSelection)="onSelection($event)"
      [autoId]="autoId()"
      [form]="form()"
      [name]="name() || autoId()"
      [valueField]="valueField()"
      [displayField]="displayField()"
      [disabled]="disabled()"
      [viewed]="viewed()"
      [required]="required()"
      [multiple]="multiple()"
      [hideInlineError]="hideInlineError()"
      [filters]="combinedFilters()">
    </base-select>
  `,
})
export class [Entity]SelectComponent {
  // ──────────────────────────────────────────────────────────────────
  // 1. INPUTS
  // ──────────────────────────────────────────────────────────────────
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  form = input<FormGroup<any>>();
  label = input<string>('[Entity Display Label]');   // VI label by default
  mode = input<'search' | 'all'>('all');             // 'all' is fine for small lookup tables; switch to 'search' for big ones
  name = input<string>('');
  autoId = input<string>('[entity]-select');

  // Caller can override defaults if the entity uses different fields.
  valueField = input<string>('id');
  displayField = input<string>('name');              // adjust to whatever this entity uses as the human-readable label

  // booleanAttribute lets the bare HTML attribute form work (`required` ⇒ true).
  disabled = input(false, { transform: booleanAttribute });
  viewed = input(false, { transform: booleanAttribute });
  multiple = input(false, { transform: booleanAttribute });
  required = input(false, { transform: booleanAttribute });
  hideInlineError = input(false, { transform: booleanAttribute });

  /** Extra filters from the caller — merged with the entity-specific defaults below. */
  filters = input<SdFilter[]>([]);

  // ──────────────────────────────────────────────────────────────────
  // 2. MODEL & OUTPUTS
  // ──────────────────────────────────────────────────────────────────
  valueModel = model<string | string[] | null | undefined>(undefined, { alias: 'model' });
  sdChange = output<string | string[] | null | undefined>();
  sdSelection = output<[Entity]DTO[]>();

  // ──────────────────────────────────────────────────────────────────
  // 3. COMPUTED — merge caller filters with entity defaults.
  //
  // Why `computed` and not a plain method:
  // - Methods called from templates re-execute on every change detection
  //   tick. A computed memoises and only re-runs when `filters()` changes.
  // - Array-reference matters for sd-select's cacheChecksum: a new array
  //   each tick would invalidate the cache constantly.
  // ──────────────────────────────────────────────────────────────────
  combinedFilters = computed<SdFilter[]>(() => {
    const customFilters = this.filters() ?? [];
    return [
      ...customFilters,
      // Entity-specific default(s): e.g. only show ACTIVE rows.
      // Adjust or remove if this entity doesn't have a status field.
      { field: 'status', operator: 'EQUAL', data: 'ACTIVE' },
    ];
  });

  // ──────────────────────────────────────────────────────────────────
  // 4. HANDLERS
  // ──────────────────────────────────────────────────────────────────
  onModelChange = (val: string | string[] | null | undefined) => {
    this.valueModel.set(val);
    this.sdChange.emit(val);
  };

  onSelection = (items: [Entity]DTO[]) => {
    this.sdSelection.emit(items);
  };
}
```

### list.component.spec.ts (generated based on test coverage level)
```text
Generation process:

STEP 1: Ask developer
"<localized text>"
- minimal  → generate only "should create" test
- standard → generate full template from Section 5 (6 tests)
- full     → generate Section 5 template + extended edge cases

STEP 2: Generate spec file from template
- If minimal: use only 2 test cases (describe block + "should create")
- If standard or full: use complete template from Section 5 "list.component.spec.ts"
  - Replace [Entity] with actual entity name (e.g., PriceService)
  - Replace [entity] with entity camelCase (e.g., priceService)
  - Replace [module] with module name (e.g., pricing)
- Mock Router, ActivatedRoute, [Entity]Service with Jasmine spies
- Use TestBed.overrideComponent to isolate template from heavy UI library

STEP 3: Ensure spec is runnable
- No placeholder comments
- All mocks configured
- All expects defined
- Can run: npx ng test --watch=false --include="...spec.ts"
```

### detail.component.spec.ts (generated based on test coverage level)

Use [the page and router test contracts](entity-tests.md#detailcomponentspects-standard-coverage). Supply the guard's record via the target component's route data or bound input. Verify read-only facts, authorized actions, valid and invalid submissions, upload ordering when relevant, and replacement of the draft on an ID change. Verify no component entry read. Exercise guard success, rejection and cancellation separately through Angular Router. Run the affected specs using the target project's normal command.

### [entity].routes.spec.ts (Permission Validation)
```text
ALWAYS generate this spec file—it validates permission codes on routes (not UI-dependent).

Generation instructions:
- Use template from Section 5 "[module]-[entity].routes.spec.ts"
- Replace [Entity] and [entity] with actual names
- Test must verify:
  1. Every route has a data.permission property
  2. All permission codes follow the project's chosen convention (Module → Entity → Action order, single consistent shape)
  3. No route is left without permission guard

Example route spec test (uses scaffold default convention; substitute `_C_` etc. when the project uses a different shape):
- Route '' (list) → permission 'PRICING_PRICE_LIST'
- Route 'create' → permission 'PRICING_PRICE_CREATE'
- Route 'detail/:id' → permission 'PRICING_PRICE_DETAIL'
- Route 'update/:id' → permission 'PRICING_PRICE_UPDATE'

Run via: npx ng test --watch=false --include="**/[entity].routes.spec.ts"
```

### index.ts (Intentional Public API)

Route pages and feature-local child components are private implementation
details. Export only symbols with verified consumers outside the feature. Avoid
broad `export *` entries that hide accidental public surface or cycles.

```typescript
export * from './[entity].routes';
// Add named model/service exports only when an external consumer is verified:
// export type { [Entity]DTO, [Entity]SaveReq } from './services/[entity].model';
// export { [Entity]Service } from './services/[entity].service';

// Do not export ListComponent, DetailComponent, or feature-local children.
```
