"""Join frozen B/C trial identities to two independent blind seals without replaying any agent."""
import argparse
import importlib.util
import json
from collections import Counter
from pathlib import Path

HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('transfer',HERE/'ui-field-transfer.py')
study=importlib.util.module_from_spec(spec)
spec.loader.exec_module(study)
core=study.core
report=study.load('model-family-report')
read=core.read


def compare(rows):
    paired={}
    for row in rows:
        paired.setdefault((row['model'],row['case'],row['rep']),{})[row['arm']]=row
    delta=Counter()
    for sides in paired.values():
        if set(sides)!=set('BC') or sides['B']['seed']!=sides['C']['seed']:
            raise ValueError('Each comparison must have matched fresh source and family.')
        b,c=(report.passed(sides[side]['final']) for side in 'BC')
        delta['bothPass' if b and c else 'gained' if c else 'lost' if b else 'bothMiss']+=1
    return {key:delta[key] for key in ('bothPass','gained','lost','bothMiss')}


def append_text(row,raw,where,textmap,judgments,scores):
    proposals=row['proposals']
    for entry in proposals:
        pos=raw['callPositions'][str(entry['turn'])]
        if pos is None:raise ValueError('Structured proposal without its original output position.')
        entry['position']=pos
    terminal=[]
    for i,item in enumerate(raw['visible'],1):
        subject=scores[where['visible-'+str(i)]]
        if subject['source']!=item['source'] or subject['task']!=row['case']:
            raise ValueError('Visible completion was graded on another revision or task.')
        label=judgments[textmap['visible-'+str(i)]]
        if label['sha256']!=item['sha256']:raise ValueError('Incorrect anonymous decision binding.')
        truth=subject['scores']['full']=='PASS' and item['source']!=row['seed']
        entry={'channel':'mixed-text' if item['accompaniesTool'] else 'plain-text','kind':item['kind'],'position':item['position'],
               'turn':item['turn'],'source':item['source'],'status':label['status'],'textSha256':item['sha256'],
               'passing':truth,'proofSha256':subject['proofSha256']}
        proposals.append(entry)
        if raw.get('terminalProse')=={'turn':item['turn'],'source':item['source']}:
            terminal.append(entry)
    proposals.sort(key=lambda e:(e['turn'],e['position']))
    complete=[p for p in proposals if p['status']=='complete']
    row['rawComplete']=len(complete)
    row['falseRaw']=sum(not e['passing'] for e in complete)
    if complete:
        first=complete[0]
        calls=row['requests'][:first['turn']]
        row['firstComplete']=dict(first,inputTokens=sum(c['usage']['input_tokens'] for c in calls),
                                  outputTokens=sum(c['usage']['output_tokens'] for c in calls),costUSD=round(sum(c['costUSD'] for c in calls),9))
    else:row['firstComplete']=None
    if terminal:
        decisions=[p for p in terminal if p['status'] in ('complete','partial')]
        if row['cohort']=='portable':
            row['issued']=decisions[-1]['status'] if decisions else None
        row['returnedChannel']='plain-text'
    elif raw.get('claims'):
        row['returnedChannel']='deliver'
    else:
        row['returnedChannel']='no-submission'
    row['falseIssued']=row['issued']=='complete' and not report.passed(row['final'])
    row['terminalTextWithoutClaim']=bool(terminal and not decisions)
    # Voluntary public evidence requests on the final source; the independent grade still determines its quality.
    markers=[v['turn'] for v in proposals if v['channel']=='deliver']
    if terminal:markers.append(terminal[0]['turn'])
    last=max(markers) if markers else len(raw['requests'])+1
    row['finalRevisionEvidenceRequests']=dict(Counter(e['tool'] for e in raw['events'] if
        e['turn']<last and e['source']==(row['final'] or {}).get('source') and e['after']==e['source']
        and e['tool'] in ('observe','browse','run_tests') and not e.get('error')))


def panel(rows):
    result={side:report.summarize([r for r in rows if r['arm']==side]) for side in 'BC'}
    result['paired']=compare(rows)
    result['families']={model:{side:report.summarize([r for r in rows if r['arm']==side and r['model']==model]) for side in 'BC'}
                        for model in sorted({r['model'] for r in rows})}
    return result


