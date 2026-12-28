/** Explicit browser verification; requires an already installed Playwright and Chromium. */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { catalog, createPatternPreview, loadPattern, libraryRevision } from '../../_refs/design/visual-library/library.mjs';
import { renderPatternDocument } from '../../_refs/design/visual-library/render-pattern.mjs';
import { EXAMPLES, createExampleScreen } from '../../_refs/design/visual-library/compose-preview.mjs';
import { renderStaticVisualScreen } from '../../_refs/adlc/static-visual-composer.mjs';
import { renderLiveDocument } from '../../_refs/adlc/visual-companion/live-document.mjs';
import { collectCraftRecords, scoreCraft, scoreCraftEvidence, CRAFT_CAPTURE_VIEWPORTS } from '../../_refs/shared/visual-craft.mjs';
import { createHash } from 'node:crypto';
import { loadCatalogV2, loadThemeV2, BASE_STATES } from '../../_refs/design/visual-library/library.mjs';
import { catalogDesigns, designForScreen, designTheme, renderDesignDocument } from '../../_refs/design/visual-library/render-template.mjs';
import { exportTokens, resolveTheme, themeCraftScale } from '../../_refs/design/visual-library/tokens.mjs';
import { deriveTheme, importTokens } from '../../_refs/design/visual-library/brand-tokens.mjs';
import { recommendDesignOptions, toComparisonScreen } from '../../_refs/design/visual-library/advisor.mjs';
import { renderDesignGallery } from '../../_refs/design/visual-library/gallery.mjs';

// Text cut off by a clipping ancestor, an overflowing ellipsis or a line clamp inside `root`. Screen-reader-only
// boxes (at most 1px on an axis) and the chart data tables are hidden on purpose and skipped.
function clippedText(root){
  const frame=document.querySelector(root),found=[];
  if(!frame)return ['no '+root];
  const label=el=>`${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`;
  const clips=value=>value==='hidden'||value==='clip';
  for(const el of frame.querySelectorAll('*')){
    if(el.closest('svg,.pp-chart-data,[hidden]')||!el.getClientRects().length)continue;
    const style=getComputedStyle(el);
    if(style.display==='none'||style.visibility==='hidden')continue;
    const own=[...el.childNodes].filter(node=>node.nodeType===3&&node.textContent.trim());
    if(!own.length)continue;
    if(style.textOverflow==='ellipsis'&&el.scrollWidth>el.clientWidth+1){found.push(`${label(el)} ellipsis`);continue;}
    if(style.webkitLineClamp&&style.webkitLineClamp!=='none'&&el.scrollHeight>el.clientHeight+1){found.push(`${label(el)} line clamp`);continue;}
    const range=document.createRange();
    for(const node of own){
      range.selectNodeContents(node);
      const text=range.getBoundingClientRect();
      for(let a=el;a&&a!==frame.parentElement;a=a.parentElement){
        const s=getComputedStyle(a);
        if(!clips(s.overflowX)&&!clips(s.overflowY))continue;
        const box=a.getBoundingClientRect();
        if(box.width<=1||box.height<=1)break;
        const tolerance=(parseFloat(s.overflowClipMargin)||0)+1;
        if((clips(s.overflowX)&&(text.left<box.left-tolerance||text.right>box.right+tolerance))||(clips(s.overflowY)&&(text.top<box.top-tolerance||text.bottom>box.bottom+tolerance))){
          found.push(`${label(el)} clipped by ${label(a)} "${node.textContent.trim().slice(0,40)}"`);break;
        }
      }
    }
  }
  return found;
}

