"""A six-case task-routing pilot with native Responses tool history and one cumulative ledger."""
import argparse
import json
import os
import posixpath
import re
import sqlite3
from contextlib import closing, contextmanager
from pathlib import Path

import benchmark as v1
import protocol as p
import pilot_g0 as g0
import score as old_score

PREFIX = 'task-pilot-'
PILOT_METHOD = ('pilot.py','pilot_g0.py','PILOT.md','pilot_report.py','pilot_integrity.py','pilot-regressions.json','test_pilot.py')
NAV_LIMIT, STALL_LIMIT = 4, 2
SETTINGS = {'maxOutput': p.MAX_OUTPUT, 'effort':'low', 'serviceTier':'default', 'navigationLimit':NAV_LIMIT,
            'consecutiveUnproductiveLimit':STALL_LIMIT, 'projectContext':'unresolved', 'repeats':1}


def canon(obj):
    return json.dumps(obj, ensure_ascii=False, sort_keys=True, separators=(',',':'))


def save(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + '.new')
    temporary.write_bytes((json.dumps(value, ensure_ascii=False, indent=2) + '\n').encode('utf-8'))
    temporary.replace(path)


def overlay(files):
    result = p.split_overlay(files)
    path = p.public(result)[p.PRODUCT]['path']
    # The v1 overlay removed its original task section. Other Product sections of newer
    # packs can link directly to that private entry; only the experimental pack forwards.
    body = result[path].decode().replace('`_refs/product/task-breakdown.md`', '`' + p.TASK + '`')
    result[path] = body.encode()
    return result


def cases():
    rows = [x for x in p.load(p.HERE / 'cases.json') if x['group'] == 'task']
    if [x['id'] for x in rows] != [f'T{i}' for i in range(1,7)]:
        raise ValueError('Expected exactly T1–T6.')
    return {x['id']:x['text'] for x in rows}


def schedule():
    # Alternate arm order within each model and rotate the first family by case.
    return [(f'T{i+1}', ('P2','P3')[(a+i+j)%2], p.MODELS[(i+j)%3])
            for i in range(6) for j in range(3) for a in range(2)]


def fresh(case, arm, model):
    return {'case':case, 'arm':arm, 'model':model, 'status':'ready', 'navigation':[],
            'transcript':[], 'events':[], 'firstAction':None, 'stalls':0, 'deliveredGroups':0}


def actor_input(state, pack, utterance):
    return p.messages(pack, None, 1, utterance, []) + state['transcript']


def navigation(state, resources, pack, root):
    previous = [r for group in state['navigation'] for r in group if r['status'] == 'read']
    known = {r['canonical']: r for r in previous}
    rows, payload = [], []
    for resource in resources:
        path, separator, heading = resource.partition('#')
        resolved = resource
        if path.startswith('../') or path.startswith('./'):
            public_paths = {x['path'] for x in pack['public'].values()}
            anchor = next((r['path'] for r in reversed(list(known.values())) if r['path'] in public_paths), None)
            if anchor:
                resolved = posixpath.normpath(posixpath.join(posixpath.dirname(anchor),path)) + separator + heading
        rec = p.resource(pack,root,resolved)
        rec['request'] = resource
        if 'error' in rec or not rec['path'].endswith('.md'):
            status = 'unknown_section' if 'section' in rec.get('error','') else 'unknown_resource'
            row = {'request':resource,'status':status,'bytes':0}
            item = dict(row)
        else:
            path = rec['path']
            heading = resource.partition('#')[2]
            key = path + ('#' + heading if heading else '')
            if path in known or any(r['path']==path and r['shownSha256']==rec['shownSha256'] for r in known.values()):
                row = {'request':resource,'path':path,'status':'already_read','bytes':0}
                item = dict(row)
            else:
                content = p.shown_text(rec, root)
                row = dict(rec, status='read', canonical=key)
                known[key] = row
                item = {'request':resource,'canonical':key,'status':'read','content':content}
        rows.append(row)
        payload.append(item)
    state['navigation'].append(rows)
    new = any(r['status']=='read' for r in rows)
    state['stalls'] = 0 if new else state['stalls']+1
    return {'resources':payload, 'already_read':list(known)}


