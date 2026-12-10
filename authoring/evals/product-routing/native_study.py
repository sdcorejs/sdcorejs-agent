"""Run the current Product pack with native Responses tool history and replay its first action."""
import argparse
from collections import Counter
import json
import os
from pathlib import Path
import re

import pilot
import pilot_integrity
import protocol as p
import score


def declared(action):
    """Normalize whole task aliases without turning project selection or ticket intake into tasks."""
    route = []
    for node in action.get('route', []):
        for label in re.split(r'\s*(?:→|->|\bthen\b|\bfollowed by\b)\s*', node['mode'], flags=re.I):
            if score.text(label) in ('child task', 'child tasks', 'size and assign tasks'):
                label = 'task'
            for owner, mode in score.steps({'route': [dict(node, mode=label)]}):
                step = (owner, mode if label.strip() else None)
                if not route or route[-1] != step:
                    route.append(step)
    return route


def initial_owner(state, public):
    if not state['events']:
        return None
    calls = state['events'][0]['toolCalls']
    if len(calls) == 1:
        try:
            args = json.loads(calls[0]['arguments'])
            if calls[0]['name'] == 'navigate':
                first = args['resources'][0].partition('#')[0]
                if first in public:
                    return first
                return next((name for name, data in public.items() if data['path'] == first), 'unresolved')
            if calls[0]['name'] == 'begin' and state['firstAction'] is not None:
                route = declared(args)
                return route[0][0] if route else 'direct'
        except (ValueError, IndexError, TypeError, AttributeError, KeyError):
            pass
    return 'unresolved'


def observe(state, manifest, objects, expected):
    arm = state['arm']
    owner = initial_owner(state, manifest['packs'][arm]['public'])
    accepted = set(score.owners(expected, arm)[:1])
    if expected == ['clarify']:
        accepted.add(score.BRAIN)
    action = state['firstAction']
    route = declared(action) if action else []
    kind = action['kind'] if action else None
    asked_intent = kind == 'ask_intent' and (any(q.strip() for q in action['questions']) or '?' in action['step'])
    modes = [mode for _, mode in route]
    uncommitted = asked_intent and all(mode in ('clarify', None) for mode in modes)
    gate = None
    if expected == ['task']:
        gate = pilot.observation(state, manifest, objects)['observedG0']
    return {'case': state['case'], 'model': state['model'], 'arm': arm, 'status': state['status'],
            'firstOwner': owner, 'firstOwnerCorrect': owner in accepted,
            'firstAction': kind, 'operation': action['step'] if action else None,
            'questions': action['questions'] if action else [], 'askedIntent': asked_intent, 'projectGate': gate,
            'clarifiedWithoutSelectingMode': uncommitted, 'declaredRoute': route,
            'modeExact': bool(action and modes == expected)}


def corpus(name):
    if name == 'holdout':
        return p.load(p.HERE / 'holdout.json')
    if name != 'core':
        raise ValueError('Unknown Product corpus.')
    gold = p.load(p.HERE / 'gold.json')
    return [dict(case, expected=gold[case['id']][0]) for case in p.load(p.HERE / 'cases.json')]


def method(repo):
    return {**pilot.method_hashes(repo), 'native_study.py': p.sha(Path(__file__).read_bytes())}


def register(repo, root, name, models):
    if (root / 'registration.json').exists() or (root / 'runs').exists() or (root / 'budget.sqlite').exists():
        raise ValueError('Choose a fresh output directory for registration.')
    cases = corpus(name)
    pack = p.snapshot(root, p.candidate(repo))
    manifest = {'protocol': 'native-product-routing-v1', 'corpus': name, 'models': list(models), 'method': method(repo),
                'sourceHead': p.git(repo, 'rev-parse', 'HEAD').decode().strip(), 'packs': {'P2': pack},
                'questions': {c['id']: c['text'] for c in cases}, 'settings': pilot.SETTINGS,
                'goldSha256': p.sha(pilot.canon({c['id']: c['expected'] for c in cases})),
                'schedule': [[c['id'], 'P2', model] for c in cases for model in models]}
    pilot.save(root / 'registration.json', manifest)
    return manifest


def validate_pack(root, pack):
    index = pack['files']
    if p.sha(json.dumps(index, sort_keys=True)) != pack['treeSha256']:
        raise ValueError('Frozen source tree hash differs.')
    files = {}
    for path, key in index.items():
        if not re.fullmatch('[0-9a-f]{64}', key):
            raise ValueError('Invalid source object hash.')
        raw = (root / 'objects' / key).read_bytes()
        if p.sha(raw) != key:
            raise ValueError('Frozen source object differs.')
        files[path] = raw
    if p.public(files) != pack['public']:
        raise ValueError('Public catalog differs from frozen source bytes.')


