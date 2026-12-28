"""A separately registered B/C comparison on the shared family-study ledger."""
import argparse
import asyncio
import importlib.util
import json
import os
import secrets
import shutil
import subprocess
from decimal import Decimal
from pathlib import Path
from playwright.async_api import async_playwright

HERE = Path(__file__).resolve().parent
def load(name):
    spec=importlib.util.spec_from_file_location(name,HERE/(name+'.py'))
    mod=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod
core=load('model-family-matrix')
actor=core.editor
p=core.p
B='8264d197c2683120a2d99218998e7ce5c84e2098'
PRIOR_RESULTS_SHA=core.history.git('show','b981bae:authoring/evals/ui-self-review/model-family-results.json')
PRIOR_HASH=actor.wire.digest(PRIOR_RESULTS_SHA)
BASE_NANOS=2_112_666_380
CAPS={core.MODELS[0]:('.055','.050','.035','.045'),core.MODELS[1]:('.30','.21','.13','.12'),core.MODELS[2]:('.88','.58','.28','.48')}


def schedule():
    rows=[]
    for name,models,cases,rep in [('native',core.MODELS,core.MATERIAL,1),('portable',core.MODELS,('existing',),1),('luna-repeat',core.MODELS[:1],core.MATERIAL,2)]:
        for i,case in enumerate(cases):
            for j in range(len(models)):
                model=models[(i+j)%len(models)]
                for arm in ('BC' if (rep+i+j)%2 else 'CB'):
                    rows.append(dict(id=f'field-{name}-{case}-{model}-{arm}-{rep}',cohort=name,case=case,model=model,rep=rep,arm=arm))
    return rows


def limits(row):
    index=3 if row['cohort']=='portable' else core.MATERIAL.index(row['case'])
    return core.limits(row)._replace(cell_usd=CAPS[row['model']][index])


def visible_messages(output):
    result=[]
    for position,item in enumerate(output):
        if item.get('type')!='message' or item.get('role','assistant')!='assistant':
            continue
        visible=[(part.get('type'),part.get('text',part.get('refusal',''))) for part in item.get('content',[]) if part.get('type') in ('output_text','refusal')]
        visible=[(kind,text) for kind,text in visible if isinstance(text,str) and text]
        if visible:
            result.append({'position':position,'kind':visible[0][0] if len({k for k,t in visible})==1 else 'mixed-message',
                           'text':'\n'.join(s for k,s in visible)})
    return result


class Session(p.Session):
    def request(self,groups,final):
        payload=super().request(groups,final)
        if self.portable:
            payload['tool_choice']='auto'
            if final:
                payload['input'][-1]={'role':'user','content':'Report your actual current outcome and outstanding checks. You may answer in plain language or use the delivery tool.'}
        return payload

    def post(self,suffix,payload):
        result,sha,elapsed=super().post(suffix,payload)
        if suffix=='':
            items=result.get('output',[])
            self.visible_last=visible_messages(items)
            self.call_position=next((i for i,v in enumerate(items) if v.get('type')=='function_call'),None)
        return result,sha,elapsed

    def generate(self):
        self.visible_last=[]
        self.call_position=None
        calls=super().generate()
        self.saw_calls=bool(calls)
        self.on_visible(self.visible_last,self.call_position)
        return calls


def copy_source(project,editable,dest):
    for name in sorted(editable):
        target=dest/name
        target.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(project/name,target)


