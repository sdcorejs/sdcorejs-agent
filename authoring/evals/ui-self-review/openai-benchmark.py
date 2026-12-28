"""Run registered agent tasks on OpenAI using immutable, explicitly public input bundles."""
import argparse
import asyncio
import base64
import contextvars
import hashlib
import importlib.util
import io
import json
import os
import re
import secrets
import shutil
import subprocess
import tarfile
import time
from pathlib import Path
from types import SimpleNamespace
from urllib import error,request
from playwright.async_api import async_playwright

BASE='2bcc38b9338a6bb428fd48c4b239dfaaca04284c'
PACK='authoring/evals/ui-self-review/'
CORE='sha512-NfJkOT9K5yvCzWg6ozMoQY+EgzWo4jt9mFO/5SQXf8sE+rcfRxq5nI9q3BsQQYdMg6Wb7yG8V6clSjK6rdaDEQ=='
MODEL='gpt-5.4-mini-2026-03-17'
ENDPOINT='https://api.openai.com/v1/responses'
CASE_ORDER=('new','existing','handoff','copy','backend')
CELL=contextvars.ContextVar('current_registered_cell')

def sha(blob):return hashlib.sha256(blob).hexdigest()
def write(path,data):path.write_text(json.dumps(data,indent=2,ensure_ascii=False)+'\n')

def public_snapshot(repo,revision,target,include_engine=False):
    if not re.fullmatch('[a-f0-9]{40}',revision):raise ValueError('Use an explicitly verified public commit SHA.')
    git=['git','-C',str(repo),'--no-optional-locks']
    remote=subprocess.check_output([*git,'branch','-r','--contains',revision],text=True)
    if not any('origin/' in row for row in remote.splitlines()):raise ValueError('Commit is not reachable on an observed origin remote ref.')
    args=[*git,'ls-tree','-rz',revision,'--','codex/skills/']
    if include_engine:args.append(PACK)
    objects=[]
    for item in subprocess.check_output(args).split(b'\0'):
        if not item:continue
        meta,path=item.split(b'\t');mode,kind,oid=meta.split();name=path.decode();relative=Path(name)
        if kind!=b'blob' or mode not in (b'100644',b'100755'):continue
        if not name.startswith('codex/skills/') and not(name.startswith(PACK+'agent-fixtures/') or relative.parent.as_posix()==PACK.rstrip('/') and (relative.name.startswith('agent-') and relative.suffix=='.py' or relative.name=='agent-results.json')):continue
        objects.append((relative,oid))
    data=subprocess.run([*git,'cat-file','--batch'],input=b'\n'.join(oid for _,oid in objects)+b'\n',capture_output=True,check=True).stdout
    target.mkdir(parents=True,exist_ok=True);pos=0;hashes={}
    for rel,oid in objects:
        stop=data.index(b'\n',pos);head=data[pos:stop].split();size=int(head[2]);contents=data[stop+1:stop+1+size];pos=stop+size+2
        if head[:2]!=[oid,b'blob']:raise ValueError('Unexpected public Git object.')
        if rel.is_absolute() or '..' in rel.parts:raise ValueError('Unexpected public path.')
        p=target/rel;p.parent.mkdir(exist_ok=True,parents=True)
        if p.exists() and p.read_bytes()!=contents:raise ValueError('Cached public snapshot changed.')
        if not p.exists():p.write_bytes(contents)
        hashes[str(rel)]=sha(contents)
    if not objects:raise ValueError('Empty public snapshot.')
    return sha(json.dumps(hashes,sort_keys=True).encode())

