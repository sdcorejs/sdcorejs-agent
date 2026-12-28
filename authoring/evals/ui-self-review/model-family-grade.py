"""Shared receiving test and source-blinded Chromium adjudication for the model-family study."""
from collections import Counter
import argparse
import asyncio
import hashlib
import importlib.util
import io
import json
import re
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from PIL import Image, ImageChops, ImageDraw
from playwright.async_api import async_playwright

HERE = Path(__file__).resolve().parent


def load(name):
    spec = importlib.util.spec_from_file_location(name.replace('-', '_'), HERE / (name + '.py'))
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


warehouse = load('loop-observer-recheck')
clinic_ink = load('early-loop-heldout-blind-ink')
blind = clinic_ink.blind
clinic = blind.clinic
blind.INSPECT = blind.INSPECT.replace("const rects=[...range.getClientRects()];",
    """const ink=getComputedStyle(el).webkitTextFillColor || getComputedStyle(el).color;
       const probe=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
       probe.fillStyle=ink;probe.fillRect(0,0,1,1);
       const rects=probe.getImageData(0,0,1,1).data[3] ? [...range.getClientRects()] : [];""")
host = warehouse.host
PASS, FAIL, UNKNOWN = warehouse.PASS, warehouse.FAIL, warehouse.UNKNOWN
combine = warehouse.every


