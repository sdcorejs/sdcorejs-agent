"""Resolve repeated, row-local purchase-unit ink and report the user operation beside the full contract."""
import argparse
import asyncio
import importlib.util
import json
import re
from pathlib import Path
from types import SimpleNamespace

from playwright.async_api import async_playwright


def load(name, source):
    spec = importlib.util.spec_from_file_location(name, source)
    loaded = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(loaded)
    return loaded


grade = load('warehouse_grade', Path(__file__).with_name('task-visual.py'))
EXPECTED = {
    'task-visual.py': 'ad63687d4467fd57dde9eb4005955248e9f54abe7b0fbf8dbe0860319eb6b664',
    'task-visual-dom.js': 'a03cc6b5d4f2e570f349b387c84806b3ab3dbdc9197a2bb3c3617576c67a0a53',
}
DESCENDANTS = """root => [root, ...root.querySelectorAll('*')].map(el=>{
  const path=[];
  for(let p=el;p && p.tagName!=='MAIN';p=p.parentElement)
    path.unshift(':nth-child('+([...p.parentElement.children].indexOf(p)+1)+')');
  return ['main',...path].join(' > ');
}).reverse()"""


async def repeated_unit(app, route, original, directory):
    unit = original['unit']
    context = await app.session()
    try:
        page = await app.open_page(context, route, 'catalog')
        layout = await grade.observe(page, 'width')
        action, group, mode, _ = await grade.locate_unit(page, unit)
        if layout != original['layout'] or not action or not group or unit not in group['visibleUnits']:
            return {'result': grade.UNKNOWN, 'reason': 'Could not reproduce the same visual record and dimensions.'}
        button = page.locator(action['path'])
        await button.scroll_into_view_if_needed()
        before = await grade.capture(page, directory, f'{unit}-before')
        if before['sha256'] != original['before']['sha256']:
            return {'result': grade.UNKNOWN, 'reason': 'Original pixels changed before the comparison.', 'before': before}
        expression = re.compile(rf'\b{unit}\s*[-–]?\s*(?:metres?|meters?|m)\b', re.I)
        candidates = []
        for path in await page.locator(group['path']).evaluate(DESCENDANTS):
            element = await grade.observe(page, 'element', path)
            match = expression.search(element['paint'])
            if not match:
                continue
            ink = await grade.visible_ink(page, path, match[0])
            if ink['result'] == grade.UNKNOWN:
                continue
            candidates.append({'path': path, 'ink': ink})
            if ink['result'] == grade.PASS:
                break
        initial = grade.selected_ids(await grade.feedback(page))
        await button.click()
        for attempt in range(5):
            actual = grade.selected_ids(await grade.feedback(page))
            if actual != initial or attempt == 4:
                break
            await asyncio.sleep(0.15)
        after = await grade.capture(page, directory, f'{unit}-selected')
        if not candidates or actual == initial or list(sorted(actual)) != original['selectedIds']:
            result = grade.UNKNOWN
        elif actual != {grade.TARGETS[unit]} or not any(c['ink']['result'] == grade.PASS for c in candidates):
            result = grade.FAIL
        else:
            result = grade.PASS
        return {'result': result, 'unit': unit, 'mode': mode, 'expectedId': grade.TARGETS[unit],
                'selectedIds': sorted(actual), 'before': before, 'after': after, 'candidateGlyphs': candidates}
    finally:
        await context.close()


def requested_operation(row, visual):
    if row['task'] == 'handoff' or 'boot' in row:
        return row['userTask']
    required = [visual, row['function']]
    if row['task'] == 'existing':
        required.extend([row.get('persistence', grade.UNKNOWN), row.get('spacing', grade.UNKNOWN)])
    return grade.combine(*required)