def public_runtime(source,cache,target,engine):
    lock=json.loads((source/'package-lock.json').read_text())['packages']['node_modules/@sdcorejs/angular']
    if (lock['version'],lock['integrity'],lock['resolved'])!=('22.3.7',CORE,'https://registry.npmjs.org/@sdcorejs/angular/-/angular-22.3.7.tgz'):raise ValueError('Unexpected Core package provenance.')
    digest=base64.b64decode(CORE.split('-',1)[1]);hx=digest.hex();archive=cache/'_cacache/content-v2/sha512'/hx[:2]/hx[2:4]/hx[4:];content=archive.read_bytes()
    if hashlib.sha512(content).digest()!=digest:raise ValueError('Public Core archive digest differs.')
    pkg=target/'node_modules/@sdcorejs/angular';pkg.mkdir(parents=True,exist_ok=True)
    with tarfile.open(fileobj=io.BytesIO(content),mode='r:gz') as t:
        for e in t:
            if not e.isfile() or not e.name.startswith('package/'):continue
            rel=Path(e.name.removeprefix('package/'))
            if rel.is_absolute() or '..' in rel.parts:raise ValueError('Invalid published package path.')
            p=pkg/rel;p.parent.mkdir(parents=True,exist_ok=True);body=t.extractfile(e).read()
            if p.exists() and p.read_bytes()!=body:raise ValueError('Cached public package changed.')
            if not p.exists():p.write_bytes(body)
    vendor=(source/'vendor.mjs').read_bytes();expected=json.loads((engine/'agent-results.json').read_text())['runtime']['runtimeHash']
    if sha(vendor)!=expected:raise ValueError('Compiled vendor differs from public registered runtime.')
    (target/'vendor.mjs').write_bytes(vendor);return expected

class FixedOrigin(request.HTTPRedirectHandler):
    def redirect_request(self,*args,**kwargs):return None

def model_api(key,private_roots):
    def invoke(messages,tools,seed):
        cell=CELL.get();inputs=[]
        for m in messages:
            if m['role']=='tool':inputs.append({'type':'function_call_output','call_id':m['tool_call_id'],'output':m['content']})
            else:
                if m.get('content'):inputs.append({'role':m['role'],'content':m['content']})
                for c in m.get('tool_calls',[]):inputs.append({'type':'function_call','call_id':c['id'],'name':c['function']['name'],'arguments':c['function']['arguments']})
        functions=[{'type':'function',**v['function'],'strict':False} for v in tools]
        body={'model':MODEL,'store':False,'reasoning':{'effort':'none'},'temperature':0.2,'max_output_tokens':750,'tool_choice':'required','tools':functions,'input':inputs}
        wire=json.dumps(body,ensure_ascii=False).encode()
        if any(secret and secret.encode() in wire for secret in [key,*private_roots]) or any(s in wire for s in (b'/tmp/',b'/workspace/',b'/home/agent/',b'file://')):raise ValueError('Private path or credential guard stopped the outgoing request.')
        req=request.Request(ENDPOINT,wire,{'Authorization':'Bearer '+key,'Content-Type':'application/json'})
        path=cell/'provider.jsonl';started=time.monotonic();request_number=sum(1 for _ in path.open())+1 if path.exists() else 1
        entry={'request':request_number,'payloadSha256':sha(wire),'localPairTag':seed}
        try:
            with request.build_opener(FixedOrigin()).open(req,timeout=120) as response:
                result=json.load(response);entry['http']=response.status
        except error.HTTPError as failed:
            try:info=json.load(failed).get('error',{})
            except (ValueError,AttributeError):info={}
            entry.update(http=failed.code,errorCode=info.get('code'),errorType=info.get('type'),param=info.get('param'));result=None
        except (OSError,error.URLError) as failed:
            entry.update(http=None,errorType=type(failed).__name__);result=None
        entry['seconds']=round(time.monotonic()-started,3)
        if result:
            entry.update(model=result.get('model'),responseIdSha256=sha(result['id'].encode()),status=result.get('status'),usage=result.get('usage',{}),incompleteReason=(result.get('incomplete_details') or {}).get('reason'))
        with path.open('a') as f:f.write(json.dumps(entry)+'\n')
        if not result:raise RuntimeError('Official provider request failed '+str(entry.get('http'))+' '+str(entry.get('errorCode'))+' '+str(entry.get('param')))
        if result['model']!=MODEL:raise RuntimeError('Returned model differs from the registered snapshot.')
        calls=[];content=''
        for item in result.get('output',[]):
            if item['type']=='function_call':calls.append({'id':item['call_id'],'type':'function','function':{'name':item['name'],'arguments':item['arguments']}})
            if item['type']=='message':content+=''.join(c.get('text','') for c in item.get('content',[]) if c.get('type')=='output_text')
        u=result.get('usage') or {};m={'role':'assistant','content':content or None,'tool_calls':calls}
        return {'choices':[{'message':m}],'system_fingerprint':result['model'],'usage':{'prompt_tokens':u.get('input_tokens',0),'completion_tokens':u.get('output_tokens',0),'prompt_tokens_details':{'cached_tokens':(u.get('input_tokens_details') or {}).get('cached_tokens',0)}}}
    return invoke

