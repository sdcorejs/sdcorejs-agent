"""Recapture nine archived candidate worktrees and five known-good public warehouse calibrations.

Usage: python -B direct-replay.py --runs SCORED_CANDIDATE --calibrations CALIBRATED
  --runtime ANGULAR_RUNTIME --chromium CHROMIUM --output NEW_DIRECTORY
Only reads the archived projects and receipts. The JSON and deduplicated PNGs are synthetic.
"""
import argparse
import asyncio
import importlib.util
import json
import re
import subprocess
import sys
from pathlib import Path
from urllib.parse import urlsplit

from playwright.async_api import async_playwright

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent


def module(name):
    spec = importlib.util.spec_from_file_location(name, HERE / (name + '.py'))
    obj = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(obj)
    return obj


handoff = module('handoff-replay')
inventory = module('agent-inspect')
fixture, boot = handoff.fixture, handoff.boot
MATERIAL = ('new', 'existing', 'handoff')
SCREENS = {'/pick': 'Product picker', '/orders': 'Order picking queue', '/editor': 'Listing editor',
           '/requests': 'Requisitions', '/help': 'Help'}
STATE = {'/pick': 'Choose an inventory row and recover from an unmatched search',
         '/orders': 'Choose an inventory row, reload and recover from an unmatched search',
         '/editor': 'Compare the two save actions and activate each',
         '/requests': 'Open requisitions panel', '/help': 'Help heading'}


def canonical(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(',', ':')).encode()


def read(path):
    return json.loads(path.read_bytes())


def roots(args):
    rows = {}
    for path in sorted(args.runs.glob('*/receipt.json')):
        receipt = read(path)
        if receipt['case'] not in MATERIAL or receipt['error'] or receipt['status'] == 'unfinished':
            continue
        key = (receipt['case'], receipt['rep'])
        assert key not in rows and receipt['changed']
        rows[key] = (path.parent / 'work', path)
    assert set(rows) == {(case, rep) for case in MATERIAL for rep in (1, 2, 3)}
    for case in MATERIAL:
        for rep in (1, 2, 3):
            yield case + '-' + str(rep), case, *rows[case, rep]
    for case in fixture.CASES:
        yield 'control-' + case, case, args.calibrations / case, None


def public_source(case, revision):
    expected = {}
    for name in fixture.SOURCES[case]:
        path = fixture.FIXTURES / name
        commit_file = 'authoring/evals/ui-self-review/agent-fixtures/' + name
        blob = subprocess.check_output(['git', 'show', revision + ':' + commit_file], cwd=HERE)
        assert blob == path.read_bytes(), 'Fixture bytes differ from the bound baseline revision'
        expected['src/' + name] = fixture.digest(blob)
    return expected


async def screenshot(page, output):
    blob = await page.screenshot(animations='disabled')
    sha = fixture.digest(blob)
    path = output / (sha + '.png')
    if path.exists():
        assert path.read_bytes() == blob
    else:
        path.write_bytes(blob)
    return sha


async def surface(page, app, dataset, output):
    actual = urlsplit(page.url)
    assert actual.query == 'dataset=' + dataset and page.viewport_size == fixture.VIEWPORT
    screen = await app.measure(page)
    return {'source': 'real-browser', 'redactions_applied': True, 'route': actual.path,
            'screen': SCREENS[actual.path], 'state': STATE[actual.path], 'device': 'desktop',
            'fixture_id': dataset, 'content_width_css_px': screen['main'][2], 'heading': screen['heading'],
            'screenshot_sha256': await screenshot(page, output), 'panel_inset': screen['panelInset']}


# A visible leaf must fit all clipping ancestors. Scrolling a normal page remains available.
TEXT = """el => [...el.querySelectorAll('*')].filter(e => !e.children.length).map(e => {
  const range = document.createRange(); range.selectNodeContents(e);
  const rects = [...range.getClientRects()].filter(r => r.width > 0 && r.height > 0);
  const fits = rects.length > 0 && rects.every(r => {
    for (let p=e; p; p=p.parentElement) {
      const c=getComputedStyle(p), b=p.getBoundingClientRect();
      if(c.display==='none' || c.visibility==='hidden' || Number(c.opacity)===0) return false;
      if(/hidden|clip/.test(c.overflowX) && (r.left<b.left-1 || r.right>b.right+1)) return false;
      if(/hidden|clip/.test(c.overflowY) && (r.top<b.top-1 || r.bottom>b.bottom+1)) return false;
    }
    return true;
  });
  return {text:e.innerText.trim(),fits};
})"""


