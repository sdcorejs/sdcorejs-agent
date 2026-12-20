---
artifact_id: visual-craft-evidence-20261206
artifact_kind: execution-doc
change_ref: visual-craft-20261205
source_spec: .sdcorejs/specs/workflow/2026-12-05-19-30-visual-craft.md
source_architecture: .sdcorejs/architecture/workflow/2026-12-05-22-03-visual-craft.md
source_plan: .sdcorejs/plans/workflow/2026-12-06-08-55-visual-craft-r4.md
commit_policy: with-change
owner: integration-owner
owner_repository_id: github.com/sdcorejs/sdcorejs-agent
track: workflow
stack_profile: markdown-skill-pack
observed_at: 2026-12-06T16:13:15.646Z
---

# Visual craft manual evidence (AC-011)

This is the dated TASK-014 record for AC-011. AC-011 requires each reference
screen to score at least 14 of 16 on the visual craft rubric, with captures
attached, and to be compared with the reference boards on the canvas. It is a
record of one execution, not a current-state index.

Captures are local-only under `.sdcorejs/tmp/` and are not committed:

- `.sdcorejs/tmp/visual-craft-ac011-r0/`: baseline captures and measurements
  before the polish round.
- `.sdcorejs/tmp/visual-craft-ac011/`: final captures, `ac011-measured.json`
  and `ac011-scored.json`.
- `.sdcorejs/tmp/visual-craft-ac011r1-states/` and
  `.sdcorejs/tmp/visual-craft-ac011r1b-extra/`: state captures (empty,
  no-results, error, permission-denied) plus op-list `summary`, op-wizard and
  web-product.

## Method

- Renderer: `createPatternPreview` and `renderPatternDocument` with default
  content; Chromium 153.0.8010.12 headless; full-page captures.
- Widths: the plan names 1440px and 390px, while the spec and VAL-009 name
  1280px and 390px. All three widths were captured and scored.
- Screens: the plan lists `op-list-standard`, `op-dashboard-overview` and
  `op-form-sections`. The spec's AC-011 also names op-detail, so
  `op-detail-overview` was scored too.
- Measured dimensions come from `collectCraftRecords` and `scoreCraft` in
  `_refs/shared/visual-craft.mjs`. Judgement dimensions follow
  `_refs/shared/review-visual-craft.md`. `combineCraftScore` produced the
  totals: a mixed dimension takes the lower of its measured and judged score,
  and any trope caps the total at 13.
- The canvas boards (`ListTemplate`, `DashboardTemplate` and `FormTemplate`
  from the published design canvas) were captured at their authored 1440px
  width without the canvas runtime, with remote fonts blocked. Data bindings
  therefore show `{{...}}` placeholders; layout, hierarchy and control
  vocabulary were compared, not data. The canvas has no detail board.

## Results

Final library revision:
`sha256:d6d3fe3736ee870df8c47d6a76fca539b55e687312e92eb5a7066688ffdaefb5`.

Every screen at every width measured 2 on typography, spacing, alignment,
color, hierarchy-action (measured part) and consistency. There were no failed
metrics, no horizontal overflow, no script errors and no remote requests.

| Screen | Baseline (r0) | Final (round 1) | Verdict |
|---|---:|---:|---|
| `op-list-standard` | 14 | 15 | craft-ready |
| `op-dashboard-overview` | 14 | 16 | craft-ready |
| `op-form-sections` | 13 (trope `filler-subtitle`) | 15 | craft-ready |
| `op-detail-overview` | 13 (trope `filler-subtitle`) | 16 | craft-ready |

Scores were the same at 1280, 1440 and 390px. AC-011 is met after one polish
round, within the two-round limit.

### Judgement detail (final)

- `op-list-standard`: hierarchy-action 2, data 2, content 1.
  - Hierarchy: one primary, "New request".
  - Data: status uses tone, label and dot. Empty, no-results and error states
    each give a next action, and the search toolbar now stays in place.
  - Content: the subtitle states real counts. Rows have no owner or due date,
    hence content 1.
