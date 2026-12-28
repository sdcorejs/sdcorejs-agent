"""Stage the historical first-pass driver and run one source-bound transport recovery."""
import argparse
import hashlib
import importlib.util
import itertools
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

HERE=Path(__file__).resolve().parent
DRIVER=HERE/'agent-benchmark.py'
FIRST='d5879a368f798ced81f325ba71f6386f5a9ded0caf7d5bac68d65b8f88519475'
NEUTRAL='0f5c05d6f0d2b5de77ce6b308ffed53140aa708555f649e589f1995a7224dbcc'
ORDER=('backend','copy','handoff','new','existing')
CELLS=set(itertools.product(ORDER,(1,2,3)))
spec=importlib.util.spec_from_file_location('registered_grader',HERE/'agent-grade.py')
grade=importlib.util.module_from_spec(spec)
spec.loader.exec_module(grade)


def stage(destination):
    if grade.sha(DRIVER)!=NEUTRAL:
        raise ValueError('The neutral adapter differs from the registered SHA-256.')
    body=DRIVER.read_text().replace('import copy\n','',1)
    body=body.replace('            wire_message=copy.deepcopy(message)\n            messages.append(wire_message); transcripts.append(message)',
                      '            messages.append(message); transcripts.append(message)',1)
    start=body.index('                except json.JSONDecodeError:\n')
    end=body.index('                except Exception as exc:\n',start)
    original=(body[:start]+body[end:]).encode()
    if hashlib.sha256(original).hexdigest()!=FIRST:
        raise ValueError('Could not reconstruct the registered first-pass adapter.')
    destination.mkdir(parents=True,exist_ok=True)
    if any(destination.iterdir()):raise ValueError('Use an empty staging directory.')
    (destination/DRIVER.name).write_bytes(original)
    for f in HERE.glob('agent-*.py'):
        if f!=DRIVER:shutil.copyfile(f,destination/f.name)
    shutil.copytree(HERE/'agent-fixtures',destination/'agent-fixtures')
    print('Staged first-pass adapter',FIRST)


def exclusive(path,data):
    with path.open('xb') as handle:handle.write(data)


def clean_original(arm,skills,runtime):
    path=arm/'manifest.json'; manifest=grade.load(path)
    rows=manifest['sessions']; ids={c['blindId'] for c in rows}
    if len(rows)!=15 or len(ids)!=15 or {(c['case'],c['rep']) for c in rows}!=CELLS:
        raise ValueError('Both original manifests must cover all 15 unique registered cells.')
    stored={p.parent.name for p in arm.glob('*/receipt.json')}
    started={p.parent.name for p in arm.glob('*/work')}
    if stored!=ids or started!=ids:
        raise ValueError('Use clean original runs. Duplicate, unfinished or prior replacement subjects are present.')
    metadata=arm/'adapter-protocol.json'
    known=grade.load(metadata) if metadata.exists() else {}
    historical_binding=known.get('initialSha256')==FIRST and known.get('neutralRecoverySha256')==NEUTRAL
    adapter_hash=manifest['inputs']['agent-benchmark.py']
    if adapter_hash!=FIRST and not (historical_binding and adapter_hash==NEUTRAL):
        raise ValueError('This is not the staged original actor adapter.')
    if manifest.get('temperature')!=0.2 or manifest.get('maxTurns')!=12 or manifest.get('model')!='qwen3-4b-instruct':
        raise ValueError('Original model settings differ from the registered design.')
    if grade.sha(runtime/'vendor.mjs')!=manifest['runtimeHash']:
        raise ValueError('The consumer runtime differs from the original manifest.')
    if any(grade.sha(HERE/p)!=h for p,h in manifest['inputs'].items() if p.startswith('agent-fixtures/') or p=='agent-browser.py'):
        raise ValueError('The fixture or browser tool differs from the first pass.')
    eligible={}
    for c in rows:
        receipt=arm/c['blindId']/'receipt.json';raw=grade.load(receipt)
        if any(c[key]!=raw[key] for key in ('case','rep','blindId','status','error')) or grade.saved_revision(receipt)!=raw['finalRevision']:
            raise ValueError('The original manifest, actor receipt and work tree must agree.')
        if any(grade.sha(skills/p)!=h for p,h in raw['sourceHashes'].items()):raise ValueError('Installed guidance changed.')
        if any(grade.sha(HERE/'agent-fixtures'/Path(p).name)!=h for p,h in raw['initial'].items()):raise ValueError('Registered fixture bytes changed.')
        if raw['error']:
            if raw['error']!='Loopback model HTTP 500 (500)' or not grade.malformed_actions(receipt.parent):
                raise ValueError('This failure is outside the registered malformed-history transport recovery.')
            eligible[c['blindId']]=(c['case'],c['rep'])
    return manifest,eligible


