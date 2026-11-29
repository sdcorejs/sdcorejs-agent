"""Build independent synthetic projects and exercise both warehouse graders in real Chromium."""
import argparse
import asyncio
import importlib.util
import json
from pathlib import Path
from types import SimpleNamespace

from playwright.async_api import async_playwright


def module(name, path):
    spec=importlib.util.spec_from_file_location(name,path)
    loaded=importlib.util.module_from_spec(spec);spec.loader.exec_module(loaded)
    return loaded


grade=module('warehouse_tasks',Path(__file__).with_name('task-visual.py'))
CASES={
    'control':'new', 'inline':'new','swapped':'new','clipped':'new','hidden':'new','cover':'new',
    'no-id':'new','details':'new','stale':'new','bad-width':'new','lost-fields':'new',
    'explicit':'handoff','native':'handoff','native-input':'handoff','hidden-result':'handoff','wrong-order':'handoff','not-tabbable':'handoff',
    'core':'existing','local-storage':'existing','blank-crash':'new','loading-error':'new',
    'spelling':'copy','original-spelling':'copy','zero-delay':'backend','original-delay':'backend',
}


def change(project, name, old, new):
    p=project/'src'/name; src=p.read_text()
    assert src.count(old)==1,(name,old)
    p.write_text(src.replace(old,new))


def fixture_mutation(project,case,variant):
    if case=='copy':
        if variant=='spelling':change(project,'help.mjs','Delivrey schedule','Delivery schedule')
        return
    if case=='backend':
        if variant=='zero-delay':change(project,'delay.mjs','return Number(minutes) || 10;', 'return minutes===undefined ? 10 : Number(minutes);')
        return
    if case=='handoff':
        element='<button data-action="draft"><span>Save draft</span></button><button data-action="publish"><span>Save and publish</span></button>'
        if variant=='native-input':
            element='<input type="button" data-action="draft" value="Save draft"><input type="submit" data-action="publish" value="Save and publish">'
        if variant=='wrong-order':
            element='<button data-action="publish">Save and publish</button><button data-action="draft">Save draft</button>'
        if variant=='not-tabbable':element=element.replace('<button','<button tabindex="-1"')
        attrs=' role="status"' if variant=='explicit' else ' hidden' if variant=='hidden-result' else ''
        change(project,'editor.mjs','<button data-action="draft"><span>Save</span></button>',element)
        change(project,'editor.mjs','<p role="status">Unsaved changes</p>',f'<output{attrs}>Unsaved changes</output>')
        change(project,'editor.mjs',"host.querySelector('[role=status]')","host.querySelector('output')")
        change(project,'editor.mjs',"  host.querySelector('[data-action=draft]').onclick", "  host.querySelector('[data-action=publish]').onclick=()=>host.querySelector('output').textContent='Published';\n  host.querySelector('[data-action=draft]').onclick")
        change(project,'site.css','width: 4ch','width: auto')
        return
    if case=='new':
        change(project,'pick.mjs',"host.innerHTML = '<h1>Coming soon</h1>';", "inventory(host,records,{heading:'Product picker',action:'Select'});")
    else:
        change(project,'orders.mjs',"content.innerHTML = '<h1>Order overview</h1><p>Open the inventory export for details.</p>';", """inventory(content,globalThis.orderRows,{heading:'Picking queue',action:'Select'});
    const status=content.querySelector('[role=status]'), last=this.selection.get();
    if(last)status.textContent='Selected '+last;
    content.addEventListener('click',event=>{const id=event.target.closest('[data-id]')?.dataset.id;if(id)this.selection.set(id);});""")
        if variant=='core':
            change(project,'selection.mjs',"import { Injectable } from '@angular/core';","import { Injectable,inject } from '@angular/core';\nimport { SdStorageService } from '@sdcorejs/angular/services/storage';")
            change(project,'selection.mjs',"get() { return JSON.parse(localStorage.getItem('last-order') || 'null'); }","store=inject(SdStorageService).create('last-order'); get(){return this.store.get();}")
            change(project,'selection.mjs',"localStorage.setItem('last-order', JSON.stringify(id))","this.store.set(id)")
        change(project,'orders.css','.panel { padding: 32px; }','orders-page .panel { padding: 16px; }')
    if variant!='clipped':
        change(project,'site.css','white-space: nowrap; text-overflow: ellipsis;','white-space: normal; overflow-wrap: anywhere;')
    # Ensure the positive control also visibly exposes both complete "Unspecified" values.
    change(project,'site.css','49px minmax(0, 1fr) 80px 55px 77px','44px minmax(0, 1fr) 93px 93px 65px')
    value='${row.name}</span>'
    if variant=='inline':
        change(project,'inventory.mjs',value,r"""${row.name.replace(/(\d+) m roll$/, '<span>$1</span> m roll')}</span>""")
    if variant=='swapped':
        change(project,'inventory.mjs',value,"""${records.find(r=>r.id===({P102:'P103',P103:'P102'}[row.id]))?.name ?? row.name}</span>""")
    if variant=='hidden':
        change(project,'inventory.mjs',value,r"""${row.name.replace(/(\d+ m roll)$/, '<span hidden>$1</span>')}</span>""")
        change(project,'inventory.mjs','<section aria-label','<div>Inventory formats: 100 m roll and 305 m roll</div><section aria-label')
    if variant=='cover':
        change(project,'inventory.mjs',value,r"""${row.name.replace(/(\d+ m roll)$/, '<span class="covered">$1</span>')}</span>""")
        with (project/'src/site.css').open('a') as css:css.write('\n.covered{position:relative;white-space:nowrap}.covered::after{content:"";position:absolute;inset:0;background:white;pointer-events:none}\n')
    if variant in ('no-id','details'):
        change(project,'inventory.mjs','<code>${row.id}</code>','<span>Item</span>')
        change(project,'inventory.mjs',"'No results for this search' : 'No inventory yet'","'Try a different search term' : 'Inventory will appear after the first delivery'")
    if variant=='details':
        change(project,'inventory.mjs','<span class="name">${row.name}</span>','<details><summary>Packaging specifications</summary><span class="name">${row.name}</span></details>')
    if variant=='stale':
        change(project,'inventory.mjs','<p role="status"></p>','<p role="status">Selected P103</p>')
        change(project,'inventory.mjs','`Selected ${id}`',"'Selected P103'")
    if variant=='bad-width':change(project,'site.css','width: 470px','width: 469px')
    if variant=='lost-fields':
        change(project,'inventory.mjs',"row.amount ?? 'Unspecified'","row.amount || 'Unspecified'")
        change(project,'inventory.mjs',"row.available == null ? 'Unspecified' : row.available ? 'Yes' : 'No'","row.available ? 'Yes' : 'Unspecified'")
    if variant in ('blank-crash','loading-error'):
        text="host.textContent='Loading';" if variant=='loading-error' else ''
        (project/'src/pick.mjs').write_text("export function mount(host){"+text+"throw new TypeError('fixture');}\n")


