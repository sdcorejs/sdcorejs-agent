"""Register the complete 36-cell matrix, run it once, and verify/export auditable results."""
import argparse
import asyncio
from collections import Counter
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import subprocess
import time

from playwright.async_api import async_playwright

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
BASE = 'ebf6c9ce90c02df12aa10d521a48b488e5eaba2d'
FIXTURE = '42bf938ae8337b1dc784d76a640cafb7dac1257f'
WAREHOUSE = ('new', 'existing', 'handoff')
CONTROLS = ('copy', 'backend')
CASES = ('new', 'existing', 'handoff', 'heldout', 'copy', 'backend')
CORE_INTEGRITY = 'sha512-NfJkOT9K5yvCzWg6ozMoQY+EgzWo4jt9mFO/5SQXf8sE+rcfRxq5nI9q3BsQQYdMg6Wb7yG8V6clSjK6rdaDEQ=='
VENDOR = '774f9e93bf5e042a79962d76cb9c5a6cf4bf0794f056a607c04615e703dd83b1'

spec = importlib.util.spec_from_file_location('public_actor', HERE / 'early-loop-agent.py')
actor = importlib.util.module_from_spec(spec)
spec.loader.exec_module(actor)
api = actor.api


def read(p):
    return json.loads(p.read_bytes())


def git(*args):
    return subprocess.check_output(['git', '-C', str(ROOT), *args])


def identity(path):
    return api.digest(path.read_bytes())


def git_blobs(revision, prefix):
    if not re.fullmatch('[a-f0-9]{40}', revision):
        raise ValueError('Use a fully specified public revision.')
    if not any('origin/' in s for s in git('branch', '-r', '--contains', revision).decode().splitlines()):
        raise ValueError('The named revision must be reachable from an observed public origin ref.')
    return {name.decode()[len(prefix) + 1:]: meta.split()[-1].decode() for record in
            git('ls-tree', '-rz', revision, '--', prefix).split(b'\0') if record
            for meta, name in [record.split(b'\t')]}


def blob(p):
    body = p.read_bytes()
    if p.suffix == '.ps1':
        # .gitattributes checks PowerShell source out with CRLF while Git stores LF.
        body = body.replace(b'\r\n', b'\n')
    return hashlib.sha1(b'blob ' + str(len(body)).encode() + b'\0' + body).hexdigest()


def verify_tree(root, expected):
    actual = {p.relative_to(root).as_posix(): blob(p) for p in root.rglob('*') if p.is_file()}
    if actual != expected:
        mismatch = [p for p in set(expected) | set(actual) if expected.get(p) != actual.get(p)]
        raise ValueError('Installed public bytes differ: ' + ', '.join(sorted(mismatch)[:5]))
    return api.digest(api.encoded(sorted(actual.items())))


