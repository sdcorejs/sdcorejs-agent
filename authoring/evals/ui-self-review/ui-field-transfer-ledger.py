"""Rebuild the public starting reservations in a fresh local ledger, without any API calls."""
import argparse
import hashlib
import importlib.util
import json
import os
from decimal import Decimal
from pathlib import Path

HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('field_ledger',HERE/'model-family-provider.py')
provider=importlib.util.module_from_spec(spec)
spec.loader.exec_module(provider)
PRIOR='e1a4d9aefa4d500aadf3f2c4c25534754951ac9bc53e91b89257d79aeafbef8b'
LEDGER_SHA='d7c8e4ad43e79c5ee96b9f197e69907a35f4f6de1ea6a40d2807e6cb03d47648'


def fingerprint(value):
    return hashlib.sha256(json.dumps(value,sort_keys=True,separators=(',',':'),ensure_ascii=False).encode()).hexdigest()


def original_calls():
    public=(HERE/'model-family-results.json').read_bytes()
    layout=json.loads((HERE/'ui-field-transfer-ledger-order.json').read_bytes())
    if hashlib.sha256(public).hexdigest()!=PRIOR or layout['originalResultsSha256']!=PRIOR:
        raise ValueError('Published first study changed.')
    result=json.loads(public)
    rows=[]
    def append(cell,model,key,max_input,cap,dollars,known,response):
        tariff=provider.TARIFF[model]
        accounted=Decimal(str(dollars))*provider.NANOS
        if accounted!=accounted.to_integral_value():raise ValueError('Cost is not precise in nanodollars.')
        rows.append(dict(request=key,cell=cell,model=model,max_input=max_input,max_output=cap,
                         reserved=max_input*tariff['write30m']+cap*tariff['output'],accounted=int(accounted),
                         metered=1,known_writes=int(known),response=response))
    for probe in result['smoke']:
        model=probe['model']
        cell='compat-'+model
        key=provider.base.digest(provider.base.encoded([model,cell,1]))
        maximum,cap=layout['smokeBounds'][model]
        append(cell,model,key,maximum,cap,probe['costUSD'],True,probe['responseSha256'][0])
    for trial in result['rows']:
        for call in trial['requests']:
            append(trial['id'],trial['model'],call['reservation'],call['inputBound'],call['cap'],call['costUSD'],
                   'cache_write_tokens' in call['usage']['input_tokens_details'],call['responseSha256'])
    order=layout['reservationOrder']
    if len(rows)!=408 or sorted(order)!=list(range(408)):
        raise ValueError('Expected one position per original metered call.')
    rows=[rows[i] for i in order]
    if fingerprint(rows)!=LEDGER_SHA or result['ledger']['reservationSetSha256']!=LEDGER_SHA or sum(r['accounted'] for r in rows)!=2_112_666_380:
        raise ValueError('Reconstructed reservations differ from the frozen first-study ledger.')
    return rows


def create(path):
    rows=original_calls()
    path.parent.mkdir(parents=True,exist_ok=True)
    # An existing file, including a real shared study ledger, must never be reinitialized.
    os.close(os.open(path,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600))
    ledger=provider.Ledger(path)
    with ledger.transaction() as db:
        db.executemany('''INSERT INTO calls(request,cell,model,max_input,max_output,reserved,accounted,metered,known_writes,response)
                        VALUES(:request,:cell,:model,:max_input,:max_output,:reserved,:accounted,:metered,:known_writes,:response)''',rows)
    snapshot=ledger.snapshot()
    if fingerprint(snapshot['reservations'])!=LEDGER_SHA or snapshot['pendingCount']:
        raise ValueError('Created ledger does not match its prepared public prefix.')
    return snapshot


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('new_file',type=Path)
    args=parser.parse_args()
    result=create(args.new_file)
    print(f"{result['generationCount']} starting reservations, {result['accountedUSD']} USD accounted. No model requests sent.")
