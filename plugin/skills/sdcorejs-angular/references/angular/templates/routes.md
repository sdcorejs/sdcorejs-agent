# Entity routes

Read the feature route tree, incoming list links, parameter names, existing access policy, error handlers and registered error pages. Declare only the modes the feature exposes. Route data or the project's typed equivalent identifies the mode. A shared page or separate components can implement those modes.

## Entity URL convention

- In a **new project**, use a singular noun for the entity's Angular URL segment, including the list. For example, an Invoice list can live at `/invoice` and its create page at `/invoice/create`.
- In an **existing project**, preserve published URLs and deep links. For a new feature, follow the project's frontend route convention and inspect sibling routes and navigation links in the same module. Alongside `/admin/orders` and `/admin/returns`, use `/admin/invoices`. Preserve local child paths and ID placement across links, redirects and route declarations.
- If an existing project has no applicable rule or examples, use the singular default for the new segment. If local evidence conflicts, report the unresolved choice before establishing a new public URL. Existing paths keep their spelling.

Apply this rule to the browser URL only. The [service](service.md) follows the HTTP contract independently, so `/invoice` can use `/api/invoices`.

## When the feature runs in a microfrontend

Read both the shell's mount route and the remote's public entry point. The shell owns the mount (for example, `/billing`), session and module access. The remote owns relative children such as `invoices/:id/edit`, action permissions and the guarded detail read. A new remote in an existing portal preserves its published deep links and local spelling. Inside the remote, navigate relative to the mount. Across remotes, use a published URL or the owning feature's public link builder.

Handle a failed remote manifest or bundle in the shell, with a recovery view and a working link outside that remote. Once the remote loads, apply the [HTTP failure destinations](#failure-destinations) to entity requests. Keep the DTO handoff scoped to the navigation, identity and tenant when applicable. Verify a direct URL and a full browser reload through the shell, then make the remote entry unavailable and verify the shell still offers a way back.

## Route entry

| Route | Before page activation |
| --- | --- |
| List | Enforce list access. The list owns the collection query. |
| Create | Enforce create access. Initialize an empty draft with confirmed defaults. |
| Detail with an ID | Authorize view, validate the ID and load the detail DTO in a route guard. |
| Update with an ID | Authorize update, validate the ID and load the detail DTO in a route guard. |

Inspect how the installed permission guard treats unannotated grouping routes. Some guards deny any child without explicit metadata. Declare intentionally accessible mounts with the public marker supported by that version or narrow the guard's placement. A mount must preserve effective action grants, including a direct edit URL for a user who lacks list permission.

## Guard and data handoff

Use a `canActivate` guard on both ID routes. Complete authorization **before starting the read**. An array of asynchronous guards can start work concurrently. Compose the permission decision and the read in order, or use the project's proven sequencing mechanism. Server-side authorization still applies to every request.

Read the declared ID from the target route snapshot. For a malformed or missing required ID, apply the existing invalid-route policy before calling the service. An invalid update URL must never become a create screen. For a valid ID, consume one typed read from the [service](service.md) for that navigation. For a cold Observable, return a one-result stream mapped to the guard decision so the router subscribes and can cancel it. For a Promise, await its settlement. Stage the DTO only for the current authorized navigation and map failures to the registered error destination.

Hand the successful record to the activated page through typed route data or an existing navigation-scoped store. For example, a guard can stage the DTO against the target snapshot and a resolver on that same route can expose the staged value as route data. The resolver reads the staged value without a second API call. Keep the handoff tied to the navigation, ID and access scope. A root-level “last record” can leak a previous result across rapid navigation or user changes.

Rerun the guard on ID changes, including same-component reuse. Bind the page to the new activation data and discard late results from canceled navigations. Keep a mutable update draft separate from the original record. Auxiliary lookups can run independently after activation unless the route actually requires them.

## Failure destinations

Read the HTTP status from the service's error contract. For each status, choose the destination **registered for this feature**, then the matching global destination if available. Inspect the actual route tree before constructing a URL.

| Outcome | Routing decision |
| --- | --- |
| 403 | Use the feature or application access-denied route or registered access-denied handler. |
| 404 | Use the feature's not-found page when present, otherwise the application's not-found page. |
| 500 | Use the registered server-error destination. |
| 503 | Use the registered service-unavailable or maintenance destination. |
| Other or unmapped | Delegate to the existing navigation-error policy or generic error route. Preserve the actual status and cause. If only a safe return destination exists, recover there with the project's localized feedback. |

Return a `UrlTree` or supported `RedirectCommand` to redirect. Use the project's history replacement policy so Back skips a broken URL. Error destinations must be reachable outside the failing guard. If a central auth or transport handler owns the outcome, coordinate one redirect and one notification. A denied or failed read never activates the target screen. Keep network failures distinguishable from missing records.

## Verify navigation

Test direct entry and links from the list. Delay a successful response and assert the requested component has not been constructed. Then assert one request and the correct DTO on screen. Exercise both ID routes, feature/global status mappings, an unmapped failure, an unauthorized user, ID changes and a canceled slow read followed by a faster one. List and create should perform zero detail reads. Angular client guards complement the server's checks.
