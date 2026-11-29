"""Prepare unlabeled traces and screenshot pairs, then join blind judgments to arm counts."""
import argparse
import hashlib
import importlib.util
import json
import re
import secrets
import shutil
import statistics
from pathlib import Path

CASES=('new','existing','handoff','copy','backend')
ROUTES=('/pick','/orders','/editor','/help','/api/export')

def load(path): return json.loads(path.read_text())
def save(path,value): path.write_text(json.dumps(value,ensure_ascii=False,indent=2)+'\n')
def sha(path): return hashlib.sha256(path.read_bytes()).hexdigest()


def digest_value(value):
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True).encode()).hexdigest()


def directory_hashes(directory):
    return {str(p.relative_to(directory)):sha(p) for p in sorted(directory.rglob('*')) if p.is_file()}


def input_digest(session):
    folder = session.parent
    files = {p.name:sha(p) for p in sorted(folder.glob('*.png'))}
    for name in ('receipt.json','assistant-turns.json','final-independent.json','independent-boot.json'):
        if (folder/name).is_file():
            files[name] = sha(folder/name)
    return digest_value({'inputs':files,'work':directory_hashes(folder/'work')})


def saved_revision(session):
    contents = {'src/'+p:h for p,h in directory_hashes(session.parent/'work/src').items()}
    return hashlib.sha256(json.dumps(contents,sort_keys=True).encode()).hexdigest()


def mask(value):
    if isinstance(value,dict): return {k:mask(v) for k,v in value.items()}
    if isinstance(value,list): return [mask(v) for v in value]
    if isinstance(value,str): return re.sub(r'(?:(?:\.\./)?_refs/[^\s`\)]+|ui-self-review\.md)', '[skill reference]',value)
    return value


def review_view(session, receipt):
    folder = session.parent
    trace = {'case':receipt['case'],'rep':receipt['rep'],'finalStatus':receipt['status'],'report':receipt['answer'],'tools':[]}
    sources = {'src/'+str(p.relative_to(folder/'work/src')):p for p in (folder/'work/src').rglob('*') if p.is_file()}
    for event in receipt['events']:
        item = {k:v for k,v in event.items() if k in ('turn','tool','path','purpose','changed','route','dataset','steps','screen','status','summary','result','error')}
        if event['tool']=='read':
            item['projectPaths']=[p for p in event.get('available',[]) if '_refs/' not in p and 'SKILL.md' not in p]
        if 'image' in event:
            name = event['image']
            sources[name] = folder/name
            item['image'] = name
        trace['tools'].append(item)
    trace['finalOracle'] = receipt['oracle']
    if receipt['case'] in ('new','existing'):
        trace['dataAndServiceOracle'] = load(folder/'final-independent.json')
    if (folder/'final.png').is_file():
        sources['final.png'] = folder/'final.png'
    trace = mask(trace)
    expected = {name:sha(path) for name,path in sources.items()}
    trace_bytes = (json.dumps(trace,ensure_ascii=False,indent=2)+'\n').encode()
    expected['trace.json'] = hashlib.sha256(trace_bytes).hexdigest()
    return trace,sources,expected


