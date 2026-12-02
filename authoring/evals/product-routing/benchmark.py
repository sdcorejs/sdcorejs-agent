"""Freeze synthetic inputs; dry-test the simulator; run or resume the registered panel."""
import argparse
import importlib.util
import json
import os
import re
import sys
import tempfile
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
from pathlib import Path
from urllib import error, request

sys.dont_write_bytecode = True
import protocol as p


def provider(repo):
    path = repo / 'authoring/evals/ui-self-review/model-family-provider.py'
    spec = importlib.util.spec_from_file_location('routing_prices_and_ledger', path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    # The reusable ledger's default belongs to the older UI experiment. This
    # registration sets its study-specific maximum before opening the one ledger.
    module.MAX_USD = Decimal('10.00')
    return module


def private_payload(body, secret):
    # A pack-relative .sdcorejs/tmp/ example is ordinary public source. Distinguish
    # it from an absolute machine path while keeping credential and URL guards.
    sensitive = rb'file://|(?<![a-zA-Z0-9_./-])/(?:workspace|home/agent|tmp|opt/codex)/|sk-proj-[A-Za-z0-9_-]{12}'
    return secret.encode() in body or re.search(sensitive, body) is not None


class OfficialTransport:
    def __init__(self, module, secret, folder):
        self.module, self.secret, self.folder = module, secret, folder

    def post(self, suffix, payload):
        base = self.module.base
        if suffix not in ('', '/input_tokens'):
            raise ValueError('Unknown official endpoint.')
        body = base.encoded(payload)
        if private_payload(body, self.secret):
            raise base.ProviderFailure('Outgoing public-data guard.')
        req = request.Request(base.ORIGIN + suffix, body, {
            'Authorization': 'Bearer ' + self.secret, 'Content-Type': 'application/json'})
        start = time.monotonic()
        try:
            with request.build_opener(base.FixedOrigin()).open(req, timeout=130) as stream:
                result = json.load(stream)
        except error.HTTPError as exc:
            try:
                meta = json.load(exc).get('error', {})
            except (ValueError, AttributeError):
                meta = {}
            safe = {'endpoint':suffix or 'generate', 'http':exc.code, 'code':meta.get('code'),
                    'param':meta.get('param'), 'payloadSha256':p.sha(body)}
            raise base.ProviderFailure('Official provider error: ' + json.dumps(safe)) from None
        except (OSError, ValueError) as exc:
            raise base.ProviderFailure('Official provider transport failure (' + type(exc).__name__ + ').') from None
        return result, p.sha(body), round(time.monotonic() - start, 3)


def registration(repo, root):
    path = root / 'registration.json'
    manifest = p.make_manifest(repo, root)
    if path.exists() and p.load(path) != manifest:
        raise ValueError('Frozen registration differs. Preserve the original run directory.')
    p.save(path, manifest)
    print('Registration SHA-256', p.sha(path.read_bytes()))
    for a, v in manifest['packs'].items():
        print(a, len(v['public']), v['treeSha256'], 'catalog bytes', len(p.catalog(v, 1).encode()))


def validate_registration(repo, root):
    manifest = p.load(root / 'registration.json')
    if manifest['base'] != p.BASE or manifest['preview'] or manifest['ceilingUSD'] != '10.00':
        raise ValueError('Invalid registered protocol.')
    for f, digest in manifest['method'].items():
        if p.sha((p.HERE / f).read_bytes()) != digest:
            raise ValueError('Protocol changed after registration: ' + f)
    for f, digest in manifest['provider'].items():
        if p.sha((repo / 'authoring/evals/ui-self-review' / f).read_bytes()) != digest:
            raise ValueError('Billing or transport implementation changed: ' + f)
    for arm, pack in manifest['packs'].items():
        if p.sha(json.dumps(pack['files'], sort_keys=True)) != pack['treeSha256']:
            raise ValueError('Invalid source SHA-256 for ' + arm)
        for name, metadata in pack['public'].items():
            raw = (root / 'objects' / pack['files'][metadata['path']]).read_bytes()
            if p.frontmatter(raw) != (name, metadata['description']):
                raise ValueError('Public metadata does not match its source.')
    return manifest


def dry(repo):
    import score
    cases, gold = p.load(p.HERE / 'cases.json'), p.load(p.HERE / 'gold.json')
    assert len(cases) == len(gold) == len(set(row['text'] for row in cases)) == 24
    assert set(row['id'] for row in cases) == set(gold)
    assert all(sum(row['group'] == group and row['language'] == language for row in cases) == 3
               for group in ('task', 'requirements', 'ticket', 'boundary') for language in ('vi', 'en'))
    assert sorted(x['id'] for x in p.schedule(cases)) == sorted(gold)
    assert not private_payload(b'Use .sdcorejs/tmp/visual-companion and .sdcorejs/design/tmp/**.', 'example-secret')
    assert private_payload(b'Read /workspace/private/file', 'example-secret')
    assert private_payload(b'Read /tmp/a-local-file', 'example-secret')
    assert private_payload(b'example-secret', 'example-secret')
    with tempfile.TemporaryDirectory() as temp:
        root = Path(temp)
        manifest = p.make_manifest(repo, root, preview=True)
        pack = manifest['packs']['P1']
        assert len(pack['public']) == 25 and len(manifest['packs']['P3']['public']) == 26
        for r in (1, 2, 3):
            assert [n for n in p.catalog(manifest['packs']['P3'], r).splitlines() if not n.startswith(p.TASK + ' ')] != []
            names = lambda arm: [line.split(' ', 1)[0] for line in p.catalog(manifest['packs'][arm], r).splitlines()]
            assert names('P1') == names('P2') == [n for n in names('P3') if n != p.TASK]
        record = p.resource(pack, root, p.PRODUCT)
        assert record['bytes'] == len(p.shown_text(record, root).encode())
        section = p.resource(pack, root, '_refs/product/task-breakdown.md#G0 · Project')
        assert 0 < section['bytes'] < p.resource(pack, root, '_refs/product/task-breakdown.md')['bytes']
        assert 'error' in p.resource(pack, root, '/etc/passwd')
        msg = p.messages(pack, root, 1, cases[0]['text'], [[record]])
        assert msg[-1]['content'] == cases[0]['text'] and len(msg) == 4
        assert p.shown_text(record, root) in msg[2]['content']
        assert all(other['text'] not in str(msg) for other in cases[1:])
        assert not any(g[1] in str(msg) for g in gold.values())
        assert all(term not in p.INSTRUCTION for term in ('P1', 'P2', 'T1', 'G0', 'Refresh', 'Delivery'))
        module = provider(repo)
        ledger = module.Ledger(root / 'dry-ledger.sqlite', '10')
        held = ledger.reserve('a', 'local-fixture', p.MODELS[2], 1200, 128)
        assert held == 17_120_000
        charge = ledger.settle('a', p.MODELS[2], {
            'input_tokens': 1000, 'output_tokens': 100, 'input_tokens_details': {'cached_tokens': 100}}, 'one')
        assert charge == 13_040_000
        try:
            ledger.reserve('overspend', 'local-fixture', p.MODELS[2], 2_000_000, 128)
            raise AssertionError('Overspend was admitted.')
        except module.Exhausted:
            pass
        score.selfcheck()
        print('PASS 24 balanced fixtures, isolated requests, full-catalog order, reference bytes, budget, scorer mutations; 0 provider calls.')
        print('Baseline catalog', len(p.catalog(pack, 1).encode()), 'bytes; full Product file', record['bytes'], 'bytes; G0 section', section['bytes'], 'bytes.')
        # A planning envelope for catalog-only generations. Per-generation
        # official token counts and worst-price reservations enforce the live cap.
        for turns in (1, 3):
            by_model = {}
            for model in p.MODELS:
                price = module.TARIFF[model]
                by_model[model] = round(24 * 3 * turns * (3200 * price['write30m'] + p.MAX_OUTPUT * price['output']) / module.NANOS, 4)
            print('Catalog planning scenario', turns, 'repeat(s); 3200 upper-input and', p.MAX_OUTPUT, 'output tokens per call:', by_model)


class Runner:
    def __init__(self, repo, root, manifest, key):
        self.repo, self.root, self.manifest = repo, root, manifest
        self.module = provider(repo)
        self.ledger = self.module.Ledger(root / 'budget.sqlite', '10.00')
        self.transport = OfficialTransport(self.module, key, root)
        self.disabled = {}
        self.lock = threading.Lock()
        self.halt = False
        self.no_room = set()
        self.guard = threading.Lock()

    def log_error(self, model, err, stop_all=False):
        with self.lock:
            self.disabled[model] = str(err)
            if stop_all:
                self.halt = True
            p.save(self.root / 'provider-unavailable.json', self.disabled)

    def count(self, common):
        count, _, _ = self.transport.post('/input_tokens', common)
        return self.module.token_count(count['input_tokens'])

    def preflight(self, cases):
        pack = self.manifest['packs']['P2']
        for model in p.MODELS:
            common = self.request(model, pack, 1, cases[0]['text'], [])
            try:
                tokens = self.count(common)
                print('Input-count preflight', model, tokens, 'tokens', flush=True)
            except self.module.ProviderFailure as e:
                self.log_error(model, e)
        if len(self.disabled) == len(p.MODELS):
            return False
        return True

    def request(self, model, pack, repeat, utterance, navigation):
        return {'model': model, 'input': p.messages(pack, self.root, repeat, utterance, navigation),
                'tools': p.TOOLS, 'tool_choice': 'required', 'parallel_tool_calls': False}

    def generate(self, identity, state, common):
        model = state['model']
        number = len(state['events']) + 1
        # Reserve before transmitting. A killed process or ambiguous HTTP outcome
        # retains the entire reservation. The unique key prohibits speculative retry.
        count = self.count(common)
        bound = count + self.module.INPUT_MARGIN
        if bound > 260_000:
            return 'resource_window', None
        key = p.sha(self.registration_hash + '|' + identity + '|' + str(number))
        held = self.ledger.reserve(key, identity, model, bound, p.MAX_OUTPUT)
        payload = dict(common, store=False, service_tier='default', reasoning={'effort': 'low'},
                       prompt_cache_options={'ttl': '30m'}, max_output_tokens=p.MAX_OUTPUT)
        try:
            result, payload_sha, elapsed = self.transport.post('', payload)
        except self.module.ProviderFailure as exc:
            return 'unsettled', {'reservation': key, 'maxNanodollars': held, 'error': str(exc)}
        actual = result.get('model', '')
        if (not (actual == model or re.fullmatch(re.escape(model) + r'-\d{4}-\d{2}-\d{2}', actual))
                or result.get('service_tier') != 'default'):
            self.ledger.settle(key, 'invalid-model-or-tier', {}, '')
        usage = result.get('usage', {})
        response = p.sha(result['id'])
        cost = self.ledger.settle(key, model, usage, response)
        event = {'n': number, 'reservation': key, 'prospectiveInput': count, 'inputBound': bound,
                 'maxOutput': p.MAX_OUTPUT, 'usage': usage, 'actualModel': actual, 'tier': result['service_tier'],
                 'requestSha256': payload_sha, 'responseSha256': response, 'elapsedSeconds': elapsed,
                 'accountedNanodollars': cost, 'providerStatus': result.get('status'),
                 'incompleteReason': (result.get('incomplete_details') or {}).get('reason')}
        calls = [row for row in result.get('output', []) if row.get('type') == 'function_call']
        if len(calls) != 1:
            return 'no_tool', event
        call = calls[0]
        try:
            args = json.loads(call['arguments'])
            if call['name'] not in ('navigate', 'begin') or not isinstance(args, dict):
                raise ValueError()
            route = args['route']
            if not isinstance(route, list) or any(not isinstance(item, dict)
                    or not all(isinstance(item.get(k), str) for k in ('owner', 'mode')) for item in route):
                raise ValueError()
            if call['name'] == 'navigate':
                resources = args['resources']
                if not isinstance(resources, list) or not (1 <= len(resources) <= 3) or not all(isinstance(r, str) and len(r) <= 256 for r in resources):
                    raise ValueError()
            else:
                if args.get('kind') not in p.TOOLS[1]['parameters']['properties']['kind']['enum']:
                    raise ValueError()
                if not isinstance(args.get('step'), str) or not args['step'].strip():
                    raise ValueError()
                if not isinstance(args.get('questions'), list) or not all(isinstance(q, str) for q in args['questions']):
                    raise ValueError()
            event['function'] = call['name']
            # Only synthetic prompts and read-only simulated arguments are retained.
            event['arguments'] = args
            event['visibleOutputBytes'] = len(call['arguments'].encode())
            return call['name'], event
        except (KeyError, ValueError, TypeError):
            return 'invalid_tool', event

    def one(self, config, continuation):
        case, arm, model, repeat = config
        identity = '-'.join((model, arm, case['id'], str(repeat)))
        path = self.root / 'runs' / (identity + '.json')
        pack = self.manifest['packs'][arm]
        state = p.load(path) if path.exists() else {
            'case': case['id'], 'arm': arm, 'model': model, 'repeat': repeat, 'status': 'ready',
            'catalogBytes': len(p.catalog(pack, repeat).encode()), 'navigation': [], 'events': []}
        if state['status'] in ('budget', 'count_error'):
            state['status'] = 'ready'
        if state['status'] != 'ready' or self.halt or model in self.disabled:
            return
        if continuation != bool(state['events']):
            return
        while state['status'] == 'ready' and not self.halt and model not in self.disabled:
            common = self.request(model, pack, repeat, case['text'], state['navigation'])
            try:
                status, event = self.generate(identity, state, common)
            except self.module.Exhausted:
                state['status'] = 'budget'
                self.no_room.add(model)
                break
            except self.module.ProviderFailure as exc:
                state['status'] = 'count_error'
                state['error'] = str(exc)
                if 'Outgoing public-data guard' in str(exc):
                    state['status'] = 'public_data_guard'
                else:
                    self.log_error(model, exc, stop_all=self.ledger.snapshot()['stopped'])
                break
            if event:
                state['events'].append(event)
            if status == 'navigate' and len(state['navigation']) < p.MAX_NAV:
                resources = event['arguments']['resources']
                opened = [p.resource(pack, self.root, r) for r in resources]
                state['navigation'].append(opened)
            elif status == 'navigate':
                state['status'] = 'navigation_limit'
            elif status == 'unsettled':
                state['status'] = status
                self.log_error(model, event['error'])
            else:
                state['status'] = status
            p.save(path, state)
            if not continuation:
                break
        p.save(path, state)

    def run(self, cases, workers):
        self.registration_hash = p.sha((self.root / 'registration.json').read_bytes())
        if not self.preflight(cases):
            return
        for repeat in (1, 2, 3):
            for continuation in (False, True):
                for arms in (('P2', 'P3'), ('P1',)):
                    # Finite waves prevent a full panel of blind pending charges.
                    # Within each cohort stride all arms/families run before the
                    # next prompt. Rotating order avoids fixed arm/family priority.
                    ordered = p.schedule(cases)
                    for offset in range(0, len(ordered), 4):
                        configs = []
                        for i, case in enumerate(ordered[offset:offset + 4]):
                            arm_order = arms if (offset // 4 + i + repeat) % 2 else tuple(reversed(arms))
                            model_order = p.MODELS[i % 3:] + p.MODELS[:i % 3]
                            configs.extend((case, arm, model, repeat) for model in model_order for arm in arm_order)
                        with ThreadPoolExecutor(max_workers=workers) as pool:
                            list(pool.map(lambda c: self.one(c, continuation), configs))
                        receipt = self.ledger.snapshot()
                        print('Pass', repeat, 'follow' if continuation else 'catalog', '/'.join(arms),
                              offset + 4, 'of 24, accounted', round(receipt['accountedUSD'], 5), 'USD;',
                              receipt['generationCount'], 'generations', flush=True)
                        if self.halt or len(self.disabled) == len(p.MODELS):
                            return
        return


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode', choices=('dry', 'register', 'run', 'status'))
    parser.add_argument('--repo', type=Path, required=True)
    parser.add_argument('--out', type=Path)
    parser.add_argument('--workers', type=int, default=8)
    opts = parser.parse_args()
    repo = opts.repo.resolve()
    if opts.mode == 'dry':
        dry(repo)
        return
    if opts.out is None:
        parser.error('--out is required for this action')
    root = opts.out.resolve()
    if opts.mode == 'register':
        registration(repo, root)
        return
    manifest = validate_registration(repo, root)
    if opts.mode == 'status':
        if (root / 'budget.sqlite').exists():
            receipt = provider(repo).Ledger(root / 'budget.sqlite', '10').snapshot()
            print(json.dumps({k: v for k, v in receipt.items() if k != 'reservations'}, indent=2))
        return
    if not 1 <= opts.workers <= 16:
        parser.error('Use between 1 and 16 concurrent generations.')
    key = os.environ.pop('OPENAI_API_KEY', None)
    if not key:
        p.save(root / 'not-run.json', {'reason': 'OPENAI_API_KEY is unavailable to this process.', 'providerCalls': 0})
        print('NOT RUN. OPENAI_API_KEY is unavailable to this process.')
        return
    runner = Runner(repo, root, manifest, key)
    try:
        runner.run(p.load(p.HERE / 'cases.json'), opts.workers)
    finally:
        receipt = runner.ledger.snapshot()
        p.save(root / 'budget-receipt.json', receipt)
        print('Final accounting', {k: v for k, v in receipt.items() if k != 'reservations'}, flush=True)


if __name__ == '__main__':
    main()
