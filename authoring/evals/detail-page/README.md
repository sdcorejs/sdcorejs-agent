# Angular detail page pilot

Two isolated fixture applications share tooling. Catalog uses typed reactive controls, Observable services, a rename request containing only the name, and list navigation. Ledger uses template-driven controls, Promise services, a full correction command with the original code and revision, and record navigation. Both use native labeled controls. They exercise route, form and API conventions. Installed SDCoreJS widgets, uploads and child tables are outside these two fixtures.

Each fresh Codex agent received the same task, its own feature sources, and one version of the guide. It could write only `item-page.ts`. Under `baseline/` are the two results generated using the guide at tag `1.1.6`. The pages beside each feature were generated using the guide at commit `7d4de8c`. These four files are observed outputs of the exercise. They are not templates distributed to skill users.

From this directory, use the lockfile and a local Chromium installation:

```sh
npm ci
export CHROME_BIN=/usr/bin/chromium
npm test -- baseline
npm test
node --test mutation.test.mjs
```

The verifier compiles each app with Angular AOT and strict template checking, bundles it, and serves it to Chromium. On each screen it follows the actual routes and checks guest access on view and direct edit routes, healthy suggestions, invalid create, the exact create and update requests, lookup failure, successful navigation and missing-record history replacement. The mutation test keeps both apps buildable, sends an extra immutable field from Catalog and a wrong revision from Ledger, and expects only the affected update cases to fail.

The current per-file guides supersede this historical component-owned entry behavior. See the [route-entry evaluation](route-entry/) for guard-driven navigation.

## Observed runs

Four fresh code-generation sessions in the Codex multi-agent runtime used the session's GPT-6 default. Each combination below ran once. Token counts and a provider build ID were unavailable.

| Guide | Catalog | Ledger |
| --- | --- | --- |
| 1.1.6, 667 lines and 22 code blocks | Strict build passed, 5/5 browser cases passed | Strict build passed, 5/5 browser cases passed |
| Pilot, 98 lines and one illustrative expression | Strict build passed, 5/5 browser cases passed | Strict build passed, 5/5 browser cases passed |

The results establish the same observed behavior on these two targets with substantially less embedded code. A single generation per guide and project does not estimate a model success rate. The replay uses checked-in outputs and needs no model calls. See [receipts.json](receipts.json) for the source bindings.