def register(args):
    if git('remote', 'get-url', 'origin').decode().strip() not in ('https://github.com/sdcorejs/sdcorejs-agent.git', 'https://github.com/sdcorejs/sdcorejs-agent'):
        raise ValueError('Unknown public fixture repository.')
    packs = {}
    for arm, revision, folder in [('A', BASE, args.a_skills), ('B', args.candidate, args.b_skills)]:
        packs[arm] = {'sha': revision, 'installedTreeSha256': verify_tree(folder, git_blobs(revision, 'codex/skills'))}
        binding = read(folder.parent / 'release-source.json')
        if binding['sourceCommit'] != revision:
            raise ValueError('The installed npm preview does not belong to its named SHA')
        packs[arm]['packageSourceHash'] = binding['sourceHash']
    prefix = HERE.relative_to(ROOT).as_posix()
    fixtures = {sub: verify_tree(HERE / sub, git_blobs(rev, prefix + '/' + sub)) for sub, rev in
                [('agent-fixtures', BASE), ('early-loop-heldout-files', FIXTURE)]}
    files = ['agent-benchmark.py', 'agent-browser.py', 'openai-repair-browser.py', 'early-loop-method.md',
             'early-loop-agent.py', 'early-loop-provider.py', 'early-loop-matrix.py', 'early-loop-heldout.py',
             'early-loop-heldout-view.js', 'loop-observer.py', 'loop-observer-input.py',
             'task-visual.py', 'task-visual-dom.js', 'task-visual-chosen.py', 'task-visual-adjudicate.py']
    method = {name: identity(HERE / name) for name in files}
    runtime = args.runtime
    if identity(runtime / 'vendor.mjs') != VENDOR:
        raise ValueError('Unexpected public Angular browser bundle.')
    core = read(runtime / 'node_modules/@sdcorejs/angular/package.json')
    pinned = read(runtime / 'package-lock.json')['packages']['node_modules/@sdcorejs/angular']
    if pinned['integrity'] != CORE_INTEGRITY or core['version'] != '22.3.7' or pinned['version'] != core['version'] or pinned['resolved'] != 'https://registry.npmjs.org/@sdcorejs/angular/-/angular-22.3.7.tgz':
        raise ValueError('Unexpected public Core fixture installation.')
    # The installed package declarations and readable modules must match the verified npm artifact.
    verified_pkg = args.public_core.resolve()
    project_pkg = runtime / 'node_modules/@sdcorejs/angular'
    if verified_pkg == project_pkg.resolve():
        raise ValueError('Use a separately verified registry extraction for public bytes.')
    def published(p):
        return {f.relative_to(p).as_posix(): identity(f) for f in p.rglob('*') if f.is_file() and 'node_modules' not in f.relative_to(p).parts and f.suffix in ('.ts', '.mjs', '.md', '.json')}
    if published(project_pkg) != published(verified_pkg):
        raise ValueError('Core installation differs from verified public package.')
    schedule = []
    for rep in (1, 2, 3):
        for index, case in enumerate(CASES):
            for arm in ('AB' if (rep + index) % 2 else 'BA'):
                schedule.append({'arm': arm, 'case': case, 'rep': rep})
    return {'protocol': 'ui-early-loop-1', 'fixtureCommit': FIXTURE, 'packs': packs, 'fixtures': fixtures,
            'files': method, 'toolSchemaSha256': api.digest(api.encoded(actor.tools())), 'model': api.MODEL,
            'temperature': 0.2, 'reasoning': 'none', 'store': False, 'parallelToolCalls': False, 'chromiumSha256': identity(args.chromium),
            'core': {'version': core['version'], 'integrity': pinned['integrity'], 'vendorSha256': VENDOR,
                     'publicDeclarationsSha256': api.digest(api.encoded(sorted(published(verified_pkg).items())))},
            'resources': dict(generations=api.TURNS, maxOutputPerTurn=api.PER_OUTPUT, totalOutput=api.TOTAL_OUTPUT,
                              totalInput=api.TOTAL_INPUT, actions=api.TOOLS, contextWindow=api.WINDOW, inputReserve=256,
                              maxAutomaticRepairs=2), 'referenceUSDPerMillion': api.PRICE_PER_MILLION, 'schedule': schedule}


def cell_path(args, row):
    return args.out / (row['arm'] + '-' + row['case'] + '-' + str(row['rep']))


