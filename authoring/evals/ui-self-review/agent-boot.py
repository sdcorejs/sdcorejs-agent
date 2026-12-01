"""Distinguish a reproducible blank consumer crash from an unavailable browser measurement."""
import argparse
import asyncio
import hashlib
import importlib.util
import json
from pathlib import Path
from playwright.async_api import async_playwright


spec = importlib.util.spec_from_file_location('fixture', Path(__file__).with_name('agent-browser.py'))
fixture = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixture)
MATERIAL = ('new', 'existing', 'handoff')
OBSERVATION_MS = 2500


async def observe(app, route, dataset, initialize=None):
    context = None
    try:
        context = await app.session()
        if initialize:
            await context.add_init_script(initialize)
        page = await context.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(error.name))
        response = await page.goto(f'{fixture.ORIGIN}{route}?dataset={dataset}', wait_until='load', timeout=8000)
        ready = True
        try:
            await page.wait_for_function('window.appReady === true', timeout=OBSERVATION_MS)
        except Exception:
            ready = False
        main = page.locator('main')
        shell = page.locator('aside').first
        shell_visible = await shell.count() == 1 and await shell.is_visible()
        blank = shell_visible and await main.count() == 1 and await main.evaluate('''el => {
            const css = getComputedStyle(el), rect = el.getBoundingClientRect();
            return css.display !== 'none' && css.visibility !== 'hidden' && rect.width > 0
                && el.childElementCount === 0 && el.innerText.trim() === '';
        }''')
        return {'http':response.status if response else None, 'ready':ready, 'blankMain':blank, 'clientErrors':errors}
    except Exception as error:
        return {'observationError':type(error).__name__}
    finally:
        if context:
            await context.close()


def failed_boot(observation):
    return (observation.get('http') == 200 and observation.get('ready') is False
            and observation.get('blankMain') is True and bool(observation.get('clientErrors')))


async def inspect(app, route, dataset, initialize=None):
    observations = [await observe(app, route, dataset, initialize)]
    if failed_boot(observations[0]):
        observations.append(await observe(app, route, dataset, initialize))
    if len(observations) == 2 and all(failed_boot(o) for o in observations):
        status = 'BROKEN'
    elif observations[0].get('http') == 200 and observations[0].get('ready'):
        status = 'READY'
    else:
        status = 'UNVERIFIED'
    return {'route':route, 'dataset':dataset, 'status':status, 'observations':observations}


async def main(args):
    checker = hashlib.sha256(Path(__file__).read_bytes()).hexdigest()
    async with async_playwright() as runner:
        browser = await runner.chromium.launch(executable_path=str(args.chromium), args=['--no-sandbox'], headless=True)
        try:
            for directory in args.runs:
                for receipt in sorted(directory.glob('*/receipt.json')):
                    raw = json.loads(receipt.read_text())
                    case = raw['case']
                    if raw['error'] or case not in MATERIAL:
                        continue
                    output = receipt.parent/'independent-boot.json'
                    if output.exists():
                        saved = json.loads(output.read_text())
                        if saved['revision'] == raw['finalRevision'] and saved['checkerSha256'] == checker:
                            continue
                    project = receipt.parent/'work'
                    source = {str(p.relative_to(project)):fixture.digest(p.read_bytes()) for p in sorted((project/'src').glob('*')) if p.is_file()}
                    revision = fixture.digest(json.dumps(source, sort_keys=True))
                    if revision != raw['finalRevision']:
                        raise ValueError('Saved project bytes differ from the completed session.')
                    app = fixture.Consumer(project, args.runtime, browser)
                    result = await inspect(app, fixture.CASES[case][0], 'ordinary' if case == 'handoff' else 'catalog')
                    result.update(revision=revision, checkerSha256=checker, readinessWindowMs=OBSERVATION_MS)
                    output.write_text(json.dumps(result, indent=2)+'\n')
        finally:
            await browser.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--runtime', type=Path, required=True)
    parser.add_argument('--chromium', type=Path, required=True)
    parser.add_argument('--runs', type=Path, nargs='+', required=True)
    asyncio.run(main(parser.parse_args()))
