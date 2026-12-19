/**
 * Website and landing-page styles for the blk-web-* sections (architecture
 * PC-002, PC-011; spec AC-010). Theme variables only: no colour, font-size or
 * shadow literals (B-002). Breakpoints are the PC-011 container thresholds.
 *
 * Rhythm: one content width, one section padding step, the type ramp
 * 12/13/14/16/24/32 plus one display size for the hero title.
 *
 * Expressive treatments (gradients, extra accent hues, a centred hero) live
 * only under `.pp-frame[data-expressive~="gradient" | "multi-accent" |
 * "centered-hero"]`, which the frame sets from the theme's expressiveness
 * flags. Without them the page relies on type scale, whitespace and rhythm.
 */
const W = '.pp-frame[data-profile="web"]';
const GRADIENT = `${W}[data-expressive~="gradient"]`;
const MULTI = `${W}[data-expressive~="multi-accent"]`;
const CENTERED = `${W}[data-expressive~="centered-hero"]`;
const HAIRLINE = 'var(--pp-border-width) solid color-mix(in srgb,var(--pp-border) 45%,transparent)';

export const WEB_STYLES = `
${W} .pp-layout{grid-template-columns:minmax(0,1fr);align-content:start;background:var(--pp-bg)}
${W} .pp-content{display:block;min-width:0}
${W} .pp-region{min-width:0}
.pp-web-wrap{inline-size:100%;max-inline-size:75rem;margin-inline:auto;padding-inline:var(--pp-space-6)}
.pp-web-section{padding-block:calc(var(--pp-space-8) + var(--pp-space-4))}
.pp-web-section[data-band="alt"]{background:var(--pp-surface-alt)}
.pp-web-eyebrow{margin:0 0 var(--pp-space-3);color:var(--pp-accent);font-size:var(--pp-type-2);font-weight:var(--pp-weight-medium);line-height:var(--pp-lh-normal)}
.pp-web-head{margin-bottom:var(--pp-space-8)}
.pp-web-head .pp-section-head{margin:0}
.pp-web-head .pp-section-title,.pp-web-title{margin:0;max-inline-size:28ch;font-family:var(--pp-font-heading);font-size:var(--pp-type-6);font-weight:var(--pp-weight-semibold);line-height:var(--pp-lh-tight);letter-spacing:var(--pp-tracking-heading);text-wrap:balance}
.pp-web-head .pp-section-sub,.pp-web-lead{margin:var(--pp-space-4) 0 0;max-inline-size:60ch;color:var(--pp-muted);font-size:var(--pp-type-4);line-height:var(--pp-lh-relaxed)}
.pp-web-note{margin:var(--pp-space-3) 0 0;color:var(--pp-muted);font-size:var(--pp-type-2);line-height:var(--pp-lh-normal)}
.pp-web-source{margin:var(--pp-space-6) 0 0;max-inline-size:72ch;color:var(--pp-muted);font-size:var(--pp-type-2);line-height:var(--pp-lh-normal)}
.pp-web-actions{display:flex;flex-wrap:wrap;align-items:center;gap:var(--pp-space-3);margin-top:var(--pp-space-6)}
.pp-web-actions .pp-btn,.pp-web-plan-action .pp-btn,.pp-web-form-foot .pp-btn{min-height:2.75rem;padding:min(var(--pp-space-3),.75rem) var(--pp-space-5);font-size:var(--pp-type-4);white-space:nowrap;text-align:center}
.pp-web-actions .pp-btn[data-kind=ghost]{padding-inline:0}
${W} a.pp-btn{text-decoration:none}
.pp-web-icon{inline-size:1.25rem;block-size:1.25rem;flex:none;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}
.pp-web-checks{display:grid;align-content:start;gap:var(--pp-space-3);margin:var(--pp-space-5) 0 0;padding:0;list-style:none}
.pp-web-checks li{display:flex;align-items:flex-start;gap:var(--pp-space-2);font-size:var(--pp-type-3);line-height:var(--pp-lh-normal)}
.pp-web-checks .pp-web-icon{inline-size:1.125rem;block-size:1.125rem;margin-top:.125rem;color:var(--pp-accent)}

.pp-web-topbar{border-bottom:${HAIRLINE};background:var(--pp-bg)}
.pp-web-topbar-inner{display:flex;align-items:center;gap:min(var(--pp-space-7),3rem);min-block-size:4.5rem;padding-block:var(--pp-space-2)}
.pp-web-brand{display:inline-flex;align-items:center;gap:var(--pp-space-2);margin:0;color:var(--pp-text);font-family:var(--pp-font-heading);font-size:var(--pp-type-4);font-weight:var(--pp-weight-semibold);letter-spacing:var(--pp-tracking-heading);text-decoration:none;white-space:nowrap}
.pp-web-brand-mark{display:inline-grid;place-items:center;inline-size:1.75rem;block-size:1.75rem;border-radius:var(--pp-radius-md);background:var(--pp-text);color:var(--pp-bg);font-size:var(--pp-type-3);font-weight:var(--pp-weight-semibold);line-height:1}
.pp-web-menu-nav{flex:1 1 auto;min-width:min-content}
.pp-web-menu-links{display:flex;flex-wrap:wrap;gap:var(--pp-space-1) min(var(--pp-space-6),2rem);margin:0;padding:0;list-style:none}
.pp-web-menu-nav .pp-web-menu-link{display:inline-flex;align-items:center;min-block-size:1.5rem}
.pp-web-menu-link,.pp-web-signin{color:var(--pp-muted);font-size:var(--pp-type-3);font-weight:var(--pp-weight-medium);text-decoration:none;white-space:nowrap}
.pp-web-menu-link:hover,.pp-web-signin:hover{color:var(--pp-text)}
.pp-web-topbar-tools{display:flex;flex:none;align-items:center;gap:var(--pp-space-5);margin-inline-start:auto}
.pp-web-menu{display:none;position:relative}
.pp-web-menu-toggle{display:inline-flex;align-items:center;gap:var(--pp-space-2);min-height:2.75rem;padding:0 var(--pp-space-3);border:max(1px,var(--pp-border-width)) solid var(--pp-border);border-radius:var(--pp-radius-md);background:var(--pp-surface);color:var(--pp-text);font-size:var(--pp-type-3);font-weight:var(--pp-weight-medium);list-style:none;cursor:pointer}
.pp-web-menu-toggle::-webkit-details-marker{display:none}
.pp-web-menu[open] .pp-web-menu-toggle{background:var(--pp-surface-alt)}
/* Inputs, chips, outlined buttons and the menu toggle keep an edge of 3:1 or more on every surface. */
${W} .pp-input,${W} .pp-chip:not([aria-pressed=true]),${W} .pp-btn[data-kind=secondary]:not(:disabled),${W} .pp-web-menu-toggle{border-color:var(--pp-control-border)}
/* On a tinted band or gradient hero the control border can drop under 3:1; the muted edge keeps it. */
${W} .pp-web-band-panel .pp-btn[data-kind=secondary]:not(:disabled){border-color:var(--pp-muted)}
.pp-web-menu-panel{position:absolute;inset-block-start:calc(100% + var(--pp-space-2));inset-inline-end:0;z-index:10;min-inline-size:15rem;padding:var(--pp-space-2);border:${HAIRLINE};border-radius:var(--pp-radius-lg);background:var(--pp-surface);box-shadow:var(--pp-shadow-overlay)}
.pp-web-menu-panel-links{display:grid;margin:0;padding:0;list-style:none}
.pp-web-menu-panel .pp-web-menu-link{display:flex;align-items:center;min-height:2.75rem;padding-inline:var(--pp-space-3);border-radius:var(--pp-radius-md);color:var(--pp-text)}
.pp-web-menu-panel .pp-web-menu-link:hover{background:var(--pp-surface-alt)}
.pp-web-menu-signin{display:none;margin-top:var(--pp-space-2);padding-top:var(--pp-space-2);border-top:${HAIRLINE}}

.pp-web-section.pp-web-hero{padding-block:min(var(--pp-space-8) * 2,6rem)}
.pp-web-hero-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);align-items:center;gap:min(var(--pp-space-8) + var(--pp-space-4),4.5rem)}
.pp-web-hero[data-media="no"] .pp-web-hero-grid{grid-template-columns:minmax(0,1fr)}
.pp-web-hero-copy{min-width:0;max-inline-size:40rem}
.pp-web-hero-title{margin:0;font-family:var(--pp-font-heading);font-size:var(--pp-type-8);font-weight:var(--pp-weight-semibold);line-height:var(--pp-lh-tight);letter-spacing:var(--pp-tracking-heading);text-wrap:balance}
.pp-web-hero .pp-web-lead{margin-top:var(--pp-space-5);max-inline-size:36rem}
.pp-web-hero .pp-web-note{margin-top:var(--pp-space-4)}
.pp-web-hero-media{box-shadow:var(--pp-shadow-overlay)}

.pp-web-media{position:relative;min-width:0;overflow:hidden;border:${HAIRLINE};border-radius:var(--pp-radius-lg);background:var(--pp-surface-alt)}
.pp-web-media svg{display:block;inline-size:100%;block-size:auto}
.pp-web-a-panel,.pp-web-a-card{fill:var(--pp-surface);stroke:color-mix(in srgb,var(--pp-border) 55%,transparent);stroke-width:1.5}
.pp-web-a-side{fill:var(--pp-surface-alt)}
.pp-web-a-rule{fill:var(--pp-border);opacity:.5}
.pp-web-a-line{fill:var(--pp-muted);opacity:.28}
.pp-web-a-ink{fill:var(--pp-text);opacity:.86}
.pp-web-a-accent{fill:var(--pp-accent)}
.pp-web-a-back,.pp-web-a-alt{fill:var(--pp-soft)}
.pp-web-a-alt2{fill:var(--pp-muted);opacity:.35}
.pp-web-a-area{fill:var(--pp-accent);opacity:.14}
.pp-web-a-stroke{fill:none;stroke:var(--pp-accent);stroke-width:3;stroke-linecap:round;stroke-linejoin:round}
.pp-web-a-strap{fill:none;stroke:var(--pp-text);stroke-width:10;stroke-linecap:round;opacity:.82}
.pp-web-a-tint{fill:var(--pp-text);opacity:.12}
.pp-web-a-on{fill:var(--pp-surface);opacity:.9}
.pp-web-a-grille{fill:var(--pp-bg);opacity:.42}
.pp-web-a-shadow{fill:var(--pp-text);opacity:.1}
.pp-web-a-dot{fill:var(--pp-muted);opacity:.35}
.pp-web-a-land{fill:var(--pp-surface);stroke:color-mix(in srgb,var(--pp-border) 60%,transparent);stroke-width:1.5}
.pp-web-a-route{fill:none;stroke:var(--pp-accent);stroke-width:2.5;stroke-dasharray:6 6;stroke-linecap:round}
.pp-web-a-pin{fill:var(--pp-accent);stroke:var(--pp-surface);stroke-width:3}
.pp-web-a-obj,.pp-web-media[data-art-tone="accent"] .pp-web-a-obj{fill:var(--pp-accent)}
.pp-web-media[data-art-tone="ink"] .pp-web-a-obj{fill:var(--pp-text)}
.pp-web-media[data-art-tone="muted"] .pp-web-a-obj{fill:var(--pp-muted)}
.pp-web-media[data-art-tone="soft"] .pp-web-a-obj{fill:var(--pp-surface);stroke:var(--pp-muted);stroke-width:2.5}

.pp-web-section.pp-web-logos{padding-block:var(--pp-space-7)}
.pp-web-logos-title{margin:0 0 var(--pp-space-5);color:var(--pp-muted);font-size:var(--pp-type-2)}
.pp-web-logo-list{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--pp-space-4) var(--pp-space-5);margin:0;padding:0;list-style:none}
.pp-web-logo{display:flex;align-items:center;gap:var(--pp-space-2);color:var(--pp-muted);font-family:var(--pp-font-heading);font-size:var(--pp-type-3);font-weight:var(--pp-weight-semibold);letter-spacing:var(--pp-tracking-heading);line-height:var(--pp-lh-tight);white-space:nowrap}
.pp-web-logo-list:has(> :nth-child(6)) .pp-web-logo{font-size:var(--pp-type-2)}
.pp-web-logo-mark{inline-size:1.25rem;block-size:1.25rem;flex:none;fill:currentColor}

.pp-web-feature-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--pp-space-8) var(--pp-space-7);margin:0;padding:0;list-style:none}
.pp-web-feature-grid[data-count="2"]{grid-template-columns:repeat(2,minmax(0,1fr))}
.pp-web-feature-grid[data-count="4"]{grid-template-columns:repeat(4,minmax(0,1fr))}
.pp-web-feature{display:grid;align-content:start;gap:var(--pp-space-2);min-width:0}
.pp-web-feature-icon{display:inline-grid;place-items:center;inline-size:2.5rem;block-size:2.5rem;margin-bottom:var(--pp-space-3);border-radius:var(--pp-radius-md);background:var(--pp-soft);color:var(--pp-accent)}
.pp-web-feature-title{margin:0;font-size:var(--pp-type-4);font-weight:var(--pp-weight-semibold);line-height:var(--pp-lh-tight)}
.pp-web-feature-body{margin:0;color:var(--pp-muted);font-size:var(--pp-type-3);line-height:var(--pp-lh-relaxed)}

.pp-web-split{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.15fr);align-items:center;gap:calc(var(--pp-space-8) + var(--pp-space-4))}
.pp-web-split[data-media="no"]{grid-template-columns:minmax(0,1fr)}
.pp-web-split-copy{min-width:0}
${W} .pp-region[data-block="blk-web-spotlight"] + .pp-region[data-block="blk-web-spotlight"] .pp-web-split-copy{order:2}
${W} .pp-region[data-block="blk-web-spotlight"] + .pp-region[data-block="blk-web-spotlight"] .pp-web-section{padding-top:0}

.pp-web-step-list{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--pp-space-7) var(--pp-space-6);margin:0;padding:0;list-style:none}
.pp-web-step-list[data-count="2"]{grid-template-columns:repeat(2,minmax(0,1fr))}
.pp-web-step-list[data-count="4"]{grid-template-columns:repeat(4,minmax(0,1fr))}
.pp-web-step{display:grid;align-content:start;gap:var(--pp-space-2);min-width:0;padding-top:var(--pp-space-5);border-top:var(--pp-border-width) solid var(--pp-border)}
.pp-web-step-num{color:var(--pp-accent);font-family:var(--pp-font-mono);font-size:var(--pp-type-2);font-weight:var(--pp-weight-medium)}
.pp-web-step-title{margin:var(--pp-space-1) 0 0;font-size:var(--pp-type-4);font-weight:var(--pp-weight-semibold);line-height:var(--pp-lh-tight)}
.pp-web-step-body{margin:0;color:var(--pp-muted);font-size:var(--pp-type-3);line-height:var(--pp-lh-relaxed)}
.pp-web-step-meta{margin:var(--pp-space-1) 0 0;color:var(--pp-muted);font-size:var(--pp-type-2);font-weight:var(--pp-weight-medium)}

.pp-web-stat-list{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:var(--pp-space-7) var(--pp-space-6);margin:0;padding:0;list-style:none}
.pp-web-stat-list[data-count="3"]{grid-template-columns:repeat(3,minmax(0,1fr))}
.pp-web-stat-list[data-count="2"]{grid-template-columns:repeat(2,minmax(0,1fr))}
.pp-web-stat{display:grid;align-content:start;gap:var(--pp-space-2);min-width:0;padding-top:var(--pp-space-4);border-top:${HAIRLINE}}
.pp-web-stat-value,.pp-web-result-value{margin:0;font-family:var(--pp-font-heading);font-size:var(--pp-type-6);font-weight:var(--pp-weight-semibold);line-height:var(--pp-lh-tight);letter-spacing:var(--pp-tracking-heading);font-variant-numeric:tabular-nums}
.pp-web-stat-label{margin:0;max-inline-size:28ch;color:var(--pp-muted);font-size:var(--pp-type-3);line-height:var(--pp-lh-normal)}

.pp-web-quote-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--pp-space-5);margin:0;padding:0;list-style:none}
.pp-web-quote-grid[data-count="2"]{grid-template-columns:repeat(2,minmax(0,1fr))}
.pp-web-quote-grid[data-count="1"]{grid-template-columns:minmax(0,48rem)}
.pp-web-quote-grid > li{display:flex;min-width:0}
.pp-web-quote{display:flex;flex-direction:column;justify-content:space-between;gap:var(--pp-space-6);inline-size:100%;margin:0;padding:var(--pp-space-6);border:${HAIRLINE};border-radius:var(--pp-radius-lg);background:var(--pp-surface)}
.pp-web-quote-text{margin:0}
.pp-web-quote-text p,.pp-web-case-quote p{margin:0;font-size:var(--pp-type-4);line-height:var(--pp-lh-relaxed)}
.pp-web-quote-by,.pp-web-case-quote figcaption{display:flex;align-items:center;gap:var(--pp-space-3);min-width:0}
.pp-web-quote-who{display:grid;min-width:0}
.pp-web-quote-name{font-size:var(--pp-type-3);font-weight:var(--pp-weight-semibold)}
.pp-web-quote-role{color:var(--pp-muted);font-size:var(--pp-type-2)}
.pp-web-quote-by .pp-avatar,.pp-web-case-quote .pp-avatar{inline-size:2.5rem;block-size:2.5rem;font-size:var(--pp-type-2)}

.pp-web-team-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:var(--pp-space-7) var(--pp-space-5);margin:0;padding:0;list-style:none}
.pp-web-team-grid[data-count="3"]{grid-template-columns:repeat(3,minmax(0,1fr))}
.pp-web-team-grid[data-count="2"]{grid-template-columns:repeat(2,minmax(0,1fr))}
.pp-web-person{display:grid;align-content:start;gap:var(--pp-space-3);min-width:0}
.pp-web-person .pp-avatar{inline-size:3.5rem;block-size:3.5rem;font-size:var(--pp-type-4)}
.pp-web-person-who{display:grid;gap:var(--pp-space-1);min-width:0}
.pp-web-person-name{margin:0;font-size:var(--pp-type-4);font-weight:var(--pp-weight-semibold);line-height:var(--pp-lh-tight)}
.pp-web-person-role,.pp-web-person-bio{margin:0;color:var(--pp-muted);font-size:var(--pp-type-3);line-height:var(--pp-lh-normal)}

.pp-web-case-panel{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-items:center;gap:calc(var(--pp-space-8) + var(--pp-space-4))}
.pp-web-case-panel[data-media="no"]{grid-template-columns:minmax(0,1fr)}
.pp-web-case-copy{min-width:0}
.pp-web-results{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,9rem),1fr));gap:var(--pp-space-5);margin:var(--pp-space-6) 0 0;padding:var(--pp-space-5) 0 0;border-top:${HAIRLINE};list-style:none}
.pp-web-result{min-width:0}
.pp-web-result-label{margin:var(--pp-space-1) 0 0;color:var(--pp-muted);font-size:var(--pp-type-2);line-height:var(--pp-lh-normal)}
.pp-web-case-quote{margin:var(--pp-space-6) 0 0}
.pp-web-case-quote blockquote{margin:0 0 var(--pp-space-4)}

.pp-web-plan-grid{--pp-web-plan-min:calc(26ch + 2 * var(--pp-space-3) + 2 * min(var(--pp-space-6),2rem) + 4px);display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,var(--pp-web-plan-min)),1fr));gap:var(--pp-space-4) var(--pp-space-5);margin:0;padding:0;list-style:none}
.pp-web-plan-grid[data-count="4"]{grid-template-columns:repeat(auto-fit,minmax(min(100%,max(var(--pp-web-plan-min),calc((100% - 2 * var(--pp-space-5)) / 3 + 1px))),1fr))}
.pp-web-plan{display:grid;grid-row:span 5;grid-template-rows:subgrid;align-content:start;min-width:0;padding:min(var(--pp-space-6),2rem);border:${HAIRLINE};border-radius:var(--pp-radius-lg);background:var(--pp-surface)}
.pp-web-plan[data-highlighted]{border-color:var(--pp-accent);outline:var(--pp-border-width) solid var(--pp-accent);box-shadow:var(--pp-shadow-raised)}
.pp-web-plan-head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--pp-space-2)}
.pp-web-plan-name{margin:0;font-size:var(--pp-type-4);font-weight:var(--pp-weight-semibold)}
.pp-web-plan-flag{padding:var(--pp-space-1) var(--pp-space-2);border-radius:var(--pp-radius-pill);background:var(--pp-soft);color:var(--pp-text);font-size:var(--pp-type-2);font-weight:var(--pp-weight-medium);line-height:var(--pp-lh-tight);white-space:nowrap}
.pp-web-plan-desc{margin:0;color:var(--pp-muted);font-size:var(--pp-type-3);line-height:var(--pp-lh-normal)}
.pp-web-price{display:flex;flex-wrap:wrap;align-items:baseline;gap:var(--pp-space-2);margin:0}
.pp-web-price-value{font-family:var(--pp-font-heading);font-size:var(--pp-type-6);font-weight:var(--pp-weight-semibold);line-height:var(--pp-lh-tight);letter-spacing:var(--pp-tracking-heading);font-variant-numeric:tabular-nums}
.pp-web-price-period{color:var(--pp-muted);font-size:var(--pp-type-2)}
.pp-web-plan-action .pp-btn{inline-size:100%;padding-inline:var(--pp-space-3);font-size:var(--pp-type-3)}
.pp-web-plan .pp-web-checks{margin:0;padding-top:var(--pp-space-5);border-top:${HAIRLINE}}

.pp-web-compare-table .pp-data-table th,.pp-web-compare-table .pp-data-table td{padding:var(--pp-space-3) var(--pp-space-4)}
.pp-web-compare-table .pp-data-table td,.pp-web-compare-table .pp-data-table thead th:not(:first-child){text-align:end;font-variant-numeric:tabular-nums}
.pp-web-compare-cards{display:none;gap:var(--pp-space-4);margin:0;padding:0;list-style:none}
.pp-web-compare-card{min-width:0;padding:min(var(--pp-space-5),1.5rem);border:${HAIRLINE};border-radius:var(--pp-radius-lg);background:var(--pp-surface)}
.pp-web-compare-name{margin:0 0 var(--pp-space-2);font-family:var(--pp-font-heading);font-size:var(--pp-type-4);font-weight:var(--pp-weight-semibold);letter-spacing:var(--pp-tracking-heading);line-height:var(--pp-lh-tight)}
.pp-web-compare-list{margin:0}
.pp-web-compare-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:var(--pp-space-4);padding-block:var(--pp-space-3);border-top:${HAIRLINE};font-size:var(--pp-type-3);line-height:var(--pp-lh-normal)}
.pp-web-compare-row dt{color:var(--pp-muted)}
.pp-web-compare-row dd{margin:0;overflow-wrap:anywhere}

.pp-web-faq-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.6fr);align-items:start;gap:calc(var(--pp-space-8) + var(--pp-space-4))}
.pp-web-faq-intro .pp-web-head{margin-bottom:0}
.pp-web-faq-intro .pp-web-note{margin-top:var(--pp-space-5)}
.pp-web-faq-list{border-top:${HAIRLINE}}
.pp-web-faq-item{border-bottom:${HAIRLINE}}
.pp-web-faq-q{display:flex;align-items:center;justify-content:space-between;gap:var(--pp-space-4);padding:var(--pp-space-5) 0;font-size:var(--pp-type-4);font-weight:var(--pp-weight-medium);line-height:var(--pp-lh-normal);list-style:none;cursor:pointer}
.pp-web-faq-q::-webkit-details-marker{display:none}
.pp-web-faq-q .pp-web-icon{color:var(--pp-muted)}
.pp-web-faq-item[open] .pp-web-faq-q .pp-web-icon{transform:rotate(180deg)}
.pp-web-faq-a{margin:0;padding:0 var(--pp-space-8) var(--pp-space-5) 0;max-inline-size:68ch;color:var(--pp-muted);font-size:var(--pp-type-3);line-height:var(--pp-lh-relaxed)}

.pp-web-band-panel{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--pp-space-7);padding:calc(var(--pp-space-8) + var(--pp-space-4));border-radius:var(--pp-radius-lg);background:var(--pp-soft)}
.pp-web-band-copy{flex:1 1 22rem;min-width:0}
.pp-web-band .pp-web-title{max-inline-size:22ch}
.pp-web-band .pp-web-lead{color:var(--pp-text)}
.pp-web-band-act{display:grid;flex:0 1 auto;justify-items:start}
.pp-web-band-act .pp-web-actions{margin-top:0}
.pp-web-band-act .pp-web-note{color:var(--pp-text)}

.pp-web-contact-grid{--pp-web-form-min:calc(33ch + 2 * var(--pp-space-5) + 2 * var(--pp-space-7) + 4px);display:flex;flex-wrap:wrap;align-items:flex-start;gap:calc(var(--pp-space-8) + var(--pp-space-4))}
.pp-web-contact-intro{flex:1 1 0;min-width:min(100%,16rem)}
.pp-web-contact-intro .pp-web-head{margin-bottom:var(--pp-space-7)}
.pp-web-details{display:grid;gap:var(--pp-space-5);margin:0}
.pp-web-detail{min-width:0}
.pp-web-detail dt{display:flex;align-items:center;gap:var(--pp-space-2);color:var(--pp-muted);font-size:var(--pp-type-2);font-weight:var(--pp-weight-medium)}
.pp-web-detail dt .pp-web-icon{inline-size:1rem;block-size:1rem}
.pp-web-detail dd{margin:var(--pp-space-1) 0 0;padding-inline-start:calc(1rem + var(--pp-space-2));font-size:var(--pp-type-4);overflow-wrap:anywhere}
.pp-web-detail-link{color:var(--pp-text);text-decoration:underline;text-decoration-thickness:max(1px,.06em);text-underline-offset:.2em}
.pp-web-detail-link:hover,.pp-web-detail-link:focus-visible{text-decoration-thickness:2px}
.pp-web-form{display:grid;flex:1.3 1 0;gap:var(--pp-space-5);min-width:min(100%,var(--pp-web-form-min));margin:0;padding:var(--pp-space-7);border:${HAIRLINE};border-radius:var(--pp-radius-lg);background:var(--pp-surface)}
.pp-web-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--pp-space-5) var(--pp-space-4)}
.pp-web-field{display:grid;grid-column:1/-1;align-content:start;gap:var(--pp-space-2);min-width:0}
.pp-web-field[data-width="half"]{grid-column:auto}
.pp-web-label{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:var(--pp-space-2);font-size:var(--pp-type-3);font-weight:var(--pp-weight-medium)}
.pp-web-req{color:var(--pp-muted);font-size:var(--pp-type-2);font-weight:var(--pp-weight-regular)}
.pp-web-form .pp-input{min-height:2.75rem;font-size:var(--pp-type-4)}
.pp-web-textarea{min-block-size:7.5rem;resize:vertical}
.pp-web-help{margin:0;color:var(--pp-muted);font-size:var(--pp-type-2);line-height:var(--pp-lh-normal)}
.pp-web-error{display:flex;align-items:flex-start;gap:var(--pp-space-1);margin:0;color:var(--pp-status-danger-fg);font-size:var(--pp-type-2);font-weight:var(--pp-weight-medium);line-height:var(--pp-lh-normal)}
.pp-web-error .pp-web-icon{inline-size:1rem;block-size:1rem;margin-top:.125rem}
${W}[data-modifiers~="validation"] .pp-web-field[data-invalid] .pp-input{border-color:var(--pp-status-danger-fg)}
.pp-web-check-field{grid-template-columns:auto minmax(0,1fr);align-items:start;column-gap:var(--pp-space-3)}
.pp-web-check-field .pp-web-help,.pp-web-check-field .pp-web-error{grid-column:2}
.pp-web-checkbox{inline-size:1.25rem;block-size:1.25rem;margin:.125rem 0 0;accent-color:var(--pp-accent)}
.pp-web-check-label{font-size:var(--pp-type-3);line-height:var(--pp-lh-normal)}
.pp-web-check-label .pp-web-req{margin-inline-start:var(--pp-space-2)}
.pp-web-invalid{display:inline-block;max-inline-size:100%;padding:var(--pp-space-2) var(--pp-space-3);border:max(1px,var(--pp-border-width)) dashed var(--pp-status-danger-fg);border-radius:var(--pp-radius-md);background:var(--pp-status-danger-bg);color:var(--pp-status-danger-fg);font-size:var(--pp-type-2);line-height:var(--pp-lh-normal);overflow-wrap:anywhere}
.pp-web-error-summary{display:flex;align-items:flex-start;gap:var(--pp-space-3);padding:var(--pp-space-4);border-radius:var(--pp-radius-md);background:var(--pp-status-danger-bg);color:var(--pp-status-danger-fg)}
.pp-web-error-title{margin:0;font-size:var(--pp-type-3);font-weight:var(--pp-weight-semibold)}
.pp-web-error-summary ul{display:grid;gap:var(--pp-space-1);margin:var(--pp-space-2) 0 0;padding-inline-start:var(--pp-space-5);font-size:var(--pp-type-3)}
.pp-web-error-summary a{display:inline-flex;align-items:center;min-block-size:1.5rem;color:inherit;text-decoration:underline;text-underline-offset:.2em}
.pp-web-form-foot{display:flex;flex-wrap:wrap;align-items:center;gap:var(--pp-space-3) var(--pp-space-4)}
.pp-web-saving{margin:0;color:var(--pp-muted);font-size:var(--pp-type-2)}
.pp-web-privacy{flex-basis:100%;margin:0;color:var(--pp-muted);font-size:var(--pp-type-2);line-height:var(--pp-lh-normal)}
${W}[data-modifiers~="saving"] .pp-web-form-grid{pointer-events:none}
/* A sending submit keeps focus (aria-disabled) and the shared disabled look, also under the pointer. */
${W} .pp-btn[aria-disabled="true"]:hover{cursor:not-allowed;background:var(--pp-surface);border-color:var(--pp-border);border-style:dashed;color:var(--pp-muted)}
${W}[data-modifiers~="saving"] .pp-web-form .pp-input{background:var(--pp-surface-alt)}

.pp-web-products .pp-filters,.pp-web-portfolio .pp-filters{margin:0 0 var(--pp-space-7)}
.pp-web-product-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:var(--pp-space-7) var(--pp-space-5);margin:0;padding:0;list-style:none}
.pp-web-product{display:grid;align-content:start;gap:var(--pp-space-4);min-width:0}
.pp-web-product-media{position:relative}
.pp-web-flag{position:absolute;inset-block-start:var(--pp-space-3);inset-inline-start:var(--pp-space-3);padding:var(--pp-space-1) var(--pp-space-2);border-radius:var(--pp-radius-pill);background:var(--pp-surface);color:var(--pp-text);font-size:var(--pp-type-2);font-weight:var(--pp-weight-medium);line-height:var(--pp-lh-tight)}
.pp-web-product-body{display:grid;gap:var(--pp-space-1);min-width:0}
.pp-web-product-name,.pp-web-work-title{margin:0;font-size:var(--pp-type-4);font-weight:var(--pp-weight-medium);line-height:var(--pp-lh-tight)}
.pp-web-product-name a,.pp-web-work-title a{color:inherit;text-decoration:none}
.pp-web-product-name a:hover,.pp-web-work-title a:hover{text-decoration:underline;text-underline-offset:.2em}
.pp-web-product-meta,.pp-web-work-meta{margin:0;color:var(--pp-muted);font-size:var(--pp-type-2);line-height:var(--pp-lh-normal)}
.pp-web-product-price{display:flex;flex-wrap:wrap;align-items:baseline;gap:var(--pp-space-2);margin:var(--pp-space-1) 0 0;font-size:var(--pp-type-4);font-weight:var(--pp-weight-semibold);font-variant-numeric:tabular-nums}
.pp-web-was{color:var(--pp-muted);font-size:var(--pp-type-3);font-weight:var(--pp-weight-regular)}
.pp-web-rating{display:flex;align-items:center;gap:var(--pp-space-1);margin:0;color:var(--pp-muted);font-size:var(--pp-type-2)}
.pp-web-rating .pp-web-icon{inline-size:1rem;block-size:1rem;fill:currentColor;color:var(--pp-text);stroke-width:1.25}

.pp-web-work-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--pp-space-8) var(--pp-space-6);margin:0;padding:0;list-style:none}
.pp-web-work{display:grid;align-content:start;gap:var(--pp-space-2);min-width:0}
.pp-web-work .pp-web-media{margin-bottom:var(--pp-space-3)}
.pp-web-work-title{font-size:var(--pp-type-5);font-weight:var(--pp-weight-semibold);letter-spacing:var(--pp-tracking-heading)}
.pp-web-work-summary{margin:0;max-inline-size:60ch;color:var(--pp-muted);font-size:var(--pp-type-3);line-height:var(--pp-lh-relaxed)}

.pp-web-foot{padding-block:calc(var(--pp-space-8) + var(--pp-space-4)) var(--pp-space-7);border-top:${HAIRLINE};background:var(--pp-surface-alt)}
.pp-web-foot-grid{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,2fr);gap:var(--pp-space-8)}
.pp-web-foot-brand{min-width:0}
.pp-web-foot-tagline{margin:var(--pp-space-4) 0 0;max-inline-size:34ch;color:var(--pp-muted);font-size:var(--pp-type-3);line-height:var(--pp-lh-relaxed)}
.pp-web-foot-nav{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,9rem),1fr));gap:var(--pp-space-6)}
.pp-web-foot-title{margin:0 0 var(--pp-space-4);font-size:var(--pp-type-3);font-weight:var(--pp-weight-semibold)}
.pp-web-foot-col ul{display:grid;gap:var(--pp-space-3);margin:0;padding:0;list-style:none}
.pp-web-foot-col a,.pp-web-foot-links a{color:var(--pp-muted);font-size:var(--pp-type-3);text-decoration:none}
.pp-web-foot-col a:hover,.pp-web-foot-links a:hover{color:var(--pp-text)}
.pp-web-foot-bottom{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:var(--pp-space-3) var(--pp-space-5);margin-top:var(--pp-space-8);padding-top:var(--pp-space-5);border-top:${HAIRLINE}}
.pp-web-foot-legal{margin:0;color:var(--pp-muted);font-size:var(--pp-type-2)}
.pp-web-foot-links{display:flex;flex-wrap:wrap;gap:var(--pp-space-2) var(--pp-space-5);margin:0;padding:0;list-style:none}
.pp-web-foot-links a{font-size:var(--pp-type-2)}

${GRADIENT} .pp-web-hero{background:radial-gradient(60rem 34rem at 82% -12%,color-mix(in srgb,var(--pp-accent) 18%,transparent),transparent 70%),var(--pp-bg)}
${GRADIENT} .pp-web-hero .pp-btn[data-kind=secondary]:not(:disabled){border-color:var(--pp-muted)}
${GRADIENT} .pp-web-media{background:linear-gradient(160deg,var(--pp-soft),var(--pp-surface-alt) 72%)}
${GRADIENT} .pp-web-band-panel{background:linear-gradient(120deg,var(--pp-soft),color-mix(in srgb,var(--pp-soft) 35%,var(--pp-surface)))}
${GRADIENT}[data-expressive~="multi-accent"] .pp-web-hero{background:radial-gradient(52rem 30rem at 86% -12%,color-mix(in srgb,var(--pp-accent) 14%,transparent),transparent 70%),radial-gradient(40rem 26rem at 8% 0%,color-mix(in srgb,var(--pp-chart-cat-2) 10%,transparent),transparent 70%),var(--pp-bg)}
${MULTI} .pp-web-feature:nth-child(3n+2) .pp-web-feature-icon{background:color-mix(in srgb,var(--pp-chart-cat-2) 14%,var(--pp-surface));color:var(--pp-chart-cat-2)}
${MULTI} .pp-web-feature:nth-child(3n) .pp-web-feature-icon{background:color-mix(in srgb,var(--pp-chart-cat-3) 14%,var(--pp-surface));color:var(--pp-chart-cat-3)}
${MULTI} .pp-web-step{border-top:max(2px,var(--pp-border-width)) solid var(--pp-accent)}
${MULTI} .pp-web-step:nth-child(3n+2){border-top-color:var(--pp-chart-cat-2)}
${MULTI} .pp-web-step:nth-child(3n){border-top-color:var(--pp-chart-cat-3)}
${MULTI} .pp-web-a-alt{fill:var(--pp-chart-cat-2)}
${MULTI} .pp-web-a-alt2{fill:var(--pp-chart-cat-3);opacity:1}
${CENTERED} .pp-web-hero-grid{grid-template-columns:minmax(0,1fr);justify-items:center;text-align:center}
${CENTERED} .pp-web-hero-copy{display:grid;justify-items:center;max-inline-size:50rem}
${CENTERED} .pp-web-hero .pp-web-lead{margin-inline:auto}
${CENTERED} .pp-web-hero .pp-web-actions{justify-content:center}
${CENTERED} .pp-web-hero-media{inline-size:100%;max-inline-size:60rem}

@container pattern (max-width:56.25rem){
.pp-web-topbar-inner{gap:var(--pp-space-5)}
.pp-web-menu-nav{display:none}
.pp-web-menu{display:block}
.pp-web-section{padding-block:calc(var(--pp-space-8) + var(--pp-space-2))}
.pp-web-section.pp-web-hero{padding-block:min(var(--pp-space-8) + var(--pp-space-5),5rem)}
.pp-web-hero-grid,.pp-web-split,.pp-web-case-panel,.pp-web-faq-grid,.pp-web-contact-grid,.pp-web-band-panel,.pp-web-foot-grid{grid-template-columns:minmax(0,1fr);gap:var(--pp-space-7)}
.pp-web-hero-title{font-size:var(--pp-type-7)}
${W} .pp-region[data-block="blk-web-spotlight"] + .pp-region[data-block="blk-web-spotlight"] .pp-web-split-copy{order:0}
.pp-web-feature-grid[data-count],.pp-web-stat-list[data-count],.pp-web-quote-grid[data-count],.pp-web-work-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
.pp-web-feature-grid[data-count="3"],.pp-web-stat-list[data-count="3"]{grid-template-columns:repeat(3,minmax(0,1fr))}
.pp-web-quote-grid > li:last-child:nth-child(odd){grid-column:1/-1}
.pp-web-step-list[data-count="4"]{grid-template-columns:repeat(2,minmax(0,1fr))}
.pp-web-logo-list[data-count]{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));column-gap:var(--pp-space-4)}
.pp-web-logo-list[data-count="4"]{grid-template-columns:repeat(2,minmax(0,1fr))}
.pp-web-logo-list[data-count="5"]{grid-template-columns:repeat(6,minmax(0,1fr))}
.pp-web-logo-list[data-count="5"] > .pp-web-logo{grid-column:span 2}
.pp-web-logo-list[data-count="5"] > .pp-web-logo:nth-child(4){grid-column:2/span 2}
.pp-web-team-grid[data-count]{grid-template-columns:repeat(2,minmax(0,1fr))}
.pp-web-band-copy,.pp-web-band-act,.pp-web-contact-intro,.pp-web-form{flex-basis:100%}
.pp-web-faq-a{padding-inline-end:var(--pp-space-6)}
.pp-web-plan-grid[data-count]{grid-template-columns:minmax(0,1fr);row-gap:var(--pp-space-5)}
.pp-web-plan{grid-row:auto;grid-template-rows:none;grid-template-columns:minmax(0,1fr) minmax(0,1fr);align-content:start;gap:var(--pp-space-3) var(--pp-space-6)}
.pp-web-plan .pp-web-checks{grid-column:2;grid-row:1/span 4;padding-top:0;padding-inline-start:var(--pp-space-6);border-top:0;border-inline-start:${HAIRLINE}}
}
@container pattern (max-width:43.75rem){
.pp-web-wrap{padding-inline:min(var(--pp-space-4),1rem)}
.pp-web-section{padding-block:var(--pp-space-8)}
.pp-web-section.pp-web-hero{padding-block:min(var(--pp-space-7),2.5rem) min(var(--pp-space-8),3.5rem)}
.pp-web-section.pp-web-logos{padding-block:var(--pp-space-6)}
.pp-web-topbar-inner{flex-wrap:wrap;min-block-size:4rem;gap:var(--pp-space-2)}
.pp-web-topbar-tools > .pp-web-signin{display:none}
.pp-web-menu-signin{display:block}
.pp-web-topbar-tools{gap:var(--pp-space-2)}
.pp-web-topbar-tools > .pp-btn{padding-inline:var(--pp-space-2);font-size:var(--pp-type-2)}
.pp-web-menu-toggle{justify-content:center;inline-size:2.75rem;padding:0}
.pp-web-menu-label{position:absolute;inline-size:1px;block-size:1px;margin:-1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}
.pp-web-brand{flex:1 1 0;max-inline-size:100%;white-space:normal}
.pp-web-brand span{overflow-wrap:break-word}
.pp-web-hero-title{font-size:var(--pp-type-7)}
.pp-web-hero .pp-web-actions,.pp-web-band-act .pp-web-actions{flex-direction:column;align-items:stretch}
.pp-web-band-act{justify-items:stretch}
.pp-web-head{margin-bottom:var(--pp-space-6)}
.pp-web-head .pp-section-title,.pp-web-title{font-size:var(--pp-type-5)}
.pp-web-logo-list[data-count]{display:flex;justify-content:center;gap:var(--pp-space-4) var(--pp-space-5)}
.pp-web-logos-title{text-align:center}
.pp-web-feature-grid[data-count],.pp-web-quote-grid[data-count],.pp-web-step-list[data-count],.pp-web-team-grid[data-count],.pp-web-work-grid,.pp-web-form-grid{grid-template-columns:minmax(0,1fr)}
.pp-web-feature-grid{gap:var(--pp-space-7)}
.pp-web-stat-list[data-count],.pp-web-product-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
.pp-web-stat-value,.pp-web-result-value,.pp-web-price-value{font-size:var(--pp-type-5)}
.pp-web-plan-grid[data-count]{grid-template-columns:minmax(0,1fr);row-gap:var(--pp-space-5)}
.pp-web-plan{display:flex;flex-direction:column;gap:var(--pp-space-4);padding:min(var(--pp-space-5),1.25rem)}
.pp-web-plan .pp-web-checks{padding-top:var(--pp-space-5);padding-inline-start:0;border-top:${HAIRLINE};border-inline-start:0}
.pp-web-field[data-width="half"]{grid-column:1/-1}
.pp-web-form{padding:min(var(--pp-space-5),1.25rem)}
.pp-web-form-foot .pp-btn{inline-size:100%}
.pp-web-actions .pp-btn,.pp-web-plan-action .pp-btn,.pp-web-form-foot .pp-btn{padding-inline:var(--pp-space-3);font-size:var(--pp-type-3)}
.pp-web-compare-table{display:none}
.pp-web-compare-cards{display:grid}
.pp-web-band-panel{padding:min(var(--pp-space-5),1.25rem)}
.pp-web-faq-a{padding-inline-end:0}
.pp-web-product-grid{gap:var(--pp-space-6) var(--pp-space-4)}
.pp-web-product-body .pp-btn{padding-inline:var(--pp-space-2)}
.pp-web-foot-bottom{flex-direction:column;align-items:flex-start}
.pp-web-foot-col ul{gap:0}
.pp-web-foot-links{column-gap:var(--pp-space-5);row-gap:0}
.pp-web-foot-col a,.pp-web-foot-links a{display:inline-flex;align-items:center;min-block-size:2.75rem}
}
`;
