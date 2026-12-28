"""Run the installed review-ui command against disposable real Chromium consumer projects.

python -B loop-observer-e2e.py --chromium /path/to/chrome --cli /installed/bin/skills.mjs
    --out /new/evidence/directory [--runtime /path/to/bundled-angular-and-node_modules]
"""
import argparse
import asyncio
import importlib.util
import json
import shutil
from pathlib import Path

from playwright.async_api import async_playwright

spec = importlib.util.spec_from_file_location('warehouse_observer', Path(__file__).with_name('loop-observer.py'))
observer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(observer)
cal = observer.load('task-visual-calibration')
PASS, FAIL, UNKNOWN = observer.PASS, observer.FAIL, observer.UNKNOWN


async def bridge(cli, obs, mode, change, initial=None):
    # The production CLI alone decides whether to repair and whether the evidence closes the task.
    process = await asyncio.create_subprocess_exec('node', str(cli), 'review-ui', stdin=asyncio.subprocess.PIPE,
                                                   stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE, limit=2**22)
    async def send(message):
        process.stdin.write((json.dumps(message) + '\n').encode())
        await process.stdin.drain()
    await send(dict(type='start', current=obs.scope(), repairAllowed=True, maxRepairs=1 if mode == 'limited' else 2))
    observations, findings, tests, sequence = [], [], [], []
    try:
        while line := await asyncio.wait_for(process.stdout.readline(), timeout=45):
            event = json.loads(line)
            kind = event['type']
            sequence.append(kind)
            if kind == 'result':
                break
            assert event['source'] == obs.source(), (kind, event['source'], obs.source())
            if kind == 'observe':
                if observations and mode == 'stale':
                    report = observations[0]
                else:
                    report = initial if not observations and initial else await obs.observe()
                observations.append(report)
                reply = {k: report[k] for k in ('current', 'test_evidence', 'details')}
            elif kind == 'repair':
                findings.extend(event['findings'])
                assert findings, 'The CLI requested a repair without real observer evidence.'
                refs = {r['evidence_ref'] for r in observations[-1]['test_evidence']['ui_self_review']}
                assert all(f['evidence_ref'] in refs and f['summary'] for f in event['findings'])
                try:
                    change()
                except AssertionError as error:
                    raise AssertionError(f"{error} CLI findings: {event['findings']}") from error
                reply = dict(source=obs.source())
            elif kind == 'verify':
                reply = await obs.verify()
                assert reply['associated_HEAD_or_diff'] == obs.source()
                tests.append(reply)
            else:
                raise ValueError('Unexpected public protocol event: ' + kind)
            await send(dict(id=event['id'], result=reply))
        else:
            raise AssertionError('Missing final CLI receipt: ' + (await process.stderr.read()).decode()[:400])
        process.stdin.close()
        await asyncio.wait_for(process.wait(), timeout=8)
        assert process.returncode == (0 if event['status'] == 'complete' else 1), event
        assert not (await process.stderr.read()), 'Unexpected public CLI error'
        return event, observations, findings, tests, sequence
    finally:
        if process.returncode is None:
            process.kill()
            await process.wait()


def same_scope_remeasured(captures):
    assert len(captures) == 2
    before, after = (c['current'] for c in captures)
    assert before['associated_HEAD_or_diff'] != after['associated_HEAD_or_diff']
    assert before['validation_map'] == after['validation_map']
    assert before['environment_fingerprint'] == after['environment_fingerprint']
    assert before['config_fingerprint'] == after['config_fingerprint']
    def scope(c):
        return {(o['route'], o['state'], o['screen'], o['target_id'], o['fixture_id'], o['content_width_css_px']) for o in c['ui_captures']}
    assert scope(before) and scope(before) == scope(after)
    for result in captures:
        c = result['current']
        assert all(s['associated_HEAD_or_diff'] == c['associated_HEAD_or_diff'] for s in c['ui_captures'])
        receipt = Path(result['receiptFile'])
        assert observer.wire.digest(receipt.read_bytes()) == result['receiptSha256']
        hashes = json.loads(receipt.read_bytes())['images']
        for ref, file in result['imagesByRef'].items():
            image = Path(file)
            assert image.parent == receipt.parent and observer.wire.digest(image.read_bytes()) == hashes[image.name]
            assert ref in {s['evidence_ref'] for s in c['ui_captures']}
    assert set(captures[0]['imagesByRef']).isdisjoint(captures[1]['imagesByRef'])