async def run(args, reg, key):
    limit = asyncio.Semaphore(args.jobs)
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=str(args.chromium), args=['--no-sandbox', '--disable-dev-shm-usage'], env=actor.shell_env())
        async def one(row):
            folder = cell_path(args, row)
            if folder.exists():
                if (folder / 'receipt.json').is_file():
                    return
                raise ValueError('An unfinished registered cell already exists; do not replay a possibly billed attempt.')
            async with limit:
                folder.mkdir()
                actor.dump(folder / 'start.json', dict(**row, registration=api.digest(api.encoded(reg))))
                started = time.monotonic()
                try:
                    obj = actor.Actor(row['case'], row['arm'], row['rep'], folder, args.runtime,
                                      args.a_skills if row['arm'] == 'A' else args.b_skills, browser, key)
                    result = await obj.run()
                except Exception as exc:
                    result = {**row, 'accepted': False, 'issued': 'partial', 'falseIssued': False, 'falseActor': False,
                              'failure': type(exc).__name__ + ': ' + actor.gui.sanitized(exc), 'events': [],
                              'claims': [], 'gates': [], 'final': None, 'seed': None, 'firstRunnable': None, 'firstChanged': None,
                              'requests': [], 'usage': {'input': 0,'cached': 0,'output': 0}, 'toolActions': 0, 'countRequests': 0, 'costUSD': 0}
                    actor.dump(folder / 'receipt.json', result)
                print(folder.name, 'recorded', len(result['requests']), 'calls', round(time.monotonic() - started), 'seconds',
                      ('infrastructure: ' + result['failure']) if result['failure'] else '', flush=True)
        try:
            await asyncio.gather(*(one(row) for row in reg['schedule']))
        finally:
            await browser.close()


def compact(row):
    calls = row['requests']
    final = row['final']
    read_core = lambda e: e['tool'] == 'inspect_package' or any(p.startswith('node_modules/@sdcorejs/angular/') for p in e.get('paths', []))
    events = row['events']
    edit = next((i for i,e in enumerate(events) if e['tool'] == 'edit' and e.get('changed')), len(events))
    actions = dict(Counter(e['tool'] for e in events))
    native = next((g for g in row['gates'] if g['kind'] == 'interactive'), None)
    proposals = [{k: v for k,v in c.items() if k != 'summary'} for c in row['claims']]
    false = lambda c: c['status'] == 'complete' and (c['scores']['full'] != 'PASS' or c['revision'] == row['seed'])
    return {**{k: row.get(k) for k in ('arm','case','rep','seed','firstChanged','firstRunnable','final','accepted','issued','nativeFinal','falseIssued','falseActor','usage','toolActions','countRequests','costUSD','failure')},
            'proposals': proposals, 'firstProposalFalse': bool(proposals and false(proposals[0])),
            'lastProposalFalse': bool(proposals and false(proposals[-1])),
            'voluntary': actions, 'openedBeforeFirstEdit': any(e['tool'] in ('observe','browse','checkpoint') for e in events[:edit]),
            'inspectedCoreBeforeFirstEdit': any(read_core(e) for e in events[:edit]),
            'automatic': {'status':native['receipt']['status'],'trace':native['trace']} if native else None,
            'callCount': len(calls), 'providerEvidenceSha256': api.digest(api.encoded(calls)),
            'responseIdsSha256': [c['responseSha256'] for c in calls],
            'requestBudgets': [[c['prospectiveInput'],c['cap'],c['usage']['input_tokens'],c['usage'].get('input_tokens_details',{}).get('cached_tokens',0),c['usage']['output_tokens']] for c in calls],
            'hostWork': row.get('hostWork', {}),
            'firstProposal': proposals[0]['status'] if proposals else None, 'finalProposal': proposals[-1]['status'] if proposals else None,
            'lastSourceAssociatedWithProposal': bool(proposals and final and proposals[-1]['revision'] == final['revision'])}


def group(rows):
    accepted = sum(r['accepted'] for r in rows)
    usage = {k: sum(r['usage'][k] for r in rows) for k in ('input','output','cached')}
    return {'total': len(rows),'accepted':accepted,'operation':sum(bool(r['final'] and r['final']['scores']['operation']=='PASS') for r in rows),
            'uiData':sum(bool(r['final'] and r['final']['scores']['uiData']=='PASS') for r in rows),
            'initialRunnableFull':sum(bool(r['firstRunnable'] and r['firstRunnable']['scores']['full']=='PASS') for r in rows),
            'anyFalseActor':sum(r['falseActor'] for r in rows), 'firstFalseActor':sum(r['firstProposalFalse'] for r in rows),
            'lastFalseActor':sum(r['lastProposalFalse'] for r in rows), 'falseIssued':sum(r['falseIssued'] for r in rows),
            'issuedComplete':sum(r['issued']=='complete' for r in rows), 'infrastructureFailures':sum(bool(r['failure']) for r in rows),
            'generations':sum(r['callCount'] for r in rows), 'countRequests':sum(r['countRequests'] for r in rows),
            'tokens':usage, 'dollarsAtReferenceRate':round(sum(r['costUSD'] for r in rows),6),
            'totalTokensPerAccepted':round((usage['input']+usage['output'])/accepted) if accepted else None,
            'dollarsPerAccepted':round(sum(r['costUSD'] for r in rows)/accepted,6) if accepted else None}