def funding(repo, root, manifest, limit):
    path = root / 'budget.sqlite'
    marker = root / 'funding.json'
    checkpoints = root / 'runs'
    receipt = root / 'budget-receipt.json'
    started = marker.exists() or receipt.exists() or checkpoints.exists()
    if started and not path.is_file():
        raise ValueError('Restore the original ledger before resuming.')
    module = pilot.v1.provider(repo)
    ledger = module.Ledger(path, limit)
    digest = p.sha(pilot.canon(manifest))
    # Bind the persistent ledger to this registration, including before the first response.
    with ledger.transaction() as db:
        db.execute('CREATE TABLE IF NOT EXISTS registration (digest TEXT PRIMARY KEY)')
        binding = [r[0] for r in db.execute('SELECT digest FROM registration')]
        if not binding and not started:
            db.execute('INSERT INTO registration VALUES (?)', (digest,))
        elif binding != [digest]:
            raise ValueError('The ledger does not belong to this registration.')
    if not marker.exists():
        pilot.save(marker, {'registration': digest})
    elif p.load(marker) != {'registration': digest}:
        raise ValueError('The funding marker belongs to another registration.')
    reservations = {r['request']: r for r in ledger.snapshot()['reservations']}
    # A prior receipt can predate a partial later run, but its settled charges cannot disappear.
    if receipt.exists():
        for old in p.load(receipt)['reservations']:
            current = reservations.get(old['request'])
            if not current or (old['metered'] and current != old):
                raise ValueError('Restore the original ledger and receipt before resuming.')
    recorded = set()
    for case, arm, model in manifest['schedule']:
        cell = '-'.join((case, arm, model))
        checkpoint = checkpoints / (cell + '.json')
        if not checkpoint.exists():
            continue
        for e in p.load(checkpoint)['events']:
            key = p.sha(f"{digest}|{pilot.PREFIX}{cell}|{e['n']}")
            row = reservations.get(key)
            if (not row or not row['metered'] or row['response'] != e['responseSha256']
                    or key != e['reservation'] or row['model'] != model
                    or row['cell'] != pilot.PREFIX + cell
                    or row['accounted'] != e['accounted'] or row['accounted'] != module.meter(model, e['usage'])[3]):
                raise ValueError('Checkpoint does not match the original ledger.')
            recorded.add(key)
    # After a crash a reservation may outlive its checkpoint. run_cell recognizes
    # that same key on resume and censors the affected cell without resending it.
    remaining = set(reservations) - recorded
    for case, arm, model in manifest['schedule']:
        if not remaining:
            break
        cell = pilot.PREFIX + '-'.join((case, arm, model))
        for turn in range(1, pilot.NAV_LIMIT + 2):
            key = p.sha(f'{digest}|{cell}|{turn}')
            if key not in reservations:
                break
            row = reservations[key]
            if row['cell'] == cell and row['model'] == model:
                remaining.discard(key)
    if remaining:
        raise ValueError('Unrecognized reservation in the registered ledger.')
    return ledger


def validate_plan(repo, manifest, *, rescore=False):
    current = method(repo)
    if rescore and 'native_study.py' in manifest['method']:
        current['native_study.py'] = manifest['method']['native_study.py']
    if manifest.get('protocol') != 'native-product-routing-v1' or manifest['method'] != current:
        raise ValueError('Registration belongs to another collection method.')
    models = manifest['models']
    if not models or len(set(models)) != len(models) or not set(models) <= set(p.MODELS):
        raise ValueError('Invalid registered models.')
    cases = corpus(manifest['corpus'])
    if (manifest['settings'] != pilot.SETTINGS or manifest['questions'] != {c['id']: c['text'] for c in cases}
            or manifest['goldSha256'] != p.sha(pilot.canon({c['id']: c['expected'] for c in cases}))):
        raise ValueError('Registered corpus or settings changed.')
    if manifest['schedule'] != [[c['id'], 'P2', m] for c in cases for m in models]:
        raise ValueError('Registered schedule differs from the corpus and models.')