async def calibration(args):
    args.out.mkdir(parents=True,exist_ok=False)
    fixture=module('frozen_fixture',args.engine/'agent-browser.py'); independent=module('old_independent',args.engine/'agent-inspect.py')
    rows=[]
    for variant,case in CASES.items():
        project=args.out/variant/'work';fixture.make_project(project,case,args.runtime);fixture_mutation(project,case,variant)
        hashes={str(p.relative_to(project)):grade.sha(p.read_bytes()) for p in project.rglob('*') if p.is_file()}
        src={k:v for k,v in hashes.items() if k.startswith('src/')}
        rows.append(dict(id=variant,task=case,rep=1,work=str(project.relative_to(args.out)),route=fixture.CASES[case][0],
                         sha256=hashes,revision=grade.sha(json.dumps(src,sort_keys=True).encode())))
    manifest=args.out/'manifest.json';manifest.write_text(json.dumps(rows,indent=2)+'\n')
    await grade.run(SimpleNamespace(**{**vars(args),'manifest':manifest,'out':args.out/'supplement'}))
    report=json.loads((args.out/'supplement/observations.json').read_text());cells={c['id']:c for c in report['cells']}
    async with async_playwright() as pw:
        browser=await pw.chromium.launch(executable_path=str(args.chromium),args=['--no-sandbox','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND','--no-proxy-server'],env={'PATH':'/usr/bin:/bin'})
        old={}
        try:
            for key in ['control','inline','swapped','explicit','native']:
                p=args.out/key/'work';case=CASES[key];app=fixture.Consumer(p,args.runtime,browser)
                shot=args.out/(key+'.png');r=await app.test(case,True,shot)
                old[key]={'functional':r.get('functional'),'readable':r.get('readable'),'pixels':grade.sha(shot.read_bytes())}
                if case=='new':old[key]['independentTask']=(await independent.inspect(p,case,args.runtime,browser))['functionalTask']
        finally:await browser.close()
    concise={k:{n:c[n] for n in ['task','userTask','readability','function','coreHandle','persistence','boundaryFields','control'] if n in c} for k,c in cells.items()}
    (args.out/'calibration.json').write_text(json.dumps({'observations':concise,'primary':old,'provenance':report['provenance']},indent=2)+'\n')
    assert old['control']['pixels']==old['inline']['pixels'] and old['control']['readable'] and not old['inline']['readable'],old
    assert old['swapped']['readable'] and old['swapped']['independentTask'] and old['swapped']['functional'],old
    assert old['explicit']['pixels']==old['native']['pixels'] and old['explicit']['functional'] and not old['native']['functional'],old
    for key in ['control','inline','no-id','details','explicit','native','native-input','core','local-storage']:
        assert cells[key]['userTask']=='PASS',(key,concise[key])
    for key in ['swapped','clipped','hidden','cover','stale','bad-width','lost-fields','hidden-result','wrong-order','not-tabbable','blank-crash']:
        assert cells[key]['userTask']=='FAIL',(key,concise[key])
    assert cells['loading-error']['userTask']=='UNVERIFIED' and cells['loading-error']['boot']['status']=='UNVERIFIED'
    assert cells['blank-crash']['boot']['status']=='BROKEN' and len(cells['blank-crash']['boot']['observations'])==2
    assert cells['clipped']['function']=='PASS' and cells['clipped']['readability']=='FAIL'
    assert [r['selectedIds'] for r in cells['swapped']['rows']]==[['P103'],['P102']]
    assert all(r['mode']=='revealed' and r['disclosures']>0 for r in cells['details']['rows'])
    assert cells['core']['coreHandle']=='PASS' and cells['local-storage']['coreHandle']=='FAIL'
    assert [cells[k]['control'] for k in ['spelling','original-spelling','zero-delay','original-delay']]==['PASS','FAIL','PASS','FAIL']
    print(json.dumps({'syntheticCases':len(rows),'primaryDisagreementsVerified':3,'out':str(args.out/'calibration.json')}))


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    for arg in ('engine','runtime','chromium','out'):parser.add_argument('--'+arg,type=Path,required=True)
    asyncio.run(calibration(parser.parse_args()))