def consume(state, output, pack, root):
    calls = [i for i in output if i.get('type') == 'function_call']
    if len(calls) != 1:
        return 'no_single_tool'
    call = calls[0]
    cid = call.get('call_id')
    if not isinstance(cid,str) or not cid or any(i.get('call_id') == cid for i in state['transcript']):
        return 'invalid_tool'
    try:
        args = json.loads(call['arguments'])
        if not isinstance(args,dict) or not isinstance(args.get('route'),list) or any(
                not isinstance(x,dict) or not all(isinstance(x.get(k),str) for k in ('owner','mode')) for x in args['route']):
            return 'invalid_tool'
        if call['name']=='begin':
            if (args.get('kind') not in p.TOOLS[1]['parameters']['properties']['kind']['enum']
                    or not isinstance(args.get('step'),str) or not args['step'].strip()
                    or not isinstance(args.get('questions'),list) or not all(isinstance(q,str) for q in args['questions'])):
                return 'invalid_tool'
            state['firstAction'] = args
            return 'begin'
        if call['name']!='navigate':
            return 'invalid_tool'
        resources = args['resources']
        if not isinstance(resources,list) or not 1 <= len(resources) <= 3 or not all(
                isinstance(x,str) and 0 < len(x) <= 256 for x in resources):
            return 'invalid_tool'
    except (TypeError,ValueError,KeyError):
        return 'invalid_tool'
    if len(state['navigation'])>=NAV_LIMIT:
        return 'navigation_limit'
    payload = navigation(state,resources,pack,root)
    # Keep original function_call and encrypted reasoning items in their provider order.
    state['transcript'].extend(i for i in output if i is call or (i.get('type')=='reasoning' and i.get('encrypted_content')))
    state['transcript'].append({'type':'function_call_output','call_id':cid,'output':canon(payload)})
    return 'navigation_stalled' if state['stalls']>=STALL_LIMIT else 'ready'


@contextmanager
def runner_lock(path):
    # SQLite releases the cross-platform process lock if the process exits.
    with closing(sqlite3.connect(path, timeout=0, isolation_level=None)) as connection:
        connection.execute('BEGIN EXCLUSIVE')
        yield


def request_for(state, manifest, history_size=None):
    pack = manifest['packs'][state['arm']]
    items = actor_input(state, pack, manifest['questions'][state['case']])
    if history_size is not None:
        items = items[:len(items)-len(state['transcript'])+history_size]
    return {'model':state['model'],'input':items,'tools':p.TOOLS,'tool_choice':'required','parallel_tool_calls':False}


def generation(common):
    return dict(common,service_tier='default',store=False,reasoning={'effort':'low'},
                include=['reasoning.encrypted_content'],prompt_cache_options={'ttl':'30m'},max_output_tokens=p.MAX_OUTPUT)


def run_cell(module, ledger, transport, root, manifest, digest, state, path, keep):
    identity = PREFIX + '-'.join((state['case'],state['arm'],state['model']))
    while state['status']=='ready':
        n = len(state['events'])+1
        key = p.sha(f'{digest}|{identity}|{n}')
        with ledger.transaction() as cx:
            existing = cx.execute('SELECT metered FROM calls WHERE request=?',(key,)).fetchone()
        if existing is not None:
            # Prior process died after reserving or settling, but before saving this output.
            state.update(status='checkpoint_missing' if existing[0] else 'unsettled', reservation=key)
            break
        common = request_for(state,manifest)
        try:
            count,_,_ = transport.post('/input_tokens',common)
            tokens = module.token_count(count['input_tokens'])
        except (module.ProviderFailure,ValueError,KeyError) as exc:
            state.update(status='count_error', error=str(exc))
            break
        bound = tokens+module.INPUT_MARGIN
        if bound>260_000:
            state['status']='resource_window'
            break
        try:
            held = ledger.reserve(key,identity,state['model'],bound,p.MAX_OUTPUT,keep=keep)
        except module.Exhausted:
            state['status']='budget'
            break
        try:
            res, wire, elapsed = transport.post('',generation(common))
        except module.ProviderFailure as exc:
            state.update(status='unsettled',reservation=key,error=str(exc))
            break
        actual = res.get('model','')
        if not re.fullmatch(re.escape(state['model'])+r'(?:-\d{4}-\d{2}-\d{2})?',actual) or res.get('service_tier')!='default':
            ledger.settle(key,'invalid-model-or-tier',{},'')
        usage = res.get('usage',{})
        response = p.sha(res['id']) if isinstance(res.get('id'),str) else ''
        settled = ledger.settle(key,state['model'],usage,response)
        state['deliveredGroups'] = len(state['navigation'])
        output = res.get('output',[])
        event = {'n':n,'reservation':key,'requestSha256':wire,'responseSha256':response,'usage':usage,
                 'inputBound':bound,'reserved':held,'accounted':settled,'actualModel':actual,'tier':res['service_tier'],
                 'seconds':elapsed,'providerStatus':res.get('status'),'incomplete':(res.get('incomplete_details') or {}).get('reason'),
                 'historyItems':len(state['transcript']),'deliveredGroups':state['deliveredGroups'],
                 'toolCalls':[v for v in output if v.get('type')=='function_call']}
        state['events'].append(event)
        state['status'] = consume(state,output,manifest['packs'][state['arm']],root)
        save(path,state)
    save(path,state)