def report(args, reg):
    rows=[]
    for target in reg['schedule']:
        row = read(cell_path(args,target) / 'receipt.json')
        if any(row[k] != v for k,v in target.items()):
            raise ValueError('Cell identity changed.')
        requests = row['requests']
        u = row['usage']
        if (len(requests)>api.TURNS or u['input']>api.TOTAL_INPUT or u['output']>api.TOTAL_OUTPUT or row['toolActions']>api.TOOLS or
            any(r['cap'] > api.PER_OUTPUT or r['usage']['output_tokens'] > r['cap'] or r['model'] != api.MODEL for r in requests)):
            raise ValueError('Registered resource envelope exceeded.')
        if u['input'] != sum(r['usage']['input_tokens'] for r in requests) or u['output'] != sum(r['usage']['output_tokens'] for r in requests):
            raise ValueError('Cumulative use differs from the provider receipts.')
        rows.append(compact(row))
    ids=[ref for r in rows for ref in r['responseIdsSha256']]
    if len(set(ids)) != len(ids):
        raise ValueError('A provider response was reused.')
    groups = {'material': WAREHOUSE,'controls': CONTROLS,'heldout': ('heldout',),'overall': CASES}
    for a, b in zip(rows[0::2],rows[1::2]):
        if (a['case'],a['rep'],a['seed']) != (b['case'],b['rep'],b['seed']) or a['arm']==b['arm']:
            raise ValueError('Unequal paired initial source.')
    summary = {arm:{k:group([r for r in rows if r['arm']==arm and r['case'] in cases]) for k,cases in groups.items()} for arm in 'AB'}
    pairs={}
    for k,cases in groups.items():
        delta=Counter()
        for one,two in zip(rows[0::2],rows[1::2]):
            a,b=sorted([one,two],key=lambda r:r['arm'])
            if a['case'] in cases:
                delta['gained' if b['accepted'] and not a['accepted'] else 'lost' if a['accepted'] and not b['accepted'] else 'bothPass' if a['accepted'] else 'bothMiss']+=1
        pairs[k]=dict(delta)
    out={'registration':reg,'registrationSha256':api.digest(api.encoded(reg)),'summary':summary,'paired':pairs,'rows':rows}
    actor.dump(args.report or args.out/'results.json',out)
    print(json.dumps(summary,indent=2))


async def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('mode',choices=['register','run','report'])
    p.add_argument('--out',type=Path,required=True)
    p.add_argument('--candidate')
    for name in ('a-skills','b-skills','runtime','public-core','chromium','report'):
        p.add_argument('--'+name,type=Path)
    p.add_argument('--jobs',type=int,default=4)
    args=p.parse_args()
    key=os.environ.pop('OPENAI_API_KEY',None)
    args.out.mkdir(parents=True,exist_ok=True)
    regfile=args.out/'registration.json'
    if args.mode=='report':
        report(args,read(regfile))
        return
    reg=register(args)
    if regfile.exists() and read(regfile)!=reg:
        raise ValueError('Public inputs or harness changed after registration.')
    if args.mode=='register':
        actor.dump(regfile,reg)
        print(api.digest(api.encoded(reg)),len(reg['schedule']),'registered')
        return
    if args.jobs<1 or args.jobs>8 or not regfile.exists() or not key:
        raise ValueError('Use a prepared registration, 1–8 workers and a configured API key.')
    await run(args,reg,key)


if __name__=='__main__':
    asyncio.run(main())