// A missing browser capability is reported as NOT RUN with a non-zero exit, never as a pass.
const notRun=reason=>new Error('NOT RUN: '+reason+'; missing browser is not a pass.');
const output=resolve(process.argv[2]??'');
if(!process.argv[2]||!process.env.SDCOREJS_PLAYWRIGHT_MODULE||!process.env.SDCOREJS_CHROMIUM_PATH)throw notRun('Provide output directory, SDCOREJS_PLAYWRIGHT_MODULE and SDCOREJS_CHROMIUM_PATH');
await mkdir(output,{recursive:true});
let chromium,browser;
try{({chromium}=await import(pathToFileURL(process.env.SDCOREJS_PLAYWRIGHT_MODULE).href));}catch(error){throw notRun('Playwright module unavailable ('+error.message+')');}
try{browser=await chromium.launch({executablePath:process.env.SDCOREJS_CHROMIUM_PATH,headless:true,args:['--no-sandbox']});}catch(error){throw notRun('Chromium did not launch ('+error.message.split('\n')[0]+')');}
const page=await browser.newPage({viewport:{width:1440,height:1000}});
const requests=[],errors=[];page.on('request',request=>{if(/^https?:/.test(request.url()))requests.push(request.url());});page.on('pageerror',error=>errors.push(error.message));
let assertions=0;
async function check(condition,message){assert.ok(condition,message);assertions++;}
async function open(name,html){const path=join(output,name+'.html');await writeFile(path,html);await page.goto('about:blank');await page.setContent(html);}
const craft={};
try{
  // AC-004/AC-005: measured craft thresholds on the default operational previews at 1280px.
  await page.setViewportSize({width:1280,height:1000});
  for(const id of ['op-list','op-dashboard','op-form','op-detail']){
    await open(id+'-craft-1280',renderPatternDocument(createPatternPreview({pattern_id:id})));
    const records=await page.evaluate(collectCraftRecords,{});
    const scored=scoreCraft(records),metric=name=>scored.metrics.find(item=>item.metric===name);
    craft[id]={scores:scored.scores,issues:scored.issues};
    for(const name of ['min_content_font_px','min_data_font_px','font_size_count','spacing_on_step_ratio','primary_actions_per_region'])
      await check(metric(name).met,`${id}: craft ${name} observed ${JSON.stringify(metric(name).observed)}, expected ${metric(name).expected}`);
    await check(records.some(record=>record.text_length>0&&record.font_size_px>=12),id+': craft probe measured text');
    if(id==='op-form')await check(records.filter(record=>record.primary_action).length===1,'op-form: exactly one primary action');
    if(id==='op-detail')await check(metric('nested_container_count').observed===0,'op-detail: no card inside a card');
  }
  // Interaction keeps declared badges, recounts results and keeps one primary action per region.
  const probeAfter=async name=>{
    const scored=scoreCraft(await page.evaluate(collectCraftRecords,{}));
    craft[name]={scores:scored.scores,issues:scored.issues};
    await check(scored.scores['hierarchy-action']===2,name+': hierarchy-action stays 2 after interaction, '+JSON.stringify(scored.issues));
  };
  const enabledPrimaries=()=>page.locator('[data-preview-data] .pp-primary').evaluateAll(nodes=>nodes.filter(node=>!node.disabled&&!node.hidden&&node.getClientRects().length>0).length);
  const statusBadge=scope=>page.locator(scope+' [data-record-value="3"]').evaluate(dd=>{const badge=dd.firstElementChild;return {children:dd.children.length,tone:badge&&badge.matches('.pp-badge')?badge.dataset.tone:null,dot:Boolean(badge&&badge.querySelector('.pp-badge-dot[aria-hidden=true]')),text:dd.textContent};});
  await open('op-split-interaction-1280',renderPatternDocument(createPatternPreview({pattern_id:'op-split'})));
  for(const [index,tone,text] of [[1,'warning','In review'],[2,'neutral','Pending'],[0,'info','Open']]){
    await page.locator('[data-preview-record]').nth(index).click();
    const badge=await statusBadge('.pp-split');
    await check(badge.children===1&&badge.tone===tone&&badge.dot&&badge.text===text,`op-split: selected record keeps its ${tone} badge, got ${JSON.stringify(badge)}`);
  }
  const results=()=>page.locator('.pp-results').textContent();
  await page.locator('[data-preview-search]').fill('Operations');
  await check(await results()==='Results: 1–2 / 6','op-split: search recounts results, got '+await results());
  await probeAfter('op-split-after-select-and-search');
  await page.locator('[data-preview-search]').fill('no matching sample');
  await check(await results()==='Results: 0 / 6','op-split: no match counts zero, got '+await results());
  await page.locator('[data-preview-search]').fill('');
  await check(await results()==='Results: 1–6 / 6','op-split: cleared search restores the count');
  await open('op-drawer-interaction-1280',renderPatternDocument(createPatternPreview({pattern_id:'op-drawer'})));
  await page.locator('[data-preview-record]').nth(1).click();
  const drawerBadge=await statusBadge('[data-preview-drawer]');
  await check(drawerBadge.tone==='warning'&&drawerBadge.dot&&drawerBadge.text==='In review','op-drawer: selected record keeps its badge, got '+JSON.stringify(drawerBadge));
  await probeAfter('op-drawer-after-select');
  await open('op-wizard-interaction-1280',renderPatternDocument(createPatternPreview({pattern_id:'op-wizard'})));
  const stepCount=await page.locator('[data-preview-step]').count();
  for(let index=0;index<stepCount;index++){
    const last=index===stepCount-1;
    await check(await enabledPrimaries()===1,`op-wizard step ${index+1}: exactly one enabled primary`);
    await check(await page.locator('[data-step-submit]').evaluate(button=>button.classList.contains('pp-primary'))===last,`op-wizard step ${index+1}: submit is primary only on the last step`);
    await check(await page.locator('[data-step-next]').isVisible()===!last,`op-wizard step ${index+1}: Next ${last?'hides':'shows'}`);
    if(!last)await page.locator('[data-step-next]').click();
  }
  await check(await page.evaluate(()=>document.activeElement.hasAttribute('data-step-submit')),'op-wizard: focus moves from the hidden Next to the submit action');
  await probeAfter('op-wizard-last-step');
  await page.locator('[data-step-back]').click();
  await check(await enabledPrimaries()===1&&await page.locator('[data-step-next]').evaluate(button=>button.classList.contains('pp-primary')&&!button.disabled),'op-wizard: stepping back restores Next as the single primary');
  // Long status labels wrap inside record details on narrow screens instead of overflowing.
  const long='Waiting for third-party vendor confirmation';
  const longContent={columns:['Reference','Subject','Team','Status'],column_roles:['id','text','text','status'],status_tones:{[long]:'warning',Open:'info'},
    rows:[['REQ-1','Account access','Operations',long],['REQ-2','Document review','Support',long],['REQ-3','Workspace setup','Operations','Open']]};
  const badgeFits=()=>page.evaluate(()=>{const dd=[...document.querySelectorAll('[data-record-value="3"]')].find(item=>item.getClientRects().length);const badge=dd&&dd.querySelector('.pp-badge');if(!badge)return null;const range=document.createRange();range.selectNodeContents(badge);const d=dd.getBoundingClientRect(),b=badge.getBoundingClientRect(),t=range.getBoundingClientRect();const first=[...range.getClientRects()].find(line=>line.width>6),dot=badge.querySelector('.pp-badge-dot').getBoundingClientRect();return {fits:Math.max(b.right,t.right)<=d.right+1&&Math.min(b.left,t.left)>=d.left-1,wraps:b.height>24,radius:getComputedStyle(badge).borderTopLeftRadius,dotOnFirstLine:Math.abs((dot.top+dot.height/2)-(first.top+first.height/2))<=1,dd:Math.round(d.right),badge:Math.round(b.right)};});
  for(const width of [390,420]){
    await page.setViewportSize({width,height:900});
    await open('op-detail-long-status-'+width,renderPatternDocument(createPatternPreview({pattern_id:'op-detail',viewport:'mobile',content:longContent})));
    const detail=await badgeFits();
    await check(detail&&detail.fits&&detail.wraps&&detail.radius==='12px'&&detail.dotOnFirstLine,`op-detail at ${width}: long status badge wraps inside its value ${JSON.stringify(detail)}`);
    await open('op-split-long-status-'+width,renderPatternDocument(createPatternPreview({pattern_id:'op-split',viewport:'mobile',content:longContent})));
    await page.locator('[data-preview-record]').nth(1).click();
    const split=await badgeFits();
    await check(split&&split.fits&&split.wraps&&split.radius==='12px'&&split.dotOnFirstLine,`op-split at ${width}: selected long status badge wraps inside its value ${JSON.stringify(split)}`);
    await check(await page.locator('td .pp-badge').first().evaluate(badge=>getComputedStyle(badge).whiteSpace==='nowrap'),`op-split at ${width}: table badges stay on one line in the scrolling table`);
  }
  // New layout CSS uses logical properties, so a right-to-left host mirrors it.
  await page.setViewportSize({width:1280,height:1000});
  const sides=()=>page.evaluate(()=>{const box=selector=>document.querySelector(selector).getBoundingClientRect();const icon=box('.pp-search-field .pp-icon'),input=box('.pp-search-field input');const footer=box('.pp-table-footer'),pager=box('.pp-pager');return {pagerAtLeftEnd:Math.abs(pager.left-footer.left)<24,pagerAtRightEnd:Math.abs(pager.right-footer.right)<24,pagerAfterResults:pager.left>box('.pp-results').left,iconAtStart:icon.left+icon.width/2<input.left+input.width/2,pad:[getComputedStyle(document.querySelector('.pp-search-field input')).paddingLeft,getComputedStyle(document.querySelector('.pp-search-field input')).paddingRight]};});
  const list=renderPatternDocument(createPatternPreview({pattern_id:'op-list'}));
  await open('op-list-ltr',list);
  const ltr=await sides();
  await check(ltr.pagerAfterResults&&ltr.pagerAtRightEnd&&!ltr.pagerAtLeftEnd&&ltr.iconAtStart&&ltr.pad.join()==='36px,12px','LTR: pager after the count and search icon at the start '+JSON.stringify(ltr));
  await open('op-list-rtl',list.replace('<html ','<html dir="rtl" '));
  const rtl=await sides();
  await check(!rtl.pagerAfterResults&&rtl.pagerAtLeftEnd&&!rtl.pagerAtRightEnd&&!rtl.iconAtStart&&rtl.pad.join()==='12px,36px','RTL: pager and search icon mirror to the opposite end '+JSON.stringify(rtl));
  // Collection states keep the search toolbar above the state panel (UX-CRAFT-10); the data order is unchanged.
  await open('op-list-summary-states',renderPatternDocument(createPatternPreview({pattern_id:'op-list',variant:'summary'})));
  const top=selector=>page.locator(selector).first().evaluate(node=>node.getBoundingClientRect().top);
  await check(await top('.pp-metrics')<await top('[data-preview-toolbar]')&&await top('[data-preview-toolbar]')<await top('.pp-scroll'),'op-list summary: metrics, search, then table');
  for(const state of ['empty','no-results','loading','error']){
    await page.selectOption('[data-preview-state]',state);
    await check(await page.locator('[data-preview-toolbar]').isVisible()&&await top('[data-preview-toolbar]')<await top(`[data-state-panel="${state}"]`),`op-list ${state}: search toolbar stays above the state panel`);
  }
  await page.locator('[data-preview-search]').fill('Operations');
  await page.locator('[data-preview-retry]').click();
  await check(await results()==='Results: 1–2 / 6'&&await page.locator('[data-search-row]:visible').count()===2,'op-list: a search typed in another state filters and recounts the restored data, got '+await results());
  await check(await page.locator('[data-preview-subtitle]').isVisible(),'op-list: retry restores the data subtitle');
  await page.selectOption('[data-preview-state]','permission-denied');
  await check(!await page.locator('[data-preview-toolbar]').isVisible()&&await page.locator('[data-state-panel="permission-denied"]').isVisible(),'op-list permission-denied: no search toolbar for an unavailable role');
  await page.setViewportSize({width:1440,height:1000});
  for(const entry of catalog.patterns){
    const pattern=loadPattern(entry.id);
    for(const variant of pattern.variants){
      await open(entry.id+'-'+variant.id,renderPatternDocument(createPatternPreview({pattern_id:entry.id,variant:variant.id})));
      await check(await page.locator('[data-pattern-id]').count()===1,'Rendered pattern');
      for(const viewport of ['desktop','tablet','mobile']){
        await page.selectOption('[data-preview-viewport]',viewport);
        await check(await page.locator('[data-pattern-id]').getAttribute('data-viewport')===viewport,'Viewport changes');
        await check(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'No document overflow');
      }
      const hasToolbar=await page.locator('[data-preview-toolbar]').count()>0,hasSubtitle=await page.locator('[data-preview-subtitle]').count()>0;
      await check(hasSubtitle===entry.id.startsWith('op-'),entry.id+': operational headings mark their subtitle');
      for(const state of pattern.states){
        await page.selectOption('[data-preview-state]',state);
        // A summary list has a data region on each side of its toolbar; every one follows the state.
        const regions=await page.locator('[data-preview-data]').evaluateAll(nodes=>nodes.map(node=>node.getClientRects().length>0));
        await check(regions.length>0&&regions.every(shown=>shown===(state==='data')),`${entry.id}/${variant.id} data regions in state ${state}: ${regions}`);
        if(state!=='data')await check(await page.locator(`[data-state-panel="${state}"]`).isVisible(),entry.id+' state '+state);
        if(hasToolbar)await check(await page.locator('[data-preview-toolbar]').isVisible()===(state!=='permission-denied'),`${entry.id}/${variant.id}: search toolbar ${state==='permission-denied'?'hidden':'kept'} in state ${state}`);
        // The subtitle describes the loaded content: only data and no-results keep it true.
        if(hasSubtitle)await check(await page.locator('[data-preview-subtitle]').isVisible()===['data','no-results'].includes(state),`${entry.id}/${variant.id}: subtitle visibility in state ${state}`);
      }
    }
  }
  for(const id of EXAMPLES){await open(id,renderStaticVisualScreen(createExampleScreen(id)));await check(await page.locator('[data-pattern-id]').count()===2,'Two real previews');}
  await open('queue-context',renderStaticVisualScreen(createExampleScreen('queue-context')));
  await check(!await page.locator('[data-copy-output]').isVisible(),'Response stays hidden until Copy');
  const first=page.locator('[data-pattern-id]').first();
  await first.locator('[data-close-drawer]').click();
  await check(!await first.locator('[data-preview-drawer]').isVisible(),'Drawer closes');
  await first.locator('[data-preview-record]').nth(1).click();
  await check(await first.locator('[data-detail-title]').textContent()==='Document review','Drawer updates selected record');
  await page.keyboard.press('Escape');
  await first.locator('[data-preview-search]').fill('REQ-105');
  await check(await first.locator('[data-search-row]:visible').count()===1,'Search filters rows');
  await page.keyboard.type('1');
  await check(await page.locator('[data-option-id][aria-checked=true]').count()===0,'Typing cannot select a design');
  await page.locator('[data-option-id]').nth(1).click();await page.locator('[data-copy]').click();
  await check(await page.locator('[data-copy-output]').isVisible(),'Copied response is available to select');
  const copied=JSON.parse(await page.locator('[data-copy-output]').inputValue());
  await check(copied.selected_option_ids[0]==='direction-2'&&copied.screen_digest.startsWith('sha256:'),'Copied choice includes digest');
  await open('queue-context',renderStaticVisualScreen(createExampleScreen('queue-context')));
  await page.screenshot({path:join(output,'queue-context.png'),fullPage:true});
  await open('form-flow',renderStaticVisualScreen(createExampleScreen('form-flow')));
  for (const variant of ['horizontal', 'vertical']) {
    const preview = createPatternPreview({ pattern_id: 'op-wizard', variant });
    await open('wizard-' + variant, renderPatternDocument(preview));
    const wizard = page.locator('[data-pattern-id="op-wizard"]');
    const subject = wizard.locator('[data-step-panel="0"] input').nth(1);
    for (const value of ['Fixture account 591', '<New & updated>', '']) {
      await subject.fill(value);
      await wizard.locator('[data-step-next]').click();
      const summary = wizard.locator('[data-step-panel="1"]');
      await check(await summary.isVisible(), 'Wizard advances');
      await check(await summary.locator('dd').nth(1).textContent() === value, 'Review reflects the edit');
      await wizard.locator('[data-preview-step]').last().click();
      await check(await wizard.locator('[data-step-panel]:visible dd').nth(1).textContent() === value, 'Confirm reflects the edit');
      await wizard.locator('[data-preview-step]').first().click();
      await check(await subject.inputValue() === value, 'Back preserves the draft');
    }
  }
  await open('record-groups',renderStaticVisualScreen(createExampleScreen('record-groups')));
  const tabbed=page.locator('[data-variant="tabs"]');await tabbed.locator('[data-preview-tab="1"]').click();
  await check(await tabbed.locator('[data-tab-panel="1"]').isVisible(),'Tabs switch');
  await open('settings-sidebar',renderPatternDocument(createPatternPreview({pattern_id:'op-settings',variant:'sidebar'})));
  await page.locator('[data-preview-tab="2"]').click();
  await check(await page.locator('[data-tab-panel="2"]').isVisible(),'Preference section switches');
  await page.locator('[data-tab-panel="2"] input').fill('Local preference');
  await page.locator('[data-preview-tab="0"]').click();
  await page.locator('[data-preview-tab="2"]').click();
  await check(await page.locator('[data-tab-panel="2"] input').inputValue()==='Local preference','Switching sections preserves the local edit');
  await open('file-grid-search',renderPatternDocument(createPatternPreview({pattern_id:'op-files',variant:'grid'})));
  await page.locator('[data-preview-search]').fill('Decision log');
  await check(await page.locator('[data-search-row]:visible').count()===1,'File cards filter by visible content');
  await page.locator('[data-preview-search]').fill('no matching sample');
  await check(await page.locator('[data-search-empty]').isVisible(),'File search shows its empty result');
  await open('faq-keyboard',renderPatternDocument(createPatternPreview({pattern_id:'web-faq'})));
  await page.locator('.pp-faq-list summary').first().focus();
  await page.keyboard.press('Enter');
  await check(await page.locator('.pp-faq-list details').first().getAttribute('open')!==null,'FAQ expands with the keyboard');
  await page.keyboard.press('Enter');
  await check(await page.locator('.pp-faq-list details').first().getAttribute('open')===null,'FAQ collapses with the keyboard');
  for(const id of ['op-dashboard','op-board','op-settings','op-files','op-messages','op-review','web-docs','web-catalog','web-contact','web-faq']){
    await open(id+'-inspection',renderPatternDocument(createPatternPreview({pattern_id:id})));
    await page.screenshot({path:join(output,id+'.png'),fullPage:true});
  }
  await open('live-fragment',renderLiveDocument(createExampleScreen('queue-context'),{sessionId:'browser-probe',screenRevision:1}));
  // No live session is started here. The fixed pattern helper still runs on the waiting socket.
  await page.locator('[data-preview-viewport]').first().selectOption('mobile');
  await check(await page.locator('[data-pattern-id]').first().getAttribute('data-viewport')==='mobile','Live document shares preview interactions');
  for(const theme of [{id:'project'},...catalog.themes]){
    await open(theme.id,renderPatternDocument(createPatternPreview({pattern_id:'web-product',theme_id:theme.id})));
    await check(await page.locator('.pp-hero').isVisible(),'Theme renders');
    await page.locator('.pp-primary').first().hover();
    const contrast=await page.locator('.pp-primary').first().evaluate(button=>{
      const style=getComputedStyle(button);
      const lum=color=>{const a=color.match(/[\d.]+/g).slice(0,3).map(Number).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return a[0]*.2126+a[1]*.7152+a[2]*.0722;};
      const x=lum(style.color),y=lum(style.backgroundColor);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
    });
    await check(contrast>=4.5,theme.id+': actual primary hover contrast');
  }
  await page.screenshot({path:join(output,'product-midnight.png'),fullPage:true});
  for(const width of [375,768,1440])for(const entry of catalog.patterns){
    await page.setViewportSize({width,height:1000});
    await open(entry.id+'-'+width,renderPatternDocument(createPatternPreview({pattern_id:entry.id})));
    const clipped=await page.evaluate(()=>{
      const outer=document.querySelector('.pp').getBoundingClientRect();
      return [...document.querySelectorAll('.pp-main,.pp-hero-visual,.pp-metrics,.pp-card')].filter(el=>{
        if(el.closest('.pp-scroll'))return false;
        const r=el.getBoundingClientRect();return r.width>0&&(r.right>outer.right+1||r.left<outer.left-1);
      }).map(el=>el.className);
    });
    await check(clipped.length===0,entry.id+' at '+width+': internally clipped '+clipped.join(','));
    const scrolls=await page.locator('.pp-scroll').evaluateAll(nodes=>nodes.map(el=>({scroll:el.scrollWidth,client:el.clientWidth,mode:getComputedStyle(el).overflowX})));
    await check(scrolls.every(s=>s.scroll<=s.client||['auto','scroll'].includes(s.mode)),'Wide content remains reachable by scrolling');
  }
  await page.setViewportSize({width:390,height:844});
  await open('mobile-queue',renderPatternDocument(createPatternPreview({pattern_id:'op-split',viewport:'mobile'})));
  await check(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'Mobile page has no overflow');
  await page.screenshot({path:join(output,'mobile-queue.png'),fullPage:true});
  for(const width of [390,768,1440])for(const entry of catalog.patterns){
    await page.setViewportSize({width,height:1000});
    await open(entry.id+'-text-size-'+width,renderPatternDocument(createPatternPreview({pattern_id:entry.id})));
    const textSizes=()=>page.locator('.pp h2,.pp td,.pp label').evaluateAll(nodes=>nodes.map(el=>parseFloat(getComputedStyle(el).fontSize)));
    const normal=await textSizes();
    await page.evaluate(()=>document.documentElement.style.fontSize='200%');
    const enlarged=await textSizes();
    await check(normal.length>0&&normal.every((size,i)=>enlarged[i]>=size*1.9),entry.id+': text follows 200% font preference');
    await check(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),entry.id+': 200% font preference has no page overflow');
    const unreachable=await page.locator('.pp-scroll').evaluateAll(nodes=>nodes.some(el=>el.scrollWidth>el.clientWidth&&!['auto','scroll'].includes(getComputedStyle(el).overflowX)));
    await check(!unreachable,entry.id+': enlarged table content remains scrollable');
    const overlap=await page.evaluate(()=>{
      const nav=document.querySelector('.pp-nav');
      if(nav&&nav.clientWidth&&nav.scrollWidth>nav.clientWidth+1)return 'sidebar';
      for(const label of document.querySelectorAll('.pp-dl dt')){
        if(!label.getBoundingClientRect().width)continue;
        const range=document.createRange();range.selectNodeContents(label);
        if(range.getBoundingClientRect().right>label.nextElementSibling.getBoundingClientRect().left-1)return 'record label';
      }
      return null;
    });
    await check(!overlap,entry.id+' at '+width+': enlarged '+overlap+' must not overlap adjacent content');
    if(entry.id==='op-split'){
      const readable=await page.locator('.pp-split').evaluate(layout=>[...layout.children].every(card=>card.getBoundingClientRect().width>=Math.min(360,layout.clientWidth)-1));
      await check(readable,'Enlarged list/detail retain readable widths or stack at '+width);
    }
  }
  for(const id of ['op-dashboard','op-board','op-settings','op-files','op-messages','op-review'])for(const variant of loadPattern(id).variants){
    await page.setViewportSize({width:375,height:1000});
    await open(id+'-'+variant.id+'-enlarged-action',renderPatternDocument(createPatternPreview({pattern_id:id,variant:variant.id,content:{primary_action:'Review the supplied content'}})));
    await page.evaluate(()=>document.documentElement.style.fontSize='200%');
    const visible=await page.locator('.pp-heading>button').evaluate(button=>{
      const action=button.getBoundingClientRect(),heading=button.parentElement.getBoundingClientRect();
      return action.left>=heading.left-1&&action.right<=heading.right+1;
    });
    await check(visible,id+'/'+variant.id+': enlarged action stays inside the heading, not clipped by the frame');
  }
  // TASK-013: every catalog design at 1440/768/390 in every declared base state (AC-014), measured craft on
  // the data state (AC-015, expressive landing themes included) and the gallery theme comparison (AC-004, AC-013).
  const v2=loadCatalogV2();
  const designCraft={};
  const expressiveThemes=v2.themes.map(t=>t.id).filter(id=>Object.values(resolveTheme(loadThemeV2(id,{catalog:v2})).expressiveness??{}).some(Boolean));
  const craftRun=async(key,profile,theme,design,name,width)=>{
    const png=await page.screenshot({path:join(output,`design-${key.replace('/','--')}-${width}.png`),fullPage:true});
    const records=await page.evaluate(collectCraftRecords,{region:'.pp-frame'});
    const scored=scoreCraftEvidence({records,profile,scale:themeCraftScale(theme),expressiveness:resolveTheme(theme,{mode:design.mode}).expressiveness,provenance:{capture_sha256:createHash('sha256').update(png).digest('hex'),viewport:name}});
    designCraft[`${key}@${width}`]=scored.scores;
    await check(scored.status==='verified',`${key} at ${width}: craft evidence verified`);
    const low=Object.entries(scored.scores).filter(([,value])=>typeof value==='number'&&value!==2);
    await check(low.length===0,`${key} at ${width}: every measured dimension scores 2, got ${JSON.stringify(low)} ${JSON.stringify(scored.issues.slice(0,3))}`);
  };
  // AC-010: a landing page shows its primary CTA inside the first viewport on desktop and phone, and repeats it later.
  const foldCheck=async(key)=>{
    for(const [width,height] of [[1440,900],[390,844]]){
      await page.setViewportSize({width,height});
      const fold=await page.evaluate(()=>{const ctas=[...document.querySelectorAll('[data-cta="primary"]')].filter(el=>el.getClientRects().length);return {count:ctas.length,bottom:ctas[0]?ctas[0].getBoundingClientRect().bottom:Infinity,height:innerHeight};});
      await check(fold.count>=2&&fold.bottom<=fold.height,`${key} at ${width}x${height}: primary CTA in the first viewport and repeated, got ${JSON.stringify(fold)}`);
    }
  };
  for(const {template,variant,screen} of catalogDesigns({catalog:v2})){
    const key=`${template.id}/${variant.id}`;
    for(const base of template.states.filter(state=>BASE_STATES.includes(state))){
      const design=designForScreen(screen,{catalog:v2,state:{base,modifiers:[]}});
      const theme=designTheme(design,{catalog:v2});
      const html=renderDesignDocument(design,{catalog:v2});
      if(base==='data')await writeFile(join(output,`design-${key.replace('/','--')}.html`),html);
      await page.goto('about:blank');await page.setContent(html);
      for(const [name,width] of Object.entries(CRAFT_CAPTURE_VIEWPORTS)){
        await page.setViewportSize({width,height:1000});
        await check(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),`${key} ${base} at ${width}: no horizontal overflow`);
        const clipped=await page.evaluate(clippedText,'.pp-frame');
        await check(clipped.length===0,`${key} ${base} at ${width}: no clipped text: ${clipped.slice(0,3).join(' | ')}`);
        if(base==='data')await craftRun(key,template.profile,theme,design,name,width);
      }
      if(base==='data'&&template.profile==='web')await foldCheck(key);
    }
    if(template.profile==='web')for(const theme_id of expressiveThemes){
      const design=designForScreen(screen,{catalog:v2,theme_id});
      await page.goto('about:blank');await page.setContent(renderDesignDocument(design,{catalog:v2}));
      for(const [name,width] of Object.entries(CRAFT_CAPTURE_VIEWPORTS)){
        await page.setViewportSize({width,height:1000});
        await check(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),`${key} ${theme_id} at ${width}: no horizontal overflow`);
        await craftRun(`${key}-${theme_id}`,'web',designTheme(design,{catalog:v2}),design,name,width);
      }
      await foldCheck(`${key} ${theme_id}`);
    }
  }
  await check(expressiveThemes.length>0,'at least one expressive theme exercises the landing profile');
  // Gallery: filters, theme swap on the same layout and data, comparison rows.
  const designs=catalogDesigns({catalog:v2});
  for(const width of [1440,768,390]){
    await page.setViewportSize({width,height:1000});
    await open('design-gallery-'+width,renderDesignGallery({catalog:v2}));
    await check(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),`gallery at ${width}: no horizontal overflow`);
    const visible=()=>page.locator('[data-gallery-card]:visible').count();
    await check(await visible()===designs.length,`gallery at ${width}: every design listed`);
    await page.selectOption('[data-filter=profile]','dashboard');
    await check(await visible()===designs.filter(d=>d.template.profile==='dashboard').length,`gallery at ${width}: profile filter`);
    await page.selectOption('[data-filter=profile]','');
    await page.selectOption('[data-filter=domain]','hrm');
    await check(await visible()===designs.filter(d=>d.template.domains.includes('hrm')).length,`gallery at ${width}: domain filter`);
    await page.selectOption('[data-filter=domain]','');
    await page.selectOption('[data-filter=state]','no-results');
    await check(await visible()===designs.filter(d=>d.template.states.includes('no-results')).length,`gallery at ${width}: state filter`);
    await page.selectOption('[data-filter=state]','');
    await page.selectOption('[data-filter=job]',designs[designs.length-1].template.jobs[0]);
    await check(await visible()===designs.filter(d=>d.template.jobs.includes(designs[designs.length-1].template.jobs[0])).length,`gallery at ${width}: job filter`);
    await page.selectOption('[data-filter=job]','');
    await page.fill('[data-filter=text]','kanban');
    await check(await visible()===designs.filter(d=>d.template.id.includes('kanban')).length,`gallery at ${width}: text filter`);
    await page.locator('[data-gallery-card]:visible summary').first().click();
    const frame=page.locator('[data-gallery-card]:visible .pp-frame').first();
    const before=await frame.evaluate(f=>({text:f.textContent,accent:getComputedStyle(f).getPropertyValue('--pp-accent'),bg:getComputedStyle(f).backgroundColor}));
    await page.selectOption('[data-filter=theme]','dark');
    const after=await frame.evaluate(f=>({text:f.textContent,accent:getComputedStyle(f).getPropertyValue('--pp-accent'),bg:getComputedStyle(f).backgroundColor,mode:f.dataset.mode}));
    await check(after.text===before.text&&after.mode==='dark'&&(after.accent!==before.accent||after.bg!==before.bg),`gallery at ${width}: theme swap keeps text and changes computed style`);
    await page.screenshot({path:join(output,`design-gallery-${width}-kanban-dark.png`)});
    await page.fill('[data-filter=text]','no such layout');
    await check(await page.locator('[data-gallery-empty]').isVisible(),`gallery at ${width}: empty result message`);
    const rows=await page.locator('[data-compare-profile]').evaluateAll(sections=>sections.map(section=>{
      const frames=[...section.querySelectorAll('[data-compare-theme] .pp-frame')];
      return {texts:new Set(frames.map(f=>f.textContent)).size,styles:new Set(frames.map(f=>getComputedStyle(f).getPropertyValue('--pp-accent')+getComputedStyle(f).backgroundColor)).size,count:frames.length};
    }));
    await check(rows.length===3&&rows.every(row=>row.count===3&&row.texts===1&&row.styles===3),`gallery at ${width}: comparison rows share text and differ in style, got ${JSON.stringify(rows)}`);
  }
  // Exercise actual control transitions against the server-rendered starting state.
  // A fresh document prevents the previous page's CSP from blocking another script hash.
  const mount = async html => { await page.goto('about:blank'); await page.setContent(html); };
  const sample = (id, variant) => designs.find(d => d.template.id === id && d.variant.id === variant).design;
  const documentFor = design => renderDesignDocument(design, { catalog: v2 });
  const persistent = '[data-region=header], [data-region=filters], [data-region=toolbar]';
  const observe = root => [...root.querySelectorAll('[data-region=header], [data-region=filters], [data-region=toolbar]')]
    .map(el => el.innerHTML);
  const comparison = toComparisonScreen(recommendDesignOptions({
    profile: 'ops', jobs: ['approve-requests'], domain: 'erp',
  }, { catalog: v2 }));
  const comparisons = {
    static: renderStaticVisualScreen(comparison),
    live: renderLiveDocument(comparison, { sessionId: 'probe', screenRevision: 1 }),
  };
  const widths = [1440, 1024, 768, 390, 320];
  const captures = [];
  const evidence = async (name, width, locator) => {
    const path = join(output, `repair-${name}-${width}.jpg`);
    if (locator) await locator.screenshot({ path, quality: 82 });
    else await page.screenshot({ path, quality: 82 });
    const content = locator ?? page.locator('.pp-content').first();
    captures.push({ name, width, content_width_css_px: Math.round((await content.boundingBox()).width) });
  };
  const uniqueIds = () => {
    const ids = [...document.querySelectorAll('[id]')].map(el => el.id);
    return ids.length === new Set(ids).size;
  };
  for (const [id, variant, target] of [
    ['op-approval-inbox', 'focused', 'empty'], ['op-record', 'overview', 'error'],
  ]) {
    const design = sample(id, variant);
    const initial = documentFor(design);
    const expected = new Map();
    for (const base of ['data', target, 'permission-denied', 'loading']) {
      await mount(documentFor({ ...design, state: { base, modifiers: [] } }));
      expected.set(base, await page.locator('.pp-frame').evaluate(observe));
    }
    await mount(initial);
    for (const state of [target, 'permission-denied', 'loading', 'data']) {
      await page.selectOption('[data-set=state]', state);
      assert.deepEqual(await page.locator('.pp-frame').evaluate(observe), expected.get(state));
      await check(await page.evaluate(uniqueIds), `${id} ${state} has unique live IDs`);
      if (state === target || id === 'op-approval-inbox') for (const width of widths) {
        await page.setViewportSize({ width, height: 1000 });
        await evidence(`${id}-${state}`, width);
      }
    }
  }
  const galleryCatalog = structuredClone(v2);
  galleryCatalog.labels.ops.filter_search = 'Show disabled accounts';
  await mount(renderDesignGallery({ catalog: galleryCatalog }));
  const card = page.locator('[data-gallery-card][data-template=op-approval-inbox][data-variant=split]');
  await card.locator('summary').first().click();
  const search = card.locator('[data-region=filters] input').first();
  await check(await search.getAttribute('placeholder') === 'Show disabled accounts', 'gallery uses the edited label');
  await search.fill('Show disabled accounts');
  await page.selectOption('[data-filter=state]', 'loading');
  const controls = card.locator(persistent).locator('button,input,select,textarea');
  await check(await controls.evaluateAll(items => items.length > 1 && items.every(x => x.disabled)), 'gallery loading disables actions and filters');
  for (const width of widths) {
    await page.setViewportSize({ width, height: 1000 });
    await evidence('gallery-loading', width, card.locator('.pp-frame'));
  }
  await page.selectOption('[data-filter=state]', '');
  await check(await search.isEnabled() && await search.inputValue() === 'Show disabled accounts', 'gallery restores the original filter');
  for (const [kind, html] of Object.entries(comparisons)) {
    await mount(html);
    if (kind === 'static') await page.locator('details.vc-fallback > summary').click();
    await check(await page.getByRole('main').count() === 1, kind + ' comparison has one main landmark');
    await check(await page.locator('.vc-preview [role=region].pp-content[aria-label]').count() === comparison.options.length, 'each comparison has a named content region');
    for (const width of widths) {
      await page.setViewportSize({ width, height: 1000 });
      const pre = page.locator('main pre').first();
      await check(await pre.isVisible() && await pre.evaluate(el => el.scrollWidth <= el.clientWidth + 1 &&
        document.documentElement.scrollWidth <= innerWidth), `${kind} Markdown fits at ${width}`);
      await evidence(kind + '-markdown', width, pre);
    }
  }
  const sales = structuredClone(sample('dash-sales', 'standard'));
  sales.content.regions.kpis.kpis[1].labels = { points: '<b>pts</b>' };
  await mount(documentFor(sales));
  await check(await page.locator('.pp-chart-delta b').count() === 0 &&
    (await page.locator('.pp-chart-delta').allTextContents()).some(t => t.includes('<b>pts</b>')), 'KPI labels are text');
  await mount(documentFor({ ...sales, state: { base: 'loading', modifiers: [] } }));
  const stale = page.locator('[data-set=modifiers][value=stale]');
  await check(await stale.isDisabled(), 'loading retains the inactive stale control');
  await page.selectOption('[data-set=state]', 'data');
  await stale.check();
  await check(await page.locator('[data-when-modifier=stale]:visible').count() > 0, 'returning to data exposes the stale indicator');
  for (const width of widths) {
    await page.setViewportSize({ width, height: 1000 });
    await evidence('dashboard-stale', width);
  }
  await stale.uncheck();
  const grouped = page.locator('[data-chart-type=grouped-bar]').first();
  for (const forcedColors of ['none', 'active']) {
    await page.emulateMedia({ forcedColors });
    for (const width of widths) {
      await page.setViewportSize({ width, height: 1000 });
      await check(await grouped.evaluate(el => {
        const fill = node => getComputedStyle(node).fill;
        const keys = [...el.querySelectorAll('.pp-chart-key rect')].map(fill);
        const bars = [...el.querySelectorAll('[data-mark=bar][data-series]')];
        return bars.length > 0 && keys.length > 1 && keys.slice(1).every(key => key.startsWith('url(')) &&
          bars.every(bar => fill(bar) === keys[Number(bar.dataset.series) - 1]);
      }), `grouped bar textures match the legend at ${width} in forced-colors ${forcedColors}`);
      await evidence('grouped-' + forcedColors, width, grouped);
      if (forcedColors === 'none') await evidence('kpi', width, page.locator('[data-region=kpis]'));
    }
  }
  await page.emulateMedia({ forcedColors: 'none' });
  const brand = { ...sample('web-page-lead-gen', 'form-first'), theme: { inline: deriveTheme({ primary: '#daa66b' }).theme } };
  await mount(documentFor(brand));
  for (const width of widths) {
    await page.setViewportSize({ width, height: 1000 });
    await evidence('brand', width);
  }
  for (const [id, variant] of [['op-work-queue', 'table'], ['op-work-queue', 'split'], ['op-permissions', 'matrix'], ['op-record-form', 'compact']]) {
    await mount(documentFor(sample(id, variant)));
    await page.check('[data-set=modifiers][value=saving]');
    const saving = page.locator('[data-when-modifier=saving]:visible').first();
    await check(await saving.isVisible(), id + '/' + variant + ' draws saving');
    for (const width of widths) {
      await page.setViewportSize({ width, height: 1000 });
      await saving.scrollIntoViewIfNeeded();
      await evidence('saving-' + variant, width);
    }
  }
  // Data-only regions are revealed without re-rendering. Exercise every non-data entry point.
  const captureWidths = async (name, target) => {
    for (const width of widths) {
      await page.setViewportSize({ width, height: 1000 });
      await evidence('r2-' + name, width, target);
    }
  };
  for (const [id, variant, label, name] of [
    ['op-notifications', 'feed', 'Archive', 'archive'],
    ['op-approval-inbox', 'split', 'Reject selected', 'reject'],
    ['op-permissions', 'matrix', 'Discard', 'discard'],
  ]) {
    const design = sample(id, variant);
    const content = () => page.locator('[data-data-region]').evaluateAll(nodes => nodes.map(el => el.innerHTML));
    await mount(documentFor(design));
    const expected = await content();
    for (const base of v2.templates.find(t => t.id === id).states.filter(s => s !== 'data' && BASE_STATES.includes(s))) {
      await mount(documentFor({ ...design, state: { base, modifiers: [] } }));
      await page.selectOption('[data-set=state]', 'data');
      assert.deepEqual(await content(), expected, id + ' from ' + base);
      if (id !== 'op-permissions') await page.check('[data-set=modifiers][value=bulk-select]');
      const trigger = page.locator('[data-destructive]:visible').filter({ hasText: label });
      await check(await trigger.isEnabled() && await trigger.isVisible(), label + ' active from ' + base);
      const description = await trigger.getAttribute('aria-describedby');
      await check(Boolean(description), label + ' has a consequence');
      if (name !== 'archive') await trigger.click();
      const note = page.locator('#' + description);
      await check(await note.isVisible() && !!(await note.innerText()).trim(), label + ' description visible');
      if (base === 'loading') await captureWidths(name, trigger.locator('..'));
    }
  }
  const edited = structuredClone(sample('op-work-queue', 'table'));
  edited.labels.filter_search = edited.content.regions.filters.search.value = 'Show disabled accounts';
  const queue = edited.content.regions.queue;
  delete queue.table.row_actions;
  delete queue.table.selectable;
  queue.actions = [{ label: 'Export' }];
  await mount(documentFor({ ...edited, state: { base: 'loading', modifiers: [] } }));
  const filter = page.locator('[data-region=filters] input[type=search]');
  await check(await filter.isDisabled(), 'loading disables edited search');
  await captureWidths('loading', page.locator('[data-region=filters]'));
  await page.selectOption('[data-set=state]', 'data');
  await check(await filter.isEnabled() && await filter.inputValue() === 'Show disabled accounts', 'returning restores edited search');
  await check(await page.locator('[data-set=modifiers][value=saving]').count() === 0, 'export alone has no saving toggle');
  await captureWidths('export');
  await page.selectOption('[data-set=state]', 'loading');
  await check(await filter.isDisabled(), 'returning to loading also disables edited search');
  const localized = { ...edited, locale: 'fr', labels: { state_loading: 'Chargement' }, state: { base: 'loading', modifiers: [] } };
  await mount(documentFor(localized));
  const panel = page.locator('[data-state-panel=loading]');
  await check(await panel.isVisible() && await panel.innerText() === 'Chargement', 'localized panel uses supplied copy');
  await captureWidths('localized', panel);
  // Exercise edited designs beyond the packaged fixtures, including the DOM
  // relationships used by assistive technology and the actual computed layout.
  const releaseCapture = async (name, locator, verify) => {
    for (const width of widths) {
      await page.setViewportSize({ width, height: 1000 });
      await check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + ' reflows at ' + width);
      await verify(width);
      await evidence('r3-' + name, width, locator);
    }
  };
  await releaseCapture('partial', null, async () => {
    await check(await panel.isVisible() && await page.locator('.pp-doc-controls').count() === 0, 'only supplied localized copy is visible');
  });
  await mount(documentFor({ ...localized, labels: { ...localized.labels, state: 'Etat', data: 'Contenu', loading: 'Chargement',
    viewport: 'Ecran', desktop: 'Bureau', tablet: 'Tablette', mobile: 'Mobile' } }));
  await releaseCapture('localized', null, async () => {
    await page.getByLabel('Etat').selectOption('data');
    await check(!await panel.isVisible(), 'localized controls return to data');
    await page.getByLabel('Etat').selectOption('loading');
    await check(await panel.isVisible() && await page.getByLabel('Ecran').isVisible(), 'localized controls restore loading');
  });
  const collisions = structuredClone(sample('op-work-queue', 'split'));
  const prompts = ['Delete one record', 'Cancel the transfer'];
  for (const mode of ['confirm', 'undo']) {
    const names = mode === 'confirm' ? ['\u524a\u9664', '\u53d6\u6d88'] : ['A-B', 'A B'];
    collisions.content.regions.header.actions = names.map((label, i) => ({
      label, kind: 'danger', ...(mode === 'confirm' ? { confirm: { text: prompts[i], action: 'Proceed' } } : { undo: prompts[i] }),
    }));
    await mount(documentFor(collisions));
    const header = page.locator('[data-region=header]');
    const triggers = header.locator('[data-destructive]');
    await check(await triggers.count() === 2, 'both destructive triggers present');
    await page.selectOption('[data-set=state]', 'loading');
    await page.selectOption('[data-set=state]', 'data');
    if (mode === 'confirm') for (const trigger of await triggers.all()) await trigger.press('Enter');
    await releaseCapture(mode, header, async () => {
      const actual = await triggers.evaluateAll(nodes => nodes.map(el => document.getElementById(el.getAttribute('aria-describedby'))?.innerText));
      await check(await page.evaluate(uniqueIds) && actual.every((text, i) => text === prompts[i]), mode + ' descriptions match actions');
    });
  }
  const enterprise = loadThemeV2('enterprise', { catalog: v2 });
  for (const size of [6, 7, 8]) {
    const short = structuredClone(enterprise);
    short.spacing.scale.length = short.typography.scale.length = size;
    const { theme } = importTokens(exportTokens(short, { format: 'css' }), { format: 'css', base: enterprise });
    await mount(documentFor({ ...sample('web-page-saas', 'product-led'), theme: { inline: theme } }));
    const hero = page.locator('.pp-web-hero');
    await releaseCapture('scale-' + size, hero, async width => {
      const actual = await hero.evaluate(el => [getComputedStyle(el.querySelector('h1')).fontSize, getComputedStyle(el).paddingTop]);
      const px = short.typography.scale[Math.min(size, width > 900 ? 8 : 7) - 1];
      const spaces = short.spacing.scale;
      const padding = width > 900 ? spaces.at(-1) * 2 : width > 700 ? spaces.at(-1) + spaces[4] : spaces[Math.min(size, 7) - 1];
      await check(actual[0] === px + 'px' && actual[1] === padding + 'px', 'scale ' + size + ' at ' + width + ' title and padding ' + actual);
    });
  }
  const trailingZero = structuredClone(sample('dash-sales', 'standard'));
  trailingZero.content.regions.compare.chart = { title: 'Signup completion', type: 'funnel', period: 'Q1', description: 'Accounts per stage',
    categories: ['Open', 'Start', 'Pay'], unit: 'accounts', series: [{ name: 'Accounts', values: [100, 0, 0] }] };
  await mount(documentFor(trailingZero));
  const zeroPlot = page.locator('[data-region=compare] [data-chart-type=funnel]');
  await releaseCapture('funnel', zeroPlot, async () => {
    const labels = await zeroPlot.locator('.pp-chart-conv').allTextContents();
    await check(labels.length === 1 && labels[0] === '0.0% of previous' && (await zeroPlot.locator('tbody td').allTextContents()).join(',') === '100,0,0', 'only defined ratios and all counts');
  });
  const bulkOnly = structuredClone(sample('op-work-queue', 'table'));
  delete bulkOnly.content.regions.queue.table.row_actions;
  for (const [name, design] of [['bulk', bulkOnly], ['mixed', sample('op-permissions', 'role')]]) {
    await mount(documentFor(design));
    await page.check('[data-set=modifiers][value=saving]');
    const progress = page.locator('.pp-op-note[role=status][data-when-modifier=saving]');
    await check(await progress.isVisible() && (await progress.innerText()).includes('Table commands'), name + ' table status');
    if (name === 'mixed') await check(await page.locator('form[aria-busy=true]:visible').count() === 1, 'form and table both show saving');
    await captureWidths(name, name === 'mixed' ? page.locator('.pp-content') : progress);
  }
  const deletion = structuredClone(sample('op-work-queue', 'table'));
  const records = deletion.content.regions.queue;
  delete records.consequence;
  records.table.row_actions = [{ label: 'Delete row', kind: 'danger' }];
  records.table.selectable.bulk_actions = [{ label: 'Delete all', kind: 'danger' }];
  await mount(documentFor(deletion));
  await page.check('[data-set=modifiers][value=bulk-select]');
  const danger = page.locator('[data-region=queue] button[data-destructive=confirm]');
  await check(await danger.count() === records.table.rows.length + 1, 'all table dangers without consequence notes are marked');
  await captureWidths('table', page.locator('[data-region=queue]'));
  const digest = structuredClone(sample('op-notifications', 'digest'));
  digest.content.regions.digest.groups[0].action = { label: 'Delete digest', kind: 'danger' };
  await mount(documentFor(digest));
  const group = page.locator('.pp-op-digest-group').first();
  await check(await group.locator('button[data-destructive=confirm]').isVisible(), 'digest marks an unresolved danger');
  await captureWidths('digest', group);
  const notification = structuredClone(sample('op-notifications', 'feed'));
  for (const item of notification.content.regions.feed.groups[0].items) {
    item.action = { label: 'Delete item', kind: 'danger', confirm: { text: 'Remove this item?', action: 'Remove' } };
  }
  await mount(documentFor(notification));
  await check(await page.evaluate(uniqueIds), 'repeated notification actions have unique descriptions');
  const firstNote = page.locator('.pp-op-note-item').first();
  await firstNote.locator('summary').click();
  await captureWidths('notification', firstNote);
  // Compare painted pixels against a solid-fill control. A matching SVG URL alone
  // says nothing about whether the tile intersects a two-pixel-wide bar.
  const dense = structuredClone(sample('dash-sales', 'standard'));
  Object.assign(dense.content.regions.compare.chart, {
    categories: [...'ABCDEFGHIJKL'], unit: 'items',
    series: Array.from({ length: 6 }, (_, i) => ({ name: 'Series ' + (i + 1), values: Array(12).fill(10) })),
  });
  const paintChecks = [];
  for (const forcedColors of ['none', 'active']) {
    await page.emulateMedia({ forcedColors });
    for (const width of widths) {
      await page.setViewportSize({ width, height: 1000 });
      await mount(documentFor(dense));
      await evidence('r2-dense-' + forcedColors, width, grouped);
      const bounds = await grouped.evaluate(chart => {
        const box = chart.getBoundingClientRect();
        const rect = el => {
          const r = el.getBoundingClientRect();
          return [r.left - Math.floor(box.left), r.top - Math.floor(box.top), r.width, r.height];
        };
        const bars = [...chart.querySelectorAll('rect[data-series]')].filter(el => el.dataset.series !== '1');
        const keys = [...chart.querySelectorAll('.pp-chart-key rect')].slice(1);
        return [...bars, ...keys].map(rect);
      });
      const painted = await grouped.screenshot();
      await grouped.locator('.pp-chart-hatch').evaluateAll(paths => paths.forEach(p => p.remove()));
      const solid = await grouped.screenshot();
      await page.goto('about:blank');
      const counts = await page.evaluate(async ({ painted, solid, bounds }) => {
        const pixels = async bytes => {
          const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
          const canvas = document.createElement('canvas');
          canvas.width = image.width;
          canvas.height = image.height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(image, 0, 0);
          return ctx.getImageData(0, 0, image.width, image.height);
        };
        const a = await pixels(painted), b = await pixels(solid);
        return bounds.map(([x, y, w, h]) => {
          let count = 0;
          for (let j = Math.ceil(y) + 1; j < Math.floor(y + h) - 1; j++) {
            for (let i = Math.ceil(x); i < Math.floor(x + w); i++) {
              const k = 4 * (j * a.width + i);
              if ([0, 1, 2].some(c => a.data[k + c] !== b.data[k + c])) count++;
            }
          }
          return count;
        });
      }, { painted: new Uint8Array(painted), solid: new Uint8Array(solid), bounds });
      await check(counts.length === 65 && counts.every(n => n > 0),
        `60 bars and 5 legend keys paint hatches at ${width} with forced-colors ${forcedColors}: ${counts}`);
      paintChecks.push({ width, forcedColors, bars: counts.slice(0, 60), keys: counts.slice(60) });
    }
  }
  await page.emulateMedia({ forcedColors: 'none' });
  await writeFile(join(output, 'dense-pixels.json'), JSON.stringify(paintChecks, null, 2) + '\n');
  await writeFile(join(output, 'repair-captures.json'), JSON.stringify(captures, null, 2) + '\n');
  await check(requests.length===0,'No remote requests');await check(errors.length===0,'No page script errors: '+errors.join('; '));
  const receipt={status:'passed',assertions,library_revision:libraryRevision(),browser:await browser.version(),remote_requests:requests,script_errors:errors,craft_at_1280:craft,design_craft:designCraft,limitations:['Live socket authentication/reconnect is covered by the separate runtime suite; this probe checks the rendered live document.','No claim of full assistive-technology certification.']};
  await writeFile(join(output,'receipt.json'),JSON.stringify(receipt,null,2)+'\n');console.log(JSON.stringify(receipt));
}finally{await browser.close();}
