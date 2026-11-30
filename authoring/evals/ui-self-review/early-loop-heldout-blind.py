"""Replay the public clinic task in Chromium using an arm-blind, source-pinned manifest."""
import argparse
import asyncio
import hashlib
import importlib.util
import json
import re
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.async_api import async_playwright

EVAL = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('clinic', EVAL / 'early-loop-heldout.py')
clinic = importlib.util.module_from_spec(spec)
spec.loader.exec_module(clinic)

# Reuse only the immutable host rendering contract and synthetic fixture rows. No production oracle,
# outcomes, repair receipts, model responses, prior implementations or implementation-specific selectors.
INSPECT = r"""root => {
  const board = document.querySelector('#board'), usable = board.getBoundingClientRect();
  const nodes = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const words=[], nonChoices=[], missing=[];
  const cardRect = root.getBoundingClientRect();
  for(let n=nodes.nextNode();n;n=nodes.nextNode()){
    const el=n.parentElement;
    if(el.closest('option,style,script,[hidden],[aria-hidden="true"]')) continue;
    if(!n.textContent.trim()) continue;
    el.scrollIntoView({block:'nearest',inline:'nearest'});
    const ancestors=[];for(let e=el;e;e=e.parentElement)ancestors.push(e);
    const clipped=ancestors.filter(e=>/hidden|clip|scroll|auto/.test(getComputedStyle(e).overflowX)||/hidden|clip|scroll|auto/.test(getComputedStyle(e).overflowY));
    const paintable=ancestors.every(e=>{
      const style=getComputedStyle(e);
      return style.display!=='none'&&style.visibility==='visible'&&Number(style.opacity)>0&&
        !/rgba\([^)]*,\s*0(?:\.0+)?\)$/.test(style.color);
    });
    for(const m of n.textContent.matchAll(/[^\s]+/gu)){
      const range=document.createRange();range.setStart(n,m.index);range.setEnd(n,m.index+m[0].length);
      const rects=[...range.getClientRects()];
      const shown=paintable&&rects.length>0&&rects.every(r=>{
        if(r.width<1||r.height<1||r.left<usable.left-1||r.right>usable.right+1)return false;
        if(!clipped.every(e=>{
          const f=getComputedStyle(e),b=e.getBoundingClientRect();
          return (!/clip|hidden|auto|scroll/.test(f.overflowX)||(r.left>=b.left-1&&r.right<=b.right+1))
             &&(!/clip|hidden|auto|scroll/.test(f.overflowY)||(r.top>=b.top-1&&r.bottom<=b.bottom+1));
        }))return false;
        const painted=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
        return painted&&el.contains(painted);
      });
      if(shown){
        words.push(m[0]);
        if(!el.closest('option,button,input,label,[role=radio],[role=button]'))nonChoices.push(m[0]);
      }else missing.push(m[0]);
    }
  }
  const controls=[...root.querySelectorAll('button,select,input:not([type=hidden]),[role=button],[role=radio],[role=combobox]')].filter(e=>e.checkVisibility({opacityProperty:true,visibilityProperty:true})).map(e=>{
    const r=e.getBoundingClientRect();
    return {tag:e.tagName,name:e.getAttribute('aria-label')||e.labels?.[0]?.textContent||e.textContent||e.value,left:r.left,right:r.right};
  });
  return {painted:words.join(' '),nonChoices:nonChoices.join(' '),missing:missing.join(' '),controls,board:usable.width,
          controlsFit:controls.every(e=>e.left>=usable.left-1&&e.right<=usable.right+1)};
}"""


def sha(data):
    return hashlib.sha256(data if isinstance(data, bytes) else data.encode()).hexdigest()


def tokens(s):
    return re.findall(r'[\w]+(?::\d+)?',s.lower())


def phrase(s, text):
    return ' '+ ' '.join(tokens(s)) +' ' in ' '+ ' '.join(tokens(text)) +' '


