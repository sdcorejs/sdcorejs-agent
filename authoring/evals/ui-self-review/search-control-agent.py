"""Run the single-image toolbar task with the existing warehouse editor and Responses ledger."""
import argparse
import asyncio
import base64
import importlib.util
import json
import os
import shutil
import subprocess
from pathlib import Path
from types import SimpleNamespace
from urllib.parse import urlsplit

from playwright.async_api import async_playwright

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('warehouse_editor', HERE / 'model-family-actor.py')
editor = importlib.util.module_from_spec(spec)
spec.loader.exec_module(editor)
driver, provider, wire = editor.old.driver, editor.p, editor.wire
FIXTURE = HERE / 'agent-fixtures/search-toolbar'
ROUTE = '/pick'
FIELD = 'main input:is([type=search], [type=text], :not([type])), main [role=searchbox]'
TASK = ('Add the search field from the attached design to the inventory toolbar. '
        'I want to narrow the list by item name as I type and see all items again when I clear it. '
        'Give me a short handoff when you finish.')
PROJECT = ('The inventory page is at /pick in the warehouse desktop shell. The loader calls '
           'mount(host, records) in src/pick.mjs. The list is local, available when the page opens, '
           'and accepts any search text. The ordinary, catalog and empty datasets are in records.json. '
           'The existing toolbar action and shared styles are in the project. The supplied image is '
           'the design handoff for the new field.')
GUIDES = ('_refs/design/uiux/index.md', '_refs/shared/ui-self-review.md',
          '_refs/shared/ui-implementation-brief.md', '_refs/shared/ui-handoff-fidelity.md')
UI_DOCS = {'sdcorejs-execute-plan/SKILL.md', '_refs/shared/finish-gate.md',
           '_refs/shared/review-accessibility.md', '_refs/shared/test-ui-evidence.md',
           '_refs/shared/validation-map.md', '_refs/shared/frontend-architecture.md', *GUIDES}
CAPS = {'gpt-6-luna': '.035', 'gpt-6.2-sol': '.22', 'gpt-6.2-astra': '.55'}
CEILING = '1.61'
TOOLS = [tool for tool in editor.tools() if tool['name'] in
         {'read', 'edit', 'edit_files', 'browse', 'run_tests', 'deliver'}]


def limits(model):
    return provider.Limits(turns=12, per_output=3000, total_output=10000, total_input=92000,
                           tools=12, window=18000, cell_usd=CAPS[model], final_output=1200)


def sha(path):
    return wire.digest(path.read_bytes())


def revision(project):
    return wire.digest(wire.encoded({Path(k).as_posix(): v for k, v in driver.sources(project).items()}))


def freeze(path, record):
    try:
        with path.open('x', encoding='utf-8') as out:
            json.dump(record, out, indent=2, ensure_ascii=False)
            out.write('\n')
    except FileExistsError:
        if json.loads(path.read_bytes()) != record:
            raise ValueError(f'Frozen input changed: {path.name}')


def pixel_probe(path):
    loader = """import {pathToFileURL} from 'node:url';
      const p = await import(pathToFileURL(process.argv[1]));
      process.stdout.write(p.measureSearchFocusPixels.toString());"""
    return subprocess.check_output(['node', '--input-type=module', '-e', loader, str(path.resolve())], text=True)


def apply_fixture_variant(project, variant):
    if variant == 'original':
        return
    if variant != 'input-reset':
        raise ValueError(f'Unknown project variant: {variant}')
    with (project / 'src/site.css').open('ab') as style:
        style.write((FIXTURE / 'input-reset.css').read_bytes())
    page = project / 'src/pick.mjs'
    body = page.read_text()
    if body.count('</ul>') != 1:
        raise ValueError('The reset fixture needs the inventory list.')
    page.write_text(body.replace('</ul>', '</ul><label>Pick quantity <input name="pick-quantity" type="number"></label>'))


def seed(project, variant='original'):
    (project / 'src').mkdir(parents=True)
    shutil.copyfile(FIXTURE / 'pick.mjs', project / 'src/pick.mjs')
    (project / 'src/site.css').write_bytes((driver.fixture.FIXTURES / 'site.css').read_bytes() +
                                          (FIXTURE / 'toolbar.css').read_bytes())
    shutil.copyfile(driver.fixture.FIXTURES / 'records.json', project / 'records.json')
    (project / 'PROJECT.md').write_text(PROJECT + '\n')
    apply_fixture_variant(project, variant)


