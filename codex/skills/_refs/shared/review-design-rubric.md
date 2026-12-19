# Design review rubric

Scores a design surface (a rendered `design.json` or template, an HTML preview, a frame or a
frame-note) on nine dimensions and sets a verdict. The [design review guide](review-design.md)
owns the review procedure; this rubric owns dimensions, surface profiles, evidence and the
finding template. `_refs/shared/design-review.mjs` scores and the shared `review-contract.mjs`
validates findings.

Review stays read-only: scoring never edits designs, code, tokens, conventions or artifacts, and
a score or verdict is design feedback, never approval.

## Evidence

- Review each required viewport: desktop 1440, tablet 768 and mobile 390 (CSS px).
- Review each declared state. Base states are `data`, `loading`, `empty`, `no-results`, `error`
  and `permission-denied`; the modifiers `validation`, `saving`, `read-only`, `conflict`, `stale`
  and `bulk-select` overlay `data` only.
- A dimension is `verified` only with a 0, 1 or 2 score and at least one evidence ref: the
  evidence ID of a redacted capture (such as `capture:orders-queue-desktop-data`) or a file
  anchor. A review cites captures by evidence ID; temporary capture paths under
  `.sdcorejs/tmp/` are never durable evidence.
- A dimension that was not checked is `NOT RUN` (`status: not-run`, `score: null`) and names its
  `reason`. `NOT RUN` is never a pass. No browser or capture means every rendered check is
  `NOT RUN`.
- Source alone can verify `feasibility` and token use; every other dimension needs a render or a
  frame, and a still frame proves only what it shows.

Each dimension result holds these fields and no others:

| Field | Content |
|---|---|
| `status` | `verified` or `not-run` |
| `score` | 0, 1 or 2 when `verified`; `null` when `not-run` |
| `evidence_refs` | evidence IDs or file anchors (up to 500 characters); one or more if verified |
| `aesthetic_notes` | optional taste notes that never change the verdict |
| `reason` | why it was not run: required when `not-run`; one line, up to 500 characters |

A `responsive` dimension that was not run, for example:

`{"status": "not-run", "score": null, "evidence_refs": [], "reason": "No browser for mobile."}`

## Profiles

| Dimension | ops | dashboard | web |
|---|---|---|---|
| task | required | required | required |
| hierarchy | required | required | required |
| consistency | required | required | required |
| dataviz-ia | required | required | with charts |
| accessibility | required | required | required |
| responsive | required | required | required |
| interaction | required | required | required |
| conversion | n/a | n/a | required |
| feasibility | required | required | required |

`ops` covers operational work surfaces (queues, approvals, records, calendars), `dashboard`
covers monitoring and analysis screens, and `web` covers public and landing pages. On `web`,
`dataviz-ia` applies only when the review declares that the page has a chart
(`has_charts: true`); otherwise a supplied `dataviz-ia` result is validated and ignored. An `n/a`
dimension never changes the verdict.

## Objective and aesthetic

- Objective: a defect against a requirement, an accepted token or convention, a rubric anchor or
  an accessibility floor, observable in the cited evidence. Objective findings use the
  `functional`, `accessibility` or `convention` classification and may block.
- Aesthetic: a preference that leaves the task, the accepted tokens and accessibility intact. It
  uses the `aesthetic` classification, stays Minor, Low or Info and never blocks.
- Aesthetic notes never change the verdict or the total; record them in `aesthetic_notes`.
- Accessibility is never a taste call.

## Dimensions

### task

- Criteria: the user finishes the screen's main task from its starting cue to a decision or next
  action, with every required value, label and action present.
- Evidence: a capture or frame per required viewport plus a task walk naming the region and the
  values used.
- 0: the task cannot finish: a required value, label or action is missing, or a step dead-ends.
- 1: the task finishes with an avoidable detour, an ambiguous label or an extra step.
- 2: the task finishes directly; every required value, label and next action sits in its region.
- Objective: a missing or unlabeled value, a missing next action, a dead end, content that
  contradicts the record (UX-FORM-STRUCTURE, UX-TABLE-WORKSPACE, UX-CRAFT-06).
- Aesthetic: a different but equally clear order of fields or columns.

### hierarchy

- Criteria: one page title (`h1`), region titles below it, one primary action per region and a
  reading order that follows the task.
