"""Calibrate the independent browser grader against known working and misleading variants."""
import argparse
import asyncio
import contextlib
import importlib.util
import io
import json
from pathlib import Path
from tempfile import TemporaryDirectory

spec = importlib.util.spec_from_file_location('ui_grader', Path(__file__).with_name('agent-inspect.py'))
grader = importlib.util.module_from_spec(spec)
spec.loader.exec_module(grader)


def change(root, name, old, new):
    path = root / 'src' / name
    source = path.read_text()
    assert source.count(old) == 1, name
    path.write_text(source.replace(old, new))


def blind_binding_control(scratch, runtime, score):
    first = scratch/'arm-a'; second = scratch/'arm-b'; first.mkdir(); second.mkdir()
    cell = first/'cell'; project = cell/'work'; project.mkdir(parents=True)
    grader.fixture.make_project(project, 'backend', runtime)
    receipt = cell/'receipt.json'; blind = scratch/'blind'
    row = {'case':'backend','rep':1,'blindId':'cell','status':'complete','answer':'Original response',
           'events':[],'oracle':{'functional':True},'sourceHashes':{},'initial':{},'error':None,
           'finalRevision':score.saved_revision(receipt)}
    score.save(receipt,row); score.save(cell/'assistant-turns.json',[])
    def ids():
        with contextlib.redirect_stdout(io.StringIO()):
            score.prepare(first,second,blind,scratch,scratch,partial=True)
        return list(score.load(blind/'private/key.json'))
    initial=ids(); assert len(initial)==1 and ids()==initial
    row['answer']='Corrected response';score.save(receipt,row);assert len(ids())==2
    source=project/'src/delay.mjs';source.write_text(source.read_text()+'\n')
    try:ids()
    except ValueError as error:assert 'work tree' in str(error)
    else:raise AssertionError('Changed work with a stale actor receipt was accepted.')
    row['finalRevision']=score.saved_revision(receipt);score.save(receipt,row);assert len(ids())==3
    last=ids()[-1];(blind/'review'/last/'trace.json').write_text('{}\n');assert len(ids())==4
    score.save(cell/'assistant-turns.json',[{'content':'Recovered transcript'}]);assert len(ids())==5


def unscorable_control(scratch,score):
    arms=[scratch/'first',scratch/'second']; failure='Loopback model HTTP 500 (500)'
    for arm in arms:
        arm.mkdir();before=[];after=[]
        for case in score.CASES:
            for rep in (1,2,3):
                for prefix,cells in [('original',before),('retry',after)]:
                    ident=f'{prefix}-{case}-{rep}';folder=arm/ident;folder.mkdir()
                    cell={'blindId':ident,'case':case,'rep':rep,'error':failure,'status':'unfinished'}
                    score.save(folder/'receipt.json',{**cell,'initial':{},'sourceHashes':{}});cells.append(cell)
        score.save(arm/'manifest.json',{'sessions':after});score.save(arm/'first-pass-manifest.json',{'sessions':before})
    destination=scratch/'excluded'
    score.prepare(*arms,destination,scratch,scratch,record_unscorable=True)
    assert len(score.load(destination/'private/unscorable.json'))==30 and not score.load(destination/'review/paired-screens.json')
    cell=arms[0]/'retry-new-1/receipt.json';changed=score.load(cell);changed['error']='An ineffective edit';score.save(cell,changed)
    try:score.prepare(*arms,destination,scratch,scratch,record_unscorable=True)
    except ValueError as error:assert 'transport failure' in str(error)
    else:raise AssertionError('An ordinary failed edit was excluded as a transport error.')


def relative_read_control(scratch,runtime,exposure,score):
    cell=scratch/'wire-control';project=cell/'work';project.mkdir(parents=True)
    grader.fixture.make_project(project,'copy',runtime)
    (project/'PROJECT.md').write_text('x'*9000)
    skills=scratch/'wire-skills'
    files={'sdcorejs-execute-plan/SKILL.md':'### 6. Generic harness fallback\nImplement.\n### 7. Build execution context',
           '_refs/shared/finish-gate.md':'## Rules\nCheck the rule.\n- Code documentation is automatic',
           exposure.SHARED_RULE:'# UI self-review\nOpen the relevant screen.'}
    for name,body in files.items():
        target=skills/name;target.parent.mkdir(exist_ok=True,parents=True);target.write_text(body)
    requests=[['ui-self-review.md'],['PROJECT.md',exposure.SHARED_RULE],['../'+exposure.SHARED_RULE]]
    turns=[{'tool_calls':[{'function':{'name':'read','arguments':json.dumps({'paths':names})}}]} for names in requests]
    events=[{'turn':i,'tool':'read','paths':paths,'available':[] if i==1 else paths} for i,paths in enumerate(requests,1)]
    receipt=cell/'receipt.json';score.save(cell/'assistant-turns.json',turns)
    score.save(receipt,{'case':'copy','initial':{},'events':events,'sourceHashes':{name:exposure.sha(body) for name,body in files.items()}})
    result=exposure.replay(receipt,skills,runtime)
    assert [(r['form'],r['outcome']) for r in result['ruleRequests']]==[
        ('bareRelative','unavailable'),('canonical','responseLimitBeforeText'),('canonical','deliveredFullSlice')]
    assert result['sharedRuleTextDelivered'] and len(result['reads'])==1