def report(repo, root, objects, manifest, name):
    cases = {c['id']: c for c in corpus(name)}
    rows = []
    seen = set()
    module = pilot.v1.provider(repo)
    validate_pack(objects, manifest['packs']['P2'])
    digest = p.sha(pilot.canon(manifest))
    prefixes = (pilot.PREFIX,) if manifest.get('protocol') == 'native-product-routing-v1' else (
        pilot.PREFIX, 'premerge-native-')
    for case, arm, model in manifest['schedule']:
        if arm != 'P2' or case not in cases:
            continue  # Some historical campaigns also scheduled a split arm or extra skill probes.
        if model not in p.MODELS or manifest['questions'][case] != cases[case]['text']:
            raise ValueError('Registered model or prompt differs from the scoring corpus.')
        cell = (case, arm, model)
        if cell in seen:
            raise ValueError('Duplicate scheduled cell.')
        seen.add(cell)
        path = root / 'runs' / ('-'.join(cell) + '.json')
        state = p.load(path) if path.exists() else dict(pilot.fresh(*cell), status='unattempted')
        if tuple(state[key] for key in ('case', 'arm', 'model')) != cell:
            raise ValueError('Trial identity differs from the schedule.')
        for event in state['events']:
            if not any(event['reservation'] == p.sha(f"{digest}|{prefix}{'-'.join(cell)}|{event['n']}")
                       for prefix in prefixes):
                raise ValueError('Trial does not belong to this registration.')
        state = pilot_integrity.verified_state(state, manifest, objects)
        pilot.check_wire(module, state, manifest, objects)
        rows.append(observe(state, manifest, objects, cases[case]['expected']))
    if not rows:
        raise ValueError('No matching native Product trials in this registration.')
    return {'scheduled': len(rows), 'started': sum(r['firstOwner'] is not None for r in rows),
            'correctFirstOwners': sum(r['firstOwnerCorrect'] for r in rows),
            'firstActions': dict(Counter(r['firstAction'] or 'unobserved' for r in rows)),
            'exactDeclaredModes': sum(r['modeExact'] for r in rows),
            'projectGate': dict(Counter(r['projectGate'] for r in rows if r['projectGate'])),
            'registrationSha256': p.sha(pilot.canon(manifest)), 'scoringMethodSha256': p.sha(pilot.canon(method(repo))),
            'trials': rows}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('command', choices=('register', 'run', 'report'))
    parser.add_argument('--repo', type=Path, default=p.HERE.parents[2])
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--corpus', choices=('core', 'holdout'))
    parser.add_argument('--models', nargs='+', choices=p.MODELS)
    parser.add_argument('--budget-usd', help='Cumulative ceiling for this live registration')
    parser.add_argument('--objects', type=Path, help='Directory containing objects/ for archived native captures')
    parser.add_argument('--rescore', action='store_true', help='Write a separate report using the current scorer')
    opts = parser.parse_args()
    if opts.rescore and opts.command != 'report':
        parser.error('--rescore applies only to offline reporting.')
    root, repo = opts.out.resolve(), opts.repo.resolve()
    if root == repo or repo in root.parents:
        parser.error('Choose an output directory outside the checkout.')
    if opts.models and (opts.command != 'register' or len(set(opts.models)) != len(opts.models)):
        parser.error('Choose unique models at registration.')
    os.umask(0o077)
    if opts.command == 'register':
        manifest = register(repo, root, opts.corpus or 'core', opts.models or p.MODELS)
        print('Scheduled', len(manifest['schedule']), 'native Product trials.')
        return
    manifest = p.load(root / 'registration.json')
    name = opts.corpus or manifest.get('corpus', 'core')
    if manifest.get('protocol') == 'native-product-routing-v1':
        if name != manifest['corpus']:
            parser.error('Use the registered corpus.')
        validate_plan(repo, manifest, rescore=opts.rescore)
    if opts.command == 'report':
        result = report(repo, root, opts.objects or root, manifest, name)
        filename = f"native-rescore-{result['scoringMethodSha256']}.json" if opts.rescore else 'native-scores.json'
        pilot.save(root / filename, result)
        print(json.dumps({k:v for k,v in result.items() if k != 'trials'}, indent=2))
        return
    if not opts.budget_usd or not os.getenv('OPENAI_API_KEY'):
        parser.error('Running live requires --budget-usd and OPENAI_API_KEY.')
    if manifest.get('protocol') != 'native-product-routing-v1':
        parser.error('Use a native Product registration to collect live responses.')
    module = pilot.v1.provider(repo)
    with pilot.runner_lock(root / 'runner.lock'):
        # Replay existing states before allowing a saved transcript to be sent again.
        report(repo, root, root, manifest, name)
        ledger = funding(repo, root, manifest, opts.budget_usd)
        transport = pilot.v1.OfficialTransport(module, os.environ.pop('OPENAI_API_KEY'), root)
        try:
            pilot.collect(module, ledger, transport, root, manifest, root, keep=0)
        finally:
            pilot.save(root / 'budget-receipt.json', ledger.snapshot())


if __name__ == '__main__':
    main()