- Evidence: a capture with the heading outline and the primary action count (probe P-ACTION).
- 0: no clear entry point, competing primary actions or a broken heading order hides the task.
- 1: one region ranks weakly or carries a second primary action.
- 2: headings, emphasis and primary actions follow the task order in every region.
- Objective: a skipped heading level, more than one primary action in a region, hero-size type on
  a work surface (UX-VISUAL-HIERARCHY, UX-CRAFT-02, UX-CRAFT-07).
- Aesthetic: a heavier or lighter title weight that keeps the same ranking.

### consistency

- Criteria: spacing, radius, type, color roles and components come from the theme and the
  accepted project conventions; one job uses one pattern.
- Evidence: craft metrics with capture provenance (P-SPACE, P-COMP) or the accepted token or
  convention cited by path.
- 0: off-scale values or competing variants for one job across the task region.
- 1: one metric misses within its tolerance band.
- 2: every value and component matches the accepted scale and conventions.
- Objective: a miss against an accepted token or convention (UX-VISUAL-TOKENS, UX-CRAFT-04,
  UX-CRAFT-08, UX-CRAFT-09).
- Aesthetic: a deviation from an observed value when no accepted token exists.

### dataviz-ia

- Criteria: data groups answer the screen's questions (KPI, trend, comparison, distribution,
  attention); each chart has a title, unit, period, baseline, text alternative and data table,
  and color is never the only channel.
- Evidence: the rendered chart markup (`role="img"`, title, description, data table) and the
  bound content values.
- 0: a chart misleads (truncated baseline, wrong proportion) or has no text alternative.
- 1: one chart lacks a unit, period or direct label, or one data group sits outside its task.
- 2: every chart and data group is labeled, proportional and has a text alternative.
- Objective: a missing unit, period, baseline or data table, a color-only legend, geometry out of
  proportion (UX-CHART-QUESTION, UX-CHART-INTEGRITY, UX-CRAFT-05).
- Aesthetic: another chart type that answers the same question as well; palette taste.

### accessibility

- Criteria: theme contrast floors, accessible names, visible focus, keyboard order, target size,
  status not by color alone and minimum text sizes.
- Evidence: a contrast measurement, accessibility tree or interaction trace; a still frame proves
  only visible defects.
- 0: a WCAG AA failure blocks a task: an unnamed control, contrast below the floor or a keyboard
  trap.
- 1: a non-blocking WCAG AA gap in one region.
- 2: no observed failure across the required viewports and states.
- Objective: every accessibility defect (UX-A11Y-CONTRAST, UX-A11Y-NAME, UX-A11Y-KEYBOARD,
  UX-A11Y-TARGET).
- Aesthetic: none; accessibility is never a taste call.

### responsive

- Criteria: the screen renders at every required viewport without horizontal page scroll,
  clipped text or a lost action; tables scroll inside their wrapper.
- Evidence: a capture at each required viewport with its overflow report.
- 0: horizontal overflow, clipped text or a lost primary action at a required width.
- 1: one region reflows awkwardly but stays usable.
- 2: every region reflows at all three widths.
- Objective: overflow, clipping, overlapping controls, an unreachable action (UX-A11Y-REFLOW,
  UX-TABLE-MOBILE, UX-NAV-COLLAPSE).
- Aesthetic: a preferred column arrangement at one width.

### interaction

- Criteria: each declared base state and modifier renders with feedback and a next action;
  destructive actions confirm; controls show their state.
- Evidence: a capture per declared state or an interaction trace naming the control and the
  outcome.
- 0: a declared state is missing, or a state leaves the user without a next action.
- 1: one state lacks feedback or a next action.
- 2: every declared state and modifier renders with feedback and a next action.
- Objective: a missing state, a silent failure, an unconfirmed destructive action, an unclear
  selection scope (UX-STATE-DATA, UX-STATE-FEEDBACK, UX-STATE-RECOVERY, UX-CRAFT-10,
  UX-TABLE-SELECTION, UX-FORM-CONSEQUENCE).
- Aesthetic: animation or message tone preferences.

### conversion

- Criteria: one primary call to action in the first viewport at 1440 and 390, repeated once
  further down, backed by a clear offer, proof, pricing and a contact path.
- Evidence: captures at 1440 and 390 with the first viewport boundary and the call to action
  count.
- 0: no primary call to action in the first viewport, or competing primary calls to action.
- 1: the call to action is not repeated, or proof or pricing is missing.
- 2: one primary call to action in the first viewport at both widths, repeated once, with proof.
- Objective: call to action count and placement, a missing price or contact path on a page that
  sells (UX-WEB-ACTION, UX-WEB-PURPOSE).