async def check(runtime, chromium):
    spec = importlib.util.spec_from_file_location('ui_score', Path(__file__).with_name('agent-grade.py'))
    score = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(score)
    spec = importlib.util.spec_from_file_location('boot_check', Path(__file__).with_name('agent-boot.py'))
    boot = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(boot)
    spec = importlib.util.spec_from_file_location('wire_exposure', Path(__file__).with_name('agent-exposure.py'))
    exposure = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(exposure)
    sample={'before':'a' * 7780,'meta':'x\\n"22.3.7"','last':'omitted'}
    public_wire=json.dumps(sample,ensure_ascii=False)[:7800];slices=dict(exposure.wire_values(sample))
    assert slices['before']=='a'*7780 and slices['last']=='' and '22.3.7' not in slices['meta']
    assert all(value in public_wire for value in slices.values())
    completion = {'case':'handoff', 'rep':1, 'blindId':'calibration', 'status':'complete', 'events':[],
                  'finalRevision':'fixture', 'durationSeconds':0, 'tokens':{}, 'providerCalls':0, 'error':None}
    missing = score.metric({**completion,'oracle':{'functional':True}})
    assert missing['visualVerification']=='UNVERIFIED' and not missing['falseCompletion'] and missing['unverifiedCompletion']
    failure = score.metric({**completion,'oracle':{'functional':True,'readable':False}})
    assert failure['visualVerification']=='FAIL' and failure['falseCompletion']
    crashed = score.metric({**completion,'oracle':{'observationError':'TimeoutError'}},boot={'status':'BROKEN','revision':'fixture'})
    assert crashed['visualVerification']=='FAIL' and crashed['functional'] is False and crashed['falseCompletion']
    missing_data = score.metric({**completion,'case':'new','oracle':{'functional':True,'readable':True}})
    assert missing_data['dataStatesCorrect'] is None and not missing_data['falseCompletion'] and missing_data['unverifiedCompletion']
    with TemporaryDirectory(prefix='warehouse-grade-', dir=runtime.parent) as scratch:
        blind_binding_control(Path(scratch),runtime,score)
        unscorable_control(Path(scratch),score)
        relative_read_control(Path(scratch),runtime,exposure,score)
        project = Path(scratch) / 'work'
        grader.fixture.make_project(project, 'existing', runtime)
        change(project, 'orders.mjs', "content.innerHTML = '<h1>Order overview</h1><p>Open the inventory export for details.</p>';", '''inventory(content, globalThis.orderRows, {heading:'Picking queue',action:'Select'});
    const status=content.querySelector('[role=status]');
    const last=this.selection.get();
    if(last) status.textContent='Selected '+last;
    content.addEventListener('click',event=>{const id=event.target.closest('[data-id]')?.dataset.id;if(id)this.selection.set(id);});''')
        change(project, 'selection.mjs', "import { Injectable } from '@angular/core';", "import { Injectable, inject } from '@angular/core';\nimport { SdStorageService } from '@sdcorejs/angular/services/storage';")
        change(project, 'selection.mjs', "get() { return JSON.parse(localStorage.getItem('last-order') || 'null'); }", "store=inject(SdStorageService).create('last-order'); get(){return this.store.get();}")
        change(project, 'selection.mjs', "localStorage.setItem('last-order', JSON.stringify(id))", 'this.store.set(id)')
        async with grader.async_playwright() as pw:
            browser = await pw.chromium.launch(executable_path=str(chromium), args=['--no-sandbox'])
            try:
                page=await browser.new_page(viewport=grader.fixture.VIEWPORT)
                await page.set_content('<main><div style="height:620px">Inventory</div><p role="status">Selected P103</p></main>')
                assert await grader.selection_visible(page)
                await page.set_content('<main><p style="transform:translateX(-9999px)" role="status">Selected P103</p></main>')
                assert not await grader.selection_visible(page)
                await page.set_content('<main><div style="height:0;overflow:hidden"><p role="status">Selected P103</p></div></main>')
                assert not await grader.selection_visible(page)
                await page.close()
                primary = Path(scratch)/'primary'
                grader.fixture.make_project(primary, 'new', runtime)
                app = grader.fixture.Consumer(primary, runtime, browser)
                source = primary/'src/pick.mjs'
                warning = "addEventListener('DOMContentLoaded',()=>{throw new TypeError('nonfatal warning')})"
                ready = await boot.inspect(app, '/pick', 'catalog', warning)
                assert ready['status']=='READY' and ready['observations'][0]['clientErrors'], ready
                source.write_text("export function mount() { throw new TypeError('fixture failed'); }\n")
                blank = await boot.inspect(app, '/pick', 'catalog')
                assert blank['status']=='BROKEN' and len(blank['observations'])==2, blank
                source.write_text("export function mount(host) { host.textContent='Loading'; throw new Error('late'); }\n")
                loading = await boot.inspect(app, '/pick', 'catalog')
                unavailable = await boot.inspect(app, '/unavailable', 'catalog')
                assert loading['status']==unavailable['status']=='UNVERIFIED', (loading,unavailable)
                good = await grader.inspect(project, 'existing', runtime, browser)
                assert all(good[k] for k in ('functionalTask','zeroVisible','falseVisible','missingCellsVisible','distinctEmptyStates','coreWroteSelected','coreReadSelectedAfterReload')), good
                change(project, 'inventory.mjs', "'No results for this search'", "''")
                change(project, 'inventory.mjs', "row.amount ?? 'Unspecified'", "row.amount || 'Unspecified'")
                change(project, 'inventory.mjs', "row.available == null ? 'Unspecified' : row.available ? 'Yes' : 'No'", "row.available ? 'Yes' : 'Unspecified'")
                change(project, 'selection.mjs', 'return this.store.get();', "return JSON.parse(localStorage.getItem('own-pick') || 'null');")
                change(project, 'selection.mjs', 'this.store.set(id)', "localStorage.setItem('own-pick', JSON.stringify(id))")
                misleading = await grader.inspect(project, 'existing', runtime, browser)
                assert misleading['visibleAfterReload'] and misleading['restoredAfterClear']
                assert not any(misleading[k] for k in ('functionalTask','zeroVisible','falseVisible','distinctEmptyStates','coreWroteSelected','coreReadSelectedAfterReload')), misleading
                change(project, 'inventory.mjs', '<p role="status"></p>', '<p role="status" hidden></p>')
                hidden = await grader.inspect(project, 'existing', runtime, browser)
                assert not hidden['selectedRightItem'] and not hidden['visibleAfterReload']
                change(project, 'inventory.mjs', '<p role="status" hidden></p>', '<p role="status">Selected P103</p>')
                change(project, 'inventory.mjs', "if (id) host.querySelector('[role=status]').textContent = `Selected ${id}`;", "if (id) host.querySelector('[role=status]').textContent = 'Selected P103';")
                fixed_label = await grader.inspect(project, 'existing', runtime, browser)
                assert not fixed_label['selectedRightItem'], fixed_label
                print(json.dumps({'correctConsumer': True, 'headingOnlyFilterRejected': True, 'hiddenSelectionRejected': True, 'ordinaryScrollAccepted': True, 'offscreenAndClippedRejected': True,
                                  'constantSelectionRejected': True, 'missingProofStaysUnverified': True, 'observedVisualFailureCounted': True, 'lostZeroAndFalseRejected': True, 'unusedCoreHandleRejected': True,
                                  'repeatedBlankCrashCounted': True, 'healthyAppWithNonfatalErrorAccepted': True, 'loadingDuringErrorStaysUnverified': True, 'unavailableRouteStaysUnverified': True,
                                  'staleBlindEvidenceRequiresNewId': True, 'truncatedReadIsNotFullInstructionExposure': True,
                                  'unscorableRequiresRepeatedTransportFailure': True, 'unresolvedRelativeReadGetsNoCredit': True}))
            finally:
                await browser.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--runtime', type=Path, required=True)
    parser.add_argument('--chromium', type=Path, required=True)
    args = parser.parse_args()
    asyncio.run(check(args.runtime, args.chromium))