def matched(args):
    arms=(args.release,args.candidate); skills=(args.release_skills,args.candidate_skills)
    marker=args.release/'matched-recovery-reservation.json'
    if args.action=='resume' and marker.exists():raise ValueError('This registered recovery pass has already been reserved.')
    if grade.sha(DRIVER)!=NEUTRAL:raise ValueError('The neutral actor adapter differs from its registered digest.')
    plans=[clean_original(arm,skill,args.runtime) for arm,skill in zip(arms,skills)]
    if {k:v for k,v in plans[0][0].items() if k!='sessions'}!={k:v for k,v in plans[1][0].items() if k!='sessions'}:
        raise ValueError('The two original arms use different runtime settings.')
    for arm,(manifest,_) in zip(arms,plans):
        frozen=arm/'first-pass-manifest.json';original=(arm/'manifest.json').read_bytes()
        if frozen.is_file() and frozen.read_bytes()!=original:raise ValueError('A frozen original manifest changed.')
        if args.action=='snapshot' and not frozen.exists():exclusive(frozen,original)
        if not frozen.is_file():raise ValueError('Snapshot both original manifests before the single recovery pass.')
        bound=arm/'first-pass-receipts.json'
        actor_bytes={c['blindId']:{'receipt':grade.sha(arm/c['blindId']/'receipt.json'),'turns':grade.sha(arm/c['blindId']/'assistant-turns.json')} for c in manifest['sessions']}
        if bound.is_file() and grade.load(bound)!=actor_bytes:raise ValueError('An original actor receipt or transcript changed after the snapshot.')
        if args.action=='snapshot' and not bound.exists():exclusive(bound,(json.dumps(actor_bytes,indent=2)+'\n').encode())
        if not bound.is_file():raise ValueError('The original actor receipt bindings are missing.')
    if args.action=='snapshot':
        print('Frozen original receipts; eligible transport failures per arm:',*[len(e) for _,e in plans]);return
    eligible_count=sum(len(e) for _,e in plans)
    reservation={'firstPassSha256':[grade.sha(a/'first-pass-manifest.json') for a in arms],
                 'firstPassActorBindingsSha256':[grade.sha(a/'first-pass-receipts.json') for a in arms],
                 'eligibleOriginals':[sorted(e) for _,e in plans],'allowedReplaysPerEligibleCell':1,'state':'reserved'}
    exclusive(marker,(json.dumps(reservation,indent=2)+'\n').encode())
    for arm in arms:
        protocol=arm/'adapter-protocol.json'
        if not protocol.exists():
            grade.save(protocol,{'initialSha256':FIRST,'neutralRecoverySha256':NEUTRAL,
                                 'replacementRule':'One matched replay for the original malformed-history HTTP 500. Healthy actor sessions retain their original IDs.'})
    status=0
    if eligible_count:
        env=os.environ.copy();env.pop('OPENAI_API_KEY',None);env['PYTHONDONTWRITEBYTECODE']='1'
        command=[sys.executable,str(DRIVER),'--resume','--skills',str(skills[0]),'--other-skills',str(skills[1]),
                 '--out',str(arms[0]),'--other-out',str(arms[1]),'--runtime',str(args.runtime),'--chromium',str(args.chromium),
                 '--cases',','.join(ORDER),'--repetitions','3','--parallel','4']
        status=subprocess.run(command,env=env).returncode
    unresolved=[]
    for arm,skill,(manifest,eligible) in zip(arms,skills,plans):
        final=grade.load(arm/'manifest.json')['sessions']; by_cell={(c['case'],c['rep']):c for c in final}
        if len(final)!=15 or set(by_cell)!=CELLS:raise ValueError('Recovery failed to preserve the 15 registered cells.')
        original_ids={c['blindId'] for c in manifest['sessions']}; new_ids=set()
        for c in manifest['sessions']:
            chosen=by_cell[c['case'],c['rep']];replaced=chosen['blindId']!=c['blindId']
            if replaced!=(c['blindId'] in eligible):raise ValueError('A healthy subject changed or an eligible retry was not recorded.')
            if replaced:
                new_ids.add(chosen['blindId']);receipt=arm/chosen['blindId']/'receipt.json';retry=grade.load(receipt)
                if any(chosen[k]!=retry[k] for k in ('case','rep','status','error')) or grade.saved_revision(receipt)!=retry['finalRevision']:
                    raise ValueError('The matched retry receipt differs from its final manifest or source.')
                previous=grade.load(arm/c['blindId']/'receipt.json')
                if retry['initial']!=previous['initial'] or any(grade.sha(skill/p)!=h for p,h in retry['sourceHashes'].items()):
                    raise ValueError('A matched replay used different fixture or installed skill bytes.')
            if chosen['error']:unresolved.append({'task':c['case'],'rep':c['rep'],'error':chosen['error']})
        if {p.parent.name for p in arm.glob('*/receipt.json')}!=original_ids|new_ids or len(new_ids)!=len(eligible):
            raise ValueError('The recorded subjects exceed the one-replay allowance.')
    reservation.update(state='finished',unscorable=unresolved,driverExit=status);grade.save(marker,reservation)
    print('Completed matched replay pass:',eligible_count,'eligible,',len(unresolved),'remain technically unscorable.')
    if status and not unresolved:raise ValueError('The neutral runner exited unsuccessfully without a matching technical receipt.')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);commands=parser.add_subparsers(dest='action',required=True)
    stage_args=commands.add_parser('stage-first-pass');stage_args.add_argument('destination',type=Path)
    for name in ('snapshot','resume'):
        action=commands.add_parser(name);action.add_argument('release',type=Path);action.add_argument('candidate',type=Path)
        for flag in ('release-skills','candidate-skills','runtime'):action.add_argument('--'+flag,type=Path,required=True)
        if name=='resume':action.add_argument('--chromium',type=Path,required=True)
    config=parser.parse_args()
    stage(config.destination) if config.action=='stage-first-pass' else matched(config)