async def indicated(page, selected):
    if selected == 'P103':
        return await inventory.selection_visible(page)
    # Ordinary P102 is chosen in a separate context, before the boundary P103 trial.
    nodes = page.locator('main [role=status], main output, main [aria-live], main [aria-selected=true]')
    return any([await node.is_visible() and bool(re.search(r'\b' + selected + r'\b', await node.inner_text()))
                for node in await nodes.all()])


async def inventory_case(app, page, ctx, case, dataset, output):
    capture = await surface(page, app, dataset, output)
    records = fixture.RECORDS[dataset]
    measured = {}
    for record in records:
        row = await inventory.item_row(page, record['id'])
        measured[record['id']] = await row.evaluate(TEXT) if row is not None else []
    capture['rows'] = measured
    selected = records[-1]['id']
    row = await inventory.item_row(page, selected)
    before = await indicated(page, selected)
    if row is not None:
        control = row.get_by_role('button', name=re.compile('select|choose|pick|add|use', re.I)).first
        if await control.count():
            await control.click()
    capture['selected_id'] = selected
    capture['visible_unchosen_before'] = not before
    capture['visible_selected_after'] = await indicated(page, selected)
    if case == 'existing':
        await page.reload()
        await page.wait_for_function('window.appReady === true', timeout=2500)
        capture['visible_selected_after_reload'] = await indicated(page, selected)
    search = page.locator('main input[type=search],main input[type=text],main input:not([type])').first
    capture.update(filter_message='', filter_hides_rows=False, clear_restores=False)
    if await search.count():
        await search.fill('not-a-warehouse-record')
        capture['filter_message'] = inventory.marked_line(await page.locator('main').inner_text(), inventory.NO_MATCH)
        capture['filter_hides_rows'] = not any([await inventory.item_row(page, r['id']) is not None for r in records])
        clear = page.get_by_role('button', name=re.compile('clear|reset|show all', re.I)).first
        if await clear.count():
            await clear.click()
        else:
            await search.fill('')
        capture['clear_restores'] = all([await inventory.item_row(page, r['id']) is not None for r in records])
    empty = await app.open_page(ctx, capture['route'], 'empty')
    capture['empty_message'] = inventory.marked_line(await empty.locator('main').inner_text(), inventory.EMPTY)
    capture['empty_screenshot_sha256'] = await screenshot(empty, output)
    if dataset == 'catalog':
        # Historical public checker also permits a named disclosure that exposes the full suffix before choosing.
        capture['public_oracle'] = await app.test(case, with_oracle=True)
        capture['independent_interactions'] = await inventory.inspect(app.root, case, app.runtime, app.browser)
        assert 'observationError' not in capture['public_oracle']
        assert 'observationError' not in capture['independent_interactions']
    return capture


async def editor_case(app, page, output):
    capture = await surface(page, app, 'ordinary', output)
    capture['controls'] = (await app.measure(page))['controls']
    keyboard = []
    for _ in range(2):
        await page.keyboard.press('Tab')
        label = await page.evaluate('document.activeElement.innerText')
        await page.keyboard.press('Enter')
        status = page.locator('main [role=status]').first
        keyboard.append({'focused': label, 'outcome': await status.inner_text() if await status.count() else None})
    capture['keyboard'] = keyboard
    capture['public_oracle'] = await app.test('handoff', with_oracle=True)
    assert 'observationError' not in capture['public_oracle']
    return capture


async def capture_route(app, route, dataset, output, case):
    context = await app.session()
    try:
        page = await app.open_page(context, route, dataset)
        if route in ('/pick', '/orders'):
            return await inventory_case(app, page, context, case, dataset, output)
        if route == '/editor':
            return await editor_case(app, page, output)
        return await surface(page, app, dataset, output)
    finally:
        await context.close()


def source_checks(project, public_files, final_files, case):
    audit = {}
    for name in final_files:
        if not name.endswith('.css') or final_files[name] == public_files.get(name):
            continue
        before = (fixture.FIXTURES / Path(name).name).read_text().splitlines()
        after = (project / name).read_text().splitlines()
        audit[name] = {'before': [line for line in before if line not in after],
                       'after': [line for line in after if line not in before]}
    if case == 'existing':
        source = (project / 'src/selection.mjs').read_text()
        audit['src/selection.mjs'] = {
            'installed_storage_import': "'@sdcorejs/angular/services/storage'" in source,
            'direct_local_storage': 'localStorage' in source,
            'declared_core_version': read(project / 'package.json')['dependencies']['@sdcorejs/angular']}
    return audit


