# Update

Use the update permission and the record delivered by the [route guard](routes.md). Keep the immutable original and initialize a separate editable draft. Do not call the detail endpoint again on page entry. When the route changes ID, replace both the original and the draft from the new navigation.

Give each editable request field its local form binding and validators. A business identifier is create-only unless the API explicitly allows edits. Reapply immutable field locks after any whole-form enable. Keep server-owned and audit fields available for display as needed.

## Update request

Map the draft against the [update request type](model.md). For a partial update that excludes the business key, send only the accepted editable fields. For a full command, take required immutable values and any revision from the loaded record. Disabled controls alone cannot enforce this boundary.

Validate parent and child inputs, resolve required uploads to IDs, and send one update for the routed record. Keep the draft on failure. Use the feature's concurrency handling when a revision conflict occurs. After success, follow the existing notification and navigation contract. If another tab keeps the list open, use the [service's confirmed-save event](service.md#sharing-state-and-save-events). The editor leaves publication to the write owner so one save produces one invalidation. Consult [form sections](../write-code/form-sections.md) for controls and repeated rows.

## Verify

Exercise the direct update URL, a denied or missing record, and an ID change while the page is reused. Attempt to change a locked value programmatically and inspect the outgoing body. Verify validation, retry after failure, and the success URL.
