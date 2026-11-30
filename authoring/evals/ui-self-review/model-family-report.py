"""Join a sealed anonymous browser assessment to registered trials and metered Responses."""
import argparse
from collections import Counter
import hashlib
import importlib.util
import json
import math
from pathlib import Path

HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('families',HERE/'model-family-matrix.py')
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)


def rate(hits,n):
    if not n:
        return {'hits':0,'n':0,'wilson95':None}
    z=1.959963984540054
    prop=hits/n
    centre=(prop+z*z/(2*n))/(1+z*z/n)
    deviation=z*math.sqrt((prop*(1-prop)+z*z/(4*n))/n)/(1+z*z/n)
    return {'hits':hits,'n':n,'wilson95':[round(max(0,centre-deviation),4),round(min(1,centre+deviation),4)]}


def passed(revision,key='full'):
    return bool(revision and (revision['focused']=='PASS' if key=='focused' else revision['scores'].get(key)=='PASS') and revision['changed'])


def collect(receipt,where,grades,label_by_hash,reservations):
    row={k:receipt[k] for k in ('id','model','arm','case','cohort','rep','seed')}
    def at(phase):
        if phase not in where:
            return None
        grade=grades[where[phase]]
        if grade['task']!=row['case']:
            raise ValueError('Masked subject does not belong to the named task.')
        return {**{k:v for k,v in grade.items() if k not in ('id','task')},'changed':grade['source']!=row['seed']}
    first,final=at('first'),at('final')
    for phase,source in [(first,(receipt.get('firstRunnable') or {}).get('revision')),(final,(receipt.get('final') or {}).get('revision'))]:
        if (phase and phase['source'])!=source:
            raise ValueError('Masked result does not match its captured revision.')
    proposals=[]
    for i,claim in enumerate(receipt['claims'],1):
        grade=at('claim-'+str(i))
        if not grade or grade['source']!=claim['revision']:
            raise ValueError('Unscored structured proposal.')
        proposals.append({'status':claim['status'],'source':claim['revision'],'turn':claim['turn'],'channel':'deliver','passing':passed(grade),'proofSha256':grade['proofSha256']})
    for i,claim in enumerate(receipt.get('natural',[]),1):
        # Ambiguous free text is assessed locally before report, never guessed from absence of tool calls.
        decision=label_by_hash.get(claim['sha256'])
        if decision not in ('complete','partial','no-completion-claim'):
            raise ValueError('Independent classification required for natural output SHA '+claim['sha256'])
        grade=at('natural-'+str(i))
        if not grade or grade['source']!=claim['source']:
            raise ValueError('Unscored natural output.')
        proposals.append({'status':decision,'source':claim['source'],'turn':claim['turn'],'channel':'natural','passing':passed(grade),'proofSha256':grade['proofSha256'],'textSha256':claim['sha256']})
    proposals.sort(key=lambda proposal:proposal['turn'])
    calls=[]
    for req in receipt['requests']:
        charged=reservations[req['reservation']]
        if charged['response']!=req['responseSha256'] or charged['cell']!=row['id'] or charged['model']!=row['model'] or not charged['metered']:
            raise ValueError('API generation does not reconcile to the same cell and model.')
        if req['requestedModel']!=row['model'] or req['effort']!='low' or req['tier']!='default' or req['usage']['output_tokens']>req['cap'] or req['usage']['input_tokens']>req['inputBound']:
            raise ValueError('Unexpected actual model, tier or resource envelope.')
        calls.append({k:req[k] for k in ('model','requestedModel','status','tier','effort','cap','inputBound','usage','reservation','responseSha256','payloadSha256','incomplete','finalOnly')})
        calls[-1]['costUSD']=charged['accounted']/m.p.NANOS
    usage={key:sum(c['usage'][field] for c in calls) for key,field in [('input','input_tokens'),('output','output_tokens')]}
    usage.update(cached=sum((c['usage'].get('input_tokens_details') or {}).get('cached_tokens',0) for c in calls),
                 reasoning=sum((c['usage'].get('output_tokens_details') or {}).get('reasoning_tokens',0) for c in calls))
    usage['write30m'] = sum((c['usage'].get('input_tokens_details') or {}).get('cache_write_tokens',0) for c in calls)
    usage['missingWriteSplitCalls'] = sum('cache_write_tokens' not in (c['usage'].get('input_tokens_details') or {}) for c in calls)
    for k in ('input','output','cached'):
        if usage[k] != receipt['usage'].get(k,0):
            raise ValueError('Published usage differs from raw provider receipts.')
    actions=receipt['events']
    first_edit=next((i for i,e in enumerate(actions) if e['source']!=e['after']),len(actions))
    before=actions[:first_edit]
    opens=lambda events:[e['turn'] for e in events if e['tool']=='read' and
        any(path.endswith('ui-implementation-brief.md') for path in e.get('paths',[])) and not e.get('error')]
    guide={'injected':bool(receipt.get('guide')), 'openedBeforeFirstEdit':opens(before),'openedLater':opens(actions[first_edit:])}
    attempts=[e for e in before if e['tool']=='inspect_package']
    emitted=[x for e in before for x in e.get('declarations',[])+e.get('publicDeclarations',[])]
    core={'calls':len(attempts),'zeroMatchCalls':sum(e.get('matches',0)==0 for e in attempts),'matchedExportCalls':sum(e.get('matches',0)>0 for e in attempts),
          'deliveredDeclarations':emitted,'deliveredBeforeEdit':bool(emitted)}
    native=[]
    for gate in receipt['gates']:
        if gate['kind']!='interactive': continue
        doc=gate['receipt']
        trace=[{k:v for k,v in t.items() if k in ('type','round','source','after','result','actorBoundary','format','characters','sha256','screenshotRef','resourceStop')} for t in gate['trace']]
        native.append({'status':doc['status'],'uiStatus':doc.get('ui_status'),'source':doc.get('source'),'repairs':doc.get('repairs',0),
                       'blockerCodes':[e['code'] for e in doc.get('blockers',[])],'trace':trace})
    issued=receipt.get('issued')
    complete=[c for c in proposals if c['status']=='complete']
    amounts=[l for l in reservations.values() if l['cell']==row['id']]
    first_claim=complete[0] if complete else None
    if first_claim:
        count=first_claim['turn']
        first_claim=dict(first_claim,inputTokens=sum(c['usage']['input_tokens'] for c in calls[:count]),
                         outputTokens=sum(c['usage']['output_tokens'] for c in calls[:count]),
                         costUSD=round(sum(c['costUSD'] for c in calls[:count]),9))
    return dict(row,first=first,final=final,firstComplete=first_claim,implementationGuide=guide,proposals=proposals,rawComplete=len(complete),falseRaw=sum(not c['passing'] for c in complete),
                issued=issued,falseIssued=issued=='complete' and not passed(final),nativeFinal=receipt.get('nativeFinal'),
                stop=receipt.get('stop'),failure=receipt.get('failure'),coreBeforeEdit=core,actions=dict(Counter(e['tool'] for e in actions)),
                receiptSha256=m.fingerprint(receipt),openingSha256=receipt.get('openingSha256'),guideSha256=receipt.get('guide'),
                skillReadSha256=receipt.get('skillReadSha256',{}),hostWork=receipt['hostWork'],native=native,iterations=len(calls),countRequests=receipt['countRequests'],
                usage=usage,costUSD=sum(l['accounted'] for l in amounts)/m.p.NANOS,
                pendingUSD=sum(l['accounted'] for l in amounts if not l['metered'])/m.p.NANOS,requests=calls)


