// Browser-side observations for the frozen warehouse fixture. Playwright drives the actual controls.
({ operation, path, expected }) => {
  const main = document.querySelector('main');
  const interactive = 'button,a[href],summary,input[type=button],input[type=submit],input[type=radio],input[type=checkbox],select,[role=button],[role=option],[role=radio]';
  const live = 'output,[role=status],[role=alert],[aria-live]:not([aria-live=off])';
  const normalize = s => s.replace(/\s+/gu, ' ').trim();
  const ids = s => [...new Set(s.match(/\bP10[123]\b/gu) || [])];
  const units = s => [...new Set(Array.from(s.matchAll(/\b(100|305)\s*[-–]?\s*(?:metres?|meters?|m)\b/giu), m => Number(m[1])))];
  function locator(el) {
    const parts = [];
    for (; el && el !== main; el = el.parentElement) parts.unshift(`:nth-child(${Array.prototype.indexOf.call(el.parentElement.children, el) + 1})`);
    return ['main', ...parts].join(' > ');
  }
  function text(el, omitStatus = false) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    let raw = '', paint = '', lastBlock, node;
    while (node = walker.nextNode()) {
      const parent = node.parentElement;
      if (!parent || parent.closest('script,style,template') || (omitStatus && parent.closest(live))) continue;
      const closedDetails = parent.closest('details:not([open])');
      if (closedDetails && !closedDetails.querySelector(':scope > summary')?.contains(parent)) continue;
      let left=0, right=innerWidth, top=0, bottom=innerHeight, block, displayed=true;
      for (let p=parent; p; p=p.parentElement) {
        const c=getComputedStyle(p), b=p.getBoundingClientRect();
        if (c.display==='none' || c.visibility!=='visible' || Number(c.opacity)===0 || c.contentVisibility==='hidden') { displayed=false; break; }
        if (!block && !['inline','contents'].includes(c.display)) block=p;
        if (c.display!=='inline' && /hidden|clip|auto|scroll/.test(c.overflowX)) { left=Math.max(left,b.left+p.clientLeft); right=Math.min(right,b.left+p.clientLeft+p.clientWidth); }
        if (c.display!=='inline' && /hidden|clip|auto|scroll/.test(c.overflowY)) { top=Math.max(top,b.top+p.clientTop); bottom=Math.min(bottom,b.top+p.clientTop+p.clientHeight); }
      }
      if (!displayed) continue;
      const ink=getComputedStyle(parent).webkitTextFillColor || getComputedStyle(parent).color;
      const transparentInk=ink==='transparent' || /rgba\([^)]*(?:,|\/)\s*0(?:\.0+)?\s*\)$/.test(ink);
      if (lastBlock && block !== lastBlock) { raw += ' '; paint += ' '; }
      raw += node.data; lastBlock=block;
      for (let i=0;i<node.length;i++) {
        const char=node.data[i];
        if (/\s/u.test(char)) { paint+=' '; continue; }
        range.setStart(node,i);range.setEnd(node,i+1);
        const b=range.getBoundingClientRect();
        if (b.width <= 0 || b.height <= 0 || b.left<left-1 || b.right>right+1 || b.top<top-1 || b.bottom>bottom+1) { paint+='▒'; continue; }
        const hit=document.elementFromPoint((b.left+b.right)/2,(b.top+b.bottom)/2);
        paint += !transparentInk && hit && (hit===parent || hit.contains(parent)) ? char : '▒';
      }
    }
    return { raw:normalize(raw), paint:normalize(paint) };
  }
  if (operation==='inkStop') {
    CSS.highlights.delete('warehouse-adjudication');
    document.getElementById('warehouse-adjudication-style')?.remove();
    const native=window[Symbol.for('warehouse-adjudication-input')];
    if(native) {
      if(native.style==null) native.el.removeAttribute('style'); else native.el.setAttribute('style',native.style);
      delete window[Symbol.for('warehouse-adjudication-input')];
    }
    return;
  }
  if (operation==='inkStart') {
    // Remove only the glyph ink in question, without changing layout. Pixel differences in
    // each glyph box distinguish real text from transparent text or a pointer-transparent overlay.
    const root=document.querySelector(path);
    if(root.matches('input[type=button],input[type=submit]') && root.value===expected) {
      const css=getComputedStyle(root), ctx=document.createElement('canvas').getContext('2d'), b=root.getBoundingClientRect();
      ctx.font=css.font;
      const width=ctx.measureText(expected).width, x=b.left+(b.width-width)/2;
      if(width>root.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight)+1) return [];
      const boxes=Array.from(expected,(ch,i)=>/\s/u.test(ch)?null:[x+ctx.measureText(expected.slice(0,i)).width,b.top,x+ctx.measureText(expected.slice(0,i+1)).width,b.bottom]).filter(Boolean);
      window[Symbol.for('warehouse-adjudication-input')]={el:root,style:root.getAttribute('style')};
      root.style.setProperty('color','transparent','important');root.style.setProperty('-webkit-text-fill-color','transparent','important');
      return boxes;
    }
    const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    let combined='', node, lastBlock; const offsets=[];
    while(node=walk.nextNode()) {
      if(node.parentElement.closest('style,script,template,[hidden]')) continue;
      let block=node.parentElement;
      while(block && ['inline','contents'].includes(getComputedStyle(block).display)) block=block.parentElement;
      if(lastBlock && block!==lastBlock) { combined+=' '; offsets.push(null); }
      lastBlock=block;
      for(let i=0;i<node.length;i++) { combined+=node.data[i]; offsets.push([node,i]); }
    }
    const escaped=expected.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\s+/g,'\\s+');
    const matches=[...combined.matchAll(new RegExp(escaped,'giu'))];
    if(matches.length!==1) return null;
    const ranges=[], boxes=[];
    for(let i=matches[0].index; i<matches[0].index+matches[0][0].length;i++) {
      if(/\s/u.test(combined[i])) continue;
      const [source,offset]=offsets[i], r=document.createRange();
      r.setStart(source,offset);r.setEnd(source,offset+1);
      const b=r.getBoundingClientRect(); boxes.push([b.left,b.top,b.right,b.bottom]); ranges.push(r);
    }
    const style=document.createElement('style');style.id='warehouse-adjudication-style';
    style.textContent='::highlight(warehouse-adjudication) { color: transparent; text-shadow: none; }';
    document.head.append(style);
    CSS.highlights.set('warehouse-adjudication',new Highlight(...ranges));
    return boxes;
  }
  function action(el) {
    const rect=el.getBoundingClientRect();
    const label=normalize(el.getAttribute('aria-label') || el.innerText || el.value || el.textContent || '');
    return { path:locator(el), label, rect:[rect.x,rect.y,rect.width,rect.height], tag:el.localName,
      reveal: el.matches('summary,[aria-expanded]') || /\b(details?|view|more|expand|inspect|specifications?|packaging|show full)\b/i.test(label),
      unrelated: /\b(clear|reset|search|filter|show all|close|cancel)\b/i.test(label) };
  }
  if (operation==='width') return { width:main.getBoundingClientRect().width, viewport:[innerWidth,innerHeight], url:location.pathname };
  if (operation==='focused') return main.contains(document.activeElement) ? locator(document.activeElement) : null;
  if (operation==='text') return text(path ? document.querySelector(path) : main);
  if (operation==='element') { const el=document.querySelector(path);return el ? {...action(el),...text(el)} : null; }
  if (operation==='actions') return [...main.querySelectorAll(interactive)].filter(el=>el.getClientRects().length && getComputedStyle(el).visibility==='visible').map(action);
  if (operation==='group') {
    const el=document.querySelector(path); if (!el) return null;
    let group=null;
    for(let p=el;p && p!==main;p=p.parentElement) {
      const choices=[...p.querySelectorAll(interactive)].filter(item=>item.getClientRects().length).map(action)
        .filter(item=>!item.reveal && !item.unrelated);
      if(choices.length>1) break;
      const t=text(p,true), records=ids(t.raw), sizes=units(t.raw);
      if (records.length>1 || sizes.length>1) break;
      if (records.length || sizes.length) group={...t, rawIds:records, visibleIds:ids(t.paint), rawUnits:sizes, domUnits:units(p.textContent||''), visibleUnits:units(t.paint), path:locator(p)};
    }
    return group;
  }
  if (operation==='outcome') {
    const nodes=[...main.querySelectorAll('*')].filter(el=>normalize(el.textContent||'')===expected && text(el).paint===expected);
    return nodes.length ? locator(nodes.at(-1)) : null;
  }
  if (operation==='status') {
    const marked=[...main.querySelectorAll(live+', [aria-selected=true], [aria-pressed=true], input:checked')];
    // Ordinary text can confirm an action too. Exclude list ancestors that merely contain all the products.
    for (const el of main.querySelectorAll('p,div,span,h2,li')) {
      if (el.querySelector(interactive) || el.closest(live)) continue;
      const t=normalize(el.innerText||'');
      if(t.length<180 && /\b(selected|chosen|picked|added|last selection|draft saved|published)\b/i.test(t)) marked.push(el);
    }
    return [...new Set(marked)].map(el=>{
      const view=el.matches('input:checked') && el.labels?.length ? el.labels[0] : el;
      const painted=text(view).paint;
      return { path:locator(view), paint:painted, rawIds:ids(view.textContent||''), ids:ids(painted), units:units(painted),
        value:el.matches('input:checked') ? el.value : null };
    }).filter(s=>(s.paint || s.rawIds.length) && (expected ? s.paint.includes(expected) : true));
  }
  if(operation==='inset') {
    const heading=main.querySelector('h1,[aria-level="1"]'); if(!heading) return null;
    const box=heading.closest('.panel,[data-list]') || heading;
    const b=main.getBoundingClientRect(), s=getComputedStyle(main), h=box.getBoundingClientRect();
    const n=Math.round(h.left+box.clientLeft+parseFloat(getComputedStyle(box).paddingLeft)-b.left-main.clientLeft-parseFloat(s.paddingLeft));
    return box!==heading || n===16 ? n : null;
  }
}