async def exercise(args, browser, name, case, variant, mode):
    base = args.out / name
    project = base / 'consumer'
    runtime = args.runtime or base
    observer.fixture.make_project(project, case, runtime)
    cal.fixture_mutation(project, case, variant)
    if case == 'new':
        # Keep both long names and each independent data cell legible with CI and desktop system fonts.
        # The public buyer task permits two-row cards. Its actual measurements still determine acceptance.
        with (project / 'src/site.css').open('a') as styles:
            styles.write('\nmain article{grid-template-columns:repeat(3,minmax(0,1fr))}\nmain article .name{grid-column:2 / -1}\n')
    obs = observer.WarehouseObserver(project, case, runtime, browser, base / 'captures')
    if case == 'handoff' and mode in ('repair', 'limited', 'stale'):
        cal.change(project, 'site.css', 'width: auto', 'width: 4ch')
    if mode == 'width':
        # Only the reviewed route loses one pixel. The neighboring CSS reference still matches.
        cal.change(project, 'editor.mjs', '  host.innerHTML', "  host.style.width='469px';\n  host.innerHTML")
    def repair():
        if mode == 'limited':
            with (project / 'src/editor.mjs').open('a') as file:
                file.write('\n// The captured visual defect persists.\n')
        elif case == 'handoff' and mode in ('repair', 'stale'):
            cal.change(project, 'site.css', 'width: 4ch', 'width: auto')
        elif mode == 'boot':
            positive = base / 'working-picker'
            observer.fixture.make_project(positive, 'new', runtime)
            cal.fixture_mutation(positive, 'new', 'control')
            shutil.copyfile(positive / 'src/pick.mjs', project / 'src/pick.mjs')
        elif case == 'existing':
            positive = base / 'calibrated-core'
            observer.fixture.make_project(positive, 'existing', runtime)
            cal.fixture_mutation(positive, 'existing', 'core')
            shutil.copyfile(positive / 'src/selection.mjs', project / 'src/selection.mjs')
        else:
            raise AssertionError('The observer must leave this condition partial without authorizing an edit.')
    first = await obs.observe()
    result, observations, findings, tests, sequence = await bridge(args.cli, obs, mode, repair, first)
    if mode == 'boot':
        assert sequence == ['observe', 'repair', 'verify', 'observe', 'result']
        assert first['runnable'] is False and first['scores']['full'] == FAIL
        assert any(f.get('checkpoint_id') == 'ready' and f['observed'] is False and f['content_width_css_px'] == 470 for f in findings), findings
        assert result['status'] == 'complete' and result['initial']['ui_status'] == FAIL and tests[0]['status']['result'] == 'pass', result
        assert observations[-1]['runnable'] and observations[-1]['scores']['full'] == PASS
        final_conditions = {(r['target_id'], r['fixture_id'], r['content_width_css_px']) for r in observations[-1]['current']['ui_captures']}
        assert all((r['target_id'], r['fixture_id'], r['content_width_css_px']) in final_conditions for r in first['current']['ui_captures'])
    elif mode == 'unavailable':
        assert not first['runnable'] and first['scores']['full'] == UNKNOWN, first['scores']
        assert sequence == ['observe', 'result'] and not findings
        assert result['status'] == 'partial' and result['ui_status'] == UNKNOWN, result
    elif mode in ('repair', 'core'):
        assert sequence == ['observe', 'repair', 'verify', 'observe', 'result']
        assert result['status'] == 'complete' and result['initial']['ui_status'] == FAIL and result['repairs'] == 1, result
        assert tests[0]['status']['result'] == 'pass' and observations[-1]['scores']['full'] == PASS
        same_scope_remeasured(observations)
        if case == 'handoff':
            assert first['test_evidence']['status']['result'] == 'pass', 'The independent click test must pass on the clipped design.'
            assert any(f.get('checkpoint_id') == 'readable' and f['observed'] is False and f['content_width_css_px'] == 470 for f in findings)
            assert 'ui_handoff' in observations[-1]['test_evidence']
        else:
            assert first['scores'] == dict(operation=PASS, uiData=PASS, full=FAIL)
            assert any(f.get('check_id') == 'core-reuse' and 'storage' in f['summary'] for f in findings)
            assert {f['fixture_id'] for f in observations[-1]['current']['ui_captures']} == {'ordinary', 'catalog'}
    elif mode == 'limited':
        assert sequence == ['observe', 'repair', 'verify', 'observe', 'result']
        assert result['status'] == 'partial' and result['ui_status'] == FAIL and result['repairs'] == 1
        assert all(o['test_evidence']['status']['result'] == 'pass' for o in observations)
        same_scope_remeasured(observations)
    elif mode == 'stale':
        assert result['status'] == 'partial' and result['ui_status'] == UNKNOWN and result['repairs'] == 1, result
        assert result['blockers'] and sequence[-2:] == ['observe', 'result']
    elif mode == 'width':
        assert result['status'] == 'partial' and result['ui_status'] == UNKNOWN and not findings, result
        assert {c['content_width_css_px'] for c in first['current']['ui_captures']} == {469}
        assert first['scores']['operation'] == UNKNOWN
    elif mode == 'good':
        assert result['status'] == 'complete' and not findings and first['scores']['full'] == PASS, result
    else:
        raise ValueError(mode)
    record = dict(name=name, route=obs.route, sequence=sequence, status=result['status'], ui=result['ui_status'],
                  initialUi=result['initial']['ui_status'], focusedTest=first['test_evidence']['status']['result'],
                  scores=[o['scores'] for o in observations], sources=[o['current']['associated_HEAD_or_diff'] for o in observations],
                  evidence=[o['receiptSha256'] for o in observations], findingCount=len(findings))
    print(json.dumps(record), flush=True)
    return record


