import { createHash } from 'node:crypto';
import { catalog, loadPattern, createPatternPreview, escapeText as e } from './library.mjs';
import { resolveThumbnail } from './thumbnails.mjs';
import { renderPattern } from './render-pattern.mjs';
import { PATTERN_STYLES } from './styles.mjs';
import { PATTERN_SCRIPT } from './interaction.mjs';
import { loadCatalogV2, loadContentPacks, loadThemeV2, BASE_STATES } from './library.mjs';
import { catalogDesigns, designForScreen, renderDesignFragment, themeSwap } from './render-template.mjs';
import { resolveDesignThumbnail } from './thumbnails.mjs';

const SCRIPT=PATTERN_SCRIPT+`document.querySelector('[data-gallery-search]').addEventListener('input',function(){var count=0;document.querySelectorAll('[data-gallery-card]').forEach(function(card){card.hidden=!card.dataset.search.includes(this.value.toLowerCase());if(!card.hidden)count++;},this);document.querySelector('[data-gallery-empty]').hidden=count>0;});`;
const STYLE=`body{margin:0;background:#f3f5f8;color:#17283b;font:16px/1.65 system-ui;padding:36px 24px}body>main{max-width:1320px;margin:auto}h1{font-size:2.5rem;line-height:1.15;letter-spacing:-.05em;margin:0 0 16px}p{color:#506176}label{display:grid;gap:8px;max-width:32rem;margin:24px 0}input{font:inherit;padding:12px;border:1px solid #7c8b9d;border-radius:8px}[data-gallery-search]{box-sizing:border-box;min-width:0;width:100%;max-width:100%}input:focus-visible,summary:focus-visible{outline:3px solid #2457a7;outline-offset:3px}.vg-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr));gap:24px}.vg-card{min-width:0;background:white;border:1px solid #c4ccd8;border-radius:12px;overflow:hidden}.vg-card[hidden]{display:none}.vg-card summary{cursor:pointer;list-style:none;padding:16px}.vg-card summary::-webkit-details-marker{display:none}.vg-thumb{display:block;width:100%;height:190px;object-fit:contain;background:#f3f5f8;border:1px solid #e0e5ed;border-radius:6px;margin-bottom:16px}.vg-title{display:block;font-size:1.0625rem;font-weight:650}.vg-caption{display:block;font-size:.8125rem;color:#506176;margin:8px 0}.vg-open{display:block;font-size:.8125rem;color:#2457a7;text-decoration:underline}.vg-card:has(>details[open]){grid-column:1/-1}.vg-card details[open]>summary{max-width:24rem}.vg-card .pp{margin:0 16px 16px}.vg-meta{font-size:.75rem;overflow-wrap:anywhere}body>main>p{max-width:75ch}@media(max-width:600px){body{padding:24px 12px}h1{font-size:2rem}}`;

/** Library browsing uses English illustrative content; it does not record approval. */
// An open preview sits inside the gallery's own main: its content area becomes a named region, so the page keeps one main landmark.
const embedded = (html, title) => html.replace('<main class="pp-content">', () => `<div class="pp-content" role="region" aria-label="${e(`${title} preview content`)}">`).replace(/<\/main>(?![\s\S]*<\/main>)/, '</div>');

export function renderThumbnailGallery({thumbnail_directory}={}){
  const cards=catalog.patterns.flatMap(entry=>{
    const pattern=loadPattern(entry.id);
    return pattern.variants.map(variant=>{
      const preview=createPatternPreview({pattern_id:entry.id,variant:variant.id}),image=resolveThumbnail(preview,{directory:thumbnail_directory});
      const title=pattern.name+' / '+variant.id;
      const thumb=image.status==='available'?`<img class="vg-thumb" src="${image.data_url}" alt="${e('Illustrative layout: '+title)}" width="${image.width}" height="${image.height}" loading="lazy">`:'<p class="vg-thumb">Thumbnail unavailable. Open the full HTML preview.</p>';
      return `<article class="vg-card" data-gallery-card data-search="${e([entry.id,title,...pattern.jobs].join(' ').toLowerCase())}"><details><summary>${thumb}<span class="vg-title">${e(title)}</span><span class="vg-caption">${e(pattern.applicability)}</span><span class="vg-meta">${e(entry.id+'/'+variant.id)}</span><span class="vg-open">Open full preview</span></summary>${renderPattern(preview)}</details></article>`;
    });
  });
  const scriptHash=createHash('sha256').update(SCRIPT).digest('base64');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-${scriptHash}'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'"><title>SDCoreJS layout gallery</title><style>${PATTERN_STYLES}${STYLE}</style></head><body><main><h1>Find a layout worth exploring.</h1><p>${catalog.patterns.length} families · ${cards.length} variants. These are illustrative layouts, not final project designs. Open a preview to inspect it; share its pattern and variant with your agent.</p><label>Find a layout<input type="search" data-gallery-search placeholder="Dashboard, settings, catalog..." autocomplete="off"></label><p data-gallery-empty hidden>No matching layouts. Try another task or pattern name.</p><section class="vg-grid" aria-label="Layout thumbnails">${cards.join('')}</section></main><script>${SCRIPT}</script></body></html>`;
}