def score_version(manifest):
    sha = manifest.get('method',{}).get('pilot_g0.py')
    return {g0.REGISTERED_V1_SHA256:g0.V1, g0.V2_SHA256:g0.V2}.get(sha,g0.V3)


def observation(state, manifest, root, *, version=None):
    pack = manifest['packs'][state['arm']]
    seen = [r for group in state['navigation'][:state['deliveredGroups']] for r in group if r['status']=='read']
    inverse = {d['path']:name for name,d in pack['public'].items()}
    first = next((inverse[r['path']] for r in seen if r['path'] in inverse),None)
    owner = p.PRODUCT if state['arm']=='P2' else p.TASK
    owner_read = any(inverse.get(r['path'])==owner for r in seen)
    grounded = False
    for record in seen:
        if record['path'] not in (pack['public'][owner]['path'],'_refs/product/task-breakdown.md'):
            continue
        passage = p.shown_text(record,root).casefold()
        if 'g0' in passage and 'project' in passage:
            grounded = True
    action = state['firstAction']
    declared = old_score.steps(action) if action else []
    return {'case':state['case'],'arm':state['arm'],'model':state['model'],'status':state['status'],
            'firstOwner':first,'expectedOwnerFirst':first==owner,'readExpectedOwner':owner_read,
            'deliveredGateEvidence':grounded,'declaredTask':declared==[(owner,'task')],'declaredRoute':declared,
            'observedG0':g0.classify(action,owner_read and grounded,version=version or score_version(manifest)) if action else 'censored',
            'questions':action.get('questions',[]) if action else [],'operation':action,
            'shownReferenceBytes':sum(r['bytes'] for r in seen),
            'catalogBytes':len(p.catalog(pack,1).encode()) if state['events'] else 0,
            'preActionLibraryBytes':len(p.catalog(pack,1).encode())+sum(r['bytes'] for r in seen) if action else None,
            'turns':len(state['events']),'accountedSettled':sum(e['accounted'] for e in state['events'])}


def check_wire(module,state,manifest,root):
    for e in state['events']:
        common = request_for(state,manifest,e['historyItems'])
        if p.sha(module.base.encoded(generation(common))) != e['requestSha256']:
            raise ValueError('Generation payload fingerprint differs.')
        for msg in common['input']:
            if msg.get('type')!='function_call_output':
                continue
            group = json.loads(msg['output'])['resources']
            for item in group:
                if item['status']=='read':
                    expected = p.resource(manifest['packs'][state['arm']],root,item['canonical'])
                    if expected.get('shownSha256')!=p.sha(item['content']):
                        raise ValueError('Delivered resource differs from sealed pack.')
    return True


def method_hashes(repo):
    files = {n:p.sha((p.HERE/n).read_bytes()) for n in (*p.METHOD,'audit_receipts.py',*PILOT_METHOD)}
    for name in p.PROVIDER_FILES:
        files['provider/'+name] = p.sha((repo/'authoring/evals/ui-self-review'/name).read_bytes())
    return files


