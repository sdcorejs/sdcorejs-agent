"""Repair actor's browser. Return the actual app, ordinary browser diagnostics and a saved viewport."""
import asyncio
import re
from urllib.parse import urlencode


def sanitized(message):
    text = str(message).split('Call log:', 1)[0]
    text = re.sub(r'file://\S+|/(?:tmp|home|workspace|opt|usr|var)/\S+', '[local file]', text)
    text = re.sub(r'\bsk-[A-Za-z0-9_-]{12,}', '[redacted credential]', text)
    return text[:420]


async def inspect(app, context, route, dataset, steps, image):
    if route not in ('/pick', '/orders', '/requests', '/editor', '/help') or dataset not in ('ordinary', 'catalog', 'empty'):
        raise ValueError('Use a public fixture route and dataset.')
    page = await context.new_page()
    errors = []
    page.on('pageerror', lambda err: errors.append({'type': 'pageerror', 'message': sanitized(err.message)}))
    page.on('console', lambda msg: errors.append({'type': msg.type, 'message': sanitized(msg.text)}) if msg.type in ('error', 'warning') else None)
    page.set_default_timeout(2200)
    try:
        url = 'https://warehouse.test' + route + '?' + urlencode({'dataset': dataset})
        response = await page.goto(url, wait_until='load', timeout=8000)
        async def ready():
            try:
                await page.wait_for_function('window.appReady === true', timeout=2500)
                return True
            except Exception:
                return False
        mounted = await ready()
        action_results = []
        for step in steps[:6]:
            op = step['action']
            try:
                if op == 'reload':
                    await page.reload(wait_until='load', timeout=8000)
                    mounted = await ready()
                else:
                    target = page.locator(step['selector']).first
                    if op == 'click':
                        await target.click()
                    elif op == 'fill':
                        await target.fill(step.get('value', ''))
                    elif op == 'hover':
                        await target.hover()
                    elif op == 'press':
                        await target.press(step['value'])
                    elif op == 'scroll':
                        await target.scroll_into_view_if_needed()
                    else:
                        raise ValueError('Unknown browser action.')
                action_results.append({'action': op, 'completed': True})
            except Exception as err:
                action_results.append({'action': op, 'completed': False, 'error': sanitized(err)})
                break
        await page.screenshot(path=str(image))
        measured = await app.measure(page)
        interactive = await page.locator('main').evaluate('''root => [...root.querySelectorAll('button,input,a,[role=button],[aria-live],output')].slice(0,28).map(el=>({tag:el.tagName.toLowerCase(),type:el.getAttribute('type'),role:el.getAttribute('role'),label:el.getAttribute('aria-label')||el.getAttribute('placeholder')||el.innerText.trim().slice(0,100),id:el.id||null,visible:!!(el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})&&el.getClientRects().length)}))''')
        return {'route': route, 'dataset': dataset, 'viewport': [900, 540], 'http': response.status if response else None,
                'appReady': mounted, 'actions': action_results, 'console': errors[:10], 'screen': measured, 'controls': interactive}
    finally:
        await page.close()
