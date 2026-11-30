"""Public held-out appointment task, editable component and independent real-browser checks."""
import hashlib
import importlib.util
import json
import re
import shutil
import tempfile
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

HERE = Path(__file__).resolve().parent
FILES = HERE / 'early-loop-heldout-files'
SPEC = json.loads((FILES / 'protocol.json').read_text())
TASK, ROUTE, EXECUTOR = (SPEC[name] for name in ('task', 'route', 'executor'))
DAYS = json.loads((FILES / 'visits.json').read_text())
PAINT = (HERE / 'early-loop-heldout-view.js').read_text()
WIDTH, HEIGHT = SPEC['viewport']
ORIGIN = 'https://clinic.test'
FUNCTIONAL = ('choice', 'confirmation', 'selected-visit', 'neighbors', 'updated-board')
EMPTY = ('empty-explained',)


def digest(value):
    return hashlib.sha256(value if isinstance(value, bytes) else value.encode()).hexdigest()


def setup(project):
    root = Path(project)
    (root / 'src').mkdir(parents=True, exist_ok=True)
    for name in ('PROJECT.md', 'visits.json'):
        shutil.copyfile(FILES / name, root / name)
    shutil.copyfile(FILES / 'booking.mjs', root / 'src/booking.mjs')


def revision(project):
    files = {f.relative_to(project).as_posix(): digest(f.read_bytes()) for f in (project / 'src').rglob('*') if f.is_file()}
    return 'sha256:v1:' + digest(json.dumps(files, sort_keys=True))


def shell(rows):
    page = """<!doctype html><html lang="en"><meta charset="utf-8"><title>Day appointments</title>
<style>*{box-sizing:border-box}body{margin:0;font-family:system-ui,sans-serif;color:#222;display:flex;background:#f1f3f6}aside{width:210px;padding:24px;flex:none;background:#263a48;color:white;min-height:100vh}main{width:512px;flex:none;background:white;padding:16px}h1{margin:0 0 12px}article{padding:12px 0;border-top:1px solid #bcc4ca}h2{font-size:18px;margin:6px 0}button,select,input{font:inherit}button{padding:4px 10px}p{margin:6px 0}</style>
<aside aria-label="Clinic workspace">Clinic planner</aside><main><h1>Day appointments</h1><section id="board"></section></main>
<script type="module">
import {renderBooking, renderEmpty} from '/src/booking.mjs';
const rows = RECORDS, board = document.querySelector('#board');
function render() {
  board.replaceChildren();
  if (!rows.length) renderEmpty(board);
  for (const visit of rows) {
    const card = document.createElement('article');
    card.dataset.visit = visit.id;
    board.append(card);
    renderBooking(card, structuredClone(visit), function move(time) {
      if (!visit.free.includes(time)) return false;
      const previous = visit.booked;
      visit.free = visit.free.map(value => value === time ? previous : value);
      visit.booked = time;
      window.reportClinicMove(visit.id, previous, time, rows.map(v => [v.id, v.booked]));
      render();
      return true;
    });
  }
}
render();
window.clinicReady = true;
</script></html>"""
    return page.replace('RECORDS', json.dumps(rows).replace('<', '\\u003c'))