// ---------------------------------------------------------------------------
// Design gallery v2: templates x layout variants rendered through the token-first
// renderer, filterable by profile, domain, job, theme and state (TASK-013).
// ---------------------------------------------------------------------------

/** Same layout and data under three distinct directions, one row per profile. */
export const GALLERY_THEME_COMPARISON = Object.freeze({
  ops: Object.freeze({ template: 'op-approval-inbox', themes: Object.freeze(['enterprise', 'minimal', 'dark']) }),
  dashboard: Object.freeze({ template: 'dash-sales', themes: Object.freeze(['data-dense', 'premium', 'dark']) }),
  web: Object.freeze({ template: 'web-page-saas', themes: Object.freeze(['modern-saas', 'editorial', 'creative']) }),
});

const V2_STYLE = `body{margin:0;background:Canvas;color:CanvasText;font:1rem/1.6 system-ui,sans-serif;padding:2.25rem 1.5rem}.vg-root{max-width:82.5rem;margin:auto}
.vg-root h1{font-size:2.5rem;line-height:1.15;letter-spacing:-.04em;margin:0 0 1rem}.vg-root>h2{font-size:1.5rem;margin:2.5rem 0 1rem}.vg-lead{max-width:48rem}
.vg-filters{display:flex;flex-wrap:wrap;gap:1rem;align-items:end;margin:1.5rem 0;padding:0;border:0}.vg-filters label{display:grid;gap:.375rem;font-size:.875rem;min-width:0;flex:1 1 10rem}
.vg-filters select,.vg-filters input{box-sizing:border-box;width:100%;font:inherit;padding:.5rem .625rem;border:1px solid GrayText;border-radius:.5rem;background:Field;color:FieldText}
.vg-filters :focus-visible,.vg-card summary:focus-visible{outline:3px solid Highlight;outline-offset:3px}
.vg-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,19rem),1fr));gap:1.5rem;margin:0;padding:0;list-style:none}
.vg-card{min-width:0;border:1px solid GrayText;border-radius:.75rem;overflow:hidden;background:Canvas}.vg-card[hidden]{display:none}.vg-card:has(details[open]){grid-column:1/-1}
.vg-card summary{cursor:pointer;list-style:none;padding:1rem;display:grid;gap:.375rem}.vg-card summary::-webkit-details-marker{display:none}
.vg-thumb{display:block;box-sizing:border-box;width:100%;height:auto;aspect-ratio:16/10;object-fit:cover;object-position:top;border-radius:.5rem;border:1px solid GrayText}p.vg-thumb{display:grid;place-items:center;padding:1rem;margin:0;text-align:center}.vg-card details[open] .vg-thumb{display:none}
.vg-title{font-weight:600}.vg-meta{font:.8125rem/1.4 ui-monospace,monospace}.vg-tags{font-size:.8125rem}.vg-open{text-decoration:underline}
.vg-live{border-top:1px solid GrayText;overflow-x:auto}
.vg-compare{display:grid;gap:2rem}.vg-compare-row{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,24rem),1fr));gap:1.5rem}
.vg-compare figure{margin:0;border:1px solid GrayText;border-radius:.75rem;overflow:hidden;min-width:0}.vg-compare figcaption{padding:.5rem .75rem;font-weight:600}
.vg-compare .vg-frame{overflow-x:auto}`;

