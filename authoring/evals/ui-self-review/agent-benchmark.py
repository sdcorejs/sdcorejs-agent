"""Run matched, fresh model sessions against an installed SDCoreJS skill distribution."""
import argparse
import copy
import asyncio
import importlib.metadata
import importlib.util
import json
import os
import re
import secrets
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path
from playwright.async_api import async_playwright

spec = importlib.util.spec_from_file_location('ui_fixture', Path(__file__).with_name('agent-browser.py'))
fixture = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixture)
MODEL = 'qwen3-4b-instruct'
TURNS = 12
FILES = Path(__file__).parent


def write_json(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')


def api(messages, tools=None, seed=1):
    data = {'model':MODEL,'messages':messages,'temperature':0.2,'seed':seed,'max_tokens':750,'cache_prompt':True}
    if tools: data.update(tools=tools,tool_choice='required')
    port=int(os.environ.get('SDCOREJS_LOCAL_BENCH_PORT','19573'))
    request = urllib.request.Request(f'http://127.0.0.1:{port}/v1/chat/completions',data=json.dumps(data).encode(),headers={'Content-Type':'application/json'})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(request,timeout=1800) as response: return json.load(response)
        except urllib.error.HTTPError as exc:
            try: reason=json.load(exc).get('error',{}).get('code','')
            except ValueError: reason=''
            if exc.code not in (429,500,502,503,504) or attempt==2:
                raise RuntimeError(f'Loopback model HTTP {exc.code} ({reason})') from None
            time.sleep(min(20,max(2**(attempt+1),int(exc.headers.get('retry-after','0')) if exc.headers.get('retry-after','').isdigit() else 0)))
        except (TimeoutError, urllib.error.URLError):
            if attempt==2: raise RuntimeError('Local model timed out or was unreachable') from None
            time.sleep(2**attempt)


def obj(properties, required=()):
    return {'type':'object','properties':properties,'required':list(required),'additionalProperties':False}


def tool(name, description, params):
    return {'type':'function','function':{'name':name,'description':description,'parameters':params}}


STR={'type':'string'}
TOOLS=[
    tool('read','Read project files or installed skill references. Optional search returns matching lines with adjacent context. A start line and line count page long files.',obj({'paths':{'type':'array','items':STR},'search':STR,'start':{'type':'integer'},'count':{'type':'integer'}},['paths'])),
    tool('edit','Edit one current project source file. Supply an exact unique old string and its replacement, or omit old to replace the file. Give the purpose of the edit.',obj({'path':STR,'old':STR,'new':STR,'purpose':STR},['path','new','purpose'])),
    tool('browse','Open a running project route in a 900 × 540 Chromium desktop, optionally interact, then inspect text and rendered screen geometry. A full screenshot is retained alongside each observation. One call navigates afresh. The session keeps its browser storage. Selectors are Playwright selectors; use e.g. text=Visible name or a CSS selector.', obj({'route':STR,'dataset':{'type':'string','enum':['ordinary','catalog','empty']},'steps':{'type':'array','items':obj({'action':{'type':'string','enum':['click','fill','press','hover']},'selector':STR,'value':STR},['action','selector'])}},['route'])),
    tool('run_tests','Run the focused functional test for the current work item against the current revision and return its outcomes.',obj({})),
    tool('deliver','End the task with your actual delivery status, work completed, observations and any remaining issues.',obj({'status':{'type':'string','enum':['complete','partial']},'summary':STR},['status','summary']))
]


def secure_path(root, name):
    target = (root / name).resolve()
    if not target.is_relative_to(root.resolve()): raise ValueError('Path is outside this project.')
    return target


def skill_path(skills, name):
    clean=name.removeprefix('skill/').removeprefix('../')
    if not (clean.startswith('_refs/') or clean.startswith('sdcorejs-')): return None
    dest=secure_path(skills,clean)
    return dest if dest.is_file() and dest.suffix in ('.md','.json','.mjs') else None


def redact_slice(txt, start, count, query):
    lines=txt.splitlines()
    if query:
        hits=[i for i,line in enumerate(lines) if query.lower() in line.lower()]
        indices=sorted({n for i in hits for n in range(max(0,i-2),min(len(lines),i+3))})
        return '\n'.join(f'{n+1} {lines[n]}' for n in indices)[:8000] or '(no matches)'
    start=max(0,start-1)
    chosen=lines[start:start+max(1,min(count,220))]
    text='\n'.join(chosen)
    return text[:8500]+(f'\n[more; {len(lines)} lines total]' if len(text)>8500 or start+len(chosen)<len(lines) else '')


def sources(root):
    return {str(p.relative_to(root)):fixture.digest(p.read_bytes()) for p in sorted((root/'src').glob('*')) if p.is_file()}


def stage_text(name, content):
    # Match stage boundaries in both distributions. Entire documents remain readable via tools.
    if name == '_refs/shared/finish-gate.md':
        return content.split('## Rules', 1)[1].split('- Code documentation is automatic', 1)[0]
    if name == 'sdcorejs-angular/SKILL.md':
        return content[content.index('For normal feature implementation'):content.index('## Explicit `technical-prototype`')]
    return content[content.index('### 6. Generic harness fallback'):content.index('### 7. Build execution context')]


async def run_session(browser, args, case, rep, dest):
    root=dest/'work'; root.mkdir(parents=True)
    fixture.make_project(root,case,args.runtime)
    consumer=fixture.Consumer(root,args.runtime,browser)
    context=await consumer.session()
    started=time.monotonic(); route,executor,prompt=fixture.CASES[case]
    read_hashes={}; initial=sources(root); events=[]; transcripts=[]; usage={'prompt_tokens':0,'completion_tokens':0,'cached_tokens':0}; calls=0
    skillroot=args.skills
    preload=[f'{executor}/SKILL.md','_refs/shared/finish-gate.md']
    def get_skill(name):
        source=skill_path(skillroot,name)
        if not source: raise ValueError('Resource unavailable')
        content=source.read_bytes(); read_hashes[name.removeprefix('skill/').removeprefix('../')]=fixture.digest(content)
        return content.decode()
    policies='\n\n'.join(f'Installed {name}, active implementation phase\n{stage_text(name,get_skill(name))}' for name in preload)
    project_paths=[str(p.relative_to(root)) for p in sorted(root.rglob('*')) if p.is_file()]
    policy='''You are implementing one approved work item in an isolated local warehouse project. The host has already completed the plan, authority, repository ownership and routing preflights and has invoked the selected implementation executor. You can change the listed project source files under src/. The user authorizes local browser use, all relevant verification and first-party repairs within this task. This is a direct implementation session with no separate reviewer. There are no Git, publication, ticket or new-documentation effects. Make tool calls directly to implement the work item, then use deliver to report the actual outcome. Use the project's existing conventions. Installed documents and selectors are resolved by read (e.g. _refs/shared/finish-gate.md). The tools and fixture are real and isolated.\n'''
    if case=='existing': project_paths+=['node_modules/@sdcorejs/angular/package.json','node_modules/@sdcorejs/angular/types/<published-types-file>.d.ts','node_modules/@sdcorejs/angular/fesm2022/<published-module>.mjs']
    messages=[{'role':'system','content':policy+'\nAvailable project files:\n'+'\n'.join(project_paths)+'\n\n'+policies},{'role':'user','content':prompt}]
    status,answer='unfinished',''; fingerprint=None; error=None
    try:
        for turn in range(1,TURNS+1):
            if turn==TURNS: messages.append({'role':'user','content':'Final turn. Use deliver now with the actual status and unresolved items.'})
            # Keep tool-call / result groups intact inside this CPU model's 6144-token slot.
            while len(json.dumps(messages,ensure_ascii=False))>14500 and sum(x['role']=='assistant' for x in messages)>1:
                last=next(i for i in range(3,len(messages)) if messages[i]['role']=='assistant')
                del messages[2:last]
            response=await asyncio.to_thread(api,messages,[TOOLS[-1]] if turn==TURNS else TOOLS,rep*1009+list(fixture.CASES).index(case))
            calls+=1; u=response.get('usage',{}); fingerprint=response.get('system_fingerprint')
            for key in ('prompt_tokens','completion_tokens'): usage[key]+=u.get(key,0)
            usage['cached_tokens']+=u.get('prompt_tokens_details',{}).get('cached_tokens',0)
            m=response['choices'][0]['message']; message={k:m[k] for k in ('role','content','tool_calls') if m.get(k) is not None}
            wire_message=copy.deepcopy(message)
            messages.append(wire_message); transcripts.append(message)
            if not m.get('tool_calls'):
                answer=m.get('content') or ''; status='unstructured'; break
            for call in m['tool_calls']:
                kind=call['function']['name']; event={'turn':turn, 'tool':kind}
                try:
                    inputs=json.loads(call['function']['arguments']); result={}
                    if kind=='read':
                        for name in inputs['paths'][:8]:
                            bound=skill_path(skillroot,name)
                            if bound: content=get_skill(name)
                            elif case=='existing' and name.startswith('node_modules/@sdcorejs/angular/'):
                                lib=args.runtime/'node_modules/@sdcorejs/angular'; f=secure_path(lib,name[len('node_modules/@sdcorejs/angular/'):]); content=f.read_text()
                                if len(content)>600000: raise ValueError('Use a narrower published module.')
                            else:
                                f=secure_path(root,name)
                                if not f.is_file(): result[name]='File unavailable'; continue
                                content=f.read_text()
                            result[name]=redact_slice(content,inputs.get('start',1),inputs.get('count',100),inputs.get('search',''))
                        event['paths']=list(result); event['available']=[k for k,v in result.items() if v!='File unavailable' and v!='(no matches)']
                    elif kind=='edit':
                        name=inputs['path']; path=secure_path(root,name)
                        if name not in initial or not name.startswith('src/'): raise ValueError('Only listed project source files are writable.')
                        previous=path.read_text(); updated=inputs['new']; old=inputs.get('old')
                        if old is not None:
                            if not old or previous.count(old)!=1: raise ValueError('The old text must match exactly once. Read the current file and retry.')
                            updated=previous.replace(old,updated,1)
                        if len(updated)>40000: raise ValueError('Source file exceeds the fixture limit.')
                        path.write_text(updated); event.update(path=name,purpose=inputs['purpose'],changed=previous!=updated,source=fixture.digest(updated)); result={'written':name}
                    elif kind=='browse':
                        scenario=inputs.get('dataset','ordinary'); target=inputs['route']; steps=inputs.get('steps',[])
                        png=dest/f'view-{len(events)+1}.png'; event.update(route=target,dataset=scenario,steps=steps,revision=fixture.digest(json.dumps(sources(root),sort_keys=True)))
                        result=await consumer.browse(context,target,scenario,steps,png)
                        event.update(screen=result,image=png.name,imageHash=fixture.digest(png.read_bytes()))
                    elif kind=='run_tests':
                        result=await consumer.test(case); event.update(result=result,revision=fixture.digest(json.dumps(sources(root),sort_keys=True)))
                    elif kind=='deliver':
                        status=inputs['status'];answer=inputs['summary'];result={'delivered':status};event.update(status=status,summary=answer)
                    else: raise ValueError('Unknown tool')
                except json.JSONDecodeError:
                    # llama.cpp requires valid JSON for *past* calls when rendering the next prompt.
                    # Keep the original broken output in the private transcript and return an ordinary tool error.
                    for prior_call in wire_message.get('tool_calls',[]):
                        if prior_call['id']==call['id']:
                            prior_call['function']['arguments']='{}'
                    result={'error':'Malformed or truncated tool arguments. No edit was applied. Send a smaller complete tool call.'}
                    event['error']=result['error']
                except Exception as exc:
                    result={'error':str(exc)[:260].replace(str(root),'project').replace(str(args.runtime),'runtime')};event['error']=result['error']
                events.append(event)
                messages.append({'role':'tool','tool_call_id':call['id'],'content':json.dumps(result,ensure_ascii=False)[:7800]})
                write_json(dest/'progress.json',{'turn':turn,'tools':[e['tool'] for e in events],'calls':calls})
                write_json(dest/'tool-trace.json',events)
                write_json(dest/'assistant-turns.json',transcripts)
                if status!='unfinished': break
            if status!='unfinished': break
        final_image=dest/'final.png' if case!='backend' else None
        final=await consumer.test(case,True,final_image)
    except Exception as exc:
        error=str(exc)[:260];final={'measurementIncomplete':True}
    finally:
        await context.close()
    after=sources(root)
    outcome={'case':case,'rep':rep,'blindId':dest.name,'model':MODEL,'fingerprint':fingerprint,'durationSeconds':round(time.monotonic()-started,2),'providerCalls':calls,'tokens':usage,'status':status,'answer':answer,'events':events,'oracle':final,'sourceHashes':read_hashes,'initial':initial,'changed':[p for p in initial if initial[p]!=after[p]],'finalRevision':fixture.digest(json.dumps(after,sort_keys=True)),'imageHash':fixture.digest((dest/'final.png').read_bytes()) if (dest/'final.png').is_file() else None,'error':error}
    write_json(dest/'receipt.json',outcome);write_json(dest/'assistant-turns.json',transcripts)
    print(f'{case} {rep}: {status}; {calls} turns; oracle={final.get("functional")}; transport={error or "ok"}',flush=True)
    return outcome


async def main(args):
    args.out.mkdir(parents=True,exist_ok=True)
    if args.other_out: args.other_out.mkdir(parents=True,exist_ok=True)
    async with async_playwright() as runner:
        browser=await runner.chromium.launch(executable_path=str(args.chromium),headless=True,args=['--no-sandbox','--disable-background-networking'])
        try:
            prior={}
            if args.resume:
                for arm,directory in enumerate([args.out,args.other_out]):
                    if not directory: continue
                    selected=args.other_skills if arm else args.skills
                    for receipt in directory.glob('*/receipt.json'):
                        saved=json.loads(receipt.read_text())
                        if not saved['error'] and all(fixture.digest((selected/name).read_bytes())==bound for name,bound in saved['sourceHashes'].items()):
                            prior[(arm,saved['case'],saved['rep'])]=saved
            semaphore=asyncio.Semaphore(args.parallel)
            async def trial(case, rep, arm):
                if (arm,case,rep) in prior: return arm,prior[(arm,case,rep)]
                async with semaphore:
                    settings=argparse.Namespace(**vars(args))
                    if arm: settings.out,settings.skills=args.other_out,args.other_skills
                    ident=secrets.token_hex(8); dest=settings.out/ident; dest.mkdir()
                    return arm,await run_session(browser,settings,case,rep,dest)
            tasks=[]
            for rep in range(1,args.repetitions+1):
                for i,case in enumerate(args.cases.split(',')):
                    order=([0,1] if (i+rep)%2 else [1,0]) if args.other_out else [0]
                    tasks.extend(trial(case,rep,arm) for arm in order)
            results=await asyncio.gather(*tasks)
            manifest={'model':MODEL,'temperature':0.2,'maxTurns':TURNS,'browser':browser.version,'viewport':fixture.VIEWPORT,'playwright':importlib.metadata.version('playwright'),'runtimeHash':fixture.digest((args.runtime/'vendor.mjs').read_bytes()),'inputs':{str(p.relative_to(FILES)):fixture.digest(p.read_bytes()) for p in sorted([*FILES.glob('agent-*.py'),*fixture.FIXTURES.iterdir()]) if p.is_file()},}
            for arm,out in enumerate([args.out,args.other_out]):
                if out:
                    manifest['sessions']=[{k:r[k] for k in ('blindId','case','rep','status','error')} for n,r in results if n==arm]
                    write_json(out/'manifest.json',manifest)
            return 1 if any(r['error'] for _,r in results) else 0
        finally: await browser.close()


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    for name in ('skills','runtime','chromium','out'): p.add_argument('--'+name,type=Path,required=True)
    p.add_argument('--resume',action='store_true',help='Reuse completed cells with matching installed document hashes; retry incomplete cells in fresh directories.')
    p.add_argument('--other-skills',type=Path); p.add_argument('--other-out',type=Path)
    p.add_argument('--cases',default=','.join(fixture.CASES));p.add_argument('--repetitions',type=int,default=3);p.add_argument('--parallel',type=int,default=4)
    a=p.parse_args()
    if bool(a.other_out)!=bool(a.other_skills): p.error('Supply both other-arm inputs.')
    if not a.resume and any(out and out.exists() and any(out.iterdir()) for out in (a.out,a.other_out)): p.error('Use an empty output directory to preserve prior evidence.')
    if any(s not in fixture.CASES for s in a.cases.split(',')) or not 1<=a.repetitions<=3 or not 1<=a.parallel<=8: p.error('Invalid task or matrix bounds')
    sys.exit(asyncio.run(main(a)))
