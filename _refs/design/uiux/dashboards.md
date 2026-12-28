# Dashboard Composition

Source/status: SDCoreJS-authored composition heuristics for the `dashboard`
profile of the design visual library, informed by the Astryx dashboard
patterns and the existing list/detail contracts. Candidate guidance, not
authorization to add metrics, data sources or actions. Chart encoding rules
stay in [Charts](charts.md); table behavior in [Data tables](tables.md);
loading, empty and error behavior in [States](states.md); visual polish in
[Craft](craft.md).

A dashboard earns its place when a user can do three things in order:
read where things stand, detect what needs attention, and act on it. Design
for that sequence first and for decoration never.

### UX-DASH-QUESTION - Start from the decision, not the data

- Applies: any screen whose main job is monitoring metrics or work.
- Excludes: reports read once, data exports and exploratory analysis tools.
- Do: name the audience, the decision they make from this screen, the review
  cadence (live, hourly, daily, monthly) and the period being compared. Pick
  three to six KPIs that answer that decision; everything else is supporting
  evidence or a drill-down. State the comparison basis for each KPI (previous
  period, target, plan or same time last week) and the direction that is
  better.
- Avoid: one dashboard for every audience, KPIs chosen because the data was
  available, metrics without an owner, or a period that differs between cards
  without saying so.
- Verify: for each KPI, write the question it answers and the action a bad
  value should trigger. Remove any card without an answer.

### UX-DASH-LAYOUT - Order the page by the read, detect, act sequence

- Applies: page-level arrangement of header, filters, KPIs, charts, attention
  list and detail table.
- Excludes: marketing pages and single-chart embeds.
- Do: keep one persistent header (title, scope, freshness, one primary action)
  and one persistent filter bar with the date range and comparison basis. Put
  KPIs first, then the attention list beside or directly under the main trend,
  then supporting comparison and distribution charts, then the drill-down
  table. Compact triage variants may raise the drill-down table above the
  trend so the records sit next to the attention list. Use one grid with
  shared edges. Chart cards in the same row share a top edge and height, and
  a shorter plot (a donut or funnel beside bars) is centred in its card; text
  cards (summary, attention list, table) keep their content height. In
  standard variants the attention rail sits beside the KPI row and the trend,
  in compact triage beside the table and the trend; it fills the height of
  those rows and shows whole items only (see UX-DASH-ATTENTION). Where the
  rail would be narrower than 26rem, its items would outgrow those rows, so
  the rail and the cards beside it take full rows in reading order instead.
  The supporting charts then fill one full row, so no empty cell is left
  beside or under the rail. Every chart figure outside the KPI row stays
  at least 17.5rem (280 px) wide: three chart cards that would be narrower
  wrap to a pair plus one full-width card, and two to one card per row.
  390 px is the dashboard viewport floor, the narrowest width at which a
  full-width chart card still holds a 280 px figure.
  Choose a layout family by the job:
  - Grid (`dash-grid`): balanced monitoring of KPIs and trends; the default.
  - Narrative (`dash-narrative`): periodic reviews (executive, finance) that
    open with a short written summary of what changed and why.
  - Monitor (`dash-monitor`): live operations and work tracking where the
    attention list leads and charts support it; the table takes the full row
    below the charts.
- Avoid: a mosaic of equal tiles with no reading order, the attention list
  below the fold, filters inside individual cards that silently disagree with
  the page filter, or cards nested inside cards.
- Verify: at 1440, 1200, 1024, 768 and 390 px the reading order keeps the
  variant's order: header, filters, the narrative summary when present, KPIs
  and attention always lead; standard variants then show trend, supporting
  charts and table, while compact triage variants (`dash-grid` and
  `dash-monitor` compact) show the table before the trend and charts. Nothing
  overflows, no text card stretches to fill empty space, the rail never
  leaves empty space beside it, and the breakpoint layout applies under every
  theme and density.

### UX-DASH-KPI - Give every number its context

- Applies: KPI tiles, summary values and headline figures in narrative text.
- Excludes: counts that only label a list (use a badge).
- Do: show label, value, unit, period, comparison value and a signed change.
  Color the change by whether it is good or bad for that metric (`better`
  higher or lower), not by its sign, and always print the sign and the
  comparison it is measured against. Use one decimal precision per metric
  across the page. A sparkline is optional context; it never replaces the
  value or the comparison. When the tiles would get narrower than about
  9.5rem, the row reflows to two tiles per row rather than clip a label,
  caption or value.
- Avoid: a value without a unit, a percentage change without its base, red
  for every decrease (costs going down is good), rounded values that disagree
  with the table below, or more than six KPIs in one row.
- Verify: every KPI value matches its source total in the drill-down table or
  chart on the same page for the same period and filter.

### UX-DASH-ATTENTION - Turn signals into a prioritised action list

