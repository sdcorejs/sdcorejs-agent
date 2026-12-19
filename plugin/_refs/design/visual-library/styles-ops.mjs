/**
 * Ops profile styles (architecture PC-011, B-002). Every selector is scoped to
 * `.pp-frame[data-profile="ops"]`. Colours, type, spacing, radius and elevation
 * come only from theme variables; the two container thresholds are the PC-011
 * breakpoints. One accent hue, no gradients: status hues only mark state.
 */
const F = '.pp-frame[data-profile="ops"]';
const D = `${F}[data-state="data"]`;
const TONES = ['neutral', 'info', 'success', 'warning', 'danger'];

/** Desktop region arrangement for one template variant (data state only). */
function areas(template, variant, columns, rows, layout, regions) {
  const scope = `${D} .pp-layout[data-template="${template}"][data-variant="${variant}"]`;
  return `${scope} .pp-content{grid-template-columns:${columns};grid-template-rows:${rows};grid-template-areas:${layout}}\n`
    + regions.map((r) => `${scope} .pp-content>[data-region="${r}"]{grid-area:${r}}`).join('\n');
}

// A wrapping side rail: the main regions keep at least their basis, otherwise the rail wraps below (or above, in DOM order) without a breakpoint.
function rail(template, variant, main, side, mainBasis, sideBasis) {
  const scope = `${D} .pp-layout[data-template="${template}"][data-variant="${variant}"]`;
  const pick = (ids) => ids.map((r) => `[data-region="${r}"]`).join(',');
  return `${scope} .pp-content{display:flex;flex-wrap:wrap;align-items:flex-start}
${scope} .pp-content>[data-region]{flex:1 1 100%;min-width:0}
`
    + `${scope} .pp-content>:is(${pick(main)}){flex:999 1 ${mainBasis}}
${scope} .pp-content>:is(${pick(side)}){flex:1 1 ${sideBasis}}`;
}

// Week grid placement: 30-minute rows, set by data attributes instead of inline styles.
const placement = Array.from({ length: 32 }, (_, i) => `${F} .pp-op-week [data-row="${i + 1}"]{grid-row-start:${i + 1}}\n${F} .pp-op-week [data-span="${i + 1}"]{grid-row-end:span ${i + 1}}`).join('\n');
// One row per half hour; rows grow with their content (minmax) and are shared by every day column through subgrid.
const slotRows = Array.from({ length: 29 }, (_, i) => `${F} .pp-op-week[data-slots="${i + 4}"]{grid-template-rows:minmax(3rem,auto) repeat(${i + 4},minmax(2rem,auto))}`).join('\n');
// Overlapping week events split the 12-column day grid into 2 equal lanes (blocks-ops MAX_LANES).
const weekLanes = [2].flatMap((n) => Array.from({ length: n }, (_, i) => `${F} .pp-op-block[data-lanes="${n}"][data-lane="${i}"]{grid-column:${(i * 12) / n + 1}/span ${12 / n}}`)).join('\n');
// Swimlane columns keep at least 14rem beside the 11rem lane head, so cards and their tags never overflow.
const laneWidths = Array.from({ length: 6 }, (_, i) => `${F} .pp-op-lanes[data-columns="${i + 1}"]{min-width:${11 + (i + 1) * 14}rem}`).join('\n');
// Events are marks inside the calendar panel, not nested cards: the tone is an inline-start bar.
const tones = TONES.map((t) => `${F} .pp-op-event[data-tone="${t}"],${F} .pp-op-block[data-tone="${t}"]{border-inline-start-color:var(--pp-status-${t}-fg)}`).join('\n');

