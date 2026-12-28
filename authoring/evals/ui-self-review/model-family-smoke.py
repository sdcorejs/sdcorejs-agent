"""Three minimal metered compatibility requests, independent of all projects and grades."""
import argparse
import asyncio
import hashlib
import importlib.util
import json
import os
from pathlib import Path

HERE = Path(__file__).resolve().parent
MODELS = ['gpt-6-luna','gpt-6.2-sol','gpt-6.2-astra']
CAPS = ['0.002','0.005','0.018']
TOOL = {'type':'function','name':'deliver','description':'Acknowledge the public compatibility test.','parameters':{'type':'object','properties':{},'additionalProperties':False},'strict':False}
INITIAL = [{'role':'user','content':'Call deliver with an empty object to acknowledge this synthetic API compatibility test.'}]

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

async def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode',choices=['register','run'])
    parser.add_argument('--out',type=Path,required=True)
    args=parser.parse_args()
    spec=importlib.util.spec_from_file_location('smoke_provider',HERE/'model-family-provider.py')
    p=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(p)
    args.out.mkdir(parents=True,exist_ok=True)
    plans=[{'model':model,'capUSD':cap,'maxOutput':96} for model,cap in zip(MODELS,CAPS)]
    manifest={'protocol':'ui-model-compatibility-1','cells':plans,'origin':'https://api.openai.com/v1/responses','initial':INITIAL,'tool':TOOL,
              'hashes':{name:sha(HERE/name) for name in ('model-family-smoke.py','model-family-provider.py','model-family-prices.json','early-loop-provider.py')},'maxUSD':'0.025'}
    path=args.out/'smoke-registration.json'
    if args.mode=='register':
        if path.exists() and json.loads(path.read_bytes())!=manifest:
            raise ValueError('Smoke registration is immutable.')
        path.write_text(json.dumps(manifest,indent=2)+'\n')
        print(sha(path))
        return
    if json.loads(path.read_bytes())!=manifest:
        raise ValueError('Protocol differs from smoke registration.')
    key=os.environ.pop('OPENAI_API_KEY')
    ledger=p.Ledger(args.out/'budget.sqlite')
    async def send(plan):
        model=plan['model']
        cell='compat-'+model
        folder=args.out/cell
        folder.mkdir()
        sess=p.Session(key,[TOOL],INITIAL,folder,model=model,ledger=ledger,limits=p.Limits(turns=1,per_output=96,total_output=96,total_input=3000,tools=1,window=1500,cell_usd=plan['capUSD']),cell=cell)
        try:
            calls=await asyncio.to_thread(sess.generate)
            result={'ok':len(calls)==1 and calls[0]['name']=='deliver' and json.loads(calls[0]['arguments'])=={},'requests':sess.requests}
        except Exception as exc:
            result={'ok':False,'error':str(exc),'requests':sess.requests}
        (folder/'result.json').write_text(json.dumps(result,indent=2)+'\n')
        print(model,result['ok'],result.get('error',''),sess.cost(),flush=True)
        return result['ok']
    result=await asyncio.gather(*(send(plan) for plan in plans))
    if not all(result):
        raise SystemExit(1)

if __name__=='__main__':
    asyncio.run(main())