- Applies: exceptions, risks, overdue work, anomalies and approvals.
- Excludes: notification feeds and audit logs.
- Do: list each item with severity (tone, dot and label), a specific title, a
  reason with the evidence number, an owner or scope, and one next-action
  button named for the action ("Book carrier", not "View"). Sort by severity,
  then by impact or due date. Show the open count in the heading. A rail
  never scrolls or cuts an item: it shows the first three items, says how
  many it shows ("Showing 3 of 5"), and ends with a "View all" action to the
  full list; a full-width list shows every item. Offer bulk
  selection only when an approved bulk action exists, state the selected
  count and scope, and disable bulk actions while nothing is selected. When
  the same status text appears twice it keeps one tone; a different tone
  needs different words.
- Avoid: alerts without an action, color as the only severity cue, generic
  "Details" buttons, more than one primary button per item, or burying the
  list in a tab.
- Verify: every item carries a severity label, a reason and a next action;
  critical items appear first; the list reads correctly at 390 px with the
  action reachable without horizontal scrolling.

### UX-DASH-DRILL - Every summary leads to its records

- Applies: KPIs, chart segments and table rows that summarise records.
- Excludes: values with no record-level source.
- Do: make the drill-down table use the same filters and period as the page,
  link each row to its detail or filtered list by a stable identifier, and
  keep the page filter in the URL so a drill-down and back keeps context.
  Totals in the table match the KPI and chart values they explain. Provide the
  chart's data as a table alternative.
- Avoid: drill links that reset the filter, charts that are the only access
  to a value, or tables that show a different period than the KPIs above.
- Verify: follow a drill link and return; filters, period and scroll position
  survive, and the destination shows the records behind the number.

### UX-DASH-STATES - Keep the frame when data is missing or old

- Applies: loading, empty, no-results, error, permission-denied and stale
  data.
- Excludes: inventing a last-updated time or cached values that do not exist.
- Do: keep the header and filter bar visible in every state so users can
  change the period or scope. Replace data regions with one state panel that
  names the cause and the next step. Show freshness from real evidence (last
  successful update and cadence) only while data is shown, so a loading or
  error state never claims a fresh update; when data is stale, mark it in the
  header, show a banner that names the figures of the period shown that the
  delay affects, with a refresh action, and keep the last known values
  readable. Hide restricted values behind a permission
  message instead of showing zeros. Write each state for its screen: the
  title names the dashboard or object, the text names the period, filter or
  missing access, and one action leads on (choose another period, clear
  filters, request access, try again). Offer no-results only where the page
  has a search or filters. Mark header actions that create, update, share or
  export as restricted: permission-denied removes them and loading disables
  every page action, so neither state offers an action that must fail.
- Avoid: zero-filled charts during loading, a blank page for no results, an
  error that removes the filters, or a stale value presented as current.
- Verify: render each state with the persistent regions present and one clear
  next action; confirm stale and permission states cannot be mistaken for
  real zeros.

## Chart choice on a dashboard

Pick the encoding by question (see [Charts](charts.md)): a trend over ordered
time uses a line or area with a labelled baseline or target; a comparison
between categories uses bars or grouped bars from zero; a distribution uses a
histogram, a stacked bar for composition, or a donut only for two to six
parts of one total; a conversion through ordered stages uses a funnel. Every
chart has a title that states what it shows, a unit, a period and a text
description of the main finding. Prefer one series per line chart; when two
series end close together, use a table or a grouped bar instead.

## Anti-patterns

- Vanity metrics with no decision attached; gauges and 3D charts.
- Several accent colors competing; gradients and decorative glows on cards.
- Delta badges colored by sign instead of by `better` direction.
- Attention items that say what is wrong but not what to do next.
- Numbers that disagree between the KPI, the chart and the table.
- Filters that reset on drill-down, or per-card periods that differ silently.
- Spinners or skeletons that never resolve to an empty or error message.

## Visual library mapping

The `dashboard` profile in `_refs/design/visual-library/catalog/dashboard.json`
implements these rules: templates `dash-<type>` use the layout families above,
blocks `blk-dash-*` render the header (with the `stale` modifier), filters with
a date range, KPI row, trend, comparison, distribution, funnel, attention list
(with the `bulk-select` modifier), drill-down table and optional narrative
insight. Content packs under `content-packs/dashboards/` hold consistent
fictional data where KPI, chart and table totals agree. Blocks never drop
authored content silently: content a helper rejects (a chart, KPI, attention
item, filter, period or action) shows a visible note in a preview, and strict
rendering, which the handoff package runs, names the region and refuses the
handoff. A score KPI such as NPS sets `change: "points"` so its delta reads in
points. State copy lives in the fragment labels (`state_<state>_title`,
`state_<state>`, `state_<state>_action`) with per-screen overrides in each
pack screen's `labels`; header actions carry `restricted: true` when they
need the role the screen checks. The attention block marks items after the
third `data-rail="extra"` and adds the `attention_shown` count; only a rail
hides those items. A table that declares an active sort lists its rows in
that order.
