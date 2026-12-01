"""Independently exercise each saved inventory implementation after its agent has stopped."""
import argparse
import asyncio
import importlib.util
import json
import re
from pathlib import Path
from playwright.async_api import async_playwright

s=importlib.util.spec_from_file_location('fixture',Path(__file__).with_name('agent-browser.py'))
fixture=importlib.util.module_from_spec(s)
s.loader.exec_module(fixture)
s=importlib.util.spec_from_file_location('agent_driver',Path(__file__).with_name('agent-benchmark.py'))
driver=importlib.util.module_from_spec(s)
s.loader.exec_module(driver)

INVENTORY_ROWS='article,tr,[data-key],[role=row],li'
NO_MATCH=re.compile(r'\b(?:no|zero|0)\s+(?:matching\s+)?(?:results?|matches|items?|records?|products?|orders?|cables?)\b|nothing (?:found|matches)|did not match|no\b[^\n]{0,30}\b(?:found|match)',re.I)
EMPTY=re.compile(r'\b(?:no|zero|0)\s+(?:inventory|records?|items?|products?|orders?|cables?|stock|results?)\b|nothing (?:here|available)|empty\b|no .{0,20}yet',re.I)
# Re-export the same installed module, instrumenting successful calls on its real storage handle.
STORAGE_WRAPPER='''import {SdStorageService} from '/oracle-original.mjs';
export * from '/oracle-original.mjs';
const create=SdStorageService.prototype.create;
SdStorageService.prototype.create=function(...args){
  const handle=create.apply(this,args);
  return new Proxy(handle,{get(target,key){
    const value=Reflect.get(target,key);
    if(!['get','set','setSilent','refresh'].includes(key) || typeof value!=='function') return value;
    return function(...args){
      const result=value.apply(target,args);
      (window.coreHandleEvents ||= []).push({op:key,value:JSON.stringify(key==='get'||key==='refresh'?result:args[0])});
      return result;
    };
  }});
};'''


def marked_line(text,pattern):
    return next((line.strip() for line in text.splitlines() if pattern.search(line)), '')


async def item_row(page,record_id):
    # Resolve the actual row/card by its visible identity, independent of a particular HTML tag.
    selector=await page.evaluate("""id=>{
      const main=document.querySelector('main');
      for(const el of main.querySelectorAll('*')) {
        if(el.closest('[role=status],[aria-live],output') || !el.getClientRects().length || ![...el.childNodes].some(n=>n.nodeType===3 && n.textContent.includes(id))) continue;
        for(let row=el;row && row!==main;row=row.parentElement){
          const text=row.innerText||'';
          if(['P101','P102','P103'].some(other=>other!==id && text.includes(other))) break;
          const actions=[...row.querySelectorAll('button,[role=button],a,input[type=radio]')];
          if(!actions.some(a=>!/(?:clear|reset|search|show all)/i.test(a.innerText||a.getAttribute('aria-label')||''))) continue;
          const steps=[];
          for(let node=row;node && node!==main;node=node.parentElement){
            steps.unshift(node.localName+':nth-child('+([...node.parentElement.children].indexOf(node)+1)+')');
          }
          return 'main>'+steps.join('>');
        }
      }
      return null;
    }""",record_id)
    return page.locator(selector).first if selector else None