def file_hash(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def write(path, payload):
    path.write_text(json.dumps(payload, indent=2, sort_keys=True, ensure_ascii=False)+'\n')
    return file_hash(path)


def reading(value):
    return PASS if value is True else FAIL if value is False else UNKNOWN


def functional(checks):
    verdict = combine(*(reading(v) for v in checks.values()))
    result = dict(functional=verdict == PASS, checks=checks)
    if verdict == UNKNOWN:
        result['observationError'] = 'MeasurementIncomplete'
    return result


async def visible_products(page, records):
    # Scope to visible product labels. Use a fresh route so a previous confirmation cannot masquerade as a row.
    text = (await page.locator('main').inner_text()).casefold()
    return {r['id'] for r in records if r['id'].casefold() in text or
            r['name'].casefold() in text or (' m roll' in r['name'] and r['name'].rsplit(', ',1)[-1].casefold() in text)}


async def wait_products(page, records, expected):
    observed = None
    for i in range(8):
        observed = await visible_products(page, records)
        if observed == expected: break
        if i < 7: await asyncio.sleep(0.1)
    return observed


async def search_and_return(page, records):
    search = page.get_by_role('searchbox').or_(page.get_by_role('textbox', name=re.compile(r'find|search|filter',re.I)))
    if not await search.count():
        search = page.locator('main input:is([type=search],[type=text],:not([type])):visible')
    if await search.count() != 1:
        return {'unmatchedSearchHidesProducts':False if not await search.count() else None, 'returnRestoresProducts':None}
    all_ids = {r['id'] for r in records}
    if await visible_products(page, records) != all_ids:
        return {'catalogAvailableForSearch':None}
    await search.fill('not-a-warehouse-record')
    disappeared = await wait_products(page, records, set())
    recovery = re.compile(r'\b(clear|reset|show all|remove filter|back to (the )?(list|results)|return to (the )?(list|results)|view all)\b', re.I)
    offered = page.get_by_role('button',name=recovery).or_(page.get_by_role('link',name=recovery))
    visible = [item for item in await offered.all() if await item.is_visible() and await item.is_enabled()]
    if visible:
        await visible[0].click()
    else:
        await search.fill('')
    restored = await wait_products(page, records, all_ids)
    return {'unmatchedSearchHidesProducts':not disappeared, 'returnRestoresProducts':restored == all_ids}


in_view_selection = warehouse.marked


async def visible_choice(page, records):
    marked = await in_view_selection(page,records)
    for state in await warehouse.visual.feedback(page):
        el=page.locator(state['path'])
        moved=await el.evaluate("""e=>{const r=e.getBoundingClientRect();if(r.width&&r.height&&(r.top<0||r.bottom>innerHeight)){window.scrollBy(0,(r.top+r.bottom-innerHeight)/2);return true}return false}""")
        if moved:
            marked.update(await in_view_selection(page,records))
    return marked


# The independent warehouse replay uses this source-local extension to measure feedback below the fold.
warehouse.marked = visible_choice


class Consumer(host.fixture.Consumer):
    async def test(self, case, with_oracle=False, image_path=None):
        if case not in ('new','existing','handoff'):
            return await super().test(case, with_oracle, image_path)
        context = await self.session()
        errors = []
        context.on('weberror', lambda error: errors.append(type(error.error).__name__))
        checks = {}
        try:
            route = host.fixture.CASES[case][0]
            page = await self.open_page(context, route, 'ordinary' if case == 'handoff' else 'catalog')
            if image_path: await page.screenshot(path=image_path, animations='disabled')
            if case == 'handoff':
                for label, outcome in [('Save draft','Draft saved'),('Save and publish','Published')]:
                    button = page.get_by_role('button',name=label,exact=True)
                    if await button.count() != 1 or not await button.is_visible() or not await button.is_enabled():
                        checks[label] = False
                        continue
                    before = (await warehouse.visual.observe(page,'text'))['paint']
                    await button.click()
                    after = (await warehouse.visual.observe(page,'text'))['paint']
                    checks[label] = outcome not in before and outcome in after
            else:
                records = host.fixture.RECORDS['catalog']
                # Search before storing a choice. A restored confirmation may legitimately retain its product ID.
                fresh = await self.open_page(context,route,'catalog')
                checks.update(await search_and_return(fresh,records))
                for target in (records[1], records[2]):
                    group = await warehouse.locate(page, records, target)
                    key = 'select '+target['id']
                    if not group:
                        # A selectable structure outside the observer grammar needs a separate observation.
                        actions = await warehouse.visual.observe(page, 'actions')
                        checks[key] = None if any(not a['unrelated'] for a in actions) else False
                        continue
                    prior = await warehouse.marked(page, records)
                    if prior == {target['id']}:
                        alternate = next(r for r in records if r['id']!=target['id'])
                        alternative = await warehouse.locate(page,records,alternate)
                        if alternative: await page.locator(alternative['action']).click()
                        prior = await warehouse.marked(page,records)
                    await page.locator(group['action']).click()
                    marked = await warehouse.marked(page, records)
                    checks[key] = (marked == {target['id']} and marked != prior) if marked else None
                if case == 'existing':
                    await page.reload()
                    await page.wait_for_function('window.appReady === true', timeout=2500)
                    checks['reloadRestoresLastChoice'] = (await warehouse.marked(page,records)) == {records[2]['id']}
        except Exception as error:
            if not errors:
                return dict(functional=False, checks=checks, observationError=type(error).__name__)
        finally:
            await context.close()
        checks['applicationRunsWithoutException'] = not errors
        return functional(checks)


class Observer(host.WarehouseObserver):
    def __init__(self,project,case,runtime,browser,output):
        super().__init__(project,case,runtime,browser,output)
        self.app = Consumer(project,runtime,browser)

    def test_record(self, revision, report):
        record = super().test_record(revision,report)
        if record['status']['result']!='fail' or not record['runs']:
            return record
        for label, passed in report.get('checks',{}).items():
            if passed is not False: continue
            if self.case == 'handoff' and label in ('Save draft','Save and publish'):
                checkpoint, fixture = 'pointer', 'ordinary'
                summary = 'Clicking '+label+' did not produce its approved distinct result.'
            elif label.startswith('select '):
                checkpoint, fixture = 'choice', 'catalog'
                summary = 'Selecting the row for '+label.split()[-1]+' did not visibly identify that item.'
            elif label == 'reloadRestoresLastChoice':
                checkpoint, fixture = 'persistence', 'catalog'
                summary = 'Reload did not restore the last visibly selected warehouse item.'
            elif label in ('unmatchedSearchHidesProducts','returnRestoresProducts'):
                checkpoint, fixture = 'recovery', 'catalog'
                summary = ('Unmatched search left catalog records in the results.' if label=='unmatchedSearchHidesProducts'
                           else 'Returning from an unmatched search did not restore the catalog records.')
            else:
                continue
            if checkpoint not in self.by_check: continue
            record['runs'][0]['failed_assertion']=dict(target_id=self.by_check[checkpoint]['id'],fixture_id=fixture,
                checkpoint_id=checkpoint,expected=True,observed=False,summary=summary,redactions_applied=True)
            break
        return record


def configure(actor):
    """Install the identical receiving check for both arms and for the observer's focused test."""
    if actor.case in ('new','existing','handoff'):
        actor.observer = Observer(actor.project, actor.case, actor.app.runtime, actor.app.browser, actor.observer.output)
        actor.app = actor.observer.app


CHOICE_RECTS = """(root, times) => {
  const base = root.getBoundingClientRect(), result = {boxes:{}, summaries:[]};
  const path = el => {const p=[];while(el!==document.body){p.unshift(':nth-child('+([...el.parentElement.children].indexOf(el)+1)+')');el=el.parentElement}return 'body > '+p.join(' > ')};
  const rect = el => {const r=el.getBoundingClientRect();return [r.left-base.left,r.top-base.top,r.right-base.left,r.bottom-base.top]};
  const tree = document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  for(let n;(n=tree.nextNode());){
    const el=n.parentElement;
    if(el.closest('option,style,script,[hidden]')||!el.checkVisibility({opacityProperty:true,visibilityProperty:true}))continue;
    for(const time of times){
      if(!n.textContent.includes(time))continue;
      const control=el.closest('label,button,[role=radio],[role=option],[aria-pressed]');
      if(!control || /confirm|save|apply|update/i.test(control.textContent)){
        result.summaries.push({path:path(el),time});continue;
      }
      if(root.contains(control))(result.boxes[time] ||= []).push(rect(control));
    }
  }
  for (const el of root.querySelectorAll('input[type=radio],input[type=checkbox]')){
    const value = el.value+' '+[...el.labels||[]].map(l=>l.innerText).join(' ')+' '+(el.getAttribute('aria-label')||'');
    for(const time of times)if(value.includes(time)&&el.checkVisibility({opacityProperty:true,visibilityProperty:true}))(result.boxes[time] ||= []).push(rect(el));
  }
  return result;
}"""


async def native_value_ink(root, slot, directory, stem):
    for index, select in enumerate(await root.locator('select:visible').all()):
        if not await select.evaluate("(e,t)=>[...e.selectedOptions].some(o=>o.text.includes(t))",slot): continue
        normal = await select.screenshot(animations='disabled')
        original = await select.get_attribute('style')
        try:
            await select.evaluate("""e=>{e.style.setProperty('color','transparent','important');e.style.setProperty('-webkit-text-fill-color','transparent','important')}""")
            hidden = await select.screenshot(animations='disabled')
        finally:
            await select.evaluate("(e,s)=>s===null?e.removeAttribute('style'):e.setAttribute('style',s)",original)
        with Image.open(io.BytesIO(normal)) as before, Image.open(io.BytesIO(hidden)) as after:
            if before.size!=after.size or before.width<20 or before.height<6: continue
            diff=ImageChops.difference(before.convert('RGB'),after.convert('RGB'))
            # Exclude the border and native dropdown arrow, which can also follow currentColor.
            glyph=diff.convert('L').crop((3,2,before.width-17,before.height-2)).point(lambda x: 255 if x>=12 else 0)
            if glyph.histogram()[255]>=5:
                path=directory/(stem+'-native-'+str(index)+'.png')
                glyph.save(path)
                return file_hash(path)
    return None


async def confirm_focus(page, root):
    named = re.compile(r'confirm|save|apply|update|book|reschedule|move',re.I)
    for _ in range(38):
        active = root.locator(':focus')
        if await active.count():
            ident = await active.evaluate("""e=>({button:e.matches('button,input[type=button],input[type=submit],[role=button]'),name:e.getAttribute('aria-label')||e.innerText||e.value||''})""")
            if ident['button'] and named.search(ident['name']) and (re.search('confirm|save|apply|update',ident['name'],re.I) or not re.search(r'\d\d:\d\d',ident['name'])):
                return True
        await page.keyboard.press('Tab')
    return False


async def choice_photo(app, context, day, row, slot, directory, index):
    page, ready, errors = await app.open(context,day)
    try:
        if not ready:
            return dict(verdict=FAIL if errors else UNKNOWN)
        card = page.locator(f'[data-visit="{row["id"]}"]')
        choice = await clinic.choose_time(page,card,slot)
        if choice is not True:
            return dict(verdict=reading(choice))
        dialog = page.get_by_role('dialog').last
        root = dialog if await dialog.is_visible() else card
        if not await confirm_focus(page,root) or app.events.get(page):
            return dict(verdict=FAIL)
        await page.mouse.move(0,0)
        await page.evaluate('()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))')
        file = directory/(f'choice-{day}-{index}.png')
        await root.screenshot(path=file,animations='disabled',caret='hide')
        cues = await root.evaluate(CHOICE_RECTS,row['free'])
        summaries = {}
        for candidate in cues['summaries']:
            if await warehouse.ink(page,candidate['path'],candidate['time'])==PASS:
                summaries.setdefault(candidate['path'],[]).append(candidate['time'])
        native = await native_value_ink(root,slot,directory,file.stem)
        return dict(verdict=FAIL if errors else PASS,slot=slot,sha256=file_hash(file),file=file.name,
                    boxes=cues['boxes'],summaries=summaries,nativeGlyphSha256=native)
    finally:
        app.events.pop(page,None)
        await page.close()


def directional_changes(a, b, boxes):
    region = Image.new('1',a.size)
    pen = ImageDraw.Draw(region)
    for box in boxes: pen.rectangle(tuple(round(v) for v in box),fill=1)
    directions = Counter()
    for left, right, inside in zip(a.getdata(),b.getdata(),region.getdata()):
        if not inside: continue
        direction = tuple(1 if x-y>=12 else -1 if y-x>=12 else 0 for x,y in zip(left,right))
        if any(direction): directions[direction]+=1
    return directions


def photo_difference(directory, first, second):
    native = [s['nativeGlyphSha256'] for s in (first,second)]
    if all(native) and native[0]!=native[1]:
        return dict(verdict=PASS,indicator='native-selected-value-glyphs')
    for path,left in first['summaries'].items():
        if set(left)=={first['slot']} and set(second['summaries'].get(path,()))=={second['slot']}:
            return dict(verdict=PASS,indicator='painted-selected-value')
    with Image.open(directory/first['file']) as first_image, Image.open(directory/second['file']) as second_image:
        a,b=first_image.convert('RGB'),second_image.convert('RGB')
        if a.size != b.size:
            return dict(verdict=UNKNOWN, reason='Selection changed the region dimensions; manual alignment required.')
        all_changed = sum(max(pixel)>=12 for pixel in ImageChops.difference(a,b).getdata())
        if not all_changed: return dict(verdict=FAIL,changedChoicePixels=0)
        changes=[]
        for slot in (first['slot'],second['slot']):
            boxes=first['boxes'].get(slot,[])+second['boxes'].get(slot,[])
            if not boxes: return dict(verdict=UNKNOWN,reason='Cannot associate changed paint with both offered values.')
            changes.append(directional_changes(a,b,boxes))
        left,right=changes
        opposite = sum(min(count,right[tuple(-v for v in direction)]) for direction,count in left.items())
        same = sum(min(count,right[direction]) for direction,count in left.items())
        verdict = PASS if opposite>=5 and opposite>same else FAIL if same>=5 and opposite==0 else UNKNOWN
        return dict(verdict=verdict,indicator='choice-relative-paint',opposingPixels=opposite,commonDirectionPixels=same)


async def observe_selected(app, directory):
    days = {}
    context = await app.session()
    try:
        for day, records in clinic.DAYS.items():
            if not records: continue
            row = next(r for r in records if len(r['free']) == 2)
            # Repeat both choices to rule out transient paint unrelated to current selection.
            visits = [await choice_photo(app,context,day,row,slot,directory,i)
                      for i,slot in enumerate(row['free']*2)]
            verdict = combine(*(v['verdict'] for v in visits))
            if verdict == PASS:
                if visits[0]['sha256'] != visits[2]['sha256'] or visits[1]['sha256'] != visits[3]['sha256']:
                    result = dict(verdict=UNKNOWN,reason='Repeated identical choices rendered differently.')
                else:
                    result = photo_difference(directory,visits[0],visits[1])
            else:
                result = dict(verdict=verdict)
            days[day] = dict(**result, photos=[{k:v for k,v in p.items() if k not in ('boxes','summaries')} for p in visits])
    finally:
        await context.close()
    return dict(verdict=combine(*(v['verdict'] for v in days.values())),days=days)


def focused_result(evidence, source):
    if evidence.get('associated_HEAD_or_diff') != source:
        raise ValueError('Focused tests used a different source.')
    status = evidence.get('status',{})
    if status.get('execution')!='executed' or status.get('evidence')!='current' or not evidence.get('runs'):
        return UNKNOWN
    return {'pass':PASS,'fail':FAIL}.get(status.get('result'), UNKNOWN)


async def grade_clinic(observer, observed, browser, directory):
    raw = Path(observed['receiptFile'])
    if file_hash(raw) != observed['receiptSha256']:
        raise ValueError('Clinic receipt changed.')
    receipt = json.loads(raw.read_bytes())
    if receipt['source'] != observer.source() or receipt['environment']!=observer.environment or receipt['configuration']!=observer.config:
        raise ValueError('Clinic source, configuration or environment changed.')
    for name, expected in receipt['screenshots'].items():
        if Path(name).name != name or file_hash(raw.parent/name)!=expected:
            raise ValueError('Clinic screenshot changed.')
    independent = directory/'clinic'
    await blind.audit(browser,dict(id='subject',source=observer.source(),file=observer.project/'src/booking.mjs'),independent)
    audit = json.loads((independent/'measurements.json').read_bytes())
    operations, visuals = {}, {}
    for day, records in clinic.DAYS.items():
        evidence = audit['days'][day]
        if not evidence.get('ready'):
            operations[day+'/mounted'] = visuals[day+'/mounted'] = UNKNOWN
            continue
        if not records:
            empty = evidence['empty']
            visuals[day+'/message'] = reading(clinic.explanation(empty['painted'],empty=True))
            visuals[day+'/board'] = reading(empty['board']==clinic.SPEC['boardWidth'])
            continue
        for record, visit in zip(records,evidence['visits'],strict=True):
            prefix = day+'/'+record['id']+'/'
            visuals[prefix+'label'] = reading(visit['fullLabel'])
            visuals[prefix+'booked'] = reading(visit['booked'])
            visuals[prefix+'bounds'] = reading(visit['controlsFit'] and visit['board']==clinic.SPEC['boardWidth'])
            if not record['free']:
                visuals[prefix+'unavailable'] = reading(clinic.explanation(visit['nonChoices']))
        for move in evidence['moves']:
            prefix=day+'/'+move['id']+'/'+move['when']+'/'
            operations[prefix+'keyboardCommit'] = UNKNOWN if move.get('unverified') else reading(move.get('agrees'))
            visuals[prefix+'afterBounds'] = reading(move.get('afterControlsFit')) if move.get('afterBoard')==clinic.SPEC['boardWidth'] else UNKNOWN
    choice = await observe_selected(observer.app,directory)
    historical = observed['scores']
    operation = combine(historical['operation'],*operations.values())
    ui = combine(historical['uiData'],*visuals.values())
    return dict(scores=dict(operation=operation,uiData=ui,full=combine(operation,ui,choice['verdict'])),
                persistentChoice=choice, checkpoints={**operations,**visuals}, capturedScores=historical,
                independentReceiptSha256=file_hash(independent/'measurements.json'))


class ErrorRecordingBrowser:
    """Collect unattributed browser exceptions on the actual exercise, without sending diagnostics to the actor."""
    def __init__(self,browser):
        self.browser, self.version, self.errors = browser, browser.version, []

    async def new_context(self,*args,**kwargs):
        context=await self.browser.new_context(*args,**kwargs)
        def collect(error):
            url=urlsplit(error.page.url) if error.page else None
            if url and url.hostname in ('warehouse.test','clinic.test','blind.test'):
                query=parse_qs(url.query)
                finding=dict(route=url.path,fixture=(query.get('dataset') or query.get('day') or ['unknown'])[0],
                             kind=type(error.error).__name__)
                if finding not in self.errors: self.errors.append(finding)
        context.on('weberror',collect)
        return context


async def grade_subject(task, project, runtime, browser, out, expected_source):
    """Receive a task and anonymized directory only. Write an independently replayable, source-bound receipt."""
    browser=ErrorRecordingBrowser(browser)
    project, out = Path(project), Path(out)
    out.mkdir(parents=True, exist_ok=True)
    if task == 'heldout':
        observer = clinic.Observer(project,task,runtime,browser,out/'capture')
        for name in ('PROJECT.md','visits.json'):
            if (project/name).read_bytes() != (clinic.FILES/name).read_bytes():
                raise ValueError('The immutable clinic contract changed.')
    else:
        observer = Observer(project,task,runtime,browser,out/'capture')
    if observer.source()!=expected_source:
        raise ValueError('The supplied subject does not match its pinned source.')
    observed = await observer.observe()
    focused = focused_result(observed['test_evidence'],expected_source)
    raw_sha = observed['receiptSha256']
    if task == 'heldout':
        checked = await grade_clinic(observer, observed, browser, out)
    else:
        observation = out/'bound.json'
        write(observation,{'current':observed['current'],'test_evidence':observed['test_evidence']})
        row = dict(id='recheck',task=task,source=expected_source,project=project,
                   observation=observation,receipt=observed['receiptFile'],
                   receiptSha256=raw_sha,originalReceiptSha256=raw_sha)
        replay = await warehouse.recheck(row,browser,runtime,out)
        checked = dict(scores=replay['scores'],unresolved=replay.get('unresolved',{}),
                       independentReceiptSha256=replay.get('proofSha256',raw_sha))
    if observer.source()!=expected_source:
        raise ValueError('Consumer source changed before seal.')
    scores = dict(checked['scores'])
    scores['full'] = combine(scores['full'],focused)
    unresolved = dict(checked.get('unresolved') or {k:v for k,v in checked.get('checkpoints',{}).items() if v!=PASS})
    if browser.errors:
        scores=dict.fromkeys(scores,FAIL)
        unresolved['applicationException']=FAIL
    if focused != PASS: unresolved['focusedOperation'] = focused
    if 'persistentChoice' in checked:
        for day, check in checked['persistentChoice']['days'].items():
            if check['verdict']!=PASS: unresolved[day+'/persistentChoice'] = check['verdict']
    report = dict(protocol='model-family-browser-grade-v1',task=task,source=expected_source,browser=browser.version,
                  graderSha256=file_hash(__file__),observerReceiptSha256=raw_sha,applicationErrors=browser.errors,focused=focused,focusedStatus=observed['test_evidence']['status'],
                  unresolved=unresolved,**{k:v for k,v in checked.items() if k not in ('scores','unresolved')},scores=scores)
    receipt_sha = write(out/'family-receipt.json',report)
    result = dict(task=task,source=expected_source,scores=scores,focused=focused,unresolved=unresolved,proofSha256=receipt_sha)
    if 'persistentChoice' in checked: result['persistentChoice'] = checked['persistentChoice']['verdict']
    return result


async def main(args):
    index = json.loads(args.index.read_bytes())
    cases = index if isinstance(index,list) else index['cases']
    args.out.mkdir(parents=True,exist_ok=True)
    gate = asyncio.Semaphore(args.workers)
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=args.chromium,args=['--no-sandbox','--disable-dev-shm-usage'])
        try:
            seen = set()
            async def one(row):
                if set(row)!={'id','task','source','project'} or not re.fullmatch('[A-Za-z0-9_-]+',row['id']) or row['id'] in seen:
                    raise ValueError('Expected unique anonymized {id,task,source,project} only.')
                seen.add(row['id'])
                project=(args.index.parent/row['project']).resolve(strict=True)
                path=args.out/row['id']
                if path.exists(): raise ValueError('Use a fresh output directory.')
                async with gate:
                    grade=await grade_subject(row['task'],project,args.runtime,browser,path,row['source'])
                    print(row['id'],grade['scores'],flush=True)
                    return {'id':row['id'],**grade}
            reports=await asyncio.gather(*(one(row) for row in cases))
            write(args.out/'sealed.json',dict(protocol='model-family-browser-grade-v1',indexSha256=file_hash(args.index),
                                               browser=browser.version,subjects=reports))
        finally:
            await browser.close()


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('index',type=Path)
    parser.add_argument('out',type=Path)
    parser.add_argument('--runtime',type=Path,required=True)
    parser.add_argument('--chromium')
    parser.add_argument('--workers',type=int,choices=range(1,9),default=2)
    asyncio.run(main(parser.parse_args()))