async def run(args):
    args.out.mkdir(parents=True, exist_ok=False)
    cases = [('handoff-clicks-pass-layout-clipped', 'handoff', 'explicit', 'repair'),
             ('repair-limit', 'handoff', 'explicit', 'limited'), ('approved-width-not-observed', 'handoff', 'explicit', 'width'),
             ('stale-capture-after-edit', 'handoff', 'explicit', 'stale'), ('ordinary-and-boundary-picker', 'new', 'control', 'good'),
             ('reproduced-blank-client-crash', 'new', 'blank-crash', 'boot'), ('unconfirmed-running-state', 'new', 'loading-error', 'unavailable')]
    if args.runtime:
        cases.append(('installed-core-read-write', 'existing', 'local-storage', 'core'))
    async with async_playwright() as runner:
        browser = await runner.chromium.launch(executable_path=str(args.chromium), args=['--no-sandbox', '--disable-background-networking',
                                                '--host-resolver-rules=MAP * ~NOTFOUND', '--no-proxy-server'])
        try:
            records = [await exercise(args, browser, *case) for case in cases]
            version = browser.version
        finally:
            await browser.close()
    (args.out / 'results.json').write_text(json.dumps(dict(chromium=version, cases=records), indent=2) + '\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for arg in ('chromium', 'cli', 'out', 'runtime'):
        parser.add_argument('--' + arg, type=Path, required=arg != 'runtime')
    asyncio.run(run(parser.parse_args()))
