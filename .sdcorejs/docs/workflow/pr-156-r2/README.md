# Preview and handoff regression checks

[Issue #158](https://github.com/sdcorejs/sdcorejs-agent/issues/158) · [Review at 0cf71dc3](https://github.com/sdcorejs/sdcorejs-agent/pull/156#issuecomment-7881171426) · [Source hashes](sources.sha256) · [Capture hashes and pixel counts](captures.json)

## Reproduction

Windows x64, Node v26.12.0, Playwright Chromium 160.0.8195.19, 1000 CSS px viewport height. The browser gate passed 3701 checks with no remote requests or page script errors. Use `npm run test:e2e:design-browser -- .sdcorejs/tmp/browser` with `SDCOREJS_PLAYWRIGHT_MODULE` and `SDCOREJS_CHROMIUM_PATH` set to the installed module and executable. The images below show the relevant control or panel. The manifest records its measured width and the viewport separately. Five additional captures repeat the queue fixture with the table scrolled to the last column. They check that the page itself does not scroll horizontally.

All names, transactions and amounts are fictional catalog samples. The tests modify labels, available actions, localization and chart data in memory. They use a local companion session and offline HTML. They do not exercise a production backend, real payments, physical devices, assistive technology or other browser engines.

## Observations

- R1. The runtime test publishes a valid ERP comparison, rejects a second version that requests saving without decision actions, then checks that the first document still returns HTTP 200 with identical content. The benchmark rejects the invalid selection. A missing translation cannot leave an empty selected panel.
- R2 and R3. Starting from each supported non-data state restores the same data regions as opening the document directly. The browser opens both confirmation panels and follows the Archive description. It checks the disabled property even when the word “disabled” appears in the input text.
- R4. The handoff tests check row-only, bulk-only, mixed, and export-only actions. The role editor describes the form and the table. In an edited queue, seven row triggers and one bulk trigger need confirmation design. A supplied notification confirmation is drawn and each repeated item owns its description.
- R5. The pixel probe compares lossless captures before and after removing the hatch paths. In each of ten configurations, all 60 patterned bars and all five patterned legend keys contain changed interior pixels. Series 1 is solid by design. The JPEGs below are for inspection. The numeric counts come from PNGs.
- R6. The enterprise shadow exports alpha 0.06. Values 0.059, 0.001, 0.5, 1e-7, 0, 1 and 51/255 survive import and re-export with and without a stale CSS extension.

## Captures

| Observation | 1440 | 1024 | 768 | 390 | 320 |
|---|---|---|---|---|---|
| After loading, the feed exposes Archive with the 30-day restore note. | [1440](r2-archive-1440.jpg) | [1024](r2-archive-1024.jpg) | [768](r2-archive-768.jpg) | [390](r2-archive-390.jpg) | [320](r2-archive-320.jpg) |
| Reject selected opens the review of two requisitions with a way to keep them. | [1440](r2-reject-1440.jpg) | [1024](r2-reject-1024.jpg) | [768](r2-reject-768.jpg) | [390](r2-reject-390.jpg) | [320](r2-reject-320.jpg) |
| Discard explains the unsaved changes and offers Keep editing. | [1440](r2-discard-1440.jpg) | [1024](r2-discard-1024.jpg) | [768](r2-discard-768.jpg) | [390](r2-discard-390.jpg) | [320](r2-discard-320.jpg) |
| The search value and label include “disabled”. The search and chips are disabled in loading. | [1440](r2-loading-1440.jpg) | [1024](r2-loading-1024.jpg) | [768](r2-loading-768.jpg) | [390](r2-loading-390.jpg) | [320](r2-loading-320.jpg) |
| The embedded preview disables controls while loading with the edited search placeholder. | [1440](gallery-loading-1440.jpg) | [1024](gallery-loading-1024.jpg) | [768](gallery-loading-768.jpg) | [390](gallery-loading-390.jpg) | [320](gallery-loading-320.jpg) |
| Returning to data enables search. Export alone does not add a saving toggle. | [1440](r2-export-1440.jpg) | [1024](r2-export-1024.jpg) | [768](r2-export-768.jpg) | [390](r2-export-390.jpg) | [320](r2-export-320.jpg) |
| A notification item with a supplied confirmation opens its own panel. | [1440](r2-notification-1440.jpg) | [1024](r2-notification-1024.jpg) | [768](r2-notification-768.jpg) | [390](r2-notification-390.jpg) | [320](r2-notification-320.jpg) |
| Delete digest has no supplied confirmation and stays marked to-design. | [1440](r2-digest-1440.jpg) | [1024](r2-digest-1024.jpg) | [768](r2-digest-768.jpg) | [390](r2-digest-390.jpg) | [320](r2-digest-320.jpg) |
| Seven row triggers and one bulk trigger have no supplied confirmation. The handoff marks both types to-design. | [1440](r2-table-1440.jpg) | [1024](r2-table-1024.jpg) | [768](r2-table-768.jpg) | [390](r2-table-390.jpg) | [320](r2-table-320.jpg) |
| The grouped chart uses six series and twelve categories at normal contrast. | [1440](r2-dense-none-1440.jpg) | [1024](r2-dense-none-1024.jpg) | [768](r2-dense-none-768.jpg) | [390](r2-dense-none-390.jpg) | [320](r2-dense-none-320.jpg) |
| The same plot and legend in emulated forced colors retain the hatches. | [1440](r2-dense-active-1440.jpg) | [1024](r2-dense-active-1024.jpg) | [768](r2-dense-active-768.jpg) | [390](r2-dense-active-390.jpg) | [320](r2-dense-active-320.jpg) |
| A localized loading state shows the supplied French copy. | [1440](r2-localized-1440.jpg) | [1024](r2-localized-1024.jpg) | [768](r2-localized-768.jpg) | [390](r2-localized-390.jpg) | [320](r2-localized-320.jpg) |
| The pending message refers to table commands even if there are only bulk actions. | [1440](r2-bulk-1440.jpg) | [1024](r2-bulk-1024.jpg) | [768](r2-bulk-768.jpg) | [390](r2-bulk-390.jpg) | [320](r2-bulk-320.jpg) |
| In the role editor both the form and the table show pending changes. | [1440](r2-mixed-1440.jpg) | [1024](r2-mixed-1024.jpg) | [768](r2-mixed-768.jpg) | [390](r2-mixed-390.jpg) | [320](r2-mixed-320.jpg) |
| After scrolling the table to the last column, all seven Delete row buttons are visible. | [1440](r2-row-1440.jpg) | [1024](r2-row-1024.jpg) | [768](r2-row-768.jpg) | [390](r2-row-390.jpg) | [320](r2-row-320.jpg) |
