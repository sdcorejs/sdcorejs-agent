/**
 * Dashboard profile styles (architecture PC-011, B-002). Theme variables only:
 * no colour, font-size or shadow literals. One accent hue plus the chart
 * palette, flat cards, and the three layout families on a twelve-column grid
 * that reflows at the two `pattern` container breakpoints.
 *
 * Region spans come from custom properties so each family only states what
 * differs: --pp-dash-start, --pp-dash-span and --pp-dash-rows on a region.
 *
 * Cascade contract: theme density is wrapped in :where(), so no base rule is
 * more specific than the breakpoint rule that overrides it, and the two
 * @container blocks come last. Chart cards share their row height; text cards
 * (insight, attention, table) keep their content height, except a rail.
 *
 * A rail shows whole items only: the attention rail lists its first three items
 * (the block marks the rest data-rail="extra") and ends with "Showing 3 of N" and
 * a way to the full list, so it never scrolls or clips an item. Its card fills the
 * rows beside it. Below the tablet breakpoint the attention card is an ordinary
 * full-width card that lists every item.
 *
 * Targets: the label around an attention checkbox is its hit area, 1.5rem everywhere and 2.75rem
 * on phones, where a negative margin keeps its 1.5rem place beside the title while the hit area
 * grows into the item padding. Table drill links and sort buttons are 2.75rem on phones.
 */
const P = '.pp-frame[data-profile="dashboard"]';
const family = (layout, variant) => `:where(.pp-layout[data-layout="${layout}"]${variant ? `[data-variant="${variant}"]` : ''})`;
const region = (...ids) => (ids.length === 1 ? `[data-region="${ids[0]}"]` : `:is(${ids.map((id) => `[data-region="${id}"]`).join(',')})`);
const inFamily = (layout, variant, selector) => `${P} ${family(layout, variant)} :where(.pp-content>${selector})`;
const withFunnel = (layout, variant, selector) => `${P} ${family(layout, variant)} :where(.pp-content:has(>[data-region="funnel"])>${selector})`;
/**
 * Standard variants: the attention rail sits beside the KPI row and the trend (about the rail's
 * height), then the supporting charts fill one full row (two halves, or thirds with a funnel) and
 * the table takes the next full row, so no cell beside or under the rail is left empty.
 */
const STANDARD = [['dash-grid', 'standard'], ['dash-narrative', 'standard'], ['dash-monitor', 'standard']];
/** Every variant whose attention list is a rail spanning the rows of the cards beside it. */
const RAILS = [...STANDARD, ['dash-grid', 'compact']];
const rail = (layout, variant) => `${P} ${family(layout, variant)} :where(.pp-content>[data-region="attention"])`;
/**
 * Chart minimum without a third container query. Every chart figure outside the KPI row stays at
 * least --pp-dash-chart-min (17.5rem, the width the chart renderer sizes gutters, label thinning
 * and reference labels for). .pp-content is a size container, so 100cqi is its content width;
 * --pp-dash-wrap3 is 1 when three chart cards cannot share a row at that minimum and
 * --pp-dash-wrap2 is 1 when two cannot. Spans are integer formulas of those flags:
 * - PAIR (compare, dist): 6 + 6, a half row, or a full row when two do not fit.
 * - THIRD (compare, dist beside a third chart): 4, then 6 (a pair), then 12.
 * - LONE (the funnel or monitor trend beside the pair): 4, then a full row of its own.
 * So three cards wrap to a pair plus one full-width card and never leave an empty cell. Browsers
 * without sign() keep both flags at 0 and the fixed spans.
 */
