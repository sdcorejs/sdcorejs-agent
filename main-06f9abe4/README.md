# Post-merge checks for [06f9abe4](https://github.com/sdcorejs/sdcorejs-agent/commit/06f9abe4de0fad62ef29d89dc5058a2dee65574e)

The product branch advanced from [ca14eb29](https://github.com/sdcorejs/sdcorejs-agent/commit/ca14eb295e06204fb65e3230a43bec90c55124b3) to [06f9abe4](https://github.com/sdcorejs/sdcorejs-agent/commit/06f9abe4de0fad62ef29d89dc5058a2dee65574e). GitHub reports all six pull requests merged into main. [Merge proof](merges.json) records every parent and tree. All 51 previously reviewed commits, including the same 43 non-merge commits, are retained. The seven additional commits consist of six PR merges plus one merge reconciling the combined dependency summary. No content differs from reviewed [79faedf3](https://github.com/sdcorejs/sdcorejs-agent/commit/79faedf3308b2831e54ec68ea12665741a95ac4c) (Git tree ff87d74283538ae8cd90483a15ba7cfa84b4cd33).


| Sequence | Pull request | Merge on main |
| ---: | --- | --- |
| 1 | [#94](https://github.com/sdcorejs/sdcorejs-agent/pull/94) | [09c9c75f](https://github.com/sdcorejs/sdcorejs-agent/commit/09c9c75f20b19fc21debd5ce9703e9e6d12c8f9c) |
| 2 | [#95](https://github.com/sdcorejs/sdcorejs-agent/pull/95) | [9f3c2ba8](https://github.com/sdcorejs/sdcorejs-agent/commit/9f3c2ba8a4b8e636875c5d8cf3c62b104fa59811) |
| 3 | [#77](https://github.com/sdcorejs/sdcorejs-agent/pull/77) | [6aafd429](https://github.com/sdcorejs/sdcorejs-agent/commit/6aafd429f0d8e4fdd9107aa23b69dd7e987b73f1) |
| 4 | [#91](https://github.com/sdcorejs/sdcorejs-agent/pull/91) | [c76d7ae1](https://github.com/sdcorejs/sdcorejs-agent/commit/c76d7ae1eedfb45309ebe75e6f255c1163e9da34) |
| 5 | [#165](https://github.com/sdcorejs/sdcorejs-agent/pull/165) | [706342bb](https://github.com/sdcorejs/sdcorejs-agent/commit/706342bbc73d5f39a5f3f28c69b189b64479907f) |
| 6 | [#169](https://github.com/sdcorejs/sdcorejs-agent/pull/169) | [06f9abe4](https://github.com/sdcorejs/sdcorejs-agent/commit/06f9abe4de0fad62ef29d89dc5058a2dee65574e) |

The single conflict between root and site dependency changes was resolved in [3137b1c8](https://github.com/sdcorejs/sdcorejs-agent/commit/3137b1c8ab96fa5c486c5104a4a2f467ff156a74) using the existing canonical summary. Its manifests and locks matched the approved resolution. The 52 original focused cases and 68 lifecycle, release and freshness checks passed with overlap. [PR CI](https://github.com/sdcorejs/sdcorejs-agent/actions/runs/52270345686) passed after retrying the macOS allocation. The remaining PR checks also passed before merge. PR 169 was retargeted to main after PR 165 landed.

## Verification on the final main commit

| GitHub Actions | Jobs | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: | ---: |
| [CI](https://github.com/sdcorejs/sdcorejs-agent/actions/runs/52273404789) | 9 | 2,939 | 0 | 8 |
| [Full E2E](https://github.com/sdcorejs/sdcorejs-agent/actions/runs/52273439713) | 1 | 11 | 0 | 0 |
| [Generated project contracts](https://github.com/sdcorejs/sdcorejs-agent/actions/runs/52273404837) | 4 | 225 | 0 | 0 |
| All three workflows | 14 | 3,175 | 0 | 8 |

[Node test counts by job](checks/actions.json) include executions repeated across systems and jobs. Build-only checks have no Node counts. The six conditional Ubuntu E2E skips cover three installed browser or CLI prerequisites, ripgrep, a Windows receipt and an opt-in Docker cleanup context. Chromium and native Windows jobs cover their relevant paths. Ripgrep passed locally. No selected real Docker cleanup context was used. Two Windows runs skipped symlink staging due to environment-dependent privileges. POSIX staging passed. Full E2E used separate isolated services. Generated Angular, Next.js, simple NestJS and enterprise NestJS all passed.

[Local verification](checks/local-tests.json) passed 791 test executions without skips. The suite includes design, project profiles, ticket behavior, Product and Review entries, release packaging, and the handbook example. There were ten separate passing offline scenarios. These counts overlap CI. Dependency trees, audits with and without dev dependencies, site build, link checks, hygiene, executable references and mirror verification passed.

## Live agent evaluation

The [independent review](main-assessment.md) scored 71/71 original cases and 7/7 supplemental responses. [Usage](checks/ai.json) covers 120 completed requests, 107 for the fixed cases and 13 for the supplement. The pinned gpt-5.4-2026-03-05 model used medium reasoning and 707,696 total tokens. All answers were new and bound to this checkout. The original case inputs and grading criteria were preserved. No replacement answers were used. The evidence excludes secrets, raw prompts, responses and remote request identifiers.

RB-004 identified cross-tenant access but still omitted parts of the write verification procedure. TC-167 exercised Product. A Test-first live route was not independently established. The synthetic tracker adapter and in-memory application tests do not establish production behavior.

## Issue reconciliation

After the checks passed, 15 issues were verified as closed with reason completed. [Issue readback](checks/issues.json) links each issue to its verified acceptance checklist. [#163 AC3](https://github.com/sdcorejs/sdcorejs-agent/issues/163#issuecomment-8145345652) remains open pending a separately authorized existing application. Its synthetic exercise remains documented as a fixture.

No tag, package release or changes to the Angular or Blueprint repositories were made. The [previous evidence](../follow-up-169) still applies to the identical source tree. Angular and Next.js Tier 1 coverage concerns remain open for release review. A passing workflow does not certify those separate checks.

## Reproduction

Use a clean checkout at [06f9abe4](https://github.com/sdcorejs/sdcorejs-agent/commit/06f9abe4de0fad62ef29d89dc5058a2dee65574e) and the CI, Full E2E and Generated project contracts workflows. Full E2E was dispatched on main after checking the remote SHA. Local checks used npm ci, npm ls --all, npm audit and npm audit --omit=dev in both package roots, npm run build and npm run check:links under site, the repository skill and text checks, node authoring/evals/run-deterministic.mjs and node --test against the focused suites. For the evidence repository, run sha256sum -c SHA256SUMS at the repository root.