- Aesthetic: headline tone, imagery style, and gradients or extra accents on a theme that
  declares them.

### feasibility

- Criteria: every element maps to an existing catalog block or project component, its data has a
  source, and each declared state can be produced.
- Evidence: component map rows with evidence refs and `design.json` bind pointers; a source
  review is enough here.
- 0: a required element has no component, data source or buildable implementation.
- 1: one element needs a new variant or unconfirmed data.
- 2: every element maps to a confirmed component and data source.
- Objective: an unmapped component, a missing binding, data the API cannot provide.
- Aesthetic: a preference for one equivalent component over another.

## Verdict

`scoreDesignReview({profile, dimensions, has_charts})` returns the verdict, `objective_total` out
of `max_total`, `missing`, `zero` and `aesthetic`. The first matching verdict wins:
`not-verified` > `rework` > `polish` > `pass`.

- `not-verified`: a required dimension is `NOT RUN` or absent.
- `rework`: an applicable dimension scores 0.
- `pass`: every applicable dimension is verified at 2.
- `polish`: otherwise.

## Craft surface profiles

The [visual craft rubric](review-visual-craft.md) scores rendered craft. `scoreCraftEvidence` in
the shared `visual-craft.mjs` applies the profile from `CRAFT_SURFACE_PROFILES`:

- A craft score needs capture provenance: `capture_sha256` and a named viewport. Without either,
  the result is `not-run` and carries no score.
