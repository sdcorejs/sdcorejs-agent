# Angular detail page

The page owns route mode, the editable draft, record loading, permission-aware actions and the transition after a save. Start at the feature's routed page. For a new Core UI feature the fallback is `src/libs/<module>/features/<entity>/pages/detail/detail.component.ts`.

## Read the target feature first

| Decision | Evidence to read |
| --- | --- |
| Which route opens each state? Can the router reuse the page for another record? | Route declarations, guards, parameter names, links from the list and one sibling page. |
| Which values can be displayed, edited and sent? | The detail DTO, separate create and update request types, the service implementation and existing request tests. Check business keys, revision tokens, nulls and nested data. |
| Who owns loading, error notification and navigation? | Follow one successful and one failing call through the page, service and interceptor. Check the sibling's return target and history behavior. |
| Which controls, imports and bindings work here? | Read the installed package version, public exports, the local form and an equivalent screen. For a Core UI portal, use the version-matched discovery steps in the [screen workflow](../write-code/screen-detail.md#core-ui-component-selection-gate). |

Use the project's route names, service return types, form bindings, localization and UI components. The state names below describe behavior. Follow [TypeScript member conventions](../../shared/typescript-members.md) when choosing who can read or write the page's state.

## Shared shell

### State discriminator

Resolve CREATE, UPDATE or DETAIL from the registered route. Expose one source of mode for the header, actions and body. In the Core UI track use OnPush and signals or computed values for derived display state. Keep a draft used in two-way Core UI model bindings as a plain ViewModel.

### Imports

Import the controls the screen renders from the confirmed public entry points. For Core UI, check the installed page shell, permission directive, form and table contracts before choosing a selector or binding. Register feature-local children according to the project's standalone or NgModule pattern.

### FormGroup definition

For CREATE and UPDATE, give each editable request field the binding and validators its contract requires. Identify server IDs, audit facts and immutable business fields separately. A Core UI control that registers with the parent form uses its documented form and name bindings. A sibling using typed reactive controls or a plain editable model establishes how the feature integrates its form. Keep one writable draft.

### Route resolution (ngOnInit dispatcher)

Detect CREATE from its route. A missing or malformed required ID on a read or edit route goes through recovery. When navigation can reuse the instance, handle parameter changes and ignore results for a previous ID. Match the repo's synchronous lifecycle entry point and Observable or Promise conventions.

### Shared entity loader (with stale-id recovery)

Load the record once for DETAIL or UPDATE. Keep the original values needed by the update contract, populate the view or draft, and clear initial dirty state. Under OnPush, make asynchronous writes to plain values visible using the project's change-detection pattern.

A confirmed missing record returns to the feature's recovery destination with history replacement. Let the existing error owner report it once. Follow the service's distinct retry or error path for other failures. Load optional catalogs independently so a failed suggestion list leaves a valid record visible and editable. If a required dependency fails, disable only the actions that depend on it. Clear loading on every exit.

#### Immutable update locks

Reapply immutable field locks after prefill and after any whole-form enable. Enforce the same invariant when mapping the request. A disabled field can still be changed programmatically.

### Header buttons (template)

Offer Back in every state. In DETAIL, users with the update grant can Edit. In CREATE or UPDATE, authorized users can Save a valid draft. Respect the registered route guard and action permissions. Prevent duplicate writes while a save is pending. With Core UI buttons use the documented activation binding once so a keyboard activation produces one action.

### Navigation helpers

Resolve Back, Edit and post-save destinations from route declarations and sibling links. Verify the resulting URL from each route depth. Some features return to the list. Others open the saved record using the ID returned on create.

### Conditional tab name & color

If the shell exposes page tabs, derive the localized tab name, title and state color from the route mode, entity label and local tab configuration. A screen without that shell needs no tab metadata.

### Form field rendering (template)

Select field controls from field roles, including date, number, relation and attachment mappings. Use the installed control's validation, read-only and empty-state conventions. Expose errors where the user can correct them. Keep extracted sections bound to the parent's form or domain events. See [feature component boundaries](feature-component-boundaries.md).

### Read-only detail rendering (template)

Prefer the feature's compact read-only facts. A header may promote the business code and status. Omit those promoted facts from the body unless an audit view calls for repetition. Use compact label/value rows for short facts and full width for long text. A complex view that shares edit controls must make them read-only and hide write actions.

### Editable child collection rendering (template)

Use the parent form's child collection (a FormArray in a reactive form) when the API saves line items in the parent payload. Give rows stable IDs, keep validation on the same draft and strip UI-only keys at submission. Preserve persisted IDs and apply delete markers only when required by the API.

#### Inline table shape for read-only or light inline editing

Use the installed Core UI table's projected-cell contract when it supports editing. Bind each cell to its own row controls. Keep errors accessible and rows aligned. Adding or removing a row must update both the displayed rows and the submitted value. In DETAIL hide row mutation actions.

#### Sectioned row-editor fallback

For dense editing or a table without editable cells, use the feature's compact sectioned row editor. For children with their own service, grants and lifecycle, use the [parent-scoped child CRUD workflow](../write-code/screen-detail.md#parent-detail-scoped-child-crud). After a child write, refresh that collection and preserve the parent's route, active tab and draft.

## DETAIL state

Render the loaded DTO as read-only. An authorized Edit action opens UPDATE for the current ID. Exercise both a permitted and a view-only user. Neither opening the page nor editing its navigation state may send a write.

## CREATE state

Initialize only documented defaults, including a scoped parent ID when applicable. Skip the entity read. Validate parent and child inputs before any upload or write. For upload controls, await successful uploads and map the returned file IDs into the create request. On failure retain the draft for retry. On success follow the feature's navigation and notification convention.

## UPDATE state

Prefill from the loaded DTO and lock create-only fields. Keep server-owned facts available for display. Apply the same validation, upload and failure behavior as CREATE. Send the existing record ID and the update request required by this endpoint.

### UPDATE payload mapper

For a partial update that excludes the business key, send only accepted editable fields. For a full command that requires the key or revision, take those values from the loaded record. The following example illustrates why the source of a value matters. Use the actual endpoint's field names and types.

```typescript executable-reference=partial-example
const correction = { name: draft.name, code: original.code, revision: original.revision };
```

## Verify through the screen

Build with the target's template type checker. Open each registered mode and exercise the actual controls. Verify the request body and resulting URL for a valid create and update. Try an invalid draft, a view-only user, a missing ID and a failed optional lookup. For in-scope uploads or collections, also exercise failure before save and inspect the submitted file or row IDs. Use the target's existing tests and add coverage for any behavior they cannot distinguish.
