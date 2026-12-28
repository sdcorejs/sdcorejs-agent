"""Replay recorded read calls to measure which installed instruction text entered the model context."""
import argparse
import hashlib
import importlib.util
import json
import re
from pathlib import Path

spec=importlib.util.spec_from_file_location('actual_driver',Path(__file__).with_name('agent-benchmark.py'))
driver=importlib.util.module_from_spec(spec)
spec.loader.exec_module(driver)
CORE_PACKAGE='node_modules/@sdcorejs/angular/package.json'
SHARED_RULE='_refs/shared/ui-self-review.md'
CORE_PROJECT_PATHS={'src/selection.mjs','src/orders.mjs','src/orders.css','src/site.css'}


def sha(data):
    return hashlib.sha256(data if isinstance(data,bytes) else data.encode()).hexdigest()


def wire_values(result):
    offset=1
    for index,(name,value) in enumerate(result.items()):
        if index:offset+=2
        encoded=json.dumps(value,ensure_ascii=False)
        offset+=len(json.dumps(name,ensure_ascii=False))+2
        # The runner truncates the serialized JSON result at 7,800 characters.
        yield name,encoded[1:1+max(0,min(len(encoded)-2,7800-offset-1))]
        offset+=len(encoded)


def rule_form(name):
    if not isinstance(name,str) or name.split('#',1)[0].rsplit('/',1)[-1]!='ui-self-review.md':return None
    if name.removeprefix('skill/').removeprefix('../')==SHARED_RULE:return 'canonical'
    if name.removeprefix('./').split('#',1)[0]=='ui-self-review.md':return 'bareRelative'
    return 'otherRelativeOrFragment'


def replay(receipt, skills, runtime):
    raw=json.loads(receipt.read_text()); folder=receipt.parent; work=folder/'work'
    turns=folder/'assistant-turns.json'
    current={name:(driver.fixture.FIXTURES/Path(name).name).read_text() for name in raw['initial']}
    phase={}; reads=[]; core_reads=[]; rule_requests=[]; version=False; central=False
    executor=driver.fixture.CASES[raw['case']][1]
    for name in (executor+'/SKILL.md','_refs/shared/finish-gate.md'):
        full=(skills/name).read_bytes()
        if sha(full)!=raw['sourceHashes'][name]:raise ValueError('Installed stage differs from the raw receipt.')
        text=driver.stage_text(name,full.decode())
        phase[name]={'characters':len(text),'sha256':sha(text)}
    position=0
    for turn,message in enumerate(json.loads(turns.read_text()),1):
        for call in message.get('tool_calls',[]):
            if position==len(raw['events']):break
            event=raw['events'][position]; position+=1
            kind=call['function']['name']
            if (turn,kind)!=(event['turn'],event['tool']):raise ValueError('Model turns and tool events disagree.')
            links={}
            if kind=='read':
                try:request=json.loads(call['function']['arguments'])
                except (ValueError,TypeError):
                    request={}
                    if 'ui-self-review.md' in str(call['function']['arguments']):
                        rule_requests.append({'turn':turn,'form':'unparseableRead','outcome':'malformedArguments'})
                names=request.get('paths') if isinstance(request,dict) else None
                if isinstance(names,str) and rule_form(names):
                    rule_requests.append({'turn':turn,'form':rule_form(names),'outcome':'invalidArgumentShape'})
                for index,name in enumerate(names if isinstance(names,list) else []):
                    form=rule_form(name)
                    if not form:continue
                    outcome='pathCountLimit' if index>=8 else 'toolError' if event.get('error') else 'unavailable'
                    attempt={'turn':turn,'form':form,'outcome':outcome};rule_requests.append(attempt)
                    if index<8:links.setdefault(name,[]).append(attempt)
            if event.get('error') or kind not in ('read','edit'):continue
            args=json.loads(call['function']['arguments'])
            if kind=='edit':
                path=args['path']; body=args['new']
                if args.get('old') is not None:body=current[path].replace(args['old'],body,1)
                if sha(body)!=event['source']:raise ValueError('Historical edit differs from the model receipt.')
                current[path]=body
                continue
            result={}; docs={}; core_sources={}
            for name in args['paths'][:8]:
                target=driver.skill_path(skills,name)
                if target:
                    key=name.removeprefix('skill/').removeprefix('../'); full=target.read_bytes()
                    if sha(full)!=raw['sourceHashes'][key]:raise ValueError('Installed read differs from its bound hash.')
                    body=full.decode();docs[name]=key
                elif raw['case']=='existing' and name.startswith('node_modules/@sdcorejs/angular/'):
                    base=runtime/'node_modules/@sdcorejs/angular'
                    body=driver.secure_path(base,name.removeprefix('node_modules/@sdcorejs/angular/')).read_text()
                elif name in current:
                    body=current[name]
                else:
                    other=driver.secure_path(work,name)
                    if not other.is_file():result[name]='File unavailable';continue
                    body=other.read_text()
                if raw['case']=='existing' and (name in CORE_PROJECT_PATHS or name==CORE_PACKAGE or 'sdcorejs-angular-services-storage.' in name):
                    core_sources[name]=sha(body)
                result[name]=driver.redact_slice(body,args.get('start',1),args.get('count',100),args.get('search',''))
            available=[name for name,value in result.items() if value not in ('File unavailable','(no matches)')]
            if list(result)!=event['paths'] or available!=event['available']:
                raise ValueError('Reconstructed read does not match the recorded tool availability.')
            for name,wire in wire_values(result):
                for attempt in links.get(name,[]):
                    if result[name]=='(no matches)':attempt['outcome']='noMatchingLines'
                    elif name in available and not wire:attempt['outcome']='responseLimitBeforeText'
                    elif name in available and docs.get(name)==SHARED_RULE:
                        expected=len(json.dumps(result[name],ensure_ascii=False))-2
                        attempt['outcome']='deliveredFullSlice' if len(wire)==expected else 'deliveredPartialSlice'
                    elif name in available:attempt['outcome']='otherResource'
                if name in docs and name in available and wire:
                    key=docs[name];reads.append({'turn':turn,'path':key,'wireCharacters':len(wire),'wireSha256':sha(wire)})
                    central|=key==SHARED_RULE
                if name in core_sources and name in available and wire:
                    core_reads.append({'turn':turn,'path':name,'sourceTextSha256':core_sources[name],
                                       'wireCharacters':len(wire),'wireSha256':sha(wire)})
                if name==CORE_PACKAGE and re.search(r'\\"version\\"\s*:\s*\\"22\.3\.7\\"',wire):version=True
    if position!=len(raw['events']):raise ValueError('The model transcript does not cover every tool event.')
    return {'receiptSha256':sha(receipt.read_bytes()),'turnsSha256':sha(turns.read_bytes()),'phase':phase,'reads':reads,
            'sharedRuleRequested':bool(rule_requests),'ruleRequests':rule_requests,'sharedRuleTextDelivered':central,'projectAndCoreReads':core_reads,
            'installedCoreVersionDelivered':version,'checkerSha256':sha(Path(__file__).read_bytes())}


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    for name in ('runs','skills','runtime'):p.add_argument('--'+name,type=Path,required=True)
    a=p.parse_args()
    for receipt in sorted(a.runs.glob('*/receipt.json')):
        if json.loads(receipt.read_text())['error']:continue
        result=replay(receipt,a.skills,a.runtime)
        (receipt.parent/'instruction-exposure.json').write_text(json.dumps(result,indent=2)+'\n')