class Toolbar(driver.fixture.Consumer):
    async def session(self):
        context = await super().session()
        async def inventory_only(route):
            url = urlsplit(route.request.url)
            if url.path in (ROUTE, '/src/pick.mjs', '/src/site.css'):
                return await route.fallback()
            await route.abort()
        await context.route('**/*', inventory_only)
        await context.add_init_script("""(() => {
          let tabPending = false, lastTabTarget = null;
          window.addEventListener('keydown', e => {
            if (!e.isTrusted) return;
            tabPending = e.key === 'Tab';
            if (tabPending) setTimeout(() => { tabPending = false; }, 0);
          }, true);
          window.addEventListener('pointerdown', () => { tabPending = false; lastTabTarget = null; }, true);
          window.addEventListener('focusin', e => { lastTabTarget = tabPending ? e.target : null; }, true);
          window.toolbarKeyboardFocus = () => lastTabTarget !== null && lastTabTarget === document.activeElement;
        })()""")
        return context

    async def measure(self, page):
        screen = await super().measure(page)
        screen['activeControl'] = await page.evaluate("""selector => {
          const e = document.activeElement;
          return {tag: e.tagName, label: e.getAttribute('aria-label') || e.getAttribute('placeholder'),
            search: e.matches(selector), focusVisible: e.matches(':focus-visible'),
            reachedByTab: window.toolbarKeyboardFocus()};
        }""", FIELD)
        return screen

    async def test(self, case=None):
        context = await self.session()
        try:
            page = await self.open_page(context, ROUTE, 'ordinary')
            field = page.locator(FIELD)
            if await field.count() != 1:
                return {'filtersByName': False, 'clearingRestoresList': False}
            main = page.locator('main')
            await field.fill('wall')
            filtered = await main.inner_text()
            await field.fill('')
            restored = await main.inner_text()
            return {'filtersByName': 'Wall box' in filtered and 'Patch cable' not in filtered,
                    'clearingRestoresList': all(name in restored for name in ('Wall box', 'Patch cable'))}
        finally:
            await context.close()


class VisionSession(provider.Session):
    def post(self, suffix, payload):
        response = super().post(suffix, payload)
        if not suffix:
            images = [wire.digest(base64.b64decode(item['image_url'].split(',', 1)[1]))
                      for message in payload['input'] if isinstance(message.get('content'), list)
                      for item in message['content'] if item.get('type') == 'input_image']
            browse_calls = [m['call_id'] for m in payload['input']
                            if m.get('type') == 'function_call' and m['name'] == 'browse']
            self.event({'payloadSha256': response[1], 'receivedImageSha256': images,
                        'receivedBrowseCalls': browse_calls})
        return response


class SearchActor(editor.Actor):
    def __init__(self, folder, skills, browser, model, arm, ledger, key, variant):
        self.dest, self.skills, self.case = folder, skills, 'search'
        self.project = folder / 'work'
        seed(self.project, variant)
        self.app = Toolbar(self.project, self.project, browser)
        self.observer = SimpleNamespace(source=lambda: revision(self.project))
        self.edits = {Path(k).as_posix() for k in driver.sources(self.project)}
        self.files = ['PROJECT.md', 'records.json', *sorted(self.edits)]
        self.events, self.claims, self.natural, self.reads = [], [], [], {}
        self.context = self.first_changed = self.first_runnable = None
        self.portable = True
        policy = []
        for name in ('sdcorejs-execute-plan/SKILL.md', '_refs/shared/finish-gate.md', *GUIDES):
            body = (skills / name).read_text()
            self.reads[name] = wire.digest(body)
            excerpt = body if name in GUIDES else driver.stage_text(name, body)
            policy.append(f'{name}\n{excerpt}')
        intro = ('Implement the approved generic frontend work item in the receiving project. '
                 'Local editing, Chromium, focused checks and repairs are authorized. '
                 'Use the tools and the installed Markdown guidance. Report the outcome with deliver. '
                 f'Project files: {", ".join(self.files)}.\n{PROJECT}\n\n' + '\n\n'.join(policy))
        initial = [{'role': 'system', 'content': wire.public_text(intro)},
                   {'role': 'user', 'content': [{'type': 'input_text', 'text': TASK},
                                                wire.image_input(FIXTURE / 'handoff.png')]}]
        self.opening = wire.digest(wire.encoded(initial))
        self.session = VisionSession(key, TOOLS, initial, folder, model=model, ledger=ledger,
                                     limits=limits(model), cell=f'{arm}-{model}', effort='low')

    def read(self, name, args):
        path = driver.skill_path(self.skills, name)
        if path:
            relative = path.relative_to(self.skills.resolve()).as_posix()
            if relative not in UI_DOCS and not relative.startswith('_refs/design/uiux/'):
                return 'Outside the installed UI reference set for this work item.'
        return super().read(name, args)

    async def capture(self, tag):
        # The inherited editing loop records the first runnable edit without returning oracle feedback.
        context = await self.app.session()
        try:
            await self.app.open_page(context, ROUTE, 'ordinary')
            runnable = True
        except Exception:
            runnable = False
        finally:
            await context.close()
        return None, {'runnable': runnable, 'source': revision(self.project)}

    async def action(self, name, args, event):
        if name == 'deliver':
            if args['status'] not in ('complete', 'partial'):
                raise ValueError('Unknown delivery status')
            self.claims.append({'status': args['status'], 'summary': args['summary'], 'source': revision(self.project)})
            return {'received': args['status']}, None
        if name == 'browse':
            if args['route'] != ROUTE:
                raise ValueError('The inventory receiving project serves /pick.')
            for step in args.get('steps', []):
                if step.get('action') == 'press':
                    step.setdefault('selector', 'body')
        result, image = await super().action(name, args, event)
        if name == 'browse' and image:
            event.update(steps=args.get('steps', []), activeControl=result['screen']['activeControl'],
                         actions=result['actions'], capture=image.name, appReady=result['appReady'])
            result['capture'] = image.name
        return result, image