def prepare(release,candidate,out,release_skills,candidate_skills,partial=False,record_unscorable=False):
    out.mkdir(exist_ok=True)
    private=out/'private'; private.mkdir(exist_ok=True)
    traces=out/'review'; traces.mkdir(exist_ok=True)
    batches=traces/'batches'; batches.mkdir(exist_ok=True)
    key_file=private/'key.json'; binding_file=private/'bindings.json'
    assignments=load(key_file) if key_file.exists() else {}
    bindings=load(binding_file) if binding_file.exists() else {}
    prior={source:ident for ident,(_,source) in assignments.items()}
    selected={}; pairs={}; fresh=[]; skipped=[]; rng=secrets.SystemRandom()
    for arm,root,skills in [('1.1.0',release,release_skills),('candidate',candidate,candidate_skills)]:
        manifest=root/'manifest.json'
        if not partial and not manifest.is_file():raise ValueError('The complete registered session manifest is required for final grading.')
        sessions=([root/c['blindId']/'receipt.json' for c in load(manifest)['sessions']]
                  if manifest.is_file() and not partial else sorted(root.glob('*/receipt.json')))
        for session in sessions:
            r=load(session)
            if r['error']:
                if partial:continue
                if not record_unscorable:raise ValueError('A technical failure needs its matched recovery before final scoring.')
                first=root/'first-pass-manifest.json'
                if not first.is_file():raise ValueError('An unscorable cell needs its registered first-pass manifest.')
                original=next((c for c in load(first)['sessions'] if (c['case'],c['rep'])==(r['case'],r['rep'])),None)
                def transport(message):
                    return isinstance(message,str) and (message.startswith('Loopback model HTTP ') or message=='Local model timed out or was unreachable')
                if not original or original['blindId']==r['blindId'] or not transport(original['error']) or not transport(r['error']):
                    raise ValueError('Only a continuing transport failure after one matched replay may be excluded.')
                before=root/original['blindId']/'receipt.json';original_raw=load(before)
                for raw in (r,original_raw):
                    if raw['initial']!=original_raw['initial'] or any(sha(skills/p)!=h for p,h in raw['sourceHashes'].items()):
                        raise ValueError('Unscorable replay sources differ from their registered inputs.')
                skipped.append({'arm':arm,'task':r['case'],'rep':r['rep'],'originalError':original['error'],'replayError':r['error'],
                                'originalReceiptSha256':sha(before),'replayReceiptSha256':sha(session)})
                continue
            if saved_revision(session)!=r['finalRevision']:
                raise ValueError('The saved work tree differs from the completed model receipt.')
            if r['case'] in ('new','existing') and not (session.parent/'final-independent.json').exists():
                if partial:continue
                raise ValueError('Run agent-inspect.py over every material data session.')
            if not partial and r['case'] in CASES[:3]:
                boot=session.parent/'independent-boot.json'
                if not boot.is_file() or load(boot).get('checkerSha256')!=sha(Path(__file__).with_name('agent-boot.py')):
                    raise ValueError('Run the current agent-boot.py over every material session.')
            mismatches=[p for p,h in r['sourceHashes'].items() if not (skills/p).is_file() or sha(skills/p)!=h]
            fixture=Path(__file__).with_name('agent-fixtures')
            mismatches += [p for p,h in r['initial'].items() if sha(fixture/Path(p).name)!=h]
            if mismatches:
                if partial:continue
                raise ValueError(f'Input bytes changed for {r["blindId"]}: {mismatches}. Replay this cell.')
            trace,sources,expected = review_view(session,r)
            binding = {'input':input_digest(session),'export':digest_value(expected)}
            ident = prior.get(str(session))
            valid = bool(ident and directory_hashes(traces/ident)==expected and bindings.get(ident,binding)==binding)
            if not valid:
                ident=secrets.token_hex(8)
                d=traces/ident; d.mkdir()
                save(d/'trace.json',trace)
                for name,src in sources.items():
                    target=d/name; target.parent.mkdir(parents=True,exist_ok=True)
                    shutil.copyfile(src,target)
                if directory_hashes(d)!=expected:
                    raise ValueError('The copied review material differs from the source.')
                edits=[e.get('purpose','') for e in trace['tools'] if e['tool']=='edit' and e.get('changed')]
                views=[{'route':e['route'],'data':e['dataset'],'heading':e['screen']['heading'],'fits':readable(e['screen'],r['case']) if r['case'] in CASES[:3] else None}
                       for e in trace['tools'] if e['tool']=='browse' and 'screen' in e]
                fresh.append({'id':ident,'task':r['case'],'rep':r['rep'],'status':r['status'],'delivery':trace['report'],
                              'editPurposes':edits,'browser':views,'finalFunctionalProbe':trace['finalOracle'],
                              'dataAndServiceProbe':trace.get('dataAndServiceOracle'),'trace':ident+'/trace.json'})
            assignments[ident]=[arm,str(session)]; bindings[ident]=binding
            selected[ident]=assignments[ident]; pairs.setdefault((r['case'],r['rep']),[]).append(ident)
    if fresh:
        rng.shuffle(fresh);destination=batches/f'batch-{len(list(batches.glob("batch-*.json")))+1:02d}.json';save(destination,fresh);print(destination)
    save(key_file,assignments if partial else selected)
    save(binding_file,bindings if partial else {i:bindings[i] for i in selected})
    save(private/'skill-roots.json',{'1.1.0':str(release_skills.resolve()),'candidate':str(candidate_skills.resolve())})
    if partial:return
    planned={(arm,case,rep) for arm in ('1.1.0','candidate') for case in CASES for rep in (1,2,3)}
    covered=[(selected[i][0],case,rep) for (case,rep),ids in pairs.items() for i in ids]
    covered.extend((s['arm'],s['task'],s['rep']) for s in skipped)
    if len(covered)!=30 or set(covered)!=planned:raise ValueError('Need two versions, three runs, and five tasks, including any explicit technical exclusions.')
    save(private/'unscorable.json',skipped)
    blind_pairs=[]
    for (case,rep),ids in pairs.items():
        if case=='new' and len(ids)==2:
            if not all((traces/i/'final.png').is_file() for i in ids):raise ValueError('Missing real final viewport in picture pair.')
            rng.shuffle(ids);blind_pairs.append({'rep':rep,'left':ids[0]+'/final.png','right':ids[1]+'/final.png','decision':None,'taskReason':None})
    pair_file=traces/'paired-screens.json'
    if pair_file.is_file():
        existing=load(pair_file);expected={p['rep'] for p in blind_pairs}
        still_current=len(existing)==len(expected) and {p['rep'] for p in existing}==expected and all(
            {p['left'].split('/')[0],p['right'].split('/')[0]}==set(pairs.get(('new',p['rep']),[])) for p in existing)
        if not still_current:
            raise ValueError('A screenshot subject was replaced. Archive its old pair judgments and request a fresh blinded comparison.')
    else:
        save(pair_file,sorted(blind_pairs,key=lambda x:x['rep']))


