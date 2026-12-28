# Entity route-entry regression

This fixture exercises the [entity route guide](../../../../_refs/angular/templates/routes.md) with Angular Router, HttpClient and Chromium. The Stock feature has a local not-found page and maintenance mapping. Archive uses the application's fallbacks. The query parameter `access` simulates a session grant for permission tests.

The route guard reads the DTO once after access succeeds. A resolver consumes the DTO staged for that exact target snapshot. The shared detail/update page receives it through Angular's component input binding. The server can hold individual responses so the test can inspect both the router's guard phase and page construction while a request is pending.

## Replay

From the repository root, use Node 24 and a local Chromium binary. The parent pilot lockfile supplies the Angular compiler, esbuild and Playwright.

```sh
cd authoring/evals/detail-page
npm ci
export CHROME_BIN=/usr/bin/chromium
node route-entry/verify.mjs
node --test route-entry/mutation.test.mjs route-entry/portal.test.mjs
```

To replay the historical failure, run the following command from the same directory. Exit status 1 is expected.

```sh
node route-entry/verify.mjs --historical
```

## Observed results

| Run | Result |
| --- | --- |
| Historical Catalog from commit `7d4de8c` | Strict AOT build passed. Both direct routes failed when the outlet activated during the held read. Each recorded one activation with zero expected. |
| Guarded routes | Strict AOT build and all 19 browser cases passed. |
| Read moved into a resolver in a temporary copy | Strict AOT build passed. DETAIL and UPDATE each failed because the guard phase had already completed during the held read. LIST and CREATE passed. The mutation test verified this result. |

The historical probe reuses the original Catalog route and component files identified in the [pilot receipts](../receipts.json). Its shell delays the service's original response until the browser test releases it. The guarded application and resolver mutation were exercised locally on Node 24.22.1, Angular 20.3.0 and Chromium 155.0.8059.79.

The 19 cases cover cold detail and update URLs, list and create, HTTP 403/404/500/503, unknown status, fallback without a configured 503 destination, permission grants and denials, invalid ID, Back after a failed deep link, same-component ID changes in both modes, and cancellation through real list and detail links. The replay runs deterministically without external model calls. Its coverage is limited to the fixture applications.

## Portal and retained-tab scenarios

The portal fixture mounts a separate lazy-loaded Angular module at `/billing`. A browser loads the shell and the remote JavaScript over HTTP. The tests open and reload the published edit URL, interrupt the remote chunk, follow the shell's Home link or retry after recovery, and distinguish a remote load failure from an entity 404. Separate cases exercise shell and remote access denials before the entity read.

The list and editor use one feature-provided service. The browser keeps the filtered list mounted while the editor retries a failed save. Request counts and rendered values verify that a pending or failed write leaves the list alone and a confirmed write reloads the same query once. Two browser pages also exercise isolated in-memory streams and an optional same-origin `BroadcastChannel` scoped to a session and tenant. The fixture uses intercepted invoice HTTP responses and an esbuild-split module. Deployment infrastructure and vendor federation runtimes are outside its scope.
