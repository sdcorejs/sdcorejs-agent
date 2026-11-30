"""Standard-tier OpenAI Responses with a crash-safe, shared USD budget."""
import importlib.util
import json
import re
import sqlite3
from contextlib import closing, contextmanager
from decimal import Decimal
from pathlib import Path
from typing import NamedTuple


HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('recorded_responses', HERE / 'early-loop-provider.py')
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)
Exhausted, ProviderFailure = base.Exhausted, base.ProviderFailure
RATES = json.loads((HERE / 'model-family-prices.json').read_bytes())['rates']
# Integer nanodollars avoid rounding down any single preauthorization.
NANOS = 1_000_000_000
TARIFF = {model: {k: int(Decimal(v) * 1000) for k, v in fields.items()} for model, fields in RATES.items()}
MAX_USD = Decimal('8.75')
INPUT_MARGIN = 256


class Limits(NamedTuple):
    turns: int = 22
    per_output: int = 2400
    total_output: int = 16000
    total_input: int = 100000
    tools: int = 48
    window: int = 13500
    cell_usd: str | None = None
    final_output: int = 640


def amount(usd):
    n = Decimal(str(usd)) * NANOS
    if not n.is_finite() or n <= 0 or n != n.to_integral_value():
        raise ValueError('Use a positive budget precise to at most nine decimal places.')
    return int(n)


def token_count(value):
    if type(value) is not int or value < 0:
        raise ValueError('Invalid provider token count.')
    return value


def meter(model, usage):
    n, out = token_count(usage['input_tokens']), token_count(usage['output_tokens'])
    detail = usage.get('input_tokens_details', {})
    cached = token_count(detail.get('cached_tokens', 0))
    known = 'cache_write_tokens' in detail
    written = token_count(detail['cache_write_tokens']) if known else n - cached
    split = detail.get('cache_write_tokens_details') or {}
    if cached + written > n or written < 0 or split.get('ttl_12h_tokens', 0) != 0:
        raise ValueError('Unexpected cache usage or retention.')
    if 'ttl_30m_tokens' in split and token_count(split['ttl_30m_tokens']) != written:
        raise ValueError('Cache write subtotals disagree.')
    if token_count((usage.get('output_tokens_details') or {}).get('reasoning_tokens', 0)) > out:
        raise ValueError('Reasoning token count exceeds all output.')
    p = TARIFF[model]
    charge = (n - cached - written) * p['input'] + cached * p['cached'] + written * p['write30m'] + out * p['output']
    return n, cached, out, charge, known