const CARD_PAD = 'var(--pp-space-4)';
const CARD_EDGE = 'max(1px,var(--pp-border-width))';
const wrapFlag = (cards) => `max(0,sign(${cards} * (var(--pp-dash-chart-min) + 2 * ${CARD_PAD} + 2 * ${CARD_EDGE}) + ${cards - 1} * var(--pp-dash-gap) - 100cqi))`;
const PAIR = 'calc(6 + 6 * var(--pp-dash-wrap2))';
const THIRD = 'calc(4 + 2 * var(--pp-dash-wrap3) + 6 * var(--pp-dash-wrap2))';
const LONE = 'calc(4 + 8 * var(--pp-dash-wrap3))';
/**
 * Rail width without a third container query. Three rail items only fit beside the KPI row and
 * the trend while the four-column rail is at least --pp-dash-rail-min wide (narrower, their text
 * wraps until they outgrow those rows). --pp-dash-stack is 1 below that width: the rail and the
 * cards beside it then take full rows in source order (KPIs, attention, trend or table), so the
 * rail never sets the height of a row it shares and no row is left with an empty band.
 * Rail width = (100cqi - 11 gaps) / 3 + 3 gaps, so the rail is narrower than the minimum when
 * 100cqi < 3 * min + 2 gaps.
 */
const stackFlag = 'max(0,sign(3 * var(--pp-dash-rail-min) + 2 * var(--pp-dash-gap) - 100cqi))';
const MAIN = 'calc(8 + 4 * var(--pp-dash-stack))';
const RAIL_START = 'calc(9 - 8 * var(--pp-dash-stack))';
const RAIL_SPAN = 'calc(4 + 8 * var(--pp-dash-stack))';
const RAIL_ROWS = 'calc(2 - var(--pp-dash-stack))';

/**
 * KPI track width without a container query: the grid shows --pp-dash-kpi-cols tiles in one row
 * while each tile can stay at least --pp-dash-kpi-min wide, and otherwise --pp-dash-kpi-wrap
 * tiles per row. A narrow 8-column KPI region at 1024 px therefore reflows to 2 x 2 instead of
 * squeezing four tiles until their captions overflow.
 */
const KPI_N = 'min(var(--pp-dash-kpi-cols,4),var(--pp-dash-kpi-max,6))';
const KPI_W = 'min(var(--pp-dash-kpi-wrap,2),var(--pp-dash-kpi-max,6))';
const KPI_G = 'var(--pp-dash-kpi-gap)';
const KPI_MIN = 'var(--pp-dash-kpi-min,9.5rem)';
const KPI_TRACK = `max(calc((100% - (${KPI_N} - 1) * ${KPI_G}) / ${KPI_N} - 1px),min(calc((100% - (${KPI_W} - 1) * ${KPI_G}) / ${KPI_W} - 1px),calc((${KPI_N} * ${KPI_MIN} + (${KPI_N} - 1) * ${KPI_G} - 100%) * 999)))`;

