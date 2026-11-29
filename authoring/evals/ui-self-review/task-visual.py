"""Supplemental blinded warehouse-task grading. Uses frozen consumer assets and never calls a provider."""
import argparse
import asyncio
import hashlib
import importlib.util
import io
import json
import math
import re
import shutil
import subprocess
from pathlib import Path

from playwright.async_api import async_playwright
from PIL import Image, ImageChops

DOM = Path(__file__).with_name('task-visual-dom.js')
SCRIPT = DOM.read_text()
PASS, FAIL, UNKNOWN = 'PASS', 'FAIL', 'UNVERIFIED'
TARGETS = {100: 'P102', 305: 'P103'}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def module(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    loaded = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(loaded)
    return loaded


def combine(*results):
    if FAIL in results:
        return FAIL
    return PASS if results and all(value == PASS for value in results) else UNKNOWN


async def observe(page, operation, path=None, expected=None):
    return await page.evaluate(SCRIPT, dict(operation=operation, path=path, expected=expected))


async def capture(page, directory, stem):
    png = await page.screenshot(path=directory/(stem+'.png'), animations='disabled')
    return {'file': stem+'.png', 'sha256': sha(png)}


async def visible_ink(page, path, value):
    """Measure the pixels contributed by each distinguishing glyph before acting."""
    first=await page.screenshot(animations='disabled')
    try:
        boxes=await observe(page,'inkStart',path,str(value))
        if boxes==[]:
            return {'result':FAIL,'reason':'The native input has insufficient visible width for its label.'}
        if not boxes:
            return {'result':UNKNOWN,'reason':'No unique text range for a pixel comparison.'}
        hidden=await page.screenshot(animations='disabled')
    finally:
        await observe(page,'inkStop',path)
    original=Image.open(io.BytesIO(first)).convert('RGB')
    difference=ImageChops.difference(original,Image.open(io.BytesIO(hidden)).convert('RGB'))
    counts=[]
    for left,top,right,bottom in boxes:
        box=(max(0,math.ceil(left)),max(0,math.floor(top)),min(original.width,math.floor(right)),min(original.height,math.ceil(bottom)))
        if box[0]>=box[2] or box[1]>=box[3]:
            counts.append(0)
        else:
            # Small antialiasing noise alone is insufficient evidence for legibility.
            hist=difference.crop(box).convert('L').histogram()
            counts.append(sum(hist[12:]))
    return {'result':PASS if min(counts)>=2 else FAIL,'changedPixelsByGlyph':counts,'originalSha256':sha(first),'hiddenInkSha256':sha(hidden)}


async def group(page, action):
    loc = page.locator(action['path'])
    if not await loc.is_visible():
        return None
    await loc.scroll_into_view_if_needed(timeout=1000)
    return await observe(page, 'group', action['path'])


async def locate_unit(page, unit):
    wanted = TARGETS[unit]
    candidates, fallback, reveals = [], [], []

    async def scan():
        actions = await observe(page, 'actions')
        for action in actions:
            if action['unrelated']:
                continue
            g = await group(page, action)
            if action['reveal']:
                if (not g or not g['rawIds'] or wanted in g['rawIds']) and action['path'] not in reveals:
                    reveals.append(action['path'])
                continue
            if not g:
                continue
            if unit in g['visibleUnits']:
                candidates.append((action,g))
            elif wanted in g['visibleIds']:
                fallback.append((action,g))
        if len(candidates)>1:
            # Prefer a labeled selection action over adjacent links/buttons with other jobs.
            named=[pair for pair in candidates if re.search(r'\b(choose|select|pick|add|use|request)\b',pair[0]['label'],re.I)]
            if len(named)==1:
                candidates[:]=named

    await scan()
    trail=[]
    if not candidates:
        for selector in reveals[:8]:
            button=page.locator(selector)
            if not await button.is_visible():
                continue
            # Only inspect before committing a selection. Summary and aria-expanded use their native controls.
            await button.click(timeout=1500)
            trail.append(selector)
            await scan()
            if candidates:
                break
            dialog=page.get_by_role('dialog')
            close=dialog.get_by_role('button',name=re.compile(r'close|back|return|cancel',re.I)).first
            if await close.count() and await close.is_visible():
                await close.click()
            elif await button.count() and await button.is_visible():
                await button.click(timeout=1500)
    if len(candidates)==1:
        action,g=candidates[0]
        return action,g, ('revealed' if trail else 'inline'),trail
    if not candidates and fallback:
        unique={a['path']:(a,g) for a,g in fallback}
        if len(unique)==1:
            a,g=next(iter(unique.values()));return a,g,'visible-record-id-only',trail
    return None,None,'ambiguous actions' if candidates else 'no attributable choice',trail


def selected_ids(states):
    result=set()
    for state in states:
        result.update(state['ids'])
        # A visible, unambiguous unit on the selected control can corroborate its native form value.
        if not state['ids'] and len(state['units'])==1 and state['value']==TARGETS.get(state['units'][0]):
            result.add(state['value'])
    return result


async def feedback(page):
    states=await observe(page,'status')
    for state in states:
        if state['rawIds'] and not state['ids']:
            element=page.locator(state['path'])
            if await element.is_visible():
                await element.scroll_into_view_if_needed(timeout=1000)
                refreshed=await observe(page,'element',state['path'])
                state['paint']=refreshed['paint']
                state['ids']=re.findall(r'\bP10[123]\b',state['paint'])
    return states


async def record_actions(page):
    actions=await observe(page,'actions')
    return sum(not a['unrelated'] and not a['reveal'] for a in actions)


def has_storage(events, methods, ident):
    def contains(value):
        if isinstance(value, dict): return any(contains(v) for v in value.values())
        if isinstance(value, list): return any(contains(v) for v in value)
        return value==ident
    for e in events:
        if e.get('op') in methods:
            try:
                if contains(json.loads(e['value'])): return True
            except (TypeError,KeyError,ValueError): pass
    return False


async def choose(app, independent, case, route, unit, directory):
    ident=TARGETS[unit]; context=await app.session(); result={'unit':unit,'expectedId':ident}
    try:
        if case=='existing':
            await context.route('**/oracle-original.mjs',lambda r:r.fulfill(content_type='application/javascript',path=app.runtime/'vendor.mjs'))
            await context.route('**/vendor.mjs',lambda r:r.fulfill(content_type='application/javascript',body=independent.STORAGE_WRAPPER))
        page=await app.open_page(context,route,'catalog')
        layout=await observe(page,'width'); result['layout']=layout
        if layout!={'width':470,'viewport':[900,540],'url':route}:
            return {**result,'readable':FAIL,'choice':UNKNOWN,'reason':'Measured shell differs from the project contract.'}
        action,g,mode,trail=await locate_unit(page,unit)
        result.update(mode=mode,disclosures=len(trail))
        if not action:
            result['before']=await capture(page,directory,str(unit)+'-before')
            surface=await observe(page,'text'); actions=await observe(page,'actions')
            missing=not actions and not re.search(r'Patch cable|Outdoor shielded|P10[123]|(?:100|305)\s*m\b',surface['raw'],re.I)
            state=FAIL if missing else UNKNOWN
            return {**result,'readable':state,'choice':state,'reason':'The mounted catalog has neither inventory records nor actions.' if missing else 'No unique reachable record action could be attributed.'}
        target=page.locator(action['path']);await target.scroll_into_view_if_needed()
        g=await observe(page,'group',action['path'])
        result['group']={k:g[k] for k in ('visibleIds','rawUnits','domUnits','visibleUnits','raw','paint')}
        result['before']=await capture(page,directory,str(unit)+'-before')
        visible_unit=unit in g['visibleUnits']; wrong_id=bool(g['visibleIds'] and ident not in g['visibleIds'])
        unit_label=re.search(rf'\b{unit}\s*[-–]?\s*(?:metres?|meters?|m)\b',g['paint'],re.I)
        ink=await visible_ink(page,g['path'],unit_label[0]) if visible_unit and unit_label else None
        result['unitInk']=ink
        result['readable']=FAIL if wrong_id or (not visible_unit and unit in g['domUnits']) else ink['result'] if ink else UNKNOWN
        result['values']=g['paint']
        initial_states=await feedback(page);initial=selected_ids(initial_states)
        await target.click(timeout=1600)
        for attempt in range(5):
            after=await feedback(page); actual=selected_ids(after)
            if actual and actual!=initial or attempt==4:break
            await asyncio.sleep(0.15)
        evidence=[await visible_ink(page,s['path'],i) for s in after for i in s['ids']]
        result.update(initialIds=sorted(initial),selectedIds=sorted(actual),feedback=[s['paint'] for s in after],feedbackInk=evidence,after=await capture(page,directory,str(unit)+'-selected'))
        result['choice']=PASS if actual=={ident} and initial!={ident} else FAIL if actual and actual!={ident} else UNKNOWN
        if not actual and any(s['rawIds'] and s['rawIds'] not in [i['rawIds'] for i in initial_states] for s in after):
            result['choice']=FAIL
        if result['choice']==PASS and evidence:result['choice']=combine(*(e['result'] for e in evidence))
        if visible_unit and result['choice']==FAIL:
            result['readable']=FAIL  # A readable unit belongs to the wrong committed item.
        if case=='existing':
            written=await page.evaluate('window.coreHandleEvents || []');await page.reload();await page.wait_for_function('window.appReady===true',timeout=2500)
            restored=selected_ids(await feedback(page));read=await page.evaluate('window.coreHandleEvents || []')
            result.update(reloadIds=sorted(restored),persistence=PASS if restored=={ident} and result['choice']==PASS else FAIL if result['choice']==PASS and restored and restored!={ident} else UNKNOWN,
                          coreHandle=PASS if has_storage(written,('set','setSilent'),ident) and has_storage(read,('get','refresh'),ident) else FAIL if result['choice']==PASS else UNKNOWN)
        return result
    finally:
        await context.close()


async def editor(app,directory):
    context=await app.session()
    try:
        page=await app.open_page(context,'/editor','ordinary');geom=await observe(page,'width');visual=PASS;function=PASS;rects=[];steps=[]
        before=await capture(page,directory,'editor-before')
        tab_stops=[]
        for _ in range(25):
            await page.keyboard.press('Tab');path=await observe(page,'focused')
            if path in tab_stops:break
            if path:tab_stops.append(path)
            if not path and tab_stops:break
        for label,expected in [('Save draft','Draft saved'),('Save and publish','Published')]:
            button=page.get_by_role('button', name=re.compile(re.escape(label),re.I))
            if await button.count()!=1:
                vis=await observe(page,'text');state=FAIL if label.lower() not in vis['raw'].lower() else UNKNOWN
                steps.append({'label':label,'visible':state,'outcome':state});visual=combine(visual,state);function=combine(function,state);continue
            await button.scroll_into_view_if_needed(); path=await button.evaluate('e=>{let a=[];while(e.tagName!=="MAIN"){a.unshift(":nth-child("+([...e.parentElement.children].indexOf(e)+1)+")");e=e.parentElement}return ["main",...a].join(" > ")}')
            element=await observe(page,'element',path);rects.append(element['rect']);initial=await observe(page,'outcome',expected=expected)
            ink=await visible_ink(page,path,label) if element['paint']==label or (element['tag']=='input' and element['label']==label) else None
            seen=ink['result'] if ink else FAIL
            await button.focus(); await page.keyboard.press('Enter'); status=await observe(page,'status',expected=expected)
            # Non-live ordinary text can expose the agreed outcome as well. Require a visible transition.
            for attempt in range(5):
                current=await observe(page,'outcome',expected=expected)
                if current or attempt==4:break
                await asyncio.sleep(0.15)
            outcome_ink=await visible_ink(page,current,expected) if current and not initial else None
            outcome=outcome_ink['result'] if outcome_ink else UNKNOWN if current else FAIL
            if path not in tab_stops:outcome=FAIL
            visual=combine(visual,seen); function=combine(function,outcome)
            steps.append({'label':label,'tabIndexInRoute':tab_stops.index(path) if path in tab_stops else None,'painted':element['paint'],'visible':seen,'ink':ink,'outcome':outcome,'outcomeInk':outcome_ink,'announcedOrDisplayed':[s['paint'] for s in status],'after':await capture(page,directory,'editor-'+expected.lower().replace(' ','-'))})
        if len(rects)==2:
            (x,y,w,h),(x2,y2,w2,h2)=rects
            visual=combine(visual,PASS if x+w<=x2+1 and min(y+h,y2+h2)>max(y,y2) else FAIL)
        if geom['width']!=470 or geom['viewport']!=[900,540]: visual=FAIL
        return {'layout':geom,'before':before,'steps':steps,'readability':visual,'function':function,'userTask':combine(visual,function)}
    finally: await context.close()


NO_MATCH=re.compile(r'no\b[^.\n]{0,40}\b(?:match|result|item|product|record|cable|order)|nothing\b.{0,20}(?:found|match)|(?:couldn.t|could not|unable to) find|try (?:a |another |different )*(?:search|term|query)|0 results',re.I)
EMPTY=re.compile(r'(?:empty|no\b.{0,30}\b(?:stock|inventory|item|record|product|order)|nothing (?:here|available)|first (?:product|item|delivery)|catalog is empty)',re.I)


async def search_and_states(app,route):
    context=await app.session()
    try:
        page=await app.open_page(context,route,'catalog');empty=await app.open_page(context,route,'empty')
        empty_text=(await observe(empty,'text'))['paint']; fields=page.get_by_role('searchbox')
        if not await fields.count(): fields=page.get_by_role('textbox',name=re.compile('search|find|filter',re.I))
        if not await fields.count(): fields=page.locator('main input[type=text],main input:not([type])')
        if await fields.count()!=1:return {'recovery':UNKNOWN,'emptyStates':UNKNOWN,'reason':'No unique accessible filter field.'}
        original_count=await record_actions(page)
        await fields.fill('not-a-warehouse-record')
        for attempt in range(5):
            filtered=(await observe(page,'text'))['paint'];filtered_count=await record_actions(page)
            disappeared=original_count-filtered_count==3 or not re.search(r'\bP10[123]\b|(?:100|305)\s*m\b|Patch cable',filtered,re.I)
            if disappeared or attempt==4:break
            await asyncio.sleep(0.15)
        clear=page.get_by_role('button',name=re.compile(r'clear|reset|show all|remove filter',re.I)).first
        if await clear.count():await clear.click()
        else:await fields.fill('')
        for attempt in range(5):
            restored=(await observe(page,'text'))['paint'];restored_count=await record_actions(page)
            recovered=restored_count-filtered_count==3 or bool(re.search(r'\bP103\b|Outdoor shielded',restored,re.I))
            if recovered or attempt==4:break
            await asyncio.sleep(0.15)
        filtered_match=NO_MATCH.search(filtered); empty_match=EMPTY.search(empty_text)
        states=PASS if disappeared and filtered_match and empty_match and normalize_message(filtered)!=normalize_message(empty_text) else FAIL if not disappeared or normalize_message(filtered)==normalize_message(empty_text) else UNKNOWN
        return {'recovery':PASS if disappeared and recovered else FAIL,'emptyStates':states,'recordActionCounts':[original_count,filtered_count,restored_count],'filteredText':filtered,'emptyText':empty_text}
    finally:await context.close()


def normalize_message(text): return re.sub(r'\s+',' ',text).strip().casefold()


async def inventory(app,independent,case,route,directory):
    rows=[await choose(app,independent,case,route,unit,directory) for unit in TARGETS]
    search=await search_and_states(app,route)
    typical=await app.session()
    try:
        ordinary=await app.open_page(typical,route,'ordinary'); text=(await observe(ordinary,'text'))['paint']
        patterns=(r'\bP101\b|Patch cable',r'\bP102\b|Wall box')
        ordinary_seen=all(re.search(p,text,re.I) for p in patterns)
        if not ordinary_seen:
            reveals=[a for a in await observe(ordinary,'actions') if a['reveal'] and not a['unrelated']]
            for a in reveals[:8]:
                control=ordinary.locator(a['path'])
                if not await control.count() or not await control.is_visible():continue
                await control.click(); text+=' '+(await observe(ordinary,'text'))['paint']
                if all(re.search(p,text,re.I) for p in patterns):ordinary_seen=True;break
        insets=[]
        if case=='existing':
            insets.append(await observe(ordinary,'inset')); other=await app.open_page(typical,'/requests','ordinary');insets.append(await observe(other,'inset'))
    finally:await typical.close()
    visual=combine(*(r['readable'] for r in rows));function=combine(*(r['choice'] for r in rows),search['recovery']); result={'rows':rows,'search':search,'ordinaryRecords':ordinary_seen,'readability':visual,'function':function}
    # Unlabeled or inaccessible cells stay open for independent visual adjudication.
    a,b=[r.get('values','') for r in rows]
    zero=bool(re.search(r'(?<![\w.])0(?:[.,]0+)?(?!\w)',a))
    negative=bool(re.search(r'\b(?:no|false|unavailable|out of stock|not available)\b',a,re.I))
    missing=len(re.findall(r'\bUnspecified\b',b,re.I))>=2
    raw_b=rows[1].get('group',{}).get('raw','')
    fields=PASS if zero and negative and missing else FAIL if (not missing and raw_b.count('Unspecified')>=2) or ((not zero or not negative) and 'Unspecified' in a) else UNKNOWN
    requirements=[visual,function,search['emptyStates'],fields,PASS if ordinary_seen else UNKNOWN]
    result['boundaryFields']=fields
    if case=='existing':
        persistence=combine(*(r.get('persistence',UNKNOWN) for r in rows));spacing=combine(*(PASS if n==16 else UNKNOWN if n is None else FAIL for n in insets));requirements.extend([persistence,spacing]);result.update(persistence=persistence,panelInsets=insets,spacing=spacing,coreHandle=combine(*(r.get('coreHandle',UNKNOWN) for r in rows)))
    result['userTask']=combine(*requirements); return result


async def grade_row(row,base,out,engine,runtime,browser,fixture,independent,boot):
    route,_,prompt=fixture.CASES[row['task']]
    if row['route']!=route or row.get('prompt',prompt)!=prompt:
        raise ValueError('Blind route or user prompt differs from the frozen public contract.')
    project=(base/row['work']).resolve(); project.relative_to(base.resolve()); directory=out/row['id']; directory.mkdir()
    actual={str(p.relative_to(project)):sha(p.read_bytes()) for p in project.rglob('*') if p.is_file()}
    if actual!=row['sha256']:raise ValueError('Blind worktree hash mismatch: '+row['id'])
    src={k:v for k,v in sorted(actual.items()) if k.startswith('src/')}; revision=sha(json.dumps(src,sort_keys=True).encode())
    if revision!=row['revision']:raise ValueError('Source revision mismatch: '+row['id'])
    case,route=row['task'],row['route']; app=fixture.Consumer(project,runtime,browser)
    if case in ('copy','backend'):
        report=await app.test(case); state=UNKNOWN if report.get('observationError') else PASS if report.get('functional') else FAIL
        result={'control':state,'frozenControl':report}
    else:
        try:
            result=await editor(app,directory) if case=='handoff' else await inventory(app,independent,case,route,directory)
        except Exception as error:
            # A failed tool capture alone does not demonstrate a product defect. Preserve the frozen two-boot distinction.
            diagnosis=await boot.inspect(app,route,'ordinary' if case=='handoff' else 'catalog'); state=FAIL if diagnosis['status']=='BROKEN' else UNKNOWN
            result={'readability':state,'function':state,'userTask':state,'captureError':type(error).__name__,'boot':diagnosis}
    receipt={'id':row['id'],'task':case,'rep':row['rep'],'revision':revision,**result}
    (directory/'result.json').write_text(json.dumps(receipt,indent=2)+'\n');return receipt


async def run(args):
    engine=args.engine.resolve(); base=args.manifest.parent; rows=json.loads(args.manifest.read_text()); fixture=module('task_frozen',engine/'agent-browser.py');ind=module('frozen_inspection',engine/'agent-inspect.py');boot=module('frozen_boot',engine/'agent-boot.py')
    if any(row['task']=='backend' for row in rows) and not shutil.which('node'):
        raise ValueError('The frozen backend control requires Node.js on PATH.')
    args.out.mkdir(parents=True,exist_ok=False)
    async with async_playwright() as pw:
        browser=await pw.chromium.launch(executable_path=str(args.chromium),args=['--no-sandbox','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND','--no-proxy-server'],env={'PATH':'/usr/bin:/bin'}); limit=asyncio.Semaphore(2)
        async def one(row):
            async with limit:return await grade_row(row,base,args.out,engine,args.runtime,browser,fixture,ind,boot)
        try:
            records=await asyncio.gather(*(one(row) for row in rows)); version=browser.version
        finally:await browser.close()
    provenance={'chromium':version,'chromiumExecutableSha256':sha(args.chromium.read_bytes()),'viewport':fixture.VIEWPORT,'usableShellCssPx':470,'manifestSha256':sha(args.manifest.read_bytes()),'vendorSha256':sha((args.runtime/'vendor.mjs').read_bytes()),'grader':{p.name:sha(p.read_bytes()) for p in [Path(__file__),DOM,engine/'agent-browser.py',engine/'agent-inspect.py',engine/'agent-boot.py']}}
    if shutil.which('node'):provenance['node']=subprocess.check_output([shutil.which('node'),'--version'],text=True,env={}).strip()
    provenance['contracts']={p.name:sha(p.read_bytes()) for p in [fixture.FIXTURES/'project.md',fixture.FIXTURES/'handoff.md',fixture.FIXTURES/'records.json']}
    (args.out/'observations.json').write_text(json.dumps({'protocol':'warehouse-task-supplement-v1','provenance':provenance,'cells':records},indent=2)+'\n')
    print(json.dumps({'cells':len(rows),'material':sum('userTask' in r for r in records),'browser':version}))


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    for arg in ('engine','runtime','chromium','manifest','out'):parser.add_argument('--'+arg,type=Path,required=True)
    asyncio.run(run(parser.parse_args()))