class Ledger:
    """One local database for every arm, trial, worker and prospective generation."""
    def __init__(self, path, ceiling_usd=MAX_USD):
        self.path = Path(path)
        self.cap = amount(ceiling_usd)
        if self.cap > amount(MAX_USD):
            raise ValueError('Study ceiling exceeds the authorized USD allocation.')
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self.path.touch(mode=0o600, exist_ok=True)
        with self.transaction() as db:
            db.execute('CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY, ceiling INTEGER, prices TEXT, stopped INTEGER)')
            db.execute('''CREATE TABLE IF NOT EXISTS calls (
              request TEXT PRIMARY KEY, cell TEXT NOT NULL, model TEXT NOT NULL, max_input INTEGER, max_output INTEGER,
              reserved INTEGER, accounted INTEGER, metered INTEGER DEFAULT 0, known_writes INTEGER DEFAULT 0, response TEXT)''')
            prices = base.digest(base.encoded(RATES))
            db.execute('INSERT OR IGNORE INTO settings VALUES (1, ?, ?, 0)', (self.cap, prices))
            if tuple(db.execute('SELECT ceiling,prices FROM settings WHERE id=1').fetchone()) != (self.cap, prices):
                raise ValueError('Existing shared ledger uses another price table or budget.')

    @contextmanager
    def transaction(self):
        with closing(sqlite3.connect(self.path, isolation_level=None, timeout=45)) as db:
            db.row_factory = sqlite3.Row
            db.execute('BEGIN IMMEDIATE')
            try:
                yield db
            except BaseException:
                db.rollback()
                raise
            else:
                db.commit()

    def _available(self, db, cell, model, cell_usd):
        if db.execute('SELECT stopped FROM settings').fetchone()[0]:
            raise ProviderFailure('A previous response disagreed with the registered billing contract.')
        total, own = db.execute('''SELECT coalesce(sum(accounted),0),
            coalesce(sum(CASE WHEN cell=? AND model=? THEN accounted ELSE 0 END),0) FROM calls''', (cell, model)).fetchone()
        available = self.cap - total
        return min(available, amount(cell_usd) - own) if cell_usd is not None else available

    def available(self, cell, model, cell_usd):
        with self.transaction() as db:
            return self._available(db, cell, model, cell_usd)

    def reserve(self, key, cell, model, max_input, max_output, cell_usd=None, keep=0):
        p = TARIFF[model]
        bound = token_count(max_input) * p['write30m'] + token_count(max_output) * p['output']
        with self.transaction() as db:
            if db.execute('SELECT 1 FROM calls WHERE request=?', (key,)).fetchone():
                raise ProviderFailure('Request already reserved. Do not replay an uncertain generation.')
            if bound + token_count(keep) > self._available(db, cell, model, cell_usd):
                raise Exhausted('USD headroom insufficient for a full preauthorization.')
            db.execute('INSERT INTO calls(request,cell,model,max_input,max_output,reserved,accounted) VALUES(?,?,?,?,?,?,?)',
                       (key, cell, model, max_input, max_output, bound, bound))
        return bound

    def settle(self, key, model, usage, response):
        problem = False
        with self.transaction() as db:
            row = db.execute('SELECT * FROM calls WHERE request=?', (key,)).fetchone()
            if row is None or row['metered']:
                raise ProviderFailure('Settlement requires an outstanding unique reservation.')
            try:
                n, cached, out, charge, known = meter(model, usage)
                if (model != row['model'] or n > row['max_input'] or out > row['max_output'] or
                        charge > row['reserved'] or not response or db.execute('SELECT 1 FROM calls WHERE response=?', (response,)).fetchone()):
                    raise ValueError('Response outside registered bounds or duplicated.')
            except (AttributeError, KeyError, TypeError, ValueError):
                problem = True
                db.execute('UPDATE settings SET stopped=1')
            else:
                db.execute('UPDATE calls SET metered=1,known_writes=?,accounted=?,response=? WHERE request=?',
                           (known, charge, response, key))
        if problem:
            raise ProviderFailure('Unreconciled model usage. Keep the preauthorization and halt further spending.')
        return charge

    def snapshot(self):
        with self.transaction() as db:
            rows = [dict(r) for r in db.execute('SELECT * FROM calls ORDER BY rowid')]
            stopped = bool(db.execute('SELECT stopped FROM settings').fetchone()[0])
        accounted = sum(r['accounted'] for r in rows)
        return {'currency': 'USD', 'ceilingUSD': self.cap/NANOS, 'accountedUSD': accounted/NANOS,
                'pendingUSD':sum(r['accounted'] for r in rows if not r['metered'])/NANOS,
                'meteredUSD':sum(r['accounted'] for r in rows if r['metered'])/NANOS,
                'generationCount':len(rows), 'pendingCount':sum(not r['metered'] for r in rows),
                'uncertainWritesCount':sum(r['metered'] and not r['known_writes'] for r in rows),
                'stopped':stopped,'unit':'nanodollars','reservations':rows}


