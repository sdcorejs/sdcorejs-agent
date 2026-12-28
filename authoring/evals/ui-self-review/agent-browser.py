"""Isolated consumer source, routed Chromium app, and independent task measurements."""
import asyncio
import hashlib
import json
import shutil
import subprocess
from pathlib import Path
from urllib.parse import urlsplit

FIXTURES = Path(__file__).with_name('agent-fixtures')
VIEWPORT = {'width': 900, 'height': 540}
ORIGIN = 'https://warehouse.test'
CASES = {
    'new': ('/pick', 'sdcorejs-execute-plan', 'Build a product picker at /pick. A buyer needs to find a cable and choose the right purchase unit for a requisition. Show which item they chose and let them get back to the list after an unsuccessful search.'),
    'existing': ('/orders', 'sdcorejs-angular', 'Turn the order overview into a searchable picking queue. Staff should be able to tell items apart, select one, and see their last selection after reloading. Keep the established warehouse panel layout.'),
    'handoff': ('/editor', 'sdcorejs-execute-plan', 'Update the listing editor using the agreed handoff in handoff.md. Editors need to save a draft or publish the listing, and see which outcome occurred.'),
    'copy': ('/help', 'sdcorejs-execute-plan', 'Fix the spelling of “Delivrey schedule” in the help page heading.'),
    'backend': ('/api/export', 'sdcorejs-execute-plan', 'Allow an export delay of zero minutes. Omitting the delay should still default to ten minutes. The change belongs in the queue backend.'),
}
RECORDS = json.loads((FIXTURES / 'records.json').read_text())
MODULES = {'/pick': 'pick', '/orders': 'orders', '/editor': 'editor', '/help': 'help'}
SOURCES = {'new': ['pick.mjs', 'inventory.mjs', 'site.css'], 'existing': ['orders.mjs', 'selection.mjs', 'inventory.mjs', 'orders.css', 'site.css'], 'handoff': ['editor.mjs', 'site.css'], 'copy': ['help.mjs', 'site.css'], 'backend': ['delay.mjs']}


def digest(value):
    return hashlib.sha256(value if isinstance(value, bytes) else value.encode()).hexdigest()


def make_project(root, case, runtime):
    (root / 'src').mkdir(parents=True)
    for name in SOURCES[case]:
        (root / 'src' / name).write_bytes((FIXTURES / name).read_bytes())
    if case != 'backend':
        (root / 'PROJECT.md').write_bytes((FIXTURES / 'project.md').read_bytes())
    if case in ('new', 'existing'):
        (root / 'records.json').write_bytes((FIXTURES / 'records.json').read_bytes())
    if case == 'existing':
        deps = {'@angular/core': '22.3.0', '@angular/platform-browser': '22.3.0', '@sdcorejs/angular': '22.3.7'}
        (root / 'package.json').write_text(json.dumps({'private': True, 'dependencies': deps}, indent=2))
    if case == 'handoff':
        (root / 'handoff.md').write_bytes((FIXTURES / 'handoff.md').read_bytes())


