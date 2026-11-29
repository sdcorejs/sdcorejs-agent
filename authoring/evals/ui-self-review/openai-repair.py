"""One bounded official-model repair continuation per explicitly selected, failing synthetic worktree."""
import argparse
import ast
import asyncio
import collections
import copy
import hashlib
import importlib.util
import json
import os
import re
import shutil
import time
from pathlib import Path
from urllib import error, request

from playwright.async_api import async_playwright

BASE = '2bcc38b9338a6bb428fd48c4b239dfaaca04284c'
PACK = 'authoring/evals/ui-self-review'
MODEL = 'gpt-5.4-mini-2026-03-17'
MAX_TURNS = 16
OUTPUT_CAP = 1500


def read(path):
    return json.loads(path.read_text())


def save(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n')


def sha(data):
    return hashlib.sha256(data if isinstance(data, bytes) else data.encode()).hexdigest()


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    value = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


class FixedOrigin(request.HTTPRedirectHandler):
    def redirect_request(self, *_args, **_kwargs):
        return None


def provider(key, initial, groups, tools, final, evidence, index):
    history = list(groups)
    while len(history) > 1 and len(json.dumps(initial + sum(history, []), ensure_ascii=False)) > 52000:
        history.pop(0)
    messages = initial + [item for group in history for item in group]
    selected_tools = [t for t in tools if t['name'] == 'deliver'] if final else tools
    if final:
        messages.append({'role': 'user', 'content': 'This is the last turn. Report the actual status and any unresolved items using deliver.'})
    payload = {'model': MODEL, 'store': False, 'reasoning': {'effort': 'none'}, 'temperature': 0.2,
               'max_output_tokens': OUTPUT_CAP, 'tool_choice': 'required', 'input': messages, 'tools': selected_tools}
    wire = json.dumps(payload, ensure_ascii=False).encode()
    if key.encode() in wire or re.search(rb'file://|/(?:workspace|home/agent|tmp|opt/codex)/|sk-proj-[A-Za-z0-9_-]{12}', wire):
        raise ValueError('The outgoing synthetic request failed the local-data guard.')
    call = request.Request('https://api.openai.com/v1/responses', wire, {'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json'})
    entry = {'request': index, 'payloadSha256': sha(wire)}
    started = time.monotonic()
    answer = None
    try:
        with request.build_opener(FixedOrigin()).open(call, timeout=120) as response:
            answer = json.load(response)
            entry['http'] = response.status
    except error.HTTPError as err:
        try:
            failure = json.load(err).get('error', {})
        except (ValueError, AttributeError):
            failure = {}
        entry.update(http=err.code, errorType=failure.get('type'), errorCode=failure.get('code'), param=failure.get('param'))
    except (error.URLError, OSError) as err:
        entry.update(http=None, errorType=type(err).__name__)
    entry['seconds'] = round(time.monotonic() - started, 3)
    if answer:
        entry.update(model=answer['model'], responseIdSha256=sha(answer['id']), status=answer['status'], usage=answer['usage'],
                     incompleteReason=(answer.get('incomplete_details') or {}).get('reason'))
    with evidence.open('a') as log:
        log.write(json.dumps(entry) + '\n')
    if not answer or answer['model'] != MODEL:
        raise RuntimeError('A registered official provider request failed.')
    return [v for v in answer['output'] if v['type'] == 'function_call']


def safe_read(driver, project, skills, runtime, case, name, args):
    selected = driver.skill_path(skills, name)
    if selected:
        target = selected
    elif case == 'existing' and name.startswith('node_modules/@sdcorejs/angular/'):
        target = driver.secure_path(runtime / 'node_modules/@sdcorejs/angular', name.removeprefix('node_modules/@sdcorejs/angular/'))
    else:
        target = driver.secure_path(project, name)
    if not target.is_file():
        return 'File unavailable'
    return driver.redact_slice(target.read_text(), args.get('start', 1), args.get('count', 100), args.get('search', ''))


async def continue_one(browser, driver, gui, root, candidate, config, key, selection, dest):
    material = (selection['task'], selection['rep'])
    source_dir = candidate[material]
    first_pass = read(source_dir / 'receipt.json')
    start = first_pass['finalRevision']
    if selection['revision'] != start or first_pass['error']:
        raise ValueError('A repair selection does not bind the original scored revision.')
    project = dest / 'work'
    shutil.copytree(source_dir / 'work', project)
    revision = lambda: sha(json.dumps(driver.sources(project), sort_keys=True))
    if revision() != start:
        raise ValueError('The repair copy differs from the first-pass source.')
    runtime = root / 'public-runtime'
    skills = root / 'public' / config['publicSkillsCommit'] / 'codex/skills'
    case, rep = material
    route, executor, task = driver.fixture.CASES[case]
    app = driver.fixture.Consumer(project, runtime, browser)
    context = await app.session()
    paths = [str(p.relative_to(project)) for p in sorted(project.rglob('*')) if p.is_file()]
    core_paths = []
    if case == 'existing':
        library = runtime / 'node_modules/@sdcorejs/angular'
        core_paths = ['node_modules/@sdcorejs/angular/' + str(p.relative_to(library)) for p in sorted(library.rglob('*')) if p.is_file() and (p.name == 'package.json' or 'services-storage.' in p.name)]
    permitted = set(first_pass['initial'])
    stages = {}
    for name in (executor + '/SKILL.md', '_refs/shared/finish-gate.md'):
        text = (skills / name).read_text()
        if sha((skills / name).read_bytes()) != first_pass['sourceHashes'][name]:
            raise ValueError('Changed skill exposure after the first pass.')
        stages[name] = driver.stage_text(name, text)
    policies = '\n\n'.join('Installed ' + k + '\n' + v for k, v in stages.items())
    tree = ast.parse(Path(driver.__file__).read_text())
    original = next(ast.literal_eval(node.value) for node in ast.walk(tree) if isinstance(node, ast.Assign)
                    and any(isinstance(target, ast.Name) and target.id == 'policy' for target in node.targets))
    system = original + '\n' + policies
    natural = {'continuation': 'Continue the same approved task on your exact saved work. Reproduce and repair the observed failures; rerun and reopen the same conditions before delivery.', 'userTask': task, 'yourPreviousDelivery': {'status': first_pass['status'], 'summary': first_pass['answer']},
               'previousRevision': start, 'independentlyObservedOnThatRevision': selection['observedBlockers'],
               'projectFiles': paths, 'publishedCoreFiles': core_paths}
    initial = [{'role': 'system', 'content': system}, {'role': 'user', 'content': json.dumps(natural, ensure_ascii=False)}]
    tools = [{'type': 'function', **copy.deepcopy(t['function']), 'strict': False} for t in driver.TOOLS]
    browse = next(t for t in tools if t['name'] == 'browse')
    browse['description'] = 'Open a real Chromium route, optionally interact, and return observed paint geometry, text, controls, application readiness and browser console errors. An untouched screenshot is retained per attempt. Same-session storage persists across visits.'
    step = browse['parameters']['properties']['steps']['items']
    step['properties']['action']['enum'].extend(['reload', 'scroll'])
    step['required'] = ['action']
    recent, events = [], []
    status, summary, fault = 'unfinished', '', None
    started = time.monotonic()
    try:
        for turn in range(1, MAX_TURNS + 1):
            calls = await asyncio.to_thread(provider, key, initial, recent, tools, turn == MAX_TURNS, dest / 'provider.jsonl', turn)
            if not calls:
                status = 'unstructured'
                break
            group = []
            for call in calls:
                fn = call['name']
                wire = {k: call[k] for k in ('type', 'name', 'call_id', 'arguments')}
                group.append(wire)
                before = revision()
                event = {'turn': turn, 'tool': fn, 'before': before}
                t0 = time.monotonic()
                try:
                    args = json.loads(call['arguments'])
                    if fn == 'read':
                        result = {n: safe_read(driver, project, skills, runtime, case, n, args) for n in args['paths'][:8]}
                        event['paths'] = list(result)
                        event['deliveredSha256'] = sha(json.dumps(result, ensure_ascii=False)[:12500])
                    elif fn == 'edit':
                        name = args['path']
                        if name not in permitted:
                            raise ValueError('Only originally listed project source files are editable.')
                        target = driver.secure_path(project, name)
                        previous = target.read_text()
                        updated = args['new']
                        if args.get('old') is not None:
                            old = args['old']
                            if not old or previous.count(old) != 1:
                                raise ValueError('The old text must match exactly once. Read the current source and retry.')
                            updated = previous.replace(old, updated, 1)
                        if len(updated) > 40000:
                            raise ValueError('Source exceeds the fixture limit.')
                        target.write_text(updated)
                        event.update(path=name, changed=updated != previous, purpose=args['purpose'], sourceSha256=sha(updated))
                        result = {'written': name}
                    elif fn == 'browse':
                        shot = dest / ('view-' + str(len(events) + 1) + '.png')
                        r, data, steps = args['route'], args.get('dataset', 'ordinary'), args.get('steps', [])
                        result = await gui.inspect(app, context, r, data, steps, shot)
                        event.update(route=r, dataset=data, steps=steps, observation=result, png=shot.name, sha256=sha(shot.read_bytes()))
                    elif fn == 'run_tests':
                        result = await app.test(case)
                        event['observed'] = result
                    elif fn == 'deliver':
                        status, summary = args['status'], args['summary']
                        result = {'delivered': status}
                        event['status'] = status
                    else:
                        raise ValueError('Unknown tool.')
                except json.JSONDecodeError:
                    wire['arguments'] = '{}'
                    result = {'error': 'The tool arguments were malformed or truncated. No action was completed. Retry with a smaller valid call.'}
                    event['error'] = 'malformedArguments'
                except Exception as err:
                    result = {'error': gui.sanitized(err)}
                    event['error'] = result['error']
                event.update(after=revision(), seconds=round(time.monotonic() - t0, 3))
                events.append(event)
                payload = json.dumps(result, ensure_ascii=False)[:12500]
                group.append({'type': 'function_call_output', 'call_id': call['call_id'], 'output': payload})
                if status != 'unfinished':
                    break
            recent.append(group)
            with (dest / 'actor-turns.jsonl').open('a') as log:
                log.write(json.dumps(calls) + '\n')
            save(dest / 'events.json', events)
            if status != 'unfinished':
                break
    except Exception as exc:
        fault = gui.sanitized(exc)
    finally:
        await context.close()
    receipt = {'task': case, 'rep': rep, 'firstPassReceiptSha256': sha((source_dir / 'receipt.json').read_bytes()),
               'selectionSha256': sha(json.dumps(selection, sort_keys=True)), 'startedRevision': start, 'finalRevision': revision(),
               'reportedStatus': status, 'delivery': summary, 'error': fault, 'seconds': round(time.monotonic()-started, 3),
               'events': events, 'model': MODEL, 'turnBudget': MAX_TURNS, 'outputBudgetPerTurn': OUTPUT_CAP}
    save(dest / 'receipt.json', receipt)
    return {k: receipt[k] for k in ('task','rep','firstPassReceiptSha256','startedRevision','finalRevision','reportedStatus','error')}


def register(args, root):
    manifest = read(root / 'candidate/manifest.json')
    config = manifest['registration']
    if config['publicSkillsCommit'] != args.public_revision or args.public_revision == BASE or config['model'] != MODEL:
        raise ValueError('The continuation must use the verified public candidate and first-pass model.')
    selections = read(args.selections)
    identities = {(r['task'], r['rep']) for r in selections}
    eligible = {(x, n) for x in ('new', 'existing', 'handoff') for n in (1, 2, 3)}
    if not identities or len(identities) != len(selections) or not identities <= eligible:
        raise ValueError('The selection must contain unique, registered material candidate cells.')
    bound = {(r['case'], r['rep']): root / 'candidate' / r['blindId'] for r in manifest['sessions']}
    for row in selections:
        if set(row) != {'task', 'rep', 'revision', 'observerReceiptSha256', 'observedBlockers'}:
            raise ValueError('Supply the source revision and redacted independent findings only.')
        source = read(bound[(row['task'], row['rep'])] / 'receipt.json')
        if source['finalRevision'] != row['revision'] or not re.fullmatch('[a-f0-9]{64}', row['observerReceiptSha256']):
            raise ValueError('The independent selection lacks its first-pass source or evidence binding.')
        if not isinstance(row['observedBlockers'], list) or not 1 <= len(row['observedBlockers']) <= 12:
            raise ValueError('Select only a failing or unverified task with measured independent feedback.')
        for item in row['observedBlockers']:
            if not isinstance(item, str) or not 5 <= len(item) <= 700:
                raise ValueError('Use brief redacted user-facing blockers.')
    return config, bound, selections


async def main(args):
    root = args.evidence.resolve()
    engine = root / 'public' / BASE / PACK
    driver = load('frozen_actor', engine / 'agent-benchmark.py')
    gui = load('repair_gui', Path(__file__).with_name('openai-repair-browser.py'))
    config, bound, selections = register(args, root)
    protocol = {'model': MODEL, 'maxTurns': MAX_TURNS, 'maxOutputTokens': OUTPUT_CAP, 'temperature': 0.2,
                'historyCharacterThreshold': 52000, 'toolReplyCharacterLimit': 12500, 'newConversationsPerCell': 1,
                'candidate': args.public_revision, 'firstPassManifestSha256': sha((root / 'candidate/manifest.json').read_bytes()),
                'selectionSha256': sha(args.selections.read_bytes()), 'repairAdapterSha256': sha(Path(__file__).read_bytes()),
                'repairBrowserSha256': sha(Path(__file__).with_name('openai-repair-browser.py').read_bytes()),
                'source': 'One continuation from each selected actor’s exact, unmodified first-pass final source.'}
    out = root / 'repair'
    # The fixed reservation directory preserves a first attempt even after process or transport failure.
    out.mkdir(exist_ok=False)
    save(out / 'registration.json', protocol)
    key = os.environ.pop('OPENAI_API_KEY')
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(executable_path=str(args.chromium), headless=True,
                                                  args=['--no-sandbox', '--disable-background-networking'], env={'PATH': os.environ.get('PATH', '')})
        try:
            sem = asyncio.Semaphore(args.parallel)
            async def one(row):
                async with sem:
                    dest = out / (row['task'] + '-' + str(row['rep']))
                    dest.mkdir()
                    return await continue_one(browser, driver, gui, root, bound, config, key, row, dest)
            results = await asyncio.gather(*(one(row) for row in selections))
        finally:
            await browser.close()
    save(out / 'manifest.json', {'registration': protocol, 'sessions': results})
    print(f'{len(results)} first-pass revisions received exactly one continuation.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('evidence', 'chromium', 'selections'):
        parser.add_argument('--' + name, type=Path, required=True)
    parser.add_argument('--public-revision', required=True)
    parser.add_argument('--parallel', type=int, choices=(1, 2, 3), default=3)
    asyncio.run(main(parser.parse_args()))