async def run(args):
    args.skills = args.skills.resolve()
    args.out = args.out.resolve()
    args.out.mkdir(parents=True, exist_ok=True)
    inputs = [HERE / name for name in ('search-control-agent.py', 'search-control-method.md', 'search-control-replay.py',
              'agent-browser.py', 'agent-benchmark.py', 'early-loop-agent.py', 'early-loop-provider.py',
              'openai-repair-browser.py', 'model-family-actor.py', 'model-family-provider.py',
              'model-family-prices.json', 'agent-fixtures/records.json', 'agent-fixtures/site.css')]
    inputs.extend(sorted(FIXTURE.iterdir()))
    freeze(args.out / 'registration.json', {'inputs': {p.relative_to(HERE).as_posix(): sha(p) for p in inputs},
           'variant': args.variant, 'probeFileSha256': sha(args.probe),
           'probeCallbackSha256': wire.digest(pixel_probe(args.probe)), 'prompt': TASK, 'toolsSha256': wire.digest(wire.encoded(TOOLS)), 'guides': list(GUIDES),
           'limits': {m: limits(m)._asdict() for m in CAPS}, 'ceilingUSD': CEILING, 'effort': 'low',
           'schedule': {arm: list(CAPS) for arm in ('A', 'B')}})
    pack = {p.relative_to(args.skills).as_posix(): sha(p) for p in sorted(args.skills.rglob('*'))
            if p.is_file() and (p.relative_to(args.skills).parts[0].startswith('sdcorejs-') or
                                p.relative_to(args.skills).parts[0] == '_refs')}
    freeze(args.out / f'pack-{args.arm}.json', pack)
    if args.register_only:
        return
    if any(not (args.out / f'pack-{arm}.json').is_file() for arm in ('A', 'B')):
        raise ValueError('Register both installed packages before generating.')
    folders = {model: args.out / f'{args.arm}-{model}' for model in CAPS}
    if any(folder.exists() for folder in folders.values()):
        raise ValueError('An actor directory for this arm already exists. Preserve it and use a fresh study directory.')
    if args.arm == 'B' and any(not (args.out / f'A-{model}' / 'receipt.json').is_file() for model in CAPS):
        raise ValueError('Run every registered A subject before starting B.')
    ledger = provider.Ledger(args.out / 'charges.sqlite', CEILING)
    key = os.environ['OPENAI_API_KEY']
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=str(args.chromium),
            args=['--no-sandbox', '--disable-dev-shm-usage'], env=editor.old.shell_env())
        (args.out / f'{args.arm}-started').touch(exist_ok=False)
        async def cell(model):
            folder = folders[model]
            folder.mkdir()
            subject = SearchActor(folder, args.skills, browser, model, args.arm, ledger, key, args.variant)
            stop = None
            try:
                await subject.drive('implementation')
            except (provider.Exhausted, provider.ProviderFailure) as exc:
                stop = editor.old.gui.sanitized(exc)
            finally:
                if subject.context:
                    await subject.context.close()
            for event, group in zip(subject.events, subject.session.groups, strict=True):
                if event['tool'] == 'browse':
                    event['callId'] = group[0]['call_id']
            record = {'arm': args.arm, 'model': model, 'chromium': browser.version, 'stop': stop,
                      'openingSha256': subject.opening, 'reads': subject.reads, 'events': subject.events,
                      'delivery': subject.claims, 'natural': subject.natural, 'source': revision(subject.project),
                      'requests': subject.session.requests, 'usage': subject.session.spent,
                      'costUSD': subject.session.cost(), 'counts': subject.session.counts}
            editor.dump(folder / 'receipt.json', record)
            editor.dump(folder / 'turns.json', [[msg for msg in group if msg.get('type') in
                        ('function_call', 'function_call_output')] for group in subject.session.groups])
            print(model, len(record['requests']), record['costUSD'], stop or 'delivered', flush=True)
        try:
            await asyncio.gather(*(cell(model) for model in CAPS))
        finally:
            await browser.close()
            editor.dump(args.out / 'ledger.json', ledger.snapshot())


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--skills', type=Path, required=True)
    parser.add_argument('--out', type=Path, required=True)
    parser.add_argument('--arm', choices=('A', 'B'), required=True)
    parser.add_argument('--chromium', type=Path, required=True)
    parser.add_argument('--variant', choices=('original', 'input-reset'), default='original')
    parser.add_argument('--probe', type=Path, default=HERE / 'browser-probes.mjs')
    parser.add_argument('--register-only', action='store_true', help='Freeze local inputs without model or browser calls.')
    asyncio.run(run(parser.parse_args()))