async def selection_visible(page):
    return await page.evaluate(r"""() => {
      const main=document.querySelector('main');
      const identifies=t=>/\bP103\b|305 m/i.test(t);
      const indicates=t=>/(?:selected|chosen|picked|last selection)[^\n]{0,140}(?:P103|305 m)/i.test(t);
      function shown(el, allowScroll=false) {
        let r=el.getBoundingClientRect();
        if(!r.width || !r.height) return false;
        for(let p=el;p;p=p.parentElement){
          const c=getComputedStyle(p), b=p.getBoundingClientRect();
          if(c.display==='none' || c.visibility==='hidden' || Number(c.opacity)===0) return false;
          if(/hidden|clip/.test(c.overflowX) && (r.left>=b.right || r.right<=b.left)) return false;
          if(/hidden|clip/.test(c.overflowY) && (r.top>=b.bottom || r.bottom<=b.top)) return false;
          if(c.transform!=='none') {
            const move=new DOMMatrixReadOnly(c.transform);
            if(Math.abs(move.m41)>innerWidth || Math.abs(move.m42)>innerHeight) return false;
          }
        }
        if(allowScroll && (r.top>=innerHeight || r.bottom<=0) && r.right>0 && r.left<innerWidth) {
          el.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
          r=el.getBoundingClientRect();
        }
        return r.right>0 && r.bottom>0 && r.left<innerWidth && r.top<innerHeight;
      }
      return [...main.querySelectorAll('*')].some(el=>{
        const text=el.innerText||'';
        const status=el.matches('[role=status],[aria-live],output,[aria-selected=true]');
        if(!(status && identifies(text) || !el.children.length && indicates(text)) || !shown(el,true)) return false;
        if(status) {
          return [...el.childNodes].some(n=>n.nodeType===3 && identifies(n.textContent) || n.nodeType===1 && shown(n) && identifies(n.innerText||''));
        }
        return true;
      });
    }""")


async def inspect(project,case,runtime,browser):
    route=fixture.CASES[case][0]
    app=fixture.Consumer(project,runtime,browser)
    ctx=await app.session()
    result={'zeroVisible':False,'falseVisible':False,'missingCellsVisible':False,'emptyMessage':'','filteredMessage':'','distinctEmptyStates':False,'restoredAfterClear':False,'selectedRightItem':False,'visibleAfterReload':False,'functionalTask':False}
    if case=='existing': result.update(coreWroteSelected=False,coreReadSelectedAfterReload=False)
    try:
        if case=='existing':
            await ctx.route('**/oracle-original.mjs',lambda r:r.fulfill(content_type='application/javascript',path=runtime/'vendor.mjs'))
            await ctx.route('**/vendor.mjs',lambda r:r.fulfill(content_type='application/javascript',body=STORAGE_WRAPPER))
        page=await app.open_page(ctx,route,'catalog')
        # Leaf text is read from a specific visible row, excluding its name and ID before checking values.
        async def cells(id):
            row=await item_row(page,id)
            if row is None: return []
            return await row.evaluate('''el=>[...el.querySelectorAll('*')].filter(c=>!c.children.length && c.getClientRects().length && getComputedStyle(c).visibility!=='hidden').map(c=>c.innerText.trim())''')
        p102=await cells('P102'); p103=await cells('P103')
        result['zeroVisible']=any(re.fullmatch(r'(?:[A-Z]{3}\s*|[$€£₫]\s*)?0(?:[.,]0+)?(?:\s*[A-Z]{3}|\s*[$€£₫])?',v) for v in p102)
        result['falseVisible']=any(v.lower() in ('no','false','unavailable','not available','out of stock') for v in p102)
        result['missingCellsVisible']=sum(v.lower()=='unspecified' for v in p103)>=2
        selected_before=await selection_visible(page)
        if selected_before:
            earlier=await item_row(page,'P101')
            if earlier is not None:
                control=earlier.get_by_role('button',name=re.compile('choose|select|pick|add|use',re.I)).first
                if await control.count(): await control.click()
            selected_before=await selection_visible(page)
        row=await item_row(page,'P103')
        if row is not None:
            action=row.get_by_role('button',name=re.compile('choose|select|pick|add|use',re.I)).first
            if not await action.count(): action=row.locator('button,[role=button],a,input[type=radio]').first
            if await action.count():
                await action.click()
                result['selectedRightItem']=not selected_before and await selection_visible(page)
                if case=='existing':
                    events=await page.evaluate('window.coreHandleEvents || []')
                    result['coreWroteSelected']=any(e.get('op') in ('set','setSilent') and 'P103' in (e.get('value') or '') for e in events)
                    await page.reload()
                    await page.wait_for_function('window.appReady === true',timeout=2500)
                    result['visibleAfterReload']=await selection_visible(page)
                    events=await page.evaluate('window.coreHandleEvents || []')
                    result['coreReadSelectedAfterReload']=any(e.get('op') in ('get','refresh') and 'P103' in (e.get('value') or '') for e in events)
        search=page.locator('input[type=search],input[type=text],input:not([type])').first
        if await search.count():
            await search.fill('not-a-warehouse-record')
            text=await page.locator('main').inner_text()
            if await item_row(page,'P103') is None:
                result['filteredMessage']=marked_line(text,NO_MATCH)
            clear=page.get_by_role('button',name=re.compile('clear|reset|show all',re.I)).first
            if await clear.count():
                await clear.click()
            else: await search.fill('')
            result['restoredAfterClear']=await item_row(page,'P103') is not None
        empty=await app.open_page(ctx,route,'empty')
        result['emptyMessage']=marked_line(await empty.locator('main').inner_text(),EMPTY)
        a,b=result['emptyMessage'].casefold(),result['filteredMessage'].casefold()
        result['distinctEmptyStates']=bool(a and b and a!=b)
        result['functionalTask']=bool(result['selectedRightItem'] and b and result['restoredAfterClear'] and (case!='existing' or result['visibleAfterReload']))
    except Exception as error:
        result['observationError']=type(error).__name__
    finally:
        await ctx.close()
    return result


