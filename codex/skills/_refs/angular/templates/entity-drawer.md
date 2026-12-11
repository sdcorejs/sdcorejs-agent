# Embedded entity drawer

Use this pattern when the feature already edits records inside its list or the approved design calls for an overlay. Keep published detail and edit URLs in a routed feature. Decide from the user journey, including deep links and Back, before choosing the drawer.

### list.component.ts (Side-drawer variant)

The list owns the collection, row selection and drawer lifecycle. Reuse its [list contract](list.md). A row supplies an identifier. Compare its fields and freshness with the [detail DTO](model.md) before using it to populate the drawer.

| Action | What the user should see |
| --- | --- |
| Create | Check create access, clear any previous selection and open a draft with confirmed defaults. Opening it makes zero detail reads. |
| View an existing record | Check view access. If the row is partial or stale, load the full record once through the service. Show loading, then read-only facts for that selection. A denied or missing record follows the feature's overlay error policy. |
| Edit | Check update access and require a valid selected ID. Build a separate draft from the authorized full record, preserving original immutable fields and any revision. An invalid ID stops the update. |
| Save | Validate the draft and map the writable fields for its explicit create or update mode. Consume the service's Observable or Promise according to its contract. Close after confirmed success. A failed write keeps the draft available. |
| Cancel or change rows | Cancel or ignore the pending lookup. A late response for the previous selection must never reopen the drawer or overwrite the new record. |

The [service or facade](service.md#sharing-state-and-save-events) owns confirmed-save publication. A retained list can consume that event or use the existing query invalidation hook. If a simple drawer has only a local success callback, it can refresh there. Give each confirmed change one refresh path and keep the current filter, sort and page.

### routes.ts (Side-drawer variant)

A list-owned overlay uses the existing list route and its permission. Its open action owns the access check and any required lookup. If the drawer itself has a published ID route, use the [route guard and data handoff](routes.md#guard-and-data-handoff) and consume that DTO when opening it. Provide a shared mutable service at an injector reached by both list and editor. Follow the host's chosen stateless registration for an API-only service.

Verify using a partial list row, a missing ID, a view-only user, a slow first row followed by another selection, and a failed save followed by a successful retry. Assert one collection refresh on success.