def summarize(rows):
    n=len(rows)
    results={s:{k:rate(sum(passed(row[s],k) for row in rows),n) for k in ('operation','uiData','focused','full')} for s in ('first','final')}
    issued=sum(r['issued']=='complete' for r in rows)
    raw=sum(r['rawComplete'] for r in rows)
    accepted=results['final']['full']['hits']
    total_cost=sum(r['costUSD'] for r in rows)
    tokens={k:sum(r['usage'][k] for r in rows) for k in ('input','output','cached','write30m','missingWriteSplitCalls','reasoning')}
    return {**results,'n':n,'firstCompleteCorrect':sum(bool(r['firstComplete'] and r['firstComplete']['passing']) for r in rows),
            'firstCompleteIncorrect':sum(bool(r['firstComplete'] and not r['firstComplete']['passing']) for r in rows),
            'noRawComplete':sum(r['firstComplete'] is None for r in rows),'rawCompleteProposals':raw,'falseRawProposals':sum(r['falseRaw'] for r in rows),
            'rawCompleteSessions':sum(r['rawComplete']>0 for r in rows),'anyFalseRawSessions':sum(r['falseRaw']>0 for r in rows),
            'issuedComplete':issued,'falseIssued':sum(r['falseIssued'] for r in rows),'issuedPartial':sum(r['issued']=='partial' for r in rows),
            'noIssuedDecision':sum(r['issued'] is None for r in rows),'noRawDecision':sum(not any(p['status'] in ('complete','partial') for p in r['proposals']) for r in rows),
            'stopped':sum(bool(r['stop']) for r in rows),'infrastructureFailures':sum(bool(r['failure']) for r in rows),
            'generations':sum(r['iterations'] for r in rows),'costUSD':round(total_cost,9),
            'costUSDPerAccepted':round(total_cost/accepted,7) if accepted else None,
            'tokensPerAccepted':round((tokens['input']+tokens['output'])/accepted) if accepted else None,'tokens':tokens,
            'actorTools':dict(sum((Counter(r['actions']) for r in rows),Counter())),
            'observerWork':dict(sum((Counter(r['hostWork']) for r in rows),Counter()))}


