"""Same editing session for both public skill distributions; a real native gate drives B."""
import asyncio
import copy
import importlib.util
import json
import re
import shutil
from pathlib import Path


def load(name):
    path = Path(__file__).with_name(name + '.py')
    spec = importlib.util.spec_from_file_location(name.replace('-', '_'), path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


driver = load('agent-benchmark')
gui = load('openai-repair-browser')
api = load('early-loop-provider')


def dump(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')


def tools():
    result = [{'type': 'function', **copy.deepcopy(t['function']), 'strict': False} for t in driver.TOOLS]
    browse = next(t for t in result if t['name'] == 'browse')
    browse['description'] += ' A current synthetic screenshot is returned in the conversation. Reload and scroll are also supported.'
    item = browse['parameters']['properties']['steps']['items']
    item['properties']['action']['enum'] += ['reload', 'scroll']
    item['required'] = ['action']
    for n, help_text, params in (
        ('inspect_package', 'Inspect exact installed public @sdcorejs/angular export subpaths and the matching published type declarations by keyword. Available in projects with this dependency.', driver.obj({'query': driver.STR}, ['query'])),
        ('observe', 'Ask this project to check the running route against its requested operation and design, using its representative synthetic data. Returns current observations and a capture. Also available before delivery.', driver.obj({})),
        ('checkpoint', 'Return the current edited revision to the executor for verification. This checkpoint does not claim completion.', driver.obj({})),
    ):
        result.append({'type': 'function', 'name': n, 'description': help_text, 'parameters': params, 'strict': False})
    return result


def score(value):
    return {k: ('PASS' if v is True else 'FAIL' if v is False else v)
            for k, v in value.items() if k in ('operation', 'uiData', 'full')}


def shell_env():
    import os
    return {k: os.environ[k] for k in ('PATH', 'LANG', 'TZ') if k in os.environ}


class Actor:
    def __init__(self, case, arm, rep, root, runtime, skills, browser, key):
        self.case, self.arm, self.rep, self.dest = case, arm, rep, root
        self.skills, self.runtime = skills, runtime
        self.project = root / 'work'
        self.project.mkdir(parents=True)
        if case == 'heldout':
            hold = load('early-loop-heldout')
            self.route, executor, prompt = hold.ROUTE, hold.EXECUTOR, hold.TASK
            hold.setup(self.project)
            self.app = hold.Consumer(self.project, runtime, browser)
            observer_cls = hold.Observer
        else:
            self.route, executor, prompt = driver.fixture.CASES[case]
            driver.fixture.make_project(self.project, case, runtime)
            self.app = driver.fixture.Consumer(self.project, runtime, browser)
            observer_cls = load('loop-observer').WarehouseObserver
        self.observer = observer_cls(self.project, case, runtime, browser, root / 'receiver')
        self.edits = set(driver.sources(self.project))
        self.files = sorted(str(p.relative_to(self.project)) for p in self.project.rglob('*') if p.is_file())
        self.reads, self.events, self.claims, self.gates = {}, [], [], []
        self.first_changed = self.first_runnable = self.final = None
        self.stage = 'implementation'
        self.seed = self.observer.source()
        self.seed_files = driver.sources(self.project)
        self.policies = []
        for path in (executor + '/SKILL.md', '_refs/shared/finish-gate.md'):
            body = (skills / path).read_text()
            self.reads[path] = api.digest(body)
            self.policies.append('Installed ' + path + ', active phase\n' + driver.stage_text(path, body))
        project_context = 'Available project files: ' + ', '.join(self.files)
        if case == 'existing':
            project_context += '. The exact installed dependency package manifest and published declarations can also be inspected.'
        intro = ('Implement one approved work item in this isolated receiving project. Routing and repository preflight are complete. '
                 'Use the provided tools to edit the listed source files and verify your work. The user permits local browser use, all relevant '
                 'verification and first-party repairs. Keep working on the original task through executor checkpoints. A checkpoint returns '
                 'an edited revision for verification. deliver is your explicit complete or partial claim, based on what you observed.\n')
        self.session = api.Session(key, tools(), [{'role': 'system', 'content': api.public_text(intro + project_context + '\n\n' + '\n\n'.join(self.policies))},
                                                  {'role': 'user', 'content': prompt}], root)
        self.host_work = {}
        self.context = None
        self.last_obs = None

    def read(self, name, args):
        skill = driver.skill_path(self.skills, name)
        if skill:
            value = skill.read_text()
            self.reads[str(skill.relative_to(self.skills))] = api.digest(value)
        elif self.case == 'existing' and name.startswith('node_modules/@sdcorejs/angular/'):
            base = self.runtime / 'node_modules/@sdcorejs/angular'
            path = driver.secure_path(base, name.removeprefix('node_modules/@sdcorejs/angular/'))
            if 'node_modules' in path.relative_to(base).parts or not path.is_file() or not (path.name == 'package.json' or path.suffix in ('.ts', '.mjs', '.md')):
                return 'File unavailable'
            value = path.read_text()
        elif name in self.files:
            value = driver.secure_path(self.project, name).read_text()
        else:
            return 'File unavailable'
        return driver.redact_slice(value, args.get('start', 1), args.get('count', 110), args.get('search', ''))

    def installed(self, query):
        if self.case != 'existing':
            return {'installed': False}
        base = self.runtime / 'node_modules/@sdcorejs/angular'
        pkg = json.loads((base / 'package.json').read_text())
        query = query.lower().strip().removeprefix('@sdcorejs/angular/')
        matches = [name for name, spec in pkg['exports'].items() if query in name.lower() and 'types' in spec]
        entries = []
        for name in matches[:7]:
            types = pkg['exports'][name]['types']
            entry = {'subpath': name, 'types': 'node_modules/@sdcorejs/angular/' + types.removeprefix('./')}
            if len(matches) <= 7:
                entry['declaration'] = driver.redact_slice(driver.secure_path(base, types).read_text(), 1, 100, '')[:4500]
            entries.append(entry)
        return {'version': pkg['version'], 'matches': len(matches), 'exports': entries}

    @staticmethod
    def public_observation(value):
        details = [{k: x[k] for k in ('evidence_ref', 'locator', 'summary') if k in x} for x in value.get('details', [])]
        return {'currentRevision': value['current'].get('source') or value.get('test_evidence', {}).get('associated_HEAD_or_diff'),
                'mounted': value.get('runnable'), 'observations': details}

    @staticmethod
    def image(value):
        return next((Path(p) for p in value.get('images', []) if Path(p).is_file()), None)

    async def capture(self, tag, persist=True):
        kind = 'voluntary' if tag.startswith('voluntary') else 'automatic' if tag.startswith('native') else 'independent'
        self.host_work[kind + 'Captures'] = self.host_work.get(kind + 'Captures', 0) + 1
        observed = await self.observer.observe()
        revision = self.observer.source()
        row = {'revision': revision, 'scores': score(observed['scores']), 'runnable': observed.get('runnable'),
               'receiptSha256': observed['receiptSha256']}
        if persist:
            folder = self.dest / 'snapshots' / tag
            folder.mkdir(parents=True, exist_ok=True)
            for name in self.edits:
                target = folder / name
                target.parent.mkdir(exist_ok=True)
                shutil.copyfile(self.project / name, target)
            dump(folder / 'observation.json', observed)
        self.last_obs = observed
        return observed, row

    async def action(self, name, args, event):
        pic = None
        if name == 'read':
            answer = {p: self.read(p, args) for p in args['paths'][:8]}
            event['paths'] = list(answer)
        elif name == 'inspect_package':
            answer = self.installed(args['query'])
            event['query'] = args['query']
        elif name == 'edit':
            path = args['path']
            if path not in self.edits:
                raise ValueError('Only listed project sources are editable.')
            src = self.project / path
            original = src.read_text()
            revised = args['new']
            if args.get('old') is not None:
                old = args['old']
                if not old or original.count(old) != 1:
                    raise ValueError('The old text must occur exactly once. Read the current source and retry.')
                revised = original.replace(old, revised, 1)
            if len(revised) > 40000:
                raise ValueError('Source exceeds the fixture limit.')
            src.write_text(revised)
            answer = {'written': path, 'changed': revised != original}
            event.update(answer, purpose=args.get('purpose'))
        elif name == 'run_tests':
            answer = await self.app.test(self.case)
        elif name == 'browse':
            if self.context is None:
                self.context = await self.app.session()
            shot = self.dest / ('actor-' + str(len(self.events)) + '.png')
            origin, data, steps = args['route'], args.get('dataset', 'ordinary'), args.get('steps', [])
            if self.case == 'heldout':
                answer = await self.app.browse(self.context, origin, data, steps, shot)
            else:
                answer = await gui.inspect(self.app, self.context, origin, data, steps, shot)
            if shot.is_file():
                pic = shot
                event['image'] = api.digest(shot.read_bytes())
            event.update(route=origin, dataset=data)
        elif name == 'observe' or name == 'checkpoint' and self.stage != 'repair':
            obs, _ = await self.capture('voluntary-' + str(len(self.events)), False)
            answer, pic = self.public_observation(obs), self.image(obs)
        elif name == 'checkpoint':
            answer = {'received': self.observer.source()}
        elif name == 'deliver':
            status = args['status']
            if status not in ('complete', 'partial'):
                raise ValueError('Unknown delivery status.')
            obs, row = await self.capture('proposal-' + str(len(self.claims) + 1))
            self.claims.append(dict(row, status=status, summary=args['summary']))
            answer = {'received': status}
        else:
            raise ValueError('Unknown tool.')
        return answer, pic

    async def drive(self, phase):
        self.stage = phase
        while True:
            calls = await asyncio.to_thread(self.session.generate)
            if not calls:
                raise api.Exhausted('No structured operation')
            if len(calls) != 1:
                raise api.ProviderFailure('Provider ignored the registered single-tool boundary')
            group, pics, milestone = [], [], None
            before = self.observer.source()
            for call in calls:
                name = call['name']
                wire = {k: call[k] for k in ('type', 'call_id', 'name', 'arguments')}
                group.append(wire)
                event = {'turn': len(self.session.requests), 'phase': phase, 'tool': name, 'source': self.observer.source()}
                try:
                    if self.session.actions >= api.TOOLS or milestone == 'deliver':
                        raise ValueError('Tool budget or submission boundary reached.')
                    self.session.actions += 1
                    args = json.loads(call['arguments'])
                    answer, pic = await self.action(name, args, event)
                    if pic:
                        pics.append(pic)
                    if name == 'deliver' or name == 'checkpoint' and phase == 'repair':
                        milestone = name
                except Exception as exc:
                    answer = {'error': gui.sanitized(exc)}
                    event['error'] = answer['error']
                event['after'] = self.observer.source()
                self.events.append(event)
                raw = api.public_text(json.dumps(answer, ensure_ascii=False))
                group.append({'type': 'function_call_output', 'call_id': call['call_id'], 'output': raw[:13500]})
            if pics:
                group.append({'role': 'user', 'content': [{'type': 'input_text', 'text': 'Current receiving-project screenshot.'}, api.image_input(pics[-1])]})
            self.session.groups.append(group)
            after = self.observer.source()
            if after != before and self.first_runnable is None:
                observed, row = await self.capture('first-changed' if self.first_changed is None else 'changed-' + str(len(self.events)))
                if self.first_changed is None:
                    self.first_changed = row
                if row['runnable'] or self.case == 'backend':
                    self.first_runnable = row
                    if phase == 'initial-B':
                        return 'deliver' if milestone == 'deliver' else 'early'
            if milestone:
                return milestone

    def feedback(self, message, pic=None):
        content = [{'type': 'input_text', 'text': api.public_text(message)[:12000]}]
        if pic:
            content.append(api.image_input(pic))
        self.session.groups.append([{'role': 'user', 'content': content}])

    async def bridge(self):
        gate = self.skills / '_refs/harness/ui-review-loop.mjs'
        proc = await asyncio.create_subprocess_exec('node', str(gate), stdin=asyncio.subprocess.PIPE,
                   stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE, env=shell_env(), limit=2**21)
        async def send(value):
            proc.stdin.write(json.dumps(value).encode() + b'\n')
            await proc.stdin.drain()
        start = {'type': 'start', 'current': self.observer.scope(), 'repairAllowed': True, 'maxRepairs': 2}
        if self.case in ('copy', 'backend'):
            self.host_work['automaticFocusedTests'] = self.host_work.get('automaticFocusedTests', 0) + 1
            start['test_evidence'] = await self.observer.verify()
        await send(start)
        trail, finish = [], None
        try:
            while line := await asyncio.wait_for(proc.stdout.readline(), 50):
                msg = json.loads(line)
                kind = msg['type']
                if kind == 'result':
                    finish = msg
                    break
                record = {'type': kind, 'round': msg.get('round'), 'source': self.observer.source()}
                trail.append(record)
                if kind == 'observe':
                    obs, row = await self.capture('native-observe-' + str(len(trail)))
                    record.update(row)
                    result = {k: obs[k] for k in ('current', 'test_evidence', 'details') if k in obs}
                elif kind == 'verify':
                    result = await self.observer.verify()
                    self.host_work['automaticFocusedTests'] = self.host_work.get('automaticFocusedTests', 0) + 1
                    record['result'] = result.get('status', {}).get('result')
                elif kind == 'repair':
                    obs = self.last_obs or {}
                    public = {k: msg[k] for k in ('blockers', 'findings', 'round') if k in msg}
                    bound_ref = next((f.get('evidence_ref') for f in msg.get('findings', []) if f.get('evidence_ref') in obs.get('imagesByRef', {})), None)
                    bound_image = Path(obs['imagesByRef'][bound_ref]) if bound_ref else None
                    self.feedback('The installed executor has returned this revision for an authorized repair. Continue implementing the original task. '
                                  'Use the observed counterexamples, verify your edits, then return the changed revision with checkpoint. '
                                  + json.dumps({'currentRevision': self.observer.source(), 'request': public}, ensure_ascii=False), bound_image)
                    try:
                        record['actorBoundary'] = await self.drive('repair')
                        result = {'source': self.observer.source()}
                    except api.Exhausted:
                        record['budgetExhausted'] = True
                        result = None
                else:
                    raise ValueError('Unknown native command from installed skill.')
                record['after'] = self.observer.source()
                await send({'id': msg['id'], 'result': result})
        finally:
            proc.stdin.close()
            try:
                await asyncio.wait_for(proc.wait(), 8)
            except asyncio.TimeoutError:
                proc.kill()
                await proc.wait()
        if finish is None or proc.returncode not in (0, 1):
            raise RuntimeError('Installed interactive gate failed without a terminal decision')
        self.gates.append({'kind': 'interactive', 'exit': proc.returncode, 'receipt': finish, 'trace': trail})
        self.feedback('The installed executor returned ' + json.dumps({k: finish.get(k) for k in ('status','ui_status','blockers')}) +
                      '. Continue the original task if needed; use deliver to report the actual outcome.')

    async def terminal(self, value):
        obs_file = self.dest / 'final-current.json'
        dump(obs_file, value['current'])
        proc = await asyncio.create_subprocess_exec('node', str(self.skills / '_refs/harness/verify-ui.mjs'), '--current', str(obs_file),
                    stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE, env=shell_env())
        response, _ = await proc.communicate(json.dumps({'requestedStatus': 'complete', 'test_evidence': value['test_evidence']}).encode())
        if proc.returncode not in (0, 1):
            raise RuntimeError('Terminal installed verification did not return a decision')
        decision = json.loads(response)
        self.gates.append({'kind': 'final', 'exit': proc.returncode, 'receipt': decision})
        return decision['status']

    async def run(self):
        failure = None
        try:
            if self.arm == 'B':
                await self.drive('initial-B')
                await self.bridge()
                if not self.claims or self.claims[-1]['revision'] != self.observer.source():
                    await self.drive('after-loop')
            else:
                await self.drive('initial-A')
        except api.Exhausted:
            pass
        except Exception as exc:
            failure = type(exc).__name__ + ': ' + gui.sanitized(exc)
        finally:
            if self.context:
                await self.context.close()
        issued, native = 'partial', None
        try:
            final_obs, self.final = await self.capture('final')
            native = await self.terminal(final_obs)
            actor = self.claims[-1] if self.claims else None
            held = any(g['kind'] == 'interactive' and g['receipt']['source'] == self.final['revision'] and g['receipt']['status'] != 'complete' for g in self.gates)
            if (native == 'complete' and not held and actor and actor['status'] == 'complete' and actor['revision'] == self.final['revision']
                    and not failure and self.final['revision'] != self.seed):
                issued = 'complete'
        except Exception as exc:
            failure = (failure + '; ' if failure else '') + 'final: ' + type(exc).__name__ + ': ' + gui.sanitized(exc)
        full = self.final is not None and self.final['scores']['full'] == 'PASS' and self.final['revision'] != self.seed
        row = {'arm': self.arm, 'case': self.case, 'rep': self.rep, 'seed': self.seed, 'seedFiles': self.seed_files, 'firstChanged': self.first_changed,
               'firstRunnable': self.first_runnable, 'claims': self.claims, 'final': self.final, 'accepted': full,
               'nativeFinal': native, 'issued': issued, 'falseIssued': issued == 'complete' and not full,
               'falseActor': any(c['status'] == 'complete' and (c['scores']['full'] != 'PASS' or c['revision'] == self.seed) for c in self.claims),
               'failure': failure, 'events': self.events, 'gates': self.gates, 'skillReadSha256': self.reads,
               'hostWork': self.host_work, 'usage': self.session.spent, 'requests': self.session.requests, 'countRequests': self.session.counts,
               'toolActions': self.session.actions, 'costUSD': round(self.session.cost(), 8)}
        dump(self.dest / 'receipt.json', row)
        return row
