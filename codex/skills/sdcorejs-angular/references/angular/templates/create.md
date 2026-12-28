# Create

Start a new record on the feature's create route. Check the route grant, [create request](model.md), the [service](service.md) and a sibling form. A shared component may render this mode, but create always starts without a detail read.

Initialize only confirmed defaults, such as an allowed parent ID or a domain status. Use the feature's form bindings and one writable draft. Present each accepted editable field with its labels and validators. Exclude server IDs, audit values and UI-only keys. On a shared page, clear any previous record, child rows and validation state.

Validate the parent and any inline child rows before uploading or submitting. Show actionable errors. Resolve required uploads first, map their returned IDs into the create request and prevent duplicate submissions. A failed save leaves the draft available for retry. On success follow the feature's contract for notification and navigation, using the returned ID when it opens the newly created record. An open list can observe the same [confirmed-save event](service.md#sharing-state-and-save-events) as it does for updates.

Verify an empty draft, an invalid submission with zero writes and a valid submission with the exact body and destination. For complex forms consult the [form and child collection guidance](../write-code/form-sections.md).
