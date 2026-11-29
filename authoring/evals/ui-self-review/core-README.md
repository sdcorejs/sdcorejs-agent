# Angular Core consumer regression

Run from the repository root with the existing Playwright module and Chromium executable used by `authoring/evals/ui-handoff/browser.mjs`. The fixture keeps npm dependencies outside the checkout.

```sh
core_deps=$(mktemp -d)
core_evidence=$(mktemp -d)
cp authoring/evals/ui-self-review/core-fixture/package.json "$core_deps/"
npm install --prefix "$core_deps" --ignore-scripts --no-audit --no-fund
SDCOREJS_PLAYWRIGHT_MODULE=/path/to/playwright-core/index.mjs \
SDCOREJS_CHROMIUM_PATH=/path/to/chromium \
node authoring/evals/ui-self-review/core-browser.mjs "$core_deps" "$core_evidence"
```

The runner builds three isolated application entry points with the Angular compiler, published Core entry points, actual root providers and installed Sass. In the current application, a fixture setting switches both the child component and its DI provider. The legacy application uses the same code with its own import prefix. Plain Angular uses its installed Material controls. Playwright serves the built application and font assets from memory. The two dock records and dispatch history are fictional and local. `report.json` binds each profile to its actual compiled inputs and records case results and evidence filenames. Screenshots and individual JSON captures stay in the output directory.

| Cases | Observations |
| --- | --- |
| T21–T22 | The closed controls render identically. Both change the chosen dock. The test inspects the injected provider, opens its dialog, cancels with no dispatch, then accepts exactly one dispatch for that dock. |
| T23 | The current release supports multi-select confirmation. The legacy release uses a small dialog containing its real `SdSelect` to allocate both docks. The plain project’s bundle contains no Core input. A separate lock-only consumer exercises the unverified result. |
| T24–T26 | The test collects matching CSS rules and computed styles, checks the active Core utilities against a duplicate, and measures panel insets, action gutters, wrapped text, hit targets and row identity. It reopens both routes after the fix and applies a shared theme and the approved compact density. |

The fixture shell contract uses 16 CSS px at normal density and 8 at compact density, with respective action gaps of 8 and 4. The catalog alone has a two-pixel panel border. The bug adds panel padding and extra button margin and leaks the panel border to purchase requests. The corrected component scopes the border to the catalog. Source-review dispositions use the same `evaluateUiSelfReview` export as Ship. These runs exercise the deterministic consumer and its browser behavior. Agent judgments are measured separately by the agent benchmark.