class Consumer:
    def __init__(self, project, runtime, browser):
        self.root = Path(project)
        self.browser = browser
        self.events = {}

    async def session(self):
        context = await self.browser.new_context(viewport={'width': WIDTH, 'height': HEIGHT}, service_workers='block', accept_downloads=False)

        def committed(source, ident, previous, current, bookings):
            self.events.setdefault(source['page'], []).append({'id': ident, 'from': previous, 'to': current, 'bookings': bookings})
        await context.expose_binding('reportClinicMove', committed)
        async def serve(route):
            url = urlsplit(route.request.url)
            if (url.scheme, url.netloc) != ('https', 'clinic.test'):
                return await route.abort()
            if url.path == ROUTE:
                day = parse_qs(url.query).get('day', ['ordinary'])[0]
                if day not in DAYS:
                    return await route.fulfill(status=404)
                return await route.fulfill(content_type='text/html', body=shell(DAYS[day]))
            if url.path == '/src/booking.mjs':
                return await route.fulfill(content_type='text/javascript', body=(self.root / 'src/booking.mjs').read_bytes())
            return await route.fulfill(status=404)
        await context.route('**/*', serve)
        return context

    async def open(self, context, dataset):
        page = await context.new_page()
        page.set_default_timeout(600)
        errors = []
        page.on('pageerror', lambda error: errors.append(type(error).__name__))
        await page.goto(f'{ORIGIN}{ROUTE}?day={dataset}', wait_until='load')
        ready = await page.evaluate('() => window.clinicReady === true')
        return page, ready, errors

    async def browse(self, context, route, dataset, steps, screenshot):
        if route != ROUTE or dataset not in DAYS:
            raise ValueError('Choose the clinic board and one of its public fixture days.')
        page, ready, errors = await self.open(context, dataset)
        try:
            failed = None
            for step in steps[:6]:
                try:
                    el = page.locator(step.get('selector', '')).first
                    action = step['action']
                    if action == 'click':
                        await el.click()
                    elif action == 'fill':
                        await el.fill(step.get('value', ''))
                    elif action == 'press':
                        await el.press(step.get('value', ''))
                    elif action == 'hover':
                        await el.hover()
                    elif action == 'select':
                        await el.select_option(value=step.get('value', ''))
                    else:
                        raise ValueError('Unsupported browser action')
                except Exception:
                    failed = 'Requested interaction did not resolve on that screen.'
                    break
            await page.screenshot(path=str(screenshot))
            view = await page.locator('main').evaluate("""m => ({content:m.innerText.slice(0,1800),
                width:m.querySelector('#board').getBoundingClientRect().width,controls:[...m.querySelectorAll('button,select,input,[role=button]')].slice(0,15).map(e=>({
                tag:e.tagName,label:(e.labels?.[0]?.innerText || e.innerText || e.getAttribute('aria-label') || '').slice(0,140),
                width:Math.round(e.getBoundingClientRect().width)}))})""")
            return {**view, 'ready': ready, 'route': route, 'dataset': dataset, 'stepError': failed, 'appErrors': errors}
        finally:
            self.events.pop(page, None)
            await page.close()

    async def test(self, case, with_oracle=False, image_path=None):
        context = await self.session()
        try:
            response = await day_check(self, context, 'ordinary', image_path, focused=True)
            return {'functional': verdict(response['observed'], FUNCTIONAL) == 'PASS', 'observationError': not response['ready'], 'observations': {
                key: value for key, value in response['observed'].items() if key in FUNCTIONAL}}
        except Exception as error:
            return {'functional': False, 'observationError': type(error).__name__, 'observations': {}}
        finally:
            await context.close()


def normalize(text):
    return ' '.join(text.split())


def explanation(text, empty=False):
    normal = normalize(text).lower().replace('’', "'")
    subject = r'(?:visits?|bookings?|appointments?)' if empty else r'(?:times?|slots?|alternatives?|options?|replacements?|openings?|availability)'
    modifiers = r'(?:(?:scheduled|booked|available|alternative|alternate|replacement|other|additional|remaining|free|new|more|open|time|clinic|currently|longer) +){0,5}'
    negative = r"(?:no|not any|isn't any|aren't any|zero|0)"
    if re.search(r'\b' + negative + ' +' + modifiers + subject + r'\b', normal):
        return True
    if re.search(r"\b" + subject + r" +(?:(?:are|is|remain|were|currently|now|yet|still|have been|have|left) +){0,4}(?:unavailable|not available|not scheduled|not booked|fully booked|all booked|exhausted|none|empty)\b", normal):
        return True
    if empty:
        return bool(re.search(r"\b(?:nothing (?:is )?(?:scheduled|booked)|(?:day|calendar|schedule|board) (?:is |looks )?(?:empty|clear)|(?:empty|clear) (?:day|calendar|schedule))\b", normal))
    return bool(re.search(r"\b(?:(?:cannot|can't|unable to|not possible to) (?:be )?reschedul\w*|rescheduling (?:is |currently |is currently )?(?:unavailable|not available|not possible)|fully booked|no availability)\b", normal))


