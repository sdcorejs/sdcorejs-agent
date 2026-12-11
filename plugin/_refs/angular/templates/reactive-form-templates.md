# Choosing Angular form bindings

Inspect a nearby working form and the [model](model.md), [create](create.md), [update](update.md) and [detail](detail.md) contracts. Select the simplest binding that supports the requested validation, child editors and installed controls. The filenames in older projects are discovery clues.

## Validators and field errors

Use the project's existing validators and localized messages. Derive required fields, formats, cross-field rules and asynchronous checks from the feature contract. Show a field error after interaction or submit according to the existing form. Pending asynchronous validation must settle before a write. Reuse a validator with other forms when its meaning and constraints match.

## Mode, values and ownership

| Entry | Form responsibility |
| --- | --- |
| Create | Initialize approved defaults, validate the editable draft and map allowed create fields. |
| Update with ID | Initialize once from the authorized route record. Protect immutable identifiers and map only update fields. Preserve the draft on a rejected save. |
| Detail with ID | Render the guarded record read-only, including child collections. Omit save controls. Navigate using the feature's published edit link if the user has that grant. |

For a simple form use the working model-binding pattern when it expresses the behavior clearly. Use a typed FormGroup when the feature needs coordinated controls or conditional validation. Keep a single parent-owned draft. An extracted section can receive the relevant subgroup. Use the installed control's documented value accessor and disabled/read-only handling. A disabled control may still hold a value; map fields explicitly even when using getRawValue().

## Editable line-item FormArray contract

Use a FormArray when rows are dynamic and validated together. Initialize persisted rows from the full detail DTO. Track an existing row by its persistent ID and a new row by a stable client-only key so reordering preserves its controls, errors and focus. Distinguish local removal from an API-required deletion marker. Map only the fields the endpoint accepts and omit client keys, validation flags and presentation properties. Disable mutations in read-only mode.

## Verification

Exercise invalid, pending, successful and rejected saves with the project's actual service return type. A confirmed write emits the agreed service event once. A late result for another record cannot replace an active draft. For editable collections, test adding, reordering and deleting a row against the request mapper.