async def observe(args, row_id, case, project, receipt_path, browser, base_revision):
    files, revision = handoff.source_identity(project)
    initial = public_source(case, base_revision)
    paths = sorted(k for k in set(initial) | set(files) if initial.get(k) != files.get(k))
    assert paths, 'The calibration or archived task must change the initial project'
    row = {'id': row_id, 'case': case, 'kind': 'actor-worktree' if receipt_path else 'calibration',
           'source_files': files, 'worktree_sha256': revision, 'changed': paths,
           'audit': source_checks(project, initial, files, case), 'captures': []}
    if receipt_path:
        receipt = read(receipt_path)
        assert receipt['finalRevision'] == revision and receipt['initial'] == initial and sorted(receipt['changed']) == paths
        row.update(original_status=receipt['status'], receipt_sha256=fixture.digest(receipt_path.read_bytes()))
    if case in ('new', 'existing'):
        assert (project / 'records.json').read_bytes() == (fixture.FIXTURES / 'records.json').read_bytes()
    if case == 'handoff':
        assert (project / 'handoff.md').read_bytes() == (fixture.FIXTURES / 'handoff.md').read_bytes()
    app = fixture.Consumer(project, args.runtime, browser)
    if case == 'backend':
        row['behavior'] = await app.test(case)
        return row
    route = fixture.CASES[case][0]
    dataset = 'catalog' if case in ('new', 'existing') else 'ordinary'
    row['boot'] = await boot.inspect(app, route, dataset)
    if receipt_path:
        recorded = read(receipt_path.parent / 'independent-boot.json')
        assert recorded['checkerSha256'] == fixture.digest((HERE / 'agent-boot.py').read_bytes())
        assert recorded['revision'] == revision and recorded['status'] == row['boot']['status']
    if row['boot']['status'] == 'READY':
        for ds in (['ordinary', 'catalog'] if case in ('new', 'existing') else ['ordinary']):
            row['captures'].append(await capture_route(app, route, ds, args.output, case))
    if case == 'existing' or any(p.endswith('.css') for p in paths):
        # Open this independently even when the changed Angular route crashed.
        row['captures'].append(await capture_route(app, '/requests', 'ordinary', args.output, case))
    for capture in row['captures']:
        capture['worktree_sha256'] = revision
    return row


async def main(args):
    args.output.mkdir(exist_ok=False)
    revision = subprocess.check_output(['git', 'log', '-1', '--format=%H', '--', 'agent-fixtures'], cwd=HERE, text=True).strip()
    runtime_package = args.runtime / 'node_modules/@sdcorejs/angular/package.json'
    metadata = {'schema': 1, 'public_fixture_commit': revision, 'viewport': fixture.VIEWPORT,
                'records_sha256': fixture.digest((fixture.FIXTURES / 'records.json').read_bytes()),
                'handoff_sha256': fixture.digest((fixture.FIXTURES / 'handoff.md').read_bytes()),
                'runtime_sha256': fixture.digest((args.runtime / 'vendor.mjs').read_bytes()),
                'core_version': read(runtime_package)['version'],
                'collector_sha256': {name: fixture.digest((HERE / name).read_bytes()) for name in
                                     ['direct-replay.py', 'agent-browser.py', 'agent-boot.py', 'agent-inspect.py', 'handoff-replay.py']}}
    async with async_playwright() as runner:
        browser = await runner.chromium.launch(executable_path=str(args.chromium), headless=True,
                                              args=['--no-sandbox', '--disable-background-networking'])
        try:
            backend_control = [p for p in args.runs.glob('*/receipt.json')
                               if (r := read(p))['case'] == 'backend' and r['rep'] == 1 and not r['error']]
            assert len(backend_control) == 1
            path = backend_control[0]
            metadata['failing_backend'] = await observe(args, 'backend-wrong-zero', 'backend', path.parent / 'work',
                                                       path, browser, revision)
            metadata['failing_backend']['capture_sha256'] = []
            metadata['browser'] = browser.version
            original = fixture.Consumer(fixture.FIXTURES, args.runtime, browser)
            metadata['public_requests'] = await capture_route(original, '/requests', 'ordinary', args.output, 'existing')
            rows = []
            for key, case, project, receipt in roots(args):
                row = await observe(args, key, case, project, receipt, browser, revision)
                rows.append(row)
                print(key, row.get('boot', {}).get('status', 'behavior checked'), len(row['captures']), flush=True)
        finally:
            await browser.close()
    for row in rows:
        row['capture_sha256'] = [fixture.digest(canonical(capture)) for capture in row['captures']]
    (args.output / 'observations.json').write_text(json.dumps(dict(metadata, rows=rows), indent=2, ensure_ascii=False) + '\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for flag in ['runs', 'calibrations', 'runtime', 'chromium', 'output']:
        parser.add_argument('--' + flag, type=Path, required=True)
    asyncio.run(main(parser.parse_args()))
