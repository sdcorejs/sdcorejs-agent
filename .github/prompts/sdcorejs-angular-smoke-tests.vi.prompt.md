# SDCoreJS Angular Portal Localized-Intent Smoke Test Pack

This source file stays English-only. When using these cases at runtime, translate
the prompt text into the target language instead of hardcoding localized prose in
this repository.

Use these cases in VS Code Chat with SDCoreJS mode to validate localized intent
handling for Angular portal work.

## Prompt 1
Create product CRUD with fields code, name, price.

## Prompt 2
Create a customer screen. No suitable module exists yet, so create one first.

## Prompt 3
Create order CRUD in the sales module. Fields will be refined later.

## Prompt 4
Create supplier detail with 6 fields: code, name, phone, email, status, note.
Use standard CRUD.

## Prompt 5
Create a purchase request screen in the procurement module.
Need create, update, detail, submit, approve, and reject.
The list page needs bulk submit and bulk approve.
The detail page has sections, item child table, and attachment review.

## Prompt 6
Initialize a new portal starter from the Angular init refs and templates in
sdcorejs-agent/_refs/angular.
Create the shell only. No sample entities or seed records are requested.
Do not keep unnecessary tsconfig settings.

## Prompt 7
Initialize a portal starter in a brand-new workspace.
Package versions must match the package guidance in
sdcorejs-agent/_refs/angular/core-version.md and the Angular init refs.
Do not infer or upgrade versions from any external sample repository.
Do not use file:*.tgz dependencies for @sdcorejs/angular.
Support starter home page under src/app/pages/home and wire
LayoutConfiguration.homeUrl.
Include sample Employee and Product entities with two seed records each, using the agreed fixture fields.

## What to validate

- Resolve module ownership, service shape and approved fields from the request and target project.
- Use a drawer or a full page according to the workflow, public links and host convention.
- Guard routed detail/update before activation. Verify published URL and action-specific access.
- A confirmed save refreshes an open list once. A rejected write leaves it unchanged.
- Prompt 6 produces a runnable shell without samples. Prompt 7 includes only the requested entities and seed counts.
- Resolve compatible package versions from the local baseline and installed peers. Reuse the target feature root and home route. Wire the requested custom home in Prompt 7.