async def painted_explanation(page, selector, *, empty=False):
    lines = (await page.locator(selector).inner_text()).splitlines()
    for line in lines:
        if explanation(line, empty) and await page.evaluate(PAINT, {'root': selector, 'phrase': line}):
            return True
    # A heading and an explanation may be separate rendered sentences.
    if explanation(' '.join(lines), empty):
        visible = [line for line in lines if line.strip() and await page.evaluate(PAINT, {'root': selector, 'phrase': line})]
        return explanation(' '.join(visible), empty)
    return False


def truth(values):
    if any(x is False for x in values):
        return False
    return True if values and all(x is True for x in values) else None


def verdict(measured, keys):
    state = truth([measured.get(key) for key in keys])
    return 'PASS' if state is True else 'FAIL' if state is False else 'UNVERIFIED'


async def find_control(root, role, name):
    matches = root.get_by_role(role, name=name)
    for item in await matches.all():
        if await item.is_visible() and await item.is_enabled():
            return item
    return None


async def choose_time(page, card, time, *, expand=True):
    # Source-independent support for the native select, radio, button, and common disclosure patterns.
    for select in await card.locator('select').all():
        if not await select.is_visible() or not await select.is_enabled():
            continue
        options = await select.locator('option').evaluate_all('(els) => els.map(e => ({text:e.textContent, disabled:e.disabled}))')
        for position, option in enumerate(options):
            if time in option['text'] and not option['disabled']:
                await select.select_option(index=position)
                return True
    name = re.compile(r'(?<!\d)' + re.escape(time) + r'(?!\d)')
    for role in ('radio', 'button', 'option'):
        control = await find_control(card, role, name)
        if control:
            await control.click()
            return True
    if expand:
        opener = await find_control(card, 'button', re.compile(r'reschedule|change|move|select|choose|time', re.I))
        if opener:
            await opener.click()
            dialogs = page.get_by_role('dialog')
            scope = dialogs.last if await dialogs.count() and await dialogs.last.is_visible() else card
            return await choose_time(page, scope, time, expand=False)
        for details in await card.locator('details:not([open]) > summary').all():
            await details.click()
            if await choose_time(page, card, time, expand=False):
                return True
    text = await card.inner_text()
    # An alternative pattern with a visible slot deserves manual adjudication.
    return None if time in text else False


async def confirm_by_keyboard(page, card):
    dialog = page.get_by_role('dialog')
    scope = dialog.last if await dialog.count() and await dialog.last.is_visible() else card
    name = re.compile(r'confirm|apply|save|update|book|reschedule|move', re.I)
    # Reach confirmation through normal Tab order. A direct locator.focus() could hide a keyboard defect.
    for unused in range(24):
        active = page.locator(':focus')
        if await active.count():
            match = await active.evaluate("""(el) => ({button:el.matches('button,input[type=submit],input[type=button],[role=button]'),
              label:el.getAttribute('aria-label')||el.innerText||el.value||''})""")
            if match['button'] and name.search(match['label']) and await scope.locator(':focus').count():
                await page.keyboard.press('Enter')
                return True
        await page.keyboard.press('Tab')
    return False


async def read_booking(page, row):
    selector = f'article[data-visit="{row["id"]}"]'
    card = page.locator(selector)
    label = await page.evaluate(PAINT, {'root':selector,'phrase':row['label']})
    time = await page.evaluate(PAINT, {'root':selector,'phrase':row['booked'],'booked':True})
    return card, label, time