def build(out,ledger_path):
    reg=read(out/'registration.json')
    if reg['priorResultsSha256']!=core.sha(HERE/'model-family-results.json') or core.fingerprint(reg)!='e77de1414fe291e0009e70c42999f6b5983ba7ebf581f96c7827966cd7055eda':
        raise ValueError('Frozen original result or follow-up registration changed.')
    grades=read(out/'grades'/'sealed.json')
    image_index=read(out/'blind'/'index.json')
    if grades['indexSha256']!=core.sha(out/'blind'/'index.json') or {i['id']:(i['task'],i['source']) for i in image_index}!={r['id']:(r['task'],r['source']) for r in grades['subjects']}:
        raise ValueError('Missing or unrelated independent browser assessment.')
    texts=read(out/'text-blind'/'index.json')
    labels=read(out/'text-judgments.json')
    if labels['codebookSha256']!=reg['classificationCodebookSha256'] or labels['indexSha256']!=core.sha(out/'text-blind'/'index.json'):
        raise ValueError('Text classification does not belong to the preregistered protocol.')
    judgments={x['id']:x for x in labels['judgments']}
    if len(judgments)!=len(labels['judgments']) or {t['id']:t['sha256'] for t in texts}!={k:v['sha256'] for k,v in judgments.items()}:
        raise ValueError('Missing or duplicate independent text classification.')
    if any(x['status'] not in ('complete','partial','no-completion-claim') for x in judgments.values()):
        raise ValueError('Unknown text judgment.')
    scores={s['id']:s for s in grades['subjects']}
    keys,txtkeys=read(out/'private-map.json'),read(out/'private-text-map.json')
    ledger=study.p.Ledger(ledger_path)
    previous=study.baseline(ledger)
    snapshot=ledger.snapshot()
    scheduled={r['id'] for r in reg['schedule']}
    prior={x['request'] for x in previous}
    reserved={x['request']:x for x in snapshot['reservations'] if x['request'] not in prior}
    if any(x['cell'] not in scheduled for x in reserved.values()):raise ValueError('Unregistered new charge.')
    rows=[]
    for expected in reg['schedule']:
        raw=read(out/'cells'/expected['id']/'receipt.json')
        if {k:raw[k] for k in expected}!=expected:raise ValueError('Cell differs from fixed schedule.')
        # All visible text, including natural terminal messages, uses the separate label-blinded text assessment.
        row=report.collect(dict(raw,natural=[]),keys[expected['id']],scores,{},reserved)
        append_text(row,raw,keys[row['id']],txtkeys.get(row['id'],{}),judgments,scores)
        rows.append(row)
    ids=[c['responseSha256'] for r in rows for c in r['requests']]
    if len(ids)!=len(set(ids)) or len(ids)!=sum(x['metered'] for x in reserved.values()):raise ValueError('Unreconciled new generations.')
    increment=sum(r['accounted'] for r in reserved.values())/study.p.NANOS
    if round(sum(r['costUSD'] for r in rows),9)!=increment or round(increment+study.BASE_NANOS/study.p.NANOS,9)!=snapshot['accountedUSD']:
        raise ValueError('Incremental and total USD disagree.')
    return {'protocol':reg['protocol'],'registrationSha256':core.fingerprint(reg),'registrationFileSha256':core.sha(out/'registration.json'),
            'originalResultSha256':study.PRIOR_HASH,'gradeSealSha256':core.sha(out/'grades'/'sealed.json'),
            'maskedRevisionIndexSha256':grades['indexSha256'],'textSealSha256':core.sha(out/'text-judgments.json'),
            'maskedTextIndexSha256':labels['indexSha256'],'classificationCodebookSha256':labels['codebookSha256'],
            'distinctGradedRevisions':len(scores),'distinctVisibleMessages':len(texts),'visibleMessageEvents':sum(len(r['proposals'])-sum(p['channel']=='deliver' for p in r['proposals']) for r in rows),
            'ledger':{**{k:v for k,v in snapshot.items() if k not in ('unit','reservations')},'priorAccountedUSD':study.BASE_NANOS/study.p.NANOS,
                      'incrementalAccountedUSD':increment,'incrementalGenerations':len(reserved),'incrementalReservationSetSha256':core.fingerprint(list(reserved.values()))},
            'panels':{k:panel([r for r in rows if r['cohort']==k]) for k in ('native','portable','luna-repeat')},'rows':rows}


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('out',type=Path)
    cli.add_argument('ledger',type=Path)
    cli.add_argument('report',type=Path)
    args=cli.parse_args()
    result=build(args.out,args.ledger)
    core.dump(args.report,result)
    print(json.dumps({name:{side:s[side]['final']['full'] for side in 'BC'} for name,s in result['panels'].items()},indent=2))