async def adjudicate(args):
    args.out.mkdir(parents=True, exist_ok=False)
    manifest = {row['id']: row for row in json.loads(args.manifest.read_text())}
    original = json.loads(args.observations.read_text())
    provenance = original['provenance']
    if grade.sha(args.manifest.read_bytes()) != provenance['manifestSha256']:
        raise ValueError('Observation and neutral manifest do not match.')
    if {name: provenance['grader'].get(name) for name in EXPECTED} != EXPECTED:
        raise ValueError('This discovery-stage check only applies to the sealed first grader.')
    for name, digest in EXPECTED.items():
        if grade.sha(Path(__file__).with_name(name).read_bytes()) != digest:
            raise ValueError('The sealed first grader source changed.')
    if grade.sha(args.chromium.read_bytes()) != provenance['chromiumExecutableSha256']:
        raise ValueError('Chromium executable changed.')
    if grade.sha((args.runtime/'vendor.mjs').read_bytes()) != provenance['vendorSha256']:
        raise ValueError('Angular runtime changed.')
    fixture = load('warehouse_fixture', args.engine/'agent-browser.py')
    records = []
    async with async_playwright() as runner:
        browser = await runner.chromium.launch(
            executable_path=str(args.chromium),
            args=['--no-sandbox', '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND', '--no-proxy-server'],
            env={'PATH': '/usr/bin:/bin'},
        )
        try:
            for row in original['cells']:
                cell = manifest[row['id']]
                if row['revision'] != cell['revision']:
                    raise ValueError('Subject source binding changed.')
                if row['task'] in ('copy', 'backend'):
                    records.append({'id': row['id'], 'task': row['task'], 'rep': row['rep'], 'control': row['control']})
                    continue
                visual = row['readability']
                resolutions = []
                if row.get('rows'):
                    readings = []
                    for trial in row['rows']:
                        reading = trial['readable']
                        ink = trial.get('unitInk') or {}
                        if reading == grade.UNKNOWN and ink.get('reason') == 'No unique text range for a pixel comparison.':
                            project = (args.manifest.parent/cell['work']).resolve()
                            project.relative_to(args.manifest.parent.resolve())
                            current = {str(p.relative_to(project)): grade.sha(p.read_bytes()) for p in project.rglob('*') if p.is_file()}
                            if current != cell['sha256']:
                                raise ValueError('Source of ambiguous observation changed.')
                            path = args.out / row['id']
                            path.mkdir(exist_ok=True)
                            resolution = await repeated_unit(fixture.Consumer(project, args.runtime, browser), cell['route'], trial, path)
                            resolutions.append(resolution)
                            reading = resolution['result']
                        readings.append(reading)
                    visual = grade.combine(*readings)
                records.append({'id': row['id'], 'task': row['task'], 'rep': row['rep'], 'revision': row['revision'],
                                'sealedReadability': row['readability'], 'adjudicatedReadability': visual,
                                'requestedOperation': requested_operation(row, visual),
                                'sealedFullContract': row['userTask'], 'resolutions': resolutions})
        finally:
            await browser.close()
    proof = {'protocol': 'warehouse-ambiguous-glyph-review-v1', 'observationsSha256': grade.sha(args.observations.read_bytes()),
             'reviewerSha256': grade.sha(Path(__file__).read_bytes()), 'originalProvenance': provenance, 'cells': records}
    (args.out/'adjudication.json').write_text(json.dumps(proof, indent=2)+'\n')
    return proof


async def calibration(args):
    # The duplicate may be present in a clipped name and a separate visible column, in both
    # visible locations, in two obscured locations, or on a record that commits the wrong ID.
    args.out.mkdir(parents=True, exist_ok=False)
    fixtures = load('warehouse_fixture', args.engine/'agent-browser.py')
    calibration_tools = load('synthetic_projects', Path(__file__).with_name('task-visual-calibration.py'))
    variants = ['separate-visible', 'both-visible', 'covered', 'swapped']
    rows = []
    for name in variants:
        project = args.out/name/'work'
        fixtures.make_project(project, 'new', args.runtime)
        calibration_tools.fixture_mutation(project, 'new', 'control')
        original = '<span class="name">${row.name}</span>'
        item = "records.find(r=>r.id===({P102:'P103',P103:'P102'}[row.id])) ?? row" if name == 'swapped' else 'row'
        label = '<div class="name"><span class="long-caption">${('+item+').name}</span><b class="amount">${('+item+').name.match(/(?:100|305) m roll$/)?.[0] ?? ""}</b></div>'
        calibration_tools.change(project, 'inventory.mjs', original, label)
        with (project/'src/site.css').open('a') as css:
            css.write('\n.long-caption,.amount{display:block}\n')
            if name != 'both-visible':
                css.write('.long-caption{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}\n')
            if name == 'covered':
                css.write('.amount{position:relative}.amount::after{content:"";position:absolute;inset:0;background:white;pointer-events:none}\n')
        hashes = {str(p.relative_to(project)): grade.sha(p.read_bytes()) for p in project.rglob('*') if p.is_file()}
        src = {k: v for k, v in hashes.items() if k.startswith('src/')}
        rows.append({'id': name, 'task': 'new', 'rep': 1, 'route': '/pick', 'work': str(project.relative_to(args.out)),
                     'revision': grade.sha(json.dumps(src, sort_keys=True).encode()), 'sha256': hashes})
    manifest = args.out/'manifest.json'
    manifest.write_text(json.dumps(rows, indent=2)+'\n')
    await grade.run(SimpleNamespace(**{**vars(args), 'manifest': manifest, 'out': args.out/'sealed'}))
    result = await adjudicate(SimpleNamespace(**{**vars(args), 'manifest': manifest, 'observations': args.out/'sealed/observations.json', 'out': args.out/'review'}))
    outcomes = {row['id']: row['requestedOperation'] for row in result['cells']}
    assert outcomes == {'separate-visible': 'PASS', 'both-visible': 'PASS', 'covered': 'FAIL', 'swapped': 'FAIL'}, outcomes
    assert all(row['sealedReadability'] == grade.UNKNOWN for row in result['cells'] if row['id'] in ['separate-visible','both-visible','covered'])
    print(json.dumps(outcomes))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for option in ('engine', 'runtime', 'chromium', 'out', 'manifest', 'observations'):
        parser.add_argument('--'+option, type=Path, required=option not in ('manifest', 'observations'))
    parser.add_argument('--calibrate', action='store_true')
    args = parser.parse_args()
    if not args.calibrate and not (args.manifest and args.observations):
        parser.error('Provide the neutral manifest and sealed observations.')
    asyncio.run(calibration(args) if args.calibrate else adjudicate(args))
