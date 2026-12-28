# Entity tests

Use the project's test runner and its existing Angular Router, HTTP and component test utilities. Standard coverage applies by default. Select a smaller or more extensive suite when the user requests it. Spec names, spy libraries and example path segments do not determine the feature contract.

### list.component.spec.ts — standard coverage

Start with a realistic collection row and query from the service contract. Drive a rendered row or create action and assert the destination declared in [routes](routes.md). Exercise the feature's actual filters and sort. Return an Observable from an observable stub, or a Promise from a promise stub. For a retained list, hold the mutation pending, reject it, then retry successfully. Assert one refresh with the same query only after success.

### detail.component.spec.ts — standard coverage

For routed ID modes, delay the detail HTTP response during direct navigation. Verify authorization before reading, absence of the requested component while pending, and exactly one read. Release the response and verify the guarded DTO renders. Cover a missing record, a denied read, a reused component with a new ID and a canceled navigation. Distinguish the registered feature and global error destinations. Create opens a clean draft with zero detail reads.

Drive a valid and an invalid submission through the actual editor. Assert the declared request shape, ID, locked fields, pending behavior, draft retention on failure and the intended destination on success. On the read-only page verify the visible facts and available actions. For a list-owned drawer exercise the [open and close lifecycle](entity-drawer.md) independently of router activation.

### Route permissions

Exercise each protected page and direct deep link against an allowed and a denied grant. Traverse nested or lazy routes with their inherited metadata and providers. Permission codes and keys follow the target's chosen convention. A provider-only grouping route or public error page can legitimately have no action permission of its own. A hidden menu link alone cannot prove access control.

### Component and service boundaries

Verify the actual provider lifetime for the approved architecture, including a shared instance for list and editor when they exchange save events. For an extracted child, drive its public input/output contract. Use the [boundary examples](feature-component-boundaries.md#architecture-contract-tests) when relevant. A thin CRUD page can keep a single component and use its existing service directly.