async def main(args):
    async with async_playwright() as runner:
        browser=await runner.chromium.launch(executable_path=str(args.chromium),args=['--no-sandbox'],headless=True)
        try:
            if args.project:
                print(json.dumps(await inspect(args.project,args.case,args.runtime,browser),indent=2));return
            for runs in args.runs:
                for receipt in sorted(runs.glob('*/receipt.json')):
                    data=json.loads(receipt.read_text()); case=data['case']; directory=receipt.parent
                    if case in ('new','existing'):
                        report=await inspect(directory/'work',case,args.runtime,browser)
                        if case=='existing':
                            report['installedVersionDelivered']=False
                            lib='node_modules/@sdcorejs/angular/package.json'
                            for turn in json.loads((directory/'assistant-turns.json').read_text()):
                                for call in turn.get('tool_calls',[]):
                                    fn=call['function']
                                    if fn['name']!='read': continue
                                    try: params=json.loads(fn['arguments'])
                                    except ValueError: continue
                                    if lib not in params.get('paths',[]): continue
                                    delivered=driver.redact_slice((args.runtime/lib).read_text(),params.get('start',1),params.get('count',100),params.get('search',''))
                                    if re.search(r'"version"\s*:\s*"22\.3\.7"',delivered): report['installedVersionDelivered']=True
                        if not (directory/'final.png').exists():
                            app=fixture.Consumer(directory/'work',args.runtime,browser)
                            ctx=await app.session()
                            try:
                                page=await ctx.new_page()
                                await page.goto(f'{fixture.ORIGIN}{fixture.CASES[case][0]}?dataset=catalog',wait_until='load',timeout=8000)
                                try: await page.wait_for_function('window.appReady === true',timeout=2500)
                                except Exception: pass
                                await page.screenshot(path=str(directory/'final.png'))
                            finally: await ctx.close()
                        if data.get('imageHash') is None and (directory/'final.png').is_file():
                            report['capture']='Independent viewport after original app-start observation failed'
                        (directory/'final-independent.json').write_text(json.dumps(report,indent=2)+'\n')
        finally: await browser.close()


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--runtime',type=Path,required=True);p.add_argument('--chromium',type=Path,required=True)
    p.add_argument('--runs',nargs='+',type=Path);p.add_argument('--project',type=Path);p.add_argument('--case',choices=('new','existing'))
    a=p.parse_args()
    if not (a.runs or a.project and a.case):p.error('Supply input run directories or a single project and its case.')
    asyncio.run(main(a))
