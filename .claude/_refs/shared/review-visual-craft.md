# Visual craft rubric

Scores rendered UI against the [visual craft rules](../design/uiux/craft.md).
The rules own the wording; this rubric owns scoring, evidence and finding
mapping. The `_refs/shared/visual-craft.mjs` probe measures; people judge
the rest.

Use it when a review scope includes rendered UI, in the after-implementation
step of [UI self-review](ui-self-review.md) and in the Design render loop.
Review stays read-only: scoring never edits code, tokens, conventions or
artifacts, and a score is self-review evidence, never approval.

## Scale and evidence

- Measure against the project's accepted tokens first and pass that scale to
  `scoreCraft`. Use `CRAFT_SCALE_FALLBACK` only when the project has no tokens
  for that role; a project scale may add `status_colors` as hex, `rgb()` or
  `rgba()` colors.
- Open the current build in a browser and run `collectCraftRecords` through
  `page.evaluate` on each task region, per route, viewport, state and fixture.
  It reads the DOM and computed style only. Exactly `limit` records means
  truncated, and over 10 x `limit` visited elements throws `RangeError`;
  narrow the region rather than score a partial one.
- No browser, build, route or fixture: record every measured probe as
  `NOT RUN` with the reason. `NOT RUN` is never a pass and yields no total.
- Each judgement item names the region and cites a capture (redacted
  screenshot path or evidence ID).
- Rule Verify items that no probe measures, such as UX-CRAFT-03 shared start
  edges or monospace identifiers, are reported as findings, not scored.
- Ops, dashboard and web screens score through `scoreCraftEvidence`, which
  needs capture provenance; the design review rubric
  (`_refs/shared/review-design-rubric.md`) explains the surface profiles.

## Dimensions

| Dimension | Rules | Probe | Mode |
|---|---|---|---|
| typography | UX-CRAFT-02 | P-TYPE | measured |
| spacing | UX-CRAFT-04 | P-SPACE | measured |
| alignment | UX-CRAFT-03 | P-ALIGN | measured |
| color | UX-CRAFT-01 | P-COLOR | measured |
| hierarchy-action | UX-CRAFT-07 | P-ACTION | mixed |
| data | UX-CRAFT-05, UX-CRAFT-10 | none | judgement |
| consistency | UX-CRAFT-09, UX-CRAFT-08 | P-COMP | measured |
| content | UX-CRAFT-06 | none | judgement |

Metrics and judgement per dimension:

