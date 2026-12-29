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
| Read-only detail facts | Use a Core UI description list, detail list, property list or read-only field when available. Otherwise use `sd-section` with STYLE-GUIDE utilities. | A tall disabled edit form for simple scalar detail data |
| Primary, secondary and destructive actions | `sd-button` with an icon, title, type, color and permission | Raw `<button>` or Material buttons mixed into Core UI screens |
| Multi-row child data with add/remove/edit rows | Core UI table/grid component if available; otherwise the sectioned FormArray row-editor fallback in this ref | Hand-written `<table>`, repeated card stacks, or unmanaged arrays |
| Empty/loading/error affordance | Existing Core UI empty/loading/notify patterns when available | Silent blank areas with no spacing or action |

If the Core UI docs show multiple candidates, choose the component whose API directly models the domain behavior:

- List-like, many rows, sortable/scan-heavy data -> table/grid component.
- Small repeated data set that must be edited inline -> table/grid with cell templates if supported.
- Repeated data set where each row has many fields or mobile density matters -> sectioned FormArray row-editor fallback.
- One-off confirmation or secondary edit flow -> modal/drawer only when the project already uses that Core UI component or the docs prove it exists.

Never "self-draw" a component because the exact syntax is not remembered. Fetch the docs, mirror an existing local usage with `rg`, then generate.

## Detail child collections saved with the parent payload

For embedded rows in the parent payload, follow the [form row editor](form-rows.md).
Use one `FormArray` for both the visible rows and the save operation. Validate
parent and child controls together. For independent persistence use the
contract below.

## Parent detail-scoped child CRUD

Use this flow for records saved independently of the parent, such as payments
on an invoice. A tab alone does not establish independent persistence.
Describe the permission, editor and save together for each parent mode.

| Parent mode | Add or edit a child |
|---|---|
| `CREATE` | Hide actions until the parent exists. |
| `UPDATE` | Hide actions even with an ID. Protect the unsaved parent draft. |
| `DETAIL` | Require the loaded parent ID and the verified child grant for each action. Open a modal or drawer. Save through the child API. On success close the editor and refresh the collection by parent ID on the same route and tab. |

Map the project's verified grants to operation flags. An absent mapping denies
that operation. Use this check for both the button and the open handler.
The child API must still enforce authorization.

```typescript
export function canOpenChildEditor(
  mode: 'CREATE' | 'UPDATE' | 'DETAIL',
  loadedParentId: string | number | null | undefined,
  action: 'create' | 'update',
  childAccess: Partial<Record<'create' | 'update', boolean>>,
) {
  return mode === 'DETAIL' && loadedParentId != null && loadedParentId !== ''
    && childAccess[action] === true;
}
```

### State and routing contract

- Apply the same mode, ID and operation-specific permission checks to view, delete and custom actions.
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
- Prefill and lock the foreign key field, such as `customerId`, `projectId`, or `invoiceId`. Show the current parent as read-only.
- Remove the parent selector from the child form unless the existing business flow explicitly supports re-parenting and the request approved it.
- Keep child form state isolated from the parent `FormGroup`; do not mark the parent form dirty for child modal/drawer edits.
- Use child-entity services and models; reuse existing child model/service contracts before creating new ones.

### Permission and success behavior

- The loaded parent ID supplies the relationship only. Neither the route parameter nor permission to edit the parent authorizes a child operation.
- A missing grant mapping leaves the action unavailable. When no registry is provided, report the operation, grant and availability in words. For example, “Edit requires the child's verified update grant. Code unknown. Edit unavailable.” Keep the same rule for custom actions. Never construct a permission identifier from an entity name or substitute a generic grant.
- Check that successful mutations refresh the child collection by parent id once and preserve the active tab. On failure keep the draft available for correction.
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