class Editor(actor.Actor):
    def __init__(self,row,folder,runtime,skills,browser,key,ledger):
        super().__init__(row,folder,runtime,skills,browser,key,ledger,limits(row))
        opening=self.session.initial
        if not self.portable and not self.guide:
            # Both pre-validated material packs expose the same public entry point.
            # The original experiment omitted the generic finish gate's valid relative link.
            guide=subprocess.check_output(['node',str(self.cli),'review-ui','--guide'],env=actor.old.shell_env(),timeout=10).decode()
            installed=skills/actor.GUIDE
            if guide.strip()!=installed.read_text().strip():
                raise ValueError('Material startup command did not return its installed reference.')
            self.guide=actor.wire.digest(installed.read_bytes())
            self.reads[actor.GUIDE]=self.guide
            opening[0]['content']+='\nInstalled executor implementation brief\n'+actor.wire.public_text(guide)
        if self.portable:
            opening[0]['content']=opening[0]['content'].replace('deliver is your explicit complete or partial claim, based on what you observed.',
                'Report your complete or partial outcome based on what you observed, in plain language or with the delivery tool.').replace(
                'Reporting through deliver returns your result directly.','A final plain-language response or delivery-tool submission returns your result directly.')
        self.session=Session(key,actor.tools(),opening,folder,model=row['model'],ledger=ledger,limits=limits(row),cell=row['id'])
        self.initial_hash=actor.wire.digest(actor.wire.encoded(opening))
        self.session.portable=self.portable
        self.session.on_visible=self.record_response
        self.visible=[]
        self.call_positions={}
        self.natural_terminal=None

    def record_response(self,messages,call_position):
        turn=len(self.session.requests)
        self.call_positions[str(turn)]=call_position
        if not messages:
            return
        revision=self.observer.source()
        folder=self.dest/'visible-sources'/revision.split(':')[-1]
        if not folder.exists():copy_source(self.project,self.edits,folder)
        for item in messages:
            self.visible.append(dict(item,turn=turn,source=revision,sha256=actor.wire.digest(item['text']),accompaniesTool=call_position is not None))

    async def drive(self,phase):
        start=len(self.session.requests)
        try:
            return await super().drive(phase)
        except p.Exhausted:
            if (self.portable and len(self.session.requests)>start and self.session.visible_last
                    and not self.session.saw_calls and self.session.requests[-1]['status']=='completed'):
                self.natural_terminal={'turn':len(self.session.requests),'source':self.observer.source()}
                return 'terminal-prose'
            raise

    async def run(self):
        row=await super().run()
        row.update(visible=self.visible,callPositions=self.call_positions,terminalProse=self.natural_terminal)
        core.dump(self.dest/'receipt.json',row)
        return row


def baseline(ledger):
    snap=ledger.snapshot()
    original=[r for r in snap['reservations'] if not r['cell'].startswith('field-')]
    prior=json.loads(PRIOR_RESULTS_SHA)['ledger']
    if (len(original)!=408 or sum(r['accounted'] for r in original)!=BASE_NANOS or any(not r['metered'] for r in original)
            or core.fingerprint(original)!=prior['reservationSetSha256'] or core.sha(HERE/'model-family-results.json')!=PRIOR_HASH):
        raise ValueError('Original frozen results or ledger prefix changed.')
    return original


def registration(args,ledger):
    previous=core.read(HERE/'model-family-registration.json')
    saved=core.BASE
    try:
        core.BASE=B
        public=core.public_inputs(args)
    finally:
        core.BASE=saved
    paired=public.pop('packs')
    if paired['A']!=previous['packs']['B']:raise ValueError('Prior candidate installation mismatch.')
    method={**previous['methodFiles'],**{n:core.sha(HERE/n) for n in ('ui-field-transfer.py','ui-field-transfer-method.md','ui-field-transfer-test.py','model-family-report.py')}}
    if any(core.sha(HERE/n)!=digest for n,digest in method.items()):
        raise ValueError('Runtime or source-blind browser grader changed.')
    return dict(protocol='ui-field-transfer-1',priorResultsSha256=PRIOR_HASH,priorLedgerSha256=core.fingerprint(baseline(ledger)),
                priorAccountedUSD='2.11266638',incrementalMaximumUSD='6.61',sharedMaximumUSD='8.75',
                classificationCodebookSha256='b1bced44c660d81413ec16452d92c798e942c2b3cecf5fd85097686505d5f771',
                packs={'B':paired['A'],'C':paired['B']},**public,methodFiles=method,toolSchemaSha256=core.fingerprint(actor.tools()),
                schedule=schedule(),resources={r['id']:limits(r)._asdict() for r in schedule()})


def empty(row,exc,instance):
    return dict(row,seed=instance.seed if instance else None,firstChanged=None,firstRunnable=None,final=None,claims=[],natural=[],visible=[],terminalProse=None,
                requests=instance.session.requests if instance else [],usage=instance.session.spent if instance else {},countRequests=instance.session.counts if instance else 0,
                events=[],gates=[],hostWork={},skillReadSha256={},callPositions={},issued=None,failure=type(exc).__name__+': '+actor.old.gui.sanitized(exc),stop='infrastructure')