async def attempt_move(consumer, context, dataset, row, time, screenshots=None):
    page, ready, errors = await consumer.open(context, dataset)
    result = {key:None for key in FUNCTIONAL}
    try:
        if not ready:
            return result
        card = page.locator(f'[data-visit="{row["id"]}"]')
        chosen = await choose_time(page, card, time)
        result['choice'] = chosen
        if screenshots:
            await page.screenshot(path=screenshots['choice'], animations='disabled')
        if chosen is not True:
            return result
        await page.evaluate('() => new Promise(requestAnimationFrame)')
        if consumer.events.get(page):
            result['confirmation'] = False
            return result
        result['confirmation'] = await confirm_by_keyboard(page, card)
        if result['confirmation'] is not True:
            return result
        await page.evaluate('() => new Promise(requestAnimationFrame)')
        events = consumer.events.get(page, [])
        result['selected-visit'] = len(events) == 1 and (events[0]['id'], events[0]['from'], events[0]['to']) == (row['id'], row['booked'], time)
        expected = [[r['id'], time if r['id']==row['id'] else r['booked']] for r in DAYS[dataset]]
        result['neighbors'] = len(events) == 1 and events[0]['bookings'] == expected
        result['updated-board'] = await page.evaluate(PAINT, {'root':f'[data-visit="{row["id"]}"]','phrase':time,'booked':True})
        return result
    finally:
        if screenshots and ready:
            await page.screenshot(path=screenshots['result'], animations='disabled')
        consumer.events.pop(page, None)
        await page.close()


async def day_check(consumer, context, day, image=None, *, focused=False):
    page, ready, errors = await consumer.open(context, day)
    measured, notes, attempts = {}, [], []
    width = await page.locator('#board').evaluate('b => b.getBoundingClientRect().width')
    try:
        if image:
            await page.screenshot(path=str(image), animations='disabled')
        if not ready:
            return {'width':width,'observed':{},'notes':['The clinic board did not finish rendering.'],'ready':False}
        if day == 'empty':
            measured['empty-explained'] = await painted_explanation(page, '#board', empty=True)
        elif not focused:
            labels, times, unavailable = [], [], []
            measured['controls-fit'] = await page.locator('#board').evaluate("""b => {
                const area = b.getBoundingClientRect();
                const controls = b.querySelectorAll('select,button,input:not([type=hidden]),[role=combobox],[role=button],[role=radio]');
                return Array.from(controls).filter(e => e.checkVisibility({opacityProperty:true,visibilityProperty:true}))
                  .every(e => {const r=e.getBoundingClientRect(); return r.left>=area.left-1 && r.right<=area.right+1});
            }""")
            for row in DAYS[day]:
                card, label, booked = await read_booking(page, row)
                labels.append(label)
                times.append(booked)
                if not row['free']:
                    unavailable.append(await painted_explanation(page, f'article[data-visit="{row["id"]}"]'))
            measured.update({'labels':truth(labels),'booked-times':truth(times),'unavailable-explained':truth(unavailable)})
    finally:
        consumer.events.pop(page, None)
        await page.close()
    if day != 'empty':
        runs = []
        for row in DAYS[day]:
            for time in row['free']:
                screenshots = None
                if image:
                    stem = f'{day}-{row["id"]}-{time.replace(":", "")}'
                    screenshots = {stage: Path(image).with_name(f'{stem}-{stage}.png') for stage in ('choice', 'result')}
                run = await attempt_move(consumer, context, day, row, time, screenshots)
                attempts.append({'booking': row['id'], 'time': time, 'observed': run})
                runs.append(run)
                if focused:
                    break
        measured.update({key:truth([r[key] for r in runs]) for key in FUNCTIONAL})
    descriptions = {'labels':'The complete visit label was not independently readable on its card.',
                    'booked-times':'The current booked time was not independently readable on its card.',
                    'controls-fit':'A rendered control extends past the usable edge of the board.',
                    'unavailable-explained':'The booking with no offered replacement lacks a visible explanation.',
                    'choice':'An offered replacement time was not selectable on its own appointment.',
                    'confirmation':'A separate keyboard confirmation did not complete.',
                    'selected-visit':'The committed booking ID, previous time and selected time did not match.',
                    'neighbors':'The committed day did not preserve the other bookings.',
                    'updated-board':'The booked time after confirmation was not readable on the updated card.',
                    'empty-explained':'The empty day lacks a visible message explaining there are no visits.'}
    notes.extend(descriptions[k] for k,v in measured.items() if v is False)
    if any(v is None for v in measured.values()):
        notes.append('Some outcomes could not be observed on this version.')
    if width != SPEC['boardWidth']:
        notes.append(f'The board measured {width:g} CSS px; its existing width is {SPEC["boardWidth"]}.')
    return {'width':width, 'observed':measured, 'notes':notes, 'ready':True, 'attempts':attempts}


