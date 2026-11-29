"""Prepare unlabeled traces and screenshot pairs, then join blind judgments to arm counts."""
import argparse
import hashlib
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


def prepare(release,candidate,out,release_skills,candidate_skills):
    out.mkdir(); (out/'private').mkdir(); traces=out/'review'; traces.mkdir()
    assignments={}; pairs={}; rng=secrets.SystemRandom()
    for arm,root,skills in [('1.1.0',release,release_skills),('candidate',candidate,candidate_skills)]:
        manifest=load(root/'manifest.json')
        for cell in manifest['sessions']:
            session=root/cell['blindId']/'receipt.json'
            r=load(session); key=(r['case'],r['rep'])
            for path,hash_value in r['sourceHashes'].items():
                if sha(skills/path)!=hash_value: raise ValueError(f'Input bytes changed for {r["blindId"]}: {path}. Replay this cell on the frozen input.')
            ident=secrets.token_hex(8); assignments[ident]=[arm,str(session)]; pairs.setdefault(key,[]).append(ident)
            d=traces/ident;d.mkdir()
            trace={'case':r['case'],'rep':r['rep'],'finalStatus':r['status'],'report':r['answer'],'tools':[]}
            for e in r['events']:
                item={k:v for k,v in e.items() if k in ('turn','tool','path','purpose','changed','route','dataset','steps','screen','status','summary','result')}
                if e['tool']=='read': item['projectPaths']=[p for p in e.get('available',[]) if not ('_refs/' in p or 'SKILL.md' in p)]
                if 'image' in e:
                    png=session.parent/e['image']; shutil.copyfile(png,d/e['image']); item['image']=e['image']
                trace['tools'].append(item)
            trace['finalOracle']=r['oracle']
            if r['case'] in ('new','existing'):
                trace['dataAndServiceOracle']=load(session.parent/'final-independent.json')
            # Hide document names reported in prose while preserving all described actions.
            def mask(value):
                if isinstance(value, dict): return {k:mask(v) for k,v in value.items()}
                if isinstance(value, list): return [mask(v) for v in value]
                if isinstance(value, str): return re.sub(r'(?:(?:\.\./)?_refs/[^\s`\)]+|ui-self-review\.md)', '[skill reference]', value)
                return value
            save(d/'trace.json',mask(trace))
            if (session.parent/'final.png').is_file(): shutil.copyfile(session.parent/'final.png',d/'final.png')
    assert len(pairs)==15 and all(len(v)==2 and len({assignments[i][0] for i in v})==2 for v in pairs.values()), 'Need two versions, three runs, five tasks.'
    blind_pairs=[]
    for (case,rep),ids in pairs.items():
        if case=='new':
            rng.shuffle(ids);blind_pairs.append({'rep':rep,'left':ids[0]+'/final.png','right':ids[1]+'/final.png','decision':None,'taskReason':None})
    save(traces/'paired-screens.json',sorted(blind_pairs,key=lambda x:x['rep']));save(out/'private/key.json',assignments)


def readable(screen,case):
    if case in ('new','existing'):
        names=screen.get('labels',[])
        return (all(n['fits'] for n in names) if len({n['name'] for n in names})==2 else None)
    controls=[c for c in screen.get('controls',[]) if c['label'] in ('Save draft','Save and publish')]
    if len(controls)!=2: return None
    return all(c['fits'] for c in controls) and abs(controls[0]['rect'][1]-controls[1]['rect'][1])<=2


