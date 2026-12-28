# Dashboard and Chart Decisions

Source/status: SDCoreJS-authored task/data heuristics informed by upstream's
question-to-chart taxonomy. No library recommendation or chart-count threshold
is adopted. Confirm accessibility with the actual renderer and data alternative.

### UX-CHART-QUESTION - Choose by the question being answered

- Applies: dashboards and data visualizations with an approved business question.
- Excludes: decorative charts or new metrics unsupported by the data contract.
- Do: identify whether users compare categories, inspect a time trend, understand
  distribution, find relationships or need exact values. Consider bars for
  comparisons, lines for ordered time, histograms for distributions and scatter
  plots for relationships; a table or single metric may answer better. Keep
  meaningful domain order; do not always sort descending. Use part-to-whole
  encodings only when the denominator and comparison remain clear.
- Avoid: assuming every dashboard needs a pie chart, using a line for unordered
  categories, defaulting to a new chart dependency, or deriving new business KPIs.
- Verify: state the question and have the chosen encoding answer it using actual
  ranges, outliers, zeros, negatives, few/many groups and long category labels.

### UX-CHART-INTEGRITY - Make meaning and freshness readable

- Applies: axes, legends, tooltips, missing data and update states.
- Excludes: inventing timestamps, zero-filling missing values or unauthorized export.
- Do: show units, time range/timezone, aggregation and denominator as relevant.
  Distinguish no data, zero, partial data and stale data; show last update only
  from actual evidence. Avoid misleading scales (bars generally need a zero
  baseline; disclose justified exceptions). Use labels/patterns as well as color.
  Provide an accessible summary/data alternative and keyboard/touch access to
  relevant values if the chart is interactive.
- Avoid: hover-only essential information, a screenshot as the only data access,
  hidden filtering, unexplained rescaling, or claiming a chart type is accessible
  before inspecting the renderer and interaction.
- Verify: axis/units against source data, refresh/error/partial states, tooltip
  keyboard/touch behavior, non-color identification, zoom and the text/table
  alternative. Separate visual inspection from source-only review.

## Library chart types

The design visual library renders `kpi`, `line`, `area`, `bar`, `grouped-bar`,
`stacked-bar`, `histogram`, `donut` and `funnel` through
`_refs/design/visual-library/charts.mjs`. Each chart needs a title, a unit, a
period and a description of the main finding; it renders a labelled SVG with a
hidden data table. Label every baseline or target (for example `Quota`), and
set `better` so a KPI change is colored by direction, not by sign. A KPI in
percent changes by points; set `change: 'points'` for a score or index too.
The renderer prints one precision per chart and never compacts ticks of a unit
that already names a scale (`USD k`). A bar chart takes at most twelve named
categories of at most 32 characters, each labelled; rank longer lists in a
table. Names that do not fit two rows under their bars turn the chart on its
side, one name line above each bar; mid-length names drop every other label a
row only in narrow cards. Histograms of up to eight bins label every bin.
Ordered axis, value and line end labels show from the card width their text
fits, in steps from 20rem to 45rem. A value label never touches a reference
line: one under its target prints inside the bar, below the line. A line's
reference label sits where no series, reference or other label crosses it;
otherwise, and in every bar chart, an HTML key above the plot names each
reference with a sample of its line (a dotted baseline, a dashed target), and
the data table caption states it. Multi-series bars and more than four lines use
an HTML key. Text stays readable in forced colors. Charts need a figure at
least 280px wide, so a dashboard's smallest supported viewport is 390px. For
layout, KPI anatomy, attention lists and drill-down see
[Dashboards](dashboards.md).