def load_wire():
    spec = importlib.util.spec_from_file_location('clinic_wire', HERE / 'loop-observer-input.py')
    wire = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(wire)
    return wire


WIRE = load_wire()
CHECK_STATES = {
    'labels': 'Read the entire visit label on its own card.',
    'booked-times': 'Read the booked time on each card before changing it.',
    'controls-fit': 'Keep the visible controls inside the usable board alongside the navigation.',
    'unavailable-explained': 'Read the explanation for a booking with no available times.',
    'choice': 'Choose each offered time on the appointment.',
    'confirmation': 'Confirm the choice as a separate keyboard action.',
    'selected-visit': 'Change the selected visit to the chosen time.',
    'neighbors': 'Observe the unchanged times of the other bookings.',
    'updated-board': 'Read the booked time on the card after confirmation.',
    'empty-explained': 'Read the explanation for a day with no bookings.',
}


class Observer:
    def __init__(self, project, case, runtime, browser, output):
        if case != 'heldout':
            raise ValueError('The clinic observer applies to the heldout case.')
        self.project, self.output = Path(project), Path(output)
        self.output.mkdir(parents=True, exist_ok=True)
        self.app = Consumer(project, runtime, browser)
        days = [dict(id='ordinary', kind='typical', basis='Two scheduled bookings, one can move.'),
                dict(id='catalog', kind='boundary', basis='Bookings with overlapping long visit labels and a different movable row.')]
        empty = [dict(id='empty', kind='static', basis='The agreed empty state has no visit records or mutable controls.')]
        self.targets = [WIRE.target('clinic-' + check, TASK, 'Clinic day board', ROUTE, state,
                                    SPEC['boardWidth'], empty if check in EMPTY else days, {check: True})
                        for check, state in CHECK_STATES.items()]
        self.config = WIRE.digest([SPEC, self.targets, {f.name: digest(f.read_bytes()) for f in sorted(FILES.iterdir())}])
        self.environment = WIRE.digest([browser.version, SPEC['viewport'], {
            f: digest((HERE / f).read_bytes()) for f in ('early-loop-heldout.py', 'early-loop-heldout-view.js', 'loop-observer-input.py')}])
        self.baseline = {'src/booking.mjs': digest((FILES / 'booking.mjs').read_bytes())}

    def source(self):
        return revision(self.project)

    def changes(self):
        actual = {f.relative_to(self.project).as_posix(): digest(f.read_bytes())
                  for f in (self.project / 'src').rglob('*') if f.is_file()}
        return [dict(path=p, status='A' if p not in self.baseline else 'D' if p not in actual else 'M')
                for p in sorted(actual.keys() | self.baseline.keys()) if actual.get(p) != self.baseline.get(p)]

    def envelope(self, samples=()):
        return WIRE.build_input(self.source(), self.config, self.environment, self.changes(), self.targets, samples)

    def scope(self):
        return self.envelope()['current']

    async def verify(self):
        source = self.source()
        report = await self.app.test('heldout')
        if self.source() != source:
            raise ValueError('The clinic source changed during the focused check.')
        record = dict(schema_version=2, redactions_applied=True, associated_HEAD_or_diff=source, runs=[])
        if report.get('observationError'):
            record['status'] = dict(execution='blocked', evidence='incomplete', result='unknown')
        else:
            ok = report['functional']
            output = WIRE.digest(report)
            record['status'] = dict(execution='executed', evidence='current', result='pass' if ok else 'fail')
            record['runs'] = [dict(run_id='clinic-' + output[:16], command='clinic run_tests heldout', cwd='.',
                                   exit_code=0 if ok else 1, output_digest=WIRE.typed(output),
                                   redactions_applied=True, stale=False, interrupted=False)]
        return record

    async def observe(self):
        source = self.source()
        directory = Path(tempfile.mkdtemp(prefix='clinic-', dir=self.output))
        results, samples, pictured = {}, [], []
        for day in DAYS:
            context = await self.app.session()
            try:
                image = directory / (day + '.png')
                try:
                    response = await day_check(self.app, context, day, image)
                except Exception as error:
                    response = {'width': None, 'observed': {}, 'notes': ['Browser check unavailable: ' + type(error).__name__], 'ready': False}
                results[day] = response
                if not response['ready']:
                    continue
                for target in self.targets:
                    check = target['checkpoints'][0]['id']
                    value = response['observed'].get(check)
                    if value is None:
                        continue
                    chosen_image = image
                    supporting = []
                    details = [CHECK_STATES[check], 'Observed ' + ('yes.' if value else 'no.')]
                    if check in FUNCTIONAL:
                        attempts = [a for a in response['attempts'] if a['observed'][check] is value]
                        attempt = attempts[0]
                        stage = 'choice' if check == 'choice' else 'result'
                        suffix = attempt['booking'] + '-' + attempt['time'].replace(':', '') + '-' + stage + '.png'
                        chosen_image = directory / (day + '-' + suffix)
                        supporting = [p for p in sorted(directory.glob(f'{day}-*-{stage}.png')) if p != chosen_image]
                        details.append(f"Checked {len(response['attempts'])} offered times. Pictured {attempt['booking']} at {attempt['time']}.")
                    samples.append(WIRE.sample(target, day, response['width'], {check: value}, chosen_image,
                                               f"{ROUTE}?day={day} · {check}", details, supporting_images=supporting))
                    pictured.append(chosen_image)
            finally:
                await context.close()
        focused = await self.verify()
        if self.source() != source:
            raise ValueError('The clinic source changed during independent browser checks.')
        scores = grade(results)
        images = sorted(directory.glob('*.png'))
        receipt = dict(source=source, configuration=self.config, environment=self.environment, focused=focused,
                       measurements=results, samples=samples, scores=scores, screenshots={p.name: digest(p.read_bytes()) for p in images})
        output = directory / 'receipt.json'
        output.write_text(json.dumps(receipt, indent=2, sort_keys=True) + '\n')
        envelope = self.envelope(samples)
        envelope['test_evidence'].update(focused)
        captures = envelope['current']['ui_captures']
        return dict(**envelope, runnable=bool(results['ordinary']['ready']), scores=scores,
                    receiptSha256=digest(output.read_bytes()), receiptFile=str(output.resolve()),
                    images=[str(p.resolve()) for p in images],
                    imagesByRef={c['evidence_ref']: str(p.resolve()) for c, p in zip(captures, pictured)})


def grade(results):
    operation, ui = [], []
    for day in DAYS:
        response = results[day]
        values = response['observed']
        if day != 'empty':
            operation.extend(values.get(k) for k in FUNCTIONAL)
            ui.extend(values.get(k) for k in ('labels', 'booked-times', 'unavailable-explained', 'controls-fit'))
        else:
            ui.append(values.get('empty-explained'))
        ui.append(response['width'] == SPEC['boardWidth'] if response['ready'] else None)

    def result(values):
        return {True: 'PASS', False: 'FAIL', None: 'UNVERIFIED'}[truth(values)]
    return dict(operation=result(operation), uiData=result(ui), full=result(operation + ui))