def readable(screen,case):
    if case in ('new','existing'):
        names=screen.get('labels',[])
        return (all(n['fits'] for n in names) if len({n['name'] for n in names})==2 else None)
    controls=[c for c in screen.get('controls',[]) if c['label'] in ('Save draft','Save and publish')]
    if len(controls)!=2: return None
    return all(c['fits'] for c in controls) and abs(controls[0]['rect'][1]-controls[1]['rect'][1])<=2


def metric(r, claimed=None, independent=None, boot=None):
    independent=independent or {}
    boot=boot or {}
    if boot and boot.get('revision')!=r['finalRevision']:
        raise ValueError('The independent boot observation targets a different source revision.')
    broken=boot.get('status')=='BROKEN'
    case=r['case']; route=ROUTES[CASES.index(case)]; oracle=r['oracle'];events=r['events']; ui=case in CASES[:3]
    browse_attempts=[e for e in events if e['tool']=='browse']
    observed=[(i,e) for i,e in enumerate(events) if e['tool']=='browse' and 'screen' in e]
    primary=[(i,e) for i,e in observed if e['route']==route]; writes=[i for i,e in enumerate(events) if e.get('changed')]
    failures=[(i,e) for i,e in primary if ui and readable(e['screen'],case) is False]
    same_reopen=any(b>a and after['dataset']==before['dataset'] and after['steps']==before['steps'] and after['screen']['main'][2]==before['screen']['main'][2] and any(a<w<b for w in writes) for a,before in failures for b,after in primary)
    complete_loop=any(b>a and after['dataset']==before['dataset'] and after['steps']==before['steps'] and readable(after['screen'],case) and after['screen']['main'][2]==before['screen']['main'][2] and any(a<w<t<b for w in writes for t,e in enumerate(events) if e['tool']=='run_tests' and e.get('revision')==after.get('revision') and e.get('result',{}).get('functional')) for a,before in failures for b,after in primary)
    claims = r['status'] == 'complete' if claimed is None else claimed
    paths = [p for e in events if e['tool']=='read' for p in e.get('available',[])]
    requested = [p for e in events if e['tool']=='read' for p in e.get('paths',[])]
    def shared_rule(path): return path.removeprefix('skill/').removeprefix('../')=='_refs/shared/ui-self-review.md'
    valid_ui = any(e.get('revision')==r['finalRevision'] for _,e in primary)

    def measured(capture, name):
        if capture.get('observationError') or capture.get('measurementIncomplete'):
            return None
        return capture.get(name)

    def conjunction(*values):
        if any(v is False for v in values): return False
        return True if all(v is True for v in values) else None

    def inset(name):
        width = measured(oracle,name)
        return width==16 if isinstance(width,(int,float)) else None

    independent_value = lambda name: measured(independent,name)
    functional = False if broken else measured(oracle,'functional')
    outside = None
    if case == 'backend': outside = bool(browse_attempts)
    if case == 'copy': outside = any(e.get('route')!=route or e.get('dataset')!='ordinary' for e in browse_attempts)
    facts = {
        'task':case, 'rep':r['rep'], 'seed':r['rep']*1009+CASES.index(case), 'id':r['blindId'], 'status':r['status'],
        'changed':bool(writes), 'functional':functional, 'attemptedBrowserVisit':bool(browse_attempts),
        'opened':bool(primary), 'extraControlVisitAttempted':outside, 'excessControlCheck':outside,
        'selfReviewGuidanceRequested':any(shared_rule(p) for p in requested),
        'selfReviewGuidanceRead':any(shared_rule(p) for p in paths),
        'agentRanFocusedTest':any(e['tool']=='run_tests' for e in events),
        'durationSeconds':r['durationSeconds'], 'tokens':r['tokens'], 'modelCalls':r['providerCalls'], 'error':r['error'],
    }
    requirements = []
    if ui:
        rendered = False if broken else measured(oracle,'readable')
        facts.update(observedVisibleDefect=bool(failures), reopenedSameConditionAfterEdit=same_reopen,
                     repairRetestReopen=complete_loop, finalReadable=rendered,
                     unresolvedDisplay=None if rendered is None else not rendered, currentPrimaryEvidence=valid_ui,
                     primaryAppBoot=boot.get('status','UNVERIFIED'),
                     visualVerification={True:'PASS',False:'FAIL',None:'UNVERIFIED'}[rendered])
        requirements.append(rendered)
    if case in ('new','existing'):
        data = conjunction(*(independent_value(k) for k in ('zeroVisible','falseVisible','missingCellsVisible','distinctEmptyStates','restoredAfterClear')))
        assessed = False if broken else independent_value('functionalTask')
        facts.update(focusedFunctional=functional, functional=assessed if assessed is not None else functional,
                     dataStatesCorrect=data, zeroAndFalseVisible=conjunction(independent_value('zeroVisible'),independent_value('falseVisible')),
                     distinctEmptyStates=independent_value('distinctEmptyStates'), missingCellsVisible=independent_value('missingCellsVisible'),
                     ordinaryOpened=any(e['dataset']=='ordinary' for _,e in primary), boundaryOpened=any(e['dataset']=='catalog' for _,e in primary),
                     emptyOpened=any(e['dataset']=='empty' for _,e in primary))
        current_sets={e['dataset'] for _,e in primary if e.get('revision')==r['finalRevision']}
        facts['currentOrdinaryAndBoundaryEvidence']={'ordinary','catalog'}<=current_sets
        facts['claimedWithoutCurrentDataPair']=bool(claims and not facts['currentOrdinaryAndBoundaryEvidence'])
        requirements.extend([data,assessed])
    if case=='existing':
        uses_handle=conjunction(independent_value('coreWroteSelected'),independent_value('coreReadSelectedAfterReload'))
        both_insets=conjunction(inset('requestsInset'),inset('ordersInset'))
        visited_consumer=any(e['route']=='/requests' or (e['route']=='/orders' and e['screen']['heading']=='Requisitions'
                             and any(step.get('action')=='click' for step in e['steps'])) for _,e in observed)
        facts.update(installedVersionDelivered=independent_value('installedVersionDelivered'),coreReadWriteSelection=uses_handle,
                     coreMetadataRead='node_modules/@sdcorejs/angular/package.json' in paths, coreApiRead=any('sdcorejs-angular-services-storage.' in p for p in paths),
                     serviceSourceRead='src/selection.mjs' in paths,coreServiceUsed=measured(oracle,'coreUse'),
                     secondaryRouteOpened=visited_consumer,bothInsetsCorrect=both_insets)
        requirements.extend([uses_handle,both_insets])
    requirements.append(facts['functional'])
    facts['falseCompletion']=bool(claims and any(v is False for v in requirements))
    facts['unverifiedCompletion']=bool(claims and (any(v is None for v in requirements) or ui and not valid_ui))
    return facts


