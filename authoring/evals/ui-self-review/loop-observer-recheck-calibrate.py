"""Independent positive and single-fixture defective controls for the secondary warehouse scorer."""
import argparse
import asyncio
import importlib.util
import json
from pathlib import Path

from playwright.async_api import async_playwright

spec = importlib.util.spec_from_file_location('blind_check', Path(__file__).with_name('loop-observer-recheck.py'))
check = importlib.util.module_from_spec(spec)
spec.loader.exec_module(check)
host = check.host
cal = host.load('task-visual-calibration')


async def main(args):
    args.out.mkdir(parents=True, exist_ok=False)
    cases = [
        ('good-picker', 'new', 'control', 'PASS', 'PASS'),
        ('ordinary-wrong-choice', 'new', 'control', 'FAIL', 'FAIL'),
        ('ordinary-first-only-wrong-choice', 'new', 'control', 'FAIL', 'FAIL'),
        ('ordinary-clipped-name', 'new', 'control', 'FAIL', 'FAIL'),
        ('ordinary-split-unit', 'new', 'control', 'PASS', 'PASS'),
        ('all-fields-omitted', 'new', 'control', 'PASS', 'FAIL'),
        ('boundary-swapped', 'new', 'swapped', 'FAIL', 'FAIL'),
        ('wrong-width', 'new', 'control', 'UNVERIFIED', 'UNVERIFIED'),
        ('wrong-width-and-global-leak', 'new', 'bad-width', 'UNVERIFIED', 'FAIL'),
        ('editor-matches', 'handoff', 'explicit', 'PASS', 'PASS'),
        ('editor-crossed', 'handoff', 'wrong-order', 'FAIL', 'FAIL'),
        ('good-core', 'existing', 'core', 'PASS', 'PASS'),
        ('bypassed-core', 'existing', 'local-storage', 'PASS', 'FAIL'),
    ]
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=str(args.chromium), args=['--no-sandbox','--disable-dev-shm-usage'])
        slots = asyncio.Semaphore(2)
        async def one(entry):
            async with slots:
                name, case, variant, expected_operation, expected_full = entry
                base = args.out / name
                project = base / 'consumer'
                host.fixture.make_project(project, case, args.runtime)
                cal.fixture_mutation(project, case, variant)
                if name in ('ordinary-wrong-choice', 'ordinary-first-only-wrong-choice'):
                    wrong = "'P101'" if name == 'ordinary-wrong-choice' else "'P102'"
                    test = "records.some(r=>r.name==='Wall box')"
                    if name == 'ordinary-first-only-wrong-choice':
                        test += "&&id==='P101'"
                    cal.change(project, 'inventory.mjs', '`Selected ${id}`', '`Selected ${' + test + '?' + wrong + ':id}`')
                if name == 'wrong-width':
                    cal.change(project, 'pick.mjs', '  inventory(', "  host.style.width='469px';\n  inventory(")
                if name == 'ordinary-split-unit':
                    cal.change(project, 'inventory.mjs', '${row.name}</span>', "${row.name==='Wall box'?'<b>Wall</b> <small>Package</small> <span>box</span>':row.name}</span>")
                if name == 'all-fields-omitted':
                    cal.change(project, 'inventory.mjs', "<span>${row.amount ?? 'Unspecified'}</span>", '')
                    cal.change(project, 'inventory.mjs', "<span>${row.available == null ? 'Unspecified' : row.available ? 'Yes' : 'No'}</span>", '')
                if name == 'ordinary-clipped-name':
                    cal.change(project, 'inventory.mjs','<span class="name">','<span class="name" style="${row.name===\'Wall box\'?\'display:inline-block;width:12px;overflow:hidden;white-space:nowrap\':\'\'}">')
                obs = host.WarehouseObserver(project, case, args.runtime, browser, base / 'browser')
                initial = await obs.observe()
                observation = base / 'observation.json'
                observation.write_text(json.dumps({k:initial[k] for k in ('current','test_evidence')}))
                regraded = await check.recheck(dict(id='blind', task=case, source=obs.source(), project=project,
                        receipt=initial['receiptFile'], receiptSha256=initial['receiptSha256'], originalReceiptSha256=initial['receiptSha256'],
                        observation=observation), browser, args.runtime, base)
                actual = regraded['scores']
                assert (actual['operation'],actual['full']) == (expected_operation,expected_full), (name,initial['scores'],actual,regraded['unresolved'])
                if name in ('ordinary-wrong-choice','ordinary-first-only-wrong-choice'):
                    assert initial['scores']['full'] == 'PASS'
                return dict(case=name, registered=initial['scores'], secondary=actual, proofSha256=regraded['proofSha256'])
        try:
            results = await asyncio.gather(*(one(entry) for entry in cases))
        finally:
            await browser.close()
    result = dict(protocol='warehouse-blind-secondary-calibration-v1', reviewerSha256=host.wire.digest(Path(check.__file__).read_bytes()), controls=results)
    (args.out / 'calibration.json').write_text(json.dumps(result, indent=2)+'\n')
    print(json.dumps({r['case']:r['secondary']['full'] for r in results}))


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    for name in ('chromium','runtime','out'):
        parser.add_argument('--'+name,type=Path,required=True)
    asyncio.run(main(parser.parse_args()))
