"""Run a genuine one-request implementation smoke using public, Git-pinned synthetic input."""
import argparse
import ast
import datetime
import hashlib
import json
import os
import re
import shutil
import subprocess
import urllib.error
import urllib.request
from pathlib import Path

PUBLIC_REVISION = '2bcc38b9338a6bb428fd48c4b239dfaaca04284c'
PACK = 'authoring/evals/ui-self-review/'
MODEL = 'gpt-5.4-mini'


def blob(path):
    return subprocess.check_output(['git','--no-optional-locks','show',PUBLIC_REVISION+':'+PACK+path])


def official(body):
    class FixedOrigin(urllib.request.HTTPRedirectHandler):
        def redirect_request(self,*args,**kwargs):
            return None
    headers = {'Content-Type':'application/json','Authorization':'Bearer '+os.environ['OPENAI_API_KEY']}
    request = urllib.request.Request('https://api.openai.com/v1/responses',json.dumps(body).encode(),headers)
    try:
        with urllib.request.build_opener(FixedOrigin()).open(request,timeout=90) as response:
            return {'http':response.status,'response':json.load(response)}
    except urllib.error.HTTPError as error:
        try: failure=json.load(error).get('error',{})
        except (ValueError,AttributeError):failure={}
        return {'http':error.code,'errorCode':failure.get('code'),'errorType':failure.get('type')}
    except (OSError,urllib.error.URLError) as error:
        return {'http':None,'errorType':type(error).__name__}


def main(output):
    fixture = blob('agent-fixtures/delay.mjs')
    public_driver = blob('agent-browser.py')
    cases = next(ast.literal_eval(node.value) for node in ast.parse(public_driver).body
                 if isinstance(node,ast.Assign) and any(isinstance(n,ast.Name) and n.id=='CASES' for n in node.targets))
    task = cases['backend'][2]
    body = {'model':MODEL,'store':False,'max_output_tokens':420,'reasoning':{'effort':'low'},
            'instructions':'Return only the complete JavaScript module implementing the requested change. The module is a synthetic public benchmark fixture.',
            'input':task+'\n\n'+fixture.decode()}
    receipt = {'kind':'one-request implementation capability smoke','utc':datetime.datetime.now(datetime.timezone.utc).isoformat(),
               'publicRevision':PUBLIC_REVISION,'fixtureSha256':hashlib.sha256(fixture).hexdigest(),
               'promptSha256':hashlib.sha256(task.encode()).hexdigest(),'requestedModel':MODEL,'endpoint':'https://api.openai.com/v1/responses'}
    outcome = official(body)
    receipt['http'] = outcome['http']
    if 'response' in outcome:
        result = outcome['response']
        text = ''.join(c.get('text','') for item in result.get('output',[]) for c in item.get('content',[]) if c.get('type')=='output_text')
        text = re.sub(r'^```(?:javascript|js)?\s*\n|\n```\s*$','',text.strip())
        # The returned module runs in an isolated VM without process, imports, networking or a credential.
        probe = """const vm=require('node:vm'),fs=require('node:fs');(async()=>{const c=vm.createContext(Object.create(null),{codeGeneration:{strings:false,wasm:false}});const m=new vm.SourceTextModule(fs.readFileSync(0,'utf8'),{context:c});await m.link(()=>{throw Error('imports disabled')});await m.evaluate({timeout:500});c.f=m.namespace.exportDelay;console.log(vm.runInContext('JSON.stringify([f(0),f(undefined),f(7)])',c,{timeout:500}));})().catch(()=>process.exit(1));"""
        receipt.update(returnedModel=result.get('model'),status=result.get('status'),usage=result.get('usage'),
                       responseIdSha256=hashlib.sha256(result['id'].encode()).hexdigest(),answerSha256=hashlib.sha256(text.encode()).hexdigest())
        try:
            checked = subprocess.run([shutil.which('node'),'--disable-warning=ExperimentalWarning','--experimental-vm-modules','-e',probe],input=text,text=True,capture_output=True,env={},timeout=3)
            receipt['executableResult'] = checked.returncode==0 and checked.stdout.strip()=='[0,10,7]'
        except (OSError,TypeError,subprocess.TimeoutExpired) as error:
            receipt['localProbeError']=type(error).__name__
    else:
        receipt.update({k:v for k,v in outcome.items() if k!='http'})
    output.parent.mkdir(parents=True,exist_ok=True)
    output.write_text(json.dumps(receipt,indent=2)+'\n')
    print(json.dumps(receipt))


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('output',type=Path)
    main(parser.parse_args().output)