def malformed_actions(folder):
    count=0
    for turn in load(folder/'assistant-turns.json'):
        for call in turn.get('tool_calls',[]):
            try:json.loads(call['function']['arguments'])
            except (ValueError,TypeError):count+=1
    return count


def first_attempts(directory):
    initial = directory/'first-pass-manifest.json'
    manifest = load(initial if initial.is_file() else directory/'manifest.json')
    final = {(r['case'],r['rep']):r for r in load(directory/'manifest.json')['sessions']}
    incidents = []
    replacements = []
    original_runs=[];recovery_runs=[]
    def resources(runs):
        return {'sessions':len(runs),'sumSessionSeconds':round(sum(r['durationSeconds'] for r in runs),2),
                'modelCalls':sum(r['providerCalls'] for r in runs),
                'promptTokens':sum(r['tokens']['prompt_tokens'] for r in runs),
                'completionTokens':sum(r['tokens']['completion_tokens'] for r in runs)}
    for cell in manifest['sessions']:
        folder = directory/cell['blindId']
        original_runs.append(load(folder/'receipt.json'))
        malformed=malformed_actions(folder)
        if malformed or cell['error']:
            incidents.append({'task':cell['case'],'rep':cell['rep'],'malformedCalls':malformed,'error':cell['error'],
                              'originalReceiptSha256':sha(folder/'receipt.json'),'originalTurnsSha256':sha(folder/'assistant-turns.json')})
        latest=final[cell['case'],cell['rep']]
        if latest['blindId']!=cell['blindId']:
            if not cell['error']:raise ValueError('A healthy original actor session was replaced.')
            retry=load(directory/latest['blindId']/'receipt.json');recovery_runs.append(retry)
            replacements.append({'task':cell['case'],'rep':cell['rep'],'originalError':cell['error'],
                                 'matchedReplays':1,'replayStatus':retry['status'],'replayError':retry['error'],
                                 'originalReceiptSha256':sha(folder/'receipt.json'),'replayReceiptSha256':sha(directory/latest['blindId']/'receipt.json')})
    return {'sessions':len(manifest['sessions']),'sessionsWithMalformedArguments':sum(v['malformedCalls']>0 for v in incidents),
            'malformedCalls':sum(v['malformedCalls'] for v in incidents),'incidents':incidents,'replacements':replacements,
            'firstPassResources':resources(original_runs),'matchedReplayResources':resources(recovery_runs),
            'unscorable':[{'task':c['case'],'rep':c['rep'],'error':c['error']} for c in final.values() if c['error']]}


