# Routed list example

### list.component.ts

Read the [list guide](list.md), a comparable page, the feature's [registered routes](routes.md) and its [service](service.md). The page owns the current query, row actions and navigation. The collection endpoint determines the list row shape.

For example, a billing list mounted at `/billing/invoices` could open invoice 42 at `/billing/invoices/42/edit` when its registered child is `:invoiceId/edit`. Derive the navigation command and relative base from that registration or the feature's public link builder. The guard on the destination supplies the full invoice.

Build columns and filters from the approved fields and collection contract. Use the installed table API for server paging and scoped lookup options. If an inline switch is editable, check permission, map the supported update, and restore or refetch the row on failure. When the list already subscribes to confirmed saves, that subscription owns refresh. Test the rendered action, the resulting URL and the retained query after a confirmed write.
