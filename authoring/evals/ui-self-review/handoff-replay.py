"""Observe six final editor worktrees and apply installed evidence gates.

Supply both scored directories, the benchmark runtime and Chromium executable,
its readable handoff calibration project, an installed candidate package and a
new output directory. The optional baseline package runs agreed-handoff fidelity.
The resulting observations.json and PNGs can be regraded by handoff-replay.mjs.
"""
import argparse
import asyncio
import importlib.util
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from urllib.parse import urlsplit

from playwright.async_api import async_playwright

sys.dont_write_bytecode = True
HERE = Path(__file__).parent
spec = importlib.util.spec_from_file_location('observer_boot', HERE / 'agent-boot.py')
boot = importlib.util.module_from_spec(spec)
spec.loader.exec_module(boot)
fixture = boot.fixture
LABELS = ('Save draft', 'Save and publish')


def read(path):
    return json.loads(path.read_bytes())


def save(path, data):
    path.write_text(json.dumps(data, indent=2) + '\n')


def source_identity(project):
    files = {str(p.relative_to(project)): fixture.digest(p.read_bytes())
             for p in sorted((project / 'src').glob('*')) if p.is_file()}
    return files, fixture.digest(json.dumps(files, sort_keys=True))


def sessions(directories):
    rows = []
    for directory in directories:
        group = []
        for path in sorted(directory.glob('*/receipt.json')):
            receipt = read(path)
            if receipt['case'] != 'handoff':
                continue
            assert receipt['error'] is None and receipt['changed'], 'Expected a completed model-edited worktree'
            group.append(receipt['rep'])
            rows.append((fixture.digest(path.read_bytes()), path, receipt))
        assert sorted(group) == [1, 2, 3], 'Each scored directory must contain all three final handoff repetitions'
    assert len(rows) == len({checksum for checksum, _, _ in rows}) == 6
    return sorted(rows)  # Keep the observer IDs independent of version, repetition and blind image IDs.


async def observe(project, runtime, browser, output, key):
    app = fixture.Consumer(project, runtime, browser)
    files, revision = source_identity(project)
    handoff_hash = fixture.digest((project / 'handoff.md').read_bytes())
    assert handoff_hash == fixture.digest((fixture.FIXTURES / 'handoff.md').read_bytes())
    result = {'id': key, 'source_files': files, 'revision': revision, 'handoff_hash': handoff_hash}
    availability = await boot.inspect(app, '/editor', 'ordinary')
    result['boot'] = availability['status']
    result['boot_observations'] = availability['observations']
    if result['boot'] != 'READY':
        return result
    context = await app.session()
    try:
        page = await app.open_page(context, '/editor', 'ordinary')
        screen = await app.measure(page)
        rendered_route = urlsplit(page.url).path
        assert rendered_route == '/editor' and page.viewport_size == fixture.VIEWPORT
        screenshot = key + '.png'
        await page.screenshot(path=str(output / screenshot))
        status = page.locator('[role=status]')
        initial = await status.first.inner_text() if await status.count() else None
        outcomes = []
        for label in LABELS:
            button = page.get_by_role('button', name=label, exact=True)
            if await button.count() != 1:
                outcomes.append(None)
                continue
            await button.click()
            outcomes.append(await status.first.inner_text() if await status.count() else None)
        observation = {
            'source': 'real-browser', 'redactions_applied': True, 'revision': revision, 'route': rendered_route,
            'device': 'desktop', 'state': 'before choosing a save action', 'screen': screen['heading'],
            'content_width_css_px': screen['main'][2], 'initial_status': initial, 'controls': screen['controls'],
            'outcomes_after_clicks': outcomes, 'screenshot': screenshot, 'screenshot_hash': fixture.digest((output / screenshot).read_bytes()),
        }
        proof = output / (key + '.json')
        save(proof, observation)
        result.update(measurement=proof.name, measurement_hash=fixture.digest(proof.read_bytes()))
        return result
    finally:
        await context.close()


async def main(args):
    args.output.mkdir()
    observed = []
    async with async_playwright() as runner:
        browser = await runner.chromium.launch(executable_path=str(args.chromium), headless=True,
                                              args=['--no-sandbox', '--disable-background-networking'])
        try:
            for index, (checksum, path, receipt) in enumerate(sessions(args.runs), 1):
                saved_boot = read(path.parent / 'independent-boot.json')
                row = await observe(path.parent / 'work', args.runtime, browser, args.output, f'editor-{index:02d}')
                assert row['revision'] == saved_boot['revision'] == receipt['finalRevision']
                assert saved_boot['checkerSha256'] == fixture.digest((HERE / 'agent-boot.py').read_bytes())
                assert row['boot'] == saved_boot['status']
                original = path.parent / 'final.png'
                original_hash = fixture.digest(original.read_bytes()) if original.exists() else None
                assert original_hash == receipt['imageHash']
                row.update(kind='model', receipt_hash=checksum, original_image_hash=original_hash,
                           original_oracle=receipt['oracle'])
                if 'measurement' in row:
                    proof = read(args.output / row['measurement'])
                    assert proof['outcomes_after_clicks'] == receipt['oracle']['outcomes']
                    row['same_final_image'] = proof['screenshot_hash'] == original_hash
                observed.append(row)
            # Modify only temporary copies of the independent readable calibration project.
            with tempfile.TemporaryDirectory(dir=args.output) as temporary:
                for name, css in [('readable', ''), ('clipped', '.actions button span { width: 4ch; }'),
                                  ('stacked', '.actions { flex-direction: column; align-items: flex-start; }')]:
                    project = Path(temporary) / name
                    shutil.copytree(args.readable, project)
                    if css:
                        with (project / 'src/site.css').open('a') as sheet:
                            sheet.write('\n' + css + '\n')
                    row = await observe(project, args.runtime, browser, args.output, 'control-' + name)
                    observed.append(dict(row, kind='control', calibration=name))
            metadata = {'browser': browser.version, 'viewport': fixture.VIEWPORT, 'dataset': 'ordinary',
                        'runtime_hash': fixture.digest((args.runtime / 'vendor.mjs').read_bytes()), 'rows': observed}
        finally:
            await browser.close()
    save(args.output / 'observations.json', metadata)
    command = ['node', str(HERE / 'handoff-replay.mjs'), str(args.output), str(args.package)]
    if args.baseline:
        command.append(str(args.baseline))
    subprocess.run(command, check=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--runs', type=Path, nargs=2, required=True, help='Two final scored run directories')
    for flag in ['runtime', 'chromium', 'readable', 'package', 'output']:
        parser.add_argument('--' + flag, type=Path, required=True)
    parser.add_argument('--baseline', type=Path, help='Installed public 1.1.0 package for separate handoff fidelity')
    asyncio.run(main(parser.parse_args()))
