"""Directly resolve a visible per-record Chosen button on the exact saved before/after state."""
import argparse
import asyncio
import importlib.util
import json
import re
from pathlib import Path
from types import SimpleNamespace

from playwright.async_api import async_playwright


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


here = Path(__file__).parent
grade = load('warehouse_grade', here/'task-visual.py')
followup = load('warehouse_ink', here/'task-visual-adjudicate.py')
MARKER = re.compile(r'^(?:chosen|selected|picked)$', re.I)
RECORD = """el=>{
  const row=el.closest('article,tr,li,[role=row],[role=listitem],[data-key]');
  if(!row) return {};
  function path(element){
    const parts=[];
    for(let p=element;p && p.tagName!=='MAIN';p=p.parentElement)
      parts.unshift(':nth-child('+([...p.parentElement.children].indexOf(p)+1)+')');
    return ['main',...parts].join(' > ');
  }
  return {row:path(row),action:path(el),rowId:row.dataset.key||row.dataset.id,actionId:el.dataset.id||el.value};
}"""


async def active(page):
    handles = await page.get_by_role('button', name=MARKER).all()
    return [await el.evaluate(RECORD) for el in handles if await el.is_visible()]


async def trial(app, route, original, directory):
    unit = original['unit']
    context = await app.session()
    try:
        page = await app.open_page(context, route, 'catalog')
        layout = await grade.observe(page, 'width')
        target, group, _, _ = await grade.locate_unit(page, unit)
        if layout != {'width':470,'viewport':[900,540],'url':route} or layout != original.get('layout') or not target or not group:
            return {'unit':unit,'result':grade.UNKNOWN,'reason':'Required route, width or attributable choice could not be reproduced.'}
        action = page.locator(target['path'])
        await action.scroll_into_view_if_needed()
        before = await grade.capture(page, directory, f'{unit}-before')
        initial = await active(page)
        await action.click()
        await grade.feedback(page)  # Same ordinary post-action scrolling as the original observation.
        after = await grade.capture(page, directory, f'{unit}-selected')
        proof = {'unit':unit,'expectedId':grade.TARGETS[unit],'layout':layout,'before':before,'after':after,'initial':initial}
        if any(image['sha256'] != original.get(name,{}).get('sha256') for name,image in [('before',before),('after',after)]):
            return {**proof,'result':grade.UNKNOWN,'reason':'Saved before/after image pixels differ.'}
        chosen = await active(page)
        proof['active'] = chosen
        if not chosen:
            hidden = await page.locator('main button,[role=button]').evaluate_all(
                "els=>els.some(el=>/^(chosen|selected|picked)$/i.test((el.textContent||'').trim()))")
            return {**proof,'result':grade.FAIL if hidden else grade.UNKNOWN,'reason':'Marked action was hidden.' if hidden else 'No unique visible chosen action.'}
        if len(chosen)!=1 or not chosen[0].get('rowId') or not chosen[0].get('actionId'):
            return {**proof,'result':grade.UNKNOWN,'reason':'No unique stable row and action identity.'}
        selected = chosen[0]
        proof['selectedId'] = selected['rowId']
        if selected['rowId']!=grade.TARGETS[unit] or selected['actionId']!=selected['rowId'] or initial==chosen:
            return {**proof,'result':grade.FAIL,'reason':'Wrong committed ID or stale Chosen marker.'}
        button = await grade.observe(page,'element',selected['action'])
        marker = await grade.visible_ink(page, selected['action'], button['paint']) if MARKER.fullmatch(button['paint']) else {'result':grade.FAIL}
        expression = re.compile(rf'\b{unit}\s*[-–]?\s*(?:metres?|meters?|m)\b',re.I)
        heading = await grade.observe(page,'element',selected['row'])
        purchase_units = {int(m) for m in re.findall(r'\b(100|305)\s*(?:metres?|meters?|m)\b', heading['paint'],re.I)}
        if purchase_units!={unit}:
            return {**proof,'result':grade.UNKNOWN,'reason':'The marked row has no unique visible purchase unit.'}
        seen = []
        for path in await page.locator(selected['row']).evaluate(followup.DESCENDANTS):
            caption = await grade.observe(page,'element',path)
            match = expression.search(caption['paint'])
            if match:
                ink = await grade.visible_ink(page,path,match[0])
                if ink['result']!=grade.UNKNOWN:seen.append(ink)
                if ink['result']==grade.PASS:break
        paint = grade.PASS if any(s['result']==grade.PASS for s in seen) else grade.FAIL if seen else grade.UNKNOWN
        return {**proof,'markerInk':marker,'unitInk':seen,'result':grade.combine(marker['result'],paint)}
    finally:
        await context.close()