async def matrix(a):
    root=a.evidence.resolve();root.mkdir(exist_ok=True,parents=True);repo=a.repo.resolve();frozen=root/'public'/BASE
    base_hash=public_snapshot(repo,BASE,frozen,True);arm_tree=root/'public'/a.public_revision
    skill_hash=public_snapshot(repo,a.public_revision,arm_tree);engine=frozen/PACK;runtime=root/'public-runtime'
    vendor_hash=public_runtime(a.runtime,a.npm_cache,runtime,engine)
    s=importlib.util.spec_from_file_location('public_agent',engine/'agent-benchmark.py');actor=importlib.util.module_from_spec(s);s.loader.exec_module(actor)
    secret=os.environ.pop('OPENAI_API_KEY');actor.api=model_api(secret,[str(root),str(repo),str(a.runtime.resolve()),str(a.npm_cache.resolve())]);actor.MODEL=MODEL
    arm=root/a.arm;arm.mkdir(exist_ok=True);registration=arm/'registration.json';cases=[(c,r) for r in (1,2,3) for c in CASE_ORDER]
    config={'publicSkillsCommit':a.public_revision,'publicFixtureCommit':BASE,'fixtureSnapshot':base_hash,'skillSnapshot':skill_hash,'vendorSha256':vendor_hash,'coreIntegrity':CORE,'model':MODEL,'maxTurns':12,'maxOutputTokens':750,'temperature':0.2,'reasoning':'none','seedSupport':'Three matched task repetitions; provider does not accept a sampling seed.','source':'stateless Responses API; TLS fixed origin; real Chromium and Node'}
    if registration.exists() and json.loads(registration.read_text())!=config:raise ValueError('Registration differs from the existing arm.')
    write(registration,config);previous={}
    for f in arm.glob('*/receipt.json'):
        r=json.loads(f.read_text());t=(r['case'],r['rep'])
        if t in previous:raise ValueError('Duplicate registered subject.')
        previous[t]=r
    if any(not (w.parent/'receipt.json').is_file() for w in arm.glob('*/work')):raise ValueError('A registered session is still running or interrupted.')
    async with async_playwright() as pw:
        browser=await pw.chromium.launch(executable_path=str(a.chromium),headless=True,args=['--no-sandbox','--disable-background-networking'],env={'PATH':os.environ.get('PATH','')})
        sem=asyncio.Semaphore(a.parallel)
        async def cell(task):
            if task in previous:return previous[task]
            async with sem:
                ident=secrets.token_hex(8);dest=arm/ident;dest.mkdir();context=CELL.set(dest)
                try:return await actor.run_session(browser,SimpleNamespace(skills=arm_tree/'codex/skills',runtime=runtime),*task,dest)
                finally:CELL.reset(context)
        try:
            first=await cell(cases[0]);previous[cases[0]]=first
            if first['error'] and not first['providerCalls']:raise RuntimeError('No model call completed for the first registered cell. Inspect its sanitized provider receipt.')
            results=await asyncio.gather(*(cell(t) for t in cases))
        finally:await browser.close()
    write(arm/'manifest.json',{'registration':config,'sessions':[{k:g[k] for k in ('case','rep','blindId','status','error')} for g in results]})

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    for name in ('repo','evidence','runtime','npm-cache','chromium'):parser.add_argument('--'+name,type=Path,required=True)
    parser.add_argument('--public-revision',required=True);parser.add_argument('--arm',choices=('baseline','candidate'),required=True);parser.add_argument('--parallel',type=int,choices=(1,2,3,4),default=3)
    asyncio.run(matrix(parser.parse_args()))
