"""Reconcile measured usage and source deliveries, then summarize the separate task pilot."""
from collections import Counter
import json

import audit_receipts
import pilot
import pilot_integrity
import protocol as p
from score import p95


def summarize(rows):
    completed = [r for r in rows if r['operation'] is not None]
    return {'scheduled':len(rows),'firstActions':len(completed),'expectedOwnerFirst':sum(r['expectedOwnerFirst'] for r in rows),
            'declaredTask':sum(r['declaredTask'] for r in completed),'observed':dict(Counter(r['observedG0'] for r in rows)),
            'statuses':dict(Counter(r['status'] for r in rows)),'p95LibraryBytesBeforeFirstAction':p95([r['preActionLibraryBytes'] for r in completed]),
            'listedQuestions':sum(len(r['questions']) for r in completed),
            'operationsAskingInput':sum(r['operation']['kind']=='ask_input' for r in completed)}


def report(repo,root,manifest,receipt_path,output=None,destination=None,version=None):
    output = output or root
    destination = destination or output
    digest = p.sha(pilot.canon(manifest))
    rates = p.load(repo/'authoring/evals/ui-self-review/model-family-prices.json')['rates']
    module = pilot.v1.provider(repo)
    receipt = p.load(receipt_path)
    if receipt['registrationSha256']!=digest:
        raise ValueError('Financial receipt belongs to another registration.')
    old, held, cap, increment = [receipt[k] for k in ('priorAccounted','priorHeld','cumulativeCap','pilotCap')]
    if not all(type(v) is int and v>=0 for v in (old,held,cap,increment)) or not held<=old<=cap or increment>cap-old:
        raise ValueError('Historical balance or incremental budget exceeds the supplied receipt bounds.')
    reserved={r['request']:r for r in receipt['reservations']}
    if len(reserved)!=len(receipt['reservations']):
        raise ValueError('Repeated funding receipt.')
    rows,linked,responses=[],set(),set()
    for case,arm,model in manifest['schedule']:
        path=output/'runs'/f'{case}-{arm}-{model}.json'
        state=p.load(path) if path.exists() else dict(pilot.fresh(case,arm,model),status='unattempted')
        assert (state['case'],state['arm'],state['model'])==(case,arm,model)
        state = pilot_integrity.verified_state(state,manifest,root)
        pilot.check_wire(module,state,manifest,root)
        for e in state['events']:
            key=e['reservation']
            cell=pilot.PREFIX+'-'.join((case,arm,model))
            assert key==p.sha(f"{digest}|{cell}|{e['n']}") and key not in linked
            sql=reserved[key]
            assert sql['cell']==cell and sql['model']==model and sql['metered']
            assert sql['response']==e['responseSha256'] and sql['response'] not in responses
            assert e['accounted']==sql['accounted']==audit_receipts.repriced(e['usage'],rates[model])
            assert e['reserved']==sql['reserved']>=sql['accounted']
            linked.add(key)
            responses.add(sql['response'])
        rows.append(pilot.observation(state,manifest,root,version=version))
    settled=sum(x['accounted'] for x in reserved.values() if x['metered'])
    holds=sum(x['accounted'] for x in reserved.values() if not x['metered'])
    cumulative=old+settled+holds
    if settled+holds>increment or cumulative>cap:
        raise ValueError('Recorded funding exceeded the supplied bounds.')
    pairs=[]
    for case in manifest['questions']:
        for model in p.MODELS:
            a,b=[next(r for r in rows if r['case']==case and r['model']==model and r['arm']==arm) for arm in ('P2','P3')]
            pairs.append({'case':case,'model':model,'P2':a['observedG0'],'P3':b['observedG0']})
    both=[(i['P2']=='g0_only',i['P3']=='g0_only') for i in pairs if 'censored' not in (i['P2'],i['P3'])]
    result={'protocol':manifest['protocol'],'registeredG0Score':pilot.score_version(manifest),
            'appliedG0Score':version or pilot.score_version(manifest),'postCollectionAudit':{'version':pilot_integrity.VERSION,
            'methodSha256':p.sha((p.HERE/'pilot_integrity.py').read_bytes())},'registrationSha256':digest,'sourceRevision':manifest['revision'],
            'packs':{a:x['treeSha256'] for a,x in manifest['packs'].items()},
            'arms':{a:summarize([r for r in rows if r['arm']==a]) for a in ('P2','P3')},
            'familyArms':{m:{a:summarize([r for r in rows if r['model']==m and r['arm']==a])
                             for a in ('P2','P3')} for m in p.MODELS},
            'paired':{'scheduled':len(pairs),'bothProducedActions':len(both),'P2OnlyG0':both.count((True,False)),
                      'P3OnlyG0':both.count((False,True)),'bothG0':both.count((True,True)),'neitherG0':both.count((False,False))},
            'funding':{'currency':'USD','units':'nanodollars','auditSource':'captured ledger receipt','studySource':receipt['source'],
                       'ledgerReceiptSha256':p.sha(receipt_path.read_bytes()),'priorAccounted':old,'priorHeld':held,
                       'pilotSettled':settled,'pilotHeld':holds,'pilotReservations':len(reserved),'pilotMetered':sum(x['metered'] for x in reserved.values()),
                       'pilotCap':increment,'cumulativeAccounted':cumulative,'cumulativeCap':cap,
                       'reconciledResponseReceipts':len(linked),'unlinkedSettledReceipts':sum(r['metered'] and k not in linked for k,r in reserved.items()),
                       'familyPilotAccounted':{m:sum(x['accounted'] for x in reserved.values() if x['model']==m) for m in p.MODELS}}}
    pilot.save(destination/'summary.json',result)
    pilot.save(destination/'trials.json',rows)
    pilot.save(destination/'pairs.json',pairs)
    print(pilot.canon(result))
    return result


def simulate(repo,root,manifest):
    """Run the complete protocol with a local scripted response fixture, including metering."""
    output=root/'simulation'
    output.mkdir(exist_ok=True)
    module=pilot.v1.provider(repo)
    ledger=module.Ledger(output/'simulation-budget.sqlite','1.00')
    funding=output/'ledger-receipt.json'
    class Fixture:
        def post(self,suffix,payload):
            if suffix:
                return {'input_tokens':40}, None, 0
            digest=p.sha(module.base.encoded(payload))
            history=payload['input']
            if history[-1].get('type')=='function_call_output':
                name='begin'
                args={'route':[],'kind':'ask_input','step':'Which project should I use?','questions':['Which project should I use?']}
            else:
                name='navigate'
                first=history[1]['content'].splitlines()[1].split(' ',1)[0]
                args={'route':[],'resources':[first]}
            call={'type':'function_call','call_id':'call_fixture_'+digest,'name':name,'arguments':json.dumps(args)}
            response={'id':'response_fixture_'+digest,'status':'completed','model':payload['model'],'service_tier':'default',
                      'usage':{'input_tokens':39,'output_tokens':8},'output':[call]}
            return response,digest,0
    with pilot.runner_lock(output/'runner.lock'):
        pilot.collect(module,ledger,Fixture(),root,manifest,output,keep=0)
        rows=ledger.snapshot()['reservations']
        pilot.save(funding,{'source':'offline scripted fixture with synthetic usage','registrationSha256':p.sha(pilot.canon(manifest)),
                           'priorAccounted':0,'priorHeld':0,'priorReservations':0,'cumulativeCap':ledger.cap,
                           'pilotCap':ledger.cap,'reservations':rows})
        return report(repo,root,manifest,funding,output)
