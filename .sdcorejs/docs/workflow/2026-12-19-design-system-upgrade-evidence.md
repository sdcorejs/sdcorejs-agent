# Design system upgrade - evidence

For the corrections after the review at `8437de61`, see the
[issue #157 results and 105 viewport captures](pr-156/README.md).
The counts in the original test runs below describe the earlier snapshot.

Evidence record for TASK-019 (AC-023) of the approved plan
`.sdcorejs/plans/workflow/2026-12-19-01-28-design-system-upgrade.md`
(`sha256:v1:de7dc89e773e042ead9c2f881a4dbd0f192307f0117e1bb224f1c8333d86ac6b`).

| Artifact | Path | Approval hash |
|---|---|---|
| Spec | `.sdcorejs/specs/workflow/2026-12-19-00-37-design-system-upgrade.md` | `sha256:v1:e0b8853d917a43b79c2ff7035f4d3eed229af599553d49331a28ce104818387e` |
| Architecture | `.sdcorejs/architecture/workflow/2026-12-19-01-10-design-system-upgrade.md` | `sha256:v1:b3228491995daf9f7e28888173ce457210e872f0dc44b02b915a087c3851a3a7` |
| Plan | `.sdcorejs/plans/workflow/2026-12-19-01-28-design-system-upgrade.md` | `sha256:v1:de7dc89e773e042ead9c2f881a4dbd0f192307f0117e1bb224f1c8333d86ac6b` |
| Coverage matrix | `.sdcorejs/docs/workflow/2026-12-19-design-system-upgrade-coverage.md` | durable record (AC-020) |
| Independent review | `.sdcorejs/docs/workflow/2026-12-19-design-system-upgrade-review.md` | durable record (AC-021) |

Branch `feat/design-system-upgrade`, based on `35917d36`. The pull request is
not opened: the owner asked for a pushed branch to inspect on another machine.
The AC checklist below is the checklist the final pull request carries.

## Issues

| Issue | Workstream | Acceptance criteria |
|---|---|---|
| #153 | Epic | AC-001 to AC-024 |
| #147 | Theme tokens v2 and block foundation | AC-001 to AC-005, AC-011, AC-012 |
| #148 | Ops portal templates and domain packs | AC-007, AC-008 |
| #149 | Dashboards and charts | AC-006, AC-009 |
| #150 | Website landing sections and pages | AC-010 |
| #151 | Review rubric v2 and finding v2 | AC-015 to AC-018 |
| #152 | Review benchmark | AC-019 |

AC-013, AC-014 and AC-020 to AC-024 are integration criteria owned by the epic.

## Acceptance criteria checklist

| AC | Status | Evidence |
|---|---|---|
| AC-001 | pass | `test/e2e/design-tokens.test.mjs` |
| AC-002 | pass | `test/e2e/design-themes.test.mjs` (theme distance, contrast 4.5:1, high-contrast 7:1) |
| AC-003 | pass | `test/e2e/design-themes.test.mjs` (`deriveTheme`, DTCG and CSS import) |
| AC-004 | pass | `test/e2e/design-render-template.test.mjs`; gallery theme swap and comparison rows in `test/e2e/design-visual-browser.mjs` |
| AC-005 | pass | `test/e2e/design-foundation.test.mjs`, `test/e2e/design-selection-v2.test.mjs` |
| AC-006 | pass | `test/e2e/design-charts.test.mjs` |
| AC-007 | pass | `test/e2e/design-ops-templates.test.mjs` |
| AC-008 | pass | `test/e2e/design-ops-templates.test.mjs` (pack content and cross-screen consistency) |
| AC-009 | pass | `test/e2e/design-dashboard-templates.test.mjs` |
| AC-010 | pass | `test/e2e/design-landing-templates.test.mjs`; first-viewport CTA in `test/e2e/design-visual-browser.mjs` |
| AC-011 | pass | `test/e2e/design-advisor.test.mjs` |
| AC-012 | pass | `test/e2e/design-handoff-contract.test.mjs`, `test/e2e/design-render-template.test.mjs` |
| AC-013 | pass | `test/e2e/design-thumbnails.test.mjs`; gallery filters in `test/e2e/design-visual-browser.mjs` |
| AC-014 | pass | `test/e2e/design-visual-browser.mjs` at 1440, 768 and 390 |
| AC-015 | pass | craft gate in `test/e2e/design-visual-browser.mjs` |
| AC-016 | pass | `test/e2e/design-review-v2.test.mjs`, `test/e2e/design-visual-browser.mjs` |
| AC-017 | pass | `test/e2e/design-review-v2.test.mjs` |
| AC-018 | pass | `test/e2e/design-review-v2.test.mjs` |
| AC-019 | pass | `npm run test:e2e:design-benchmark` |
| AC-020 | pass | `test/e2e/design-coverage-matrix.test.mjs` |
| AC-021 | pass | independent review record |
| AC-022 | partial | local gates pass; Linux CI runs only on a pull request (see Not verified) |
| AC-023 | partial | issues and this record exist; the pull request is left to the owner |
| AC-024 | pass | `test/e2e/design-visual-library.test.mjs` and the existing selection and handoff tests |

## Verification

Final gate on the integrated working tree (Windows 11, Node 26), after the
last library edit and the thumbnail recapture at library revision
`sha256:10603b6ff1f6456c40138e9780ad44ba48518842dfc385ee28f1a49182a86081`:

| Command | Result |
|---|---|
| `npm run sync:skills` | exit 0 |
| `npm run check:skills` | exit 0 |
| `npm run check:text-hygiene` | exit 0, 4,248 files |
| `npm run check:executable-references` | exit 0 |
| `npm run test:e2e:design-library` | 354 pass, 0 fail |
| `npm run test:e2e:uiux` | 95 pass, 0 fail |
| `npm run test:e2e:design-benchmark` | 10 pass, 0 fail |
| `node --test test/e2e/design-*.test.mjs` | 419 tests; 418 pass before the thumbnail recapture, the one failure being the stale thumbnail check, which passes after it |
| `node test/e2e/design-visual-browser.mjs` | passed, 3,608 assertions, 0 remote requests, 0 script errors, every craft score 2 at 1440, 768 and 390 |
| `npm run test:e2e:repository` | 2,026 tests: 2,006 pass, 7 fail (environment, listed below), 13 skipped |
| Design router size | 8,135 bytes (limit 8,192) |
| `package-lock.json` | unchanged against `35917d36` |
| `package.json` | test registration only |

Mutation checks ran for each repair: every mutant listed in the review record
was caught by its intended test.

## Benchmark

Deterministic corpus of 33 cases (9 clean, 18 defect, 6 insufficient
evidence) under `authoring/evals/design-review-benchmark/`, corpus hash
`db7bee3171a9a99d7200cfd74e52b40890c4b115893ca875020e0d513b482d70`.
`npm run test:e2e:design-benchmark`: 10 tests, 10 pass.

| Measure | Baseline `35917d36` | This branch |
|---|---|---|
| Clean cases checked and correct | 0/9 (9 unchecked) | 9/9 |
| Raw and verified defect recall | 5/18 | 18/18 |
| Defect false positives | 3 | 0 |
| Insufficient-evidence accuracy | 4/6 | 6/6 |

Issue #157 adds verified recall alongside the original PC-010 label matches.
The historical baseline lacks a detector for all nine clean design inputs.
Neither revision raised a false positive on them. The current clean checks
cover feasibility only. All 33 full review verdicts remain `not-verified`.

## Review rounds

Every work unit had a contract review (Stage A) and a separate quality review
(Stage B) by fresh reviewers, owner-scoped repair and a new reviewer after each
repair.

The full record, with every finding and its disposition, is
`.sdcorejs/docs/workflow/2026-12-19-design-system-upgrade-review.md`.

| Round | Findings | Result |
|---|---|---|
| Phase 2 Stage A and B, five units | per unit | all units passed after owner repair; re-verify rounds: Dashboard 4, Ops 2, Landing 2 |
| Phase 4 blind UX | 30 | re-verified in Phase 5 |
| Phase 4 blind visual/a11y | 25 | re-verified in Phase 5 |
| Phase 5 UX re-review | 21 fixed, 4 partly, 4 not fixed, 1 not applicable; 14 new | new findings repaired and mutation-checked |
| Phase 5 visual re-review | 13 fixed, 10 partly, 2 not fixed; 7 new | new findings repaired and probe-checked |

No blocker was found in any round. After the Phase 5 repairs no important or
major finding is open; what remains is listed under Known limits or kept as a
taste note.

## Mocks and fixtures

- Content packs are fictional: company names, people, `.example` addresses,
  phone numbers in the 555-01xx range and identifiers that fail their checksums.
- Benchmark cases are deterministic fixtures generated from the live catalog;
  no model call runs in CI. Live model runs stay optional and separately
  authorized.
- Browser checks use a local Chromium (Playwright) with every network request
  blocked and counted.

## Known limits

- Dashboards: the floor is a 390px viewport and a 280px chart figure; chart
  names are capped at 32 characters; grouped bars print values only for 8 bars
  or fewer. Grouped bars and keys now share patterns as well as colour, with
  a table alternative.
- Attention rails show three whole items with "Showing 3 of N"; a compact rail
  can leave up to 175px under its last item, and in high-contrast at 1400-1480
  the rail is up to 49px taller than the cards beside it. At 1024 rails stack.
- Some system fonts ignore `tabular-nums` (editorial, forest-canopy, minimal).
- Phone tables scroll sideways inside a labelled, focusable region. Chromium
  does not scroll a partly visible control into view on focus, so 10 of 426
  table controls at 390 keep a ring on three sides until the table is scrolled.
- Web forms: sent and failed outcomes are listed in handoff `states.json` as
  `to-design` and are not drawn. Form-first is not in the first viewport at
  1024 or on phones. The hero call to action misses the first viewport at
  320x640 in 62 of 150 page and theme combinations and at 1024x768 in 2 of 150.
- Three web pages share the window-screen hero art; lead-gen has no hero art.
- Row-level destructive triggers (role member Remove) carry their consequence
  but no drawn confirm; handoff `destructive_actions` marks that step
  `to-design`.
- The `<details>` menu does not close on Escape; that behaviour is FE-owned.
- The craft measure does not count `summary` as a control.
- Legacy pattern templates (22 families, 42 variants) are frozen by the plan,
  including the wizard footer order and settings navigation. A change pushed in
  `6c26baf6` to `render-pattern.mjs` and `sample-content.json` was reverted
  to the base content because those files are outside the approved scope.
- Legacy component-map rows are `candidate` or `unknown`; chart rows are
  `new`.
- Benchmark verdicts are computed from fixtures and are not browser-verified.

## Not verified

- Linux CI: the `ci.yml` workflow runs on pull requests and on `main`, so it
  has not run for this branch. The local gates ran on Windows (Node 26).
- Screen-reader output was not recorded with an assistive technology; the
  accessibility evidence is the Chromium accessibility tree and static checks.

## Environment failures (not regressions)

The repository suite ran on Windows 11 with Node 26. These seven failures come
from the local environment; the same failures appeared in the Phase 1 run on
this machine, and none involves a file changed on this branch:

- `adlc-workflow`, `memory-capture`: symlink creation needs privileges
  (EPERM).
- `memory-git-roundtrip`: CRLF line endings from the Windows Git checkout.
- `tag-release` (3): no Python 3 launcher, so the release archive is not
  built and the `tar`/gzip check reads an empty file; Git clone path length
  limits for the Claude install documentation check.
- `communication-economy` (1): the FETCH_HEAD checkout hits the Windows path
  length limit.

## Scope notes

- `VALIDATION.md` and `.sdcorejs/summary.md` are outside the plan's allowed
  paths. The approved edits to `skills/shared/workflow/review.md` (+152 bytes,
  the rubric link) and `package.json` (test registration) made the
  communication-economy row and the summary freshness check stale, so both were
  refreshed under the owner's instruction to fix issues found. No other content
  changed in them.
- `render-pattern.mjs` and `sample-content.json` were restored to base
  `35917d36` (see Known limits).
