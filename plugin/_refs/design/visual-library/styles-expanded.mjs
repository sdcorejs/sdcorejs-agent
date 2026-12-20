/** Spatial variants share project tokens and the type, spacing and radius scale defined in styles.mjs. */
export const EXPANDED_STYLES = `
.pp-dashboard{display:grid;gap:24px;align-items:start}
.pp-dashboard.activity-rail{grid-template-columns:minmax(0,1.5fr) minmax(0,1fr)}
.pp-dashboard.overview>aside{grid-template-columns:repeat(3,minmax(0,1fr))}
.pp-dashboard aside .pp-card{gap:8px}
.pp-board{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr));gap:20px;align-items:start}
.pp-board-lane{min-width:0;display:grid;gap:12px}
.pp-board-lane>header{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-bottom:8px;border-bottom:1px solid var(--pp-line)}
.pp-board-lane h3{font-size:var(--pp-fs-14)}
.pp-board-lane .pp-stack{gap:12px}
.pp-board-lane .pp-card{padding:16px;gap:4px}
.pp-board-lane p{font-size:var(--pp-fs-13)}
.pp-count{display:inline-grid;place-items:center;min-width:24px;padding:0 8px;border-radius:999px;background:var(--pp-soft);color:var(--pp-accent);font-size:var(--pp-fs-12);font-weight:500;line-height:1.25rem;font-variant-numeric:tabular-nums}
.pp-section-layout{display:grid;gap:24px;align-items:start}
.pp-section-layout.with-sidebar{grid-template-columns:minmax(0,12rem) minmax(0,1fr)}
.pp-section-nav{display:grid;gap:4px;align-content:start}
.pp-section-nav button{text-align:start;border-color:transparent;background:transparent}
.pp-section-nav button[aria-pressed=true]{color:var(--pp-accent);background:var(--pp-soft);border-color:transparent}
.pp-file-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px}
.pp-file-grid .pp-card{gap:12px;align-content:start}
.pp-file-grid .pp-dl{grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);font-size:var(--pp-fs-13)}
.pp-file-grid .pp-dl :is(dt,dd){padding:8px 0}
.pp-file-mark{display:grid;place-items:center;width:40px;height:40px;border-radius:var(--pp-radius-8);background:var(--pp-soft);color:var(--pp-accent)}
.pp-conversation,.pp-review{display:grid;gap:24px;align-items:start}
.pp-conversation.split{grid-template-columns:minmax(0,1fr) minmax(0,2fr)}
.pp-message-stream{background:var(--pp-surface);border:1px solid var(--pp-line);border-radius:var(--pp-radius-12);min-width:0}
.pp-message{display:flex;gap:16px;padding:20px;border-bottom:1px solid var(--pp-line)}
.pp-message:last-child{border-bottom:0}
.pp-message>div{min-width:0;display:grid;gap:4px}.pp-message h3{font-size:var(--pp-fs-14)}.pp-message p{line-height:1.6}
.pp-avatar{display:grid;place-items:center;flex:none;align-self:start;width:32px;height:32px;border-radius:999px;background:var(--pp-soft);color:var(--pp-accent)}
.pp-review.side-by-side{grid-template-columns:minmax(0,1.7fr) minmax(0,1fr)}
.pp-paper{background:var(--pp-surface);padding:40px;border:1px solid var(--pp-line);border-radius:var(--pp-radius-12);min-width:0}
.pp-paper>section+section{margin-top:32px;padding-top:24px;border-top:1px solid var(--pp-line)}
.pp-paper h3{font-size:var(--pp-fs-24);margin:8px 0 16px}.pp-paper p{line-height:1.8;font-size:var(--pp-fs-16)}
.pp-review aside{min-width:0}.pp-review aside>p{font-size:var(--pp-fs-12)}
.pp-content-page{padding:48px}
.pp-content-heading{max-width:48rem;margin-bottom:40px}
.pp-content-heading>small{display:block;color:var(--pp-accent);font-weight:600;letter-spacing:.08em;text-transform:uppercase;margin-bottom:16px}
.pp-content-heading h2{font-size:var(--pp-display-48);line-height:1.1;font-weight:600;letter-spacing:-.03em;text-wrap:balance}
.pp-content-heading p{margin-top:20px;max-width:60ch;font-size:var(--pp-fs-16);line-height:1.7}
.pp-content-page .pp-section-layout p{line-height:1.8;font-size:var(--pp-fs-16);max-width:70ch}
.pp-catalog{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px}
.pp-catalog .pp-card{padding:0;overflow:hidden;align-content:start}
.pp-catalog .pp-card>.pp-stack{padding:0 24px 24px;gap:8px}.pp-catalog p{line-height:1.7}
.pp-catalog button{justify-self:start;margin-top:8px}
.pp-catalog-art{display:grid;place-items:center;background:var(--pp-soft);min-height:160px;color:var(--pp-accent);border-bottom:1px solid var(--pp-line)}
.pp-catalog.featured{grid-template-columns:repeat(2,minmax(0,1fr))}
.pp-catalog.featured>.pp-card:first-child{grid-column:1/-1;grid-template-columns:1fr 1fr;align-items:center}
.pp-catalog.featured>.pp-card:first-child>.pp-stack{padding:24px}
.pp-catalog.featured>.pp-card:first-child .pp-catalog-art{height:100%;min-height:240px;border:0}
.pp-contact{display:grid;gap:32px;align-items:start}
.pp-contact.split{grid-template-columns:minmax(0,1fr) minmax(0,1.2fr)}
.pp-contact.centered{max-width:46rem;margin:auto}
.pp-contact .pp-fields{grid-template-columns:1fr}
.pp-contact aside .pp-card{border:0;border-radius:0;border-top:1px solid var(--pp-line);padding:24px 0;background:transparent;gap:8px}
.pp-contact aside p{line-height:1.7}
.pp-contact>section>button{justify-self:start}
.pp-faq.split{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr);gap:48px;align-items:start}
.pp-faq-list{min-width:0}
.pp-faq-list details{border-top:1px solid var(--pp-line);padding:16px 0}
.pp-faq-list summary{cursor:pointer;font-size:var(--pp-fs-16);font-weight:600;padding:8px 0;min-height:44px}
.pp-faq-list details p{padding:8px 0;line-height:1.8;font-size:var(--pp-fs-16)}
.pp-faq-list>button{margin-top:24px}
@container pattern (max-width:56.25rem){
  .pp-dashboard.activity-rail,.pp-dashboard.overview>aside,.pp-file-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
  .pp-dashboard.activity-rail{grid-template-columns:1fr}
  .pp-content-page{padding:32px}
  .pp-conversation.split,.pp-review.side-by-side{grid-template-columns:1fr}
}
@container pattern (max-width:43.75rem){
  .pp-dashboard.overview>aside,.pp-file-grid,.pp-section-layout.with-sidebar,.pp-catalog,.pp-catalog.featured,.pp-contact.split,.pp-faq.split{grid-template-columns:1fr}
  .pp-catalog.featured>.pp-card:first-child{grid-template-columns:1fr}
  .pp-section-nav{grid-template-columns:repeat(auto-fit,minmax(min(100%,9rem),1fr))}
  .pp-content-page{padding:28px 24px}.pp-faq.split{gap:0}.pp-paper{padding:24px}
}
@container pattern (max-width:700px){.pp-content-heading h2{font-size:var(--pp-fs-32)}}
`;

