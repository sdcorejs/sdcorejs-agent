# List

Use the feature's collection endpoint, a comparable list page, the [list row model](model.md) and the [registered routes](routes.md). The list owns the collection query, selection and links into create, detail or update. Opening a row navigates with its identifier. The destination guard loads the full record.

## Component-boundary decision

Keep the list route/page container responsible for route/query integration,
navigation, load/reload orchestration, page-level filter/query state, and
composition. Before choosing templates, classify each cohesive region:

- summary/score metrics;
- external filters and search;
- result table and row actions;
- selection and bulk-action toolbar;
- export/workflow panel or overlay.

A complex list may extract feature-local summary, filters, table, and bulk
actions even when each is used by only this page. The page owns shared query and
filter state; a table may own transient row selection when that is its stable
contract. Children receive typed inputs and emit meaningful events rather than
calling the router or raw API directly.

A simple list with one table, no independent filter/summary/workflow region, and
no meaningful child contract may stay in one page component. Do not split one
component per button or field, and do not create a facade/store for simple CRUD
without coordination or shared-state pressure.

Follow the detected project folder style. `pages/list` and `components/*` are
greenfield Core UI fallbacks only.

## Table behavior

Read the installed table API and field roles before choosing columns. Match text, date, numeric, relation and boolean cells to the feature's display conventions. Render an inline toggle only when the endpoint accepts the change and the user has permission. On failure restore or refetch the affected row. Keep action and audit columns consistent with comparable lists.

## Table configuration

- Set an explicit type and width for each column. Match the installed table API and comparable responsive screens.
- Server-side paging is the default (`type: 'server'`). Keep server paging for a paginated API. Use `'client'` only for an explicitly requested, small, static in-memory collection.
- In explicit technical-prototype mode, generate only approved
  search/filter/sort/paging behavior. Render seed data from a mock service only
  when both `mock-service` and `seed-data` are approved.
- For table-owned external filters use `tableOption.filter.externalFilters` when supported. Mark blocking filters `required: true` and use the table's validation. Supply `externalFilters[].option.items` as a function for filter-only options.
- When the approved architecture extracts a filter component, it emits a typed
  filter change to the page; the page maps it into the project's table/query
  contract. Do not let the child call the API directly.
- Use `@SdTabComponent` so the list opens as a named tab when the host shell uses the tab router pattern.
- When an editor and list stay open in separate in-app tabs, subscribe once to the [domain service's save event](service.md#sharing-state-and-save-events) or existing invalidation stream. On a matching save, reload the current filters, sort and page. A suspended list can mark itself stale and refresh once when reactivated. Tear down the subscription on destruction (for example with `takeUntilDestroyed`) and keep one refresh path when navigation or the tab shell also refreshes the list.

## Generation rules

- Inspect the actual collection DTO before choosing audit columns. Include only fields present in the response and needed on the screen. Follow local placement, sizing and formatting.
- Show only actions the feature supports and the user may perform. Link Edit and Detail to the registered feature routes. Use the existing confirmation and reload flow for approved row or bulk deletion.
- Bind the Create button with `*sdPermission`; do not duplicate the route-level permission guard inside the component.
- When a column/filter/select references another entity, read [entity reuse](../write-code/reuse-existing-entities.md), reuse the existing related model/summary type and service, and avoid creating duplicate API logic for that related entity.
- Before adding local formatting, filtering, search, paging, query-param, or copy/download helper code, read `_refs/shared/sdcorejs-utils.md` and reuse `@sdcorejs/utils` (`DateUtilities`, `NumberUtilities`, `ArrayUtilities`, `FilterUtilities`, `Utilities`, `BrowserUtilities`) when applicable.
- Use the project’s change-detection strategy. Follow the installed Angular version and comparable list pages when declaring OnPush.
- Apply the [component state and binding rules](../write-code/init-entity.md#component-state-and-bindings) to the table options, fetching state and selections. Derive counts and row affordances from that state.
- Assign each state value one owner. Do not mirror filter/query/selection state
  in the route page, child component, and facade simultaneously.
- Select provider scope explicitly. A stateless API service may use the existing
  shared scope; a mutable list facade/query coordinator belongs at
  route/feature/page scope when justified. Do not create or root-provide one by
  default.
- Register standalone child imports in the page or follow the detected NgModule
  declarations/imports/exports convention. Keep feature-local list children out
  of public barrels.
- For custom cell display, use a supported table column callback or a prepared row field. Keep the click handler responsible for the action.

## Verify

Test paging, filtering, empty and failed loads, and permission-aware navigation through the actual row action. For an inline mutation verify the request, the confirmed row state, and recovery on failure. Consult the [list component boundaries](feature-component-boundaries.md#list-routepage-and-child-contracts) when the page composes feature-local children.
