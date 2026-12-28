"""Prepare a matched pair of Claude Code projects and serve their local Chromium tools over MCP."""
import argparse
import asyncio
import base64
import importlib.util
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tarfile
import tempfile

from playwright.async_api import Error as BrowserError, async_playwright

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('search_case', HERE / 'search-control-agent.py')
case = importlib.util.module_from_spec(spec)
spec.loader.exec_module(case)
BROWSE = json.loads(json.dumps(next(t['parameters'] for t in case.TOOLS if t['name'] == 'browse')))
BROWSE['properties']['steps']['items']['properties']['action']['enum'] = ['click', 'fill', 'press', 'hover']
PROMPT = case.TASK + ' The design image is handoff.png. Read its pixels. The local toolbar browser is available.'


def prepare(args):
    out = args.out.resolve()
    out.mkdir(parents=True, exist_ok=False)
    receipt = {'host': 'Claude Code', 'model': args.model, 'variant': args.variant, 'prompt': PROMPT,
               'browser': subprocess.check_output([str(args.chromium), '--version'], text=True).strip(),
               'capUSDPerArm': 1, 'schedule': ['A', 'B'], 'tools': ['Read', 'Edit', 'Write', 'browse', 'run_tests'],
               'inputs': {}, 'packages': {}}
    for name in ('search-control-native.py', 'search-control-agent.py', 'search-control-replay.py', 'search-control-method.md',
                 'browser-probes.mjs', 'agent-browser.py', 'agent-benchmark.py', 'agent-fixtures/site.css', 'agent-fixtures/records.json'):
        receipt['inputs'][name] = case.sha(HERE / name)
    for path in sorted(case.FIXTURE.iterdir()):
        receipt['inputs'][path.relative_to(HERE).as_posix()] = case.sha(path)
    receipt['probeCallbackSha256'] = case.wire.digest(case.pixel_probe(HERE / 'browser-probes.mjs'))
    receipt['probeFileSha256'] = case.sha(HERE / 'browser-probes.mjs')
    for arm, package in [('A', args.package_a), ('B', args.package_b)]:
        project = out / arm / 'work'
        case.seed(project, args.variant)
        shutil.copyfile(case.FIXTURE / 'handoff.png', project / 'handoff.png')
        with tempfile.TemporaryDirectory() as temporary:
            with tarfile.open(package, 'r:gz') as archive:
                archive.extractall(temporary, filter='data')
            payload = Path(temporary) / 'package'
            subprocess.run(['node', str(payload / 'bin/skills.mjs'), 'install', '--agent', 'claude-code', '--scope', 'project'],
                           cwd=project, check=True)
            version = json.loads((payload / 'package.json').read_bytes())['version']
        skills = project / '.claude/skills'
        pack = {p.relative_to(skills).as_posix(): case.sha(p) for p in sorted(skills.rglob('*')) if p.is_file()}
        case.freeze(project.parent / 'pack.json', pack)
        config = {'mcpServers': {'toolbar': {'command': sys.executable, 'args': ['-B', str(Path(__file__).resolve()), 'serve',
                  '--project', str(project), '--chromium', str(args.chromium.resolve())]}}}
        case.freeze(project.parent / 'mcp.json', config)
        receipt['packages'][arm] = {'version': version, 'tarballSha256': case.sha(package), 'seedSha256': case.revision(project),
                                    'packSha256': case.sha(project.parent / 'pack.json')}
    if receipt['packages']['A']['seedSha256'] != receipt['packages']['B']['seedSha256']:
        raise ValueError('The native pair must start with identical editable files.')
    case.freeze(out / 'registration.json', receipt)


async def call_tool(app, context, project, folder, params):
    if params['name'] == 'run_tests':
        return {'content': [{'type': 'text', 'text': json.dumps(await app.test())}]}
    if params['name'] != 'browse':
        raise ValueError('Unknown toolbar tool.')
    options = params['arguments']
    if options['route'] != case.ROUTE:
        raise ValueError('The inventory route is /pick.')
    png = folder / f'capture-{len(list(folder.glob("capture-*.png"))) + 1}.png'
    steps = options.get('steps', [])
    for step in steps:
        if step.get('action') == 'press':
            step.setdefault('selector', 'body')
    screen = await app.browse(context, case.ROUTE, options.get('dataset', 'ordinary'), steps, png)
    evidence = {'capture': png.name, 'source': case.revision(project), 'image': case.sha(png),
                'steps': steps, 'activeControl': screen['activeControl']}
    case.freeze(png.with_suffix('.json'), evidence)
    return {'content': [{'type': 'text', 'text': json.dumps({**screen, 'capture': png.name, 'sha256': evidence['image']})},
                        {'type': 'image', 'mimeType': 'image/png', 'data': base64.b64encode(png.read_bytes()).decode()}]}


async def serve(args):
    project = args.project.resolve()
    folder = project.parent / 'observations'
    folder.mkdir(exist_ok=True)
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(executable_path=str(args.chromium), args=['--no-sandbox', '--disable-dev-shm-usage'],
                                            env=case.editor.old.shell_env())
        app = case.Toolbar(project, project, browser)
        context = await app.session()
        try:
            for line in sys.stdin:
                msg = json.loads(line)
                if 'id' not in msg:
                    continue
                reply = {'jsonrpc': '2.0', 'id': msg['id']}
                method = msg['method']
                if method == 'initialize':
                    result = {'protocolVersion': msg['params']['protocolVersion'], 'capabilities': {'tools': {}},
                              'serverInfo': {'name': 'warehouse-toolbar', 'version': '1'}}
                elif method == 'tools/list':
                    result = {'tools': [{'name': 'browse', 'description': 'Open the warehouse toolbar, interact and return a screenshot.', 'inputSchema': BROWSE},
                                        {'name': 'run_tests', 'description': 'Run the local inventory filter checks.', 'inputSchema': {'type': 'object', 'properties': {}}}]}
                elif method == 'tools/call':
                    try:
                        result = await call_tool(app, context, project, folder, msg['params'])
                    except (ValueError, KeyError, TypeError, BrowserError) as error:
                        result = {'isError': True, 'content': [{'type': 'text', 'text': case.editor.old.gui.sanitized(error)}]}
                elif method == 'ping':
                    result = {}
                else:
                    result = None
                    reply['error'] = {'code': -32601, 'message': 'Method unavailable'}
                if result is not None:
                    reply['result'] = result
                print(json.dumps(reply), flush=True)
        finally:
            await context.close()
            await browser.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest='action', required=True)
    setup = commands.add_parser('prepare')
    setup.add_argument('--package-a', type=Path, required=True)
    setup.add_argument('--package-b', type=Path, required=True)
    setup.add_argument('--out', type=Path, required=True)
    setup.add_argument('--model', required=True)
    setup.add_argument('--variant', choices=('original', 'input-reset'), default='original')
    setup.add_argument('--chromium', type=Path, required=True)
    server = commands.add_parser('serve')
    server.add_argument('--project', type=Path, required=True)
    server.add_argument('--chromium', type=Path, required=True)
    options = parser.parse_args()
    if options.action == 'prepare':
        prepare(options)
    else:
        asyncio.run(serve(options))
