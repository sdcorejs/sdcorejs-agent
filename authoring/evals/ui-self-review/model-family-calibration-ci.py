"""Run the registered controls with a font-portable synthetic catalog, preserving the scored grader."""
import argparse
import asyncio
import importlib.util
import json
from pathlib import Path
from unittest.mock import patch

from playwright.async_api import async_playwright

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('family_calibration', HERE / 'model-family-grade-calibrate.py')
historical = importlib.util.module_from_spec(spec)
spec.loader.exec_module(historical)
warehouse = historical.warehouse


def portable_warehouse(project, case, variant, runtime):
    warehouse(project, case, variant, runtime)
    if case == 'new':
        # The identifier and full name share the first line. Each data field has its own cell below.
        with (project / 'src/site.css').open('a') as css:
            css.write('\nmain [data-key] { grid-template-columns: repeat(3, minmax(0, 1fr)); }\n'
                      'main [data-key] .name { grid-column: 2 / -1; }\n')


async def font_control(font, args, grade, browser):
    folder = args.output / 'fonts' / font.replace(' ', '-')
    project = folder / 'project'
    portable_warehouse(project, 'new', 'stock', args.runtime)
    # Change the rendered picker's typeface only. The scored neighboring route retains its baseline.
    historical.load('task-visual-calibration').change(
        project, 'pick.mjs', '  inventory(', f'  host.style.fontFamily = "{font}";\n  inventory(')
    consumer = grade.Consumer(project, args.runtime, browser)
    context = await consumer.session()
    try:
        page = await consumer.open_page(context, '/pick', 'catalog')
        cdp = await context.new_cdp_session(page)
        await cdp.send('DOM.enable')
        await cdp.send('CSS.enable')
        root = (await cdp.send('DOM.getDocument'))['root']['nodeId']
        node = (await cdp.send('DOM.querySelector', {'nodeId': root, 'selector': 'main [data-key] .name'}))['nodeId']
        fonts = (await cdp.send('CSS.getPlatformFontsForNode', {'nodeId': node}))['fonts']
        rendered = [entry['familyName'] for entry in fonts if entry['glyphCount'] > 0]
    finally:
        await context.close()
    result = await grade.grade_subject('new', project, args.runtime, browser, folder / 'grade', grade.clinic.revision(project))
    observed = result['scores']['full'] if font in rendered else 'FONT_UNAVAILABLE'
    print('full new catalog', font, observed, 'painted with', rendered, flush=True)
    return dict(task='new', control=font, expected='PASS', observed=observed, renderedFonts=rendered, measured=result)


async def main(args):
    grade = historical.load('model-family-grade')
    summary = args.output / 'summary.json'
    historical_error = None
    try:
        # The original calibrator takes its fixture builder from its own module.
        with patch.object(historical, 'warehouse', portable_warehouse):
            await historical.main(argparse.Namespace(**vars(args), full=True, original=False))
    except SystemExit as error:
        if not summary.is_file():
            raise
        historical_error = error

    report = json.loads(summary.read_bytes())
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=args.chromium, args=['--no-sandbox', '--disable-dev-shm-usage'])
        try:
            report['fontControls'] = [await font_control(font, args, grade, browser) for font in ('DejaVu Sans', 'Liberation Sans')]
        finally:
            await browser.close()
    report['fixture'] = 'New-screen controls use two-row catalog cards and the registered mutations and grader.'
    report['sourceSha256'] = {name: grade.file_hash(HERE / name) for name in
                              ('model-family-grade.py', 'model-family-grade-calibrate.py', Path(__file__).name)}
    failed = [row for row in report['rows'] + report['full'] + report['fontControls'] if row['expected'] != row['observed']]
    for row in failed:
        case, variation = row['task'], row['control']
        folder = args.output / 'e2e' / f'{case}-{variation}'
        if 'renderedFonts' in row:
            folder = args.output / 'fonts' / variation.replace(' ', '-')
        details = {'checks': row['measured'].get('unresolved') or row['measured']}
        recheck = folder / 'grade/recheck/recheck.json'
        if 'proofSha256' in row['measured'] and recheck.is_file():
            sources = json.loads(recheck.read_bytes()).get('sources', [])
            details['sourceFindings'] = [item for item in sources if item['outcome'] != 'pass']
        row['diagnostics'] = details
        print(f"{row['task']}/{row['control']} expected {row['expected']}, observed {row['observed']}: "
              f"{json.dumps(details)[:2000]} (see {summary})", flush=True)
    grade.write(summary, report)
    if failed or historical_error:
        raise SystemExit(f'{len(failed)} calibration expectations mismatched (see {summary})')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path)
    parser.add_argument('--runtime', required=True, type=Path)
    parser.add_argument('--chromium', required=True)
    asyncio.run(main(parser.parse_args()))
