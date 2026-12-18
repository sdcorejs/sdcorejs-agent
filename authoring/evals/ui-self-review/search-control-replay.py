"""Replay one finished inventory toolbar in fresh Chromium, without model calls."""
import argparse
import asyncio
import base64
import importlib.util
import json
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageChops
from playwright.async_api import Error as BrowserError, async_playwright

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('toolbar', HERE / 'search-control-agent.py')
case = importlib.util.module_from_spec(spec)
spec.loader.exec_module(case)

# Locate the visible field and magnifier by their geometry, independently of actor class names.
PARTS = """input => {
  const ancestors = [];
  for (let e = input; e && e.tagName !== 'MAIN'; e = e.parentElement) ancestors.push(e);
  const surface = ancestors.find(e => {
    const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    const pill = v => v.endsWith('%') ? parseFloat(v) >= 48 : parseFloat(v) >= r.height / 2 - 1;
    return r.width >= r.height * 2 && r.height >= 14 && r.height <= 80 &&
      [s.borderTopLeftRadius,s.borderBottomLeftRadius,s.borderTopRightRadius,s.borderBottomRightRadius].every(pill);
  });
  if (!surface) return {input};
  const box = surface.getBoundingClientRect();
  const scope = surface.parentElement;
  const icon = [...scope.querySelectorAll('svg, img, i, span, [aria-hidden=true]')].find(e => {
    const r = e.getBoundingClientRect();
    return e !== surface && e.checkVisibility() && r.width >= 5 && r.height >= 5 &&
      r.width <= box.height && r.height <= box.height * 0.85 && r.left >= box.left &&
      r.right <= box.left + box.width * 0.3 && r.top >= box.top && r.bottom <= box.bottom;
  });
  return {input, surface, icon};
}"""


async def locate_background_icon(parts, page, resting, options, folder):
    style = await parts.evaluate("""p => {
      const e = p.input, s = getComputedStyle(e);
      if (p.icon || p.surface !== e || !s.backgroundImage.startsWith('url(') || s.backgroundRepeat.includes(',')) return null;
      return e.getBoundingClientRect().toJSON();
    }""")
    if not style:
        return None
    # Remove only the image on a separate copy. The scored page keeps its original paint throughout Tab.
    copy = await page.context.new_page()
    try:
        await copy.goto(page.url, wait_until='load')
        await copy.wait_for_function('window.appReady === true', timeout=2500)
        original = await copy.screenshot(**options)
        await copy.locator(case.FIELD).evaluate("e => e.style.setProperty('background-image', 'none', 'important')")
        without = await copy.screenshot(path=folder / 'without-background-image.png', **options)
    finally:
        await copy.close()
    box = tuple(round(style[k]) for k in ('left', 'top', 'right', 'bottom'))
    scored, before, after = (Image.open(BytesIO(png)).convert('RGB').crop(box) for png in (resting, original, without))
    if ImageChops.difference(scored, before).getbbox():
        return {'matchedBeforeRemoval': False}
    ink = ImageChops.difference(before, after).point(lambda d: 255 if d >= 16 else 0).getbbox()
    if ink:
        rect = [box[0] + ink[0], box[1] + ink[1], ink[2] - ink[0], ink[3] - ink[1]]
        await parts.evaluate("""(p, rect) => { p.icon = {
          getBoundingClientRect: () => new DOMRect(...rect),
          checkVisibility: opts => p.input.checkVisibility(opts)
        }; }""", rect)
    return {'matchedBeforeRemoval': True, 'changedInkBox': rect if ink else None,
            'withoutImageSha256': case.wire.digest(without)}


def actor_focus(folder, source):
    receipt = folder / 'receipt.json'
    if not receipt.exists():
        return []
    record = json.loads(receipt.read_bytes())
    if record['source'] != source:
        raise ValueError('Final source differs from the recorded actor revision.')
    if not record['requests']:
        return []
    calls = {r['payloadSha256']: r['n'] for r in record['requests']}
    received = [json.loads(line) for line in (folder / 'provider.jsonl').read_text().splitlines()]
    evidence = []
    for event in record['events']:
        active = event.get('activeControl', {})
        if not (event['tool'] == 'browse' and event['source'] == source and event.get('appReady')
                and active.get('search') and active.get('focusVisible') and active.get('reachedByTab')):
            continue
        capture = folder / event['capture']
        if case.sha(capture) != event['image']:
            raise ValueError('Actor capture changed.')
        turns = [calls[r['payloadSha256']] for r in received if 'receivedImageSha256' in r
                 and calls.get(r['payloadSha256'], 0) > event['turn'] and event['image'] in r['receivedImageSha256']
                 and event['callId'] in r['receivedBrowseCalls']]
        if turns:
            evidence.append({'capture': capture.name, 'sha256': event['image'], 'receivedOnTurn': min(turns)})
    return evidence


