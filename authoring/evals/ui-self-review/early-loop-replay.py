"""Replay signed current evidence against a later installed verifier without any new model requests."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess


def read(path):
    return json.loads(path.read_bytes())


def fingerprint(value):
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':')).encode()).hexdigest()


def protected(receipt):
    return {'status': receipt['status'], 'uiStatus': receipt['ui_status'],
            'blockers': sorted((r['code'], r['path']) for r in receipt['blockers']),
            'evidenceRefs': sorted(receipt['evidence_refs'])}


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--run', type=Path, required=True)
    parser.add_argument('--skills', type=Path, required=True)
    parser.add_argument('--out', type=Path, required=True)
    args=parser.parse_args()
    os.environ.pop('OPENAI_API_KEY',None)
    registration=read(args.run/'registration.json')
    release=read(args.skills.parent/'release-source.json')
    rows=[]
    for cell in registration['schedule']:
        base=args.run/f"{cell['arm']}-{cell['case']}-{cell['rep']}"
        original=read(base/'receipt.json')
        obs=read(base/'snapshots/final/observation.json')
        current=base/'final-current.json'
        if read(current)!=obs['current'] or obs['current']['associated_HEAD_or_diff']!=original['final']['revision']:
            raise ValueError('Final trusted observer source differs from the recorded terminal checkout')
        expected=next(g['receipt'] for g in original['gates'] if g['kind']=='final')
        body={'requestedStatus':'complete','test_evidence':obs['test_evidence']}
        child=subprocess.run([shutil.which('node'), str(args.skills/'_refs/harness/verify-ui.mjs'),'--current',str(current)],
                             input=json.dumps(body).encode(),capture_output=True,timeout=10,env={'PATH':os.environ['PATH']})
        if child.returncode not in (0,1):
            raise RuntimeError('Unable to replay a registered terminal request')
        received=json.loads(child.stdout)
        a,b=protected(expected),protected(received)
        rows.append({**cell,'source':original['final']['revision'],'status':b['status'],'uiStatus':b['uiStatus'],
                     'blockerPaths':len(b['blockers']),'evidenceRefs':len(b['evidenceRefs']),
                     'protectedSha256':fingerprint(b),'sameStatus':a['status']==b['status'],
                     'sameUiStatus':a['uiStatus']==b['uiStatus'],'sameProtectedResult':a==b,
                     'identicalReceipt':received==expected})
    report={'delivery':{'sourceCommit':release['sourceCommit'],'packageSourceHash':release['sourceHash']},'candidate':registration['packs']['B']['sha'],
            'modelGenerations':0,'count':len(rows),'sameStatus':sum(r['sameStatus'] for r in rows),
            'sameUiStatus':sum(r['sameUiStatus'] for r in rows),'sameProtectedResult':sum(r['sameProtectedResult'] for r in rows),
            'identicalReceipt':sum(r['identicalReceipt'] for r in rows),'blockerPaths':sum(r['blockerPaths'] for r in rows),
            'evidenceRefs':sum(r['evidenceRefs'] for r in rows),'rows':rows}
    args.out.write_text(json.dumps(report,indent=2)+'\n')
    print(json.dumps({k:v for k,v in report.items() if k!='rows'}))
    if report['sameProtectedResult']!=len(rows):
        raise SystemExit(1)


if __name__=='__main__':
    main()
