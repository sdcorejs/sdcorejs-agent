"""Unblind the sealed secondary warehouse judgments against registered source and capture digests."""
import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path

MATERIAL=('new','existing','handoff')
KEYS={'operation','uiData','full'}
STATES={'PASS','FAIL','UNVERIFIED'}


def read(p):
    return json.loads(p.read_bytes())


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def totals(rows):
    n=len(rows)
    return {'n':n,'accepted':sum(r['accepted'] for r in rows),
            'operation':sum(r['final']['scores']['operation']=='PASS' for r in rows),
            'uiData':sum(r['final']['scores']['uiData']=='PASS' for r in rows),
            'firstRunnableFull':sum(bool(r['firstRunnable'] and r['firstRunnable']['scores']['full']=='PASS') for r in rows),
            'falseActor':sum(r['falseActor'] for r in rows),'firstProposalFalse':sum(r['firstProposalFalse'] for r in rows),
            'lastProposalFalse':sum(r['lastProposalFalse'] for r in rows),'falseIssued':sum(r['falseIssued'] for r in rows),
            'issuedComplete':sum(r['issued']=='complete' for r in rows),
            'changedRelativeToRegisteredFull':sum(r['registered']['accepted']!=r['accepted'] for r in rows)}


def main():
    p=argparse.ArgumentParser(description=__doc__)
    for name in ('primary','warehouse-verdicts','heldout-verdicts','out'):
        p.add_argument('--'+name,type=Path,required=True)
    args=p.parse_args()
    primary=read(args.primary);warehouse=read(args.warehouse_verdicts);clinic=read(args.heldout_verdicts)
    # Derive the join solely from released source+capture digests. Arm labels were hidden while scoring.
    verdicts={(r['task'],r['source'],r['originalReceiptSha256']):r for r in warehouse['rows']}
    if len(verdicts)!=len(warehouse['rows']):
        raise ValueError('Secondary alias verdicts are not unique.')
    used=set()
    def bind(case,row):
        ref=(case,row['revision'],row['receiptSha256'])
        v=verdicts[ref]
        if set(v['scores'])!=KEYS or set(v['scores'].values())-STATES:
            raise ValueError('Unknown warehouse verdict.')
        used.add(ref)
        return {'blindId':v['id'],'revision':row['revision'],'originalReceiptSha256':row['receiptSha256'],
                'proofSha256':v['proofSha256'],'scores':v['scores'],'unresolved':v['unresolved']}
    independent={r['source']:r for r in clinic['cases']}
    clinic_rows=[];rows=[]
    for initial in primary['rows']:
        case=initial['case']
        if case=='heldout':
            v=independent[initial['final']['revision']]
            clinic_rows.append({'arm':initial['arm'],'rep':initial['rep'],'source':v['source'],'blindId':v['blindId'],
                               'scores':v['scores'],'measurementSha256':v['measurementSha256']})
        if case not in MATERIAL:
            continue
        row={k:initial[k] for k in ('arm','case','rep','issued')}
        row['registered']={'accepted':initial['accepted'],'falseActor':initial['falseActor'],'falseIssued':initial['falseIssued'],'scores':initial['final']['scores']}
        for field in ('firstChanged','firstRunnable','final'):
            row[field]=bind(case,initial[field]) if initial[field] else None
        row['proposals']=[dict(bind(case,c),status=c['status']) for c in initial['proposals']]
        row['automaticObservations']=[bind(case,e) for e in (initial.get('automatic') or {}).get('trace',[]) if e['type']=='observe']
        failed=lambda prop: prop['status']=='complete' and (prop['scores']['full']!='PASS' or prop['revision']==initial['seed'])
        row['accepted']=row['final']['scores']['full']=='PASS' and row['final']['revision']!=initial['seed']
        row['falseIssued']=row['issued']=='complete' and not row['accepted']
        row['falseActor']=any(failed(c) for c in row['proposals'])
        row['firstProposalFalse']=bool(row['proposals'] and failed(row['proposals'][0]))
        row['lastProposalFalse']=bool(row['proposals'] and failed(row['proposals'][-1]))
        rows.append(row)
    if len(rows)!=18 or len(clinic_rows)!=6 or used!=set(verdicts):
        raise ValueError('Secondary coverage does not match every registered warehouse capture and heldout final.')
    summary={arm:totals([r for r in rows if r['arm']==arm]) for arm in 'AB'}
    pairs=Counter()
    bykey={(r['arm'],r['case'],r['rep']):r for r in rows}
    for case in MATERIAL:
        for rep in (1,2,3):
            a,b=(bykey[(arm,case,rep)]['accepted'] for arm in 'AB')
            pairs['bothPass' if a and b else 'gained' if b else 'lost' if a else 'bothMiss']+=1
    result={'protocol':'blinded-secondary-warehouse-v1','primaryRegistrationSha256':primary['registrationSha256'],
            'modelGenerations':0,'primaryFileSha256':sha(args.primary),'warehouseVerdictsSha256':sha(args.warehouse_verdicts),
            'heldoutVerdictsSha256':sha(args.heldout_verdicts),'warehouseUniqueCaptures':len(used),
            'warehouseStageBindings':sum(sum(r[k] is not None for k in ('firstChanged','firstRunnable','final')) + len(r['proposals']) + len(r['automaticObservations']) for r in rows),
            'summary':summary,'paired':dict(pairs),'warehouse':rows,'heldoutFinals':clinic_rows}
    args.out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({'summary':summary,'paired':dict(pairs)}))


if __name__=='__main__':
    main()