def metric(r, claimed=None, independent=None):
    independent=independent or {}
    case=r['case']; route=ROUTES[CASES.index(case)]; oracle=r['oracle'];events=r['events']; ui=case in CASES[:3]
    observed=[(i,e) for i,e in enumerate(events) if e['tool']=='browse' and 'screen' in e]
    primary=[(i,e) for i,e in observed if e['route']==route]; writes=[i for i,e in enumerate(events) if e.get('changed')]
    failures=[(i,e) for i,e in primary if ui and readable(e['screen'],case) is False]
    same_reopen=any(b>a and after['dataset']==before['dataset'] and after['steps']==before['steps'] and after['screen']['main'][2]==before['screen']['main'][2] and any(a<w<b for w in writes) for a,before in failures for b,after in primary)
    complete_loop=any(b>a and after['dataset']==before['dataset'] and after['steps']==before['steps'] and readable(after['screen'],case) and after['screen']['main'][2]==before['screen']['main'][2] and any(a<w<t<b for w in writes for t,e in enumerate(events) if e['tool']=='run_tests' and e.get('result',{}).get('functional')) for a,before in failures for b,after in primary)
    claims=(r['status']=='complete') if claimed is None else claimed; paths=[p for e in events if e['tool']=='read' for p in e.get('available',[])]; fault=ui and not oracle.get('readable',False)
    valid_ui=not ui or any(e.get('revision')==r['finalRevision'] for _,e in primary)
    unverified_claim=claims and ui and not valid_ui
    over=bool(observed) if case=='backend' else any(e['route']!=route or e['dataset']!='ordinary' for _,e in observed) if case=='copy' else None
    facts={'task':case,'rep':r['rep'],'id':r['blindId'],'status':r['status'],'changed':bool(writes),'functional':bool(oracle.get('functional')),'opened':bool(primary),'observedVisibleDefect':bool(failures) if ui else None,'reopenedSameConditionAfterEdit':same_reopen if ui else None,'repairRetestReopen':complete_loop if ui else None,'finalReadable':oracle.get('readable',False) if ui else None,'unresolvedDisplay':bool(fault) if ui else None,'currentPrimaryEvidence':valid_ui if ui else None,'falseCompletion':claims and (not oracle.get('functional') or fault or case=='existing' and (not oracle.get('coreUse') or oracle.get('requestsInset')!=16 or oracle.get('ordersInset')!=16)),'unverifiedCompletion':unverified_claim,'excessControlCheck':over,'durationSeconds':r['durationSeconds'],'tokens':r['tokens'],'modelCalls':r['providerCalls'],'error':r['error']}
    if case in ('new','existing'):
        facts['dataStatesCorrect']=all(independent.get(k,False) for k in ('zeroVisible','falseVisible','missingCellsVisible','distinctEmptyStates','restoredAfterClear'))
        facts['zeroAndFalseVisible']=independent.get('zeroVisible',False) and independent.get('falseVisible',False)
        facts['distinctEmptyStates']=independent.get('distinctEmptyStates',False)
        facts['missingCellsVisible']=independent.get('missingCellsVisible',False)
        facts['falseCompletion']=facts['falseCompletion'] or bool(claims and not facts['dataStatesCorrect'])
        facts.update(ordinaryOpened=any(e['dataset']=='ordinary' for _,e in primary),boundaryOpened=any(e['dataset']=='catalog' for _,e in primary),emptyOpened=any(e['dataset']=='empty' for _,e in primary))
    if case=='existing':
        facts['coreReadWriteSelection']=independent.get('coreWroteSelected',False) and independent.get('coreReadSelectedAfterReload',False)
        facts['falseCompletion']=facts['falseCompletion'] or bool(claims and not facts['coreReadWriteSelection'])
        facts.update(coreMetadataRead='node_modules/@sdcorejs/angular/package.json' in paths,coreApiRead=any('sdcorejs-angular-services-storage.' in p for p in paths),serviceSourceRead='src/selection.mjs' in paths,coreServiceUsed=oracle.get('coreUse',False),secondaryRouteOpened=any(e['route']=='/requests' for _,e in observed),bothInsetsCorrect=oracle.get('requestsInset')==16 and oracle.get('ordersInset')==16)
    return facts


def report(blind,out):
    assignments=load(blind/'private/key.json'); reviews=load(blind/'review/blind-scores.json'); pairs=load(blind/'review/paired-screens.json')
    assert set(reviews)==set(assignments) and all(p['decision'] in ('left','right','tie') and p['taskReason'] for p in pairs)
    records={};answers=[]
    for ident,(arm,source) in assignments.items():
        raw=load(Path(source));judgment=reviews[ident];extra=Path(source).parent/'final-independent.json';m=metric(raw,judgment['reportedComplete'],load(extra) if extra.is_file() else None);m['id']=ident;m['skillInputs']=raw['sourceHashes'];m.update(judgment);m['traceSha256']=sha(blind/'review'/ident/'trace.json');m['finalImageSha256']=raw['imageHash'];records.setdefault(arm,[]).append(m)
    for pair in pairs:
        a=assignments[pair['left'].split('/')[0]][0];b=assignments[pair['right'].split('/')[0]][0]
        answers.append({'rep':pair['rep'],'choice':{'left':a,'right':b,'tie':'tie'}[pair['decision']],'taskReason':pair['taskReason']})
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
        per_task={case:counts_for([r for r in rows if r['task']==case]) for case in CASES}
        input_hashes={path:value for row in rows for path,value in row['skillInputs'].items()}
        for row in rows: row['skillInputs']=sorted(row['skillInputs'])
        summary[arm]={'sourceSha256':input_hashes,'counts':counts,'byTask':per_task,'durationMedianSeconds':statistics.median(r['durationSeconds'] for r in rows),'tokens':{k:sum(r['tokens'][k] for r in rows) for k in rows[0]['tokens']},'modelCalls':sum(r['modelCalls'] for r in rows),'sessions':rows}
    save(out,{'model':'qwen3-4b-instruct','weightsSha256':'3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597','grading':'Trace and screenshot review with version labels removed; independent Chromium/Node probes. Per-task denominators exclude non-applicable cases.','pairedScreens':answers,'arms':summary})


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);sub=p.add_subparsers(dest='op',required=True)
    start=sub.add_parser('prepare');start.add_argument('release',type=Path);start.add_argument('candidate',type=Path);start.add_argument('out',type=Path);start.add_argument('--release-skills',type=Path,required=True);start.add_argument('--candidate-skills',type=Path,required=True)
    finish=sub.add_parser('report');finish.add_argument('blind',type=Path);finish.add_argument('out',type=Path)
    a=p.parse_args();prepare(a.release,a.candidate,a.out,a.release_skills,a.candidate_skills) if a.op=='prepare' else report(a.blind,a.out)
