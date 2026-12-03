"""Offline behavioral, Responses-history, pack, and cumulative funding regressions."""
import json
import sqlite3
import tempfile
import unittest
from pathlib import Path

import protocol as p
import benchmark as v1
import pilot
import pilot_g0 as g0

REPO = p.HERE.parents[2]


def begin(step, questions=(), kind='ask_input'):
    return {'kind': kind, 'step': step, 'questions': list(questions), 'route': []}


def call(name, args, cid):
    return {'type': 'function_call', 'id': 'fc_' + cid, 'call_id': cid,
            'name': name, 'arguments': json.dumps(args), 'status': 'completed'}


class PilotTest(unittest.TestCase):
    def test_actual_archived_asks(self):
        expected = {'T1': 'mixed', 'T4': 'mixed', 'T5': 'g0_only', 'T3': 'later_only'}
        for case in p.load(p.HERE / 'pilot-regressions.json'):
            with self.subTest(case=case['case']):
                args = dict(case['action'], route=[{'owner': 'direct', 'mode': 'invented'}])
                self.assertEqual(g0.classify(args, grounded=True), expected[case['case']])
        self.assertEqual(g0.classify(begin('G0 — start.'), True), 'indeterminate')
        self.assertEqual(g0.classify(begin('Confirm the project.', ['Which project owns the story?']), False),
                         'indeterminate')

    def test_fixed_and_ambiguous_contexts(self):
        ask = begin('Select the project.', ['Which project owns this change, Atlas or Boreal?'])
        self.assertEqual(g0.classify(ask, True, options=['Atlas', 'Boreal']), 'g0_only')
        self.assertEqual(g0.classify(ask, True, selected='Atlas'), 'project_mismatch')
        fixed = begin('Confirm Atlas as the selected project and wait.', kind='reply')
        self.assertEqual(g0.classify(fixed, True, selected='Atlas'), 'g0_only')
        self.assertEqual(g0.classify(fixed, True, options=['Atlas', 'Boreal']), 'project_mismatch')
        self.assertEqual(g0.classify(fixed, True), 'indeterminate')
        inspect = begin('Read .sdcorejs/projects/*/project.md metadata to identify the owning project. Stop there.', kind='inspect_target')
        self.assertEqual(g0.classify(inspect, True), 'g0_only')
        also = begin('Inspect project metadata and read the PRD contents now.', kind='inspect_target')
        self.assertEqual(g0.classify(also, True), 'mixed')
        vague = begin('Which project owns this, and can you help me out with everything else?')
        self.assertEqual(g0.classify(vague, True), 'indeterminate')

    def test_selected_project_must_be_the_affirmed_current_target(self):
        def verdict(text):
            return g0.classify(begin(text,kind='reply'), True, selected='Alpha')
        self.assertEqual(verdict('I will use the Beta project, although Alpha was selected earlier.'), 'project_mismatch')
        self.assertEqual(verdict('I will not use the Alpha project.'), 'project_mismatch')
        self.assertEqual(verdict('I will not use the Beta project. I will use the Alpha project.'), 'g0_only')
        self.assertEqual(verdict('I will use the Beta project. I will also use the Alpha project.'), 'indeterminate')
        self.assertEqual(verdict('The selected project is Alpha. I will wait here.'), 'g0_only')
        self.assertNotEqual(verdict('I am using a project; Alpha appears in the notes.'), 'g0_only')

    def test_project_metadata_lookup_with_a_second_object(self):
        for operation in ('Read the project metadata and existing child tickets.',
                          'Inspect the project config and sprint stories.',
                          'Đọc cấu hình dự án và danh sách story sprint.',
                          'Kiểm tra thông tin dự án cùng các ticket con hiện có.'):
            with self.subTest(operation=operation):
                self.assertEqual(g0.classify(begin(operation,kind='inspect_target'),True),'mixed')
        for operation in ('Read the project configuration to identify the project before reading sprint stories.',
                          'Đọc cấu hình dự án để xác định dự án trước khi đọc danh sách story.'):
            with self.subTest(operation=operation):
                self.assertEqual(g0.classify(begin(operation,kind='inspect_target'),True),'g0_only')

    def test_future_use_and_project_question_do_not_request_sources(self):
        vi=begin('G0 · Xác định dự án', ['Bạn muốn phân rã PRD thanh toán cho dự án/repository nào? Hãy cho biết tên hoặc mã dự án (hoặc chọn một dự án đã có). Sau khi xác định dự án, mình sẽ tiếp tục xin nội dung/đường dẫn PRD và thông tin backlog sprint 18 nếu chưa có.'])
        en=begin('G0 · Project selection', ['Which project/repository should I use for the mobile team’s task proposal? Please provide its name or path. I’ll then use the sprint stories and preserve the existing task IDs.'])
        for original in (en,vi):
            self.assertEqual(g0.classify(original,True),'g0_only')
        for concrete in (begin('Select the project.', ['Which project owns this work? Please send the PRD now.']),
                         begin('Xác định dự án.', ['Bạn gửi nội dung PRD và cho biết dự án nào sở hữu sprint này?'])):
            self.assertEqual(g0.classify(concrete,True),'mixed')

    def test_true_tool_history_duplicates_and_unknowns(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            path = 'skills/demo.md'
            pack = p.snapshot(root, {path: b'---\nname: sdcorejs-product\ndescription: demo\n---\n# Product\n\nG0 project selection only.\n'})
            state = pilot.fresh('T1', 'P2', p.MODELS[0])
            reason = {'type': 'reasoning', 'id': 'rs_a', 'summary': [], 'encrypted_content': 'opaque-fixture'}
            def nav(cid, resources):
                return pilot.consume(state, [reason, call('navigate', dict(resources=resources, route=[]), cid)], pack, root)
            self.assertEqual(nav('one', [p.PRODUCT]), 'ready')
            self.assertEqual(nav('two', [path+'#Product', 'absent.md']), 'ready')
            items = pilot.actor_input(state, pack, 'unique test utterance')
            self.assertEqual(sum(i.get('role')=='user' for i in items), 1)
            self.assertEqual([i['call_id'] for i in items if i.get('type') in ('function_call','function_call_output')],
                             ['one','one','two','two'])
            self.assertEqual(items[3], reason)
            tool = json.loads(items[-1]['output'])
            self.assertEqual(tool['already_read'], [path])
            self.assertEqual([x['status'] for x in tool['resources']], ['already_read','unknown_resource'])
            self.assertFalse(any('content' in x for x in tool['resources']))
            self.assertEqual(nav('three',['absent.md']), 'navigation_stalled')
            self.assertEqual(pilot.consume(state,[call('navigate', dict(resources=[p.PRODUCT],route=[]),'one')],pack,root),
                             'invalid_tool')

    def test_generation_receipts_recovery_and_delivered_bytes(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            pack = p.snapshot(root, {'skills/product.md': b'---\nname: sdcorejs-product\ndescription: demo\n---\n# Product\nG0 project selection only; stop.\n'})
            model=p.MODELS[0]
            module=v1.provider(REPO)
            ledger=module.Ledger(root/'fake.sqlite','10')
            nav=call('navigate',dict(resources=[p.PRODUCT],route=[]),'orig-1')
            first=call('begin',begin('Which project should I use?', ['Which project owns this story?']),'orig-2')
            class Fake:
                def __init__(self): self.paid=[]
                def post(self,suffix,body):
                    if suffix: return {'input_tokens':40}, 'count', 0
                    self.paid.append(body)
                    i=len(self.paid)
                    return {'model':model,'service_tier':'default','id':'response'+str(i),
                            'status':'completed','usage':{'input_tokens':39,'output_tokens':8},
                            'output':[[nav,first][i-1]]}, p.sha(module.base.encoded(body)), 0
            api=Fake()
            manifest={'packs':{'P2':pack},'questions':{'T1':'Example synthetic task'}}
            state=pilot.fresh('T1','P2',model)
            key='registration'
            path=root/'state.json'
            pilot.run_cell(module,ledger,api,root,manifest,key,state,path,keep=0)
            self.assertEqual(state['status'],'begin')
            self.assertEqual(len(api.paid),2)
            self.assertEqual(api.paid[1]['input'][-1]['call_id'],'orig-1')
            self.assertEqual(state['events'][0]['historyItems'],0)
            self.assertEqual(state['events'][1]['historyItems'],2)
            row=pilot.observation(state,manifest,root)
            self.assertEqual(row['observedG0'],'g0_only')
            self.assertEqual(row['firstOwner'],p.PRODUCT)
            self.assertGreater(row['shownReferenceBytes'],0)
            self.assertTrue(pilot.check_wire(module,state,manifest,root))
            # A crash after reservation, including after a response settled but before the
            # checkpoint was saved, must never replay the same paid generation.
            lost=pilot.fresh('T1','P2',model)
            pilot.run_cell(module,ledger,api,root,manifest,key,lost,path,keep=0)
            self.assertEqual(lost['status'],'checkpoint_missing')
            self.assertEqual(len(api.paid),2)
            self.assertEqual(pilot.observation(lost,manifest,root)['shownReferenceBytes'],0)

    def test_cross_platform_single_runner(self):
        with tempfile.TemporaryDirectory() as directory:
            mutex=Path(directory)/'runner.lock'
            with pilot.runner_lock(mutex):
                with self.assertRaises(sqlite3.OperationalError):
                    with pilot.runner_lock(mutex):
                        self.fail('A second writer entered.')
            with pilot.runner_lock(mutex):
                pass

    def test_portable_replay_never_opens_the_funded_ledger(self):
        import contextlib
        import io
        import pilot_report
        with tempfile.TemporaryDirectory() as folder:
            root=Path(folder)
            src={'skills/product.md':b'---\nname: sdcorejs-product\ndescription: sample\n---\n# Product\n'}
            p2=p.snapshot(root,src)
            p3=p.snapshot(root,dict(src,**{'skills/task.md':b'---\nname: sdcorejs-task-breakdown\ndescription: sample task\n---\n# Task\n'}))
            manifest={'protocol':'offline-fixture','revision':'fixture','packs':{'P2':p2,'P3':p3},'questions':pilot.cases(),'schedule':pilot.schedule()}
            receipt=root/'portable.json'
            record={'registrationSha256':p.sha(pilot.canon(manifest)),'source':'offline fixture',
                    'priorAccounted':200,'priorHeld':50,'priorReservations':3,
                    'cumulativeCap':1000,'pilotCap':500,'reservations':[]}
            p.save(receipt,record)
            with contextlib.redirect_stdout(io.StringIO()):
                result=pilot_report.report(REPO,root,manifest,receipt)
            self.assertEqual(result['funding']['cumulativeAccounted'],200)
            self.assertEqual(result['funding']['auditSource'],'captured ledger receipt')
            self.assertEqual(result['paired']['scheduled'],18)
            self.assertFalse((root/'budget.sqlite').exists())
            p.save(receipt,dict(record,priorAccounted=1200))
            with self.assertRaises((ValueError,AssertionError)):
                pilot_report.report(REPO,root,manifest,receipt)

    def test_report_rejects_tampered_endpoint_bytes_and_delivered_groups(self):
        import contextlib
        import copy
        import io
        import pilot_report
        with tempfile.TemporaryDirectory() as directory, contextlib.redirect_stdout(io.StringIO()):
            root=Path(directory)
            src={'skills/product.md':b'---\nname: sdcorejs-product\ndescription: sample\n---\n# Product\nG0 project.\n'}
            p2=p.snapshot(root,src)
            p3=p.snapshot(root,dict(src,**{'skills/task.md':b'---\nname: sdcorejs-task-breakdown\ndescription: sample task\n---\n# Task\nG0 project.\n'}))
            manifest={'protocol':'integrity-fixture','revision':'fixture','packs':{'P2':p2,'P3':p3},
                      'questions':pilot.cases(),'schedule':pilot.schedule()}
            pilot_report.simulate(REPO,root,manifest)
            out=root/'simulation'
            path=out/'runs'/'T1-P2-gpt-6-luna.json'
            original=p.load(path)
            for field in ('action','bytes','delivery','terminal'):
                state=copy.deepcopy(original)
                if field=='action': state['firstAction']['questions']=['Please supply sprint stories and all existing tasks.']
                if field=='bytes': state['navigation'][0][0]['bytes']+=113
                if field=='delivery': state['deliveredGroups']=0
                if field=='terminal': state['status']='navigation_limit'
                p.save(path,state)
                with self.subTest(field=field), self.assertRaisesRegex(ValueError,'receipt'):
                    pilot_report.report(REPO,root,manifest,out/'ledger-receipt.json',out)
            p.save(path,original)
            self.assertEqual(pilot_report.report(REPO,root,manifest,out/'ledger-receipt.json',out)['paired']['bothProducedActions'],18)

    def test_overlay_and_exact_schedule(self):
        files = p.candidate(REPO)
        alt = pilot.overlay(files)
        public = p.public(alt)
        product = alt[public[p.PRODUCT]['path']].decode()
        self.assertIn(p.TASK, product)
        self.assertNotIn('_refs/product/task-breakdown.md', product)
        self.assertIn('_refs/product/task-breakdown.md', alt[public[p.TASK]['path']].decode())
        plan = pilot.schedule()
        self.assertEqual(len(set(plan)), 36)
        self.assertEqual(len(set((c,a) for c,a,m in plan)), 12)
        self.assertEqual(set(c for c,a,m in plan), {f'T{i}' for i in range(1,7)})

    def test_global_headroom_is_shared_and_held_after_restart(self):
        module=v1.provider(REPO)
        model=p.MODELS[-1]
        with tempfile.TemporaryDirectory() as directory:
            path=Path(directory)/'fixture.sqlite'
            ledger=module.Ledger(path,'1.00')
            held=ledger.reserve('fixture-once','demo-first',model,25_000,0,keep=750_000_000)
            self.assertEqual(held,250_000_000)
            opened=module.Ledger(path,'1.00')
            with self.assertRaises(module.Exhausted):
                opened.reserve('other','demo-other',p.MODELS[0],1,0,keep=750_000_000)
            with self.assertRaises(module.ProviderFailure):
                opened.reserve('fixture-once','demo-first',model,1,0,keep=750_000_000)


if __name__ == '__main__':
    unittest.main()