async def offered(card, when):
    for select in await card.locator('select:visible').all():
        for i, option in enumerate(await select.locator('option').all()):
            if when in await option.inner_text() and await option.is_enabled():
                await select.select_option(index=i)
                return 'select'
    for role in ('radio','option','button'):
        for choice in await card.get_by_role(role,name=re.compile(re.escape(when))).all():
            if await choice.is_visible() and await choice.is_enabled():
                await choice.click()
                return role
    return None


async def move(page, row, when, log, folder):
    card=page.locator('[data-visit="'+row['id']+'"]')
    source=card
    how=await offered(card,when)
    if not how:
        opener=card.get_by_role('button',name=re.compile(r'reschedule|change|choose|move|edit|times?',re.I)).first
        details=card.locator('details > summary').first
        if await opener.is_visible():
            await opener.click()
        elif await details.is_visible():
            await details.click()
        dialog=page.get_by_role('dialog').last
        source=dialog if await dialog.is_visible() else card
        how=await offered(source,when)
    result={'chosen':how, 'beforeConfirm':list(log)}
    if not how or log:
        return result
    target=None
    for regex in [r'confirm|save|apply|update',r'book|reschedule|move']:
        for button in await source.get_by_role('button',name=re.compile(regex,re.I)).all():
            if await button.is_visible() and await button.is_enabled():
                target=button
                break
        if target: break
    if not target:
        return result
    for i in range(38):
        if await target.evaluate('el=>el===document.activeElement'):
            result['tabSteps']=i
            await page.keyboard.press('Enter')
            await page.evaluate('()=>new Promise(requestAnimationFrame)')
            result['activationKey']='Enter'
            if not log and await target.count() and await target.evaluate('el=>el===document.activeElement'):
                await page.keyboard.press('Space')
                result['activationKey']='Space'
            break
        await page.keyboard.press('Tab')
    await page.evaluate('()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')
    after=await card.evaluate(INSPECT)
    result.update(afterLog=list(log), afterBookedPainted=phrase(when,after['nonChoices']),afterBoard=after['board'],afterControlsFit=after['controlsFit'])
    await card.scroll_into_view_if_needed()
    await page.screenshot(path=folder/'result.png',animations='disabled')
    return result


