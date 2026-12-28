"""Register, execute and mask matched model-family UI implementations under one spend ceiling."""
import argparse
import asyncio
import hashlib
import importlib.util
import json
import os
import secrets
import shutil
from decimal import Decimal
from pathlib import Path
from playwright.async_api import async_playwright

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('family_actor', HERE/'model-family-actor.py')
editor = importlib.util.module_from_spec(spec)
spec.loader.exec_module(editor)
history = editor.load('early-loop-matrix')
p = editor.p
BASE = 'de6ab3ae7f3a33ad158f21b4700d0baf2b15bd4d'
MODELS = ('gpt-6-luna','gpt-6.2-sol','gpt-6.2-astra')
CASES = ('existing','new','handoff','heldout','copy','backend')
MATERIAL = CASES[:3]
CAPS = dict(zip(MODELS,[
    ('.055','.050','.035','.040','.015','.015'),
    ('.36','.24','.15','.19','.04','.04'),
    ('1.28','.78','.38','.47','.07','.07')]))
FILES = ('agent-benchmark.py','agent-browser.py','agent-inspect.py','agent-boot.py','openai-repair-browser.py',
         'early-loop-agent.py','early-loop-provider.py','early-loop-heldout.py','early-loop-heldout-view.js',
         'early-loop-matrix.py','loop-observer.py','loop-observer-input.py','loop-observer-recheck.py',
         'early-loop-heldout-blind.py','early-loop-heldout-blind-ink.py','task-visual.py','task-visual-dom.js',
         'task-visual-chosen.py','task-visual-adjudicate.py','model-family-actor.py','model-family-matrix.py',
         'model-family-method.md','model-family-provider.py','model-family-prices.json','model-family-grade.py')
read = history.read
sha = history.identity
dump = editor.dump