- typography: `min_content_font_px`, `min_data_font_px`, `font_size_count`
  (display sizes excluded), `display_size_count`, `font_weight_count` and
  `off_ramp_font_size_count` (non-display sizes off the scale's `font_sizes_px`).
- spacing: `spacing_on_step_ratio` over non-zero padding, margin and gap.
- alignment: `numeric_end_aligned_ratio`, `numeric_tabular_ratio`,
  `numeric_header_end_aligned_ratio`.
- color: `accent_hue_count`.
- hierarchy-action: `primary_actions_per_region`; judge reading order, a
  missing primary and destructive placement.
- data: judge status tone plus label; empty, no-results and error states.
- consistency: `toolbar_height_spread_px`, `icon_sizes_per_group`,
  `off_scale_radius_count`, `container_radii_per_role`, `nested_container_count`.
- content: judge unit, period, delta and owner; no lorem or filler.

## Probe signals

- Region: the nearest landmark element (`main`, `section`, `form`, `header`,
  `footer`, `aside`, `nav`, `article`, `dialog`, `fieldset`, `table`) or role
  (`main`, `region`, `form`, `toolbar`, `dialog`, `alertdialog`, `search`,
  `navigation`, `banner`, `contentinfo`, `complementary`, `table`, `grid`,
  `treegrid`, `tabpanel`), else the task region.
- Primary action: a filled button, at least half opaque and 2:1 against its
  backdrop, not pressed, selected or current; row actions and navigation do
  not count. A link is a button only when control-sized (at most 56px tall)
  with padding and a fill or border; taller links are cards.
- Toolbar: a `toolbar` region, or sibling button and field controls up to
  56px tall. Icons group by enclosing control size, else by tag and parent role.
- Data text sits in a table cell; badge or pill text (an element with its own
  fill inside a cell) is content text.
- Numeric text: a number with optional sign, leading symbol and separators,
  plus up to two trailing symbols or a short unit; dates and times are not.
  It is end-aligned by `text-align`, a row flex or grid end placement, or a
  box touching only the logical end of the cell's content box; right-to-left
  mirrors.
- Container: a surface of at least 40px (radius below half its height, or a
  fill unlike its backdrop) grouping its own or descendant free text. Not
  containers: table frames, navigation, control-sized links, field chrome (only
  label or legend text around one field or choice), a strip spanning its
  container's full width (a part whose radius follows the container) and a
  radius-0 fill spanning its parent (row highlight or band).
- `container_radii_per_role` groups containers by ARIA role (or none), tag and
  size class (compact below 120px, else panel), so generic `div` containers of
  one size class share a group.
- Accent hues: saturated colors grouped into 20-degree families. Status-tone
  families do not count, except one carrying the primary action when no other
  family does; text-less non-control boxes up to 12 by 12px (legend swatches,
  dots) are skipped.
- Pills, choices and elements under 20px skip the radius scale.

Measurement settings: spacing is on the step within 0.05px; font sizes match
the ramp and radii the scale within 0.5px; toolbar heights and spanning edges
match within 1px; an accent hue needs HSL saturation of 0.35 or more,
lightness 0.15 to 0.85 and alpha 0.5 or more, the alpha a fill needs to count
as a surface.

## Scoring

Each dimension scores 0, 1 or 2:

- 2: every metric meets its threshold. A metric with nothing to measure is met.
- 1: exactly one metric misses, within its band below, and for per-region,
  per-toolbar, per-group or per-role metrics in one group only.
- 0: otherwise.

| Metric | Threshold | Band |
|---|---|---|
| `min_content_font_px` / `min_data_font_px` | scale minimum | 1px |
| `font_size_count` / `font_weight_count` | scale maximum | 1 |
| `display_size_count` | `max_display_sizes_per_screen` | 0 |
| `off_ramp_font_size_count` | 0 | 1 |
| `spacing_on_step_ratio` | `min_spacing_on_step_ratio` | 0.05 |
| `numeric_*_ratio` | 1 | 0.1 |
| `accent_hue_count` | `max_accent_hues` | 1 |
| `primary_actions_per_region` | 1 | 1 |
| `toolbar_height_spread_px` | 1px | 3px |
| `icon_sizes_per_group` / `container_radii_per_role` | 1 | 1 |
| `off_scale_radius_count` / `nested_container_count` | 0 | 1 |

The bands are `CRAFT_TOLERANCES` in the module. A mixed dimension takes the
lower of its measured and judged score. `combineCraftScore` needs every
judgement score.

The total is the sum of eight dimensions out of 16: at least 14 is
`craft-ready`, 10 to 13 is `polish`, 9 or less is `rework`. Any trope from
[Reject on sight](../design/uiux/craft.md#reject-on-sight) caps the total at
13. Design polishes at most two rounds.

## Findings

Craft findings use the existing UI/UX fields of the shared
`review-contract.mjs` (D-003); the contract does not change:

- Hidden data or action: `functional`, dimension `code`.
- Text too small or insufficient contrast: `accessibility`.
- Deviation from an accepted token or convention: `convention`, dimension
  `consistency`, `finding_kind: CONVENTION_VIOLATION` with the consistency
  contract fields; on a narrow review add `affects_requested_dimension`.
- Deviation from an observed value only, or a miss measured against
  `CRAFT_SCALE_FALLBACK` because no accepted token exists: `aesthetic`, never
  `convention`, optionally with `CONVENTION_CANDIDATE`.
- `aesthetic` and `functional` are valid only when the review requests `code`,
  `ALL` or `site-audit`. `aesthetic` stays Minor, Low or Info and never blocks.

Report each dimension's score with its metrics, issues or judgement capture,
any `NOT RUN` probe, tropes, the total and the verdict.

## Constants

The shared `visual-craft.mjs` module owns these values; keep this block equal.

```json craft-rubric-constants
{
  "CRAFT_DIMENSIONS": [
    { "id": "typography", "rule_ids": ["UX-CRAFT-02"], "probe": "P-TYPE", "mode": "measured" },
    { "id": "spacing", "rule_ids": ["UX-CRAFT-04"], "probe": "P-SPACE", "mode": "measured" },
    { "id": "alignment", "rule_ids": ["UX-CRAFT-03"], "probe": "P-ALIGN", "mode": "measured" },
    { "id": "color", "rule_ids": ["UX-CRAFT-01"], "probe": "P-COLOR", "mode": "measured" },
    { "id": "hierarchy-action", "rule_ids": ["UX-CRAFT-07"],
      "probe": "P-ACTION", "mode": "mixed" },
    { "id": "data", "rule_ids": ["UX-CRAFT-05", "UX-CRAFT-10"],
      "probe": null, "mode": "judgement" },
    { "id": "consistency", "rule_ids": ["UX-CRAFT-09", "UX-CRAFT-08"],
      "probe": "P-COMP", "mode": "measured" },
    { "id": "content", "rule_ids": ["UX-CRAFT-06"], "probe": null, "mode": "judgement" }
  ],
  "CRAFT_THRESHOLDS": {
    "points_per_dimension": 2,
    "max_score": 16,
    "verdict": { "craft_ready_min": 14, "polish_min": 10 },
    "trope_cap": 13,
    "max_polish_rounds": 2
  }
}
```
