# Worked decisions in Angular feature generation

Use these examples to interpret the [generation workflow](../orchestrator-generation.md). The project's API shapes, route tree, provider ownership and approved feature scope determine what to generate.

## Step 1 — Build EntitySchema

For a Product request naming a code, label and category, inspect the endpoint or existing typed service for their types, optionality and mutability. Record the list projection separately from the full record and the create/update requests. A name-only request such as “Promotion” supplies no dates, discounts or permission codes. Inspect the owning feature and surface unresolved decisions before generating dependent fields.

## Step 2 — Generate Model

Use the [model guide](model.md). For example, a collection may return a category label and the detail response its ID. Display the label in the list and map the ID into a write only if the backend contract accepts it. Protect immutable product codes on update.

## Step 3 — Select the service and data source

Reuse the registered service and its actual return type. [Service](service.md) covers write completion, event scope and retained list refresh. Only generate mock CRUD for an explicitly approved prototype or mock scope. Seed records require separate approval of entities, fields and row counts. Preserve real API behavior in both success and failure paths.

## Step 4 — Connect routes and providers

Read [routes](routes.md) and verify existing links, including the shell mount in a microfrontend. The owning feature checks access and obtains ID-based detail before activation. Select the injector shared by the list and editor when they listen to one service instance. For example, a feature-owned service can use `@Injectable()` and register `providers: [ProductService]` once on their common route. An existing root-owned data service may already meet that requirement.

## Step 5 / Step 6 — Routed pages and approved feature components

For a simple worked request, two cohesive routed page containers are intentional when a list and a shared mode-aware page fit the feature. This is not a maximum component count. Choose child boundaries for the responsibilities the feature actually has. See [list](list.md), [create](create.md), [update](update.md) and [detail](detail.md).

## Worked end-to-end — Employee entity

Suppose the existing host publishes a plural employee URL, the API returns summaries in search and full employee records by ID, and update returns no body. Preserve the published URL and parameter name. Use the confirmed ID through guard, draft and save. On success publish one saved event using the known ID. A retained list refreshes its current page and filters. A rejected update keeps the draft open and emits nothing. Verify this through the target's existing router and service test harness.
