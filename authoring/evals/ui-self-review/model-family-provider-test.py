"""Offline accounting, continuation and preflight controls for the public trial."""
import concurrent.futures
import importlib.util
import json
import tempfile
import unittest
from pathlib import Path


def load(name):
    path = Path(__file__).with_name(name + '.py')
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


api = load('model-family-provider')
MODEL = 'gpt-6.2-astra'


class BillingTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = Path(self.tmp.name)
        self.db = self.path / 'ledger.db'
        self.tools = [{'name': 'deliver', 'type': 'function'}]

    def test_atomic_reservations_and_restart_keep_unknown_costs(self):
        ledger = api.Ledger(self.db, ceiling_usd='0.01')

        def one(i):
            try:
                ledger.reserve('r'+str(i), 'test', MODEL, 600, 30)
                return True
            except api.Exhausted:
                return False

        with concurrent.futures.ThreadPoolExecutor(8) as executor:
            self.assertEqual(sum(executor.map(one, range(8))), 1)
        reopened = api.Ledger(self.db, ceiling_usd='0.01')
        self.assertAlmostEqual(reopened.snapshot()['accountedUSD'], .0072)
        self.assertEqual(reopened.snapshot()['pendingCount'], 1)
        with self.assertRaises(ValueError):
            api.Ledger(self.db, ceiling_usd='8.75')
        with self.assertRaises(ValueError):
            api.Ledger(self.path / 'other.db', ceiling_usd='8.76')

    def test_deduplicated_requests_and_disjoint_write_read_reasoning(self):
        ledger = api.Ledger(self.db)
        ledger.reserve('r1', 'case', MODEL, 1000, 500)
        meta = {'input_tokens': 850, 'input_tokens_details': {'cached_tokens': 300, 'cache_write_tokens': 120,
                'cache_write_tokens_details': {'ttl_30m_tokens':120,'ttl_12h_tokens':0}},
                'output_tokens': 130, 'output_tokens_details': {'reasoning_tokens': 90}}
        ledger.settle('r1', MODEL, meta, 'resp-digest')
        expected = ((850-300-120)*8+300*.4+120*10+130*40)/1e6
        self.assertAlmostEqual(ledger.snapshot()['accountedUSD'], expected)
        self.assertEqual(ledger.snapshot()['pendingCount'], 0)
        with self.assertRaises(api.ProviderFailure):
            ledger.reserve('r1', 'case', MODEL, 1000, 500)

    def test_missing_write_counts_keep_the_non_cached_maximum(self):
        ledger=api.Ledger(self.db)
        ledger.reserve('r1','case',MODEL,100,10)
        ledger.settle('r1',MODEL,{'input_tokens':100,'input_tokens_details':{'cached_tokens':90},
                      'output_tokens':10},'resp-digest')
        self.assertEqual(ledger.snapshot()['uncertainWritesCount'],1)
        self.assertAlmostEqual(ledger.snapshot()['accountedUSD'], (90*.4+10*10+10*40)/1e6)

    def test_transport_error_spends_reservation_without_retry(self):
        ledger = api.Ledger(self.db)
        s = api.Session('fake', self.tools, [{'role':'user','content':'task'}],self.path,
                        model=MODEL,ledger=ledger,limits=api.Limits(per_output=400))
        seen = []
        def post(url,payload):
            seen.append(url)
            if url: return {'input_tokens':40},'',0
            self.assertEqual(payload['service_tier'],'default')
            self.assertFalse(payload['store'])
            self.assertEqual(payload['reasoning'],{'effort':'low'})
            self.assertNotIn('temperature',payload)
            self.assertEqual(payload['max_output_tokens'],400)
            raise api.ProviderFailure('unconfirmed transport')
        s.post=post
        with self.assertRaises(api.ProviderFailure): s.generate()
        self.assertEqual(seen, ['/input_tokens','/input_tokens',''])
        self.assertEqual(s.cost(),ledger.snapshot()['pendingUSD'])
        with self.assertRaises(api.ProviderFailure): s.generate()
        self.assertEqual(ledger.snapshot()['pendingCount'],1)

    def test_invalid_metering_preserves_reservation_and_blocks_further_calls(self):
        ledger=api.Ledger(self.db)
        ledger.reserve('r1','case',MODEL,100,50)
        for bad in ({'input_tokens':101,'output_tokens':20},
                    {'input_tokens':60,'output_tokens':51},
                    {'input_tokens':70,'output_tokens':10,'input_tokens_details':{'cached_tokens':60,'cache_write_tokens':15}},
                    {'input_tokens':True,'output_tokens':1}):
            with self.assertRaises(api.ProviderFailure):
                ledger.settle('r1',MODEL,bad,'digest')
        self.assertEqual(ledger.snapshot()['pendingCount'],1)
        with self.assertRaises(api.ProviderFailure):
            ledger.reserve('r2','case',MODEL,80,20)

    def test_replays_encrypted_reasoning_once_with_its_tool(self):
        with tempfile.TemporaryDirectory() as directory:
            folder=Path(directory)
            s=api.Session('fake',self.tools,[{'role':'user','content':'task'}],folder,model=MODEL,ledger=api.Ledger(folder/'ledger.db'))
            calls=[]
            def post(url,p):
                if url: return {'input_tokens':50},'',0
                calls.append(p)
                reason={'type':'reasoning','id':'rs_1','encrypted_content':'opaque','summary':[]}
                fun={'type':'function_call','name':'deliver','call_id':'c'+str(len(calls)),'arguments':'{}'}
                return {'id':'r'+str(len(calls)),'model':MODEL,'status':'completed','service_tier':'default',
                    'usage':{'input_tokens':51,'output_tokens':22,'input_tokens_details':{'cached_tokens':0,'cache_write_tokens':0}},
                    'output':[reason,fun]},'hash',.1
            s.post=post
            [f]=s.generate()
            s.groups.append([f, {'type':'function_call_output','call_id':f['call_id'],'output':'done'}])
            s.generate()
            self.assertEqual([r.get('type') for r in calls[1]['input']], [None,'reasoning','function_call','function_call_output'])
            self.assertNotIn('opaque',(folder/'provider.jsonl').read_text())
            self.assertEqual(s.counts,3)

    def test_paid_tools_and_low_cell_budget_cannot_start_generation(self):
        ledger=api.Ledger(self.db)
        with self.assertRaises(ValueError):
            api.Session('fake',[{'type':'web_search'}],[],self.path,model=MODEL,ledger=ledger)
        s=api.Session('fake', self.tools, [], self.path,model=MODEL,ledger=ledger,limits=api.Limits(cell_usd='0.000001'))
        def post(url, _):
            self.assertEqual(url,'/input_tokens')
            return {'input_tokens':100},'',0
        s.post=post
        with self.assertRaises(api.Exhausted):s.generate()
        self.assertEqual(ledger.snapshot()['generationCount'],0)

    def test_wrong_tier_or_another_model_preserves_the_hold_and_halts_ledger(self):
        for i,(model,tier) in enumerate([(MODEL,'priority'),('gpt-6-sol','default')]):
            folder=self.path/str(i);folder.mkdir()
            ledger=api.Ledger(folder/'ledger.db')
            s=api.Session('fake',self.tools,[],folder,model=MODEL,ledger=ledger)
            s.post=lambda url,p: ({'input_tokens':50} if url else {'model':model,'service_tier':tier},'hash',0)
            with self.assertRaises(api.ProviderFailure):s.generate()
            summary=ledger.snapshot()
            self.assertEqual(summary['pendingCount'],1)
            self.assertTrue(summary['stopped'])

    def test_output_adapts_to_cell_and_reserves_an_honest_final_answer(self):
        ledger=api.Ledger(self.db)
        tools=self.tools+[{'name':'edit','type':'function'}]
        s=api.Session('fake',tools,[{'role':'user','content':'task'}],self.path,model=MODEL,ledger=ledger,
                      limits=api.Limits(per_output=4096,cell_usd='0.060',total_input=1200))
        calls=[]
        def post(url,payload):
            if url:return {'input_tokens':100},'',0
            calls.append(payload)
            cap=payload['max_output_tokens']
            return {'id':'r'+str(len(calls)),'model':MODEL,'service_tier':'default','status':'completed',
                    'usage':{'input_tokens':130,'output_tokens':cap,'input_tokens_details':{'cache_write_tokens':130}},
                    'output':[{'type':'message','content':[{'type':'output_text','text':'The page still needs verification.'}]}]},'hash',.2
        s.post=post
        self.assertEqual(s.generate(),[])
        self.assertEqual(len(calls[0]['tools']),2)
        self.assertLess(calls[0]['max_output_tokens'],4096)
        s.finish_only=True
        self.assertEqual(s.generate(),[])
        self.assertEqual(calls[1]['tools'],self.tools)
        self.assertEqual(s.last_text,'The page still needs verification.')
        self.assertEqual(s.requests[-1]['naturalTextSha256'],api.base.digest(s.last_text))
        self.assertTrue((self.path/'natural-2.txt').is_file())
        self.assertNotIn(s.last_text,(self.path/'provider.jsonl').read_text())
        self.assertLessEqual(ledger.snapshot()['accountedUSD'],.060)


if __name__ == '__main__':
    unittest.main()
