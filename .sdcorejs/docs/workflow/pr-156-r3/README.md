# Design release checks for 1.2.1

[Issue #159](https://github.com/sdcorejs/sdcorejs-agent/issues/159) · [PR #156](https://github.com/sdcorejs/sdcorejs-agent/pull/156) · [Reviewed sources](sources.sha256) · [Captures, SHA-256 and benchmark](captures.json)

## Reproduction

On Windows x64 with Node v26.12.0 and Playwright Chromium 160.0.8195.19, run `npm run test:e2e:design-browser -- .sdcorejs/tmp/browser` with `SDCOREJS_PLAYWRIGHT_MODULE` and `SDCOREJS_CHROMIUM_PATH` set. The browser gate passed 3788 assertions with zero remote requests and zero page script errors. The design previews use a viewport height of 1000 CSS pixels. The site captures use 850. Images show the tested region or the viewport. The manifest records the viewport and content widths separately.

These are fictional catalog records. Labels, actions, chart counts and CSS scales change in memory. The French examples translate the controls and loading copy while keeping the original sample records. No production services, physical devices, screen readers or other browser engines were tested.

| Edited fixture | 1440 | 1024 | 768 | 390 | 320 |
|---|---|---|---|---|---|
| Vietnamese home page. At 320px the name wraps inside the header without covering search. | [1440](site-home-vi-1440.jpg) | [1024](site-home-vi-1024.jpg) | [768](site-home-vi-768.jpg) | [390](site-home-vi-390.jpg) | [320](site-home-vi-320.jpg) |
| English home page. The brand, search and locale switch remain separate. | [1440](site-home-en-1440.jpg) | [1024](site-home-en-1024.jpg) | [768](site-home-en-768.jpg) | [390](site-home-en-390.jpg) | [320](site-home-en-320.jpg) |
| Vietnamese Design page. The source link targets the reviewed 028e7560 router. | [1440](site-design-vi-1440.jpg) | [1024](site-design-vi-1024.jpg) | [768](site-design-vi-768.jpg) | [390](site-design-vi-390.jpg) | [320](site-design-vi-320.jpg) |
| English Design page. The source link targets the reviewed 028e7560 router. | [1440](site-design-en-1440.jpg) | [1024](site-design-en-1024.jpg) | [768](site-design-en-768.jpg) | [390](site-design-en-390.jpg) | [320](site-design-en-320.jpg) |
| Vietnamese versions page. The install pin is 1.2.1 and the documented source revision matches the link. | [1440](site-versions-vi-1440.jpg) | [1024](site-versions-vi-1024.jpg) | [768](site-versions-vi-768.jpg) | [390](site-versions-vi-390.jpg) | [320](site-versions-vi-320.jpg) |
| English versions page. The install pin is 1.2.1 and the documented source revision matches the link. | [1440](site-versions-en-1440.jpg) | [1024](site-versions-en-1024.jpg) | [768](site-versions-en-768.jpg) | [390](site-versions-en-390.jpg) | [320](site-versions-en-320.jpg) |
| The two non-Latin triggers open distinct panels from the keyboard. Each accessible description matches its own consequence. | [1440](r3-confirm-1440.jpg) | [1024](r3-confirm-1024.jpg) | [768](r3-confirm-768.jpg) | [390](r3-confirm-390.jpg) | [320](r3-confirm-320.jpg) |
| Labels with the same ASCII slug retain separate undo descriptions after switching through loading. | [1440](r3-undo-1440.jpg) | [1024](r3-undo-1024.jpg) | [768](r3-undo-768.jpg) | [390](r3-undo-390.jpg) | [320](r3-undo-320.jpg) |
| The loading panel uses the supplied French copy. No switch has an undefined name. | [1440](r3-partial-1440.jpg) | [1024](r3-partial-1024.jpg) | [768](r3-partial-768.jpg) | [390](r3-partial-390.jpg) | [320](r3-partial-320.jpg) |
| Viewport and state controls use supplied French names. Switching to data and back restores the loading panel. | [1440](r3-localized-1440.jpg) | [1024](r3-localized-1024.jpg) | [768](r3-localized-768.jpg) | [390](r3-localized-390.jpg) | [320](r3-localized-320.jpg) |
| The six-step import uses the largest supplied heading size of 24px, with 64px, 56px or 32px top padding. | [1440](r3-scale-6-1440.jpg) | [1024](r3-scale-6-1024.jpg) | [768](r3-scale-6-768.jpg) | [390](r3-scale-6-390.jpg) | [320](r3-scale-6-320.jpg) |
| The seven-step import gives a 32px heading with 80px, 64px or 40px top padding. | [1440](r3-scale-7-1440.jpg) | [1024](r3-scale-7-1024.jpg) | [768](r3-scale-7-768.jpg) | [390](r3-scale-7-390.jpg) | [320](r3-scale-7-320.jpg) |
| The eight-step import keeps the native desktop 40px and narrow 32px heading sizes. | [1440](r3-scale-8-1440.jpg) | [1024](r3-scale-8-1024.jpg) | [768](r3-scale-8-768.jpg) | [390](r3-scale-8-390.jpg) | [320](r3-scale-8-320.jpg) |
| The comparison funnel retains 100, 0, 0 in its data table. Only the first drop has a defined conversion of 0.0%. | [1440](r3-funnel-1440.jpg) | [1024](r3-funnel-1024.jpg) | [768](r3-funnel-768.jpg) | [390](r3-funnel-390.jpg) | [320](r3-funnel-320.jpg) |

## Documentation site

Run `npm run build`, `npm run check:links` and `node scripts/check-install.mjs <output-dir>` inside `site` with the same browser environment. The install check covers 80 panels and 10 version pages. The CI artifact `installation-examples` contains those captures. The additional images here show the built home, Design and versions pages in both languages. Checks compared the right edge of the brand with the left edge of search, inspected the source link and matched its commit to the documented pin. The previous header crossed into the search control at 320px. The name can now wrap within its available space.

## Handoff and review

Run `node --test test/e2e/design-handoff-contract.test.mjs test/e2e/design-review-benchmark.test.mjs`. The selected preview accepts matching data for either component target. Wrong variants, screen directories and altered data hashes fail validation. Artifact closure requires the HTML and five data files. Legacy handoffs can omit the package.

The same 33-case corpus uses `loadBaselineDetectors({commit})` for 1.1.8, 1.2.0 and 35917d36 and `loadCurrentDetectors()` for the candidate. The two releases lack these detectors. The internal baseline verifies 5 of 18 deterministic labels. The candidate verifies 18 of 18, with 9 checked clean cases, no false positives and 6 correct insufficient-evidence cases. Six judgement labels remain unscored. This measures fixture guards, not human or model review ability. A separate mutation checks the 24 and 25 character boundary against the actual handoff renderer.
