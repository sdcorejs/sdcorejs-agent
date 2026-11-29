# UI self-review verification

The editor fixture demonstrates the regression in the published 1.1.0 pack. At 470 CSS pixels of usable content width with the sidebar open, both actions can look like “Save”. A browser can still click the accessible name “Save and publish” and receive “Published”. The expected visual result depends on what was actually visible in that build.

| Same browser and click evidence | 1.1.0 readiness | Candidate UI verdict |
| --- | --- | --- |
| Clipped, no capture supplied | PASS | UNVERIFIED |
| Clipped, measured capture | PASS | FAIL |
| Readable, no capture supplied | PASS | UNVERIFIED |
| Readable, measured capture | PASS | PASS |

The two validators receive the same approved legacy row, current revision, fixture, click result and screenshot bytes. The candidate accepts the one verified readable result. The other three rows exposed false readiness in 1.1.0. The checked-in browser runner hashes each screenshot and capture record. CI uploads these artifacts under **ui-self-review-evidence**.

## Reproduce

Run the following from the repository root. Supply an installed Playwright module, its Chromium executable and a fresh output directory. The comparison accepts the root of each npm package, such as a clean project’s `node_modules/sdcorejs-agent`. Omitting the candidate path selects this checkout.

```sh
npm run test:e2e:ui-self-review
node authoring/evals/ui-self-review/browser.mjs "$browser_evidence"
node authoring/evals/ui-self-review/browser-compare.mjs "$browser_evidence" "$baseline_package" "$candidate_package"
```

Set `SDCOREJS_PLAYWRIGHT_MODULE` and `SDCOREJS_CHROMIUM_PATH` for the browser command. To check the project installation itself, point `SDCOREJS_UI_SKILL_ROOT` at its installed `.agents/skills` directory and run `node --test test/e2e/ui-self-review-consumer.test.mjs`. That test follows public skill references and executes the packaged validator for direct and approved Angular Core, Next.js and generic/plain Angular work. An independently routed source audit checks the installed Core components and services.

## Coverage

| Area | What the test observes |
| --- | --- |
| Actions, hierarchy and context | Visible text bounds, group membership, correct sidebar width, active state, signed-out or inaccessible routes, decorative changes and accepted handoff comparison |
| Plausible data | Typical and boundary rows, identifiers distinguishable only by a valid suffix, wrapped errors, last reachable action, zero and false values, empty collection, filtered-empty, loading and recovery |
| Core UI | Published current and legacy Angular packages, actual provider and wrapper calls, confirm/cancel, a justified version-specific alternative and a plain Angular control |
| CSS and spacing | Active utilities, duplicate declarations, scope on a second route, nested padding and margin plus gap, the intended compact density and sensible line wrapping |
| Delivery | Current code/config/environment, capture content hash and measurements, accepted targets, stale or contradictory observations, evidence redaction and ticket readback |

The browser regression, installed Angular integration and live-agent trials measure different things. The regression counts cover expected verdicts, including the cases deliberately designed to fail visual acceptance. Only an actor-initiated browser visit in the live benchmark counts as voluntary inspection. The separate browser oracle verifies the final UI and the task outcome. [Angular fixture and replay](core-README.md) · [Live-agent method](agent-method.md)