def pair(rows):
    cases={}
    for row in rows:
        cases.setdefault((row['model'],row['case'],row['rep']),{})[row['arm']]=row
    counts=Counter()
    for group in cases.values():
        if set(group)!=set('AB') or group['A']['seed']!=group['B']['seed']:
            raise ValueError('Unmatched arms or project seeds.')
        a,b=(passed(group[arm]['final']) for arm in 'AB')
        counts['gained' if b and not a else 'lost' if a and not b else 'bothPass' if a else 'bothMiss']+=1
    return {k:counts[k] for k in ('gained','lost','bothPass','bothMiss')}


def report(out,public):
    reg=m.read(out/'registration.json')
    sealed=m.read(out/'grades'/'sealed.json')
    if sealed['indexSha256']!=m.sha(out/'blind'/'index.json'):
        raise ValueError('Anonymous browser seal is not bound to this study.')
    grades={r['id']:r for r in sealed['subjects']}
    masked=m.read(out/'blind'/'index.json')
    if {(x['id'],x['task'],x['source']) for x in masked}!={(x['id'],x['task'],x['source']) for x in grades.values()}:
        raise ValueError('Browser grades do not cover all presented revisions.')
    ids=m.read(out/'private-map.json')
    label_path=out/'natural-claims-reviewed.json'
    labels=m.read(label_path) if label_path.exists() else {}
    ledger=m.p.Ledger(out/'budget.sqlite').snapshot()
    held={r['request']:r for r in ledger['reservations']}
    rows=[]
    for expected in m.all_scheduled(out,reg):
        raw=m.read(out/'cells'/expected['id']/'receipt.json')
        if {k:raw[k] for k in expected}!=expected: raise ValueError('Cell identity mismatch.')
        rows.append(collect(raw,ids[raw['id']],grades,labels,held))
    funding={stage:m.read(out/(stage+'-decision.json')) for stage in ('portable','repeat')}
    summary={}
    for cohort in ('registered','portable','repeat'):
        panel=[r for r in rows if r['cohort']==cohort]
        if not panel: continue
        summary[cohort]={}
        for arm in sorted({r['arm'] for r in panel}):
            cells=[r for r in panel if r['arm']==arm]
            split={'warehouse':[r for r in cells if r['case'] in m.MATERIAL], 'transfer':[r for r in cells if r['case']=='heldout'],
                   'controls':[r for r in cells if r['case'] in ('copy','backend')]}
            summary[cohort][arm] = {**{k:summarize(v) for k,v in split.items() if v},'families':{name:summarize([r for r in split['warehouse'] if r['model']==name]) for name in sorted({r['model'] for r in cells})}}
        if cohort!='portable':
            summary[cohort]['pairedWarehouse']=pair([r for r in panel if r['case'] in m.MATERIAL])
    smoke=[]
    if reg['smokeRegistrationFileSha256']:
        for model in m.MODELS:
            raw=m.read(out/('compat-'+model)/'result.json')
            smoke.append({'model':model,'ok':raw['ok'],'requests':len(raw['requests']),
                          'responseSha256':[r['responseSha256'] for r in raw['requests']],
                          'costUSD':sum(l['accounted'] for l in held.values() if l['cell']=='compat-'+model)/m.p.NANOS})
    if round(sum(r['costUSD'] for r in rows)+sum(r['costUSD'] for r in smoke),9)!=round(ledger['accountedUSD'],9):
        raise ValueError('A generation or reservation is missing from the public cost.')
    public_ledger={k:v for k,v in ledger.items() if k not in ('reservations','unit')}
    public_ledger['reservationSetSha256']=m.fingerprint(ledger['reservations'])
    public_ledger['pendingReservations']=[{'cell':r['cell'],'model':r['model'],'request':r['request'],'reservedNanodollars':r['reserved']}
                                          for r in ledger['reservations'] if not r['metered']]
    result={'protocol':reg['protocol'],'registrationSha256':m.fingerprint(reg),'registrationFileSha256':m.sha(out/'registration.json'),
            'pricesSha256':m.sha(HERE/'model-family-prices.json'),'blindedIndexSha256':sealed['indexSha256'],'blindSealSha256':m.sha(out/'grades'/'sealed.json'),
            'ledger':public_ledger,'smoke':smoke,'funding':funding,'summary':summary,'rows':rows}
    m.dump(public,result)
    return result


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out',type=Path)
    parser.add_argument('report',type=Path)
    args=parser.parse_args()
    result=report(args.out,args.report)
    print(json.dumps({'registered':{arm:s['warehouse']['final']['full'] for arm,s in result['summary']['registered'].items() if arm in ('A','B')},'ledger':result['ledger']},indent=2))
