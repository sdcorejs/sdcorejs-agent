"""Offline registration and rendered controls for the single-image toolbar experiment."""
import argparse
import asyncio
import base64
import importlib.util
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import sys
import unittest

HERE = Path(__file__).resolve().parent


def module(name):
    spec = importlib.util.spec_from_file_location(name, HERE / (name + '.py'))
    loaded = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(loaded)
    return loaded


case = module('search-control-agent')
replay = module('search-control-replay')


class SearchStudy(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.chromium = Path(shutil.which('chromium') or 'chromium')
        self.probe = HERE / 'browser-probes.mjs'

    def test_registration_binds_replay_and_callback_before_generating(self):
        skills = self.root / 'skills'
        (skills / '_refs').mkdir(parents=True)
        (skills / '_refs/example.md').write_text('Example')
        options = argparse.Namespace(skills=skills, out=self.root / 'study', arm='A', chromium=self.chromium,
                                     register_only=True, variant='original', probe=self.probe)
        asyncio.run(case.run(options))
        reg = json.loads((options.out / 'registration.json').read_bytes())
        self.assertEqual(reg['inputs']['search-control-replay.py'], case.sha(HERE / 'search-control-replay.py'))
        self.assertEqual(reg['probeFileSha256'], case.sha(self.probe))
        self.assertEqual(reg['probeCallbackSha256'], case.wire.digest(case.pixel_probe(self.probe)))
        self.assertEqual(reg['variant'], 'original')
        self.assertFalse((options.out / 'A-started').exists())
        work = options.out / 'A-gpt-6-luna/work'
        work.mkdir(parents=True)
        changed = self.root / 'changed.mjs'
        changed.write_bytes(self.probe.read_bytes() + b'\n// different probe file\n')
        with self.assertRaisesRegex(ValueError, 'differs from preregistration'):
            replay.registered_probe(work, changed)
        options.register_only = False
        with self.assertRaisesRegex(ValueError, 'Register both installed packages'):
            asyncio.run(case.run(options))
        options.register_only = True
        options.variant = 'input-reset'
        with self.assertRaisesRegex(ValueError, 'Frozen input changed'):
            asyncio.run(case.run(options))

    def test_native_browser_returns_the_observed_pixels_and_survives_an_invalid_dataset(self):
        work = self.root / 'A/work'
        case.seed(work)
        subprocess.run(['git', 'apply', '--no-index', str(HERE / 'agent-fixtures/search-toolbar/observed-a-luna.patch')],
                       cwd=work, check=True, capture_output=True)
        messages = [{'jsonrpc': '2.0', 'id': i, 'method': 'tools/call', 'params': {'name': 'browse', 'arguments': args}}
                    for i, args in enumerate([{'route': '/pick', 'dataset': 'missing'},
                                               {'route': '/pick', 'steps': [{'action': 'press', 'value': 'Tab'}]}], 1)]
        proc = subprocess.run([sys.executable, '-B', str(HERE / 'search-control-native.py'), 'serve', '--project', str(work),
                               '--chromium', str(self.chromium)], input=''.join(json.dumps(m) + '\n' for m in messages),
                              text=True, capture_output=True, timeout=30)
        self.assertEqual(proc.returncode, 0, proc.stderr[-1800:])
        bad, good = [json.loads(line)['result'] for line in proc.stdout.splitlines()]
        self.assertTrue(bad['isError'])
        details, image = good['content']
        screen = json.loads(details['text'])
        capture = work.parent / 'observations' / screen['capture']
        self.assertEqual(base64.b64decode(image['data']), capture.read_bytes())
        self.assertEqual(screen['sha256'], case.sha(capture))
        self.assertTrue(all(screen['activeControl'][k] for k in ('search', 'focusVisible', 'reachedByTab')))
        self.assertEqual(json.loads(capture.with_suffix('.json').read_bytes())['source'], case.revision(work))

    def test_project_input_reset_reproduces_only_the_inner_ring_regression(self):
        work = self.root / 'work'
        case.seed(work)
        subprocess.run(['git', 'apply', '--no-index', str(HERE / 'agent-fixtures/search-toolbar/observed-a-luna.patch')],
                       cwd=work, check=True, capture_output=True)
        historical = json.loads((HERE / 'search-control-results.json').read_bytes())
        original = next(row for row in historical['cells'] if row['arm'] == 'A' and row['model'] == 'gpt-6-luna')
        self.assertEqual(case.revision(work), original['sourceSha256'])
        case.apply_fixture_variant(work, 'input-reset')
        options = argparse.Namespace(project=work, out=self.root / 'broken', chromium=self.chromium, probe=self.probe)
        asyncio.run(replay.run(options))
        broken = json.loads((options.out / 'replay.json').read_bytes())
        self.assertEqual(broken['focusResult'], 'FAIL')
        self.assertTrue(broken['measurement']['keyboardFocus'])
        self.assertTrue(broken['measurement']['competingInnerRing'])
        self.assertTrue(broken['nativeInputFocus']['visible'])
        self.assertTrue(all(broken['functional'].values()))
        with (work / 'src/site.css').open('a') as style:
            style.write('\n.inventory-search input:focus-visible { outline: none; }\n')
        options.out = self.root / 'fixed'
        asyncio.run(replay.run(options))
        fixed = json.loads((options.out / 'replay.json').read_bytes())
        self.assertEqual(fixed['restSha256'], broken['restSha256'])
        self.assertNotEqual(fixed['focusSha256'], broken['focusSha256'])
        self.assertEqual(fixed['functional'], broken['functional'])
        self.assertTrue(fixed['nativeInputFocus']['visible'])
        self.assertEqual(fixed['nativeInputFocus']['indicatorSha256'], broken['nativeInputFocus']['indicatorSha256'])
        self.assertEqual(fixed['focusResult'], 'PASS')


if __name__ == '__main__':
    unittest.main()
