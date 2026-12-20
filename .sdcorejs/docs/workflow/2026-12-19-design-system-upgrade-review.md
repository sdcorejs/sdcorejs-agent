# Design system upgrade - independent review

Durable review record for AC-021 of the approved plan
`.sdcorejs/plans/workflow/2026-12-19-01-28-design-system-upgrade.md`
(`sha256:v1:de7dc89e773e042ead9c2f881a4dbd0f192307f0117e1bb224f1c8333d86ac6b`).
The rubric is `_refs/shared/review-design-rubric.md`; every finding uses the v2
finding contract (evidence reference, viewport, state, severity, impact, fix,
re-verification step and classification).

## Method

- Reviewers were fresh agents with read-only instructions. None saw the author
  conversations; each received the plan, the rubric and the worktree only.
- Authors repaired only their own files. A different fresh reviewer re-verified
  each repair round. Shared foundation files (tokens, charts, render-shared,
  render-template, handoff, advisor, gallery) were repaired by the integration
  owner.
- Browser evidence came from a local Chromium with every network request blocked
  and counted (0 blocked requests in every run).
- Objective findings (measured defects) and taste findings are kept apart.
  Taste findings never block and are recorded as notes, not defects.

## Rounds

| Round | Scope | Reviewer focus | Outcome |
|---|---|---|---|
| Phase 2 Stage A | Theme, Ops, Dashboard, Landing, Review/Benchmark units | contract compliance against the plan task, allowed paths and AC | every unit passed after owner repair; Ops failed once (subtitle contradicted its metrics) and passed on re-check |
| Phase 2 Stage B | the same five units | quality: correctness, accessibility, tests, conventions | Theme and Review passed after repairs; Ops, Dashboard and Landing failed first and were repaired |
| Phase 2 re-verify | Dashboard x4, Ops x2, Landing x2 | fresh reviewer per repair round | final rounds clean apart from limits recorded below |
| Phase 4 blind UX | whole library: 52 templates, 23 packs, advisor, handoff, gallery | task completion, states, IA, copy, advisor honesty | 30 findings |
| Phase 4 blind visual/a11y | whole library, 15 themes, 5 widths, states and modifiers | contrast, targets, focus, reflow, forced colours, landmarks | 25 findings |
| Phase 5 UX re-review | the 30 Phase 4 UX findings plus a fresh pass | re-verify and new findings | 21 fixed, 4 partly, 4 not fixed, 1 no longer applicable; 14 new |
| Phase 5 visual re-review | the 25 Phase 4 visual findings plus a fresh pass | re-verify and new findings | 13 fixed, 10 partly, 2 not fixed; 7 new |
| Phase 5 repairs | owners of the Phase 5 findings | owner repair with mutation checks and browser probes | see dispositions |

Phase 5 visual re-review coverage: 10,228 page audits (53 designs x 19 theme
modes x 5 widths, plus states, modifiers, high-contrast reflow at 360/320 and
forced colours), 506 focus walks with 11,993 focus stops, and 1,140 header
loads. Across the whole sweep these measured zero: text below AA, high-contrast
text below 7:1, placeholder or input-boundary failures, horizontal scroll at
320, accessible-name and landmark issues, and missing focus indicators.

## Phase 4 UX findings (30)

| ID | Severity | Phase 5 verdict | Final disposition |
|---|---|---|---|
| UX-P4-01 | Important | fixed | per-profile state copy in catalogs and packs |
| UX-P4-02 | Important | fixed | denied state hides permissioned actions; loading disables controls |
| UX-P4-03 | Important | fixed | pack nav present on focused variants |
| UX-P4-04 | Important | fixed | pack screens use v2 templates (`op-records`, `op-record`, `op-record-form`); legacy patterns stay frozen |
| UX-P4-05 | Important | fixed | advisor reason names the real pack domain; ties are stated with their rule |
| UX-P4-06 | Medium | fixed | executive decision count consistent |
| UX-P4-07 | Medium | fixed | every required empty field flagged, with an error summary |
| UX-P4-08 | Medium | not fixed | limit: handoff `states.json` lists `form_outcomes` (submitted, submit-error) as `to-design`; the preview does not draw them |
| UX-P4-09 | Medium | fixed | ecommerce empty state scoped to products with recovery links |
| UX-P4-10 | Medium | partly | limit: form-first form is not in the first viewport at 1024 and on phones |
| UX-P4-11 to UX-P4-12 | Medium | fixed | - |
| UX-P4-13 | Medium | partly | limit: phone tables scroll sideways inside a labelled, focusable region |
| UX-P4-14 to UX-P4-20 | Medium/Minor | fixed | - |
| UX-P4-21 | Minor | partly | intended library rule: the highlighted plan repeats the page call to action |
| UX-P4-22 to UX-P4-24 | Minor | fixed | - |
| UX-P4-25 | Low | not fixed | thumbnails recaptured as the last library edit (see evidence record) |
| UX-P4-J1 | Low | partly | fixed in Phase 5: the decision panel is sticky on wide layouts and returns to normal flow below 56.25rem |
| UX-P4-J2 | Low | fixed | - |
| UX-P4-J3, UX-P4-J4 | Low/Info, taste | not fixed | taste notes, kept |
| UX-P4-J5 | Info | no longer applicable | - |

## Phase 4 visual/a11y findings (25)

