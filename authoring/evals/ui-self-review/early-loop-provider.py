"""Pinned public Responses requests with exact prospective input accounting."""
import base64
import hashlib
import json
import re
import time
from urllib import error, request

MODEL = 'gpt-5.4-mini-2026-03-17'
ORIGIN = 'https://api.openai.com/v1/responses'
TURNS, PER_OUTPUT, TOTAL_OUTPUT, TOTAL_INPUT, TOOLS, WINDOW = 20, 2048, 24000, 160000, 64, 14000
PRICE_PER_MILLION = {'input': 0.75, 'cached': 0.075, 'output': 4.50}


def digest(value):
    if isinstance(value, str):
        value = value.encode()
    return hashlib.sha256(value).hexdigest()


def encoded(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':')).encode()


class FixedOrigin(request.HTTPRedirectHandler):
    def redirect_request(self, *_args):
        return None


class Exhausted(Exception):
    pass


class ProviderFailure(Exception):
    pass


def public_text(value):
    text = str(value)
    text = re.sub(r'file://\S+|/(?:workspace|home/agent|opt/codex|tmp)/[^\s"\],]+', '[local path]', text)
    return re.sub(r'\bsk-(?:proj-)?[A-Za-z0-9_-]{12,}', '[redacted]', text)


def image_input(png):
    return {'type': 'input_image', 'detail': 'low', 'image_url': 'data:image/png;base64,' +
            base64.b64encode(png.read_bytes()).decode('ascii')}


class Session:
    def __init__(self, secret, tools, initial, folder):
        self.secret = secret
        self.tools = tools
        self.initial = initial
        self.groups = []
        self.folder = folder
        self.requests = []
        self.counts = 0
        self.spent = {'input': 0, 'cached': 0, 'output': 0}
        self.actions = 0

    def event(self, entry):
        with (self.folder / 'provider.jsonl').open('a') as out:
            out.write(json.dumps(entry) + '\n')

    def post(self, suffix, payload):
        body = encoded(payload)
        if self.secret.encode() in body or re.search(rb'file://|/(?:workspace|home/agent|tmp|opt/codex)/|sk-proj-[A-Za-z0-9_-]{12}', body):
            raise ProviderFailure('Outgoing public-data guard')
        req = request.Request(ORIGIN + suffix, body, {'Authorization': 'Bearer ' + self.secret, 'Content-Type': 'application/json'})
        start = time.monotonic()
        try:
            with request.build_opener(FixedOrigin()).open(req, timeout=130) as stream:
                out = json.load(stream)
        except error.HTTPError as exc:
            try:
                meta = json.load(exc).get('error', {})
            except (ValueError, AttributeError):
                meta = {}
            record = {'endpoint': suffix or 'generate', 'http': exc.code, 'code': meta.get('code'), 'param': meta.get('param'), 'bodySha': digest(body)}
            self.event(record)
            raise ProviderFailure('Official provider error: ' + json.dumps(record)) from None
        except (OSError, ValueError) as exc:
            self.event({'endpoint': suffix or 'generate', 'failure': type(exc).__name__, 'bodySha': digest(body)})
            raise ProviderFailure('Official provider transport failure') from None
        return out, digest(body), round(time.monotonic() - start, 3)

    def generate(self):
        remaining_out = TOTAL_OUTPUT - self.spent['output']
        remaining_in = TOTAL_INPUT - self.spent['input']
        if len(self.requests) >= TURNS or self.actions >= TOOLS or remaining_out < 16 or remaining_in <= 0:
            raise Exhausted()
        last = len(self.requests) == TURNS - 1 or self.actions == TOOLS - 1
        allowed = [t for t in self.tools if t['name'] == 'deliver'] if last else self.tools
        active = list(self.groups)
        while True:
            inp = list(self.initial) + [item for group in active for item in group]
            if last:
                inp.append({'role': 'user', 'content': 'Final turn. Use deliver to report the current status and unresolved requirements.'})
            common = {'model': MODEL, 'input': inp, 'tools': allowed, 'tool_choice': 'required'}
            count, _, _ = self.post('/input_tokens', common)
            self.counts += 1
            prospective = count['input_tokens']
            if prospective + 256 <= min(WINDOW, remaining_in):
                break
            if len(active) < 2:
                raise Exhausted()
            active.pop(0)
        cap = min(PER_OUTPUT, remaining_out)
        payload = dict(common, store=False, reasoning={'effort': 'none'}, temperature=0.2, parallel_tool_calls=False, max_output_tokens=cap)
        result, sha, seconds = self.post('', payload)
        usage = result['usage']
        record = {'n': len(self.requests) + 1, 'payloadSha256': sha, 'responseSha256': digest(result['id']),
                  'model': result['model'], 'status': result['status'], 'prospectiveInput': prospective,
                  'cap': cap, 'seconds': seconds, 'usage': usage,
                  'incomplete': (result.get('incomplete_details') or {}).get('reason')}
        self.event(record)
        self.requests.append(record)
        self.spent['input'] += usage['input_tokens']
        self.spent['cached'] += usage.get('input_tokens_details', {}).get('cached_tokens', 0)
        self.spent['output'] += usage['output_tokens']
        if (result['model'] != MODEL or usage['input_tokens'] > prospective + 256 or
                self.spent['input'] > TOTAL_INPUT or self.spent['output'] > TOTAL_OUTPUT):
            raise ProviderFailure('Usage or model differs from the prospective registration')
        # Persist outputs locally for per-call repair/audit. No keys or prompts are written.
        return [item for item in result['output'] if item['type'] == 'function_call']

    def cost(self):
        u, p = self.spent, PRICE_PER_MILLION
        return ((u['input'] - u['cached']) * p['input'] + u['cached'] * p['cached'] + u['output'] * p['output']) / 1e6
