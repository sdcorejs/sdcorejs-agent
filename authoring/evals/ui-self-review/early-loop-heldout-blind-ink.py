"""Independent, additive effective-ink and persistent-choice checks on anonymous final sources."""
import asyncio
import hashlib
import importlib.util
import io
import json
from pathlib import Path

from PIL import Image
from playwright.async_api import async_playwright

spec=importlib.util.spec_from_file_location('blind', Path(__file__).with_name('early-loop-heldout-blind.py'))
blind=importlib.util.module_from_spec(spec)
spec.loader.exec_module(blind)
INK = """root => {
  const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d',{willReadFrequently:true});
  canvas.width=canvas.height=1;
  function alpha(color) {
    ctx.clearRect(0,0,1,1);ctx.fillStyle=color;ctx.fillRect(0,0,1,1);
    return ctx.getImageData(0,0,1,1).data[3];
  }
  let count=0;const hidden=[];
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  for(let n=walker.nextNode();n;n=walker.nextNode()){
    const el=n.parentElement;
    if(!n.textContent.trim()||el.closest('option,script,style,[hidden],[aria-hidden=true]'))continue;
    const css=getComputedStyle(el);
    let opacity=1, shown=true;
    for(let a=el;a;a=a.parentElement){const style=getComputedStyle(a);opacity*=Number(style.opacity);if(style.display==='none'||style.visibility!=='visible')shown=false}
    const color=css.color,fill=css.webkitTextFillColor||color;
    const effective=alpha(fill==='currentcolor'?color:fill)*opacity;
    count++;
    if(!shown||effective===0)hidden.push({snippet:n.textContent.trim().slice(0,100),color,fill,effective,shown});
  }
  return {count,hidden};
}"""
original=blind.move
async def move(page,row,when,log,folder):
    result=await original(page,row,when,log,folder)
    result['afterInk']=await page.locator('#board').evaluate(INK)
    return result
blind.move=move
blind.INSPECT='root => ({...('+blind.INSPECT+')(root), ink:('+INK+')(root)})'

async def controls(browser):
    page=await browser.new_page(viewport={'width':900,'height':540})
    rows=[]
    try:
        for name,style in [('plain','color:#283040'),('transparent-rgba','color:rgba(70,120,180,0)'),('transparent-text-fill','color:#283040;-webkit-text-fill-color:transparent')]:
            await page.set_content('<main style="background:white"><p style="'+style+'">Visible specimen label</p></main>')
            findings=await page.locator('main').evaluate(INK)
            shot=await page.locator('p').screenshot()
            image=Image.open(io.BytesIO(shot)).convert('RGB')
            inkCount=sum(min(px)<220 for px in image.getdata())
            assert bool(findings['hidden']) == (name!='plain') and (inkCount>0)==(name=='plain')
            rows.append(dict(control=name,zeroEffectiveInk=bool(findings['hidden']),nonwhitePixels=inkCount,screenshotSha256=hashlib.sha256(shot).hexdigest()))
    finally:
        await page.close()
    return rows

async def persistent_selection(browser, subject):
    # The primary keyboard observer already exercised actual Tab-to-confirm. Match focus/hover for these cropped still images.
    root = Path(subject['file']).parent.parent
    consumer=blind.clinic.Consumer(root,root,browser)
    context=await consumer.session()
    try:
        page,ready,_=await consumer.open(context,'catalog')
        assert ready
        card=page.locator('[data-visit="V53"]')
        options=card.get_by_role('radio')
        group=card.get_by_role('radiogroup')
        stamps=[]
        for i in (0,1):
            await options.nth(i).click()
            await page.keyboard.press('Tab')
            focus=await page.locator(':focus').inner_text()
            await page.mouse.move(0,0)
            screen=await group.screenshot(animations='disabled')
            chosen=await card.locator('[aria-checked=true]').inner_text()
            stamps.append(dict(slot=chosen,focus=focus,screenshotSha256=hashlib.sha256(screen).hexdigest()))
        assert stamps[0]['slot']!=stamps[1]['slot'] and stamps[0]['focus']==stamps[1]['focus']
        return stamps
    finally:
        await context.close()

async def main():
    args = blind.arguments(__doc__, selection=True)
    subjects = blind.sources_from_manifest(args.index, args.sources_root)
    selected = None
    if args.selection:
        selected = next((row for row in subjects if row['id'] == args.selection), None)
        if not selected:
            raise ValueError('Selection subject is absent from the manifest.')
    out = args.output
    out.mkdir(parents=True, exist_ok=False)
    async with async_playwright() as p:
        browser=await p.chromium.launch(executable_path=args.chromium,args=['--no-sandbox','--disable-dev-shm-usage'])
        try:
            cal=await controls(browser);rows=[]
            for r in subjects:
                await blind.audit(browser,r,out/r['id'])
                f=out/r['id']/'measurements.json'
                measured=json.loads(f.read_text())
                samples=[v['ink'] for day in measured['days'].values() for v in day['visits']]
                samples.append(measured['days']['empty']['empty']['ink'])
                samples.extend(v['afterInk'] for day in measured['days'].values() for v in day['moves'])
                hidden=[h for x in samples for h in x['hidden']]
                rows.append(dict(blindId=r['id'],source=r['source'],renderedStates=len(samples),
                                 textNodes=sum(x['count'] for x in samples),zeroInkText=hidden,receiptSha256=hashlib.sha256(f.read_bytes()).hexdigest()))
            result = dict(controls=cal, finals=rows)
            if selected:
                persistent = await persistent_selection(browser, selected)
                result['choiceIndicator'] = {
                    'blindId': selected['id'], 'matchedPhotos': persistent,
                    'pixelIdentical': persistent[0]['screenshotSha256'] == persistent[1]['screenshotSha256'],
                }
            (out/'summary.json').write_text(json.dumps(result,indent=2)+'\n')
            print(json.dumps(result,indent=2))
        finally:
            await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