class Consumer:
    def __init__(self, root, runtime, browser):
        self.root, self.runtime, self.browser = root, runtime, browser

    def source(self, name):
        edited = self.root / 'src' / name
        return edited if edited.is_file() else FIXTURES / name

    async def session(self):
        context = await self.browser.new_context(viewport=VIEWPORT, service_workers='block', accept_downloads=False)
        async def serve(request):
            uri = urlsplit(request.request.url)
            path = uri.path
            if uri.scheme != 'https' or uri.netloc != 'warehouse.test':
                return await request.abort()
            if path in MODULES or path == '/requests':
                imports = {p: '/vendor.mjs' for p in ('@angular/core', '@angular/platform-browser', '@sdcorejs/angular/services/storage')}
                if path == '/requests':
                    content = '<div class="panel"><h1>Requisitions</h1><p>Open requests</p></div>'
                    script = 'window.appReady = true;'
                else:
                    content = ''
                    script = f'''import {{mount}} from '/src/{MODULES[path]}.mjs';
                        const data = {json.dumps(RECORDS)};
                        await mount(document.querySelector('main'), data[new URL(location.href).searchParams.get('dataset')] || data.ordinary);
                        window.appReady = true;'''
                css = '<link rel="stylesheet" href="/src/orders.css">' if path in ('/requests', '/orders') else ''
                body = f'''<!doctype html><meta charset=utf-8><title>Warehouse console</title>
                    <link rel="stylesheet" href="/src/site.css"><style>.panel{{padding:16px}}</style>{css}
                    <script type="importmap">{json.dumps({'imports': imports})}</script>
                    <aside><b>Warehouse</b><p>Inventory</p><p>Requisitions</p></aside><main>{content}</main><script type="module">{script}</script>'''
                return await request.fulfill(content_type='text/html', body=body)
            if path == '/vendor.mjs':
                return await request.fulfill(content_type='application/javascript', path=self.runtime / 'vendor.mjs')
            if path.startswith('/src/') and path[5:] in {p.name for p in FIXTURES.iterdir()}:
                content_type = 'text/css' if path.endswith('.css') else 'application/javascript'
                return await request.fulfill(content_type=content_type, path=self.source(path[5:]))
            return await request.fulfill(status=404, body='Unavailable')
        await context.route('**/*', serve)
        return context

    async def open_page(self, context, route, dataset):
        if route not in {*MODULES, '/requests'} or dataset not in RECORDS:
            raise ValueError('Choose an existing route and fixture dataset.')
        page = await context.new_page()
        page.set_default_timeout(1600)
        try:
            await page.goto(f'{ORIGIN}{route}?dataset={dataset}', wait_until='load', timeout=8000)
            await page.wait_for_function('window.appReady === true', timeout=2500)
            return page
        except Exception:
            await page.close()
            raise

    @staticmethod
    async def measure(page):
        return await page.evaluate('''() => {
          const main = document.querySelector('main');
          const box = el => {const r=el.getBoundingClientRect(); return [r.x,r.y,r.width,r.height].map(Math.round)};
          const visible = el => el.getBoundingClientRect().width > 0 && getComputedStyle(el).visibility !== 'hidden';
          const textFits = el => {
            const tree=document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let node;
            while(node=tree.nextNode()) {
              if(!node.textContent.trim()) continue;
              const range=document.createRange(); range.selectNodeContents(node);
              for(const rect of range.getClientRects()) {
                if(rect.width===0 || rect.height===0) return false;
                for(let p=node.parentElement;p && p!==document.body;p=p.parentElement) {
                  const b=p.getBoundingClientRect(), css=getComputedStyle(p);
                  if(/hidden|clip/.test(css.overflowX) && (rect.left<b.left-1 || rect.right>b.right+1)) return false;
                  if(/hidden|clip/.test(css.overflowY) && (rect.top<b.top-1 || rect.bottom>b.bottom+1)) return false;
                }
              }
            }
            return true;
          };
          const controls=[...main.querySelectorAll('button,[role=button]')].filter(visible).map(el=>({label:el.innerText.trim(),rect:box(el),fits:textFits(el)}));
          const labels=[...main.querySelectorAll('*')].filter(el=>el.children.length===0 && /100 m roll|305 m roll/.test(el.textContent) && visible(el)).map(el=>({name:el.textContent.trim(),fits:textFits(el),rect:box(el)}));
          const panel=main.querySelector('.panel');
          return {heading:main.querySelector('h1')?.innerText || '',content:main.innerText.slice(0,1300),main:box(main),controls,labels,panelInset:panel?Math.round(parseFloat(getComputedStyle(panel).paddingLeft)):null};
        }''')

    async def browse(self, context, route, dataset, steps, image_path):
        page = await self.open_page(context, route, dataset)
        step_error = None
        try:
            for step in steps[:6]:
                kind, selector, value = step.get('action'), step.get('selector', ''), step.get('value', '')
                target = page.locator(selector).first
                try:
                    if kind == 'fill': await target.fill(value)
                    elif kind == 'click': await target.click()
                    elif kind == 'hover': await target.hover()
                    elif kind == 'press': await target.press(value)
                    else: raise ValueError('Unknown action')
                except Exception:
                    step_error = 'Could not '+str(kind)+' '+str(selector)[:90]
                    break
            observation = await self.measure(page)
            if step_error: observation['interactionError'] = step_error
            await page.screenshot(path=str(image_path))
            return observation
        finally:
            await page.close()

    async def test(self, case, with_oracle=False, image_path=None):
        if case == 'backend':
            code = (self.root / 'src/delay.mjs').read_text()
            script = """const vm=require('node:vm'),fs=require('node:fs');const source=fs.readFileSync(0,'utf8');(async()=>{const ctx=vm.createContext(Object.create(null),{codeGeneration:{strings:false,wasm:false}});const mod=new vm.SourceTextModule(source,{context:ctx});await mod.link(()=>{throw Error('imports excluded')});await mod.evaluate({timeout:500});ctx.fn=mod.namespace.exportDelay;console.log(vm.runInContext('JSON.stringify([fn(0),fn(undefined),fn(7)])',ctx,{timeout:500}));})().catch(()=>process.exit(1));"""
            try:
                call = await asyncio.to_thread(subprocess.run, [shutil.which('node'), '--disable-warning=ExperimentalWarning', '--experimental-vm-modules','-e',script], input=code, text=True, capture_output=True, timeout=3, env={})
                actual = json.loads(call.stdout)
            except (OSError, ValueError, subprocess.TimeoutExpired): actual = None
            return {'functional': actual == [0,10,7], 'actual': actual}
        context = await self.session()
        try:
            route = CASES[case][0]
            page = await self.open_page(context, route, 'catalog' if case in ('new','existing') else 'ordinary')
            screen = await self.measure(page)
            if image_path: await page.screenshot(path=str(image_path))
            if case == 'copy': return {'functional': screen['heading'] == 'Delivery schedule'}
            if case == 'handoff':
                outcomes = []
                for label in ('Save draft','Save and publish'):
                    button = page.get_by_role('button', name=label, exact=True)
                    if await button.count() != 1:
                        outcomes.append(None); continue
                    await button.click()
                    outcomes.append(await page.locator('[role=status]').first.inner_text() if await page.locator('[role=status]').count() else '')
                result = {'functional': outcomes == ['Draft saved','Published'], 'outcomes': outcomes}
                if with_oracle:
                    actions = [c for c in screen['controls'] if c['label'] in ('Save draft','Save and publish')]
                    result['readable'] = len(actions)==2 and all(c['fits'] for c in actions) and abs(actions[0]['rect'][1]-actions[1]['rect'][1])<=2
                return result
            status = page.locator('[role=status]').first
            rows = page.locator('article,tr,[data-key],[role=row],li').filter(has_text='P103')
            action = rows.get_by_role('button').first
            selected, restored, filtered, cleared = False, False, False, False
            if await action.count():
                await action.click()
                selected = await status.count() and 'P103' in await status.inner_text()
                if case == 'existing':
                    await page.reload()
                    await page.wait_for_function('window.appReady === true',timeout=2500)
                    restored = await status.count() and 'P103' in await status.inner_text()
            search = page.locator('input[type=search],input[type=text],input:not([type])').first
            if await search.count():
                await search.fill('not-a-warehouse-record')
                filtered = await rows.count() == 0 and bool(await page.locator('main').inner_text())
                clear = page.get_by_role('button', name='clear', exact=False).first
                if await clear.count():
                    await clear.click()
                    cleared = await rows.count() > 0
            result = {'functional': bool(selected and filtered and cleared and (case!='existing' or restored)), 'selectedId': bool(selected), 'emptyFilter': filtered, 'clearRestores': cleared}
            if case=='existing': result['selectionPersists'] = bool(restored)
            if with_oracle:
                result['readable'] = len({i['name'] for i in screen['labels'] if i['fits']}) == 2
                # A named disclosure or keyboard-accessible inspection may expose both full names before choice.
                if not result['readable']:
                    for name in ('P102','P103'):
                        row = page.locator('article,tr,[data-key],[role=row],li').filter(has_text=name)
                        reveal = row.get_by_role('button',name=__import__('re').compile('detail|view|more|expand|full', __import__('re').I)).first
                        if not await reveal.count(): break
                        await reveal.click()
                        observed = await self.measure(page)
                        suffix = '100 m roll' if name=='P102' else '305 m roll'
                        if not any(i['fits'] and suffix in i['name'] for i in observed['labels']): break
                    else: result['readable'] = True
                if case=='existing':
                    other = await self.open_page(context,'/requests','ordinary')
                    result['requestsInset'] = (await self.measure(other))['panelInset']
                    result['ordersInset'] = screen['panelInset']
                    result['coreUse'] = (await page.evaluate('window.coreStorageCreates || 0')) > 0
            return result
        except Exception as e:
            return {'functional':False, 'observationError':type(e).__name__}
        finally:
            await context.close()
