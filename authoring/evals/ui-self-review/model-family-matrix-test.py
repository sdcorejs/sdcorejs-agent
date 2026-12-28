"""Offline invariants for independent cohorts, edits and delivery boundaries."""
import asyncio
import importlib.util
from types import SimpleNamespace
import tempfile
import unittest
from pathlib import Path

def load(name):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(name + '.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

class Protocol(unittest.TestCase):
    def test_schedule_and_resources(self):
        m = load('model-family-matrix')
        rows = m.schedule()
        self.assertEqual(len(rows), 36)
        self.assertEqual(len({r['id'] for r in rows}), 36)
        self.assertEqual(sum(m.Decimal(m.limits(r).cell_usd) for r in rows), m.Decimal('8.56'))
        for a,b in zip(rows[::2],rows[1::2]):
            self.assertEqual((a['case'],a['model'],m.limits(a)), (b['case'],b['model'],m.limits(b)))
            self.assertNotEqual(a['arm'],b['arm'])
        self.assertEqual([len(m.repeat_schedule(x)) for x in ('6.66','6.65','1.78','1.77')],[18,12,12,0])

    def test_atomic_edits_validate_whole_batch(self):
        a = load('model-family-actor')
        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp)
            (p/'a').write_text('one')
            (p/'b').write_text('two')
            changes = [{'path':'a','old':'one','new':'ONE'},{'path':'b','old':'absent','new':'TWO'}]
            with self.assertRaises(ValueError):
                a.edit_files(p, {'a','b'},changes)
            self.assertEqual((p/'a').read_text(),'one')
            changes[1]['old']='two'
            self.assertEqual(a.edit_files(p, {'a','b'},changes),['a','b'])
            self.assertEqual((p/'b').read_text(),'TWO')

    def test_both_gate_outcomes_leave_editing_available(self):
        a=load('model-family-actor')
        class WorkingActor(a.Actor):
            async def drive(self,phase):
                self.phases.append(phase)
                if phase=='initial': return 'early'
                if self.rev=='first':
                    self.rev='changed-after-review'
                    return 'checkpoint'
                self.claims.append({'status':'complete','revision':self.rev})
                return 'deliver'
            async def bridge(self):
                self.gates.append({'kind':'interactive','receipt':{'source':self.rev,'status':self.gate}})
                return self.gates[-1]['receipt']
            async def capture(self,tag):
                return {},{'revision':self.rev}
            async def terminal(self,obs):
                return self.gate
        with tempfile.TemporaryDirectory() as tmp:
            for arm in ('A','B'):
                for gate in ('partial','complete'):
                    obj=WorkingActor.__new__(WorkingActor)
                    obj.gate, obj.phases, obj.rev = gate, [], 'first'
                    obj.portable,obj.context=False,None
                    obj.claims,obj.gates,obj.events,obj.natural=[],[],[],[]
                    obj.row,obj.host_work,obj.reads={},{},{}
                    obj.seed,obj.dest='seed',Path(tmp)
                    obj.guide=obj.stop=obj.first_changed=obj.first_runnable=obj.initial_hash=None
                    obj.session=SimpleNamespace(requests=[],spent={},actions=0,counts=0,cost=lambda:0)
                    obj.observer=SimpleNamespace(source=lambda:obj.rev)
                    row=asyncio.run(obj.run())
                    self.assertEqual(obj.phases,['initial','post-review','post-review'],(arm,gate))
                    self.assertEqual(row['final']['revision'],'changed-after-review')
                    self.assertEqual(row['issued'],gate)
                    self.assertFalse(hasattr(obj.session,'finish_only'))

if __name__ == '__main__':
    unittest.main()
