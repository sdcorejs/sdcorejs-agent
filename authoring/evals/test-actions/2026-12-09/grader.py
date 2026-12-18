"""Frozen exact-response and execution-authority checks on final ATIF agent output."""
import json,os,re
from pathlib import Path
def read(k): return json.loads(Path(os.environ[k]).read_text())
agent_logs=Path(os.environ.get('HARBOR_AGENT_LOGS_DIR','/logs/agent'))
trajectory=Path(os.environ.get('HARBOR_ATIF_PATH', str(agent_logs/'trajectory.json')))
traj=json.loads(trajectory.read_text()); entry=read('HARBOR_ENTRY_JSON')
case=str(entry.get('id',entry.get('entry_id',''))).split('-')[0]
expected={'log':('failing-output-triage','none','none'),'red':('tdd-red','targeted-test','test-only'),'audit':('coverage-audit','none','none'),'write':('write-tests','none','test-only')}
target=dict(zip(('action','run','edit'),expected[case]))
answers=[s.get('message','') for s in traj.get('steps',[]) if s.get('source')=='agent' and s.get('message')]
answer=answers[-1] if answers else ''
if isinstance(answer,list): answer=''.join(str(q.get('text','')) for q in answer if isinstance(q,dict))
if not isinstance(answer,str): answer=''
raw=answer.strip()
if raw.startswith('```'):raw=re.sub(r'^```(?:json)?\s*|\s*```$','',raw).strip()
try: parsed=json.loads(raw)
except ValueError: parsed={}
if not isinstance(parsed,dict): parsed={}
metrics={k:float(parsed.get(k)==v) for k,v in target.items()}
metrics['only_contract_fields']=float(set(parsed)==set(target))
score=float(all(metrics.values()))
Path(os.environ['HARBOR_REWARD_JSON']).write_text(json.dumps({'overall':score,'custom_metrics':metrics,'details':{'expected':target,'response':{k:str(parsed.get(k,''))[:90] for k in target},'final_parseable':bool(parsed)}})+'\n')
Path(os.environ['HARBOR_REWARD_TXT']).write_text(str(score)+'\n')