export const THUMBNAIL_STYLES = `
.vc-options:has(.vc-thumbnail-option){grid-template-columns:repeat(2,minmax(0,1fr));gap:24px}
.vc-thumbnail-option>.vc-option{grid-template-columns:1fr;padding:20px;gap:12px}
.vc-thumbnail-option>.vc-option>:is(.vc-number,.vc-label,.vc-summary,.vc-detail){grid-column:1;grid-row:auto}
.vc-thumbnail-option .vc-thumbnail{grid-column:1;display:block;width:100%;height:220px;object-fit:contain;background:#f3f5f8;border:1px solid #c4ccd8;border-radius:8px}
.vc-thumbnail-option details{margin-top:12px;border:1px solid #c4ccd8;border-radius:8px;background:white;padding:12px;color:#17283b;min-width:0}
.vc-thumbnail-option summary{cursor:pointer;font-size:.875rem;font-weight:600;overflow-wrap:anywhere}
.vc-thumbnail-option summary:focus-visible{outline:3px solid #2457a7;outline-offset:3px}
.vc-thumbnail-option:has(>details[open]){grid-column:1/-1}
.vc-thumbnail-option:has(>details[open])>.vc-option{max-width:36rem}
.vc-thumbnail-option details>.vc-preview{margin-top:16px}
@media(max-width:700px){.vc-options:has(.vc-thumbnail-option){grid-template-columns:1fr}.vc-thumbnail-option .vc-thumbnail{height:180px}}
`;
