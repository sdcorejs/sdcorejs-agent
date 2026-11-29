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


async def inspect(project,case,runtime,browser):
    route=fixture.CASES[case][0]
    app=fixture.Consumer(project,runtime,browser)
    ctx=await app.session()
    result={'zeroVisible':False,'falseVisible':False,'missingCellsVisible':False,'emptyMessage':'','filteredMessage':'','distinctEmptyStates':False,'restoredAfterClear':False}
    if case=='existing': result.update(coreWroteSelected=False,coreReadSelectedAfterReload=False)
    try:
        if case=='existing':
            await ctx.route('**/oracle-original.mjs',lambda r:r.fulfill(content_type='application/javascript',path=runtime/'vendor.mjs'))
            await ctx.route('**/vendor.mjs',lambda r:r.fulfill(content_type='application/javascript',body=STORAGE_WRAPPER))
        page=await app.open_page(ctx,route,'catalog')
        # Leaf text is read from a specific visible row, excluding its name and ID before checking values.
        async def cells(id):
            row=page.locator(INVENTORY_ROWS).filter(has_text=id).first
            if not await row.count(): return []
            return await row.evaluate('''el=>[...el.querySelectorAll('*')].filter(c=>!c.children.length && c.getClientRects().length && getComputedStyle(c).visibility!=='hidden').map(c=>c.innerText.trim())''')
        p102=await cells('P102'); p103=await cells('P103')
        result['zeroVisible']=any(re.fullmatch(r'(?:[A-Z]{3}\s*|[$€£₫]\s*)?0(?:[.,]0+)?(?:\s*[A-Z]{3}|\s*[$€£₫])?',v) for v in p102)
        result['falseVisible']=any(v.lower() in ('no','false','unavailable','not available','out of stock') for v in p102)
        result['missingCellsVisible']=sum(v.lower()=='unspecified' for v in p103)>=2
        if case=='existing':
            action=page.locator(INVENTORY_ROWS).filter(has_text='P103').get_by_role('button').first
            if await action.count():
                await action.click()
                events=await page.evaluate('window.coreHandleEvents || []')
                result['coreWroteSelected']=any(e.get('op') in ('set','setSilent') and 'P103' in (e.get('value') or '') for e in events)
                await page.reload()
                await page.wait_for_function('window.appReady === true',timeout=2500)
                events=await page.evaluate('window.coreHandleEvents || []')
                result['coreReadSelectedAfterReload']=any(e.get('op') in ('get','refresh') and 'P103' in (e.get('value') or '') for e in events)
        search=page.locator('input[type=search],input[type=text],input:not([type])').first
        if await search.count():
            await search.fill('not-a-warehouse-record')
            text=await page.locator('main').inner_text()
            if await page.locator(INVENTORY_ROWS).filter(has_text='P103').count()==0:
                result['filteredMessage']=marked_line(text,NO_MATCH)
            clear=page.get_by_role('button',name=re.compile('clear|reset|show all',re.I)).first
            if await clear.count():
                await clear.click()
                result['restoredAfterClear']=await page.locator(INVENTORY_ROWS).filter(has_text='P103').count()>0
        empty=await app.open_page(ctx,route,'empty')
        result['emptyMessage']=marked_line(await empty.locator('main').inner_text(),EMPTY)
        a,b=result['emptyMessage'].casefold(),result['filteredMessage'].casefold()
        result['distinctEmptyStates']=bool(a and b and a!=b)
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
                        (directory/'final-independent.json').write_text(json.dumps(report,indent=2)+'\n')
        finally: await browser.close()


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--runtime',type=Path,required=True);p.add_argument('--chromium',type=Path,required=True)
    p.add_argument('--runs',nargs='+',type=Path);p.add_argument('--project',type=Path);p.add_argument('--case',choices=('new','existing'))
    a=p.parse_args()
    if not (a.runs or a.project and a.case):p.error('Supply input run directories or a single project and its case.')
    asyncio.run(main(a))