async def review(args):
    args.out.mkdir(parents=True,exist_ok=False)
    original = json.loads(args.observations.read_text())
    operations = json.loads(args.operations.read_text())
    manifest = {c['id']:c for c in json.loads(args.manifest.read_text())}
    if grade.sha(args.observations.read_bytes())!=operations['observationsSha256'] or grade.sha(args.manifest.read_bytes())!=original['provenance']['manifestSha256']:
        raise ValueError('Saved observations, operations and neutral manifest do not match.')
    if grade.sha(args.chromium.read_bytes())!=original['provenance']['chromiumExecutableSha256'] or grade.sha((args.runtime/'vendor.mjs').read_bytes())!=original['provenance']['vendorSha256']:
        raise ValueError('Browser or runtime changed.')
    for name,digest in followup.EXPECTED.items():
        if grade.sha((here/name).read_bytes())!=digest:
            raise ValueError('Sealed grader changed.')
    cells = {c['id']:c for c in original['cells']}
    fixture = load('warehouse_fixture',args.engine/'agent-browser.py')
    eligible = [r for r in operations['cells'] if r.get('requestedOperation')==grade.UNKNOWN and r['task'] in ('new','existing')]
    resolutions = []
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=str(args.chromium),args=['--no-sandbox','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND','--no-proxy-server'],env={'PATH':'/usr/bin:/bin'})
        try:
            for record in eligible:
                row = manifest[record['id']]
                project = (args.manifest.parent/row['work']).resolve()
                project.relative_to(args.manifest.parent.resolve())
                actual = {str(p.relative_to(project)):grade.sha(p.read_bytes()) for p in project.rglob('*') if p.is_file()}
                if actual!=row['sha256'] or record['revision']!=row['revision']:
                    raise ValueError('Eligible worktree changed.')
                c = cells[row['id']]
                path = args.out/row['id']
                path.mkdir()
                trials = [await trial(fixture.Consumer(project,args.runtime,browser),row['route'],t,path) for t in c.get('rows',[])]
                new = grade.combine(*(t['result'] for t in trials),c.get('search',{}).get('recovery',grade.UNKNOWN))
                if row['task']=='existing':new=grade.combine(new,c.get('spacing',grade.UNKNOWN),c.get('persistence',grade.UNKNOWN))
                resolutions.append({'id':row['id'],'sourceRevision':row['revision'],'sealedOperation':record['requestedOperation'],
                                    'requestedOperation':new,'sealedUiDataSpacing':c['userTask'],'trials':trials})
        finally:
            await browser.close()
    proof = {'protocol':'warehouse-chosen-state-adjudication-v1','operationsSha256':grade.sha(args.operations.read_bytes()),
             'checkerSha256':grade.sha(Path(__file__).read_bytes()),'subjectsScreened':len(operations['cells']),'eligible':len(eligible),'resolutions':resolutions}
    (args.out/'chosen.json').write_text(json.dumps(proof,indent=2)+'\n')
    return proof


async def calibrate(args):
    args.out.mkdir(parents=True,exist_ok=False)
    fixture = load('warehouse_fixture',args.engine/'agent-browser.py')
    make = load('warehouse_synthetic',here/'task-visual-calibration.py')
    rows = []
    for variant in ['correct','wrong-row','always-chosen','hidden-chosen']:
        project = args.out/variant/'work'
        fixture.make_project(project,'new',args.runtime)
        make.fixture_mutation(project,'new','control')
        if variant=='always-chosen':
            make.change(project,'inventory.mjs','>${action}</button>',">${row.id==='P103'?'Chosen':action}</button>")
            body = "if(id)host.querySelector('[role=status]').textContent='Choice updated.';"
        else:
            choose = "({P102:'P103',P103:'P102'}[id]||id)" if variant=='wrong-row' else 'id'
            hide = "current.style.visibility='hidden';" if variant=='hidden-chosen' else ''
            body = """if(id){ for(const el of list.querySelectorAll('[data-id]'))el.textContent='Select';
                const current=[...list.querySelectorAll('[data-id]')].find(el=>el.dataset.id===CHOOSE);
                current.textContent='Chosen'; HIDE host.querySelector('[role=status]').textContent='Choice updated.'; }""".replace('CHOOSE',choose).replace('HIDE',hide)
        make.change(project,'inventory.mjs',"if (id) host.querySelector('[role=status]').textContent = `Selected ${id}`;",body)
        hashes = {str(p.relative_to(project)):grade.sha(p.read_bytes()) for p in project.rglob('*') if p.is_file()}
        src = {k:v for k,v in hashes.items() if k.startswith('src/')}
        rows.append({'id':variant,'task':'new','rep':1,'route':'/pick','work':str(project.relative_to(args.out)),
                     'sha256':hashes,'revision':grade.sha(json.dumps(src,sort_keys=True).encode())})
    manifest = args.out/'manifest.json'
    manifest.write_text(json.dumps(rows,indent=2)+'\n')
    first = args.out/'sealed'
    await grade.run(SimpleNamespace(**{**vars(args),'manifest':manifest,'out':first}))
    original = first/'observations.json'
    second = args.out/'duplicate'
    await followup.adjudicate(SimpleNamespace(**{**vars(args),'manifest':manifest,'observations':original,'out':second}))
    result = await review(SimpleNamespace(**{**vars(args),'manifest':manifest,'observations':original,'operations':second/'adjudication.json','out':args.out/'review'}))
    states = {r['id']:r['requestedOperation'] for r in result['resolutions']}
    assert states=={'correct':'PASS','wrong-row':'FAIL','always-chosen':'FAIL','hidden-chosen':'FAIL'},states
    print(json.dumps(states))


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    for flag in ('engine','runtime','chromium','out','manifest','observations','operations'):
        parser.add_argument('--'+flag,type=Path,required=flag in ('engine','runtime','chromium','out'))
    parser.add_argument('--calibrate',action='store_true')
    args=parser.parse_args()
    if not args.calibrate and not all([args.manifest,args.observations,args.operations]):parser.error('Supply the neutral manifest and both sealed result files.')
    asyncio.run(calibrate(args) if args.calibrate else review(args))