export const DASHBOARD_STYLES = `
${P}{--pp-dash-line:color-mix(in srgb,var(--pp-border) 45%,transparent)}
${P} .pp-layout{grid-template-columns:minmax(0,1fr);align-content:start}
${P} .pp-content{--pp-dash-gap:var(--pp-space-4);--pp-dash-chart-min:17.5rem;--pp-dash-rail-min:26rem;--pp-dash-wrap3:0;--pp-dash-wrap2:0;--pp-dash-stack:0;container:pp-dash/inline-size;display:grid;grid-template-columns:repeat(12,minmax(0,1fr));grid-auto-flow:row dense;align-content:start;gap:var(--pp-dash-gap);width:100%;max-width:var(--pp-dash-max,none);margin-inline:auto;padding:var(--pp-space-6)}
${P}:where([data-density="compact"]) .pp-content{--pp-dash-gap:var(--pp-space-3);padding:var(--pp-space-5)}
${P}:where([data-density="spacious"]) .pp-content{--pp-dash-gap:var(--pp-space-5);padding:var(--pp-space-7)}
${P} .pp-content>*{grid-column:var(--pp-dash-start,auto)/span var(--pp-dash-span,12);grid-row:span var(--pp-dash-rows,1);min-width:0}
@supports (z-index:sign(1)) and (width:1cqi){
${P} .pp-content{--pp-dash-wrap3:${wrapFlag(3)};--pp-dash-wrap2:${wrapFlag(2)};--pp-dash-stack:${stackFlag}}
}
${P} .pp-content>.pp-state-panel{border:max(1px,var(--pp-border-width)) dashed var(--pp-dash-line);border-radius:var(--pp-radius-lg);background:var(--pp-surface)}

${STANDARD.map(([layout, variant]) => `${inFamily(layout, variant, region('kpis', 'trend'))}{--pp-dash-span:${MAIN}}
${inFamily(layout, variant, region('attention'))}{--pp-dash-start:${RAIL_START};--pp-dash-span:${RAIL_SPAN};--pp-dash-rows:${RAIL_ROWS}}
${inFamily(layout, variant, region('compare', 'dist'))}{--pp-dash-span:${PAIR}}
${withFunnel(layout, variant, region('compare', 'dist'))}{--pp-dash-span:${THIRD}}
${withFunnel(layout, variant, region('funnel'))}{--pp-dash-span:${LONE}}`).join('\n')}
${inFamily('dash-grid', 'compact', region('attention'))}{--pp-dash-span:${RAIL_SPAN};--pp-dash-rows:${RAIL_ROWS}}
${inFamily('dash-grid', 'compact', region('table', 'trend'))}{--pp-dash-span:${MAIN}}
${inFamily('dash-grid', 'compact', region('compare', 'dist'))}{--pp-dash-span:${PAIR}}
${withFunnel('dash-grid', 'compact', region('compare', 'dist'))}{--pp-dash-span:${THIRD}}
${withFunnel('dash-grid', 'compact', region('funnel'))}{--pp-dash-span:${LONE}}

${P} ${family('dash-narrative')} .pp-content{--pp-dash-max:80rem}
${P} ${family('dash-narrative', 'single-column')} .pp-content{--pp-dash-max:60rem}
${inFamily('dash-narrative', 'single-column', region('compare', 'dist'))}{--pp-dash-span:${PAIR}}

${inFamily('dash-monitor', 'compact', region('trend'))}{--pp-dash-span:${LONE}}
${inFamily('dash-monitor', 'compact', region('compare', 'dist'))}{--pp-dash-span:${THIRD}}
${withFunnel('dash-monitor', 'compact', region('trend', 'compare', 'dist', 'funnel'))}{--pp-dash-span:${PAIR}}
${RAILS.map(([layout, variant]) => `${rail(layout, variant)} .pp-dash-attention{height:100%}
${rail(layout, variant)} .pp-dash-attention-item[data-rail="extra"]{display:none}
${rail(layout, variant)} .pp-dash-attention-shown{display:block}`).join('\n')}
${P} ${family('dash-monitor', 'compact')} .pp-dash-attention-list{grid-template-columns:repeat(2,minmax(0,1fr));column-gap:var(--pp-space-6)}
${P} ${family('dash-monitor', 'compact')} .pp-dash-attention-item:nth-child(2){padding-top:var(--pp-space-1);border-top:0}

.pp-dash-header{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:var(--pp-space-3) var(--pp-space-5)}
.pp-dash-header-text{flex:1 1 28rem;min-width:0;display:grid;gap:var(--pp-space-1)}
.pp-dash-scope{margin:0;color:var(--pp-muted);font-size:var(--pp-type-2);font-weight:var(--pp-weight-medium)}
.pp-dash-title{margin:0;font-family:var(--pp-font-heading);font-size:var(--pp-type-6);font-weight:var(--pp-weight-semibold);line-height:var(--pp-lh-tight);letter-spacing:var(--pp-tracking-heading);color:var(--pp-text)}
.pp-dash-summary{margin:0;color:var(--pp-muted)}
.pp-dash-header-side{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:var(--pp-space-2) var(--pp-space-4)}
.pp-dash-freshness{margin:0;display:inline-flex;flex-wrap:wrap;align-items:center;gap:var(--pp-space-1);color:var(--pp-muted);font-size:var(--pp-type-2);font-variant-numeric:tabular-nums}
.pp-dash-freshness time{color:var(--pp-text)}
.pp-dash-cadence::before{content:"\\00B7";margin-inline-end:var(--pp-space-1)}
.pp-dash-stale{flex:1 1 100%;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--pp-space-2) var(--pp-space-4);padding:var(--pp-space-3) var(--pp-space-4);border:max(1px,var(--pp-border-width)) solid var(--pp-status-warning-fg);border-radius:var(--pp-radius-md);background:var(--pp-status-warning-bg);color:var(--pp-text)}
.pp-dash-stale-text{flex:1 1 20rem;min-width:0}
.pp-dash-stale-text p{margin:0;font-size:var(--pp-type-2)}
.pp-dash-stale-text .pp-dash-stale-title{color:var(--pp-status-warning-fg);font-size:var(--pp-type-3);font-weight:var(--pp-weight-semibold)}

.pp-dash-filters{display:flex;flex-wrap:wrap;align-items:center;gap:var(--pp-space-3);padding-block-end:var(--pp-space-1)}
.pp-dash-filters .pp-filters{flex:1 1 20rem;justify-content:flex-end;margin:0}
.pp-dash-filters .pp-filter-search{flex:0 1 16rem}
.pp-dash-filters .pp-filter-actions{margin-inline-start:0}
${P} ${family('dash-narrative', 'single-column')} .pp-dash-filters .pp-filters{flex-basis:auto;justify-content:flex-start}
.pp-dash-period{display:flex;flex-wrap:wrap;align-items:center;gap:var(--pp-space-2) var(--pp-space-3);min-width:0}
.pp-dash-period-label{color:var(--pp-muted);font-size:var(--pp-type-2);font-weight:var(--pp-weight-medium)}
.pp-dash-period .pp-daterange{align-items:center;gap:var(--pp-space-2);min-height:2.25rem;padding:var(--pp-space-1) var(--pp-space-3);border:max(1px,var(--pp-border-width)) solid var(--pp-border);border-radius:var(--pp-radius-md);background:var(--pp-surface)}
.pp-dash-compare{color:var(--pp-muted);font-size:var(--pp-type-2)}

.pp-dash-card{display:flex;flex-direction:column;gap:var(--pp-space-3);min-width:0;padding:${CARD_PAD};border:${CARD_EDGE} solid var(--pp-dash-line);border-radius:var(--pp-radius-lg);background:var(--pp-surface);box-shadow:var(--pp-shadow-flat)}
.pp-dash-card .pp-section-head{flex-flow:row wrap;align-items:center;margin:0}
.pp-dash-card .pp-section-title{font-size:var(--pp-type-4)}
.pp-dash-chart-card{height:100%}
.pp-dash-chart-card .pp-chart{flex:1 1 auto;align-content:start}
.pp-dash-chart-card .pp-chart-caption{justify-content:flex-start}
.pp-dash-chart-card .pp-chart-caption .pp-chart-title{display:none}
.pp-dash-chart-card .pp-chart:is([data-chart-type="donut"],[data-chart-type="funnel"]){grid-template-rows:auto minmax(0,1fr)}
.pp-dash-chart-card .pp-chart[data-chart-type="funnel"]>.pp-chart-svg{align-self:center}
.pp-dash-chart-card .pp-chart-split{align-content:center}
.pp-dash-note{margin:auto 0 0;padding-top:var(--pp-space-2);border-top:max(1px,var(--pp-border-width)) solid var(--pp-dash-line);color:var(--pp-muted);font-size:var(--pp-type-2)}

.pp-dash-kpi-grid{--pp-dash-kpi-gap:var(--pp-space-4);display:grid;grid-template-columns:repeat(auto-fill,minmax(${KPI_TRACK},1fr));gap:var(--pp-dash-kpi-gap)}
.pp-dash-kpi-grid[data-count="1"]{--pp-dash-kpi-cols:1;--pp-dash-kpi-wrap:1}
.pp-dash-kpi-grid[data-count="2"]{--pp-dash-kpi-cols:2}
.pp-dash-kpi-grid[data-count="3"],.pp-dash-kpi-grid[data-count="6"]{--pp-dash-kpi-cols:3}
.pp-dash-kpi-grid[data-count="5"]{--pp-dash-kpi-cols:5;--pp-dash-kpi-wrap:3}
.pp-dash-kpi-grid .pp-kpi{display:flex;flex-direction:column;border-color:var(--pp-dash-line);box-shadow:var(--pp-shadow-flat)}
.pp-dash-kpi-grid .pp-chart{flex:1 1 auto;display:flex;flex-direction:column}
.pp-dash-kpi-grid .pp-chart-caption{flex-direction:column;align-items:flex-start;justify-content:flex-start;gap:0}
.pp-dash-kpi-grid .pp-chart-svg{margin-top:auto}
${P} :where([data-variant="compact"]) .pp-dash-kpi-grid .pp-kpi{padding:var(--pp-space-3)}

.pp-dash-insight-lead{max-width:72ch;margin:0;color:var(--pp-text);font-size:var(--pp-type-4);line-height:var(--pp-lh-relaxed)}
.pp-dash-insight-points{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,10rem),1fr));gap:var(--pp-space-3) var(--pp-space-4)}
.pp-dash-insight-points li{display:grid;align-content:start;gap:var(--pp-space-1);padding-top:var(--pp-space-3);border-top:max(1px,var(--pp-border-width)) solid var(--pp-dash-line)}
.pp-dash-insight-value{color:var(--pp-text);font-size:var(--pp-type-4);font-weight:var(--pp-weight-semibold);font-variant-numeric:tabular-nums}
.pp-dash-insight-points span{color:var(--pp-muted);font-size:var(--pp-type-2)}
.pp-dash-insight-source{margin:0;color:var(--pp-muted);font-size:var(--pp-type-1)}

.pp-dash-attention .pp-bulk-bar{margin:0}
.pp-dash-attention-list{list-style:none;margin:0;padding:0;display:grid}
.pp-dash-attention-item{display:flex;align-items:flex-start;gap:var(--pp-space-3);padding-block:var(--pp-space-3);border-top:max(1px,var(--pp-border-width)) solid var(--pp-dash-line)}
.pp-dash-attention-item:first-child{padding-top:var(--pp-space-1);border-top:0}
.pp-dash-attention-item:last-child{padding-bottom:0}
.pp-dash-attention-select{flex:none;min-inline-size:1.5rem;min-block-size:1.5rem}
.pp-dash-attention-select input{width:1rem;height:1rem;margin:0;accent-color:var(--pp-accent)}
.pp-dash-attention-body{flex:1 1 auto;min-width:0;display:grid;gap:var(--pp-space-1)}
.pp-dash-attention-title{margin:0;display:flex;flex-wrap:wrap;align-items:center;gap:var(--pp-space-1) var(--pp-space-2);color:var(--pp-text);font-weight:var(--pp-weight-semibold);line-height:var(--pp-lh-tight)}
.pp-dash-attention-reason{margin:0;color:var(--pp-text);font-size:var(--pp-type-2)}
.pp-dash-attention-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--pp-space-2) var(--pp-space-3);margin-top:var(--pp-space-1)}
.pp-dash-attention-meta{flex:1 1 10rem;margin:0;display:flex;flex-wrap:wrap;gap:var(--pp-space-1) var(--pp-space-3);color:var(--pp-muted);font-size:var(--pp-type-1)}
.pp-dash-ref{font-family:var(--pp-font-mono);color:var(--pp-text)}
.pp-dash-attention-action{flex:none;margin-inline-start:auto}

.pp-dash-invalid{margin:0;padding:var(--pp-space-2) var(--pp-space-3);border:max(1px,var(--pp-border-width)) dashed var(--pp-status-danger-fg);border-radius:var(--pp-radius-md);background:var(--pp-status-danger-bg);color:var(--pp-text);font-size:var(--pp-type-2)}
.pp-dash-invalid:is(span){display:inline-block;padding:0 var(--pp-space-2)}
.pp-dash-table-actions{justify-content:flex-end}
.pp-dash-invalid span{color:var(--pp-status-danger-fg);font-family:var(--pp-font-mono);overflow-wrap:anywhere}
.pp-dash-attention-invalid{padding-block:var(--pp-space-2)}
.pp-dash-attention-more{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--pp-space-1) var(--pp-space-3);margin-top:auto;padding-top:var(--pp-space-2);border-top:max(1px,var(--pp-border-width)) solid var(--pp-dash-line)}
.pp-dash-attention-shown{display:none;margin:0;color:var(--pp-muted);font-size:var(--pp-type-2)}
.pp-dash-attention-more .pp-btn{margin-inline:calc(-1 * var(--pp-space-3))}

.pp-dash-table .pp-table-wrap{border-color:var(--pp-dash-line)}
.pp-dash-table .pp-data-table thead th{white-space:normal;vertical-align:bottom}
.pp-dash-table .pp-data-table tbody th{white-space:nowrap}
${P} :where([data-variant="compact"]) .pp-dash-table .pp-data-table :is(th,td){padding-inline:var(--pp-space-2)}
.pp-dash-table .pp-pagination{margin-top:0}

@container pattern (max-width:56.25rem){
${P} .pp-content{padding:var(--pp-space-5)}
${P} :where(.pp-content>*){--pp-dash-start:auto;--pp-dash-span:12;--pp-dash-rows:1}
${P} .pp-dash-attention{height:auto}
${P} .pp-dash-attention-item[data-rail="extra"]{display:flex}
${P} .pp-dash-attention-shown{display:none}
${P} :where(.pp-content>:is([data-region="compare"],[data-region="dist"])){--pp-dash-span:${PAIR}}
${P} .pp-dash-kpi-grid{--pp-dash-kpi-max:2}
${P} .pp-dash-filters .pp-filters{justify-content:flex-start}
${P} .pp-dash-table .pp-data-table :is(th,td){padding-inline:var(--pp-space-2)}
${P} ${family('dash-monitor', 'compact')} .pp-dash-attention-list{grid-template-columns:minmax(0,1fr)}
${P} ${family('dash-monitor', 'compact')} .pp-dash-attention-item:nth-child(2){padding-top:var(--pp-space-3);border-top:max(1px,var(--pp-border-width)) solid var(--pp-dash-line)}
}
@container pattern (max-width:43.75rem){
${P} .pp-content{--pp-dash-gap:var(--pp-space-3);padding:var(--pp-space-4)}
${P} :where(.pp-content>*){--pp-dash-span:12}
${P} .pp-dash-kpi-grid{--pp-dash-kpi-gap:var(--pp-space-3)}
${P} .pp-dash-kpi-grid .pp-kpi{padding:var(--pp-space-3)}
${P} .pp-dash-kpi-grid .pp-chart-value{font-size:var(--pp-type-5)}
${P} .pp-dash-header-side{justify-content:flex-start}
${P} .pp-dash-filters .pp-filter-search{flex-basis:100%}
${P} .pp-dash-table .pp-data-table :is(th,td){white-space:nowrap}
${P} .pp-dash-table :is(.pp-drill,.pp-sort){display:inline-flex;align-items:center;min-block-size:2.75rem;min-inline-size:2.75rem}
${P} .pp-dash-attention-select{min-inline-size:2.75rem;min-block-size:2.75rem;margin:-0.625rem}
}
`;