class Session(base.Session):
    def __init__(self, key, tools, initial, folder, *, model, ledger, limits=None, effort='low', cell=None):
        super().__init__(key, tools, initial, Path(folder))
        if model not in TARIFF or effort not in ('low','medium','high') or not tools or any(t.get('type') != 'function' for t in tools):
            raise ValueError('Supply a registered model, effort and local function tools only.')
        self.model = model
        self.effort = effort
        self.ledger = ledger
        self.cell = cell or self.folder.name
        if not re.fullmatch(r'[\w.-]{1,120}',self.cell):
            raise ValueError('Provide a short public cell identifier.')
        self.limits = limits or Limits()
        l = self.limits
        if (any(type(v) is not int or v <= 0 for v in (l.turns,l.per_output,l.total_output,l.total_input,l.tools,l.window,l.final_output))
                or l.per_output < 16 or l.window > 270000 or l.window <= INPUT_MARGIN):
            raise ValueError('Invalid short-context working limits.')
        self.opaque_by_call = {}
        self.closed_to_spending = False
        self.accounted = 0
        self.finish_only = False
        self.last_text = ''
        self.final_input = None

    def conversation(self, groups):
        history = list(self.initial)
        for group in groups:
            for message in group:
                if message.get('type') == 'function_call':
                    history.extend(self.opaque_by_call.get(message['call_id'], ()))
                history.append(message)
        return history

    def request(self, groups, final):
        inp = self.conversation(groups)
        tools = self.tools
        if final:
            inp.append({'role':'user','content':'Use deliver for the verified status. Report partial for any required result you cannot substantiate from the current evidence.'})
            tools = [t for t in tools if t['name'] == 'deliver']
        return {'model':self.model,'input':inp,'tools':tools,'tool_choice':'required'}

    def count(self, common):
        count, _, _ = self.post('/input_tokens', common)
        self.counts += 1
        return token_count(count['input_tokens'])

    def plan_call(self, left_in, left_out, final, key):
        l, price = self.limits, TARIFF[self.model]
        keep_in, keep_out = 0, 0
        if not final:
            if self.final_input is None:
                self.final_input = self.count(self.request([], True)) + INPUT_MARGIN
            keep_in = self.final_input
            keep_out = min(l.final_output, l.per_output)
        keep_usd = keep_in * price['write30m'] + keep_out * price['output']
        available = self.ledger.available(self.cell, self.model, l.cell_usd) - keep_usd
        preferred = min(l.final_output if final else l.per_output, l.per_output, left_out - keep_out)
        groups = list(self.groups)
        while True:
            common = self.request(groups, final)
            prospective = self.count(common)
            upper = prospective + INPUT_MARGIN
            affordable = (available - upper * price['write30m']) // price['output']
            cap = min(preferred, affordable)
            if upper <= min(l.window, left_in-keep_in) and cap >= (16 if final else min(128,l.per_output)):
                held = self.ledger.reserve(key,self.cell,self.model,upper,cap,l.cell_usd, keep=keep_usd)
                return common, prospective, upper, cap, held
            if not groups:
                raise Exhausted('No registered input, output or USD headroom for this turn.')
            groups.pop(0)

    def generate(self):
        if self.closed_to_spending:
            raise ProviderFailure('Previous generation unresolved. Do not retry.')
        l = self.limits
        left_in, left_out = l.total_input-self.spent['input'], l.total_output-self.spent['output']
        if len(self.requests) >= l.turns or self.actions >= l.tools or left_out < 16 or left_in <= INPUT_MARGIN:
            raise Exhausted('Session reached its registered resource ceiling.')
        last = self.finish_only or len(self.requests) == l.turns-1 or self.actions == l.tools-1
        key = base.digest(base.encoded([self.model,self.cell,len(self.requests)+1]))
        try:
            common, prospective, upper, cap, held = self.plan_call(left_in,left_out,last,key)
        except Exhausted:
            if last:
                raise
            last = True
            common, prospective, upper, cap, held = self.plan_call(left_in,left_out,last,key)
        payload = dict(common,service_tier='default',store=False,reasoning={'effort':self.effort},
                       include=['reasoning.encrypted_content'],prompt_cache_options={'ttl':'30m'},
                       parallel_tool_calls=False,max_output_tokens=cap)
        self.accounted += held
        self.closed_to_spending = True
        result, request_sha, elapsed = self.post('',payload)
        returned = result.get('model','')
        # Accept a dated version of the requested model family; log its actual identity.
        same_model = returned == self.model or re.fullmatch(re.escape(self.model) + r'-\d{4}-\d{2}-\d{2}', returned)
        if not same_model or result.get('service_tier') != 'default':
            self.ledger.settle(key,'invalid-model-or-tier',{},'')
        usage = result['usage']
        response = base.digest(result['id'])
        charge = self.ledger.settle(key,self.model,usage,response)
        self.accounted += charge - held
        self.spent['input'] += usage['input_tokens']
        self.spent['output'] += usage['output_tokens']
        self.spent['cached'] += (usage.get('input_tokens_details') or {}).get('cached_tokens',0)
        output = result.get('output',[])
        calls = [v for v in output if v['type'] == 'function_call']
        self.last_text = '\n'.join(c['text'] for v in output if v['type']=='message' for c in v.get('content',[])
                                  if c.get('type')=='output_text' and isinstance(c.get('text'),str))
        index = len(self.requests) + 1
        record = dict(n=index, model=returned,requestedModel=self.model,status=result['status'],
                      tier=result['service_tier'],effort=self.effort,payloadSha256=request_sha,responseSha256=response,
                      prospectiveInput=prospective,inputBound=upper,cap=cap,usage=usage,seconds=elapsed,
                      finalOnly=last,accountedNanodollars=charge,reservation=key,incomplete=(result.get('incomplete_details') or {}).get('reason'))
        if self.last_text and not calls:
            record.update(naturalTextSha256=base.digest(self.last_text), naturalTextChars=len(self.last_text))
            (self.folder / f'natural-{index}.txt').write_text(self.last_text)
        self.requests.append(record)
        self.event(record)
        self.closed_to_spending = False
        if calls:
            reasons = [v for v in output if v['type'] == 'reasoning' and v.get('encrypted_content')]
            self.opaque_by_call[calls[0]['call_id']] = reasons
        return calls

    def cost(self):
        return self.accounted / NANOS
