/** Shared preview design: restrained work surfaces, distinct website compositions. */
import { EXPANDED_STYLES, THUMBNAIL_STYLES } from './styles-expanded.mjs';

// Same helper as library.mjs's deepFreeze, kept local on purpose: library.mjs reads
// catalog, source and sample files at import, and this stylesheet module stays free of that.
const freeze = (value) => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) freeze(value[key]);
  }
  return value;
};

/**
 * The fallback craft scale this renderer emits. It mirrors the craft probe's
 * fallback without importing it; a test keeps both equal. Project tokens
 * replace colors; sizes, steps and radii apply when the project has none.
 */
export const CRAFT_RENDER_SCALE = freeze({
  root_px: 16,
  font_sizes_px: [12, 13, 14, 16, 24, 32],
  display_sizes_px: [40, 48, 56, 64, 72, 80],
  max_display_sizes_per_screen: 1,
  max_font_sizes: 6,
  max_font_weights: 3,
  min_content_font_px: 12,
  min_data_font_px: 13,
  spacing_step_px: 4,
  min_spacing_on_step_ratio: 0.9,
  radii_px: [6, 8, 12],
  max_accent_hues: 1,
  status_tones: ['neutral', 'info', 'success', 'warning', 'danger'],
});

/** Self-contained status tone pairs (text on background), each at least 4.5:1. */
export const CRAFT_RENDER_STATUS_TONES = freeze({
  neutral: { text: '#344054', background: '#F2F4F7' },
  info: { text: '#1849A9', background: '#EFF8FF' },
  success: { text: '#067647', background: '#ECFDF3' },
  warning: { text: '#B54708', background: '#FFFAEB' },
  danger: { text: '#B42318', background: '#FEF3F2' },
});

// Type is emitted in rem so a 200% font preference scales it; spacing stays on the px step.
const rem = (px) => `${px / CRAFT_RENDER_SCALE.root_px}rem`;
const SCALE_VARIABLES = [
  ...CRAFT_RENDER_SCALE.font_sizes_px.map((px) => `--pp-fs-${px}:${rem(px)}`),
  ...CRAFT_RENDER_SCALE.display_sizes_px.map((px) => `--pp-display-${px}:${rem(px)}`),
  ...CRAFT_RENDER_SCALE.radii_px.map((px) => `--pp-radius-${px}:${px}px`),
].join(';');
// An optional project status token (`tokens.success` and so on) replaces the tone's text and dot color.
const TONE_RULES = Object.entries(CRAFT_RENDER_STATUS_TONES).map(([tone, { text, background }]) =>
  `.pp [data-tone=${tone}]{--pp-tone-text:${tone === 'neutral' ? text : `var(--pp-${tone},${text})`};--pp-tone-bg:${background}}`).join('\n');

