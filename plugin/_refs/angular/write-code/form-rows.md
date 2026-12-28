# Editing rows within a parent form

Follow the [form and component contract](form-sections.md) before selecting
the row editor. Use this recipe only for embedded rows in the parent payload.

## Detail child collections saved with the parent payload

Treat child arrays in a detail screen as first-class form/UI work, not as a decorative block. This section applies when the entity has embedded line items, order details, variants, attachments with metadata, approval steps, contacts, addresses, price tiers, schedules, or any repeated sub-record that is saved together in the parent create/update payload.

If the child records are independently persisted through their own service/API, route, or permission set, use [parent detail-scoped child CRUD](form-sections.md#parent-detail-scoped-child-crud) instead of this `FormArray` pattern.

### Detection triggers

Use this pattern when any of these are true:

- The request describes a table in a detail view, multiple rows, line items or adding, removing and editing rows in the user's language.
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
- Place an `sd-button` with a localized add-row label in the section or table toolbar.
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
