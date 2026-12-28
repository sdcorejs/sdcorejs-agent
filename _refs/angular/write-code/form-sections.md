# Form sections and child collections

<!-- executable-reference-default: partial-example -->

Use this reference when [create](../templates/create.md), [update](../templates/update.md) or [detail](../templates/detail.md) needs Core UI discovery, child persistence or validation. The [routes guide](../templates/routes.md) owns pre-activation record access. The page owns its presentation, draft and save orchestration.

## Detail and form decomposition gate

Use the approved `Frontend architecture plan` to decide whether the page remains
cohesive or composes feature-local children.

Extract a form section, line-item editor, child collection, workflow panel,
async-validation region, permission-dependent block, or audit summary when it
has a distinct responsibility, typed input/output contract, independent state or
async lifecycle, accessibility behavior, test need, or change cadence.

The route/page keeps overall `FormGroup`/entity state. A child form section
receives the typed parent subgroup or the project's equivalent and emits
meaningful UI/domain events; it must not create a duplicate form/entity model,
call the raw API, or navigate independently unless current project conventions
explicitly assign that responsibility.

Keep a four-field drawer or one-section form cohesive when it has no child
collection, independent async region, or workflow boundary. Do not create one
component per field, a pass-through wrapper, or a facade/store without actual
coordination/state pressure.

Record API/data service, optional facade/store, form builder, mapper, and
validator responsibilities separately. Choose provider lifecycles explicitly:
shared stateless API services may follow the existing app scope; mutable feature
facades belong at route/feature/page scope; drawer coordinators belong at
component scope; pure form builders/mappers may remain functions.

For an explicitly approved `technical-prototype`, derive only the fields and
validators authorized by the approved prototype assumptions. Keep CREATE,
UPDATE, and DETAIL demoable through a clearly demo-only mock service when that
mock boundary is in scope. Never infer prototype mode from a PO/BA role, vague
input, or a missing backend/design artifact.

## Core UI component selection gate

For a Core UI project, run the discovery step from the main Angular skill before writing markup. For an existing page using a different UI or forms stack, follow the approved stack, installed controls and equivalent local screen. The Core UI bindings and shell slots below apply only to compatible components.

Preserve a compatible project wrapper and its permissions, events and validation.
Follow [project UI reuse](../../shared/ui-reuse.md) before choosing the underlying
primitive. Verify the installed package in the consuming application.