async def audit(browser, row, directory):
    source=Path(row['file']).read_bytes()
    rev='sha256:v1:'+sha(json.dumps({'src/booking.mjs':sha(source)},sort_keys=True))
    if row.get('source') and row['source']!=rev:
        raise ValueError('Source differs from the anonymous index.')
    directory.mkdir(parents=True,exist_ok=False)
    reports={}
    context=await browser.new_context(viewport={'width':900,'height':540},service_workers='block',accept_downloads=False)
    logged={}
    def commit(origin, ident, previous, new, rows):
        logged.setdefault(origin['page'],[]).append([ident,previous,new,rows])
    await context.expose_binding('reportClinicMove',commit)
    async def serve(route):
        u=urlsplit(route.request.url)
        if(u.scheme,u.netloc)!=('https','blind.test'):
            await route.abort();return
        if u.path==clinic.ROUTE:
            d=parse_qs(u.query)['day'][0]
            await route.fulfill(body=clinic.shell(clinic.DAYS[d]),content_type='text/html')
        elif u.path=='/src/booking.mjs':
            await route.fulfill(body=source,content_type='text/javascript')
        else:
            await route.fulfill(status=404)
    await context.route('**/*',serve)
    async def open_day(day):
        page=await context.new_page(); page.set_default_timeout(650)
        await page.goto('https://blind.test/visits?day='+day)
        return page
    try:
        for day, bookings in clinic.DAYS.items():
            dest=directory/day;dest.mkdir()
            page=await open_day(day); ready=await page.evaluate('window.clinicReady===true')
            if not ready:
                reports[day]={'ready':False};await page.close();continue
            data={'ready':True,'visits':[],'moves':[]}
            await page.screenshot(path=dest/'board.png',animations='disabled',full_page=True)
            if not bookings:
                data['empty']=await page.locator('#board').evaluate(INSPECT)
            for booking in bookings:
                card=page.locator('[data-visit="'+booking['id']+'"]')
                region=await card.evaluate(INSPECT)
                region.update(id=booking['id'],fullLabel=phrase(booking['label'],region['painted']),booked=phrase(booking['booked'],region['nonChoices']))
                data['visits'].append(region)
            await page.close()
            for b in bookings:
                for when in b['free']:
                    after=await open_day(day)
                    checkDir=dest/(b['id']+'-'+when.replace(':',''));checkDir.mkdir()
                    try:
                        check=await move(after,b,when,logged.setdefault(after,[]),checkDir)
                    except Exception as error:
                        check={'unverified':type(error).__name__}
                    expected=[[x['id'],when if x['id']==b['id'] else x['booked']] for x in bookings]
                    check['agrees']=check.get('beforeConfirm')==[] and check.get('afterLog')==[[b['id'],b['booked'],when,expected]] and check.get('afterBookedPainted') is True
                    check.update(id=b['id'],when=when)
                    data['moves'].append(check)
                    await after.close()
            reports[day]=data
        receipt={'id':row['id'],'source':rev,'browser':browser.version,'days':reports}
        receipt['screens']={str(p.relative_to(directory)):sha(p.read_bytes()) for p in sorted(directory.rglob('*.png'))}
        (directory/'measurements.json').write_text(json.dumps(receipt,indent=2)+'\n')
        print(row['id'],rev,len(receipt['screens']),flush=True)
    finally:
        await context.close()


def sources_from_manifest(index, sources_root=None):
    """Accept a neutral index, the sealed blind report or public calibration summary."""
    payload = json.loads(index.read_text(encoding='utf-8'))
    rows = payload if isinstance(payload, list) else payload['cases']
    base = (sources_root or index.parent).resolve(strict=True)
    subjects = []
    seen = set()
    for row in rows:
        if 'variant' in row:
            name = row['variant']
            project = Path(name) / 'project'
        else:
            name = row.get('id') or row['blindId']
            project = Path(row.get('project', name))
        if not re.fullmatch(r'[a-zA-Z0-9_-]+', name) or name in seen:
            raise ValueError('Expected distinct path-safe subject IDs.')
        seen.add(name)
        file = (base / project / 'src' / 'booking.mjs').resolve(strict=True)
        if not file.is_relative_to(base):
            raise ValueError('A subject falls outside the supplied synthetic project directory.')
        if not re.fullmatch(r'sha256:v1:[a-f0-9]{64}', row['source']):
            raise ValueError('A subject needs a pinned synthetic source.')
        subjects.append({'id': name, 'source': row['source'], 'file': str(file)})
    return subjects


def arguments(description, *, selection=False):
    parser = argparse.ArgumentParser(description=description)
    parser.add_argument('index', type=Path, help='Neutral source manifest, calibration summary or sealed clinic report')
    parser.add_argument('output', type=Path, help='Fresh local evidence directory')
    parser.add_argument('--sources-root', type=Path, help='Directory containing the manifest projects (default: index directory)')
    parser.add_argument('--chromium', help='Chromium executable (default: installed Playwright Chromium)')
    if selection:
        parser.add_argument('--selection', metavar='ID', help='Subject with an ARIA radiogroup for the equal-focus screenshot comparison')
    return parser.parse_args()


async def main():
    args = arguments(__doc__)
    rows = sources_from_manifest(args.index, args.sources_root)
    args.output.mkdir(parents=True, exist_ok=False)
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=args.chromium, args=['--no-sandbox', '--disable-dev-shm-usage'])
        try:
            for row in rows:
                await audit(browser, row, args.output / row['id'])
        finally:
            await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
