"""Offline invariants for the separately registered B/C field-preservation study."""
import importlib.util
import json
import unittest
from decimal import Decimal
from pathlib import Path

def study():
    path=Path(__file__).with_name('ui-field-transfer.py')
    s=importlib.util.spec_from_file_location('transfer',path)
    module=importlib.util.module_from_spec(s)
    s.loader.exec_module(module)
    return module

class Study(unittest.TestCase):
    def test_matched_30_and_incremental_dollars(self):
        m=study()
        rows=m.schedule()
        self.assertEqual(30,len(rows))
        self.assertEqual(30,len({r['id'] for r in rows}))
        self.assertEqual(Decimal('6.61'),sum(Decimal(m.limits(r).cell_usd) for r in rows))
        for b,c in zip(rows[0::2],rows[1::2]):
            self.assertEqual({b['arm'],c['arm']},{'B','C'})
            self.assertEqual((b['model'],b['case'],m.limits(b)),(c['model'],c['case'],m.limits(c)))
        self.assertEqual(6,sum(r['cohort']=='portable' for r in rows))

    def test_portable_accepts_free_final_and_preserves_mixed_text(self):
        m=study()
        sess=m.Session.__new__(m.Session)
        sess.model=m.core.MODELS[0]; sess.tools=[{'name':'read'},{'name':'deliver'}]; sess.initial=[];sess.opaque_by_call={}
        sess.portable=True
        self.assertEqual('auto',sess.request([],False)['tool_choice'])
        last=sess.request([],True)
        self.assertEqual('auto',last['tool_choice'])
        self.assertNotIn('Use deliver',json.dumps(last['input']))
        output=[{'type':'message','content':[{'type':'output_text','text':'I finished the edit.'}]},
                {'type':'function_call','name':'observe','arguments':'{}'},
                {'type':'message','content':[{'type':'refusal','refusal':'I cannot confirm completion.'}]}]
        self.assertEqual([('output_text',0),('refusal',2)],[(v['kind'],v['position']) for v in m.visible_messages(output)])

if __name__=='__main__': unittest.main()