export const PATTERN_STYLES = `
.pp {
  --pp-bg:#f3f5f8; --pp-surface:#fff; --pp-text:#17283b;
  --pp-muted:#506176; --pp-border:#7c8b9d; --pp-accent:#2457a7;
  --pp-accent_text:#fff; --pp-soft:#e8eff9;
  ${SCALE_VARIABLES};
  --pp-line:color-mix(in srgb,var(--pp-border) 26%,var(--pp-surface));
  --pp-wash:color-mix(in srgb,var(--pp-bg) 55%,var(--pp-surface));
  --pp-mono:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
  color:var(--pp-text); background:var(--pp-wash);
  font:400 var(--pp-fs-14)/1.5 var(--pp-font,system-ui); text-align:left;
  border:1px solid var(--pp-line); border-radius:var(--pp-radius-12); overflow:hidden; min-width:0;
  box-shadow:0 1px 2px #17283b0a;
}
${TONE_RULES}
.pp *{box-sizing:border-box}
.pp [hidden]{display:none!important}
.pp :is(button,input,select){font:inherit;color:inherit}
.pp :is(button,select){cursor:pointer}
.pp :is(h2,h3,h4,p,dl,dd,ul,ol){margin:0}
.pp :is(strong,b){font-weight:600}
.pp button {
  border:1px solid var(--pp-border); border-radius:var(--pp-radius-8);
  background:transparent; padding:4px 16px; min-height:36px;
  font-size:var(--pp-fs-14); font-weight:500; line-height:1.4;
}
.pp button:hover{background:var(--pp-soft)}
.pp :focus-visible{outline:3px solid var(--pp-accent);outline-offset:2px}
.pp .pp-primary{background:var(--pp-accent);color:var(--pp-accent_text);border-color:var(--pp-accent)}
.pp .pp-primary:hover{background:var(--pp-accent);color:var(--pp-accent_text);text-decoration:underline;text-underline-offset:3px}
.pp .pp-ghost{border-color:transparent}
.pp button:disabled{cursor:default;color:var(--pp-muted);border-color:var(--pp-line);background:transparent;text-decoration:none}
.pp .pp-ghost:disabled{border-color:transparent}
.pp input:not([type=checkbox]),.pp select {
  background:var(--pp-surface);border:1px solid var(--pp-border);border-radius:var(--pp-radius-8);
  max-width:100%;min-width:0;padding:4px 12px;min-height:36px;font-size:var(--pp-fs-14);font-weight:400;
}
.pp input[type=checkbox]{accent-color:var(--pp-accent);width:16px;height:16px;margin:0;flex:none}
.pp h2{font-size:var(--pp-fs-24);line-height:1.25;font-weight:600;letter-spacing:-.02em}
.pp h3{font-size:var(--pp-fs-16);line-height:1.4;font-weight:600;letter-spacing:-.01em}
.pp h4{font-size:var(--pp-fs-14);line-height:1.4;font-weight:600}
.pp p{color:var(--pp-muted)}
.pp label{display:grid;gap:8px;font-size:var(--pp-fs-13);font-weight:500}
.pp small{color:var(--pp-muted);font-size:var(--pp-fs-12)}
.pp :is(h2,h3,h4,p,button,label,summary,dt,dd){overflow-wrap:anywhere}
.pp .pp-icon{display:block;flex:none}
/* One line is a 20px pill (the 12px radius clamps to 10px); wrapped labels keep the same on-scale corner. */
.pp-badge,.pp-delta{display:inline-flex;align-items:flex-start;gap:4px;padding:0 8px;border-radius:var(--pp-radius-12);background:var(--pp-tone-bg);color:var(--pp-tone-text);font-size:var(--pp-fs-12);font-weight:500;line-height:1.25rem;max-width:100%;white-space:normal;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
/* The dot box is one line tall, so the dot centres on the first line without off-step margins. */
.pp-badge-dot{display:flex;align-items:center;flex:none;width:6px;height:1.25rem}
.pp-badge-dot::before{content:'';width:6px;height:6px;border-radius:50%;background:currentColor}
/* Table cells scroll horizontally, so their badges stay on one line; elsewhere long labels wrap. */
.pp td .pp-badge{white-space:nowrap}
.pp-controls {
  display:flex;align-items:center;gap:16px;flex-wrap:wrap;
  background:var(--pp-surface);padding:8px 20px;border-bottom:1px solid var(--pp-line);
}
.pp-controls label{display:flex;align-items:center;gap:8px;font-size:var(--pp-fs-12);font-weight:500;color:var(--pp-muted)}
.pp-controls select{padding:0 8px;min-height:28px;font-size:var(--pp-fs-12)}
.pp-controls small{margin-left:auto;font-size:var(--pp-fs-12)}
.pp-frame{width:100%;margin:auto;max-width:1280px;container-type:inline-size;container-name:pattern}
.pp[data-viewport=tablet] .pp-frame{max-width:768px}
.pp[data-viewport=mobile] .pp-frame{max-width:390px}
.pp-shell{display:grid;grid-template-columns:12rem minmax(0,1fr);min-height:570px}
.pp-nav{padding:24px 12px;background:var(--pp-surface);border-right:1px solid var(--pp-line)}
.pp-brand{display:flex;align-items:center;gap:12px;font-weight:600;letter-spacing:-.02em;font-size:var(--pp-fs-16);margin:0 8px 32px;min-width:0;overflow-wrap:anywhere}
.pp-brand::before{content:'';width:20px;height:20px;border-radius:var(--pp-radius-6);background:var(--pp-accent);flex:none}
.pp-nav ul{list-style:none;padding:0;margin:0;display:grid;gap:4px}
.pp-nav li{display:flex;align-items:center;gap:12px;padding:8px 12px;border-radius:var(--pp-radius-8);font-size:var(--pp-fs-14);color:var(--pp-muted)}
.pp-nav li>span{min-width:0;overflow-wrap:anywhere}
.pp-nav li[aria-current]{color:var(--pp-accent);background:var(--pp-soft);font-weight:500}
.pp-main{padding:32px;min-width:0}
.pp-heading{display:flex;justify-content:space-between;align-items:center;gap:24px;margin-bottom:24px}
.pp-heading p{margin-top:4px;max-width:60ch}
.pp-heading button{flex-shrink:0;max-width:100%;min-width:0}
.pp-card{background:var(--pp-surface);border:1px solid var(--pp-line);border-radius:var(--pp-radius-12);padding:20px;min-width:0}
.pp-stack{display:grid;gap:16px;align-content:start}
.pp-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px}
.pp-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,11rem),1fr));gap:16px;margin-bottom:24px}
.pp-metric{display:grid;gap:4px;align-content:start;overflow-wrap:anywhere}
.pp-metric small{font-size:var(--pp-fs-13);font-weight:500}
.pp-metric strong{display:block;font-size:var(--pp-fs-32);font-weight:600;letter-spacing:-.02em;line-height:1.2;font-variant-numeric:tabular-nums}
.pp-metric-meta{display:flex;flex-wrap:wrap;align-items:center;gap:8px;font-size:var(--pp-fs-12)}
.pp-toolbar{display:flex;gap:16px;flex-wrap:wrap;align-items:end;margin-bottom:16px}
.pp-toolbar label{color:var(--pp-muted);font-size:var(--pp-fs-12)}
.pp-search-field{position:relative;display:flex;align-items:center;color:var(--pp-text)}
.pp-search-field .pp-icon{position:absolute;inset-inline-start:12px;color:var(--pp-muted);pointer-events:none}
.pp-search-field input{width:280px}
.pp .pp-search-field input{padding-inline-start:36px}
.pp .pp-scroll:focus-visible{outline-offset:-3px}
.pp-scroll{overflow:auto;max-width:100%;overscroll-behavior-inline:contain}
.pp table{border-collapse:collapse;width:100%;min-width:420px;font-size:var(--pp-fs-13);background:var(--pp-surface)}
.pp th{text-align:start;background:var(--pp-wash);font-size:var(--pp-fs-12);font-weight:500;color:var(--pp-muted)}
.pp td,.pp th{border-bottom:1px solid var(--pp-line);padding:12px 16px;vertical-align:middle;overflow-wrap:normal;word-break:normal}
.pp th{padding-block:8px}
.pp tr:last-child td{border-bottom:0}
.pp tbody tr:hover,.pp tr:focus-within{background:var(--pp-soft)}
.pp :is(td,th).pp-num{text-align:end;font-variant-numeric:tabular-nums;white-space:nowrap}
.pp td.pp-id{font-family:var(--pp-mono);font-size:var(--pp-fs-13);font-weight:500;white-space:nowrap}
.pp td button{padding:4px 0;min-height:32px;border:0;background:transparent;color:var(--pp-accent);font-size:var(--pp-fs-13);font-weight:500;white-space:nowrap}
.pp td button:hover{text-decoration:underline;text-underline-offset:3px;background:transparent}
.pp-card:has(>.pp-scroll){padding:0;overflow:hidden}
.pp-card>[data-search-empty]{padding:20px}
.pp-table-footer{display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;padding:8px 16px;border-top:1px solid var(--pp-line);font-size:var(--pp-fs-13);color:var(--pp-muted)}
.pp-results{font-variant-numeric:tabular-nums}
.pp-pager{display:flex;gap:8px;margin-inline-start:auto}
.pp-pager button{min-height:32px;padding:4px 12px;font-size:var(--pp-fs-13)}
.pp-split{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(250px,1fr);gap:20px;align-items:start}
.pp-split>.pp-card:last-child{padding:24px}
.pp-drawer-wrap{position:relative;min-height:432px}
.pp-drawer{position:absolute;inset:0 0 auto auto;width:52%;height:100%;max-height:100%;overflow:auto;box-shadow:-12px 0 48px #17283b1a;z-index:1;padding:24px}
.pp-drawer header{display:flex;justify-content:space-between;gap:16px;align-items:center;padding-bottom:16px;margin-bottom:16px;border-bottom:1px solid var(--pp-line)}
.pp-drawer header h3{font-size:var(--pp-fs-14);color:var(--pp-muted)}
.pp-drawer header button{min-height:32px;padding:4px 12px;font-size:var(--pp-fs-13);flex-shrink:0}
.pp-dl{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.5fr);gap:0 16px;font-size:var(--pp-fs-14)}
.pp-dl dt,.pp-dl dd{padding:12px 0;border-bottom:1px solid var(--pp-line)}
.pp-dl dt{color:var(--pp-muted)}
.pp-dl dd{margin:0;font-weight:500}
.pp-dl dd.pp-id{font-family:var(--pp-mono)}
.pp-dl dd.pp-num{font-variant-numeric:tabular-nums}
.pp-dl dt:nth-last-of-type(1),.pp-dl dd:last-child{border-bottom:0}
.pp-detail-section{display:grid;gap:4px;padding-top:16px;border-top:1px solid var(--pp-line)}
.pp-tabs{display:flex;flex-wrap:wrap;gap:4px;border-bottom:1px solid var(--pp-line)}
.pp-tabs button{background:transparent;border:0;border-radius:0;padding:8px 12px;min-height:40px;color:var(--pp-muted)}
.pp-tabs button[aria-pressed=true]{color:var(--pp-accent);box-shadow:inset 0 -2px var(--pp-accent)}
.pp-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}
.pp-form{max-width:760px;display:grid;gap:24px}
.pp-form.compact{max-width:520px}
.pp-form.compact .pp-fields{grid-template-columns:1fr}
.pp-form .pp-card{padding:24px}
.pp-actions{display:flex;justify-content:end;gap:8px;flex-wrap:wrap}
.pp .pp-steps{display:flex;gap:8px;list-style:none;padding:0;margin:0 0 24px;flex-wrap:wrap}
.pp-steps button{border-color:var(--pp-line)}
.pp-steps button[aria-current=step]{background:var(--pp-accent);color:var(--pp-accent_text);border-color:var(--pp-accent)}
.pp-wizard.vertical{display:grid;grid-template-columns:160px minmax(0,1fr);gap:24px}
.pp-wizard.vertical .pp-steps{flex-direction:column;margin:0}
.pp-tree{display:grid;gap:4px}
.pp-tree .pp-tree{margin-inline-start:8px;padding-inline-start:16px;border-inline-start:1px solid var(--pp-line)}
.pp-tree summary{cursor:pointer;font-weight:600;padding:8px 0}
.pp-tree-leaf{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;padding:8px 0}
.pp-tree-choices{display:flex;flex-wrap:wrap;gap:16px}
.pp .pp-choice{display:flex;align-items:center;gap:8px;font-size:var(--pp-fs-13);font-weight:400}
.pp-state{padding:64px 24px;text-align:center;border:1px solid var(--pp-line);border-radius:var(--pp-radius-12);background:var(--pp-surface);display:grid;justify-items:center;gap:12px}
.pp-state-symbol{display:grid;place-items:center;width:48px;height:48px;border-radius:var(--pp-radius-12);background:var(--pp-soft);color:var(--pp-accent)}
.pp-state p{max-width:45ch}
.pp-status{padding:8px 20px;font-size:var(--pp-fs-12);border-top:1px solid var(--pp-line);background:var(--pp-surface)}
.pp-status:empty{display:none}

/* Websites get a page composition, not the portal's card density. */
.pp-main.pp-web{padding:0;background:var(--pp-surface)}
.pp-web-nav{display:flex;flex-wrap:wrap;justify-content:space-between;gap:24px;align-items:center;padding:20px 40px;border-bottom:1px solid var(--pp-line)}
.pp-web-nav .pp-brand{margin:0}
.pp-web-links{display:flex;flex-wrap:wrap;gap:24px;color:var(--pp-muted)}
.pp-web-links>span{display:inline-flex;align-items:center;gap:8px}
.pp-hero{padding:72px 48px 64px;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.1fr);gap:48px;align-items:center}
.pp-hero>*{min-width:0}
.pp-hero>div>small{display:block;letter-spacing:.08em;text-transform:uppercase;font-weight:600;color:var(--pp-accent);margin-bottom:16px}
.pp-hero h2{font-size:var(--pp-display-56);font-weight:600;line-height:1.05;letter-spacing:-.03em;max-width:15ch;text-wrap:balance}
.pp-hero p{margin:24px 0 32px;max-width:42ch;font-size:var(--pp-fs-16);line-height:1.6}
.pp-hero .pp-primary{padding:8px 20px;min-height:44px}
.pp-hero-visual{min-width:0;background:var(--pp-surface);border:1px solid var(--pp-line);border-radius:var(--pp-radius-12);overflow:hidden;box-shadow:0 12px 32px #17283b10}
.pp-window-bar{display:flex;align-items:center;gap:4px;border-bottom:1px solid var(--pp-line);padding:12px 16px}
.pp-window-bar i{width:8px;height:8px;border-radius:50%;background:var(--pp-line)}
.pp-window-bar span{margin-inline-start:auto;font-size:var(--pp-fs-12);color:var(--pp-muted)}
.pp-window-body{display:grid;gap:16px;padding:20px;min-width:0}
.pp-metrics.pp-flat{grid-template-columns:repeat(auto-fit,minmax(min(100%,7rem),1fr));margin:0;gap:0;border-bottom:1px solid var(--pp-line)}
.pp-flat .pp-metric{padding:0 16px 16px;border-inline-start:1px solid var(--pp-line)}
.pp-flat .pp-metric:first-child{border-inline-start:0;padding-inline-start:0}
.pp-flat .pp-metric small{font-size:var(--pp-fs-12)}
.pp-flat .pp-metric strong{font-size:var(--pp-fs-24)}
.pp-window-body table{min-width:360px}
.pp-step-list{list-style:none;padding:0;display:grid}
.pp-step-list li{display:grid;gap:4px;padding:16px 0;border-top:1px solid var(--pp-line)}
.pp-step-list li:first-child{border-top:0;padding-top:0}
.pp-web-sections{padding:24px 48px 64px}
.pp-web-sections .pp-grid{gap:32px}
.pp-web-sections article{padding:24px 0 0;border:0;border-top:1px solid var(--pp-line);border-radius:0;gap:8px;background:transparent}
.pp-web-sections h3{max-width:24ch}
.pp-web-sections p{line-height:1.7;max-width:34ch}
.pp-web.story-led .pp-hero{grid-template-columns:1fr;text-align:center;gap:48px;padding-top:56px}
.pp-web.story-led .pp-hero h2,.pp-web.story-led .pp-hero p{margin-left:auto;margin-right:auto}
.pp-web.story-led .pp-hero h2{max-width:18ch;font-size:var(--pp-display-64)}
.pp-web.story-led .pp-hero-visual{width:min(100%,780px);margin:auto;text-align:left}
.pp-web.process-led .pp-grid{grid-template-columns:1fr}
.pp-web.process-led .pp-web-sections article{display:grid;grid-template-columns:1fr 1.5fr;align-items:start;padding:28px 0;max-width:none}
.pp-web.process-led .pp-web-sections p{max-width:none}
.pp-editorial{padding:48px}
.pp-editorial>p:first-child{font-weight:600;color:var(--pp-text)}
.pp-editorial h2{font-size:var(--pp-display-72);font-weight:500;line-height:1.05;letter-spacing:-.03em;margin:24px 0;max-width:15ch}
.pp-editorial>p{max-width:60ch;font-size:var(--pp-fs-16)}
.pp-editorial .pp-grid{margin-top:48px;grid-template-columns:2fr 1fr}
.pp-editorial .pp-card{padding:0;border:0;border-radius:0;background:transparent;gap:12px;align-content:start}
.pp-editorial .pp-card button{justify-self:start}
.pp-editorial.gallery .pp-grid{grid-template-columns:repeat(3,minmax(0,1fr))}
.pp-art{height:200px;background:var(--pp-soft);border-radius:var(--pp-radius-8);position:relative;overflow:hidden}
.pp-art::after{content:'';position:absolute;inset:18% 24%;border:16px solid var(--pp-accent);border-radius:50%}
.pp-editorial article:nth-child(2) .pp-art::after{border-radius:0;inset:25%;border-width:1px;background:var(--pp-accent)}
.pp-editorial article:nth-child(3) .pp-art::after{border-radius:50% 50% 0 0;inset:20% 22% 0;border-width:1px;background:var(--pp-accent)}
.pp-price{font-size:var(--pp-fs-32);font-weight:600;letter-spacing:-.02em;display:block;margin-top:8px;font-variant-numeric:tabular-nums}
.pp-pricing{padding:56px 48px}
.pp-pricing>h2{text-align:center;font-size:var(--pp-display-48);line-height:1.1;letter-spacing:-.03em}
.pp-pricing>p{text-align:center;max-width:50ch;margin:16px auto 40px;font-size:var(--pp-fs-16)}
.pp-pricing article{display:grid;gap:12px;padding:28px;align-content:start}
.pp-pricing article.pp-featured{border-color:var(--pp-accent)}
.pp-pricing article button{margin-top:12px}

/* Keep decision controls distinct and secondary to the actual design. */
body:has([data-static-visual] .pp){margin:0;max-width:none;padding:40px 24px;background:#f6f7f9;color:#17283b;font:0.875rem/1.6 system-ui,sans-serif}
main:has(.pp){max-width:1240px;margin-inline:auto}
main:has(.pp)>h1{font-size:2rem;line-height:1.2;letter-spacing:-.03em;font-weight:600;max-width:26ch;margin:0 0 16px}
main:has(.pp)>p{font-size:0.875rem;color:#506176;max-width:80ch}
main:has(.pp) #selection-help{font-size:0.75rem}
main:has(.pp) .vc-note{font-size:0.75rem;margin-bottom:24px}
.vc-options:has(.pp){grid-template-columns:1fr;gap:32px;margin:24px 0 32px}
.vc-pattern-option{min-width:0}
.vc-pattern-option>.vc-option{height:auto;border:1px solid #c4ccd8;border-radius:12px;background:#fff;padding:20px 24px;display:grid;grid-template-columns:32px minmax(0,1fr);column-gap:16px;row-gap:4px;font:inherit;color:#17283b}
.vc-pattern-option .vc-number{grid-row:1 / span 4;grid-column:1;align-self:start;display:grid;place-items:center;width:32px;height:32px;background:#edf1f6;border-radius:50%;font-size:0.75rem;font-weight:600}
.vc-pattern-option .vc-label{grid-column:2;font-size:1rem;font-weight:600;letter-spacing:-.01em;display:flex;align-items:center;flex-wrap:wrap;gap:12px}
.vc-pattern-option .vc-summary{grid-column:2;font-size:0.875rem;color:#506176}
.vc-pattern-option .vc-detail{grid-column:2;font-size:0.75rem;color:#506176}
.vc-pattern-option .vc-detail strong{font-weight:600;color:#17283b}
.vc-pattern-option .vc-recommended{font-size:0.75rem;letter-spacing:0;font-weight:500;border-radius:6px;background:#edf1f6;padding:0 8px;color:#365476}
.vc-pattern-option>.vc-option[data-recommended=true] .vc-label::after{content:none}
.vc-pattern-option>.vc-option[aria-checked=true]{border-color:#2457a7;background:#f3f7ff;box-shadow:0 0 0 1px #2457a7}
.vc-pattern-option>.vc-option[aria-checked=true] .vc-number{background:#2457a7;color:#fff}
.vc-pattern-option>.vc-preview{margin:12px 0 0;min-width:0}
.vc-pattern-option .pp{font-weight:400}
main:has(.pp)>label{font-size:0.875rem;font-weight:600;display:block;margin-top:28px}
[data-static-visual]:has(.pp)>[data-copy-output][hidden]{display:none}
main:has(.pp)>textarea{box-sizing:border-box;max-width:100%;width:100%;border:1px solid #7c8b9d;border-radius:8px;padding:12px;background:#fff;color:#17283b;font:0.875rem/1.6 system-ui}
main:has(.pp)>button{margin-top:12px;border:1px solid #2457a7;border-radius:8px;background:#2457a7;color:#fff;padding:8px 16px;font:500 0.875rem/1.5 system-ui;cursor:pointer}
main:has(.pp) .vc-fallback{border-top:1px solid #c4ccd8;margin-top:28px;padding-top:20px;font-size:0.875rem}
main:has(.pp) .vc-fallback summary{cursor:pointer;font-weight:600;color:#506176}
main:has(.pp) pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:0.75rem}
.pp-standalone{margin:0;background:#edf0f4;padding:24px;font-family:system-ui}
.pp-standalone>main{max-width:1280px;margin:auto}

/* Collapse by available text space when the user enlarges their font. */
@container pattern (max-width:56.25rem){
  .pp-shell{grid-template-columns:10rem minmax(0,1fr)}
  .pp-nav{padding-inline:8px}.pp-nav .pp-brand{gap:8px;margin-inline:4px}
  .pp-main{padding:24px}.pp-split{grid-template-columns:minmax(0,1.15fr) minmax(220px,1fr);gap:16px}
  .pp-hero{padding:48px 32px;gap:32px}.pp-web-nav{padding-inline:32px}
}
@container pattern (max-width:43.75rem){
  .pp-shell{grid-template-columns:1fr;min-height:500px}.pp-nav{display:none}
  .pp-split{grid-template-columns:1fr}.pp-main{padding:24px 20px}
  .pp-heading{flex-wrap:wrap;gap:16px;margin-bottom:24px}
  .pp-grid,.pp-editorial .pp-grid,.pp-editorial.gallery .pp-grid{grid-template-columns:1fr}
  .pp-hero{grid-template-columns:1fr;padding:40px 24px;gap:32px}
  .pp-web-nav{padding:20px 24px;gap:12px}.pp-web-links{display:none}.pp-web-nav .pp-brand{gap:8px}
  .pp-web-nav button{padding:4px 12px;max-width:46%}
  .pp-web-sections,.pp-editorial,.pp-pricing{padding:24px}
  .pp-web-sections article{padding-top:20px}.pp-web.process-led .pp-web-sections article{grid-template-columns:1fr}
  .pp-web.story-led .pp-hero{padding:40px 24px}
  .pp-drawer{width:100%;padding:20px}.pp-metrics{gap:8px}
  .pp-window-body{padding:16px}.pp-flat .pp-metric{padding:0 8px 12px}
  .pp-search-field,.pp-search-field input{width:100%}
  .pp-fields{grid-template-columns:1fr}.pp-wizard.vertical{grid-template-columns:1fr}.pp-wizard.vertical .pp-steps{flex-direction:row}
}
/* Type keeps its physical-width scale; layout reflows independently above. */
@container pattern (max-width:900px){
  .pp-hero h2,.pp-web.story-led .pp-hero h2,.pp-pricing>h2{font-size:var(--pp-display-48)}.pp-editorial h2{font-size:var(--pp-display-56)}
}
@container pattern (max-width:700px){
  .pp-hero h2,.pp-web.story-led .pp-hero h2,.pp-pricing>h2{font-size:var(--pp-fs-32)}.pp-editorial h2{font-size:var(--pp-display-40)}
  .pp-metric strong{font-size:var(--pp-fs-24)}
}
@media(max-width:600px){
  body:has([data-static-visual] .pp){padding:24px 12px}main:has(.pp)>h1{font-size:1.5rem}
  .vc-pattern-option>.vc-option{padding:16px;column-gap:12px}.vc-pattern-option .vc-label{font-size:1rem}
  .pp-standalone{padding:12px}.pp-controls{gap:12px;padding:8px 12px}.pp-controls small{width:100%;margin:0}
}
@media(prefers-reduced-motion:reduce){.pp *{animation:none!important;transition:none!important}}
` + EXPANDED_STYLES + THUMBNAIL_STYLES;