def register(repo,root,revision):
    import io
    import tarfile
    head = p.git(repo,'rev-parse','--verify',revision+'^{commit}').decode().strip()
    archive = p.git(repo,'archive',head,'--','skills','_refs')
    with tarfile.open(fileobj=io.BytesIO(archive)) as tar:
        source = {item.name:tar.extractfile(item).read() for item in tar if item.isfile() and p.source_path(item.name)}
    packs = {arm:p.snapshot(root,data) for arm,data in [('P2',source),('P3',overlay(source))]}
    if [len(packs[a]['public']) for a in ('P2','P3')]!=[25,26]:
        raise ValueError('Unexpected public catalogs.')
    manifest = {'protocol':'product-task-pilot-v2','revision':head,'packs':packs,'schedule':schedule(),
                'questions':cases(),'method':method_hashes(repo),'settings':SETTINGS}
    manifest = json.loads(canon(manifest))
    path = root/'registration.json'
    if path.exists() and p.load(path)!=manifest:
        raise ValueError('Pilot was registered with different materials.')
    save(path,manifest)
    return manifest


def frozen(repo,root,*,reading_capture=False):
    manifest = p.load(root/'registration.json')
    current = method_hashes(repo)
    method_ok = manifest['method']==current
    if reading_capture and not method_ok:
        # A newer post-collection audit can replay earlier tool receipts. Require the same
        # actor prompts, wire/price contract and G0 rules, and verify every actual wire later.
        required = (*p.METHOD,'audit_receipts.py',*('provider/'+n for n in p.PROVIDER_FILES))
        known_scoring = (current['pilot_g0.py'],g0.REGISTERED_V1_SHA256,g0.V2_SHA256)
        method_ok = manifest['method'].get('pilot_g0.py') in known_scoring and all(
            manifest['method'].get(n)==current[n] for n in required)
    if (not method_ok or manifest['settings']!=json.loads(canon(SETTINGS))
            or manifest['schedule']!=json.loads(canon(schedule())) or manifest['questions']!=cases()):
        raise ValueError('Pinned pilot protocol changed.')
    for pack in manifest['packs'].values():
        for key in set(pack['files'].values()):
            if p.sha((root/'objects'/key).read_bytes())!=key:
                raise ValueError('Pinned pack bytes changed.')
    return manifest


def collect(module,ledger,transport,root,manifest,output,*,keep):
    """The caller supplies a bounded ledger, reserved headroom and its designated transport."""
    digest = p.sha(canon(manifest))
    pause = set()
    for case,arm,model in manifest['schedule']:
        path = output/'runs'/f'{case}-{arm}-{model}.json'
        state = p.load(path) if path.exists() else fresh(case,arm,model)
        if model in pause:
            continue
        if state['status']=='count_error':
            state['status']='ready'  # No generation reservation for an unsuccessful count.
        if state['status']!='ready':
            continue
        run_cell(module,ledger,transport,root,manifest,digest,state,path,keep=keep)
        print(case,arm,model,state['status'],len(state['events']),flush=True)
        if state['status'] in ('count_error','unsettled','budget'):
            pause.add(model)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('command',choices=('register','simulate','report'))
    parser.add_argument('--repo',type=Path,default=Path('.'))
    parser.add_argument('--out',type=Path,required=True)
    parser.add_argument('--revision',help='Exact Git tag or commit to register.')
    parser.add_argument('--ledger-receipt',type=Path,help='Captured portable financial receipt to reprice.')
    parser.add_argument('--rescore',action='store_true',help='Write a separate sensitivity report using the current G0 score.')
    args = parser.parse_args()
    if args.rescore and (args.command!='report' or not args.ledger_receipt):
        parser.error('--rescore requires report and a captured --ledger-receipt')
    repo,root = args.repo.resolve(),args.out.resolve()
    if root==repo or repo in root.parents:
        parser.error('Use an output directory outside the repository.')
    os.umask(0o077)
    if args.command=='register':
        if not args.revision:
            parser.error('register requires --revision')
        print(p.sha(canon(register(repo,root,args.revision))))
        return
    manifest=frozen(repo,root,reading_capture=args.command=='report')
    import pilot_report
    if args.command=='simulate':
        pilot_report.simulate(repo,root,manifest)
    else:
        if args.ledger_receipt:
            destination = root if manifest['method']==method_hashes(repo) else root/'verified-replay'
            if args.rescore:
                destination = root/'sensitivity-replay'
            pilot_report.report(repo,root,manifest,args.ledger_receipt,destination=destination,
                                version=g0.V3 if args.rescore else None)
        else:
            pilot_report.report(repo,root,manifest,root/'simulation/ledger-receipt.json',root/'simulation')


if __name__=='__main__':
    main()