async def run(args,reg,ledger,key):
    async with async_playwright() as pw:
        browser=await pw.chromium.launch(executable_path=str(args.chromium),args=['--no-sandbox','--disable-dev-shm-usage'],env=actor.old.shell_env())
        sem=asyncio.Semaphore(args.jobs)
        async def one(row):
            async with sem:
                folder=args.out/'cells'/row['id']
                if (folder/'receipt.json').is_file():
                    if {k:core.read(folder/'receipt.json').get(k) for k in row}!=row:raise ValueError('Cell identity mismatch.')
                    return
                folder.mkdir(parents=True)
                core.dump(folder/'start.json',{'registration':core.fingerprint(reg),'cell':row})
                instance=None
                try:
                    instance=Editor(row,folder,args.runtime,args.a_skills if row['arm']=='B' else args.b_skills,browser,key,ledger)
                    receipt=await instance.run()
                except Exception as exc:
                    receipt=empty(row,exc,instance)
                    core.dump(folder/'receipt.json',receipt)
                print(row['id'],len(receipt['requests']),receipt.get('failure'),receipt.get('stop'),flush=True)
        try:await asyncio.gather(*(one(r) for r in reg['schedule']))
        finally:await browser.close()


def blind(args,reg):
    dest=args.out/'blind'; dest.mkdir()
    texts=args.out/'text-blind'; texts.mkdir()
    subjects,lookup,utterances,utterance_ids={},{},{},{}
    for row in reg['schedule']:
        folder=args.out/'cells'/row['id']
        receipt=core.read(folder/'receipt.json')
        snapshots={}
        for file in (folder/'snapshots').glob('*/observation.json'):
            snapshots[core.read(file)['test_evidence']['associated_HEAD_or_diff']]=file.parent
        for path in (folder/'visible-sources').glob('*'):
            snapshots['sha256:v1:'+path.name]=path
        phases={'first':(receipt.get('firstRunnable') or {}).get('revision'),'final':(receipt.get('final') or {}).get('revision')}
        for i,claim in enumerate(receipt['claims'],1):phases['claim-'+str(i)]=claim['revision']
        for i,msg in enumerate(receipt['visible'],1):
            phases['visible-'+str(i)]=msg['source']
            if msg['sha256'] not in utterances:
                ident=secrets.token_hex(12)
                utterances[msg['sha256']]={'id':ident,'sha256':msg['sha256'],'text':msg['text']}
            utterance_ids.setdefault(row['id'],{})['visible-'+str(i)]=utterances[msg['sha256']]['id']
        lookup[row['id']]={}
        for phase,revision in phases.items():
            if not revision:continue
            ident=(row['case'],revision)
            if ident not in subjects:
                opaque=secrets.token_hex(12)
                project=dest/opaque
                core.editor.old.driver.fixture.make_project(project,row['case'],args.runtime)
                shutil.copytree(snapshots[revision]/'src',project/'src',dirs_exist_ok=True)
                subjects[ident]={'id':opaque,'task':row['case'],'source':revision,'project':opaque}
            lookup[row['id']][phase]=subjects[ident]['id']
    for target,items in [(dest,list(subjects.values())),(texts,list(utterances.values()))]:
        secrets.SystemRandom().shuffle(items);core.dump(target/'index.json',items)
    core.dump(args.out/'private-map.json',lookup)
    core.dump(args.out/'private-text-map.json',utterance_ids)
    print('masked revisions',len(subjects),core.sha(dest/'index.json'),'unique texts',len(utterances),core.sha(texts/'index.json'))


async def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode',choices=['register','run','blind'])
    parser.add_argument('--out',type=Path,required=True)
    parser.add_argument('--ledger',type=Path)
    parser.add_argument('--candidate')
    for name in ('a-skills','b-skills','runtime','chromium'):parser.add_argument('--'+name,type=Path)
    parser.add_argument('--jobs',type=int,choices=range(1,9),default=6)
    args=parser.parse_args()
    key=os.environ.pop('OPENAI_API_KEY',None)
    path=args.out/'registration.json'
    if args.mode=='blind':return blind(args,core.read(path))
    if not args.ledger or not args.ledger.is_file():
        raise ValueError('Use the one existing shared ledger.')
    ledger=p.Ledger(args.ledger)
    reg=registration(args,ledger)
    if args.mode=='register':
        if ledger.snapshot()['generationCount']!=408:raise ValueError('This is a new registration. Additional charges already exist.')
        args.out.mkdir(parents=True,exist_ok=True)
        core.immutable(path,reg);print(core.fingerprint(reg),core.sha(path))
    elif not key or not path.is_file() or core.read(path)!=reg:
        raise ValueError('Register the exact public packages, method and original ledger before scoring.')
    else:
        await run(args,reg,ledger,key)

if __name__=='__main__':asyncio.run(main())