const V2_SCRIPT = `(function(){"use strict";var root=document.querySelector("[data-design-gallery]"),q=function(s){return root.querySelector(s);},bases=${JSON.stringify(BASE_STATES)};
var frames=[].slice.call(root.querySelectorAll("[data-gallery-card] .pp-frame"));frames.forEach(function(f){f.dataset.defaultMode=f.dataset.mode;f.dataset.defaultDensity=f.dataset.density;f.dataset.defaultExpressive=f.dataset.expressive;});
function has(list,v){return (" "+list+" ").indexOf(" "+v+" ")>=0;}
function apply(){var f={profile:q("[data-filter=profile]").value,domain:q("[data-filter=domain]").value,job:q("[data-filter=job]").value,state:q("[data-filter=state]").value,text:q("[data-filter=text]").value.trim().toLowerCase()},n=0;
root.querySelectorAll("[data-gallery-card]").forEach(function(c){var d=c.dataset,ok=(!f.profile||d.profile===f.profile)&&(!f.domain||has(d.domains,f.domain))&&(!f.job||has(d.jobs,f.job))&&(!f.state||has(d.states,f.state))&&(!f.text||d.search.indexOf(f.text)>=0);c.hidden=!ok;if(ok)n++;
c.querySelectorAll(".pp-frame").forEach(function(fr){fr.dataset.state=f.state&&bases.indexOf(f.state)>=0&&has(d.states,f.state)?f.state:"data";});});
q("[data-gallery-count]").textContent=String(n);q("[data-gallery-empty]").hidden=n>0;}
function theme(){var s=q("[data-filter=theme]"),o=s.selectedOptions[0];if(s.value)root.dataset.galleryTheme=s.value;else delete root.dataset.galleryTheme;
frames.forEach(function(fr){fr.dataset.mode=s.value?o.dataset.mode:fr.dataset.defaultMode;fr.dataset.density=s.value?o.dataset.density:fr.dataset.defaultDensity;fr.dataset.expressive=s.value?o.dataset.expressive:fr.dataset.defaultExpressive;});}
root.querySelectorAll("[data-filter]").forEach(function(el){el.addEventListener(el.tagName==="INPUT"?"input":"change",el.dataset.filter==="theme"?theme:apply);});apply();}());`;

const words = (list) => e(list.join(' '));
const selectFilter = (name, label, values, text = (v) => v) => `<label>${e(label)}<select data-filter="${name}"><option value="">All</option>${values.map((v) => `<option value="${e(v)}">${e(text(v))}</option>`).join('')}</select></label>`;

/**
 * Offline gallery of every non-legacy template x variant with pack content. Each card shows the
 * current-revision thumbnail (or says it is unavailable) and opens a live fragment. Legacy layout
 * families stay in renderThumbnailGallery. Browsing records no approval.
 */
