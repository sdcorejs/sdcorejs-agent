# Preview and handoff regression evidence

[Issue #157](https://github.com/sdcorejs/sdcorejs-agent/issues/157) · [Review at 8437de61](https://github.com/sdcorejs/sdcorejs-agent/pull/156#issuecomment-7876499879) · [Capture widths and SHA-256 digests](captures.json)

Windows x64, Node v26.12.0, Playwright with Chromium 160.0.8195.19, 1000 CSS px viewport height. All records, quotes, amounts and user names are fictional catalog fixtures. The live document uses a local test session. No production service, account or credentials were used.

## Results

- F01, F03, F04, F09, F10. The browser run passed 3649 checks with no external request or page script error. The state switch checks compare rendered header, filter and toolbar HTML against fresh renders. The two comparison documents each expose one main landmark and no page overflow with Markdown open.
- F02, F05. The 15 theme exports use sRGB components including shadow colors. Importing the exported JSON restores the palette and elevation. The #daa66b brand probe uses the unrounded contrast ratio.
- F06 to F08. The handoff rejects four unsupported variant/modifier pairs and hides form states with no matching actions or error fields. All 13 brief fixtures met the pairwise layout or theme distance rule. All 19 options matching a default theme, variant and sample resolved a verified thumbnail. Other themes require their own captures.
- F11, F12. All 53 sample designs rebuilt from the serialized design file with identical bytes and hashes for all six files. The same check passed in 48 additional inline-theme combinations, including a derived brand. Non-form saving states omit form outcomes.
- F13. Verified recall was 18/18, against 5/18 on the frozen revision. Nine current clean controls checked feasibility only. The baseline left all nine unchecked. All 33 complete review verdicts remain unverified. The gate rejects a match downgraded to unverified.
- F14. Embedded design fragments contain no script. Standalone preview and gallery documents use fixed inline scripts bound to CSP hashes.

## Screen captures

Open a width for the relevant viewport or component crop. The browser gate writes 85 captures with a repair- prefix. The 20 supplementary captures cover the alternate brand band and the three ERP option buttons. The browser run uses the shipped design content packs, the lead-gen form-first sample with a derived brand, the sales dashboard with literal HTML-like label text and the approve-requests ERP brief.

| Observation | Desktop | Small desktop | Tablet | Phone | Narrow phone |
|---|---|---|---|---|---|
| The heading reads Discount approval. The quote command and pending badge are gone. | [1440](op-approval-inbox-empty-1440.jpg) | [1024](op-approval-inbox-empty-1024.jpg) | [768](op-approval-inbox-empty-768.jpg) | [390](op-approval-inbox-empty-390.jpg) | [320](op-approval-inbox-empty-320.jpg) |
| Returning to data restores the request title, waiting badge and Open quote command. | [1440](op-approval-inbox-data-1440.jpg) | [1024](op-approval-inbox-data-1024.jpg) | [768](op-approval-inbox-data-768.jpg) | [390](op-approval-inbox-data-390.jpg) | [320](op-approval-inbox-data-320.jpg) |
| The loading panel replaces the request details. The page action is disabled. | [1440](op-approval-inbox-loading-1440.jpg) | [1024](op-approval-inbox-loading-1024.jpg) | [768](op-approval-inbox-loading-768.jpg) | [390](op-approval-inbox-loading-390.jpg) | [320](op-approval-inbox-loading-320.jpg) |
| The denial message replaces the decision panel. Header actions are hidden. | [1440](op-approval-inbox-permission-denied-1440.jpg) | [1024](op-approval-inbox-permission-denied-1024.jpg) | [768](op-approval-inbox-permission-denied-768.jpg) | [390](op-approval-inbox-permission-denied-390.jpg) | [320](op-approval-inbox-permission-denied-320.jpg) |
| The error panel offers recovery. Download invoice and Update order are disabled. | [1440](op-record-error-1440.jpg) | [1024](op-record-error-1024.jpg) | [768](op-record-error-768.jpg) | [390](op-record-error-390.jpg) | [320](op-record-error-320.jpg) |
| The open gallery card disables Delegate approvals and the Search field. Returning to data preserves the typed query. | [1440](gallery-loading-1440.jpg) | [1024](gallery-loading-1024.jpg) | [768](gallery-loading-768.jpg) | [390](gallery-loading-390.jpg) | [320](gallery-loading-320.jpg) |
| Expanded Markdown wraps within the static comparison. The host owns the single main landmark. | [1440](static-markdown-1440.jpg) | [1024](static-markdown-1024.jpg) | [768](static-markdown-768.jpg) | [390](static-markdown-390.jpg) | [320](static-markdown-320.jpg) |
| The live comparison Markdown wraps inside the available width under one main landmark. | [1440](live-markdown-1440.jpg) | [1024](live-markdown-1024.jpg) | [768](live-markdown-768.jpg) | [390](live-markdown-390.jpg) | [320](live-markdown-320.jpg) |
| October has a solid fill. November uses a diagonal texture in both the key and the marks. | [1440](grouped-none-1440.jpg) | [1024](grouped-none-1024.jpg) | [768](grouped-none-768.jpg) | [390](grouped-none-390.jpg) | [320](grouped-none-320.jpg) |
| The key and the November bars retain matching diagonal hatching in forced colors. | [1440](grouped-active-1440.jpg) | [1024](grouped-active-1024.jpg) | [768](grouped-active-768.jpg) | [390](grouped-active-390.jpg) | [320](grouped-active-320.jpg) |
| Win rate shows the angle brackets in the points label as text. | [1440](kpi-1440.jpg) | [1024](kpi-1024.jpg) | [768](kpi-768.jpg) | [390](kpi-390.jpg) | [320](kpi-320.jpg) |
| The derived brand color is applied to the primary action on the lead form page. | [1440](brand-1440.jpg) | [1024](brand-1024.jpg) | [768](brand-768.jpg) | [390](brand-390.jpg) | [320](brand-320.jpg) |
| How it works uses #966125 on #eff1f4. The measured ratio is 4.601 to 1. | [1440](brand-alternate-1440.jpg) | [1024](brand-alternate-1024.jpg) | [768](brand-alternate-768.jpg) | [390](brand-alternate-390.jpg) | [320](brand-alternate-320.jpg) |
| The queue presents the pending row command status and hides row actions. | [1440](saving-table-1440.jpg) | [1024](saving-table-1024.jpg) | [768](saving-table-768.jpg) | [390](saving-table-390.jpg) | [320](saving-table-320.jpg) |
| The detail pane displays the pending command beside the selected record. | [1440](saving-split-1440.jpg) | [1024](saving-split-1024.jpg) | [768](saving-split-768.jpg) | [390](saving-split-390.jpg) | [320](saving-split-320.jpg) |
| Disabled checkboxes preserve the role selections during the update. | [1440](saving-matrix-1440.jpg) | [1024](saving-matrix-1024.jpg) | [768](saving-matrix-768.jpg) | [390](saving-matrix-390.jpg) | [320](saving-matrix-320.jpg) |
| The busy form retains submitted field values and disables editing. | [1440](saving-compact-1440.jpg) | [1024](saving-compact-1024.jpg) | [768](saving-compact-768.jpg) | [390](saving-compact-390.jpg) | [320](saving-compact-320.jpg) |
| The recommended list and decision panel uses Enterprise with the ERP sample. | [1440](advisor-1-1440.jpg) | [1024](advisor-1-1024.jpg) | [768](advisor-1-768.jpg) | [390](advisor-1-390.jpg) | [320](advisor-1-320.jpg) |
| The single request direction names its arrangement and Minimal theme. | [1440](advisor-2-1440.jpg) | [1024](advisor-2-1024.jpg) | [768](advisor-2-768.jpg) | [390](advisor-2-390.jpg) | [320](advisor-2-320.jpg) |
| The third option identifies the Data Dense alternative for the list layout. | [1440](advisor-3-1440.jpg) | [1024](advisor-3-1024.jpg) | [768](advisor-3-768.jpg) | [390](advisor-3-390.jpg) | [320](advisor-3-320.jpg) |
| Loading retains the inactive stale option. Selecting data enables it and shows the stale notice when checked. | [1440](dashboard-stale-1440.jpg) | [1024](dashboard-stale-1024.jpg) | [768](dashboard-stale-768.jpg) | [390](dashboard-stale-390.jpg) | [320](dashboard-stale-320.jpg) |

## Reproduction and limits

Run `npm run test:e2e:design-browser -- <new-output-directory>` with SDCOREJS_PLAYWRIGHT_MODULE and SDCOREJS_CHROMIUM_PATH set. Run `node --test "test/e2e/design-*.test.mjs" test/e2e/visual-craft.test.mjs` for the contract checks. Run `npm run test:e2e:uiux` for the UI/UX rules.

Forced colors use browser emulation. Physical devices, other browser engines, OS-level high contrast, screen readers and real API submissions were outside this run. The benchmark checks deterministic rules on a labelled corpus and cannot certify a full design review.