async def native_input_focus(app, context, folder, options):
    page = await app.open_page(context, case.ROUTE, 'ordinary')
    try:
        field = page.locator('input[name=pick-quantity][type=number]')
        if await field.count() != 1:
            return None
        resting = await page.screenshot(**options)
        reached = False
        for _ in range(12):
            await page.keyboard.press('Tab')
            reached = await field.evaluate('e => e === document.activeElement && e.matches(":focus-visible") && window.toolbarKeyboardFocus()')
            if reached:
                break
        focused = await page.screenshot(path=folder / 'native-tab.png', **options)
        box = await field.bounding_box()
        # Count changed pixels outside the native input. Ignore its text, caret and steppers.
        x, y, width, height = (round(box[key]) for key in ('x', 'y', 'width', 'height'))
        margin = 6
        region = (x - margin, y - margin, x + width + margin, y + height + margin)
        images = [Image.open(BytesIO(png)).convert('RGB').crop(region) for png in (resting, focused)]
        indicator = ImageChops.difference(*images)
        indicator.paste((0, 0, 0), (margin, margin, width + margin, height + margin))
        red, green, blue = indicator.split()
        maximum = ImageChops.lighter(ImageChops.lighter(red, green), blue)
        changed = sum(maximum.histogram()[16:])
        return {'visible': reached and changed >= width, 'changedPixels': changed,
                'indicatorSha256': case.wire.digest(indicator.tobytes())}
    finally:
        await page.close()


def registered_probe(project, probe):
    callback = case.pixel_probe(probe)
    registration = project.parent.parent / 'registration.json'
    if registration.is_file():
        record = json.loads(registration.read_bytes())
        # Published 1.1.5 receipts predate callback preregistration.
        if 'probeCallbackSha256' in record and (
                record['probeCallbackSha256'] != case.wire.digest(callback) or
                record['probeFileSha256'] != case.sha(probe) or
                record['inputs']['search-control-replay.py'] != case.sha(Path(__file__))):
            raise ValueError('Replay source or browser probe differs from preregistration.')
    return callback


async def run(args):
    pixel_probe = registered_probe(args.project, args.probe)
    args.out.mkdir(parents=True, exist_ok=False)
    source = case.revision(args.project)
    report = {'source': source, 'probeSha256': case.wire.digest(pixel_probe), 'actorFocus': actor_focus(args.project.parent, source)}
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=str(args.chromium),
            args=['--no-sandbox', '--disable-dev-shm-usage'], env=case.editor.old.shell_env())
        app = case.Toolbar(args.project, args.project, browser)
        context = await app.session()
        try:
            try:
                report['functional'] = await app.test()
            except BrowserError as exc:
                report['functional'] = {'error': case.editor.old.gui.sanitized(exc)}
            page = await app.open_page(context, case.ROUTE, 'ordinary')
            field = page.locator(case.FIELD)
            options = {'caret': 'hide', 'scale': 'css', 'animations': 'disabled'}
            neighbor = await native_input_focus(app, context, args.out, options)
            if neighbor:
                report['nativeInputFocus'] = neighbor
            resting = await page.screenshot(path=args.out / 'rest.png', **options)
            report.update(restSha256=case.wire.digest(resting), browser=browser.version, fieldCount=await field.count())
            if report['fieldCount'] != 1:
                report['focusResult'] = 'FAIL: expected one search field'
            else:
                parts = await field.evaluate_handle(PARTS)
                background = await locate_background_icon(parts, page, resting, options, args.out)
                if background:
                    report['backgroundIcon'] = background
                for _ in range(12):
                    await page.keyboard.press('Tab')
                    if await field.evaluate('e => document.activeElement === e && window.toolbarKeyboardFocus()'):
                        break
                focused = await page.screenshot(path=args.out / 'tab.png', **options)
                report['focusSha256'] = case.wire.digest(focused)
                status = await parts.evaluate('p => ({surface: !!p.surface, icon: !!p.icon, active: p.input.matches(":focus-visible") && document.activeElement === p.input && window.toolbarKeyboardFocus()})')
                if not status['active']:
                    report['focusResult'] = 'FAIL: field never received keyboard focus'
                elif not status['surface'] or not status['icon']:
                    report['focusResult'] = 'UNVERIFIED: inspect captures for another rendering of the field or icon'
                else:
                    measure = 'async ({parts, restingPng, focusedPng}) => (' + pixel_probe + ')({...parts, restingPng, focusedPng})'
                    detail = await page.evaluate(measure, {'parts': parts, 'restingPng': base64.b64encode(resting).decode(),
                                                           'focusedPng': base64.b64encode(focused).decode()})
                    report['measurement'] = detail
                    report['focusResult'] = 'PASS' if all(detail[k] for k in ('keyboardFocus', 'followsSurface', 'geometryUsable')) else 'FAIL'
        except BrowserError as exc:
            report['focusResult'] = 'UNVERIFIED: browser measurement unavailable'
            report['observationError'] = case.editor.old.gui.sanitized(exc)
        finally:
            await context.close()
            await browser.close()
    case.editor.dump(args.out / 'replay.json', report)
    print(report['focusResult'])


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--project', type=Path, required=True, help='The completed cell work directory')
    parser.add_argument('--out', type=Path, required=True, help='A new directory for the replay')
    parser.add_argument('--probe', type=Path, default=HERE / 'browser-probes.mjs')
    parser.add_argument('--chromium', type=Path, required=True)
    asyncio.run(run(parser.parse_args()))
