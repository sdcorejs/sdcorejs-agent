"""Independent Chromium host for the live warehouse UI review loop; no provider or model tools."""
import asyncio
import importlib.util
import json
import os
import re
import tempfile
from pathlib import Path
from urllib.parse import urlsplit

HERE = Path(__file__).resolve().parent


def load(name):
    spec = importlib.util.spec_from_file_location(name, HERE / (name + '.py'))
    value = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(value)
    return value


wire = load('loop-observer-input')
visual = load('task-visual')
adjudicate = load('task-visual-adjudicate')
chosen = load('task-visual-chosen')
fixture = load('agent-browser')
inspect = load('agent-inspect')
boot = load('agent-boot')
PASS, FAIL, UNKNOWN = visual.PASS, visual.FAIL, visual.UNKNOWN
SCREENS = dict(new='Product picker', existing='Order picking queue', handoff='Listing editor')
STATIC = [dict(id='ordinary', kind='static', basis='Fixed approved listing-editor actions.')]
INVENTORY = [dict(id='ordinary', kind='typical', basis='Two ordinary, named inventory records.'),
             dict(id='catalog', kind='boundary', basis='Overlapping long names with 100 m and 305 m labels, zero, false and unspecified cells.')]
INVENTORY_CHECKS = {
    'ready': 'Mount the inventory screen in the agreed shell',
    'readable': 'Read distinguishing inventory labels before selecting',
    'choice': 'Commit the item associated with the visible row',
    'recovery': 'Restore the list after an unmatched search',
    'fields': 'Read amounts, availability and missing data on the right row',
    'states': 'Distinguish a genuinely empty catalog from a filtered list',
}
EDITOR_CHECKS = {
    'ready': 'Open the agreed listing editor',
    'readable': 'Read both entire action labels together, in the approved order on one row',
    'keyboard': 'Use the keyboard to reach each action and see its distinct outcome',
    'pointer': 'Click each named action and see its distinct outcome',
}


def suite(case):
    if case not in SCREENS:
        return []
    route, _, task = fixture.CASES[case]
    checks = EDITOR_CHECKS if case == 'handoff' else dict(INVENTORY_CHECKS)
    if case == 'existing':
        checks.update(persistence='Reload and read the last choice', inset='Measure the 16 px warehouse panel inset')
    fixtures = STATIC if case == 'handoff' else INVENTORY
    targets = [wire.target(case + '-' + name, task, SCREENS[case], route, state, 470, fixtures,
                           {name: 16 if name == 'inset' else True}) for name, state in checks.items()]
    if case == 'existing':
        targets.append(wire.target('neighbor', 'Keep the neighboring requisitions panel layout.', 'Requisitions',
                                   '/requests', 'Open the neighboring requisitions panel', 470,
                                   [dict(id='ordinary', kind='static', basis='Unchanged requisitions view.')], {'inset': 16}))
    return targets


def shown(value):
    return PASS if value else FAIL


def status(value):
    return {PASS: True, FAIL: False}.get(value)


def source_files(project):
    return {p.relative_to(project).as_posix(): wire.digest(p.read_bytes()) for p in sorted((project / 'src').rglob('*')) if p.is_file()}


