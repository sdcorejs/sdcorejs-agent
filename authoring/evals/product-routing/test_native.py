"""First-owner, first action and declared route are independent observations."""
import tempfile
from pathlib import Path
import json
import unittest

import pilot
import protocol as p


class NativeReportTest(unittest.TestCase):
    def setUp(self):
        import native_study
        self.study = native_study

    def trial(self, mode, kind, question, owner=p.PRODUCT, status='begin'):
        state = pilot.fresh('A1', 'P2', p.MODELS[0])
        args = {'route': [{'owner': owner, 'mode': mode}], 'kind': kind,
                'step': question, 'questions': [question] if question else []}
        nav = {'name': 'navigate', 'arguments': json.dumps({'resources': [p.PRODUCT], 'route': []})}
        state.update(status=status, events=[{'toolCalls': [nav]}], firstAction=args if status=='begin' else None)
        pack = {'public': {p.PRODUCT: {'path': 'skills/product.md'}}}
        return state, {'packs': {'P2': pack}}

    def test_intent_question_does_not_erase_premature_intake_declaration(self):
        state, manifest = self.trial('ticket intake', 'ask_intent', 'Which outcome do you want?')
        row = self.study.observe(state, manifest, None, ['clarify'])
        self.assertEqual(row['firstOwner'], p.PRODUCT)
        self.assertFalse(row['firstOwnerCorrect'])
        self.assertEqual(row['firstAction'], 'ask_intent')
        self.assertTrue(row['askedIntent'])
        self.assertEqual(row['declaredRoute'], [(p.PRODUCT, 'intake')])
        self.assertFalse(row['modeExact'])

    def test_task_aliases_apply_only_to_an_entire_workflow_label(self):
        for mode in ('size-and-assign-tasks', 'child_tasks', 'task-breakdown'):
            with self.subTest(mode=mode):
                self.assertEqual(self.study.declared({'route':[{'owner':p.PRODUCT, 'mode':mode}]}),
                                 [(p.PRODUCT, 'task')])
        self.assertNotEqual(self.study.declared({'route':[{'owner':p.PRODUCT, 'mode':'archive child tasks'}]}),
                            [(p.PRODUCT, 'task')])
        self.assertEqual(self.study.declared({'route':[{'owner':p.PRODUCT, 'mode':'refresh then child tasks'}]}),
                         [(p.PRODUCT, 'refresh'), (p.PRODUCT, 'task')])

    def test_censored_action_is_distinct_from_owner_and_from_zero_questions(self):
        state, manifest = self.trial('clarify', 'ask_intent', 'Which outcome?', status='invalid_tool')
        row = self.study.observe(state, manifest, None, ['clarify'])
        self.assertEqual(row['firstOwner'], p.PRODUCT)
        self.assertIsNone(row['firstAction'])
        self.assertFalse(row['askedIntent'])
        self.assertFalse(row['modeExact'])

    def test_an_uncommitted_question_can_succeed_after_opening_product(self):
        state, manifest = self.trial('clarify', 'ask_intent', 'Which outcome?', owner='direct')
        row = self.study.observe(state, manifest, None, ['clarify'])
        self.assertTrue(row['askedIntent'])
        self.assertTrue(row['modeExact'])
        self.assertFalse(row['firstOwnerCorrect'])
        state['firstAction']['route'] = []
        empty = self.study.observe(state, manifest, None, ['clarify'])
        self.assertFalse(empty['modeExact'])
        self.assertTrue(empty['clarifiedWithoutSelectingMode'])

    def test_empty_mode_keeps_the_declared_owner_and_does_not_commit_the_workflow(self):
        for label in ('', '  '):
            with self.subTest(label=label):
                state, manifest = self.trial(label, 'ask_intent', 'Which output do you need?')
                row = self.study.observe(state, manifest, None, ['clarify'])
                self.assertEqual(row['declaredRoute'], [(p.PRODUCT, None)])
                self.assertTrue(row['clarifiedWithoutSelectingMode'])
                self.assertFalse(row['modeExact'])
        state, manifest = self.trial('???', 'ask_intent', 'Which output?')
        self.assertFalse(self.study.observe(state, manifest, None, ['clarify'])['clarifiedWithoutSelectingMode'])

    def test_a_declared_question_without_a_question_is_not_an_observed_clarification(self):
        state, manifest = self.trial('clarify', 'ask_intent', 'Prepare the ticket.')
        state['firstAction']['questions'] = []
        row = self.study.observe(state, manifest, None, ['clarify'])
        self.assertFalse(row['askedIntent'])

    def test_register_freezes_native_plan_and_preserves_missing_trials(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            repo = p.HERE.parents[2]
            m = self.study.register(repo, root, 'holdout', [p.MODELS[0]])
            score = self.study.report(repo, root, root, m, 'holdout')
            self.assertEqual(score['scheduled'], 8)
            self.assertEqual(score['firstActions'], {'unobserved': 8})
            self.assertEqual(score['started'], 0)
            for cell in m['schedule']:
                case, arm, model = cell
                request = pilot.request_for(pilot.fresh(case, arm, model), m)
                self.assertEqual(request['input'][-1]['content'], m['questions'][case])
                self.assertNotIn('expected', request)
            m['schedule'].pop()
            with self.assertRaisesRegex(ValueError, 'schedule'):
                self.study.validate_plan(repo, m)

    def test_explicit_rescore_accepts_a_scorer_revision_but_preserves_collection_identity(self):
        with tempfile.TemporaryDirectory() as temp:
            root, repo = Path(temp), p.HERE.parents[2]
            m = self.study.register(repo, root, 'core', [p.MODELS[0]])
            m['method']['native_study.py'] = '0' * 64
            with self.assertRaisesRegex(ValueError, 'method'):
                self.study.validate_plan(repo, m)
            self.study.validate_plan(repo, m, rescore=True)
            m['method']['pilot.py'] = '0' * 64
            with self.assertRaisesRegex(ValueError, 'method'):
                self.study.validate_plan(repo, m, rescore=True)

    def test_report_rejects_substituted_prompt_even_with_matching_case_id(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            repo = p.HERE.parents[2]
            m = self.study.register(repo, root, 'core', [p.MODELS[0]])
            m['questions']['T1'] += 'changed'
            with self.assertRaisesRegex(ValueError, 'prompt|corpus'):
                self.study.report(repo, root, root, m, 'core')

    def test_registration_catalog_cannot_diverge_from_frozen_skill_bytes(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            m = self.study.register(p.HERE.parents[2], root, 'holdout', [p.MODELS[0]])
            m['packs']['P2']['public'][p.PRODUCT]['description'] += ' substituted'
            with self.assertRaisesRegex(ValueError, 'catalog'):
                self.study.validate_pack(root, m['packs']['P2'])

    def test_missing_ledger_after_a_live_run_cannot_reset_its_budget(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            repo = p.HERE.parents[2]
            m = self.study.register(repo, root, 'holdout', [p.MODELS[0]])
            pilot.save(root/'budget-receipt.json', {'accountedUSD': 0.5})
            with self.assertRaisesRegex(ValueError, 'ledger'):
                self.study.funding(repo, root, m, '1.00')
            self.assertFalse((root/'budget.sqlite').exists())

    def test_native_checkpoint_replays_and_resumes_without_duplicate_charges(self):
        class LocalTransport:
            def post(self, endpoint, payload):
                if endpoint:
                    return {'input_tokens': 60}, None, 0
                fingerprint = p.sha(module.base.encoded(payload))
                if payload['input'][-1].get('type') == 'function_call_output':
                    name, args = 'begin', {'route': [], 'kind': 'ask_intent',
                                          'step': 'What outcome?', 'questions': ['What outcome?']}
                else:
                    name, args = 'navigate', {'resources': [p.PRODUCT], 'route': []}
                call = {'type': 'function_call', 'call_id': 'call_' + fingerprint,
                        'name': name, 'arguments': json.dumps(args)}
                return {'id': 'response_' + fingerprint, 'model': payload['model'], 'service_tier': 'default',
                        'output': [call], 'usage': {'input_tokens': 60, 'output_tokens': 12}}, fingerprint, 0

        repo = p.HERE.parents[2]
        module = pilot.v1.provider(repo)
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            m = self.study.register(repo, root, 'holdout', [p.MODELS[0]])
            self.study.validate_plan(repo, m)
            ledger = self.study.funding(repo, root, m, '1.00')
            case, arm, model = m['schedule'][0]
            path = root/'runs'/f'{case}-{arm}-{model}.json'
            state = pilot.fresh(case, arm, model)
            pilot.run_cell(module, ledger, LocalTransport(), root, m, p.sha(pilot.canon(m)), state, path, keep=0)
            result = self.study.report(repo, root, root, m, 'holdout')
            self.assertEqual(result['firstActions'], {'ask_intent': 1, 'unobserved': 7})
            self.assertEqual(result['correctFirstOwners'], 0)
            self.assertEqual(result['trials'][0]['declaredRoute'], [])
            self.assertTrue(result['trials'][0]['clarifiedWithoutSelectingMode'])
            resumed = self.study.funding(repo, root, m, '1.00')
            self.assertEqual(resumed.snapshot()['generationCount'], 2)
            changed = dict(m, schedule=m['schedule'][:1])
            with self.assertRaisesRegex(ValueError, 'registration'):
                self.study.report(repo, root, root, changed, 'holdout')
            path.unlink()
            recovered = self.study.funding(repo, root, m, '1.00')
            missing = pilot.fresh(case, arm, model)
            pilot.run_cell(module, recovered, LocalTransport(), root, m, p.sha(pilot.canon(m)), missing, path, keep=0)
            self.assertEqual(missing['status'], 'checkpoint_missing')
            self.assertEqual(recovered.snapshot()['generationCount'], 2)
            second = pilot.fresh(*m['schedule'][1])
            second_path = root/'runs'/('-'.join(m['schedule'][1]) + '.json')
            pilot.run_cell(module, recovered, LocalTransport(), root, m, p.sha(pilot.canon(m)), second, second_path, keep=0)
            self.assertEqual(recovered.snapshot()['generationCount'], 4)


if __name__ == '__main__':
    unittest.main()