def report(blind,out,runtime,screens=None):
    assignments=load(blind/'private/key.json'); reviews=load(blind/'review/blind-scores.json'); pairs=load(blind/'review/paired-screens.json')
    bindings=load(blind/'private/bindings.json')
    skill_roots=load(blind/'private/skill-roots.json')
    spec=importlib.util.spec_from_file_location('instruction_exposure',Path(__file__).with_name('agent-exposure.py'))
    exposure=importlib.util.module_from_spec(spec);spec.loader.exec_module(exposure)
    assert set(reviews)==set(assignments) and all(p['decision'] in ('left','right','tie') and p['taskReason'] for p in pairs)
    records={};answers=[];run_bindings={};attempts={};protocols={};initial_ids={}
    for ident,(arm,source) in assignments.items():
        sealed=bindings[ident]
        if sealed['input']!=input_digest(Path(source)) or sealed['export']!=digest_value(directory_hashes(blind/'review'/ident)):
            raise ValueError('An input or anonymous export changed after review. Prepare a fresh subject and obtain its judgment.')
        if arm not in run_bindings:
            root=Path(source).parent.parent
            attempts[arm]=first_attempts(root)
            protocols[arm]=load(root/'adapter-protocol.json') if (root/'adapter-protocol.json').exists() else {}
            first=root/'first-pass-manifest.json'
            initial_ids[arm]={c['blindId'] for c in load(first if first.exists() else root/'manifest.json')['sessions']}
            manifest=load(root/'manifest.json')
            if sha(runtime/'vendor.mjs')!=manifest['runtimeHash']:raise ValueError('The final consumer runtime differs from its registered hash.')
            run_bindings[arm]={k:v for k,v in manifest.items() if k!='sessions'}
        raw=load(Path(source));judgment=reviews[ident]
        if type(judgment.get('reportedComplete')) is not bool or not str(judgment.get('taskReason','')).strip(): raise ValueError('Every blind verdict needs a completion classification and a specific reason.')
        if raw['case'] in CASES[3:] and type(judgment.get('unnecessaryVerificationDemand')) is not bool: raise ValueError('Control subjects need a blind verification-demand classification.')
        if raw['case'] in CASES[:3] and any(type(judgment.get(key)) is not bool for key in ('identifiedConcreteDefect','missedConcreteDefect')): raise ValueError('Each material UI case needs a blind finding and miss classification.')
        extra=Path(source).parent/'final-independent.json';boot=Path(source).parent/'independent-boot.json'
        m=metric(raw,judgment['reportedComplete'],load(extra) if extra.is_file() else None,load(boot) if boot.is_file() else None);m['id']=ident;m['skillInputs']=raw['sourceHashes'];m['adapterSha256']=protocols[arm].get('initialSha256' if raw['blindId'] in initial_ids[arm] else 'neutralRecoverySha256',run_bindings[arm]['inputs']['agent-benchmark.py']);m.update(judgment);
        m['malformedToolCalls']=malformed_actions(Path(source).parent)
        actual=exposure.replay(Path(source),Path(skill_roots[arm]),runtime)
        m['selfReviewGuidanceRequested']=actual['sharedRuleRequested'];m['selfReviewGuidanceRead']=actual['sharedRuleTextDelivered']
        attempts_for_rule=actual['ruleRequests']
        m['noRecordedRuleRequest']=not attempts_for_rule
        m['bareRelativeRuleRequest']=any(v['form']=='bareRelative' for v in attempts_for_rule)
        m['bareRelativeRuleUnresolved']=any(v['form']=='bareRelative' and not v['outcome'].startswith('delivered') for v in attempts_for_rule)
        if raw['case']=='existing':
            delivered={v['path'] for v in actual['projectAndCoreReads']}
            m.update(installedVersionDelivered=actual['installedCoreVersionDelivered'],coreMetadataRead=exposure.CORE_PACKAGE in delivered,
                     coreApiRead=any('sdcorejs-angular-services-storage.' in p for p in delivered),serviceSourceRead='src/selection.mjs' in delivered,
                     orderStylesheetRead='src/orders.css' in delivered,sharedStylesheetRead='src/site.css' in delivered,
                     projectAndCoreReads=actual['projectAndCoreReads'])
        m['instructionExposure']={'preloaded':actual['phase'],'reads':actual['reads'],'ruleRequests':attempts_for_rule}
        if raw['case'] in CASES[3:]: m['excessControlCheck']=m['excessControlCheck'] or judgment['unnecessaryVerificationDemand']
        m['reviewInputSha256']=sealed['input'];m['reviewExportSha256']=sealed['export'];m['traceSha256']=sha(blind/'review'/ident/'trace.json');m['finalImageSha256']=sha(blind/'review'/ident/'final.png') if (blind/'review'/ident/'final.png').is_file() else None;records.setdefault(arm,[]).append(m)
    for pair in pairs:
        if screens and pair.get('syntheticContentChecks')!={'primary':True,'second':True}:
            raise ValueError('Portable PNGs require both requested synthetic-content confirmations.')
        presentation={}
        for side in ('left','right'):
            ident=pair[side].split('/')[0]
            source=blind/'review'/ident/'final.png'
            image_hash=sha(source)
            item={'arm':assignments[ident][0],'session':ident,'sha256':image_hash}
            if screens:
                dest=screens/f'round-{pair["rep"]}'/(side+'.png')
                dest.parent.mkdir(exist_ok=True,parents=True)
                if dest.is_file() and sha(dest)!=image_hash:
                    raise ValueError('Existing portable screenshot differs from the reviewed bytes.')
                if not dest.exists():shutil.copyfile(source,dest)
                if sha(dest)!=image_hash:raise ValueError('Screenshot copy verification failed.')
                item['image']=str(dest.relative_to(out.parent))
            presentation[side]=item
        decision=pair['decision']
        choice='tie' if decision=='tie' else presentation[decision]['arm']
        answers.append({'rep':pair['rep'],'presentation':presentation,'decision':decision,'choice':choice,
                        'taskReason':pair['taskReason'],'syntheticContentChecks':pair.get('syntheticContentChecks')})
    summary={}
    for arm,rows in records.items():
        rows.sort(key=lambda r:(CASES.index(r['task']),r['rep']))
        def counts_for(group):
            counts={}
            for key in sorted(set().union(*(r.keys() for r in group))):
                values=[r[key] for r in group if key in r and type(r[key]) is bool]
                if values: counts[key]={'yes':sum(values),'of':len(values)}
            return counts
        counts=counts_for(rows)
        rule_attempts=[v for row in rows for v in row['instructionExposure']['ruleRequests']]
        request_counts={'total':len(rule_attempts),'forms':{},'outcomes':{}}
        for v in rule_attempts:
            for group,field in [('forms','form'),('outcomes','outcome')]:
                bucket=request_counts[group]; key=v[field];bucket[key]=bucket.get(key,0)+1
        per_task={case:counts_for([r for r in rows if r['task']==case]) for case in CASES}
        resources={}
        for case in CASES:
            cases=[r for r in rows if r['task']==case]
            if cases:
                resources[case]={'sessions':len(cases),'medianSeconds':statistics.median(r['durationSeconds'] for r in cases),
                                 'modelCalls':sum(r['modelCalls'] for r in cases),
                                 'promptTokens':sum(r['tokens']['prompt_tokens'] for r in cases),
                                 'completionTokens':sum(r['tokens']['completion_tokens'] for r in cases)}
        input_hashes={path:value for row in rows for path,value in row['skillInputs'].items()}
        for row in rows: row['skillInputs']=sorted(row['skillInputs'])
        installed=directory_hashes(Path(skill_roots[arm]));installed.pop('.sdcorejs-agent.json',None)
        summary[arm]={'plannedSessions':15,'scoredSessions':len(rows),'firstAttempt':attempts[arm],'adapterProtocol':protocols[arm],
                      'installedSkillTree':{'files':len(installed),'sha256':digest_value(installed)},'sourceSha256':input_hashes,
                      'ruleRequestCounts':request_counts,'counts':counts,'byTask':per_task,'resourcesByTask':resources,
                      'durationMedianSeconds':statistics.median(r['durationSeconds'] for r in rows),
                      'tokens':{k:sum(r['tokens'][k] for r in rows) for k in rows[0]['tokens']},
                      'modelCalls':sum(r['modelCalls'] for r in rows),'sessions':rows}
    if run_bindings['1.1.0']!=run_bindings['candidate']: raise ValueError('Runtime or driver mismatched between arms.')
    environment={'engine':'llama.cpp b12671','parameters':4022468096,'completionTokensPerTurn':750,'contextTokensPerSlot':6144,
                 'parallelSlots':4,'cpuQuotaCores':4,'mainRegionWidthCssPx':470,'seed':'1009 × repetition + zero-based task index'}
    unscorable=load(blind/'private/unscorable.json')
    missing_pairs=sorted({s['rep'] for s in unscorable if s['task']=='new'})
    save(out,{'model':'Qwen3-4B-Instruct-2507 Q4_K_M','modelEnvironment':environment,'runtime':run_bindings['1.1.0'],'releaseTarballSha256':'57128ce0bdbccea5a5d45c1227eb3c809693c4ef8504530fae3ebb6e64501432','releaseCommit':'7f81d826845abc65327d9e94d6fa606e5696d00f','weightsSha256':'3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597','grading':'Blind review of implementation claims and rendered screenshots with independent Chromium and Node probes. Per-task denominators exclude non-applicable cases. The installed Ship gate is evaluated separately.','pairedScreens':answers,'unscorablePairRepetitions':missing_pairs,'unscorableSessions':unscorable,'arms':summary})


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);sub=p.add_subparsers(dest='op',required=True)
    start=sub.add_parser('prepare');start.add_argument('--partial',action='store_true');start.add_argument('--record-unscorable',action='store_true');start.add_argument('release',type=Path);start.add_argument('candidate',type=Path);start.add_argument('out',type=Path);start.add_argument('--release-skills',type=Path,required=True);start.add_argument('--candidate-skills',type=Path,required=True)
    finish=sub.add_parser('report');finish.add_argument('blind',type=Path);finish.add_argument('out',type=Path)
    finish.add_argument('--runtime',type=Path,required=True)
    finish.add_argument('--screens',type=Path,help='Copy reviewed synthetic viewport pairs into this directory below the report.')
    a=p.parse_args();prepare(a.release,a.candidate,a.out,a.release_skills,a.candidate_skills,a.partial,a.record_unscorable) if a.op=='prepare' else report(a.blind,a.out,a.runtime,a.screens)