| ID | Severity | Phase 5 verdict | Final disposition |
|---|---|---|---|
| VIS-01 to VIS-05 | Important | fixed | control-border token, matrix scroll padding, kanban card controls, 320 reflow |
| VIS-06 | Medium | partly | fixed: dashboard checkbox hit area 24px (44px on phones), drill and sort links at least 44px; ops nav links and period buttons at least 44x44 on phones |
| VIS-07 | Medium | fixed | - |
| VIS-08 | Medium | partly | fixed: forced-colours chart text now uses `CanvasText` with `!important`; 1,456 chart text nodes measured, 264 below 4.5:1 before and 0 after |
| VIS-09 | Minor | fixed | - |
| VIS-10 | Minor | partly | fixed: web outline buttons on tinted bands use `--pp-muted`; 580 edges measured, 0 below 3:1 (42-49 before) |
| VIS-11 | Minor | partly | fixed for the dashboard rail and the kanban boards (inline board padding; 2,004 Tab stops, 0 clipped rings); limit for phone table headers (below) |
| VIS-12 | Minor | partly | fixed with VIS-R-01 |
| VIS-13 | Minor | partly | fixed: rails show three whole items with "Showing 3 of N" and stack below a 26rem rail; 35,862 checks, 0 clipped |
| VIS-14, VIS-15 | Minor | fixed | - |
| VIS-16 | Minor | fixed in #157 | Grouped bars and keys share solid and patterned fills. The alternative data table remains available. |
| VIS-17 | Minor | not fixed | limit: system fonts in some themes ignore `tabular-nums` |
| VIS-18, VIS-19, VIS-21, VIS-23 | Minor/Low | fixed | - |
| VIS-20 | Minor | partly | fixed: busy submits use `aria-disabled` inside an `aria-busy` region and keep focus; shared hover rules skip `aria-disabled` |
| VIS-22 | Minor | partly | fixed: an open or comparison preview renders its content area as a named region, so the gallery keeps one `main` |
| VIS-24, VIS-25 | Info, taste | partly | taste notes: hero art varied for agency; enterprise and modern-saas remain close |

## Phase 5 new findings

| ID | Severity | Owner | Disposition |
|---|---|---|---|
| UX-R-01 | major | Dashboard | fixed with VIS-13 |
| UX-R-02 | major | Ops, integration owner | fixed: discard and reject actions use the danger kind with an inline confirm that names what is lost; archive offers undo; handoff `states.json` lists every destructive trigger with its pattern, consequence and whether the confirm step is drawn |
| UX-R-03 | minor | Dashboard, Ops | fixed: table rows follow the declared sort column and direction |
| UX-R-04 to UX-R-09, UX-R-13 | minor | Ops | fixed: focused empty title, breadcrumbs start at the nav item, denied copy never names the viewer's role, view-only reasons, calendar "Coming up" matches the grid, saving forms keep values and hide row commands, sticky phone save bar for the matrix |
| UX-R-10, UX-R-11, UX-R-12 | minor | integration owner | fixed: advisor variant notes, style-word scoring, single-action scoring, legacy templates only for briefs without a domain; 5/5 and 9/9 mutants caught |
| UX-R-14 | minor | integration owner | fixed: value labels assume a 16px rise; an at-target label sits 2px clear of the line; 23/23 chart mutants caught |
| VIS-R-01 | major | Ops | fixed without a new breakpoint: wrapping side rails and intrinsic choice grids; 900-1200 in 20px steps in 7 theme modes, 0 elements outside their panel |
| VIS-R-02 | major | Landing | fixed: nav wraps inside the header; 4,000 header checks from 900 to 1280, 0 overlaps |
| VIS-R-03 | minor | Ops | fixed: "Move to..., OPP-6111"; a test checks every ops control name contains its visible label |
| VIS-R-04 | minor | Landing | fixed: summary links at least 24px; 900 links, closest pitch 28px |
| VIS-R-05 | minor | Dashboard | fixed: labelled hit area, name "Select <item>"; 54,560 target checks, 0 failures |
| VIS-R-06 | minor, WCAG-exempt | - | note: the saving modifier dims option text on purpose |
| VIS-R-07 | taste | - | note: the phone ops nav takes 164-356px |

## Limits found by review

- Phone table headers: Chromium does not scroll a partly visible control into
  view on focus, so 10 of 426 table controls at 390 keep a ring on three sides
  until the table region is scrolled. Embedded preview fragments are script-free. Standalone
  interactive previews and galleries use fixed inline scripts authorized by
  a SHA-256 hash in the document CSP. They do not fetch external resources.
- Grouped-bar series by hue only (VIS-16); `tabular-nums` ignored by some
  system fonts (VIS-17).
- Form outcomes are handoff-only (UX-P4-08); form-first is not first on narrow
  widths (UX-P4-10).
- Row-level destructive triggers (role member Remove) are marked and described by
  their consequence, but the shared table draws no per-row confirm; the handoff
  marks that step `to-design`.
- The craft measure does not count `summary` as a control.

## Before and after

| Measure | Phase 4 | After Phase 5 repairs |
|---|---|---|
| Blocking findings | 0 | 0 |
| Important or major findings open | 10 (Phase 4) | 0 |
| Forced-colours chart text below 4.5:1 | 264 nodes | 0 |
| Web outline edges below 3:1 | 42-49 | 0 |
| Attention rails that clip an item | 8 at 1440 | 0 |
| Header nav collisions, 900-1280 | measured in 5 themes | 0 in 4,000 checks |
| Gallery `main` landmarks with a preview open | 2 | 1 |
