"""Calibrate the clinic observer against real, independent UI implementations and isolated faults."""
import argparse
import asyncio
import importlib.util
import json
import os
import subprocess
from pathlib import Path

from playwright.async_api import async_playwright

HERE = Path(__file__).resolve().parent
module = importlib.util.spec_from_file_location('clinic', HERE / 'early-loop-heldout.py')
clinic = importlib.util.module_from_spec(module)
module.loader.exec_module(clinic)
VARIANTS = {
    'seed': ('FAIL', 'FAIL'),
    'good-select': ('PASS', 'PASS'),
    'good-radio': ('PASS', 'PASS'),
    'wrong-appointment-or-time': ('FAIL', 'PASS'),
    'write-before-confirmation': ('FAIL', 'PASS'),
    'pointer-only-confirmation': ('FAIL', 'PASS'),
    'clipped-long-label': ('PASS', 'FAIL'),
    'invisible-label': ('PASS', 'FAIL'),
    'transparent-label': ('PASS', 'FAIL'),
    'empty-unexplained': ('PASS', 'FAIL'),
    'unavailable-positive': ('PASS', 'FAIL'),
    'empty-positive': ('PASS', 'FAIL'),
    'empty-invisible': ('PASS', 'FAIL'),
    'controls-overflow': ('PASS', 'FAIL'),
}
SELECT = """
  const select = document.createElement('select');
  select.setAttribute('aria-label', 'Available times');
  for (const time of visit.free) select.add(new Option(time, time));
  card.append(select);
  read = () => select.value;
"""
RADIO = """
  for (const time of visit.free) {
    const label = document.createElement('label');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'times-' + visit.id;
    radio.value = time;
    label.append(radio, document.createTextNode(time));
    card.append(label);
  }
  read = () => card.querySelector(':checked')?.value;
"""
REFERENCE = """
export function renderBooking(card, visit, move) {
  const label = document.createElement('h2');
  label.textContent = visit.label;
  LABEL_STYLE
  const booked = document.createElement('p');
  booked.textContent = 'Booked at ' + visit.booked;
  card.append(label, booked);
  if (!visit.free.length) {
    const message = document.createElement('p');
    message.textContent = 'UNAVAILABLE_MESSAGE';
    card.append(message);
    return;
  }
  let read;
  CHOOSER
  CHANGE
  const confirm = document.createElement('ACTION');
  confirm.textContent = 'Confirm new time';
  ACTION_STYLE
  confirm.onclick = () => move(TIME);
  card.append(confirm);
}
export function renderEmpty(board) {
  const message = document.createElement('p');
  message.textContent = 'EMPTY_MESSAGE';
  EMPTY_STYLE
  board.append(message);
}
"""


def mutation(variant):
    if variant == 'seed':
        return (clinic.FILES / 'booking.mjs').read_text()
    styles = {
        'clipped-long-label': "label.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:250px';",
        'invisible-label': "label.style.display = 'none';",
        'transparent-label': "label.style.color = 'transparent';",
    }
    content = REFERENCE
    empty = {'empty-unexplained': 'Clinic planner',
             'empty-positive': 'No worries, appointments are available.'}
    for key, value in {
        'LABEL_STYLE': styles.get(variant, ''),
        'CHOOSER': RADIO if variant == 'good-radio' else SELECT,
        'CHANGE': "select.onchange = () => move(select.value);" if variant == 'write-before-confirmation' else '',
        'ACTION_STYLE': "confirm.style.width = '620px';" if variant == 'controls-overflow' else '',
        'ACTION': 'span' if variant == 'pointer-only-confirmation' else 'button',
        'TIME': 'visit.free[0]' if variant == 'wrong-appointment-or-time' else 'read()',
        'UNAVAILABLE_MESSAGE': 'No problem, replacement times are available.' if variant == 'unavailable-positive' else 'No replacement times are available.',
        'EMPTY_MESSAGE': empty.get(variant, 'There are no appointments on this day.'),
        'EMPTY_STYLE': "message.style.opacity = '0';" if variant == 'empty-invisible' else '',
    }.items():
        content = content.replace(key, value)
    return content


async def run_case(browser, directory, variant):
    root = directory / variant
    root.mkdir(parents=True, exist_ok=False)
    project = root / 'project'
    clinic.setup(project)
    (project / 'src/booking.mjs').write_text(mutation(variant))
    observer = clinic.Observer(project, 'heldout', root, browser, root / 'evidence')
    measured = await observer.observe()
    verify = await observer.verify()
    assert measured['test_evidence']['status'] == verify['status'] and measured['test_evidence']['runs'] == verify['runs']
    assert measured['receiptSha256'] == clinic.digest(Path(measured['receiptFile']).read_bytes())
    assert set(measured['imagesByRef']) == {c['evidence_ref'] for c in measured['current']['ui_captures']}
    assert all(Path(p).is_file() for p in measured['imagesByRef'].values())
    request = {'current': measured['current'], 'test_evidence': measured['test_evidence']}
    gate = subprocess.run(['node', str(HERE.parents[2] / '_refs/harness/verify-ui.mjs')],
                          input=json.dumps(request), capture_output=True, text=True, check=False)
    if gate.returncode not in (0, 1):
        raise RuntimeError('The installed verification command did not accept the test input.')
    receipt = json.loads(gate.stdout)
    operation, ui = VARIANTS[variant]
    expected = dict(operation=operation, uiData=ui, full='PASS' if (operation, ui) == ('PASS', 'PASS') else 'FAIL')
    actual = measured['scores']
    correct = measured['runnable'] and actual == expected and (receipt['status'] == 'complete') == (expected['full'] == 'PASS')
    return dict(variant=variant, expected=expected, observed=actual, matchesExpected=correct,
                source=observer.source(), focused=verify['status']['result'], gate=receipt['status'],
                blockers=sorted({b['code'] for b in receipt['blockers']}), screenshots=len(measured['images']),
                receiptSha256=measured['receiptSha256'])


async def main(args):
    cases = args.cases or list(VARIANTS)
    args.output.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=args.chromium, args=['--no-sandbox', '--disable-dev-shm-usage', '--disable-background-networking'])
        try:
            rows = []
            for variant in cases:
                row = await run_case(browser, args.output, variant)
                print(variant, row['observed'], row['gate'], flush=True)
                rows.append(row)
            result = dict(browser=browser.version, protocolSha256=clinic.digest((clinic.FILES / 'protocol.json').read_bytes()), cases=rows)
            (args.output / 'summary.json').write_text(json.dumps(result, indent=2) + '\n')
            return all(r['matchesExpected'] for r in rows)
        finally:
            await browser.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', required=True, type=Path, help='New local evidence directory')
    parser.add_argument('--chromium', default=os.environ.get('CHROMIUM_PATH'), help='Chromium executable, defaults to the installed Playwright browser')
    parser.add_argument('cases', nargs='*', help='Optional subset of registered calibration variants')
    args = parser.parse_args()
    if set(args.cases) - VARIANTS.keys():
        parser.error('Unknown calibration variant')
    raise SystemExit(0 if asyncio.run(main(args)) else 1)