1. `node _refs/angular/core-docs-fetch.mjs --cwd <target-project> --require-installed --exact-version --list`
2. `node _refs/angular/core-docs-fetch.mjs --cwd <target-project> --require-installed --exact-version --print assets/STYLE-GUIDE`
3. Check matching component and service docs for each control, including page slots, permissions, icons and loading states. If remote docs are unavailable, follow the [installed API fallback](input-analysis.md#core-first-implementation-policy) and verify local callers.

Compare project controls and supported Core UI composition before custom markup or CSS. Explain any remaining gap and its replacement risks.

| UI need | Default Core UI choice | Do not generate instead |
|---|---|---|
| Page shell, title, header actions | `SdPageComponent`, `SdTabComponent`, `headerRight` template | Free-form page header divs, hardcoded sticky bars |
| Business section | `SdSection` with utility spacing | Nested card-like wrappers, anonymous bordered panels |
| Text / number / date / boolean / textarea / upload / editor fields | `sd-input`, `sd-input-number`, `sd-date`/`sd-datetime`, `sd-switch`, `sd-textarea`, `sd-upload-file`, `sd-editor` | Native inputs, Material form fields, custom field CSS |
| Select / relation picker | `sd-select` with existing related model/service contracts | Inline relation objects, ad hoc dropdown markup |
| Read-only detail facts | Core UI description-list/detail-list/property-list/read-only-field component when available; otherwise `sd-section` plus STYLE-GUIDE utilities | A tall disabled edit form for simple scalar detail data |
| Primary/secondary/destructive actions | `sd-button` with icon/title/type/color/permission | Raw `<button>` or Material buttons mixed into Core UI screens |
| Multi-row child data with add/remove/edit rows | Core UI table/grid component if available; otherwise the sectioned FormArray row-editor fallback in this ref | Hand-written `<table>`, repeated card stacks, or unmanaged arrays |
| Empty/loading/error affordance | Existing Core UI empty/loading/notify patterns when available | Silent blank areas with no spacing or action |

If the Core UI docs show multiple candidates, choose the component whose API directly models the domain behavior:

- List-like, many rows, sortable/scan-heavy data -> table/grid component.
- Small repeated data set that must be edited inline -> table/grid with cell templates if supported.
- Repeated data set where each row has many fields or mobile density matters -> sectioned FormArray row-editor fallback.
- One-off confirmation or secondary edit flow -> modal/drawer only when the project already uses that Core UI component or the docs prove it exists.

Never "self-draw" a component because the exact syntax is not remembered. Fetch the docs, mirror an existing local usage with `rg`, then generate.

## Detail child collections saved with the parent payload

Treat child arrays in a detail screen as first-class form/UI work, not as a decorative block. This section applies when the entity has embedded line items, order details, variants, attachments with metadata, approval steps, contacts, addresses, price tiers, schedules, or any repeated sub-record that is saved together in the parent create/update payload.

If the child records are independently persisted through their own service/API, route, or permission set, use the parent detail-scoped child CRUD section below instead of this `FormArray` pattern.

### Detection triggers

Use this pattern when any of these are true:

- The request says "table in detail", "many rows", "add row", "remove row", "edit row", "line items", "chi tiet don", "dong con", "nhieu dong", "them/xoa/sua tren dong".
- The schema has an array field (`items`, `details`, `children`, `lines`, `attachments`, `variants`, `prices`, `contacts`, `addresses`, etc.).
- The same child fields repeat more than once in the UI.
- Users need row-level actions, row-level validation, totals, or a row count summary.

### Default UI decision

1. Fetch Core UI docs for the table/grid component and examples.
2. If the Core UI table/grid supports cell templates or projected cell content, render the child collection as an editable table.
3. If the table/grid only supports read-only rows, use it for DETAIL state and use the sectioned `FormArray` row-editor fallback for CREATE/UPDATE.
4. If no Core UI table/grid is available, use the sectioned `FormArray` row-editor fallback, flag the fallback, and keep all layout via utilities.

Do not hand-write an HTML `<table>` unless the Core UI inventory has no table/grid candidate and an existing local screen already uses native tables for the same design system.

### State behavior

- CREATE/UPDATE: rows are editable, add/remove buttons are enabled, field controls bind to each row `FormGroup`.
- DETAIL: rows are read-only; hide add/remove actions and set child controls to viewed/disabled. Keep the same visual density so users can compare detail vs update without layout jump.
- Deleting an unsaved row removes it from the `FormArray`. Deleting a persisted row follows the API contract: either mark `_deleted: true` in payload or call the child delete endpoint, whichever existing services already use.
- Use one validation gate for parent + rows: `form.invalid` -> `form.markAllAsTouched()` -> notify -> stop. Do not save parent data while child rows are invalid.

### Editable table contract

When table/grid cell templates are supported:

- Source of truth is the parent `FormGroup` with a child `FormArray`; do not keep a second mutable array for the same rows.
- Each row maps to one child `FormGroup`.
- Each editable column maps to a Core UI form control (`sd-input`, `sd-input-number`, `sd-select`, `sd-date`/`sd-datetime`, `sd-switch`, etc.) with `[form]="rowGroup"` and `name="<field>"`.
- Row action column uses `sd-button` icon/compact style for remove/restore actions. Gate destructive actions by state and permission when relevant.
- Header action uses `sd-button` ("Them dong", "Them san pham", etc.) in the section/table toolbar, not a floating custom button.
- Show empty state inside the section/table body with a clear add action in CREATE/UPDATE and read-only message in DETAIL.
- Keep row identities stable with `track rowId`/`track $index` only when there is no stable id; prefer `id`, `tempId`, or a generated client key.

### Fallback sectioned row-editor contract

Use this when a Core UI table cannot host controls safely or the row has many fields:

- Wrap the collection in one `sd-section` with a toolbar row: title/count on the left, add action on the right.
- Render each row as a compact utility-grid block, not as nested cards. Use `row row-sm` or `grid-container` with `gap-12`/`gap-16`.
- Keep each row action in a fixed-width trailing area so add/remove buttons do not shift field columns.
- For 5+ rows, avoid tall card stacks. Prefer table/grid if possible; otherwise make each row compact and scan-friendly.
- Surface row-level validation near the row and field-level validation near the field when business rules require messages.

### Save payload

Normalize child rows before save:

- Use `this.form.getRawValue()` so disabled read-only fields required by the API are not accidentally dropped.
- Remove UI-only keys (`tempId`, `_expanded`, `_editing`) before calling `service.create(...)` / `service.update(...)`.
- Preserve existing child ids on UPDATE so the backend can distinguish update vs create.
- Include delete markers only if the backend contract expects them.

### Anti-patterns for child rows

- Repeated plain `div` rows with native `<input>` while the rest of the page uses Core UI forms.
- Maintaining `items: Child[]` and `FormArray` separately without a clear mapper.
- Add/remove mutating a display array but not the submitted form value.
- One large textarea containing JSON/list data instead of row controls.
- Missing toolbar spacing, missing empty state, or action buttons glued to table edges.
- Reusing list-page `SdTable` pagination/filter UX for a small editable child set when inline editing is the actual task.

## Parent detail-scoped child CRUD

Use this pattern when a parent DETAIL screen owns a child collection/tab/table and the child entity has independent persistence, permissions, or lifecycle. Example: `Customer Detail` contains an `Orders` tab, and Orders can be created, edited, viewed, or deleted without saving the Customer payload.

### Detection triggers

Use this pattern when any of these are true:

- A detail page contains a child collection with its own entity/service/API, such as `Customer Detail -> Orders`, `Project Detail -> Tasks`, or `Invoice Detail -> Payments`.
- The child record has its own create/update/detail/delete methods or permission codes.
- The requested child action should not be submitted as part of the parent form payload.
- The child collection appears in a tab, section, table, or empty-state inside the parent detail page.

### State and routing contract

- Child create/edit/view/delete actions are available only when the parent screen is in `DETAIL` and the parent id is loaded.
- Hide child CRUD actions in parent `CREATE`; the parent id does not exist yet.
- Hide child CRUD actions in parent `UPDATE`; the parent form may contain unsaved dirty state.
- Do not navigate to child routes such as `/orders/create`, `/orders/:id/edit`, or `/orders/:id` from a parent detail collection.
- Open child create/edit/view flows in a modal or side-drawer within the current parent DETAIL screen. If the target project has no modal/drawer pattern and Core UI docs cannot provide one, stop and report the UI component gap instead of falling back to child routes.
- Preserve the parent DETAIL route and the active tab/section for the whole child CRUD flow.

### Action placement

- Place the child create action near the child collection: tab header, section toolbar, table toolbar, or empty-state CTA.
- Use existing toolbar/header space when present; do not add an extra standalone action row that repeats the same intent.
- Row-level view/edit/delete actions live in the child table/list action column and remain compact/icon-first when the project pattern supports it.
- Empty state should explain the absence of child records and offer the same create action only in parent `DETAIL`.

### Child form contract

- Pass the current parent id from the loaded parent detail record into the modal/drawer state before opening the child form.
- Prefill and lock the foreign key field, such as `customerId`, `projectId`, or `invoiceId`; do not ask the user to select the same parent again.
- Remove the parent selector from the child form unless the existing business flow explicitly supports re-parenting and the request approved it.
- Keep child form state isolated from the parent `FormGroup`; do not mark the parent form dirty for child modal/drawer edits.
- Use child-entity services and models; reuse existing child model/service contracts before creating new ones.

### Permission and success behavior

- Gate each child action with child-entity permissions, not parent permissions. Example: creating an Order inside Customer Detail uses `ORDER_CREATE`, not `CUSTOMER_UPDATE`.
- On child create/update/delete success: close the modal/drawer, refresh the child collection by parent id, keep the current parent DETAIL route, and restore the same active tab/section.
- Show success/error notifications for the child operation; do not show parent save notifications for child CRUD.
- Delete should follow the target project's confirmation pattern before calling the child delete endpoint.

### FormArray boundary

- Use inline `FormArray` in parent `CREATE`/`UPDATE` only when the child rows are saved in the same parent payload.
- Do not use `FormArray` for independently persisted child CRUD. Wait until the parent exists, then operate on the child collection from parent `DETAIL`.

## Form refinement

### Validation strategy (per-screen default)

Start lightweight, tighten later:

For a Core UI form whose controls self-register, the usual progression is:

1. **First pass:** `new FormGroup({})` + template attributes (`required`, `maxlength`, `min`, `max`). Validate at save boundary via `form.invalid` + `form.markAllAsTouched()`.
2. **Second pass (when business rules stabilize):** add typed validators per field via `FormBuilder.group({...})`; surface per-field error messages.
3. **Workflow-enabled screens:** route Save and Save and continue through one validation gate. Keep approve/reject independent from field validation (they operate on existing data).

### Signal-first UI state

The `FormGroup` itself stays imperative. Use signals for UI state, and keep editable entity/form models as plain objects/ViewModels when using Core UI `[model]` / `[(model)]` binding:

- `state`, `loading`, `saving` -> `signal()`
- `entity` -> plain object/ViewModel
- `isDetail`, `canSubmit`, `pageTitle`, `pageTabColor` → `computed()`
- `effect()` only for side effects (route param sync, reload), never as a replacement for `computed()`
- The component decorator must include `changeDetection: ChangeDetectionStrategy.OnPush`; import `ChangeDetectionStrategy` from `@angular/core`.
- Under `OnPush`, inject `ChangeDetectorRef` and call `markForCheck()` after async assignment to a plain object/ViewModel.
- Template bindings for displayed/derived values must read signals/computed values, pure pipes, or view-model fields. Do not call component methods/getters in interpolation, property/class bindings, or `@if`/`@for` conditions.

```typescript
readonly state = signal<'CREATE' | 'UPDATE' | 'DETAIL'>('CREATE');
entity: Partial<ProductSaveReq & { id?: string }> = {};
// Supply a localized label for each mode from the project translation service.
readonly titles = input.required<Record<'CREATE' | 'UPDATE' | 'DETAIL', string>>();
readonly pageTitle = computed(() => this.titles()[this.state()]);
```

### Signal template-invocation rule

If a signal is referenced **2 or more times** in the template:
- Extract via `readonly #memoized = computed(() => ...)`, OR
- Use `@let _v = signal();` template syntax

If referenced only once: invoke directly. Goal — reduce getter invocations during change-detection cycles.

This rule is about signal reads only. Do not replace method/getter calls with repeated template calls; replace them with `computed()`, `signal()`, pure pipes, or prebuilt maps such as `fieldErrorMessages()`.


See [detail route/page and form section contracts](../templates/feature-component-boundaries.md#detail-routepage-and-form-section-contracts) for approved child boundaries, and [form examples](../templates/reactive-form-templates.md) for control registration, validators and row editors.