export const OPS_STYLES = `
${F}{--pp-op-line:color-mix(in srgb,var(--pp-border) 36%,transparent);--pp-op-line-strong:color-mix(in srgb,var(--pp-border) 72%,transparent);--pp-op-bw:max(1px,var(--pp-border-width))}
${F} :is(strong,b){font-weight:var(--pp-weight-semibold)}
${F} .pp-layout{grid-template-columns:auto minmax(0,1fr);grid-template-rows:auto 1fr auto;min-height:100vh}
${F} .pp-layout>[data-region="appbar"]{grid-column:1/-1;grid-row:1}
${F} .pp-layout>[data-region="nav"]{grid-column:1;grid-row:2;width:15rem;border-inline-end:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-layout>.pp-content{grid-column:2;grid-row:2;display:grid;grid-template-columns:minmax(0,1fr);align-content:start;align-items:start;gap:var(--pp-space-5);padding:var(--pp-space-5) var(--pp-space-6) var(--pp-space-6)}
${F} .pp-layout>[data-region="footer"]{grid-column:1/-1;grid-row:3}
${F} .pp-content>.pp-state-panel{border:var(--pp-op-bw) dashed var(--pp-op-line-strong);border-radius:var(--pp-radius-lg);background:var(--pp-surface)}
${F} .pp-op-icon{width:1.125rem;height:1.125rem;flex:none}
${F} :is(.pp-op-board,.pp-op-lanes-wrap,.pp-table-wrap,.pp-op-compare-wrap,.pp-op-nav) :focus-visible{outline-offset:-2px}
/* Keyboard focus scrolls a control fully clear of the scroller edge and of a sticky row-command column. */
${F} :is(.pp-op-board,.pp-op-lanes-wrap,.pp-table-wrap,.pp-op-compare-wrap){scroll-padding-inline:2rem}
${F} .pp-op-table-region .pp-table-wrap:has(.pp-row-actions){scroll-padding-inline-end:9rem}
/* Chrome only scrolls a focused control into view when it lies outside the padded scrollport, so a card control cut by a board edge (or hidden under the sticky lane head) must count as outside: each padding is wider than any card control (VIS-11). */
${F} .pp-op-board{scroll-padding-inline:min(20rem,50%)}
${F} .pp-op-lanes-wrap{scroll-padding-inline:calc(11rem + min(20rem,50%)) min(20rem,50%)}
/* Status tags never overflow their box: long status text wraps inside the tag. */
${F} .pp-tag{max-width:100%;white-space:normal;overflow-wrap:break-word}
${F} .pp-op-code{font-family:var(--pp-font-mono);font-size:var(--pp-type-2);color:var(--pp-muted);white-space:nowrap}
${F} .pp-op-meta,${F} .pp-op-card-meta,${F} .pp-op-item-meta{display:flex;flex-wrap:wrap;gap:0 var(--pp-space-2);margin:0;color:var(--pp-muted);font-size:var(--pp-type-2)}
${F} .pp-op-meta span+span::before,${F} .pp-op-card-meta span+span::before,${F} .pp-op-item-meta span+span::before{content:"\\00b7";margin-inline-end:var(--pp-space-2)}
${F} .pp-content .pp-section-head{align-items:center;margin-bottom:var(--pp-space-3)}
${F} .pp-content .pp-section-title{font-size:var(--pp-type-4)}
${F} .pp-content .pp-section-sub{font-size:var(--pp-type-2)}
${F} .pp-op-panel{min-width:0;padding:var(--pp-space-4) var(--pp-space-5);background:var(--pp-surface);border:var(--pp-op-bw) solid var(--pp-op-line);border-radius:var(--pp-radius-lg);box-shadow:var(--pp-shadow-flat)}
${F} .pp-op-actions{display:flex;flex-wrap:wrap;align-items:center;gap:var(--pp-space-2)}
${F} .pp-op-busy{display:inline-flex;max-width:100%}
/* A long command label wraps inside its button rather than pushing the row out of a narrow panel (VIS-R-01). */
${F} :is(.pp-op-actions,.pp-op-header-actions,.pp-op-confirm-actions)>.pp-btn{max-width:100%;white-space:normal;overflow-wrap:anywhere}
${F} .pp-op-note{display:flex;align-items:flex-start;gap:var(--pp-space-2);margin:0;padding:var(--pp-space-2) var(--pp-space-3);border-radius:var(--pp-radius-md);background:var(--pp-surface-alt);color:var(--pp-text);font-size:var(--pp-type-2)}
${F} .pp-op-note .pp-op-icon{width:1rem;height:1rem;margin-top:var(--pp-space-1);color:var(--pp-muted)}
${F} .pp-op-group-title{display:flex;align-items:center;gap:var(--pp-space-2);margin:0;color:var(--pp-muted);font-size:var(--pp-type-1);font-weight:var(--pp-weight-semibold);letter-spacing:.04em;text-transform:uppercase}
${F} .pp-op-group-count{padding:0 var(--pp-space-2);border-radius:var(--pp-radius-pill);background:var(--pp-surface-alt);color:var(--pp-text);font-variant-numeric:tabular-nums;letter-spacing:0}

${F} .pp-op-appbar{display:flex;align-items:center;gap:var(--pp-space-4);min-height:3.5rem;padding:var(--pp-space-2) var(--pp-space-5);background:var(--pp-surface);border-bottom:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-brand{display:flex;flex:none;align-items:center;gap:var(--pp-space-2);margin:0;font-weight:var(--pp-weight-semibold);white-space:nowrap}
${F} .pp-op-brand-mark{flex:none;display:inline-grid;place-items:center;width:1.75rem;height:1.75rem;border-radius:var(--pp-radius-md);background:var(--pp-accent);color:var(--pp-accent_text);font-size:var(--pp-type-2);font-weight:var(--pp-weight-semibold)}
${F} .pp-op-brand-name{font-size:var(--pp-type-4)}
${F} .pp-op-workspace{margin-inline-start:var(--pp-space-1);padding-inline-start:var(--pp-space-3);border-inline-start:var(--pp-op-bw) solid var(--pp-op-line-strong);color:var(--pp-muted);font-weight:var(--pp-weight-regular)}
${F} .pp-op-appbar-search{position:relative;flex:0 1 28rem;min-width:8rem;margin-inline-start:var(--pp-space-4)}
${F} .pp-op-appbar-search .pp-op-icon{position:absolute;inset-inline-start:var(--pp-space-3);top:50%;transform:translateY(-50%);color:var(--pp-muted);pointer-events:none}
${F} .pp-op-appbar-search .pp-input{padding-inline-start:calc(var(--pp-space-3) + 1.125rem + var(--pp-space-2));background:var(--pp-surface-alt)}
/* Inputs, chips and outlined buttons keep an edge of 3:1 or more on every surface (--pp-control-border). */
${F} .pp-input,${F} .pp-chip:not([aria-pressed=true]),${F} .pp-btn[data-kind=secondary],${F} .pp-op-choice{border-color:var(--pp-control-border)}
/* On tinted bars and banners the control edge steps up to the muted text colour to keep 3:1. */
${F} :is(.pp-bulk-bar,.pp-op-banner,.pp-op-alert) :is(.pp-input,.pp-btn[data-kind=secondary]){border-color:var(--pp-muted)}
${F} .pp-op-appbar-end{display:flex;align-items:center;gap:var(--pp-space-3);margin-inline-start:auto}
${F} .pp-op-icon-btn{position:relative;display:inline-grid;place-items:center;width:2.5rem;height:2.5rem;padding:0;border:0;border-radius:var(--pp-radius-md);background:transparent;color:var(--pp-text);cursor:pointer}
${F} .pp-op-icon-btn:hover{background:var(--pp-surface-alt)}
${F} .pp-op-badge-count{position:absolute;top:var(--pp-space-1);inset-inline-end:var(--pp-space-1);min-width:1.125rem;padding:0 var(--pp-space-1);border-radius:var(--pp-radius-pill);background:var(--pp-accent);color:var(--pp-accent_text);font-size:var(--pp-type-1);font-weight:var(--pp-weight-semibold);line-height:1.125rem;text-align:center;font-variant-numeric:tabular-nums}
${F} .pp-op-user{display:flex;align-items:center;gap:var(--pp-space-2);margin:0;min-width:0}
${F} .pp-op-user .pp-avatar{font-size:var(--pp-type-2)}
${F} .pp-op-user-text{display:grid;line-height:var(--pp-lh-tight)}
${F} .pp-op-user-name{font-weight:var(--pp-weight-medium);white-space:nowrap}
${F} .pp-op-user-role{color:var(--pp-muted);font-size:var(--pp-type-1);white-space:nowrap}

${F} .pp-op-nav{position:relative;display:flex;flex-direction:column;gap:var(--pp-space-3);box-sizing:border-box;height:100%;background:var(--pp-surface);padding:var(--pp-space-4) var(--pp-space-3)}
${F} .pp-op-nav-title{margin:0;padding:0 var(--pp-space-3);color:var(--pp-muted);font-size:var(--pp-type-1);font-weight:var(--pp-weight-semibold);letter-spacing:.04em;text-transform:uppercase}
${F} .pp-op-nav-list{display:grid;gap:var(--pp-space-1);margin:0;padding:0;list-style:none}
${F} .pp-op-nav-secondary{margin-top:auto;padding-top:var(--pp-space-3);border-top:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-nav-item{display:flex;align-items:center;gap:var(--pp-space-3);min-height:2.25rem;padding:var(--pp-space-2) var(--pp-space-3);border-radius:var(--pp-radius-md);color:var(--pp-muted);font-weight:var(--pp-weight-medium);text-decoration:none}
${F} .pp-op-nav-item:hover{background:var(--pp-surface-alt);color:var(--pp-text)}
${F} .pp-op-nav-item[aria-current="page"]{background:var(--pp-soft);color:var(--pp-text)}
${F} .pp-op-nav-item[aria-current="page"] .pp-op-icon{color:var(--pp-accent)}
${F} .pp-op-nav-label{flex:1;min-width:0;overflow-wrap:anywhere}
${F} .pp-op-nav-count{min-width:1.5rem;padding:0 var(--pp-space-1);border-radius:var(--pp-radius-pill);background:var(--pp-surface-alt);color:var(--pp-text);font-size:var(--pp-type-1);text-align:center;font-variant-numeric:tabular-nums}

${F} .pp-op-header{display:grid;gap:var(--pp-space-3);min-width:0}
${F} .pp-op-breadcrumb ol{display:flex;flex-wrap:wrap;gap:var(--pp-space-1);margin:0;padding:0;list-style:none;color:var(--pp-muted);font-size:var(--pp-type-2)}
${F} .pp-op-breadcrumb li+li::before{content:"/";margin-inline-end:var(--pp-space-1);color:var(--pp-op-line-strong)}
${F} .pp-op-breadcrumb a{color:inherit;text-decoration:none}
${F} .pp-op-breadcrumb a:hover{color:var(--pp-text);text-decoration:underline}
${F} .pp-op-header-row{display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:var(--pp-space-3) var(--pp-space-4)}
${F} .pp-op-identity{flex:1 1 20rem;min-width:0}
${F} .pp-op-title-row{display:flex;flex-wrap:wrap;align-items:center;gap:var(--pp-space-2) var(--pp-space-3)}
${F} .pp-op-title{margin:0;font-family:var(--pp-font-heading);font-size:var(--pp-type-5);font-weight:var(--pp-weight-semibold);line-height:var(--pp-lh-tight);letter-spacing:var(--pp-tracking-heading);overflow-wrap:anywhere}
${F} .pp-op-context{margin:var(--pp-space-1) 0 0;color:var(--pp-muted)}
${F} .pp-op-header-actions{display:flex;flex-wrap:wrap;gap:var(--pp-space-2)}
${F} .pp-op-banner{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--pp-space-2) var(--pp-space-3);padding:var(--pp-space-2) var(--pp-space-2) var(--pp-space-2) var(--pp-space-3);border-radius:var(--pp-radius-md);background:var(--pp-status-warning-bg);color:var(--pp-status-warning-fg)}
${F} .pp-op-banner p{display:flex;align-items:center;gap:var(--pp-space-2);margin:0}

${F} .pp-op-toolbar{display:flex;flex-wrap:wrap;align-items:center;gap:var(--pp-space-2) var(--pp-space-3);min-width:0}
${F} .pp-op-toolbar .pp-filters{flex:1 1 28rem;margin:0}
${F} .pp-op-period{display:flex;align-items:center;gap:var(--pp-space-1)}
${F} .pp-op-period .pp-btn{height:2.25rem;padding-block:0}
${F} .pp-op-period .pp-btn[aria-label]{min-width:2.25rem;padding-inline:var(--pp-space-2);font-size:var(--pp-type-4)}
${F} .pp-op-period-label{margin:0 var(--pp-space-2);font-size:var(--pp-type-4);font-weight:var(--pp-weight-semibold);white-space:nowrap}
${F} .pp-op-segments{display:inline-flex;gap:var(--pp-space-1);padding:var(--pp-space-1);border-radius:var(--pp-radius-md);background:var(--pp-surface-alt)}
${F} .pp-op-segment{padding:var(--pp-space-1) var(--pp-space-3);border:var(--pp-op-bw) solid transparent;border-radius:var(--pp-radius-sm);background:transparent;color:var(--pp-muted);font:inherit;font-size:var(--pp-type-2);font-weight:var(--pp-weight-medium);cursor:pointer}
${F} .pp-op-segment[aria-pressed="true"]{border-color:var(--pp-op-line-strong);background:var(--pp-surface);color:var(--pp-text)}
${F} .pp-op-summary{margin:0 0 0 auto;color:var(--pp-muted);font-size:var(--pp-type-2);font-variant-numeric:tabular-nums}

${F} .pp-op-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(9rem,1fr));margin:0;background:var(--pp-surface);border:var(--pp-op-bw) solid var(--pp-op-line);border-radius:var(--pp-radius-lg)}
${F} .pp-op-stat{display:grid;align-content:start;gap:var(--pp-space-1);min-width:0;padding:var(--pp-space-3) var(--pp-space-4);border-inline-start:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-stat:first-child{border-inline-start:0}
${F} .pp-op-stat dt{color:var(--pp-muted);font-size:var(--pp-type-2)}
${F} .pp-op-stat dd{margin:0}
${F} .pp-op-stat-value{font-size:var(--pp-type-5);font-weight:var(--pp-weight-semibold);line-height:var(--pp-lh-tight);font-variant-numeric:tabular-nums}
${F} .pp-op-stat-unit{margin-inline-start:var(--pp-space-1);color:var(--pp-muted);font-size:var(--pp-type-2);font-weight:var(--pp-weight-regular)}
${F} .pp-op-stat-note{color:var(--pp-muted);font-size:var(--pp-type-2)}

${F} .pp-op-inbox{display:grid;align-content:start;min-width:0;padding-top:var(--pp-space-4);background:var(--pp-surface);border:var(--pp-op-bw) solid var(--pp-op-line);border-radius:var(--pp-radius-lg)}
${F} .pp-op-inbox>.pp-section-head{margin-inline:var(--pp-space-4)}
${F} .pp-op-inbox>.pp-op-bulk{margin:0 var(--pp-space-4) var(--pp-space-3)}
${F} .pp-op-items{margin:0;padding:0;list-style:none;border-top:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-item{display:flex;align-items:flex-start;border-bottom:var(--pp-op-bw) solid var(--pp-op-line);border-inline-start:.1875rem solid transparent}
${F} .pp-op-item:last-child{border-bottom:0}
/* Only a filled last row needs the list corner; an unfilled one stays a plain row, not a nested card. */
${F} .pp-op-item:last-child[data-selected],${F} .pp-op-item:last-child>a.pp-op-item-main:hover{border-end-start-radius:var(--pp-radius-lg);border-end-end-radius:var(--pp-radius-lg)}
${F} .pp-op-item-select{padding:var(--pp-space-3) 0 0 var(--pp-space-4)}
${F} .pp-op-item-select input,${F} .pp-op-task-check input{width:1rem;height:1rem;margin:0;accent-color:var(--pp-accent)}
${F} .pp-op-item-main{display:grid;gap:var(--pp-space-1);flex:1;min-width:0;padding:var(--pp-space-3) var(--pp-space-4);color:inherit;text-decoration:none}
${F} a.pp-op-item-main:hover{background:var(--pp-surface-alt)}
${F} .pp-op-item[data-selected]{background:var(--pp-soft);border-inline-start-color:var(--pp-accent)}
${F} .pp-op-item[data-selected] a.pp-op-item-main:hover{background:transparent}
${F} .pp-op-item-top{display:flex;flex-wrap:wrap;align-items:center;gap:var(--pp-space-2);min-width:0}
${F} .pp-op-item-value{margin-inline-start:auto;font-weight:var(--pp-weight-semibold);font-variant-numeric:tabular-nums;white-space:nowrap}
${F} .pp-op-item-title{font-weight:var(--pp-weight-medium);overflow-wrap:anywhere}

${F} .pp-op-record,${F} .pp-op-change{display:grid;align-content:start;gap:var(--pp-space-4)}
${F} .pp-op-record-head{display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:space-between;gap:var(--pp-space-3)}
${F} .pp-op-record-id{display:grid;gap:var(--pp-space-1);flex:1 1 16rem;min-width:0}
${F} .pp-op-record-top{display:flex;flex-wrap:wrap;align-items:center;gap:var(--pp-space-2);margin:0}
${F} .pp-op-record-title{margin:0;font-size:var(--pp-type-4);font-weight:var(--pp-weight-semibold);line-height:var(--pp-lh-tight);overflow-wrap:anywhere}
${F} .pp-op-record-value{display:grid;justify-items:end;gap:var(--pp-space-1);margin:0;text-align:end}
${F} .pp-op-record-value span{color:var(--pp-muted);font-size:var(--pp-type-2)}
${F} .pp-op-record-value strong{font-size:var(--pp-type-5);font-weight:var(--pp-weight-semibold);line-height:var(--pp-lh-tight);font-variant-numeric:tabular-nums;white-space:nowrap}
${F} .pp-op-fields{display:grid;grid-template-columns:repeat(auto-fill,minmax(10rem,1fr));gap:var(--pp-space-3) var(--pp-space-4);margin:0}
${F} .pp-op-field-row{display:grid;align-content:start;gap:var(--pp-space-1);min-width:0}
${F} .pp-op-field-row dt{color:var(--pp-muted);font-size:var(--pp-type-2)}
${F} .pp-op-field-row dd{margin:0;overflow-wrap:anywhere}
${F} .pp-op-field-row dd[data-role="id"]{font-family:var(--pp-font-mono);font-size:var(--pp-type-2)}
${F} .pp-op-field-row dd[data-role="number"],${F} .pp-op-field-row dd[data-role="date"]{font-variant-numeric:tabular-nums}
${F} .pp-op-fields-stacked{grid-template-columns:minmax(0,1fr);gap:0}
${F} .pp-op-fields-stacked .pp-op-field-row{grid-template-columns:minmax(8rem,1fr) minmax(0,2fr);gap:var(--pp-space-3);padding:var(--pp-space-2) 0;border-top:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-subsection{display:grid;gap:var(--pp-space-2);min-width:0;padding-top:var(--pp-space-4);border-top:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-subtitle{margin:0;font-size:var(--pp-type-3);font-weight:var(--pp-weight-semibold)}
${F} .pp-op-body{margin:0;max-width:72ch}
${F} .pp-op-files,${F} .pp-op-chain{display:grid;gap:var(--pp-space-2);margin:0;padding:0;list-style:none}
${F} .pp-op-files li{display:flex;flex-wrap:wrap;align-items:center;gap:var(--pp-space-2)}
${F} .pp-op-files .pp-op-icon{color:var(--pp-muted)}
${F} .pp-op-file-meta{color:var(--pp-muted);font-size:var(--pp-type-2);font-variant-numeric:tabular-nums}
${F} .pp-op-chain-step{display:flex;flex-wrap:wrap;align-items:center;gap:var(--pp-space-1) var(--pp-space-3)}
${F} .pp-op-chain-text{display:grid;flex:1 1 8rem;min-width:0}
${F} .pp-op-chain-name{font-weight:var(--pp-weight-medium)}
${F} .pp-op-chain-role{color:var(--pp-muted);font-size:var(--pp-type-2)}
${F} .pp-op-chain-status{display:grid;flex:0 1 auto;justify-items:end;gap:var(--pp-space-1);max-width:50%;min-width:0;margin-inline-start:auto;text-align:end;overflow-wrap:break-word}
${F} .pp-op-chain-date{color:var(--pp-muted);font-size:var(--pp-type-1);font-variant-numeric:tabular-nums}
/* View-only tables: row commands, selection and bulk actions come from dataTable, so they hide here. */
.pp-frame[data-profile="ops"][data-modifiers~="read-only"] .pp-op-table-region :is(.pp-row-actions,.pp-select,.pp-bulk-bar),.pp-frame[data-profile="ops"][data-modifiers~="read-only"] .pp-op-table-region .pp-data-table:has(.pp-row-actions) thead tr>:last-child{display:none}
/* While a save is pending, table commands stop too (dataTable draws them, so they hide here like view-only). */
.pp-frame[data-profile="ops"][data-modifiers~="saving"] .pp-op-table-region :is(.pp-row-actions,.pp-bulk-bar),.pp-frame[data-profile="ops"][data-modifiers~="saving"] .pp-op-table-region .pp-data-table:has(.pp-row-actions) thead tr>:last-child{display:none}
${F} .pp-op-record>.pp-op-note{margin-top:var(--pp-space-2)}
/* Destructive actions (UX-R-02): the danger trigger sits apart from the other actions, opens an inline confirm step that names what is lost, or carries an undo note. */
${F} :is(.pp-op-actions,.pp-bulk-actions,.pp-op-header-actions)>:is(.pp-op-confirm,[data-destructive]):not(:first-child){margin-inline-start:var(--pp-space-4)}
${F} :is(.pp-op-actions,.pp-bulk-actions,.pp-op-header-actions)>:is(.pp-op-confirm,[data-destructive]):first-child:not(:last-child){margin-inline-end:var(--pp-space-4)}
${F} .pp-op-confirm{max-width:100%}
${F} .pp-op-confirm>summary{list-style:none;cursor:pointer}
${F} .pp-op-confirm>summary::-webkit-details-marker{display:none}
${F} .pp-op-confirm[open]{display:flex;flex:1 1 100%;flex-direction:column;align-items:flex-end}
${F} :is(.pp-op-actions,.pp-op-header-actions):has(>.pp-op-confirm[open]){justify-content:flex-end}
${F} .pp-op-confirm:not([open])>.pp-op-confirm-panel{display:none}
${F} .pp-op-confirm-panel{display:grid;gap:var(--pp-space-3);max-width:28rem;margin-top:var(--pp-space-2);padding:var(--pp-space-3) var(--pp-space-4);border:var(--pp-op-bw) solid var(--pp-status-danger-fg);border-radius:var(--pp-radius-md);background:var(--pp-surface);text-align:start}
${F} .pp-op-confirm-text{display:flex;align-items:flex-start;gap:var(--pp-space-2);margin:0;color:var(--pp-text);font-size:var(--pp-type-2);white-space:normal}
${F} :is(.pp-op-confirm-text,.pp-op-consequence)>.pp-op-icon{flex:none;color:var(--pp-status-danger-fg)}
${F} .pp-op-confirm-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:var(--pp-space-2);margin:0}
${F} :is(.pp-op-undo,.pp-op-consequence){display:flex;flex-basis:100%;align-items:flex-start;gap:var(--pp-space-2);margin:0;color:var(--pp-muted);font-size:var(--pp-type-2)}
${F} .pp-op-consequence{margin-top:var(--pp-space-3)}
${F} .pp-op-undo>.pp-op-icon{flex:none}
/* Required content a helper rejected (preview only; strict handoff rendering throws instead). */
${F} .pp-op-invalid{margin:0;padding:var(--pp-space-2) var(--pp-space-3);border:var(--pp-op-bw) dashed var(--pp-status-danger-fg);border-radius:var(--pp-radius-md);background:var(--pp-status-danger-bg);color:var(--pp-status-danger-fg);font-size:var(--pp-type-2)}
${F} .pp-op-record-actions,${F} .pp-op-form-actions{justify-content:flex-end;padding-top:var(--pp-space-4);border-top:var(--pp-op-bw) solid var(--pp-op-line)}

${F} .pp-op-alert{display:grid;gap:var(--pp-space-2);min-width:0;padding:var(--pp-space-3) var(--pp-space-4);border-radius:var(--pp-radius-md);background:var(--pp-status-warning-bg);color:var(--pp-text)}
${F} .pp-op-alert[data-tone="danger"]{background:var(--pp-status-danger-bg)}
${F} .pp-op-alert-title{margin:0;color:var(--pp-status-warning-fg);font-size:var(--pp-type-3);font-weight:var(--pp-weight-semibold)}
${F} .pp-op-alert[data-tone="danger"] .pp-op-alert-title{color:var(--pp-status-danger-fg)}
${F} .pp-op-alert p,${F} .pp-op-alert ul{margin:0}
${F} .pp-op-alert ul{padding-inline-start:var(--pp-space-4)}
${F} .pp-op-alert a{color:var(--pp-text)}
${F} .pp-op-compare-wrap{position:relative;min-width:0;overflow-x:auto}
${F} .pp-op-diff{width:100%;border-collapse:collapse;font-size:var(--pp-type-2)}
${F} .pp-op-diff th,${F} .pp-op-diff td{padding:var(--pp-space-1) var(--pp-space-2);text-align:start;vertical-align:top;border-top:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-diff thead th{border-top:0;color:var(--pp-muted);font-weight:var(--pp-weight-semibold)}
${F} .pp-op-diff tbody th{font-weight:var(--pp-weight-medium)}
${F} .pp-op-diff th:first-child{padding-inline-start:0}
${F} .pp-op-diff td,${F} .pp-op-diff thead th:not(:first-child){text-align:end;font-variant-numeric:tabular-nums}
${F} .pp-op-diff-before{color:var(--pp-muted)}
${F} .pp-op-diff-after{font-weight:var(--pp-weight-medium)}
${F} .pp-op-empty-value{color:var(--pp-muted)}

${F} .pp-op-form-panel{display:grid;align-content:start;gap:var(--pp-space-4)}
${F} .pp-op-form-panel>.pp-section-head{margin:0}
${F} .pp-op-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(13rem,1fr));gap:var(--pp-space-4)}
${F} .pp-op-field{display:grid;align-content:start;gap:var(--pp-space-1);min-width:0;margin:0;padding:0;border:0}
${F} .pp-op-field[data-type="textarea"],${F} .pp-op-field[data-type="radio"],${F} .pp-op-field[data-type="checkbox-group"]{grid-column:1/-1}
${F} .pp-op-label{padding:0;font-size:var(--pp-type-2);font-weight:var(--pp-weight-medium)}
${F} .pp-op-req{margin-inline-start:var(--pp-space-1);color:var(--pp-status-danger-fg)}
${F} .pp-op-hint,${F} .pp-op-policy{margin:0;color:var(--pp-muted);font-size:var(--pp-type-2);overflow-wrap:anywhere}
${F} .pp-op-error{margin:0;color:var(--pp-status-danger-fg);font-size:var(--pp-type-2);font-weight:var(--pp-weight-medium)}
.pp-frame[data-profile="ops"][data-modifiers~="validation"] .pp-op-field[data-invalid] .pp-input{border-color:var(--pp-status-danger-fg)}
${F} .pp-op-form[aria-busy="true"] :is(.pp-input,.pp-op-choice),${F} .pp-op-perm-edit:has(input:disabled){opacity:.6;cursor:not-allowed}
${F} .pp-op-textarea{min-height:5.5rem;resize:vertical}
${F} .pp-op-choices{display:grid;gap:var(--pp-space-2)}
${F} .pp-op-field[data-type="radio"] .pp-op-choices{grid-template-columns:repeat(auto-fit,minmax(min(10rem,100%),1fr))}
${F} .pp-op-field[data-type="checkbox-group"] .pp-op-choices{grid-template-columns:repeat(auto-fill,minmax(min(15rem,100%),1fr))}
${F} .pp-op-choice{display:flex;align-items:flex-start;gap:var(--pp-space-2);min-width:0;padding:var(--pp-space-2) var(--pp-space-3);border:var(--pp-op-bw) solid var(--pp-control-border);border-radius:var(--pp-radius-md);background:var(--pp-surface);cursor:pointer}
${F} .pp-op-choice:has(input:checked){border-color:var(--pp-accent);background:var(--pp-soft)}
${F} .pp-op-choice input{flex:none;width:1rem;height:1rem;margin:var(--pp-space-1) 0 0;accent-color:var(--pp-accent)}
${F} .pp-op-choice-text{display:grid;min-width:0;overflow-wrap:anywhere}
${F} .pp-op-choice-hint{color:var(--pp-muted);font-size:var(--pp-type-2)}
${F} .pp-op-input-unit{display:flex;flex-wrap:wrap;align-items:center;gap:var(--pp-space-2);min-width:0}
${F} .pp-op-input-unit>.pp-input{flex:1 1 8rem;min-width:0}
${F} .pp-op-unit{color:var(--pp-muted);font-size:var(--pp-type-2);white-space:nowrap}
${F} .pp-op-readonly{display:grid;gap:var(--pp-space-3)}

${F} .pp-op-stages{display:grid;align-content:start;gap:var(--pp-space-4)}
${F} .pp-op-stages>.pp-section-head{margin:0}
${F} .pp-op-steps{display:grid;margin:0;padding:0;list-style:none}
${F} .pp-op-step{position:relative;display:grid;align-content:start;grid-template-columns:auto minmax(0,1fr);gap:var(--pp-space-3);padding-bottom:var(--pp-space-4)}
${F} .pp-op-step:last-child{padding-bottom:0}
${F} .pp-op-step:not(:last-child)::after{content:"";position:absolute;inset-inline-start:calc(1rem - .5px);top:calc(2rem + var(--pp-space-1));bottom:var(--pp-space-1);width:1px;background:var(--pp-op-line-strong)}
${F} .pp-op-step-marker{display:inline-grid;place-items:center;width:2rem;height:2rem;border:var(--pp-op-bw) solid var(--pp-op-line-strong);border-radius:50%;background:var(--pp-surface);color:var(--pp-muted);font-size:var(--pp-type-2);font-weight:var(--pp-weight-semibold);font-variant-numeric:tabular-nums}
${F} .pp-op-step-marker .pp-op-icon{width:1rem;height:1rem}
${F} .pp-op-step[data-step="done"] .pp-op-step-marker{border-color:transparent;background:var(--pp-status-success-bg);color:var(--pp-status-success-fg)}
${F} .pp-op-step[data-step="current"] .pp-op-step-marker{border-color:var(--pp-accent);background:var(--pp-accent);color:var(--pp-accent_text)}
${F} .pp-op-step[data-step="blocked"] .pp-op-step-marker{border-color:transparent;background:var(--pp-status-danger-bg);color:var(--pp-status-danger-fg)}
${F} .pp-op-step-body{display:grid;align-content:start;gap:var(--pp-space-1);min-width:0;padding-top:var(--pp-space-1)}
${F} .pp-op-step-body p{margin:0}
${F} .pp-op-step-name{font-weight:var(--pp-weight-semibold);overflow-wrap:anywhere}
${F} .pp-op-step-state,${F} .pp-op-step-owner{color:var(--pp-muted);font-size:var(--pp-type-2)}
${F} .pp-op-step[data-step="current"] .pp-op-step-state{color:var(--pp-text);font-weight:var(--pp-weight-medium)}
${F} .pp-op-step[data-step="blocked"] .pp-op-step-state{color:var(--pp-status-danger-fg);font-weight:var(--pp-weight-medium)}
${F} .pp-op-step-note{font-size:var(--pp-type-2)}
${F} .pp-op-steps-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--pp-space-3);padding-top:var(--pp-space-4);border-top:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-steps-sla{display:flex;align-items:center;gap:var(--pp-space-2);margin:0;color:var(--pp-muted);font-size:var(--pp-type-2)}
${F} .pp-op-steps-foot>.pp-op-note{flex-basis:100%}
${F} .pp-layout[data-template="op-workflow"][data-variant="stages"] .pp-op-steps{grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:var(--pp-space-3)}
${F} .pp-layout[data-template="op-workflow"][data-variant="stages"] .pp-op-step{grid-template-columns:minmax(0,1fr);padding-bottom:0}
${F} .pp-layout[data-template="op-workflow"][data-variant="stages"] .pp-op-step:not(:last-child)::after{top:1rem;bottom:auto;inset-inline-start:calc(2rem + var(--pp-space-2));inset-inline-end:0;width:auto;height:1px}
${F} .pp-op-activity .pp-section-head{margin-bottom:var(--pp-space-4)}
${F} .pp-op-more{margin:var(--pp-space-4) 0 0;color:var(--pp-muted);font-size:var(--pp-type-2)}

${F} .pp-op-task-panel{display:grid;align-content:start;gap:var(--pp-space-4)}
${F} .pp-op-task-panel>.pp-section-head,${F} .pp-op-task-panel>.pp-op-bulk{margin:0}
${F} .pp-op-task-group{display:grid;gap:var(--pp-space-2)}
${F} .pp-op-tasks{margin:0;padding:0;list-style:none;border-top:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-task{display:grid;grid-template-columns:auto minmax(0,1fr) minmax(9rem,11rem) minmax(6rem,8rem) minmax(4.5rem,6rem);align-items:center;gap:var(--pp-space-3);padding:var(--pp-space-2) 0;border-bottom:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-task>p,${F} .pp-op-task-main>p{margin:0}
${F} .pp-op-task-check{display:inline-flex}
${F} .pp-op-task-controls{display:inline-flex;align-items:center;gap:var(--pp-space-3)}
/* Completion is a round toggle, so it never reads as the square selection box beside it. */
${F} .pp-op-complete{display:inline-flex;align-items:center;justify-content:center;width:2rem;height:2rem;margin:0;padding:0;border:0;border-radius:var(--pp-radius-pill);background:transparent;color:var(--pp-muted);cursor:pointer}
${F} .pp-op-complete:hover .pp-op-complete-mark{border-color:var(--pp-accent)}
${F} .pp-op-complete-mark{display:inline-flex;align-items:center;justify-content:center;width:1.25rem;height:1.25rem;border:2px solid var(--pp-control-border);border-radius:var(--pp-radius-pill)}
${F} .pp-op-complete-mark .pp-op-icon{width:.875rem;height:.875rem;opacity:0}
${F} .pp-op-complete[aria-pressed="true"] .pp-op-complete-mark{border-color:var(--pp-status-success-fg);background:var(--pp-status-success-fg);color:var(--pp-surface)}
${F} .pp-op-complete[aria-pressed="true"] .pp-op-icon{opacity:1}
${F} .pp-op-task-select{padding-inline-end:var(--pp-space-3);border-inline-end:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-bulk-total{margin-inline-start:var(--pp-space-2);font-weight:var(--pp-weight-semibold);font-variant-numeric:tabular-nums}
${F} .pp-op-bulk-comment{display:grid;flex:1 1 auto;gap:var(--pp-space-1);min-width:min(100%,16rem)}
${F} .pp-op-event-kind,${F} .pp-op-block-kind{color:var(--pp-muted)}
${F} .pp-op-task-state{width:1rem;height:1rem;color:var(--pp-status-success-fg)}
${F} .pp-op-task-state .pp-op-icon{width:1rem;height:1rem}
${F} .pp-op-task-main{display:grid;gap:var(--pp-space-1);min-width:0}
${F} .pp-op-task-title{min-width:0;font-weight:var(--pp-weight-medium)}
${F} .pp-op-task-title .pp-op-code{margin-inline-end:var(--pp-space-2)}
${F} .pp-op-task-title>span:last-child{min-width:0;white-space:normal;overflow-wrap:anywhere}
${F} .pp-op-task[data-done] .pp-op-task-title>span:last-child{color:var(--pp-muted);text-decoration:line-through}
${F} .pp-op-task-owner{display:flex;align-items:center;gap:var(--pp-space-2);min-width:0;font-size:var(--pp-type-2)}
${F} .pp-op-task-owner span:last-child{min-width:0;overflow-wrap:anywhere}
${F} .pp-op-task-due{font-size:var(--pp-type-2)}
${F} .pp-op-task-due-text{color:var(--pp-muted);font-variant-numeric:tabular-nums}
${F} .pp-op-task-flag{justify-self:end}
${F} .pp-op-table-region{min-width:0}
${F} .pp-data-table :is(th,td)[data-role="date"]{text-align:end;font-variant-numeric:tabular-nums}

${F} .pp-op-month-panel,${F} .pp-op-week-panel{padding:0}
${F} .pp-op-month-panel>.pp-op-month:last-child tbody tr:last-child>.pp-op-day:first-child{border-end-start-radius:var(--pp-radius-lg)}
${F} .pp-op-month-panel>.pp-op-month:last-child tbody tr:last-child>.pp-op-day:last-child{border-end-end-radius:var(--pp-radius-lg)}
${F} .pp-op-month{width:100%;border-collapse:collapse;table-layout:fixed}
${F} .pp-op-month th{padding:var(--pp-space-2) var(--pp-space-3);border-bottom:var(--pp-op-bw) solid var(--pp-op-line);color:var(--pp-muted);font-size:var(--pp-type-2);font-weight:var(--pp-weight-semibold);text-align:end}
${F} .pp-op-day{height:7rem;padding:0;vertical-align:top;border:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-month tr>.pp-op-day:first-child{border-inline-start:0}
${F} .pp-op-month tr>.pp-op-day:last-child{border-inline-end:0}
${F} .pp-op-month tbody tr:last-child>.pp-op-day{border-bottom:0}
${F} .pp-op-day[data-outside]{background:var(--pp-surface-alt)}
${F} .pp-op-day-inner{display:grid;align-content:start;gap:var(--pp-space-1);padding:var(--pp-space-1) var(--pp-space-2) var(--pp-space-2)}
${F} .pp-op-day-head{display:flex;align-items:center;justify-content:flex-end;margin:0}
${F} .pp-op-day-num{display:inline-grid;place-items:center;text-align:end;min-width:1.5rem;height:1.5rem;border-radius:var(--pp-radius-pill);font-size:var(--pp-type-2);font-weight:var(--pp-weight-medium);font-variant-numeric:tabular-nums}
${F} .pp-op-day[data-outside] .pp-op-day-num{color:var(--pp-muted)}
${F} .pp-op-day[data-today] .pp-op-day-num{background:var(--pp-accent);color:var(--pp-accent_text)}
${F} .pp-op-day-count{display:none}
${F} .pp-op-events{display:grid;gap:var(--pp-space-1);margin:0;padding:0;list-style:none}
${F} .pp-op-event{display:flex;gap:var(--pp-space-1);min-width:0;padding-inline:var(--pp-space-1) 0;border-inline-start:.1875rem solid var(--pp-op-line-strong);color:var(--pp-text);font-size:var(--pp-type-2);line-height:var(--pp-lh-tight)}
${F} .pp-op-event-time{flex:none;font-weight:var(--pp-weight-semibold);font-variant-numeric:tabular-nums}
${F} .pp-op-event-title{min-width:0;overflow-wrap:anywhere}
${F} .pp-op-day-more{margin:0;padding-inline-start:var(--pp-space-2);color:var(--pp-muted);font-size:var(--pp-type-2)}
${F} .pp-op-legend{display:flex;flex-wrap:wrap;gap:var(--pp-space-2);margin:0;padding:var(--pp-space-3) var(--pp-space-4);list-style:none;border-top:var(--pp-op-bw) solid var(--pp-op-line)}
${tones}
${F} .pp-op-week{display:grid;grid-template-columns:3.5rem;grid-template-rows:minmax(3rem,auto);grid-auto-flow:column;grid-auto-columns:minmax(0,1fr)}
${slotRows}
${F} .pp-op-hours{grid-column:1;grid-row:2/-1;display:grid;grid-template-rows:subgrid;margin:0;padding:0 0 var(--pp-space-2);list-style:none;border-inline-end:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-hours li{padding-inline-end:var(--pp-space-2);color:var(--pp-muted);font-size:var(--pp-type-1);text-align:end;font-variant-numeric:tabular-nums;transform:translateY(-.6em)}
${F} .pp-op-weekday{grid-row:1/-1;display:grid;grid-template-rows:subgrid;grid-template-columns:minmax(0,1fr);min-width:0;border-inline-start:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-hours+.pp-op-weekday{border-inline-start:0}
${F} .pp-op-weekday-head{grid-row:1;display:flex;align-items:center;margin:0;padding:0 var(--pp-space-3);border-bottom:var(--pp-op-bw) solid var(--pp-op-line);font-size:var(--pp-type-3);font-weight:var(--pp-weight-semibold);white-space:nowrap}
${F} .pp-op-weekday[data-today] .pp-op-weekday-head{color:var(--pp-accent)}
${F} .pp-op-weekday[data-today] .pp-op-weekday-grid{background:color-mix(in srgb,var(--pp-soft) 45%,transparent)}
${F} .pp-op-week-panel>.pp-op-week:last-child>.pp-op-weekday:last-child .pp-op-weekday-grid{border-end-end-radius:var(--pp-radius-lg)}
${F} .pp-op-weekday-grid{grid-row:2/-1;display:grid;grid-template-rows:subgrid;grid-template-columns:repeat(12,minmax(0,1fr));margin:0;padding:0 var(--pp-space-1);list-style:none}
${F} .pp-op-slot{grid-column:1/-1;margin-inline:calc(-1 * var(--pp-space-1));border-top:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-slot:first-child{border-top:0}
${F} .pp-op-block{grid-column:1/-1;z-index:1;display:grid;align-content:start;gap:1px;min-width:0;margin-block:var(--pp-space-1) 0;border-inline-start:.1875rem solid var(--pp-op-line-strong);padding:var(--pp-space-1) var(--pp-space-2);background:var(--pp-surface);color:var(--pp-text);font-size:var(--pp-type-1);line-height:var(--pp-lh-tight)}
${F} .pp-op-block p{margin:0;min-width:0;overflow-wrap:anywhere;hyphens:auto}
${F} .pp-op-block-more .pp-op-block-title{color:var(--pp-muted);font-weight:var(--pp-weight-medium)}
${F} .pp-op-block-overflow{display:none}
${F} .pp-op-block-time{color:var(--pp-muted);font-variant-numeric:tabular-nums}
${F} .pp-op-block-title{font-weight:var(--pp-weight-semibold)}
${F} .pp-op-block-meta{color:var(--pp-muted)}
${placement}
${weekLanes}
${F} .pp-op-agenda-panel{display:grid;align-content:start;gap:var(--pp-space-2)}
${F} .pp-op-agenda-panel>.pp-section-head{margin:0 0 var(--pp-space-2)}
${F} .pp-op-agenda{display:grid;gap:var(--pp-space-4);margin:0;padding:0;list-style:none}
${F} .pp-op-agenda-day{display:grid;gap:var(--pp-space-2)}
${F} .pp-op-agenda-date{margin:0;color:var(--pp-muted);font-size:var(--pp-type-2);font-weight:var(--pp-weight-semibold)}
${F} .pp-op-agenda-day[data-today] .pp-op-agenda-date{color:var(--pp-accent)}
${F} .pp-op-agenda-events{margin:0;padding:0;list-style:none;border-top:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-agenda-event{display:grid;grid-template-columns:5.5rem minmax(0,1fr) fit-content(14rem);align-items:start;gap:var(--pp-space-1) var(--pp-space-3);padding:var(--pp-space-2) 0;border-bottom:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-agenda-event p{margin:0}
${F} .pp-op-agenda-tag{min-width:0;text-align:end;overflow-wrap:break-word}
${F} .pp-op-agenda-time{display:grid;font-size:var(--pp-type-2);font-variant-numeric:tabular-nums}
${F} .pp-op-agenda-time span{color:var(--pp-muted)}
${F} .pp-op-agenda-main{display:grid;gap:var(--pp-space-1);min-width:0}
${F} .pp-op-agenda-title{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 var(--pp-space-2);font-weight:var(--pp-weight-medium)}
${F} .pp-op-agenda-free{margin:0;color:var(--pp-muted);font-size:var(--pp-type-2)}
${F} .pp-layout[data-template="op-calendar"][data-variant="month"] [data-region="upcoming"] .pp-op-agenda-event{grid-template-columns:3.5rem minmax(0,1fr)}
${F} .pp-layout[data-template="op-calendar"][data-variant="month"] [data-region="upcoming"] .pp-op-agenda-tag{grid-column:2;text-align:start}

${F} .pp-op-board-region{display:grid;gap:var(--pp-space-3);min-width:0}
${F} .pp-op-board-region>.pp-section-head{margin:0}
${F} .pp-op-board{position:relative;display:grid;grid-auto-flow:column;grid-auto-columns:minmax(15rem,1fr);align-items:stretch;gap:0;overflow-x:auto;padding-bottom:var(--pp-space-1)}
${F} .pp-op-column{display:grid;align-content:start;gap:var(--pp-space-2);min-width:0;padding:0 var(--pp-space-3);border-inline-start:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-column:first-child{padding-inline-start:0;border-inline-start:0}
${F} .pp-op-column:last-child{padding-inline-end:0}
${F} .pp-op-column-head{display:flex;flex-wrap:wrap;align-items:center;gap:var(--pp-space-2);padding:0 0 var(--pp-space-2);border-bottom:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-column-title{margin:0;font-size:var(--pp-type-3);font-weight:var(--pp-weight-semibold)}
${F} .pp-op-column-count{color:var(--pp-muted);font-size:var(--pp-type-2);font-variant-numeric:tabular-nums}
${F} .pp-op-column-limit,${F} .pp-op-column-total{margin-inline-start:auto;font-size:var(--pp-type-2);font-variant-numeric:tabular-nums}
${F} .pp-op-column-limit{color:var(--pp-muted)}
${F} .pp-op-column-limit+.pp-op-column-total{margin-inline-start:0}
${F} .pp-op-column-limit[data-over]{color:var(--pp-status-danger-fg);font-weight:var(--pp-weight-semibold)}
${F} .pp-op-column-total{font-weight:var(--pp-weight-medium)}
${F} .pp-op-column>.pp-btn{justify-self:start}
${F} .pp-op-cards{display:grid;gap:var(--pp-space-2);margin:0;padding:0;list-style:none}
${F} .pp-op-table-region .pp-data-table:has(.pp-row-actions) tbody tr>:last-child{position:sticky;inset-inline-end:0;background:var(--pp-surface)}
${F} .pp-op-table-region .pp-data-table:has(.pp-row-actions) :is(thead,tbody) tr>:last-child::before{content:"";position:absolute;inset-block:0;inset-inline-start:0;border-inline-start:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-table-region .pp-data-table:has(.pp-row-actions) thead tr>:last-child{position:sticky;inset-inline-end:0}
${F} .pp-op-card{display:grid;gap:var(--pp-space-1);min-width:0;padding:var(--pp-space-3);border:var(--pp-op-bw) solid var(--pp-op-line);border-radius:var(--pp-radius-md);background:var(--pp-surface)}
${F} .pp-op-card>p{margin:0}
${F} .pp-op-card-top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--pp-space-2)}
${F} .pp-op-card-value{text-align:end;font-size:var(--pp-type-2);font-weight:var(--pp-weight-semibold);font-variant-numeric:tabular-nums;white-space:nowrap}
${F} .pp-op-card-title{font-weight:var(--pp-weight-medium);line-height:var(--pp-lh-tight);overflow-wrap:anywhere}
${F} .pp-op-card-tags{display:flex;flex-wrap:wrap;gap:var(--pp-space-1);min-width:0}
${F} .pp-op-card-foot{display:flex;flex-wrap:wrap;align-items:center;gap:var(--pp-space-2);padding-top:var(--pp-space-1);color:var(--pp-muted);font-size:var(--pp-type-2)}
${F} .pp-op-card-owner{min-width:0;overflow-wrap:anywhere}
${F} .pp-op-card-due{margin-inline-start:auto;text-align:end;font-variant-numeric:tabular-nums;white-space:nowrap}
${F} .pp-op-lanes-wrap{position:relative;min-width:0;overflow-x:auto;background:var(--pp-surface);border:var(--pp-op-bw) solid var(--pp-op-line);border-radius:var(--pp-radius-lg)}
${F} .pp-op-lanes{width:100%;min-width:60rem;border-collapse:collapse;table-layout:fixed}
${laneWidths}
${F} .pp-op-lanes thead th{padding:var(--pp-space-2) var(--pp-space-3);border-bottom:var(--pp-op-bw) solid var(--pp-op-line);background:var(--pp-surface-alt);color:var(--pp-muted);font-size:var(--pp-type-2);font-weight:var(--pp-weight-semibold);text-align:start}
${F} .pp-op-lanes-col{display:flex;align-items:baseline;justify-content:space-between;gap:var(--pp-space-2)}
${F} .pp-op-lanes-col .pp-op-column-count{text-align:end;font-weight:var(--pp-weight-regular)}
${F} .pp-op-lanes thead td{width:11rem;background:var(--pp-surface-alt);border-bottom:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-lanes tbody th,${F} .pp-op-lanes tbody td{padding:var(--pp-space-2);vertical-align:top;border-top:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-lanes tbody tr:first-child>*{border-top:0}
${F} .pp-op-lanes tbody td{border-inline-start:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-lanes td>.pp-btn{margin-top:var(--pp-space-2)}
${F} .pp-op-lane-head{padding-inline:var(--pp-space-3);text-align:start}
${F} .pp-op-lane-title{display:block;font-weight:var(--pp-weight-semibold)}
${F} .pp-op-lane-meta{display:block;color:var(--pp-muted);font-size:var(--pp-type-2);font-weight:var(--pp-weight-regular)}
${F} .pp-op-lanes .pp-op-card{padding:var(--pp-space-2) var(--pp-space-3)}
${F} .pp-op-card-open{display:inline;margin:0;padding:0;border:0;background:none;color:inherit;font:inherit;text-align:start;cursor:pointer}
${F} .pp-op-card-open:hover{text-decoration:underline}
${F} .pp-op-card-actions{display:flex;justify-content:flex-end;margin:0}
${F} .pp-op-card-actions .pp-btn{min-height:2rem;padding-block:var(--pp-space-1);font-size:var(--pp-type-2)}

${F} .pp-op-feed{display:grid;align-content:start;gap:var(--pp-space-4)}
${F} .pp-op-feed>.pp-section-head,${F} .pp-op-feed>.pp-op-bulk{margin:0}
${F} .pp-op-note-group{display:grid;gap:var(--pp-space-2)}
${F} .pp-op-notes{margin:0;padding:0;list-style:none;border-top:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-note-item{display:flex;align-items:flex-start;gap:var(--pp-space-3);padding:var(--pp-space-3) 0;border-bottom:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-note-item .pp-op-item-select{padding:var(--pp-space-1) 0 0}
${F} .pp-op-unread-dot{flex:none;width:var(--pp-space-2);height:var(--pp-space-2);margin-top:var(--pp-space-2);border-radius:50%}
${F} .pp-op-note-item[data-unread] .pp-op-unread-dot{background:var(--pp-accent)}
${F} .pp-op-note-item .pp-avatar,${F} .pp-op-note-icon{font-size:var(--pp-type-2)}
${F} .pp-op-note-icon{display:inline-grid;place-items:center;flex:none;width:2em;height:2em;border-radius:var(--pp-radius-pill);background:var(--pp-surface-alt);color:var(--pp-muted)}
${F} .pp-op-note-icon .pp-op-icon{width:1rem;height:1rem}
${F} .pp-op-note-main{display:grid;flex:1;gap:var(--pp-space-1);min-width:0}
${F} .pp-op-note-main>p{margin:0}
${F} .pp-op-note-item[data-unread] .pp-op-note-title{font-weight:var(--pp-weight-semibold)}
${F} .pp-op-note-body{color:var(--pp-muted);font-size:var(--pp-type-2)}
${F} .pp-op-note-actions{flex:none}
${F} .pp-op-digest{display:grid;gap:var(--pp-space-3);min-width:0}
${F} .pp-op-digest>.pp-section-head{margin:0}
${F} .pp-op-digest-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(20rem,1fr));align-items:start;gap:var(--pp-space-4)}
${F} .pp-op-digest-group{display:grid;align-content:start;gap:var(--pp-space-3)}
${F} .pp-op-digest-head{display:flex;align-items:center;gap:var(--pp-space-2)}
${F} .pp-op-digest-head .pp-op-group-title{flex:1;color:var(--pp-text);font-size:var(--pp-type-4);letter-spacing:var(--pp-tracking-heading);text-transform:none}
${F} .pp-op-digest-icon{display:inline-grid;place-items:center;flex:none;width:2rem;height:2rem;border-radius:var(--pp-radius-md);background:var(--pp-surface-alt);color:var(--pp-muted)}
${F} .pp-op-digest-summary{margin:0;color:var(--pp-muted);font-size:var(--pp-type-2)}
${F} .pp-op-digest-items{margin:0;padding:0;list-style:none;border-top:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-digest-items li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:0 var(--pp-space-3);padding:var(--pp-space-2) 0;border-bottom:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-digest-items p{margin:0}
${F} .pp-op-digest-title{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 var(--pp-space-2);min-width:0;font-weight:var(--pp-weight-medium)}
${F} .pp-op-digest-value{grid-column:2;grid-row:1;font-weight:var(--pp-weight-semibold);font-variant-numeric:tabular-nums;text-align:end;white-space:nowrap}
${F} .pp-op-digest-note{grid-column:1/-1;color:var(--pp-muted);font-size:var(--pp-type-2)}

${F} .pp-op-trail-panel{display:grid;align-content:start;gap:var(--pp-space-2)}
${F} .pp-op-trail{display:grid;gap:var(--pp-space-5);margin:0;padding:0;list-style:none}
${F} .pp-op-trail-day{display:grid;gap:var(--pp-space-2)}
${F} .pp-op-trail-entries{margin:0;padding:0;list-style:none;border-top:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-trail-entry{display:grid;grid-template-columns:4rem minmax(0,1fr);gap:var(--pp-space-3);padding:var(--pp-space-3) 0;border-bottom:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-trail-time{margin:0;padding-top:var(--pp-space-1);color:var(--pp-muted);font-family:var(--pp-font-mono);font-size:var(--pp-type-2)}
${F} .pp-op-trail-main{display:grid;gap:var(--pp-space-2);min-width:0}
${F} .pp-op-trail-what{display:flex;flex-wrap:wrap;align-items:center;gap:var(--pp-space-2);margin:0}
${F} .pp-op-trail-note{margin:0;color:var(--pp-muted);font-size:var(--pp-type-2)}
${F} .pp-op-trail .pp-op-compare-wrap{max-width:44rem}

${F} .pp-op-matrix-panel{display:grid;align-content:start;gap:var(--pp-space-3);padding:0;background:transparent;border:0;border-radius:0;box-shadow:none}
${F} .pp-op-matrix-panel>.pp-section-head{margin:0}
${F} .pp-op-matrix{width:100%;border-collapse:collapse;font-size:var(--pp-type-3)}
${F} .pp-op-matrix th,${F} .pp-op-matrix td{padding:var(--pp-space-2) var(--pp-space-3);border-top:var(--pp-op-bw) solid var(--pp-op-line);text-align:center;vertical-align:middle}
${F} .pp-op-matrix thead th{border-top:0;background:var(--pp-surface-alt);font-size:var(--pp-type-2);font-weight:var(--pp-weight-semibold);vertical-align:bottom}
${F} .pp-op-matrix-wrap{scroll-padding-inline-start:15rem}
${F} .pp-op-perm-group th>span{position:sticky;inset-inline-start:var(--pp-space-3)}
${F} .pp-op-matrix .pp-op-perm-name{position:sticky;inset-inline-start:0;z-index:1;min-width:15rem;background:var(--pp-surface);text-align:start;font-weight:var(--pp-weight-medium)}
${F} .pp-op-matrix thead .pp-op-perm-name{background:var(--pp-surface-alt);color:var(--pp-muted)}
${F} .pp-op-role-name{display:block;white-space:nowrap}
${F} .pp-op-role-meta{display:block;color:var(--pp-muted);font-size:var(--pp-type-1);font-weight:var(--pp-weight-regular);white-space:nowrap}
${F} .pp-op-perm-desc{display:block;color:var(--pp-muted);font-size:var(--pp-type-2);font-weight:var(--pp-weight-regular)}
${F} .pp-op-perm-group th{padding-top:var(--pp-space-4);background:var(--pp-surface);color:var(--pp-muted);font-size:var(--pp-type-1);font-weight:var(--pp-weight-semibold);letter-spacing:.04em;text-align:start;text-transform:uppercase}
${F} .pp-op-perm-edit,${F} .pp-op-perm-view{display:inline-flex;flex-direction:column;align-items:center;gap:var(--pp-space-1)}
${F} .pp-op-perm-edit{cursor:pointer}
${F} .pp-op-perm-edit input{width:1rem;height:1rem;margin:0;accent-color:var(--pp-accent)}
${F} .pp-op-perm-scope{color:var(--pp-muted);font-size:var(--pp-type-2);white-space:nowrap}
${F} .pp-op-perm-cell{position:relative}
${F} .pp-op-perm-cell[data-changed]{background:var(--pp-soft);outline:2px solid var(--pp-accent);outline-offset:-2px}
${F} .pp-op-perm-changed{position:absolute;inset-block-start:var(--pp-space-1);inset-inline-end:var(--pp-space-1);display:inline-flex;color:var(--pp-accent)}
${F} .pp-op-perm-changed .pp-op-icon,${F} .pp-op-pending .pp-op-icon{width:.875rem;height:.875rem}
${F} .pp-op-perm-view[data-on="true"] .pp-op-icon{color:var(--pp-status-success-fg)}
${F} .pp-op-perm-none{color:var(--pp-muted)}
${F} .pp-op-matrix .pp-op-error{display:block;margin-top:var(--pp-space-1)}
.pp-frame[data-profile="ops"][data-modifiers~="validation"] .pp-op-matrix tr[data-invalid]>*{background:var(--pp-status-danger-bg)}
${F} .pp-op-matrix-foot{display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:var(--pp-space-3)}
${F} .pp-op-pending{display:inline-flex;align-items:center;gap:var(--pp-space-1);margin:0 auto 0 0;color:var(--pp-muted);font-size:var(--pp-type-2)}
${F} .pp-op-pending .pp-op-icon{color:var(--pp-accent)}
${F} .pp-op-matrix-foot>.pp-op-note{flex-basis:100%}

${areas('op-approval-inbox', 'split', 'minmax(16rem,min(24rem,40%)) minmax(0,1fr)', 'auto auto auto 1fr', '"header header" "filters filters" "queue request" "queue decision"', ['header', 'filters', 'queue', 'request', 'decision'])}
${areas('op-approval-inbox', 'focused', 'minmax(0,1fr) minmax(16rem,min(24rem,40%))', 'auto auto 1fr', '"header header" "request chain" "request decision"', ['header', 'request', 'chain', 'decision'])}
${areas('op-audit-log', 'table', 'minmax(0,1fr) minmax(17rem,21rem)', 'auto auto auto', '"header header" "filters filters" "events change"', ['header', 'filters', 'events', 'change'])}
${F} .pp-layout[data-template="op-notifications"][data-variant="feed"] .pp-content{grid-template-columns:minmax(0,60rem)}
${F} .pp-layout[data-template="op-record-form"][data-variant="compact"] .pp-content{grid-template-columns:minmax(0,48rem)}
/* Two-column ops layouts whose regions sit side by side (VIS-R-01): the same wrapping side rail, so neither column is squeezed between the 900px breakpoint and wide screens. */
${rail('op-permissions', 'role', ['role'], ['members'], '26rem', '24rem')}
${rail('op-calendar', 'month', ['calendar'], ['upcoming'], '36rem', '16rem')}
${rail('op-workflow', 'stages', ['summary'], ['activity'], '30rem', '18rem')}
${rail('op-workflow', 'checklist', ['stages'], ['activity'], '30rem', '18rem')}
${rail('op-work-queue', 'split', ['item'], ['queue'], '30rem', '20rem')}
/* Record and form sections: a side rail that wraps below the main column once that column would drop under 36rem, without a breakpoint. */
${D} .pp-layout:is([data-template="op-record"],[data-template="op-record-form"][data-variant="sections"])[data-variant] .pp-content{display:flex;flex-wrap:wrap;align-items:flex-start}
${D} .pp-layout:is([data-template="op-record"],[data-template="op-record-form"][data-variant="sections"])[data-variant] .pp-content>[data-region]{flex:1 1 100%;min-width:0}
${D} .pp-layout:is([data-template="op-record"],[data-template="op-record-form"][data-variant="sections"])[data-variant] .pp-content>:is([data-region="record"],[data-region="lines"]){flex:999 1 36rem}
${D} .pp-layout:is([data-template="op-record"],[data-template="op-record-form"][data-variant="sections"])[data-variant] .pp-content>:is([data-region="activity"],[data-region="route"]){flex:1 1 18rem}
${F} .pp-layout[data-template="op-calendar"][data-variant="agenda"] .pp-content,${F} .pp-layout[data-template="op-audit-log"][data-variant="record"] .pp-content{grid-template-columns:minmax(0,56rem)}

/* J1: on wide layouts the approval decision stays in view while the request beside it scrolls. */
${D} .pp-layout[data-template="op-approval-inbox"] .pp-content>[data-region="decision"]{position:sticky;inset-block-start:var(--pp-space-4);align-self:start}

@container pattern (max-width:56.25rem){
${D} .pp-layout[data-template="op-approval-inbox"] .pp-content>[data-region="decision"]{position:static}
${F} .pp-layout>[data-region="nav"]{width:4.5rem}
${F} .pp-op-nav{padding-inline:var(--pp-space-2)}
${F} .pp-op-nav-label,${F} .pp-op-nav-title,${F} .pp-op-nav-count{position:absolute;width:1px;height:1px;min-width:0;min-height:0;margin:0;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
${F} .pp-op-nav-item{justify-content:center;padding-inline:var(--pp-space-2)}
${F} .pp-op-appbar{padding-inline:var(--pp-space-4)}
${F} .pp-op-user-text{display:none}
${F} .pp-layout>.pp-content{padding:var(--pp-space-4)}
${D} .pp-layout[data-template][data-variant] .pp-content{grid-template-columns:minmax(0,1fr);grid-template-rows:none;grid-template-areas:none}
${D} .pp-layout[data-template][data-variant] .pp-content>[data-region]{grid-area:auto}
${F} .pp-layout[data-template][data-variant] .pp-op-steps{grid-auto-flow:row;gap:0}
${F} .pp-layout[data-template][data-variant] .pp-op-step{grid-template-columns:auto minmax(0,1fr);padding-bottom:var(--pp-space-4)}
${F} .pp-layout[data-template][data-variant] .pp-op-step:last-child{padding-bottom:0}
${F} .pp-layout[data-template][data-variant] .pp-op-step:not(:last-child)::after{top:calc(2rem + var(--pp-space-1));bottom:var(--pp-space-1);inset-inline-start:calc(1rem - .5px);inset-inline-end:auto;width:1px;height:auto}
${F} .pp-op-stats{grid-template-columns:repeat(2,minmax(0,1fr))}
${F} .pp-op-stat:nth-child(odd){border-inline-start:0}
${F} .pp-op-stat:nth-child(n+3){border-top:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-task{grid-template-columns:auto minmax(0,1fr) minmax(7rem,9rem) minmax(5.5rem,7rem) minmax(4.5rem,5.5rem)}
${F} .pp-op-week{display:block}
${F} .pp-op-hours,${F} .pp-op-slot{display:none}
${F} .pp-op-weekday{display:block;border-inline-start:0;border-top:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-weekday:nth-child(2){border-top:0}
${F} .pp-op-weekday-head{padding:var(--pp-space-3) var(--pp-space-3) var(--pp-space-1);border-bottom:0}
${F} .pp-op-weekday-grid{grid-template-rows:none;grid-auto-rows:auto;gap:var(--pp-space-2);padding:0 var(--pp-space-3) var(--pp-space-3)}
${F} .pp-op-week .pp-op-weekday-grid>[data-row]{grid-row:auto}
${F} .pp-op-week .pp-op-weekday-grid>[data-lane]{grid-column:1/-1}
${F} .pp-op-week .pp-op-block-overflow{display:grid}
${F} .pp-op-week .pp-op-block-more{display:none}
${F} .pp-op-block{margin:0;padding:var(--pp-space-2) var(--pp-space-3);font-size:var(--pp-type-2)}
${F} .pp-op-board{grid-auto-columns:minmax(15rem,17rem)}
}
@container pattern (max-width:43.75rem){
/* UX-R-13: the save bar stays at the bottom of the screen on phones; focus scrolling keeps matrix controls clear of it (2.4.11). */
${F} .pp-op-matrix-foot{position:sticky;inset-block-end:0;z-index:2;padding-block:var(--pp-space-3);border-top:var(--pp-op-bw) solid var(--pp-op-line);background:var(--pp-bg)}
${F} .pp-op-matrix-panel>:not(.pp-op-matrix-foot) :is(a,button,input,summary),${F} .pp-op-matrix-panel>[tabindex]{scroll-margin-block-end:10rem}
${F} .pp-op-confirm[open]{align-items:flex-start}
${F} .pp-op-confirm-panel{align-self:stretch;max-width:none}
${F} .pp-layout{grid-template-columns:minmax(0,1fr);grid-template-rows:auto auto 1fr auto}
${F} .pp-layout>[data-region="nav"]{grid-column:1;grid-row:2;width:auto;border-inline-end:0;border-bottom:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-layout>.pp-content{grid-column:1;grid-row:3;gap:var(--pp-space-4);padding:var(--pp-space-4) var(--pp-space-3) var(--pp-space-5)}
${F} .pp-layout>[data-region="footer"]{grid-row:4}
${F} .pp-op-nav{flex-direction:row;padding:var(--pp-space-2) var(--pp-space-3);overflow-x:auto}
${F} .pp-op-nav-list{display:flex;gap:var(--pp-space-1)}
${F} .pp-op-nav-secondary{margin:0;padding:0;border:0}
${F} .pp-op-nav-label,${F} .pp-op-nav-count{position:static;width:auto;height:auto;overflow:visible;clip-path:none}
${F} .pp-op-nav-title{display:none}
${F} .pp-op-nav-item{justify-content:center;min-inline-size:2.75rem;min-height:2.75rem;padding-inline:var(--pp-space-3);white-space:nowrap}
${F} .pp-op-appbar{gap:var(--pp-space-2);padding-inline:var(--pp-space-3)}
${F} .pp-op-appbar-search,${F} .pp-op-workspace{display:none}
${F} .pp-op-icon-btn{width:2.75rem;height:2.75rem}
${F} .pp-content .pp-section-head{align-items:flex-start}
${F} .pp-op-toolbar>*{flex:1 1 100%}
${F} .pp-op-period-label{flex:1;margin-inline:var(--pp-space-1)}
/* Previous and next period are touch targets of at least 44px (VIS-06). */
${F} .pp-op-period .pp-btn{height:2.75rem}
${F} .pp-op-period .pp-btn[aria-label]{min-width:2.75rem}
${F} .pp-op-segments{display:flex}
${F} .pp-op-segment{flex:1}
${F} .pp-op-summary{margin:0}
${F} .pp-op-panel{padding:var(--pp-space-4)}
${F} .pp-op-matrix-panel,${F} .pp-op-month-panel,${F} .pp-op-week-panel{padding:0}
${F} .pp-op-stat{padding:var(--pp-space-3)}
${F} .pp-op-record-value{justify-items:start;text-align:start}
${F} .pp-op-fields{grid-template-columns:repeat(auto-fill,minmax(9rem,1fr))}
${F} .pp-op-table-region .pp-data-table{min-width:40rem}
${F} .pp-op-table-region .pp-data-table td{white-space:nowrap}
${F} .pp-op-record .pp-data-table{min-width:30rem}
${F} .pp-op-fields-stacked .pp-op-field-row{grid-template-columns:minmax(0,1fr);gap:var(--pp-space-1)}
${F} .pp-op-task{display:flex;flex-wrap:wrap;align-items:flex-start;gap:var(--pp-space-1) var(--pp-space-3)}
${F} .pp-op-task-check{padding-top:var(--pp-space-1)}
${F} .pp-op-task-owner,${F} .pp-op-task-due,${F} .pp-op-task-flag{align-self:center}
${F} .pp-op-task-main{flex:1 1 calc(100% - 7rem)}
${F} .pp-op-task>.pp-op-task-flag{margin-inline-start:auto}
${F} .pp-op-day{height:3.25rem}
${F} .pp-op-month th{padding-inline:var(--pp-space-1)}
${F} .pp-op-day-inner{justify-items:end;padding:var(--pp-space-1)}
${F} .pp-op-day-head{flex-direction:column;align-items:flex-end;gap:var(--pp-space-1)}
${F} .pp-op-day-count{display:inline-grid;place-items:center;text-align:end;min-width:1.25rem;height:1.25rem;padding:0 var(--pp-space-1);border-radius:var(--pp-radius-pill);background:var(--pp-soft);color:var(--pp-text);font-size:var(--pp-type-1);font-variant-numeric:tabular-nums}
${F} .pp-op-events,${F} .pp-op-day-more{position:absolute;width:1px;height:1px;min-width:0;min-height:0;margin:0;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
${F} .pp-op-events .pp-op-event{width:max-content}
${F} .pp-op-agenda-event{grid-template-columns:3.5rem minmax(0,1fr)}
${F} .pp-op-agenda-tag{grid-column:2;text-align:start}
${F} .pp-op-board{grid-auto-flow:row;grid-auto-columns:auto;gap:var(--pp-space-5);overflow:visible}
${F} .pp-op-column,${F} .pp-op-column:first-child,${F} .pp-op-column:last-child{padding:0;border-inline-start:0}
${F} .pp-op-lanes-wrap{overflow:visible;background:transparent;border:0}
${F} .pp-op-lanes,${F} .pp-op-lanes tbody,${F} .pp-op-lanes tr,${F} .pp-op-lanes th,${F} .pp-op-lanes td{display:block;width:auto;min-width:0}
${F} .pp-op-lanes[data-columns]{min-width:0}
${F} .pp-op-lanes thead{display:none}
${F} .pp-op-lanes tbody tr{margin-bottom:var(--pp-space-3);padding:var(--pp-space-3);border-radius:var(--pp-radius-lg);background:var(--pp-surface-alt)}
${F} .pp-op-lanes tbody th,${F} .pp-op-lanes tbody td{padding:0;border:0}
${F} .pp-op-lanes tbody td{margin-top:var(--pp-space-3)}
${F} .pp-op-lanes tbody td::before{content:attr(data-label);display:block;margin-bottom:var(--pp-space-1);color:var(--pp-muted);font-size:var(--pp-type-1);font-weight:var(--pp-weight-semibold);letter-spacing:.04em;text-transform:uppercase}
${F} .pp-op-lanes tbody td:not(:has(.pp-op-card)):not(:has(.pp-btn)){display:none}
${F} .pp-op-note-item{flex-wrap:wrap}
${F} .pp-op-note-main{flex:1 1 calc(100% - 4rem)}
${F} .pp-op-note-actions{margin-inline-start:calc(2em + var(--pp-space-2) + var(--pp-space-3) * 2)}
${F} .pp-op-trail-entry{grid-template-columns:minmax(0,1fr);gap:var(--pp-space-1)}
${F} .pp-op-digest-grid{grid-template-columns:minmax(0,1fr)}
${F} .pp-op-matrix-wrap{overflow:visible;border:0}
${F} .pp-op-matrix,${F} .pp-op-matrix tbody,${F} .pp-op-matrix tr,${F} .pp-op-matrix th,${F} .pp-op-matrix td{display:block;width:auto;min-width:0}
${F} .pp-op-matrix thead{position:absolute;width:1px;height:1px;min-width:0;min-height:0;margin:0;padding:0;border:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
${F} .pp-op-matrix tbody tr:not(.pp-op-perm-group){display:grid;grid-template-columns:repeat(auto-fill,minmax(8rem,1fr));gap:var(--pp-space-1) var(--pp-space-2);padding:var(--pp-space-3) 0;border-top:var(--pp-op-bw) solid var(--pp-op-line)}
${F} .pp-op-matrix tbody tr>th{grid-column:1/-1}
${F} .pp-op-matrix tbody :is(th,td){border-top:0}
${F} .pp-op-perm-group th{padding:var(--pp-space-4) 0 0}
${F} .pp-op-matrix .pp-op-perm-name{position:static;min-width:0;padding:0}
${F} .pp-op-matrix .pp-op-perm-cell{display:flex;flex-direction:column;align-items:flex-start;min-width:0;padding:0;text-align:start}
${F} .pp-op-matrix .pp-op-perm-cell::before{content:attr(data-label);max-width:100%;color:var(--pp-muted);font-size:var(--pp-type-2);overflow-wrap:anywhere}
${F} .pp-op-matrix :is(.pp-op-perm-edit,.pp-op-perm-view){flex-direction:row;flex-wrap:wrap;justify-content:flex-start;align-items:center;max-width:100%;min-height:2.75rem;min-width:2.75rem}
${F} .pp-op-perm-group th>span{position:static}
${F} .pp-op-period{flex-wrap:wrap}
${F} .pp-op-period-label{min-width:0;white-space:normal;overflow-wrap:anywhere}
${F} .pp-op-nav{overflow-x:visible}
${F} .pp-op-nav,${F} .pp-op-nav-list{flex-wrap:wrap}
${F} :is(.pp-op-item-select,.pp-op-task-check,.pp-op-perm-edit){min-width:2.75rem;min-height:2.75rem;justify-content:center;align-items:center}
${F} :is(.pp-op-item-select,.pp-op-task-check) input,${F} .pp-select input{width:1.5rem;height:1.5rem}
${F} :is(.pp-sort,.pp-drill,.pp-op-segment,.pp-op-choice,.pp-op-breadcrumb a,.pp-op-card-open,.pp-op-alert a){display:inline-flex;align-items:center;min-height:2.75rem}
${F} .pp-op-breadcrumb ol{align-items:center}
${F} .pp-op-choice{display:flex}
${F} .pp-op-card-actions .pp-btn{min-height:2.75rem}
${F} .pp-op-complete{width:2.75rem;height:2.75rem}
${F} .pp-op-task-check.pp-op-task-state{min-width:1rem;min-height:2.75rem}
/* On a phone the leading data columns (status, cutoff, owner) matter more than a pinned row command, which would cover them. */
${F} .pp-op-table-region .pp-data-table:has(.pp-row-actions) :is(thead,tbody) tr>:last-child{position:static}
${F} .pp-op-table-region .pp-data-table:has(.pp-row-actions) :is(thead,tbody) tr>:last-child::before{content:none}
${F} .pp-op-table-region .pp-table-wrap:has(.pp-row-actions){scroll-padding-inline-end:2rem}
${F} .pp-op-item-select{padding-inline-start:var(--pp-space-3)}
${F} .pp-op-item-main{padding-inline:var(--pp-space-3)}
}
`;
