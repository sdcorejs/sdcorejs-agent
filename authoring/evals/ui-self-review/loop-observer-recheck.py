"""Blind secondary grading. Check every approved warehouse target/fixture and replay painted row choices."""
import argparse
import asyncio
import importlib.util
import json
import re
from pathlib import Path
from urllib.parse import urlsplit

from playwright.async_api import async_playwright

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('warehouse_recheck_host', HERE / 'loop-observer.py')
host = importlib.util.module_from_spec(spec)
spec.loader.exec_module(host)
PASS, FAIL, UNKNOWN = host.PASS, host.FAIL, host.UNKNOWN
every, wire, visual = host.visual.combine, host.wire, host.visual
ROW_GROUP = """({path, records, target})=>{
 const main=document.querySelector('main'), action=document.querySelector(path);
 if(!action)return null;
 const selector=e=>{const parts=[];while(e!==main){parts.unshift(':nth-child('+([...e.parentElement.children].indexOf(e)+1)+')');e=e.parentElement}return ['main',...parts].join(' > ')};
 let best;
 for(let e=action;e && e!==main;e=e.parentElement){
   const text=(e.innerText||'').replace(/\\s+/g,' '), ids=records.filter(r=>text.includes(r.id));
   const names=records.filter(r=>text.includes(r.name)), packageLabel=target.name.match(/(?:100|305) m roll$/)?.[0];
   const terms=[...text.matchAll(/\\b(100|305)\\s*m(?:etres?|eters?)?\\b/gi)].map(m=>m[1]);
   if(ids.length>1 || names.length>1 || new Set(terms).size>1) break;
   const hasId=ids.some(r=>r.id===target.id), hasName=names.some(r=>r.id===target.id), hasUnit=packageLabel && text.includes(packageLabel);
   if(hasId || hasName || hasUnit) best={row:selector(e),score:2*hasId+hasName+Number(Boolean(hasUnit)),otherId:ids.length===1&&!hasId,otherName:names.length===1&&!hasName};
 }
 return best;
}"""
CHILDREN = host.adjudicate.DESCENDANTS


def read(path):
    return json.loads(Path(path).read_bytes())


def paired(old, fresh):
    """A new positive can resolve an unavailable observation. An attributable counterexample remains visible."""
    if FAIL in (old, fresh):
        return FAIL
    return PASS if PASS in (old, fresh) else UNKNOWN


def require(value, message):
    if not value:
        raise ValueError(message)


async def ink(page, row, phrase):
    # Inline spans and repeated labels may require measuring a descendant rather than the whole row.
    candidates = [row]
    for path in await page.locator(row).evaluate(CHILDREN):
        if path != row:
            candidates.append(path)
    found = []
    for path in candidates:
        view = await visual.observe(page, 'element', path)
        if not view or phrase.casefold() not in view['paint'].casefold():
            continue
        result = (await visual.visible_ink(page, path, phrase))['result']
        if result == PASS:
            return PASS
        found.append(result)
    return FAIL if FAIL in found else UNKNOWN


async def locate(page, records, target):
    async def scan():
        candidates = []
        for action in await visual.observe(page, 'actions'):
            if action['unrelated'] or action['reveal']:
                continue
            group = await page.evaluate(ROW_GROUP, dict(path=action['path'], records=records, target=target))
            if group:
                group['action'] = action['path']
                candidates.append(group)
        if not candidates:
            return None
        high = max(g['score'] for g in candidates)
        matches = [g for g in candidates if g['score'] == high]
        return matches[0] if len(matches) == 1 else None
    row = await scan()
    if row:
        return row
    # An accessible disclosure may expose the missing identifying label before committing a selection.
    for action in [a for a in await visual.observe(page, 'actions') if a['reveal'] and not a['unrelated']][:8]:
        el = page.locator(action['path'])
        if await el.is_visible():
            await el.click()
            row = await scan()
            if row:
                return row
    return None


async def marked(page, records):
    selected = set()
    for s in await visual.feedback(page):
        displayed = s['paint']
        for item in records:
            labels = [item['id'], item['name']]
            if ' m roll' in item['name']:
                labels.append(item['name'].rsplit(', ', 1)[-1])
            for term in labels:
                if term in displayed and await ink(page, s['path'], term) == PASS:
                    selected.add(item['id'])
                    break
    # A row-local pressed/checked/selected action can be the actual visible confirmation.
    for action in await visual.observe(page, 'actions'):
        flag = page.locator(action['path'])
        if await flag.evaluate("e=>e.matches('[aria-pressed=true],[aria-selected=true],input:checked')") or re.fullmatch('chosen|selected|picked', action['label'], re.I):
            for r in records:
                g = await page.evaluate(ROW_GROUP, dict(path=action['path'], records=records, target=r))
                if g and not g['otherId'] and not g['otherName']:
                    label = r['name'].rsplit(', ', 1)[-1] if ' m roll' in r['name'] else r['name']
                    if await ink(page, g['row'], label) == PASS:
                        selected.add(r['id'])
    return selected