export function renderDesignGallery({ thumbnail_directory, catalog } = {}) {
  const cat = catalog ?? loadCatalogV2();
  const screens = loadContentPacks({ catalog: cat }).flatMap((pack) => pack.screens);
  const themes = cat.themes.map((t) => loadThemeV2(t.id, { catalog: cat }));
  const swaps = themes.map((theme) => themeSwap(theme, `[data-design-gallery][data-gallery-theme="${theme.id}"] [data-gallery-card] .pp-frame`));
  const shared = new Set();
  const fragment = (design, scope) => { const f = renderDesignFragment(design, { scope, catalog: cat }); shared.add(f.shared_css); return f; };
  let n = 0;
  const cards = catalogDesigns({ catalog: cat }).map(({ template, variant, design }) => {
    const scope = `g-${(n += 1)}`;
    const live = fragment(design, scope);
    const image = resolveDesignThumbnail(design, { directory: thumbnail_directory, catalog: cat });
    const title = `${template.name} / ${variant.name ?? variant.id}`;
    const thumb = image.status === 'available'
      ? `<img class="vg-thumb" src="${image.data_url}" alt="${e(`Illustrative layout: ${title}`)}" width="${image.width}" height="${image.height}" loading="lazy">`
      : '<p class="vg-thumb">Thumbnail unavailable. Open the live preview.</p>';
    const states = template.states.filter((s) => BASE_STATES.includes(s));
    const search = [template.id, variant.id, template.name, template.layout_family, ...template.jobs, ...template.domains, ...(template.style_tags ?? [])].join(' ').toLowerCase();
    return `<li class="vg-card" data-gallery-card data-template="${e(template.id)}" data-variant="${e(variant.id)}" data-profile="${e(template.profile)}" data-domains="${words(template.domains)}" data-jobs="${words(template.jobs)}" data-states="${words(states)}" data-search="${e(search)}" data-thumbnail="${image.status}">`
      + `<details><summary>${thumb}<span class="vg-title">${e(title)}</span><span class="vg-tags">${e(`${template.profile} - ${template.layout_family} - ${template.jobs.join(', ')}`)}</span><span class="vg-meta">${e(`${template.id}/${variant.id}`)}</span><span class="vg-open">Open live preview</span></summary>`
      + `<div class="vg-live" data-vc-option="${scope}"><style>${live.css}</style>${embedded(live.html, title)}</div></details></li>`;
  });
  const compare = Object.entries(GALLERY_THEME_COMPARISON).map(([profile, { template, themes: ids }]) => {
    const screen = screens.find((s) => s.template === template);
    const figures = ids.map((id) => {
      const design = designForScreen(screen, { catalog: cat, theme_id: id });
      const scope = `c-${profile}-${id}`;
      const live = fragment(design, scope);
      // A comparison preview is a picture of the theme: inert keeps its landmarks, headings and controls
      // out of the gallery's own outline, while the focusable frame still scrolls by keyboard.
      const name = loadThemeV2(id, { catalog: cat }).name;
      return `<figure data-compare-theme="${e(id)}"><figcaption>${e(name)}</figcaption><div class="vg-frame" data-vc-option="${scope}" tabindex="0" role="group" aria-label="${e(`${name} preview, not interactive`)}"><div inert><style>${live.css}</style>${embedded(live.html, name)}</div></div></figure>`;
    }).join('');
    return `<section class="vg-compare-row" aria-label="${e(`${profile} theme comparison`)}" data-compare-profile="${e(profile)}">${figures}</section>`;
  }).join('');
  const templates = cat.templates.filter((t) => !t.legacy_pattern);
  const profiles = [...new Set(templates.map((t) => t.profile))];
  const domains = [...new Set(templates.flatMap((t) => t.domains))].sort();
  const jobs = [...new Set(templates.flatMap((t) => t.jobs))].sort();
  const themeSelect = `<label>Theme<select data-filter="theme"><option value="">Default per profile</option>${swaps.map((s) => `<option value="${e(s.id)}" data-mode="${s.mode}" data-density="${s.density}" data-expressive="${e(s.expressive)}">${e(s.name)}</option>`).join('')}</select></label>`;
  const filters = `<fieldset class="vg-filters"><legend class="pp-sr-only">Filter templates</legend>${selectFilter('profile', 'Profile', profiles)}${selectFilter('domain', 'Domain', domains)}${selectFilter('job', 'Job', jobs)}${themeSelect}${selectFilter('state', 'State', BASE_STATES)}<label>Search<input type="search" data-filter="text" autocomplete="off"></label></fieldset>`;
  const scriptHash = createHash('sha256').update(V2_SCRIPT).digest('base64');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-${scriptHash}'; img-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'"><title>SDCoreJS design gallery</title>`
    + `<style>${[...shared].join('')}${swaps.map((s) => s.css).join('')}${V2_STYLE}</style></head><body><main class="vg-root" data-design-gallery>`
    + `<h1>Templates, layouts and themes.</h1><p class="vg-lead">${templates.length} templates - ${cards.length} layout variants - ${themes.length} themes. Content is illustrative sample data, not final project design, and choosing here approves nothing.</p>`
    + `${filters}<p role="status" aria-live="polite"><span data-gallery-count>${cards.length}</span> layouts shown</p><p data-gallery-empty hidden>No layout matches these filters.</p><ul class="vg-grid">${cards.join('')}</ul>`
    + `<h2>Same layout and data, three themes</h2><div class="vg-compare">${compare}</div></main><script>${V2_SCRIPT}</script></body></html>`;
}
