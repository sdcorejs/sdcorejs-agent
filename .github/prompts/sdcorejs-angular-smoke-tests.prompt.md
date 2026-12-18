# SDCoreJS Angular Portal Smoke Test Prompt Pack

Use these prompts in VS Code Chat with SDCoreJS mode.

## Prompt 1
Create product CRUD with fields code, name, price.

## Prompt 2
Create customer screen. There is no suitable module yet. Please create one.

## Prompt 3
Create order CRUD in sales module. I will refine fields later.

## Prompt 4
Create supplier detail with 6 fields: code, name, phone, email, status, note.
Use standard CRUD.

## Prompt 5
Create purchase request screen in procurement module.
Need create, update, detail, submit, approve, reject.
List page needs bulk submit and bulk approve.
Detail has sections, child table items, and attachment review.

## Prompt 6
Initialize a new portal starter from the Angular init refs and templates in sdcorejs-agent/_refs/angular.
Create the shell only. No sample entities or seed records are requested.
Do not keep unnecessary tsconfig settings.

## Prompt 7
Initialize a portal starter in a brand-new workspace.
Package versions must match the package guidance in sdcorejs-agent/_refs/angular/core-version.md and the Angular init refs.
Do not infer or upgrade versions from any external sample repository.
Support starter home page under src/app/pages/home and wire LayoutConfiguration.homeUrl.
Include sample Employee and Product entities with two seed records each, using the agreed fixture fields.

## What to validate

- Resolve module ownership, service shape and approved fields from the request and target project.
- Use a drawer or a full page according to the workflow, public links and host convention.
- Guard routed detail/update before activation. Verify published URL and action-specific access.
- A confirmed save refreshes an open list once. A rejected write leaves it unchanged.
- Prompt 6 produces a runnable shell without samples. Prompt 7 includes only the requested entities and seed counts.
- Resolve compatible package versions from the local baseline and installed peers. Reuse the target feature root and home route. Wire the requested custom home in Prompt 7.