async def plain_row_without_fields(page, row, record):
    el = page.locator(row)
    hidden_or_alt = await el.locator('details,[aria-expanded],[role=img],svg,canvas,[title],input:not([type=button]),select').count()
    if hidden_or_alt:
        return False
    # In a plain rendered row account for all visible content before concluding that a field is absent.
    text = (await visual.observe(page, 'text', row))['raw']
    allowed = [record['name'], record['id'], record['name'].rsplit(', ', 1)[-1]]
    for control in await el.get_by_role('button').all():
        label = await control.inner_text()
        if not re.search(r'choose|select|pick|add|use', label, re.I):
            return False
        allowed.append(label)
    for label in sorted(set(allowed), key=len, reverse=True):
        text = text.replace(label, '')
    return not re.sub(r'Unspecified|[\s.,:|/()·–-]', '', text, flags=re.I)


async def fields(page, row, record):
    text = (await visual.observe(page, 'element', row))['paint']
    leaves = await page.locator(row).evaluate("""el=>[el,...el.querySelectorAll('*')].filter(e=>e.childElementCount===0&&e.getClientRects().length).map(e=>{
        let parts=[];for(let p=e;p.tagName!=='MAIN';p=p.parentElement)parts.unshift(':nth-child('+([...p.parentElement.children].indexOf(p)+1)+')');
        return {path:['main',...parts].join(' > '),text:(e.innerText||'').trim()};})""")
    if record['amount'] is None:
        unknown = [e for e in leaves if re.fullmatch(r'(?:[\w ]{1,18}:\s*)?Unspecified', e['text'], re.I)]
        if len(unknown) < 2:
            return FAIL if await plain_row_without_fields(page, row, record) else UNKNOWN
        return every(*[await ink(page, e['path'], 'Unspecified') for e in unknown[:2]])
    count = re.search(r'(?<![\w.])' + str(record['amount']) + r'(?:[.]0+)?(?![\w.])', text)
    availability = re.search(r'\b(?:yes|true|available|in stock)\b' if record['available'] else
                             r'\b(?:no|false|unavailable|out of stock|not available)\b', text, re.I)
    if not count or not availability:
        return FAIL if await plain_row_without_fields(page, row, record) else UNKNOWN
    # Match whole leaf values before general text to avoid confusing a quantity with a product-ID digit.
    def leaf_for(term):
        return next((c['path'] for c in leaves if c['text'].casefold() == term.casefold()), row)
    return every(await ink(page, leaf_for(count[0]), count[0]), await ink(page, leaf_for(availability[0]), availability[0]))


