"""Offline counterexamples for the matched actor budget and first-runnable boundary."""
import asyncio
import importlib.util
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import AsyncMock, patch

spec = importlib.util.spec_from_file_location('public_actor', Path(__file__).with_name('early-loop-agent.py'))
actor = importlib.util.module_from_spec(spec)
spec.loader.exec_module(actor)


class ProtocolTest(unittest.TestCase):
    def test_two_edits_in_one_reply_are_rejected_before_either_mutation(self):
        instance = object.__new__(actor.Actor)
        # A provider ignoring parallel_tool_calls=false must never conceal an intermediate source.
        instance.session = type('Stub', (), {'generate': lambda _: None})()
        with patch.object(asyncio, 'to_thread', new=AsyncMock(return_value=[{'name': 'edit'}, {'name': 'edit'}])):
            with self.assertRaisesRegex(actor.api.ProviderFailure, 'single-tool'):
                asyncio.run(instance.drive('initial-B'))

    def test_prospective_count_can_block_generation(self):
        with TemporaryDirectory() as tmp:
            s = actor.api.Session('unused', [], [], Path(tmp))
            s.spent['input'] = actor.api.TOTAL_INPUT - 500
            checked = []
            def stub(url, payload):
                checked.append(url)
                return {'input_tokens': 400}, '', 0
            s.post = stub
            with self.assertRaises(actor.api.Exhausted):
                s.generate()
            self.assertEqual(checked, ['/input_tokens'])
            self.assertFalse(s.requests)

    def test_single_generation_is_limited_to_residual_output(self):
        with TemporaryDirectory() as tmp:
            s = actor.api.Session('unused', [], [], Path(tmp))
            s.spent['output'] = actor.api.TOTAL_OUTPUT - 23
            def stub(url, payload):
                if url:
                    return {'input_tokens': 100}, '', 0
                self.assertFalse(payload['parallel_tool_calls'])
                self.assertEqual(payload['max_output_tokens'], 23)
                return {'model': actor.api.MODEL, 'id':'local-stub','status':'completed','output':[],
                        'usage':{'input_tokens':100,'output_tokens':23}}, '', 0
            s.post = stub
            s.generate()
            with self.assertRaises(actor.api.Exhausted):
                s.generate()
            self.assertEqual(len(s.requests), 1)
            self.assertEqual(s.spent['output'], actor.api.TOTAL_OUTPUT)


if __name__ == '__main__':
    unittest.main()