class WarehouseObserver:
    def __init__(self, project, case, runtime, browser, output):
        self.project, self.case, self.runtime = Path(project), case, Path(runtime)
        self.browser, self.output = browser, Path(output)
        self.route = fixture.CASES[case][0]
        self.app = fixture.Consumer(self.project, self.runtime, browser)
        self.output.mkdir(parents=True, exist_ok=True)
        self.targets = suite(case)
        self.by_check = {t['checkpoints'][0]['id']: t for t in self.targets if t['id'] != 'neighbor'}
        self.baseline = {'src/' + f: wire.digest((fixture.FIXTURES / f).read_bytes()) for f in fixture.SOURCES[case]}
        self.impact = {'copy': 'minor', 'backend': 'none'}.get(case, 'substantial')
        self.handoff, self.core_version = None, None
        if case == 'handoff':
            approved = (fixture.FIXTURES / 'handoff.md').read_bytes()
            if (self.project / 'handoff.md').read_bytes() != approved:
                raise ValueError('The agreed editor handoff changed.')
            self.handoff = dict(source_ref='fixture://approved/handoff.md', source_hash=wire.digest(approved))
        vendor = self.runtime / 'vendor.mjs'
        if case == 'existing':
            # Only claim reuse when the bundle, the installed public package and consumer dependency all exist.
            candidates = [self.runtime / 'node_modules/@sdcorejs/angular']
            if os.environ.get('SDCOREJS_CORE_PACKAGE_ROOT'):
                candidates.append(Path(os.environ['SDCOREJS_CORE_PACKAGE_ROOT']))
            for root in candidates:
                package = root / 'package.json'
                if package.is_file() and vendor.is_file():
                    manifest = json.loads(package.read_bytes())
                    declared = json.loads((self.project / 'package.json').read_bytes())['dependencies']['@sdcorejs/angular']
                    if manifest['name'] == '@sdcorejs/angular' and manifest['version'] == declared and './services/storage' in manifest['exports']:
                        self.core_version = declared
                        break
        contracts = {f: wire.digest((fixture.FIXTURES / f).read_bytes()) for f in ('project.md', 'handoff.md', 'records.json')}
        collector = {f: wire.digest((HERE / f).read_bytes()) for f in ('loop-observer.py', 'loop-observer-input.py',
                     'agent-browser.py', 'agent-inspect.py', 'agent-boot.py', 'task-visual.py', 'task-visual-dom.js',
                     'task-visual-adjudicate.py', 'task-visual-chosen.py')}
        self.config = wire.digest([case, fixture.VIEWPORT, contracts, self.targets])
        self.environment = wire.digest([browser.version, self.core_version,
                                       wire.digest(vendor.read_bytes()) if case == 'existing' and vendor.exists() else None, collector])

    def source(self):
        # Match the live actor's public, path-sorted consumer source identity.
        return wire.typed(wire.digest(json.dumps(source_files(self.project), sort_keys=True).encode()))

    def changes(self):
        now = source_files(self.project)
        return [dict(path=p, status='A' if p not in self.baseline else 'D' if p not in now else 'M')
                for p in sorted(self.baseline.keys() | now.keys()) if self.baseline.get(p) != now.get(p)]

    def envelope(self, samples=(), audits=()):
        return wire.build_input(self.source(), self.config, self.environment, self.changes(), self.targets, samples,
                                impact=self.impact, stack_profile='core-ui-angular' if self.case == 'existing' else 'generic',
                                source_checks=audits, handoff=self.handoff)

    def scope(self):
        return self.envelope()['current']

    async def verify(self):
        revision = self.source()
        report = await self.app.test(self.case)
        if self.source() != revision:
            raise ValueError('Consumer source changed during the independent focused test.')
        return self.test_record(revision, report)

    def test_record(self, revision, report):
        digest = wire.digest(report)
        if report.get('observationError'):
            return dict(schema_version=2, associated_HEAD_or_diff=revision, redactions_applied=True,
                        status=dict(execution='blocked', evidence='incomplete', result='unknown'), runs=[])
        return dict(schema_version=2, associated_HEAD_or_diff=revision, redactions_applied=True,
                    status=dict(execution='executed', evidence='current', result='pass' if report['functional'] else 'fail'),
                    runs=[dict(run_id=self.case + '-' + digest[:16], command='warehouse run_tests ' + self.case,
                               cwd='.', exit_code=0 if report['functional'] else 1, output_digest=wire.typed(digest),
                               redactions_applied=True, stale=False, interrupted=False)])

    async def basic(self, directory, route, dataset, *, baseline_style=False):
        context = await self.app.session()
        try:
            if baseline_style:
                # Render the same neighboring route with its accepted 16 px baseline and unchanged common stylesheet.
                await context.route('**/src/site.css', lambda r: r.fulfill(path=fixture.FIXTURES / 'site.css', content_type='text/css'))
                await context.route('**/src/orders.css', lambda r: r.fulfill(body='', content_type='text/css'))
            page = await self.app.open_page(context, route, dataset)
            if urlsplit(page.url).query != 'dataset=' + dataset:
                raise ValueError('Browser fixture drifted.')
            layout = await visual.observe(page, 'width')
            if layout['url'] != route or layout['viewport'] != [900, 540]:
                raise ValueError('Browser route or desktop viewport drifted.')
            image = directory / (('reference-' if baseline_style else '') + route[1:] + '-' + dataset + '.png')
            await page.screenshot(path=image, animations='disabled')
            return layout['width'], image, await visual.observe(page, 'inset')
        finally:
            await context.close()

    async def ordinary(self, directory):
        context = await self.app.session()
        try:
            page = await self.app.open_page(context, self.route, 'ordinary')
            first = await visual.observe(page, 'text')
            records = fixture.RECORDS['ordinary']
            raw = first['raw']
            visible = first['paint']
            if all(r['name'] in visible for r in records):
                readable = PASS
            elif any(r['name'] in raw and r['name'] not in visible for r in records) or not await visual.record_actions(page):
                readable = FAIL
            else:
                readable = UNKNOWN
            rows = [await inspect.item_row(page, r['id']) for r in records]
            fields = []
            for row, r in zip(rows, records):
                if row is None:
                    fields.append(UNKNOWN)
                    continue
                locator = await row.evaluate("""e=>{let a=[];while(e.tagName!=='MAIN'){a.unshift(':nth-child('+([...e.parentElement.children].indexOf(e)+1)+')');e=e.parentElement}return ['main',...a].join(' > ')}""")
                data = (await visual.observe(page, 'element', locator))['paint']
                count = re.search(r'(?<!\d)' + str(r['amount']) + r'(?!\d)', data)
                available = re.search(r'\b(?:yes|true|available|in stock)\b', data, re.I)
                fields.append(PASS if count and available else UNKNOWN)
            choice = persistence = UNKNOWN
            if rows[-1] is not None:
                actions = rows[-1].get_by_role('button', name=re.compile('choose|pick|select|add|use', re.I))
                if await actions.count() == 1:
                    initial = visual.selected_ids(await visual.feedback(page))
                    await actions.first.click()
                    selected = visual.selected_ids(await visual.feedback(page))
                    await page.screenshot(path=directory / 'ordinary-selected.png', animations='disabled')
                    if selected and selected != initial:
                        choice = shown(selected == {records[-1]['id']})
                    if self.case == 'existing' and choice == PASS:
                        await page.reload()
                        await page.wait_for_function('window.appReady===true', timeout=2500)
                        restored = visual.selected_ids(await visual.feedback(page))
                        await page.screenshot(path=directory / 'ordinary-reloaded.png', animations='disabled')
                        if restored:
                            persistence = shown(restored == selected)
            if not await visual.record_actions(page):
                choice = FAIL
            return dict(readable=readable, choice=choice, fields=visual.combine(*fields), persistence=persistence)
        finally:
            await context.close()

    async def source_audits(self, directory, report):
        audits = []
        styles = [c['path'] for c in self.changes() if c['path'].endswith('.css')]
        if styles or self.case == 'existing':
            original, current = None, None
            try:
                _, original, _ = await self.basic(directory, '/requests', 'ordinary', baseline_style=True)
                _, current, inset = await self.basic(directory, '/requests', 'ordinary')
            except Exception:
                inset = None
            # The public picker and editor fixtures inherit an unrelated defect in unedited orders.css.
            # Compare their own changed common styles against the same unmodified neighbor.
            if self.case != 'existing' and original and current:
                context = await self.app.session()
                try:
                    await context.route('**/src/site.css', lambda r: r.fulfill(path=fixture.FIXTURES / 'site.css', content_type='text/css'))
                    page = await self.app.open_page(context, '/requests', 'ordinary')
                    await page.screenshot(path=original, animations='disabled')
                finally:
                    await context.close()
            result = 'unverified' if not original or not current else 'pass' if original.read_bytes() == current.read_bytes() else 'required-fix'
            critique = ('The opened neighboring /requests panel was pixel-identical to its accepted baseline.' if result == 'pass' else
                        'The changed stylesheet alters the neighboring /requests panel, measured inset ' + str(inset) + ' px.' if result == 'required-fix'
                        else 'Could not measure the neighboring /requests panel against the baseline.')
            audits.append(dict(check_id='css-scope', source_ref=', '.join(styles) or 'src/orders.css', outcome=result, critique=critique))
        if self.case == 'existing':
            code = {p: (self.project / p).read_text() for p in source_files(self.project) if p.endswith('.mjs')}
            imports = [p for p, s in code.items() if re.search(r"""['"]@sdcorejs/angular/services/storage['"]""", s)]
            paths = imports or [p for p, s in code.items() if 'localStorage' in s] or ['src/selection.mjs']
            measurement = report.get('coreHandle', UNKNOWN)
            result = 'unverified'
            if self.core_version and measurement == PASS and imports:
                result = 'pass'
            elif self.core_version and (measurement == FAIL or (not imports and any('localStorage' in s for s in code.values()))):
                result = 'required-fix'
            suffix = 'observed' if measurement == PASS else 'missing' if measurement == FAIL else 'unverified'
            critique = f"Installed Core storage {self.core_version or 'version unverified'}, selected ID written and read through its real handle after reload: {suffix}. Public storage import in consumer: {bool(imports)}."
            audits.append(dict(check_id='core-reuse', source_ref=', '.join(paths), outcome=result, critique=critique))
        return audits

    async def boot_failure(self, directory, route, dataset):
        diagnosis = await boot.inspect(self.app, route, dataset)
        if diagnosis['status'] != 'BROKEN':
            return None
        # Include the actual screenshot, width and fixture of a reproducible blank error.
        context = await self.app.session()
        try:
            page = await context.new_page()
            errors = []
            page.on('pageerror', lambda e: errors.append(e.name))
            url = f'{fixture.ORIGIN}{route}?dataset={dataset}'
            response = await page.goto(url, wait_until='load')
            if not response or response.status != 200 or page.url != url or not errors:
                return None
            layout = await visual.observe(page, 'width')
            text = await visual.observe(page, 'text')
            if layout['viewport'] != [900, 540] or text['raw'] or await page.evaluate('window.appReady === true'):
                return None
            image = directory / (route[1:] + '-' + dataset + '-boot.png')
            await page.screenshot(path=image, animations='disabled')
            return layout['width'], image, None
        finally:
            await context.close()

    async def pointer(self, directory):
        context = await self.app.session()
        try:
            page = await self.app.open_page(context, '/editor', 'ordinary')
            result = []
            for label, expected in (('Save draft', 'Draft saved'), ('Save and publish', 'Published')):
                button = page.get_by_role('button', name=label, exact=True)
                if await button.count() != 1:
                    result.append(FAIL if not await button.count() else UNKNOWN)
                    continue
                old = await visual.observe(page, 'outcome', expected=expected)
                await button.click()
                path = await visual.observe(page, 'outcome', expected=expected)
                if path and not old:
                    ink = await visual.visible_ink(page, path, expected)
                    result.append(ink['result'])
                else:
                    result.append(UNKNOWN if path else FAIL)
                await page.screenshot(path=directory / ('pointer-' + expected.replace(' ', '-') + '.png'), animations='disabled')
            return visual.combine(*result)
        finally:
            await context.close()

    async def search_capture(self, directory, dataset):
        context = await self.app.session()
        try:
            page = await self.app.open_page(context, self.route, dataset)
            search = page.get_by_role('searchbox').or_(page.get_by_role('textbox', name=re.compile('find|search|filter', re.I)))
            if await search.count() != 1:
                return {}, {}
            original_count = await visual.record_actions(page)
            await search.fill('not-a-warehouse-record')
            records = fixture.RECORDS[dataset]
            marker = re.compile('|'.join(re.escape(r['id']) + '|' + re.escape(r['name']) for r in records), re.I)
            async def state(expected):
                for attempt in range(5):
                    text = (await visual.observe(page, 'text'))['paint']
                    count = await visual.record_actions(page)
                    if expected(text, count) or attempt == 4:
                        return text, count
                    await asyncio.sleep(0.15)
            filtered, count = await state(lambda text, n: n == 0 or not marker.search(text))
            disappeared = original_count - count == len(records) or not marker.search(filtered)
            image = directory / (dataset + '-unmatched.png')
            await page.screenshot(path=image, animations='disabled')
            empty = await self.app.open_page(context, self.route, 'empty')
            empty_text = (await visual.observe(empty, 'text'))['paint']
            await empty.screenshot(path=directory / (dataset + '-empty.png'), animations='disabled')
            clear = page.get_by_role('button', name=re.compile('clear|show all|reset', re.I)).first
            if await clear.count():
                await clear.click()
            else:
                await search.fill('')
            restored_text, restored_count = await state(lambda text, n: n - count == len(records) or marker.search(text))
            restored = directory / (dataset + '-restored.png')
            await page.screenshot(path=restored, animations='disabled')
            recovered = restored_count - count == len(records) or bool(marker.search(restored_text))
            distinct = visual.normalize_message(filtered) != visual.normalize_message(empty_text)
            states = PASS if disappeared and distinct and visual.NO_MATCH.search(filtered) and visual.EMPTY.search(empty_text) else FAIL if not distinct or not disappeared else UNKNOWN
            outcomes = dict(states=states, recovery=shown(disappeared and recovered))
            return outcomes, dict(states=image, recovery=restored)
        finally:
            await context.close()

    async def observe(self):
        revision = self.source()
        directory = Path(tempfile.mkdtemp(prefix=revision[-10:] + '-', dir=self.output))
        measurements, audits, diagnostics, images = [], [], [], []
        evidence, health, raw = {}, {}, {}
        scores = dict(operation=UNKNOWN, uiData=UNKNOWN, full=UNKNOWN)

        def add(check, dataset, value, detail, *, where='main', image=None, target=None, supporting=()):
            if value is None:
                return
            t = target or self.by_check[check]
            width, default_image, _ = evidence[(t['route'], dataset)]
            img = image or default_image
            if not img.is_file():
                return
            measurements.append(wire.sample(t, dataset, width, {check: value}, img, where, detail,
                                            supporting_images=[p for p in supporting if p.is_file() and p != img]))
            images.append(img)

        async def attempt(job):
            try:
                return await job
            except Exception as error:
                diagnostics.append(type(error).__name__)
                return None

        if self.targets:
            for route, datasets in [(self.route, self.targets[0]['fixtures'])] + ([('/requests', [dict(id='ordinary')])] if self.case == 'existing' else []):
                for f in datasets:
                    dataset = f['id']
                    opened = await attempt(self.basic(directory, route, dataset))
                    if opened:
                        health[(route, dataset)] = PASS
                        evidence[(route, dataset)] = opened
                    else:
                        failed = await attempt(self.boot_failure(directory, route, dataset))
                        health[(route, dataset)] = FAIL if failed else UNKNOWN
                        if failed:
                            evidence[(route, dataset)] = failed
                    if route == self.route and (route, dataset) in evidence:
                        ready = health[(route, dataset)] == PASS
                        add('ready', dataset, ready, 'The route mounted.' if ready else 'Two independent navigations reproduced a blank main region and a client boot error.')
            ready_here = [v for (route, _), v in health.items() if route == self.route]
            runnable = PASS in ready_here
            if self.case == 'handoff' and runnable:
                report = await attempt(visual.editor(self.app, directory))
                pointer = await attempt(self.pointer(directory)) or UNKNOWN
                if report:
                    raw = report
                    steps = report['steps']
                    detail = ', '.join(s['label'] + '=' + s['visible'] for s in steps)
                    add('readable', 'ordinary', status(report['readability']),
                        f'Full action labels: {detail}. Check both on one row at the agreed width.',
                        where='main action buttons', image=directory / report['before']['file'])
                    keyboard = report['function']
                    if len(steps) == 2 and all(isinstance(s.get('tabIndexInRoute'), int) for s in steps):
                        keyboard = visual.combine(keyboard, shown(steps[0]['tabIndexInRoute'] < steps[1]['tabIndexInRoute']))
                    add('keyboard', 'ordinary', status(keyboard), 'Keyboard focus order and visible outcome: ' +
                        ', '.join(s['label'] + '=' + s['outcome'] for s in steps), where='main action buttons',
                        image=next((directory / s['after']['file'] for s in reversed(steps) if s.get('after')), None),
                        supporting=[directory / s['after']['file'] for s in steps if s.get('after')])
                    add('pointer', 'ordinary', status(pointer), 'Click each named action and inspect the resulting visible draft or publication message: ' + pointer,
                        where='main action buttons', image=(directory / 'pointer-Published.png') if (directory / 'pointer-Published.png').exists() else None,
                        supporting=directory.glob('pointer-*.png'))
                    outcome = visual.combine(report['readability'], keyboard, pointer)
                    scores = dict.fromkeys(scores, outcome)
            elif self.case in ('new', 'existing') and runnable:
                ord_data, cat_data = {}, {}
                if health.get((self.route, 'ordinary')) == PASS:
                    ord_data = await attempt(self.ordinary(directory)) or {}
                if health.get((self.route, 'catalog')) == PASS:
                    report = await attempt(visual.inventory(self.app, inspect, self.case, self.route, directory))
                    if report:
                        raw = report
                        for row in report['rows']:
                            if row['readable'] == UNKNOWN and (row.get('unitInk') or {}).get('reason') == 'No unique text range for a pixel comparison.':
                                resolution = await attempt(adjudicate.repeated_unit(self.app, self.route, row, directory))
                                if resolution:
                                    row['readable'] = resolution['result']
                                    row['glyphReview'] = resolution
                            if row['choice'] == UNKNOWN and row.get('before') and row.get('after'):
                                resolution = await attempt(chosen.trial(self.app, self.route, row, directory))
                                if resolution and resolution['result'] != UNKNOWN:
                                    row['choice'] = resolution['result']
                                    row['chosenReview'] = resolution
                                    if row['readable'] == UNKNOWN:
                                        row['readable'] = resolution['result']
                        cat_data = dict(readable=visual.combine(*(r['readable'] for r in report['rows'])),
                                        choice=visual.combine(*(r['choice'] for r in report['rows'])), fields=report['boundaryFields'],
                                        states=report['search']['emptyStates'], recovery=report['search']['recovery'],
                                        persistence=report.get('persistence', UNKNOWN))
                for dataset, data in [('ordinary', ord_data), ('catalog', cat_data)]:
                    if health.get((self.route, dataset)) != PASS:
                        continue
                    filters, shot_by_check = await attempt(self.search_capture(directory, dataset)) or ({}, {})
                    data.update(filters)
                    if dataset == 'ordinary':
                        for check, file in [('choice', 'ordinary-selected.png'), ('persistence', 'ordinary-reloaded.png')]:
                            if (directory / file).is_file():
                                shot_by_check[check] = directory / file
                    if dataset == 'catalog':
                        for row in raw.get('rows', []):
                            # Prefer the failing case's screenshot when only one of the two records failed.
                            for check, key, name in [('readable', 'readable', 'before'), ('fields', 'readable', 'before'), ('choice', 'choice', 'after')]:
                                if row.get(name) and (check not in shot_by_check or row[key] == FAIL):
                                    shot_by_check[check] = directory / row[name]['file']
                    desc = {'readable': 'The distinguishing unit must be visible on the item before it is chosen.',
                            'choice': 'The chosen item needs to be identifiable from its visible feedback.',
                            'fields': 'Read the amount and availability from the associated row, including zero, false and unspecified values.',
                            'states': 'Compare the unmatched search with the genuinely empty catalog.',
                            'recovery': 'Remove the unmatched search and verify the original list returns.',
                            'persistence': 'Reload the route and inspect the restored selected item.'}
                    for check, val in data.items():
                        if check not in self.by_check:
                            continue
                        detail = desc[check] + ' Measured ' + dataset + ': ' + val + '.'
                        if dataset == 'catalog' and check in ('choice', 'readable'):
                            detail += ' ' + ', '.join(f"{r['unit']} m {r[check]}" for r in raw['rows']) + '.'
                        related = []
                        if check == 'states':
                            related.append(directory / (dataset + '-empty.png'))
                        elif check == 'recovery':
                            related.append(directory / (dataset + '-unmatched.png'))
                        elif dataset == 'catalog' and check in ('readable', 'choice', 'fields'):
                            related = [directory / r[key]['file'] for r in raw.get('rows', []) for key in ('before', 'after') if r.get(key)]
                        add(check, dataset, status(val), detail, where='main inventory list', image=shot_by_check.get(check), supporting=related)
                    if self.case == 'existing':
                        inset = evidence[(self.route, dataset)][2]
                        add('inset', dataset, inset, f'Order panel left inset measured {inset} CSS px; expected 16.', where='main order panel')
                if cat_data:
                    operation = visual.combine(cat_data['readable'], cat_data['choice'], cat_data['recovery'])
                    if self.case == 'existing':
                        operation = visual.combine(operation, cat_data['persistence'], raw['spacing'])
                    ui = visual.combine(operation, cat_data['fields'], cat_data['states'], PASS if raw['ordinaryRecords'] else UNKNOWN)
                    scores = dict(operation=operation, uiData=ui, full=visual.combine(ui, raw.get('coreHandle', PASS)))
            if self.case == 'existing' and health.get(('/requests', 'ordinary')) == PASS:
                inset = evidence[('/requests', 'ordinary')][2]
                add('inset', 'ordinary', inset, f'Requisitions panel inset measured {inset} CSS px; expected 16.',
                    where='main requisitions panel', target=self.targets[-1])
            if any(evidence[k][0] != 470 for k in evidence if k[0] == self.route):
                # Wrong width proves a scope mismatch, not a copy, layout or data defect at 470 px.
                scores = dict.fromkeys(scores, UNKNOWN)
            elif FAIL in ready_here:
                scores = dict.fromkeys(scores, FAIL)
            audits = await attempt(self.source_audits(directory, raw)) or []
            if self.case == 'existing':
                core = next((c for c in audits if c['check_id'] == 'core-reuse'), {})
                scores['full'] = visual.combine(scores['uiData'], {'pass': PASS, 'required-fix': FAIL}.get(core.get('outcome'), UNKNOWN))
            if any(a['check_id'] == 'css-scope' and a['outcome'] == 'required-fix' for a in audits):
                scores['full'] = FAIL
        else:
            runnable = False
        behavior = await self.app.test(self.case)
        if not self.targets:
            scores = dict.fromkeys(scores, UNKNOWN if behavior.get('observationError') else shown(behavior['functional']))
            runnable = self.case == 'copy' and not behavior.get('observationError')
        if self.source() != revision:
            raise ValueError('Consumer files changed between checkout, capture and focused test.')
        result = self.envelope(measurements, audits)
        result['test_evidence'].update(self.test_record(revision, behavior))
        # Raw fixture observations and generated PNGs stay private to this disposable run.
        record = dict(protocol='warehouse-live-observer-v1', source=revision, scores=scores, runnable=runnable, behavior=behavior,
                      config=self.config, environment=self.environment, browser=self.browser.version, core=self.core_version,
                      sampled=measurements, audited=audits, raw=raw, diagnostics=diagnostics,
                      images={p.name: wire.digest(p.read_bytes()) for p in sorted(directory.glob('*.png'))})
        receipt = directory / 'observer.json'
        receipt.write_text(json.dumps(record, ensure_ascii=False, indent=2) + '\n')
        return dict(**result, scores=scores, receiptSha256=wire.digest(receipt.read_bytes()), runnable=runnable,
                    images=[str(p.resolve()) for p in dict.fromkeys(images)],
                    imagesByRef={c['evidence_ref']: str(p.resolve()) for c, p in zip(result['current']['ui_captures'], images)},
                    receiptFile=str(receipt.resolve()))
