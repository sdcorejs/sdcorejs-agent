# Visual Craft

Source/status: SDCoreJS-authored heuristics that make polish measurable. They
complement [Visual hierarchy](visual.md) and stay subordinate to the
[accessibility baseline](../../shared/review-accessibility.md), approved design
and accepted decisions.

## Terms

- Screen: one rendered page, route or dialog state.
- Region: a bounded area with one job, such as a toolbar, form or table.
- Task region: the regions used for one task on a screen.
- Component: a small element such as a button, badge, field or tab; cards,
  panels and tables are not components.
- Work surface: an operational area for working with data. Public-website and
  landing-page marketing sections are not work surfaces; section subtitles are
  normal there.

## Measure against the project's own scale

- Measure consistency with the project's own accepted tokens and scale
  ([UX-VISUAL-TOKENS](visual.md#ux-visual-tokens---reference-the-existing-visual-source)),
  including native platform text styles.
- The fallback scale applies only when the project has no tokens for that role.
  Every number and variant in it yields to accepted tokens or conventions; it
  is not a universal pixel rule.
- Purely stylistic preferences, such as a specific radius, a specific hue or a
  font, stay advisory (`aesthetic`, Minor/Low/Info) under "Independent review
  evidence" in `index.md`. A craft finding escalates only when it breaks an
  accepted token or convention, hides data or an action, or fails
  accessibility.
- "One accent" counts emphasis hues per screen; it is not a palette-size quota.

The shared `visual-craft.mjs` probe measures and the shared
`review-visual-craft.md` rubric scores; content and hierarchy need judgement.

## Fallback scale

Root size 16px; sizes are px at that root, emitted as rem.

- Font sizes: 12, 13, 14, 16, 24, 32px; at most 6 sizes and 3 weights per task
  region.
- Display sizes: 40, 48, 56, 64, 72, 80px for a public-website or landing-page
  hero title only; at most 1 display size per screen, not counted toward the 6
  sizes.
- Content text at least 12px; data cells at least 13px.
- Spacing: a 4px step for at least 90% of spacing values per task region.
- Radii: 6, 8, 12px.
- At most 1 accent hue per screen.
- Five status tones: neutral, info, success, warning, danger.
- Variants: outline or ghost secondary actions; monospace identifiers; one
  stroke icon family; shadow only on overlays and dragged items.

### UX-CRAFT-01 - Keep one accent

- Rule: One accent. Color marks action or state, never decoration.
- Applies: color on work surfaces.
- Excludes: brand imagery, chart series and accepted extra accent roles.
- Do: use the project's action token for primary actions, selection, links and
  focus; show status with UX-CRAFT-05 tones; keep surfaces and text neutral.
- Avoid: tinted sections, decorative colored headings or icons, and glows.
- Verify: per screen, emphasis hues outside status tones match the project's
  accent roles (fallback scale); each colored element marks action or state.

### UX-CRAFT-02 - Rank text by weight first

- Rule: Rank by weight and ink tone before size; at most two sizes inside one component.
- Applies: text in a task region.
- Excludes: a public-website or landing-page hero title, and unchanged library
  type.
- Do: rank by weight and the project's text tones first; change size only
  between structural levels, using the project ramp (fallback scale). A
  badge, button or field uses at most two sizes.
- Avoid: a size per heading level, hero-size type on work surfaces, and
  px-locked type.
- Verify: per task region, sizes (display excluded), weights and the smallest
  content and data text match the project ramp (fallback scale); display type
  appears only in that hero title; muted text passes
  [UX-A11Y-CONTRAST](../../shared/review-accessibility.md#ux-a11y-contrast---measure-according-to-the-visual-role).

### UX-CRAFT-03 - Align to shared edges

- Rule: Align to shared edges. Numbers right-aligned with tabular figures; IDs in mono.
- Applies: work-surface regions, fields, toolbars, tables and detail lists.
- Excludes: editorial layouts, empty-state blocks and chart axes.
- Do: share start and end edges between siblings; end-align numbers with their
  headers in tabular figures (web: `font-variant-numeric: tabular-nums`); set
  identifiers in the project's monospace role (fallback scale).
- Avoid: centered operational content, ragged sibling starts, and proportional
  digits in comparison columns.
- Verify: few distinct start edges per region and numeric cells on their
  header's end edge, both mirrored in right-to-left layouts; identifiers use
  the project monospace role (fallback scale).

### UX-CRAFT-04 - Space from the scale

- Rule: Spacing only from the scale; the gap grows with each grouping level.
- Applies: padding, margin and gap in a task region.
- Excludes: unchanged library insets and line height.
- Do: use the project's spacing tokens (fallback scale); grow the gap from
  component to group to region; keep peer insets equal.
- Avoid: one-off values, equal spacing at every level, and stacked padding,
  margin and gap.
- Verify: per task region, the share of spacing values on the project step
  meets the tolerance (fallback scale); group gaps exceed inner gaps.

### UX-CRAFT-05 - Show status with tone and label

- Rule: Status is tone + label + dot, never color alone and never muted plain text.
- Applies: status values on work surfaces.
- Excludes: progress, chart encodings and field validation
  ([UX-FORM-RECOVERY](forms.md#ux-form-recovery---validate-when-users-can-act-on-feedback)).
- Do: combine a project status tone (fallback scale), a localized label and
  the badge component's dot or icon when it has one; keep one tone per domain
  status everywhere.
- Avoid: a unique color per status value.
- Verify: each status shows tone and label, plus a dot or icon when the badge
  has one; badge hues per table stay within the project's status roles
  (fallback scale); tone pairs pass
  [UX-A11Y-CONTRAST](../../shared/review-accessibility.md#ux-a11y-contrast---measure-according-to-the-visual-role).

### UX-CRAFT-06 - Use real content

- Rule: Content is real and contextual: unit, period, delta, owner. No lorem, no filler subtitles.
- Applies: previews, mockups, handoff samples, KPI tiles and empty states.
- Excludes: final copy and translation from the content owner.
- Do: use representative synthetic values with unit, period, delta and owner;
  do not use production data the design may not use. Use `<localized label>`
  placeholders in reusable sources; mix short and long values.
- Avoid: lorem ipsum, numbered dummy items, a subtitle under every
  work-surface heading, and metrics without unit or period.
- Verify: judge with a capture: metrics state unit and period, deltas their
  baseline, and no filler remains.

### UX-CRAFT-07 - Keep one primary action

- Rule: One primary action per region; secondary is outline or ghost; destructive sits apart.
- Applies: every region with actions.
- Excludes: equal navigation choices, row actions, and regions whose single job
  is destructive, such as a delete confirmation.
- Do: give each region one primary matching its job; use the project's
  secondary variant (fallback scale); keep destructive actions apart, with the
  danger role, and confirmation or undo as
  [UX-FORM-CONSEQUENCE](forms.md#ux-form-consequence---protect-meaningful-work-and-actions)
  requires.
- Avoid: two primary-styled buttons together, and destructive styled as primary
  beside save.
- Verify: at most one primary-variant button per region; secondary actions use
  the project variant (fallback scale); destructive actions sit apart.

### UX-CRAFT-08 - Stay flat

- Rule: Flat by default; never a card inside a card.
- Applies: containers on work surfaces: card or panel surfaces that group
  content.
- Excludes: controls, inputs, badges, alerts, table structure and overlays.
- Do: separate regions by spacing, a divider or one surface change; keep one
  container level per region; containers of the same role share one radius
  from the project's tokens, and elevation comes from those tokens (fallback
  scale).
- Avoid: border plus shadow plus tint on one container, and colored left-border
  emphasis.
- Verify: no container sits inside another in one region; containers of the
  same role share one radius from the project's tokens; radius and elevation
  match those tokens (fallback scale: shadow only on overlays and dragged
  items).

### UX-CRAFT-09 - Use one icon family

- Rule: One stroke icon family at one size and weight; icon-only buttons carry a name.
- Applies: icons in navigation, toolbars, buttons and statuses.
- Excludes: logos, illustrations, content file-type glyphs, and selected-state
  variants the family or platform defines, such as a filled selected tab icon.
- Do: use the installed family
  ([UX-VISUAL-TOKENS](visual.md#ux-visual-tokens---reference-the-existing-visual-source);
  fallback scale) at one weight, with one size per control size or role in a
  region; name icon-only buttons
  ([UX-A11Y-NAME](../../shared/review-accessibility.md#ux-a11y-name---expose-purpose-relationships-and-state));
  hide decorative icons from assistive technology; match control heights per
  toolbar.
- Avoid: mixed packs or styles, and emoji or placeholder icons.
- Verify: one family per screen and one icon size per control size or role in
  a region; every icon-only button has an accessible name; toolbar control
  heights match.

### UX-CRAFT-10 - Draw every collection state

- Rule: Every collection draws empty, no-results and error with a next action.
- Applies: collections such as tables, lists, boards and search results.
- Excludes: static content. Loading, forbidden, partial and stale states follow
  [UX-STATE-DATA](states.md#ux-state-data---distinguish-absence-waiting-and-incomplete-data)
  and
  [UX-STATE-RECOVERY](states.md#ux-state-recovery---explain-failure-and-the-next-valid-action).
- Do: draw empty and error, plus no-results when search or filters exist; give
  each its approved next action or state why none exists; keep the region
  frame and toolbar.
- Avoid: blank regions, one generic message for all states, and actions the
  role cannot take.
- Verify: each required state appears in captures or the handoff state list
  with an approved next action or a stated reason.

## Reject on sight

Tropes on work surfaces; classify each like any craft finding above.

- `gradient-glass`: Gradient washes, glows or glassmorphism on work surfaces.
  (UX-CRAFT-01, UX-CRAFT-08)
- `left-border-card`: Cards whose only emphasis is a colored left border.
  (UX-CRAFT-08)
- `placeholder-icon`: Emoji or placeholder squares standing in for icons.
  (UX-CRAFT-09)
- `centered-hero-portal`: Everything centered, or hero-size type inside an
  operational portal. (UX-CRAFT-02, UX-CRAFT-03)
- `badge-rainbow`: More badge hues in one table than the project's status roles
  define. (UX-CRAFT-05)
- `duplicate-primary`: The same primary action repeated in header and footer of
  one region. (UX-CRAFT-07)
- `filler-subtitle`: A descriptive subtitle under every section heading of a
  work surface. (UX-CRAFT-06)
- `off-scale-values`: Spacing or radius off the project scale beyond the
  UX-CRAFT-04 tolerance in one task region. (UX-CRAFT-04, UX-CRAFT-08)

## Surface profiles

Ops and dashboard screens keep one accent hue and every trope above, whatever
the theme declares. On a public web page, a theme that declares `gradient`,
`centered_hero` or `multi_accent` lifts only `gradient-glass`,
`centered-hero-portal` or the one-accent limit. Contrast and accessibility
floors never relax. The shared design review rubric
(`_refs/shared/review-design-rubric.md`) explains the profiles.

## Constants

The shared `visual-craft.mjs` module owns these values; keep this block equal.

```json craft-constants
{
  "CRAFT_SCALE_FALLBACK": {
    "root_px": 16,
    "font_sizes_px": [12, 13, 14, 16, 24, 32],
    "display_sizes_px": [40, 48, 56, 64, 72, 80],
    "max_display_sizes_per_screen": 1,
    "max_font_sizes": 6,
    "max_font_weights": 3,
    "min_content_font_px": 12,
    "min_data_font_px": 13,
    "spacing_step_px": 4,
    "min_spacing_on_step_ratio": 0.9,
    "radii_px": [6, 8, 12],
    "max_accent_hues": 1,
    "status_tones": ["neutral", "info", "success", "warning", "danger"]
  },
  "CRAFT_TROPES": [
    { "id": "gradient-glass", "statement": "Gradient washes, glows or glassmorphism on work surfaces." },
    { "id": "left-border-card", "statement": "Cards whose only emphasis is a colored left border." },
    { "id": "placeholder-icon", "statement": "Emoji or placeholder squares standing in for icons." },
    { "id": "centered-hero-portal", "statement": "Everything centered, or hero-size type inside an operational portal." },
    { "id": "badge-rainbow", "statement": "More badge hues in one table than the project's status roles define." },
    { "id": "duplicate-primary", "statement": "The same primary action repeated in header and footer of one region." },
    { "id": "filler-subtitle", "statement": "A descriptive subtitle under every section heading of a work surface." },
    { "id": "off-scale-values", "statement": "Spacing or radius off the project scale beyond the UX-CRAFT-04 tolerance in one task region." }
  ]
}
```
