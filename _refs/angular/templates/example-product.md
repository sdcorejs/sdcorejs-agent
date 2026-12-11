# Worked example — Product

This example describes the choices for one inventory feature. Check the target's route tree, service return types, installed controls and a sibling feature before using any of its names.

| Responsibility | Worked decision |
| --- | --- |
| [Model](model.md) | The list endpoint returns product ID, code, name and status. The detail endpoint also returns category, description and revision. Create accepts a new code. Update accepts a name or category change and the original revision. |
| [Service](service.md) | Reuse the inventory client and its existing Promise or Observable contract. A typed detail failure retains its HTTP status. After a confirmed write, the write owner publishes one invalidation to the open list. |
| [Routes](routes.md) | In a new portal the entity segment is `product`. An existing portal with a published `/catalog/products/:sku/edit` keeps that URL and identifier. Check the grant, read the requested product once and hand the DTO to the page. |
| [List](list.md) | Show fields returned by the collection. A row action builds its link from the registered route. On a matching save the retained list reloads its current query once. A failed inline edit restores or reloads the row. |
| [Detail](detail.md) | Render the guarded record and show Edit only when granted. A missing product follows the registered error route. A secondary category lookup can fail independently. |
| [Create](create.md) | Start with confirmed defaults and an editable product code. Resolve required file IDs before submitting. |
| [Update](update.md) | Initialize an editable draft from the guarded record. Keep the original code and revision separately, map the permitted fields, and preserve the draft on failure. |

A compact feature may render several modes in one component. The design and the feature's existing boundaries determine the files. In the [single-route drawer variant](entity-drawer.md), the open action handles the authorized lookup when the row supplies only a summary.
