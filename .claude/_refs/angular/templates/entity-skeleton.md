# Entity setup and layout selection

Use [entity setup](../write-code/init-entity.md) to select only the responsibilities the feature exposes. Inspect the target's files first. Directory trees, component names, field counts and layout names in worked examples are illustrative.

### Preconditions

Identify the owning module, requested modes, domain fields, service contract and public navigation. Inspect existing entities and selectors before introducing new ones. For a non-trivial UI, use the approved component tree and provider lifetimes. Read the [model](model.md) and [service](service.md) contracts independently: collection rows, detail records and write requests can have different fields.

### Permission routes

Read [routes](routes.md) for the URL convention, actual ID parameter, permission metadata, error destinations and guard-to-page handoff. Use the existing module's permission key and action codes. Preserve published links even when a remote moves. Verify the effective access to each protected operation through any parent or child registration.

### Detail UI pattern selection

| User journey | Guide | Ownership |
| --- | --- | --- |
| List with links into record pages | [Routed list](entity-routed-list.md) | List owns its query and links. The destination guard reads the entity. |
| Editing or viewing in an overlay on the list route | [Embedded drawer](entity-drawer.md) | The open action authorizes and obtains the record before showing facts or an editable draft. |
| Full-page read-only or editable view | [Full-page layout](entity-full-page.md) | The page consumes route data. Shared and separate pages can both implement the approved modes. |

Use nearby controls and the approved design to choose a compact page, grouped or split layout, or section navigation. When workflows are present, display only actions allowed for the current grant and state. Use [action guidance](../write-code/actions.md) for confirmed transitions.

### Selects and public exports

Reuse an existing selector with compatible values, search, filters and form binding. Keep a domain-specific selector feature-local unless a stable external consumer requires it. Use a module base selector only when the [module reuse criteria](../write-code/init-module.md) apply. Obtain a lookup URL from the service contract. Keep the underlying ID in the request.

Export only verified public contracts from the owning entry point. Do not export ListComponent, DetailComponent, or feature-local children merely because an example has a barrel.

### Test coverage selection

Use the project's runner and [behavioral test contracts](entity-tests.md). Standard is the default unless the user selected a different coverage level. Verify published routes, guarded ID reads or drawer actions, permissions and confirmed saves against the target's actual service API.