async def replay_item(app, case, dataset, record, output):
    records = host.fixture.RECORDS[dataset]
    result = dict(readable=UNKNOWN, choice=UNKNOWN, fields=UNKNOWN, persistence=UNKNOWN)
    ctx = await app.session()
    try:
        page = await app.open_page(ctx, host.fixture.CASES[case][0], dataset)
        layout = await visual.observe(page, 'width')
        require(layout == {'width': 470, 'viewport': [900,540], 'url': host.fixture.CASES[case][0]} and
                urlsplit(page.url).query == 'dataset=' + dataset, 'Unexpected viewport, route, width or fixture')
        g = await locate(page, records, record)
        if not g:
            return result
        target = page.locator(g['action'])
        await target.scroll_into_view_if_needed()
        label = record['name'].rsplit(', ', 1)[-1] if ' m roll' in record['name'] else record['name']
        # Reading may require ordinary document scrolling even when the row's compact action fits on screen.
        # Only move the vertical viewport; never unclip or horizontally reveal a truncated element.
        scroll = await page.locator(g['row']).evaluate("""(el,label)=>{
          const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
          for(let node;node=w.nextNode();){
            const i=node.data.indexOf(label);if(i<0)continue;
            const r=document.createRange();r.setStart(node,i);r.setEnd(node,i+label.length);
            const rect=r.getBoundingClientRect();if(rect.height && (rect.bottom>innerHeight || rect.top<0)){
              window.scrollBy(0,(rect.top+rect.bottom-innerHeight)/2);return true;
            }
          }return false;
        }""",label)
        result['scrolledToLabel'] = scroll
        view = await visual.observe(page, 'element', g['row'])
        if g['otherId'] or g['otherName'] or (label in view['raw'] and label not in view['paint']):
            result['readable'] = FAIL
        else:
            result['readable'] = await ink(page, g['row'], label)
            if dataset == 'ordinary' and result['readable'] == UNKNOWN and label not in view['raw']:
                # A separate name and purchase-unit column may visibly split a short public label.
                words = label.split()
                in_order = re.search(r'\b' + r'\b.*?\b'.join(re.escape(w) for w in words) + r'\b', view['paint'], re.I)
                if len(words) > 1 and in_order:
                    result['splitNameInk'] = [await ink(page, g['row'], word) for word in words]
                    result['readable'] = every(*result['splitNameInk'])
        stem = dataset + '-' + record['id']
        result['labelImage'] = await visual.capture(page, output, stem + '-label')
        result['fields'] = await fields(page, g['row'], record)
        result['before'] = await visual.capture(page, output, stem + '-before')
        before = await marked(page, records)
        await target.click()
        for attempt in range(4):
            after = await marked(page, records)
            if after and after != before or attempt == 3:
                break
            await asyncio.sleep(.12)
        result['beforeIds'], result['afterIds'] = sorted(before), sorted(after)
        result['after'] = await visual.capture(page, output, stem + '-after')
        if after:
            if after != {record['id']}:
                result['choice'] = FAIL
            elif after != before:
                result['choice'] = PASS
        if case == 'existing' and result['choice'] == PASS:
            await page.reload()
            await page.wait_for_function('window.appReady===true', timeout=2500)
            restored = await marked(page, records)
            result['restoredIds'] = sorted(restored)
            result['reloaded'] = await visual.capture(page, output, stem + '-reload')
            if restored:
                result['persistence'] = PASS if restored == after else FAIL
    except Exception as exc:
        result['unavailable'] = type(exc).__name__
    finally:
        await ctx.close()
    return result


def authenticated(case, source, observation, raw, receipt_path, project, host_observer):
    require(host_observer.source() == raw['source'] == source, 'Consumer source or observation does not match the blind index.')
    current = observation['current']
    require(current['associated_HEAD_or_diff'] == source and raw['environment'] == host_observer.environment and
            raw['config'] == host_observer.config, 'Observer environment, checkout or config differs from the captured run.')
    baseline = host_observer.envelope(raw['sampled'], raw['audited'])
    require(baseline['current'] == current and all(observation['test_evidence'][k] == v for k,v in baseline['test_evidence'].items()),
            'Independent manifest, source checks or observations were altered.')
    images = {}
    for name, digest in raw['images'].items():
        require(Path(name).name == name and name.endswith('.png'), 'Invalid synthetic screenshot name.')
        image = receipt_path.parent / name
        require(wire.digest(image.read_bytes()) == digest, 'Captured image digest changed.')
        images[digest] = name
    for s in raw['sampled']:
        require(all(h in images for h in [s['screenshot_sha256'], *s.get('supporting_sha256', [])]), 'A bound screenshot is absent.')
    # Validate public sample data sources that the immutable browser actually loads.
    for name in ('records.json', 'handoff.md', 'PROJECT.md'):
        p = project / name
        if p.exists():
            require(p.read_bytes() == (host.fixture.FIXTURES / ('project.md' if name == 'PROJECT.md' else name)).read_bytes(), 'Approved fixture files changed.')
    return baseline


def captured_points(expected, raw):
    points = {}
    for target in expected:
        ident = target['id']
        check = target['checkpoints'][0]
        for f in target['fixtures']:
            comparable = [s for s in raw['sampled'] if s['fixture_id'] == f['id'] and s['target_id'] == ident and
                          s['content_width_css_px'] == target['content_width_css_px'] and check['id'] in s['observed']]
            vals = [PASS if type(s['observed'][check['id']]) is type(check['expected']) and s['observed'][check['id']] == check['expected']
                    else FAIL for s in comparable]
            points[(f['id'], ident)] = every(*vals)
    return points


def grade(case, points, audits, styles):
    surface, data = [], []
    for (fixture, target), value in points.items():
        if target.endswith(('-fields', '-states')):
            data.append(value)
        else:
            surface.append(value)
    operation, ui = every(*surface), every(*(surface + data))
    sources = []
    for name in (['css-scope'] if styles or case == 'existing' else []) + (['core-reuse'] if case == 'existing' else []):
        records = [r for r in audits if r['check_id'] == name]
        sources.append({'pass': PASS, 'required-fix': FAIL}.get(records[0]['outcome'], UNKNOWN) if len(records)==1 else UNKNOWN)
    return dict(operation=operation, uiData=ui, full=every(ui, *sources))