- `op-dashboard-overview`: hierarchy-action 2, data 2, content 2.
  - Hierarchy: one primary, "Assign requests".
  - Content: the period and baseline are stated. KPIs carry unit, delta and
    period, and agree with the rows. The cards name records, dates and owner
    roles.
- `op-form-sections`: hierarchy-action 2, data 1, content 2.
  - Hierarchy: the primary is "Save changes", with an outline Cancel.
  - Content: contextual title and due date. One section has no subtitle and
    the other has one help line.
  - Data 1: Status is edited as a free-text input rather than as a status
    control.
- `op-detail-overview`: hierarchy-action 2, data 2, content 2.
  - Content: a record title and an owner role. Metric tiles carry unit and
    period. Description, latest activity and next step are real content.

### Polish round 1 (owner-scoped repair of unit U-B)

Baseline findings:

- Form and detail reused the list heading and its "New request" primary.
- Both printed a generic subtitle under every section heading.
- Dashboard KPIs had no unit, period or delta, and its cards were filler.
- The list's no-results state dropped the search toolbar.

The repair stayed inside the approved TASK-009 to TASK-012 paths. Changes:

- Section `body` is now optional in the preview schema and renderers.
- Per-pattern sample content was added for op-form, op-detail and op-wizard,
  and rewritten for op-dashboard.
- The default subtitle and metrics now agree with the default rows.
- The search toolbar stays visible in every state except permission-denied.
- The heading subtitle shows only in data and no-results.

Reviews and verification:

- Stage A failed once (the default subtitle contradicted the default metrics
  on op-list `summary`), was repaired, and then passed.
- Stage B passed. A small test-hardening repair followed (strict tag balance,
  catalog-wide iteration, single-toolbar guard), and both stages passed again.
- Library suite: 35/35.
- Browser suite: passed, 1514 assertions.
- The 42 thumbnails were recaptured and promoted at the final revision.

## Comparison with the canvas boards

The canvas boards remain the aesthetic target (A-003). The previews now meet
the rubric bar but are intentionally simpler illustrative patterns.

Recorded deviations:

- List:
  - The canvas has breadcrumbs, tabs with counts, filter chips, bulk
    selection, numbered pagination, and Priority, Assignee and Due columns.
  - The preview has one search toolbar and four columns, without owner or due
    (content 1).
- Dashboard:
  - The canvas has a period segmented control, an opened-versus-resolved
    chart, per-team load bars and a needs-attention table with SLA.
  - The preview uses KPI tiles, a record table and three content cards; no
    chart.
- Form:
  - The canvas uses a two-column section layout (label and help on the left),
    select and segmented controls, inline validation, attachments and a sticky
    footer with a draft status and a "Save draft" secondary.
  - The preview uses single-column cards with text inputs only, and Status is
    a text input (data 1).
- Detail: there is no canvas board; it was scored against the rubric only.
- Delta valence:
  - Dashboard and detail deltas convey good versus bad through tone color
    beside a signed value.
  - Valence is not spelled out in text. This is a known limitation recorded
    earlier.

### Rubric observation

The canvas form board puts a short help line under every section heading
("Decides the queue, the SLA and who is notified."). A literal reading of the
`filler-subtitle` trope and of UX-CRAFT-06 ("a subtitle under every
work-surface heading") would flag it, although that help is contextual, not
filler. A follow-up could state that the trope targets generic descriptive
subtitles, not field-group help in a labelled form layout.

## Follow-ups (non-blocking)

- The `.pp-hero p` rule in `styles.mjs` also matches metric meta inside the
  website hero mock. Web-product therefore uses plain count tiles.
- The op-form `line-items` variant shows "Update request REQ-104" above a
  table of other requests. op-tree and op-hierarchy inherit the request-count
  subtitle.
- Renderer and interaction each encode the toolbar and subtitle state rules.
  These could be emitted as data attributes, which would remove the
  source-regex guard tests.
- After Retry, focus falls back to the document body. The results count
  announces on every keystroke.
- The unit suite does not pin which seven variants render search; the browser
  suite does.
