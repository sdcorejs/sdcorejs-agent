import { createHash } from 'node:crypto';
import { escapeText as e, loadTheme, DEFAULT_TOKENS, validatePatternPreview } from './library.mjs';
import { PATTERN_STYLES } from './styles.mjs';
import { PATTERN_SCRIPT } from './interaction.mjs';
import { renderExpandedOperational, renderExpandedWebsite } from './render-expanded.mjs';

// One stroke family (24px grid, 1.75 stroke). Inline SVG: the preview CSP blocks data URIs.
const ICON_PATHS=Object.freeze({
  inbox:'M4 13 6.5 6h11L20 13v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4 13h4l1.5 2h5L16 13h4',
  overview:'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z',
  people:'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19c0-3 2.7-5 6-5s6 2 6 5M16 5.5a3 3 0 0 1 0 5.5M17.5 14c2 .5 3.5 2.2 3.5 5',
  reports:'M4 20h16M7 16v-5M12 16V7M17 16v-8',
  settings:'M4 7h9M17 7h3M15 5v4M4 17h3M11 17h9M9 15v4',
  files:'M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM14 3v5h5M9 13h6M9 17h4',
  messages:'M5 5h14a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-8l-4 3v-3H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z',
  calendar:'M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM4 10h16M8 4v4M16 4v4',
  catalog:'M6 8h12l-1 12H7zM9 8a3 3 0 0 1 6 0',
  docs:'M4 5h5a3 3 0 0 1 3 3v11a2 2 0 0 0-2-2H4zM20 5h-5a3 3 0 0 0-3 3v11a2 2 0 0 1 2-2h6z',
  search:'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  loading:'M12 4a8 8 0 1 0 8 8',
  empty:'M4 13 6.5 6h11L20 13v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4 13h4l1.5 2h5L16 13h4',
  'no-results':'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4M8.5 11h5',
  error:'M12 4 21 19H3zM12 10v4M12 17h.01',
  'permission-denied':'M7 11h10a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1zM9 11V8a3 3 0 0 1 6 0v3',
});
const icon=(name,size=16)=>`<svg class="pp-icon" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="${ICON_PATHS[name]}"/></svg>`;
// kind: true or 'primary' (filled), 'ghost', or omitted for the outline secondary.
const button=(label,attrs='',kind=false)=>{const cls=kind===true||kind==='primary'?'pp-primary':kind==='ghost'?'pp-ghost':'';return `<button type="button" ${cls?`class="${cls}" `:''}${attrs}>${e(label)}</button>`;};
const fonts={sans:'system-ui,sans-serif',serif:'Georgia,serif',mono:'ui-monospace,monospace'};
const DELTA_TONE={positive:'success',negative:'danger',neutral:'neutral'};
// Status semantics come only from declared column_roles and status_tones, never from cell text.
const toneOf=(c,value)=>c.status_tones&&Object.hasOwn(c.status_tones,value)?c.status_tones[value]:'neutral';
const badge=(label,tone)=>`<span class="pp-badge" data-tone="${e(tone)}"><span class="pp-badge-dot" aria-hidden="true"></span>${e(label)}</span>`;
const roleClass=role=>role==='id'?' class="pp-id"':role==='number'||role==='date'?' class="pp-num"':'';
const value=(c,cell,i)=>c.column_roles?.[i]==='status'?badge(cell,toneOf(c,cell)):e(cell);
function metric(m,flat){
  const meta=m.delta||m.period?`<p class="pp-metric-meta">${m.delta?`<span class="pp-delta" data-tone="${DELTA_TONE[m.delta_tone??'neutral']}">${e(m.delta)}</span>`:''}${m.period?`<span>${e(m.period)}</span>`:''}</p>`:'';
  return `<div class="${flat?'':'pp-card '}pp-metric"><small>${e(m.label)}</small><strong>${e(m.value)}</strong>${meta}</div>`;
}
function metrics(c,{flat=false}={}){return `<div class="pp-metrics${flat?' pp-flat':''}">${c.metrics.map(m=>metric(m,flat)).join('')}</div>`;}
// A section body is optional: without one the heading stands alone, never above an empty paragraph.
const sectionBody=s=>s.body===undefined?'':`<p>${e(s.body)}</p>`;
function sections(c){return c.sections.map(s=>`<article class="pp-card pp-stack"><h3>${e(s.title)}</h3>${sectionBody(s)}</article>`).join('');}
// Flat sub-sections for content already inside a card: never a card inside a card.
function notes(items){return items.map(s=>`<section class="pp-detail-section"><h4>${e(s.title)}</h4>${sectionBody(s)}</section>`).join('');}
// Declared per-cell tones travel with a selectable record so the detail keeps the same badge.
const recordTones=(c,row)=>c.column_roles?.includes('status')?` data-record-tones="${e(JSON.stringify(row.map((cell,i)=>c.column_roles[i]==='status'?toneOf(c,cell):null)))}"`:'';
function table(c,l,{select=false,footer=false}={}){
  const roles=c.column_roles??[],n=c.rows.length;
  // The results label travels as data so local search can recount with the same format.
  const pager=footer&&n?[l.results?`<span class="pp-results" role="status" data-results-label="${e(l.results)}">${e(l.results)}: 1–${n} / ${n}</span>`:'',l.previous?`<div class="pp-pager">${button(l.previous,'disabled','ghost')}${button(l.next,'disabled','ghost')}</div>`:''].join(''):'';
  return `<div class="pp-scroll" tabindex="0" role="region" aria-label="${e(c.title)}"><table><thead><tr>${c.columns.map((x,i)=>`<th scope="col"${roleClass(roles[i])}>${e(x)}</th>`).join('')}</tr></thead><tbody>${c.rows.map(row=>`<tr data-search-row>${row.map((cell,i)=>`<td${roleClass(roles[i])}>${select&&i===0?button(cell,`data-preview-record="${e(row[1]??cell)}" data-record-cells="${e(JSON.stringify(row))}"${recordTones(c,row)} aria-label="${e(l.action+': '+cell)}"`):value(c,cell,i)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p data-search-empty ${n?'hidden':''}>${e(l.state_no_results)}</p>${pager?`<footer class="pp-table-footer">${pager}</footer>`:''}`;
}
// The toolbar is marked so collection states can keep it while the data regions hide.
function search(l,{hidden=false}={}){return `<div class="pp-toolbar" data-preview-toolbar${hidden?' hidden':''}><label>${e(l.search)}<span class="pp-search-field">${icon('search')}<input type="search" data-preview-search autocomplete="off"></span></label></div>`;}
function fields(c,l,indices=c.fields.map((_,i)=>i)){return `<div class="pp-fields">${indices.map(i=>`<label>${e(c.fields[i])}<input value="${e(c.rows[0]?.[i]??l.sample_value)}" autocomplete="off"></label>`).join('')}</div>`;}
function details(c,l,{tabs=false,sectioned=false,showTitle=true}={}){
  const roles=c.column_roles??[];
  const entry=i=>c.rows[0]?.[i]===undefined?e(l.sample_value):value(c,c.rows[0][i],i);
  const definition=`<dl class="pp-dl">${c.fields.map((field,i)=>`<dt>${e(field)}</dt><dd data-record-value="${i}"${c.rows[0]?.[i]===undefined?'':roleClass(roles[i])}>${entry(i)}</dd>`).join('')}</dl>`;
  // Details describe one record; the list of records is never repeated here.
  const panels=tabs?`<div class="pp-tabs" role="group" aria-label="${e(l.details)}">${c.tabs.map((tab,i)=>button(tab,`data-preview-tab="${i}" aria-pressed="${i===0}"`)).join('')}</div>${c.tabs.map((tab,i)=>`<section class="pp-stack" data-tab-panel="${i}" ${i?'hidden':''}><h4>${e(tab)}</h4>${i===0?definition:''}${notes(c.sections.filter((_,j)=>Math.min(j,c.tabs.length-1)===i))}</section>`).join('')}`:definition;
  return `<div class="pp-stack">${showTitle?`<h3 data-detail-title>${e(c.rows[0]?.[1]??c.title)}</h3>`:''}${panels}${sectioned?notes(c.sections):''}</div>`;
}
function hierarchyChoice(h,node,column){const checked=h.selected.some(s=>s.node_id===node.id&&s.column_id===column.id);return `<label class="pp-choice"><input type="checkbox" data-node-id="${e(node.id)}" data-column-id="${e(column.id)}" aria-label="${e(node.label+': '+column.label)}"${checked?' checked':''}>${e(column.label)}</label>`;}
function tree(c,l,select){
  const h=c.hierarchy;
  function branch(parent){return h.nodes.filter(n=>n.parent_id===parent).map(node=>{
    const children=h.nodes.some(n=>n.parent_id===node.id);
    return children?`<details open data-tree-node="${e(node.id)}"><summary>${e(node.label)}</summary><div class="pp-tree">${branch(node.id)}</div></details>`:`<div class="pp-tree-leaf" data-tree-node="${e(node.id)}"><span>${e(node.label)}</span>${select?`<div class="pp-tree-choices">${h.columns.map(col=>hierarchyChoice(h,node,col)).join('')}</div>`:''}</div>`;
  }).join('');}
  return `<section class="pp-card" aria-label="${e(c.title)}"><div class="pp-tree">${branch(null)}</div></section>`;
}
function matrix(c){const h=c.hierarchy,parents=new Set(h.nodes.map(n=>n.parent_id)),leaves=h.nodes.filter(n=>!parents.has(n.id));const byId=new Map(h.nodes.map(n=>[n.id,n]));
  function lineage(node){const parts=[];for(let current=byId.get(node.parent_id);current;current=byId.get(current.parent_id))parts.unshift(current.label);return parts.join(' / ');}
  return `<section class="pp-card"><div class="pp-scroll" tabindex="0" role="region" aria-label="${e(c.title)}"><table><thead><tr><th scope="col">${e(c.title)}</th>${h.columns.map(col=>`<th scope="col">${e(col.label)}</th>`).join('')}</tr></thead><tbody>${leaves.map(node=>`<tr><th scope="row">${e(node.label)}<br><small>${e(lineage(node))}</small></th>${h.columns.map(col=>`<td>${hierarchyChoice(h,node,col)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>`;
}
// One primary action per form; the optional cancel label adds an outline secondary beside it.
function actions(c,l){return `<footer class="pp-actions">${l.cancel?button(l.cancel,'data-preview-action'):''}${button(c.primary_action,'data-preview-action',true)}</footer>`;}
function form(c,l,variant){
  const grouped=c.sections.map((section,index)=>{const indices=c.fields.map((_,i)=>i).filter(i=>Math.floor(i*c.sections.length/c.fields.length)===index);return `<section class="pp-card pp-stack"><h3>${e(section.title)}</h3>${sectionBody(section)}${indices.length?fields(c,l,indices):''}</section>`;}).join('');
  return `<section class="pp-form ${variant}">${variant==='sections'?grouped:`<div class="pp-card">${fields(c,l)}</div>`}${variant==='line-items'?`<section class="pp-card pp-stack"><h3>${e(l.section)}</h3>${table(c,l)}</section>`:''}${actions(c,l)}</section>`;
}
// Next is the single primary until the last step; there the submit action takes it and Next hides.
function wizard(c,l,variant){const last=c.steps.length===1;return `<div class="pp-wizard ${variant}"><ol class="pp-steps">${c.steps.map((s,i)=>`<li>${button(`${i+1}. ${s}`,`data-preview-step="${i}" ${i===0?'aria-current="step"':''}`)}</li>`).join('')}</ol><div class="pp-form">${c.steps.map((s,i)=>`<section class="pp-card pp-stack" data-step-panel="${i}" ${i?'hidden':''}><h3>${e(s)}</h3>${i===0?fields(c,l)+notes(c.sections):details(c,l,{showTitle:false})}</section>`).join('')}<footer class="pp-actions">${button(l.back,'data-step-back disabled')}${button(l.next,last?'data-step-next disabled hidden':'data-step-next',!last)}${button(c.primary_action,'data-preview-action data-step-submit',last)}</footer></div></div>`;}
const helpers={button,metrics,sections,sectionBody,table,search,fields,icon,notes,value,roleClass};
function operational(p){const {content:c,labels:l,variant:v,pattern_id:id}=p;
  const expanded=renderExpandedOperational(p,helpers);
  if(expanded!==null)return expanded;
  if(id==='op-list')return `${v==='summary'?metrics(c):''}${search(l)}<section class="pp-card">${table(c,l,{footer:true})}</section>`;
  if(id==='op-tree')return tree(c,l,false);
  if(id==='op-split')return `${search(l)}<div class="pp-split"><section class="pp-card">${table(c,l,{select:true,footer:true})}</section><section class="pp-card">${details(c,l)}</section></div>`;
  if(id==='op-detail')return `${metrics(c)}<section class="pp-card">${details(c,l,{tabs:v==='tabs',sectioned:v==='overview'})}</section>`;
  if(id==='op-form')return form(c,l,v);
  if(id==='op-wizard')return wizard(c,l,v);
  if(id==='op-drawer')return `${search(l)}<div class="pp-drawer-wrap"><section class="pp-card">${table(c,l,{select:true,footer:true})}</section><aside class="pp-card pp-drawer" data-preview-drawer aria-label="${e(l.details)}"><header><h3>${e(l.details)}</h3>${button(l.close,'data-close-drawer')}</header>${details(c,l,{sectioned:v==='sections'})}</aside></div>`;
  if(id==='op-hierarchy')return v==='tree'?tree(c,l,true):matrix(c);
  throw new TypeError('Unsupported operational pattern');
}
// Declared navigation icons only; without navigation_icons the items carry no icon.
const navItem=(c,n,i)=>`${c.navigation_icons?icon(c.navigation_icons[i]):''}<span>${e(n)}</span>`;
function website(p){const {content:c,labels:l,variant:v,pattern_id:id}=p;
  const nav=`<header class="pp-web-nav"><strong class="pp-brand">${e(c.brand)}</strong><span class="pp-web-links">${c.navigation.map((n,i)=>`<span>${navItem(c,n,i)}</span>`).join('')}</span>${button(c.primary_action,'data-preview-action')}</header>`;
  const expanded=renderExpandedWebsite(p,helpers);
  if(expanded!==null)return nav+expanded;
  if(id==='web-editorial')return `${nav}<section class="pp-editorial ${v}"><p>${e(c.brand)}</p><h2>${e(c.title)}</h2><p>${e(c.subtitle)}</p><div class="pp-grid">${c.sections.map(s=>`<article class="pp-card pp-stack"><div class="pp-art" aria-hidden="true"></div><h3>${e(s.title)}</h3>${sectionBody(s)}${button(l.choose,'data-preview-action')}</article>`).join('')}</div></section>`;
  // The highlighted plan carries the only filled action; the others stay outline.
  const featured=Math.min(1,c.sections.length-1);
  if(id==='web-pricing')return `${nav}<section class="pp-pricing"><h2>${e(c.title)}</h2><p>${e(c.subtitle)}</p>${v==='cards'?`<div class="pp-grid">${c.sections.map((s,i)=>`<article class="pp-card${i===featured?' pp-featured':''}"><h3>${e(s.title)}</h3>${sectionBody(s)}<strong class="pp-price">${e(l.sample_price)}</strong><small>${e(l.sample_term)}</small>${button(c.primary_action,'data-preview-action',i===featured)}</article>`).join('')}</div>`:`<div class="pp-card">${table(c,l)}</div>`}</section>`;
  const visual=id==='web-service'?`<ol class="pp-step-list">${c.steps.map((s,i)=>`<li><small>${e(l.sample_step)} ${i+1}</small><h3>${e(s)}</h3></li>`).join('')}</ol>`:`${metrics(c,{flat:true})}${table(c,l)}`;
  return `${nav}<section class="pp-hero"><div><small>${e(c.brand)}</small><h2>${e(c.title)}</h2><p>${e(c.subtitle)}</p>${button(c.primary_action,'data-preview-action',true)}</div><div class="pp-hero-visual"><div class="pp-window-bar" aria-hidden="true"><i></i><i></i><i></i><span>${e(c.brand)}</span></div><div class="pp-window-body">${visual}</div></div></section><section class="pp-web-sections"><div class="pp-grid">${sections(c)}</div></section>`;
}
// Collection states keep the search toolbar (UX-CRAFT-10); only an unavailable role loses it.
// The toolbar markup is split out of the data body, which keeps the data-state order unchanged.
// Escaped content cannot contain markup, so the only match is the toolbar the renderer emitted.
function stateRegions(body,l,state){
  const region=html=>html?`<div data-preview-data ${state==='data'?'':'hidden'}>${html}</div>`:'';
  const toolbar=search(l),at=body.indexOf(toolbar);
  if(at<0)return region(body);
  if(body.indexOf(toolbar,at+1)>=0)throw new Error('A pattern body must render the search toolbar at most once');
  return region(body.slice(0,at))+search(l,{hidden:state==='permission-denied'})+region(body.slice(at+toolbar.length));
}
const STATE_ICONS={loading:'loading',empty:'empty','no-results':'no-results',error:'error','permission-denied':'permission-denied'};
// The page subtitle describes the loaded content, so it shows only where that stays true: with data,
// and with no search results (the collection is unchanged). Loading and error do not know it yet, empty
// contradicts it and an unavailable role must not read it.
const SUBTITLE_STATES=new Set(['data','no-results']);
// Forms and wizards keep their single primary action in their own footer.
const FOOTER_ACTION_PATTERNS=new Set(['op-form','op-wizard']);

export function renderPattern(preview){
  const errors=validatePatternPreview(preview);if(errors.length)throw new TypeError(errors.join('; '));
  const p=preview,c=p.content,l=p.labels,tokens={...DEFAULT_TOKENS,...loadTheme(p.theme_id).tokens,...p.tokens};
  const style=Object.entries(tokens).map(([k,v])=>`--pp-${k}:${k==='font'?fonts[v]:v}`).join(';');
  const controls=`<div class="pp-controls"><label>${e(l.viewport)}<select data-preview-viewport>${['desktop','tablet','mobile'].map(v=>`<option value="${v}" ${v===p.viewport?'selected':''}>${e(l[v])}</option>`).join('')}</select></label><label>${e(l.state)}<select data-preview-state>${['data','loading','empty','no-results','error','permission-denied'].map(s=>`<option value="${s}" ${s===p.state?'selected':''}>${e(l[s])}</option>`).join('')}</select></label><small>${e(l.sample)}</small></div>`;
  const statePanels=['loading','empty','no-results','error','permission-denied'].map(s=>`<section class="pp-state" data-state-panel="${s}" ${p.state===s?'':'hidden'} role="status"><span class="pp-state-symbol" aria-hidden="true">${icon(STATE_ICONS[s],24)}</span><h3>${e(l[s])}</h3><p>${e(l['state_'+s.replaceAll('-','_')])}</p>${s==='error'?button(l.retry,'data-preview-retry'):''}</section>`).join('');
  const isWeb=p.pattern_id.startsWith('web-');
  const heading=isWeb?'':`<header class="pp-heading"><div><h2>${e(c.title)}</h2><p data-preview-subtitle${SUBTITLE_STATES.has(p.state)?'':' hidden'}>${e(c.subtitle)}</p></div>${FOOTER_ACTION_PATTERNS.has(p.pattern_id)?'':button(c.primary_action,'data-preview-action',true)}</header>`;
  const content=`<div class="pp-main ${isWeb?'pp-web '+p.variant:''}">${heading}${stateRegions(isWeb?website(p):operational(p),l,p.state)}${statePanels}</div>`;
  const shell=p.shell?`<div class="pp-shell"><nav class="pp-nav" aria-label="${e(c.brand)}"><strong class="pp-brand">${e(c.brand)}</strong><ul>${c.navigation.map((n,i)=>`<li${i===(c.navigation_current??0)?' aria-current="page"':''}>${navItem(c,n,i)}</li>`).join('')}</ul></nav>${content}</div>`:content;
  return `<section class="pp" lang="${e(p.locale)}" style="${e(style)}" data-pattern-id="${e(p.pattern_id)}" data-variant="${e(p.variant)}" data-viewport="${p.viewport}" data-local-status="${e(l.status)}" aria-label="${e(c.title)}">${controls}<div class="pp-frame">${shell}</div><p class="pp-status" data-preview-status role="status" aria-live="polite"></p></section>`;
}

export function renderPatternDocument(preview){
  const fragment=renderPattern(preview),hash=createHash('sha256').update(PATTERN_SCRIPT).digest('base64');
  return `<!doctype html><html lang="${e(preview.locale)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-${hash}'; connect-src 'none'; img-src 'none'; base-uri 'none'; form-action 'none'"><title>${e(preview.content.title)}</title><style>${PATTERN_STYLES}</style></head><body class="pp-standalone"><main>${fragment}</main><script>${PATTERN_SCRIPT}</script></body></html>`;
}