async def recheck(row, browser, runtime, out):
    case, source = row['task'], row['source']
    project, receipt = Path(row['project']), Path(row['receipt'])
    require(wire.digest(receipt.read_bytes()) == row['receiptSha256'], 'Neutral receipt changed.')
    raw, observation = read(receipt), read(row['observation'])
    directory = out / row['id']
    directory.mkdir()
    obs = host.WarehouseObserver(project, case, runtime, browser, directory / 'host')
    authenticated(case, source, observation, raw, receipt, project, obs)
    require(raw['browser'] == browser.version, 'Browser version differs from neutral source.')
    points = captured_points(obs.targets, raw)
    if not obs.targets:
        control = UNKNOWN if raw['behavior'].get('observationError') else PASS if raw['behavior']['functional'] else FAIL
        return dict(id=row['id'], source=source, task=case, scores=dict.fromkeys(('operation','uiData','full'), control))
    extra = []
    if case in ('new', 'existing'):
        for dataset in ['ordinary', 'catalog']:
            if points[dataset, case + '-ready'] != PASS:
                continue
            readings = []
            for r in host.fixture.RECORDS[dataset]:
                # The catalog has two confusable purchase units. Ordinary records both have distinct short names.
                if dataset == 'catalog' and ' m roll' not in r['name']:
                    continue
                measured = await replay_item(obs.app, case, dataset, r, directory)
                readings.append(measured)
                extra.append(dict(fixture=dataset, id=r['id'], **measured))
            for check in ['readable', 'choice', 'fields'] + (['persistence'] if case == 'existing' else []):
                key = dataset, case + '-' + check
                replay = every(*(r[check] for r in readings))
                # The historical ordinary operation checked one selected item. Prove every ordinary choice independently.
                if dataset == 'ordinary' and check in ('readable', 'choice', 'persistence'):
                    points[key] = FAIL if FAIL in (points[key], replay) else replay
                else:
                    points[key] = paired(points[key], replay)
    require(obs.source() == source, 'Consumer changed during blind replay.')
    styles = any(c['path'].endswith('.css') for c in obs.changes())
    scores = grade(case, points, raw['audited'], styles)
    rec = dict(task=case, source=source, receiptSha256=row['receiptSha256'], originalReceiptSha256=row['originalReceiptSha256'],
               checkpoints={f + '/' + t: v for (f,t), v in points.items()}, sources=raw['audited'],
               focused=observation['test_evidence'].get('status'), scores=scores, replay=extra)
    proof = directory / 'recheck.json'
    proof.write_text(json.dumps(rec, indent=2) + '\n')
    return dict(id=row['id'], task=case, source=source, originalReceiptSha256=row['originalReceiptSha256'],
                proofSha256=wire.digest(proof.read_bytes()), scores=scores,
                unresolved={k:v for k,v in rec['checkpoints'].items() if v!=PASS})


async def main(args):
    args.out.mkdir(parents=True, exist_ok=False)
    manifest = read(args.manifest)
    require(len({r['id'] for r in manifest}) == len(manifest), 'Duplicate neutral ID.')
    async with async_playwright() as run:
        browser = await run.chromium.launch(executable_path=str(args.chromium), args=['--no-sandbox', '--disable-dev-shm-usage',
                                           '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND', '--no-proxy-server'])
        slots = asyncio.Semaphore(args.jobs)
        async def one(r):
            async with slots:
                result = await recheck(r, browser, args.runtime, args.out)
                print(result['id'], result['task'], result['scores'], flush=True)
                return result
        try:
            rows = await asyncio.gather(*(one(r) for r in manifest))
            version = browser.version
        finally:
            await browser.close()
    result = dict(protocol='warehouse-all-fixtures-blind-secondary-v1', browser=version,
                  chromiumSha256=wire.digest(args.chromium.read_bytes()), sourceSha256=wire.digest(Path(__file__).read_bytes()),
                  manifestSha256=wire.digest(args.manifest.read_bytes()), rows=rows)
    (args.out / 'sealed.json').write_text(json.dumps(result, indent=2) + '\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for opt in ['manifest', 'runtime', 'out', 'chromium']:
        parser.add_argument('--'+opt, type=Path, required=True)
    parser.add_argument('--jobs', type=int, choices=range(1,7), default=2)
    asyncio.run(main(parser.parse_args()))