def fingerprint(obj):
    return hashlib.sha256(json.dumps(obj,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()


def schedule(rep=1, models=MODELS, cases=CASES, cohort='registered'):
    rows=[]
    for index,case in enumerate(cases):
        for offset in range(len(models)):
            model = models[(index+offset)%len(models)]
            for arm in ('AB' if (rep+index+offset)%2 else 'BA'):
                rows.append({'id':f'{cohort}-{case}-{model}-{arm}-{rep}', 'case':case, 'model':model,'arm':arm,'rep':rep,'cohort':cohort})
    return rows


def repeat_schedule(headroom):
    credit = Decimal(str(headroom))
    models = MODELS if credit >= Decimal('6.66') else MODELS[:2] if credit >= Decimal('1.78') else ()
    return schedule(2,models,MATERIAL,'repeat') if models else []


def portable_schedule(credit):
    return [r for r in schedule(1,MODELS,('existing',),'portable') if r['arm']=='B'] if Decimal(str(credit)) >= Decimal('1.695') else []


def limits(row):
    task = row['case']
    control = task in ('copy','backend')
    return p.Limits(turns=7 if control else 24, per_output=768 if control else 4500,total_output=2300 if control else 24000,
                    total_input=20000 if control else 165000, tools=7 if control else 24,window=6000 if control else 11500,
                    cell_usd=CAPS[row['model']][CASES.index(task)],final_output=240 if control else 640)


def public_inputs(args):
    origin=history.git('remote','get-url','origin').decode().strip().removesuffix('.git')
    if origin!='https://github.com/sdcorejs/sdcorejs-agent':
        raise ValueError('Expected the public SDCoreJS agent repository.')
    packs={}
    for arm,ref,folder in [('A',BASE,args.a_skills),('B',args.candidate,args.b_skills)]:
        release=read(folder.parent/'release-source.json')
        if release['sourceCommit']!=ref:
            raise ValueError('Public npm pack source binding differs from requested revision.')
        packs[arm]={'sha':ref,'packageSourceHash':release['sourceHash'],'treeSha256':history.verify_tree(folder,history.git_blobs(ref,'codex/skills')),
                    'cliSha256':sha(folder.parent/'bin/skills.mjs')}
        # The installed CLI is copied from the public release pack recipe.
        cli=history.git('show',ref+':scripts/install-skills.mjs')
        if (folder.parent/'bin/skills.mjs').read_bytes()!=cli:
            raise ValueError('Installed CLI does not match the named public source.')
    refprefix=HERE.relative_to(history.ROOT).as_posix()
    fixtures={sub:history.verify_tree(HERE/sub,history.git_blobs(BASE,refprefix+'/'+sub)) for sub in ('agent-fixtures','early-loop-heldout-files')}
    prior=read(HERE/'early-loop-results.json')['registration']
    core=args.runtime/'node_modules/@sdcorejs/angular'
    published={f.relative_to(core).as_posix():sha(f) for f in core.rglob('*') if f.is_file() and 'node_modules' not in f.relative_to(core).parts and f.suffix in ('.ts','.mjs','.md','.json')}
    if (editor.wire.digest(editor.wire.encoded(sorted(published.items())))!=prior['core']['publicDeclarationsSha256']
            or read(core/'package.json')['version']!=prior['core']['version']
            or read(args.runtime/'package-lock.json')['packages']['node_modules/@sdcorejs/angular']['integrity']!=prior['core']['integrity']
            or sha(args.runtime/'vendor.mjs')!=prior['core']['vendorSha256'] or sha(args.chromium)!=prior['chromiumSha256']):
        raise ValueError('Mismatch with the public verified Core declarations, bundle or Chromium.')
    return dict(packs=packs,core=prior['core'],chromiumSha256=prior['chromiumSha256'],fixtures=fixtures)


def registration(args):
    rows=schedule()
    return {'protocol':'ui-model-families-1',**public_inputs(args),'methodFiles':{n:sha(HERE/n) for n in FILES},
            'toolSchemaSha256':fingerprint(editor.tools()),'absoluteUSD':'8.75','smokeMaxUSD':'.025','primaryMaxUSD':'8.56',
            'portableMinimumUSD':'1.695','repeatAllMinimumUSD':'6.66','repeatLunaSolMinimumUSD':'1.78',
            'cellLimits':{m:{c:limits({'case':c,'model':m})._asdict() for c in CASES} for m in MODELS},'reasoning':'low',
            'primaryCases':list(MATERIAL),'transferCase':'heldout','controlCases':list(CASES[-2:]),'schedule':rows,
            'possiblePortable':portable_schedule('1.695'),'possibleRepeat':repeat_schedule('6.66'),
            'smokeRegistrationFileSha256':sha(args.out/'smoke-registration.json') if (args.out/'smoke-registration.json').is_file() else None}


def immutable(path,obj):
    if path.exists():
        if read(path)!=obj:
            raise ValueError('Inputs or schedule differ from immutable '+path.name)
    else:
        dump(path,obj)


def funding(path,ledger,choose):
    if path.exists():
        result=read(path)
        if choose(result['headroomUSD'])!=result['schedule']:
            raise ValueError('Optional cohort inconsistent with its recorded headroom.')
        return result
    snapshot=ledger.snapshot()
    available=Decimal(str(snapshot['ceilingUSD']))-Decimal(str(snapshot['accountedUSD']))
    result={'headroomUSD':str(available),'accountedUSD':snapshot['accountedUSD'],'pendingUSD':snapshot['pendingUSD'],
            'ledgerSha256':fingerprint(snapshot),'schedule':choose(available)}
    immutable(path,result)
    return result


def all_scheduled(out,reg):
    rows=list(reg['schedule'])
    for name in ('portable-decision','repeat-decision'):
        rows.extend(read(out/(name+'.json'))['schedule'])
    return rows


async def run(args,reg,key):
    ledger=p.Ledger(args.out/'budget.sqlite')
    sem=asyncio.Semaphore(args.jobs)
    async with async_playwright() as pw:
        browser=await pw.chromium.launch(executable_path=str(args.chromium),args=['--no-sandbox','--disable-dev-shm-usage'],env=editor.old.shell_env())
        async def one(row):
            folder=args.out/'cells'/row['id']
            async with sem:
                if (folder/'receipt.json').is_file():
                    if {k:read(folder/'receipt.json').get(k) for k in row}!=row:
                        raise ValueError('Cell identity changed.')
                    return
                folder.mkdir(parents=True,exist_ok=True)
                if (folder/'start.json').exists():
                    raise ValueError('Previously started cell cannot be replayed: '+row['id'])
                dump(folder/'start.json',{'registration':fingerprint(reg),'cell':row})
                obj=None
                try:
                    obj=editor.Actor(row,folder,args.runtime,args.a_skills if row['arm']=='A' else args.b_skills,browser,key,ledger,limits(row))
                    result=await obj.run()
                except Exception as exc:
                    # Preserve even constructor failures. The shared ledger is authoritative for uncertain spend.
                    result=dict(row,failure=type(exc).__name__+': '+editor.old.gui.sanitized(exc),events=[],claims=[],natural=[],gates=[],
                                requests=(obj.session.requests if obj else []),usage=(obj.session.spent if obj else {}),
                                seed=(obj.seed if obj else None),firstRunnable=None,firstChanged=None,final=None,issued=None,
                                hostWork={},skillReadSha256={},stop='infrastructure',countRequests=(obj.session.counts if obj else 0))
                    dump(folder/'receipt.json',result)
                print(row['id'],'calls',len(result['requests']),'stop',result.get('stop'),'failure',result.get('failure'),flush=True)
        try:
            await asyncio.gather(*(one(row) for row in reg['schedule']))
            for name,choose in [('portable-decision',portable_schedule),('repeat-decision',repeat_schedule)]:
                decision=funding(args.out/(name+'.json'),ledger,choose)
                print(name,decision['headroomUSD'],len(decision['schedule']),flush=True)
                await asyncio.gather(*(one(row) for row in decision['schedule']))
        finally:
            await browser.close()


def blind(args,reg):
    dest=args.out/'blind'
    dest.mkdir()
    subjects,key={},{}
    for row in all_scheduled(args.out,reg):
        cell=args.out/'cells'/row['id']
        receipt=read(cell/'receipt.json')
        snapshots={}
        for p in sorted((cell/'snapshots').glob('*/observation.json')):
            snap=read(p)
            rev=snap['test_evidence']['associated_HEAD_or_diff']
            snapshots[rev]=p.parent
        phases={'first':(receipt.get('firstRunnable') or {}).get('revision'),'final':(receipt.get('final') or {}).get('revision')}
        phases.update({'claim-'+str(i+1):claim['revision'] for i,claim in enumerate(receipt.get('claims',[]))})
        phases.update({'natural-'+str(i+1):claim['source'] for i,claim in enumerate(receipt.get('natural',[]))})
        key[row['id']]={}
        for phase,revision in phases.items():
            if not revision: continue
            identity=(row['case'],revision)
            if identity not in subjects:
                ident=secrets.token_hex(12)
                target=dest/ident
                target.mkdir()
                # Restore from the immutable stated seed contract, then replace only source files in the captured revision.
                if row['case']=='heldout':
                    editor.old.load('early-loop-heldout').setup(target)
                else:
                    editor.old.driver.fixture.make_project(target,row['case'],args.runtime)
                shutil.copytree(snapshots[revision]/'src',target/'src',dirs_exist_ok=True)
                subjects[identity]={'id':ident,'source':revision,'task':row['case'],'project':ident}
            key[row['id']][phase]=subjects[identity]['id']
    masked=list(subjects.values())
    secrets.SystemRandom().shuffle(masked)
    dump(dest/'index.json',masked)
    dump(args.out/'private-map.json',key)
    print(len(masked),'distinct, masked snapshots',sha(dest/'index.json'))


async def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode',choices=['register','run','blind'])
    parser.add_argument('--out',type=Path,required=True)
    parser.add_argument('--candidate')
    for name in ('a-skills','b-skills','runtime','chromium'):
        parser.add_argument('--'+name,type=Path)
    parser.add_argument('--jobs',type=int,choices=range(1,9),default=6)
    args=parser.parse_args()
    key=os.environ.pop('OPENAI_API_KEY',None)
    path=args.out/'registration.json'
    if args.mode=='blind':
        return blind(args,read(path))
    reg=registration(args)
    if args.mode=='register':
        immutable(path,reg)
        print('registered',fingerprint(reg),len(reg['schedule']),'mandatory')
        return
    if not key or not path.exists() or read(path)!=reg:
        raise ValueError('First register the exact models, inputs and binaries in the same authorized run directory.')
    await run(args,reg,key)

if __name__=='__main__':
    asyncio.run(main())
