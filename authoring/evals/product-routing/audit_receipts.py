"""Read-only independent wire, source and nanodollar reconciliation after collection."""
import argparse
import json
from collections import Counter, defaultdict
from decimal import Decimal
from pathlib import Path
import protocol as p


def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':')).encode()


def repriced(usage, rates):
    total = usage['input_tokens']
    detail = usage.get('input_tokens_details', {})
    cached = detail.get('cached_tokens', 0)
    written = detail.get('cache_write_tokens', total-cached)
    output = usage['output_tokens']
    assert all(type(n) is int and n>=0 for n in (total,cached,written,output))
    assert cached+written<=total
    assert not (detail.get('cache_write_tokens_details') or {}).get('ttl_12h_tokens',0)
    assert (usage.get('output_tokens_details') or {}).get('reasoning_tokens',0)<=output
    fields = {'input':total-cached-written,'cached':cached,'write30m':written,'output':output}
    return int(sum(Decimal(rates[k])*1000*v for k,v in fields.items()))


def audit(root, pricing):
    manifest=p.load(root/'registration.json')
    budget=p.load(root/'budget-receipt.json')
    cases={c['id']:c['text'] for c in p.load(p.HERE/'cases.json')}
    rates=p.load(pricing)['rates']
    billed={r['request']:r for r in budget['reservations']}
    assert len(billed)==len(budget['reservations'])
    checked, responses = set(),set()
    model_nanos=Counter()
    model_tokens=defaultdict(Counter)
    state_counts=Counter()
    n_sources=0
    for path in sorted((root/'runs').glob('*.json')):
        state=p.load(path)
        state_counts[state['status']]+=1
        pack=manifest['packs'][state['arm']]
        assert state['catalogBytes']==len(p.catalog(pack,state['repeat']).encode())
        for n, event in enumerate(state['events']):
            if 'usage' not in event: continue
            assert event['n']==n+1
            navigation=state['navigation'][:n]
            for group in navigation:
                for row in group:
                    assert p.resource(pack,root,row['request'])==row
                    n_sources+=1
            common={'model':state['model'],'input':p.messages(pack,root,state['repeat'],cases[state['case']],navigation),
                    'tools':p.TOOLS,'tool_choice':'required','parallel_tool_calls':False}
            payload=dict(common,store=False,service_tier='default',reasoning={'effort':'low'},
                         prompt_cache_options={'ttl':'30m'},max_output_tokens=p.MAX_OUTPUT)
            assert p.sha(compact(payload))==event['requestSha256'], (path.name, n, 'wire')
            reservation=billed[event['reservation']]
            assert reservation['request'] not in checked and event['responseSha256'] not in responses
            assert reservation['response']==event['responseSha256'] and reservation['metered']==1
            assert reservation['model']==state['model'] and reservation['cell']==path.stem
            charge=repriced(event['usage'],rates[state['model']])
            assert charge==event['accountedNanodollars']==reservation['accounted']<=reservation['reserved']
            price=rates[state['model']]
            max_charge=int(Decimal(price['write30m'])*1000*reservation['max_input']+Decimal(price['output'])*1000*reservation['max_output'])
            assert max_charge==reservation['reserved']
            assert event['usage']['input_tokens']<=reservation['max_input']
            assert event['usage']['output_tokens']<=reservation['max_output']==p.MAX_OUTPUT
            checked.add(reservation['request']); responses.add(event['responseSha256'])
            model_nanos[state['model']]+=charge
            usage=event['usage']
            model_tokens[state['model']].update({'input':usage['input_tokens'],'output':usage['output_tokens'],
                'cached':usage.get('input_tokens_details',{}).get('cached_tokens',0),
                'reasoning':usage.get('output_tokens_details',{}).get('reasoning_tokens',0)})
    assert checked=={k for k,v in billed.items() if v['metered']}
    reserved_unsettled=sum(v['reserved'] for v in billed.values() if not v['metered'])
    accounted=sum(model_nanos.values())+reserved_unsettled
    assert accounted==int(Decimal(str(budget['accountedUSD']))*10**9)<=10**10
    return {'source':'Independent recomputation from registered wire inputs, raw provider usage, and unique SQL reservations.',
            'checkedResponses':len(checked),'verifiedReferenceDeliveriesAcrossRequests':n_sources,
            'accountedNanodollars':accounted,'unsettledNanodollars':reserved_unsettled,
            'byModelNanodollars':model_nanos,'tokensByModel':model_tokens,'statuses':state_counts,
            'generationCallsByAudit':0,'registrationSha256':p.sha((root/'registration.json').read_bytes())}


if __name__=='__main__':
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--out',required=True,type=Path)
    ap.add_argument('--prices',required=True,type=Path)
    opts=ap.parse_args()
    result=audit(opts.out,opts.prices)
    p.save(opts.out/'independent-reconciliation.json',result)
    print(json.dumps(result,ensure_ascii=False,indent=2))