- `ops` and `dashboard` set `max_accent_hues` to 1 and keep every
  [reject-on-sight trope](../design/uiux/craft.md#reject-on-sight), whatever the theme or scale
  declares.
- `web` keeps the same limits unless the theme declares an expressiveness flag: `gradient` allows
  the `gradient-glass` trope, `centered_hero` allows `centered-hero-portal`, and `multi_accent`
  takes `max_accent_hues` from the theme scale. `allowed_tropes` lists only observed tropes that a
  declared flag allows.
- Contrast and accessibility floors never relax: content text stays at least 12px and data text
  at least 13px, and the theme contrast floors (4.5:1 text, 3:1 non-text, 7:1 text on
  high-contrast themes) hold on every profile.
- `scoreCraftEvidence` does not measure contrast. Its `contrast_policy: 'never-relaxed'` output
  only records that no profile lowers the floors. Contrast is verified by `checkThemeContrast`
  in `_refs/design/visual-library/tokens.mjs` for theme pairs and by the `accessibility`
  dimension for the rendered screen.

## Finding template

Every durable design finding uses finding contract v2: a complete UI/UX finding of the shared
`review-contract.mjs` plus the v2 fields. The contract checks the v2 fields first, then the
durable fields, then the unchanged UI/UX and consistency checks. A finding without
`finding_version` keeps the v1 rules.

| Field | Content |
|---|---|
| `finding_version`, `id`, `kind` | `2`, a stable ID unique in the review (up to 200), `uiux` |
| `rubric_dimension` | one of the nine dimensions |
| `target` | `block:<id>`, `region:<id>`, `selector:<css>` or `frame:<id>@<x>,<y>,<w>,<h>` |
| `evidence.ref` | evidence ID of a redacted capture, or a frame reference (up to 500) |
| `evidence.viewport` | `{name, width_px}`: desktop 1440, tablet 768 or mobile 390 |
| `evidence.state` | `{base, modifiers}`; modifiers only on `data` |
| `evidence.capture_sha256` | optional SHA-256 of the capture, 64 lowercase hex characters |
| `severity` | Critical, High, Important, Medium, Minor, Low or Info |
| `impact` | the consequence for the user or the task |
| `required_fix` | an observable correction |
| `uiux.verification` | the re-verify step after the fix |
| `uiux.classification` | `functional`, `accessibility`, `convention` or `aesthetic` |
| `uiux.evidence_kind` | `rendered`, `interaction`, `design-frame` or `source` |
| `uiux.rule_id` | the broken rule, such as UX-A11Y-CONTRAST |
| `uiux.limitation` | required for `source` and `design-frame` evidence |
| `dimension` | review dimension of the classification (mapping below) |
| `verification_status` | `verified` (reproduced), `unverified` or `not-run` |
| `subject` | `{kind: repository, repository_id}` or `{kind: external, external_ref}` |
| `repository_id` | repository subject only: equals `subject.repository_id` (up to 200) |
| `subject.external_ref` | external subject only: the reviewed URL or frame ID, no space or `#` |
| `locator` | repository: `path#anchor`; external: `<external_ref>#<target>` (up to 500) |
| `repairable` | optional boolean for a repository subject; always `false` for an external one |

- `uiux.classification` sets `dimension`: `functional` and `aesthetic` map to `code`,
  `accessibility` to `accessibility` and `convention` to `consistency`. An `accessibility`
  `rubric_dimension` never carries the `aesthetic` classification.
- `evidence_kind` follows the input: a rendered design or HTML is `rendered`, an exercised
  control is `interaction`, a frame, screenshot or frame-note is `design-frame`, and source
  alone is `source`.
- `unverified` means the defect is inferred from evidence that cannot reproduce it, such as
  source or a still frame; `not-run` means the confirming check did not run, as with a `NOT RUN`
  dimension.
- Severity decides blocking: Critical, High and Important findings (or gate BLOCKER or
  REQUIRED) block, whatever the `verification_status`.
- A repository subject repeats its `repository_id` at the top level and uses a `path#anchor`
  locator.
- An external subject has no repository: it sets `repairable: false`, omits `repository_id` and
  uses the locator `<external_ref>#<target>`. It is reported, never repaired.
- A `convention` finding also carries the consistency finding fields, so it needs a repository.
- Ids, repository ids and external refs hold at most 200 characters; evidence refs and locators
  at most 500. None of them may contain control characters or line separators.
- The benchmark matches a finding to a label by `rubric_dimension`, `uiux.rule_id` and `target`.

### A finding that passes

```json design-finding-pass
{
  "finding_version": 2,
  "id": "DR-SALES-3",
  "kind": "uiux",
  "rubric_dimension": "accessibility",
  "target": "block:blk-dash-kpi-row",
  "evidence": {
    "ref": "capture:sales-overview-mobile-data",
    "viewport": { "name": "mobile", "width_px": 390 },
    "state": { "base": "data", "modifiers": [] },
    "capture_sha256": "5886ea757506a35bb62b38e40023773735ed6b147b2eef850b15be64d31c2c54"
  },
  "severity": "High",
  "dimension": "accessibility",
  "impact": "KPI period labels measure 3.1:1, so low-vision users cannot read the month.",
  "required_fix": "Render period labels in the theme muted role so they reach 4.5:1.",
  "verification_status": "verified",
  "subject": { "kind": "repository", "repository_id": "github.com/example/sales-portal" },
  "repository_id": "github.com/example/sales-portal",
  "locator": ".sdcorejs/design/packages/sales/overview/design.json#/regions/kpis",
  "uiux": {
    "classification": "accessibility",
    "evidence_kind": "rendered",
    "rule_id": "UX-A11Y-CONTRAST",
    "verification": "Re-capture the data state at 390 px and measure each period label."
  }
}
```

### A finding that is rejected

```json design-finding-rejected
{
  "finding_version": 2,
  "id": "DR-ORDERS-7",
  "kind": "uiux",
  "rubric_dimension": "hierarchy",
  "target": "region:toolbar",
  "evidence": {
    "ref": "capture:orders-queue-mobile-data",
    "state": { "base": "data", "modifiers": ["bulk-select"] }
  },
  "severity": "Important",
  "dimension": "code",
  "impact": "Approve and Reject render as two filled primary buttons in the bulk toolbar.",
  "required_fix": "Keep Approve as the primary action and render Reject as a secondary action.",
  "subject": { "kind": "repository", "repository_id": "github.com/example/orders" },
  "repository_id": "github.com/example/orders",
  "locator": ".sdcorejs/design/packages/orders/queue/design.json#/regions/toolbar",
  "uiux": {
    "classification": "functional",
    "evidence_kind": "rendered",
    "rule_id": "UX-CRAFT-07",
    "verification": "Re-capture bulk selection and count primary-styled actions in the toolbar."
  }
}
```

It names no viewport and no verification status, so the contract blocks it with
`evidence.viewport must be {name, width_px}: desktop 1440, tablet 768 or mobile 390` and
`verification_status must be one of verified, unverified, not-run`. Add
`"viewport": { "name": "mobile", "width_px": 390 }` and `"verification_status": "verified"` once
the capture confirms the defect.
