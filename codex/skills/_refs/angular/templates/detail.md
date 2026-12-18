# Detail

Implement the read-only view of one record. Read the [route contract](routes.md), the [detail DTO](model.md) and an equivalent local screen first. Preserve the target's file structure. The greenfield fallback for a shared Core UI page is `src/libs/<module>/features/<entity>/pages/detail/detail.component.ts`.

## Entry and actions

Consume the record supplied by the successful detail guard. Bind to new route data when the router reuses the component for another ID. The guard owns the initial entity request and its error redirect. A secondary lookup failure leaves the record visible. An explicit refresh after an in-page action follows the feature's refresh policy.

Offer Back and, when authorized, Edit for the current ID. Use the feature's routes, title, tab and permission conventions. DETAIL exposes no save action. Apply the [TypeScript member conventions](../../shared/typescript-members.md) to bindings and helpers.

## Read-only detail/view rendering gate

Read the installed Core UI description-list/detail-list/property-list/read-only-field patterns and the feature's status component. Promote the business identifier and status to the header when useful. Do not duplicate promoted code/status in the body unless the view explicitly calls for audit detail. Render short facts in compact label-left/value-right rows, long text full width, and empty values using the local convention. A complex view may reuse its form in a read-only state.

For an independently persisted child, use the child's permissions and service. Refresh its collection after a successful action while preserving the parent record, active tab and URL. See [child CRUD and form boundaries](../write-code/form-sections.md#parent-detail-scoped-child-crud).

## Verify

Deep-link to a real ID and a missing one. Confirm the correct record renders once, the error destination replaces the unavailable view, and a view-only user can read without seeing an Edit or Save action. For an editable route follow [update](update.md).
