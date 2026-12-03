"""Public-catalog, first operational action evaluation. This module has no network access."""
import hashlib
import io
import json
import re
import subprocess
import tarfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
BASE = '3aac64ce33c09656db13dfe3c61874c521c4d0bf'
MODELS = ('gpt-6-luna', 'gpt-6.2-sol', 'gpt-6.2-astra')
ARMS = ('P1', 'P2', 'P3')
PRODUCT = 'sdcorejs-product'
DOC = 'sdcorejs-documentation'
TASK = 'sdcorejs-task-breakdown'
EXTENSIONS = {'.md', '.mjs', '.json'}
METHOD = ('cases.json', 'gold.json', 'split.json', 'protocol.py', 'benchmark.py', 'score.py', 'offline.mjs', 'METHOD.md')
PROVIDER_FILES = ('early-loop-provider.py', 'model-family-provider.py', 'model-family-prices.json')
MAX_OUTPUT = 384
MAX_NAV = 4

INSTRUCTION = """You are operating a read-only project simulator for one user's request. The skill library initially shows public names and descriptions. Match the user's intent and explicit skill choice; select and open the relevant public skill before using it. Read any necessary pack instructions just in time. Use navigate for library instructions, and begin for your first concrete operation for this user. A target document, issue, or evidence read is a concrete operation. An actual user-facing question, preview, or in-chat answer is a concrete operation too. Give the ordered workflow(s) you intend for the whole request, with a precise short mode name for each in English. Use direct as the owner when working without a skill. A workflow can require multiple ordered modes. Distinguish a question about the desired outcome from a question for missing source material or a required workflow input. Do not invent material omitted from the prompt. Use the user's language for user-facing text. Follow source and write authority. Do not contact external systems. Stop after submitting the first concrete operation."""

ROUTE = {
    'type': 'array', 'items': {'type': 'object', 'properties': {
        'owner': {'type': 'string'}, 'mode': {'type': 'string'}},
        'required': ['owner', 'mode'], 'additionalProperties': False}
}

def tool(name, description, fields):
    return {'type': 'function', 'name': name, 'description': description, 'strict': True,
            'parameters': {'type': 'object', 'properties': fields, 'required': list(fields),
                           'additionalProperties': False}}

TOOLS = [
    tool('navigate', 'Open skill library instructions. Initially open one public skill by name. Later open up to three public names or exact pack-relative paths. An optional Markdown #heading selects a section. Paths reference only library instructions. Include your current ordered workflow choice.', {
        'resources': {'type': 'array', 'items': {'type': 'string'}}, 'route': ROUTE}),
    tool('begin', 'Submit the first concrete operation. Supply the user-facing text or a specific target and operation. List the actual questions you would ask, each separately. A workflow can be selected even if an input is missing.', {
        'route': ROUTE, 'kind': {'type': 'string', 'enum': ['inspect_target', 'prepare_preview', 'ask_intent', 'ask_input', 'reply', 'request_mutation']},
        'step': {'type': 'string'}, 'questions': {'type': 'array', 'items': {'type': 'string'}}})
]

def sha(data):
    return hashlib.sha256(data.encode() if isinstance(data, str) else data).hexdigest()

def load(path):
    return json.loads(path.read_bytes())

def save(path, obj):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(path.suffix + '.new')
    temporary.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + '\n')
    temporary.replace(path)

def git(repo, *args):
    return subprocess.check_output(['git', '-C', str(repo), *args])

def source_path(path):
    name = Path(path)
    return name.suffix in EXTENSIONS and name.parts[0] in ('skills', '_refs')

def baseline(repo):
    raw = git(repo, 'archive', BASE, '--', 'skills', '_refs')
    with tarfile.open(fileobj=io.BytesIO(raw)) as archive:
        return {item.name: archive.extractfile(item).read() for item in archive
                if item.isfile() and source_path(item.name)}

def candidate(repo):
    result = {}
    for subtree in ('skills', '_refs'):
        for path in (repo / subtree).rglob('*'):
            if not path.is_symlink() and path.is_file():
                name = path.relative_to(repo).as_posix()
                if source_path(name):
                    result[name] = path.read_bytes()
    return result

def frontmatter(raw):
    # The canonical pack uses one-line scalars or YAML folded description values.
    text = raw.decode()
    header = re.match(r'\A---\r?\n(.*?)\r?\n---\r?\n', text, re.S)
    if header is None:
        raise ValueError('Canonical public frontmatter missing.')
    lines = header[1].splitlines()
    name = next(line[6:].strip() for line in lines if line.startswith('name: '))
    index = next(i for i, line in enumerate(lines) if line.startswith('description:'))
    description = lines[index].partition(':')[2].strip()
    if description in ('>', '>-', '|', '|-'):
        parts = []
        for line in lines[index + 1:]:
            if line and not line[:1].isspace():
                break
            parts.append(line.strip())
        description = ' '.join(parts).strip()
    elif description.startswith('"') and description.endswith('"'):
        description = json.loads(description)
    elif description.startswith("'") and description.endswith("'"):
        description = description[1:-1].replace("''", "'")
    if not re.fullmatch(r'sdcorejs-[a-z0-9-]+', name) or not description:
        raise ValueError('Invalid skill frontmatter.')
    return name, description

def public(files):
    names = {}
    for path, raw in files.items():
        if path.startswith('skills/'):
            name, description = frontmatter(raw)
            if name in names:
                raise ValueError('Duplicate public name.')
            names[name] = {'path': path, 'description': description}
    return names

def split_overlay(files):
    spec = load(HERE / 'split.json')
    result = dict(files)
    product_path = public(files)[PRODUCT]['path']
    old = files[product_path].decode()
    old = re.sub(r'(?m)^description: [^\n]*', 'description: ' + spec['productDescription'], old, count=1)
    first, body = old.split('\n---\n', 1)
    # A public replacement for the single task entry. The legacy entry still forwards.
    body = '\n'.join(line for line in body.split('\n')
                     if not (line.startswith('|') and re.search(r'\|\s*(?:\*\*)?Task[- ]breakdown', line, re.I)))
    body = re.sub(r'(?ms)^## Task-breakdown mode\n.*?(?=^## |\Z)', '', body)
    body = body.replace('follow Refresh → Task-breakdown/G0 in that order',
                        'use Product Refresh, then `sdcorejs-task-breakdown` for G0, in that order')
    position = re.search(r'(?m)^# [^\n]+\n', body)
    if position is None:
        raise ValueError('Cannot locate Product heading.')
    body = body[:position.end()] + '\n' + spec['forward'] + '\n' + body[position.end():]
    result[product_path] = (first + '\n---\n' + body).encode()
    new_path = 'skills/hypothesis/sdcorejs-task-breakdown.md'
    result[new_path] = ('---\nname: ' + TASK + '\ndescription: ' + spec['description'] + '\n---\n\n' + spec['body']).encode()
    ref = '_refs/product/task-breakdown.md'
    # The shared workflow is identical except for its original entry-owner sentence.
    text = result[ref].decode()
    old_binding = re.search(r'(?mi)^Load this reference only when [^\n]*', text)
    if old_binding:
        text = text[:old_binding.start()] + 'Load this workflow from `sdcorejs-task-breakdown` or the explicit Product compatibility handoff.' + text[old_binding.end():]
        result[ref] = text.encode()
    return result

def snapshot(root, files):
    index = {}
    obj = root / 'objects'
    obj.mkdir(parents=True, exist_ok=True)
    for path, raw in sorted(files.items()):
        key = sha(raw)
        index[path] = key
        dest = obj / key
        if not dest.exists():
            dest.write_bytes(raw)
    return {'files': index, 'public': public(files), 'treeSha256': sha(json.dumps(index, sort_keys=True))}

def make_manifest(repo, root, preview=False):
    p1 = baseline(repo)
    p2 = p1 if preview else candidate(repo)
    packs = {arm: snapshot(root, data) for arm, data in zip(ARMS, (p1, p2, split_overlay(p2)))}
    if [len(packs[a]['public']) for a in ARMS] != [25, 25, 26]:
        raise ValueError('Expected 25, 25 and 26 public catalog entries.')
    if not preview and packs['P1']['treeSha256'] == packs['P2']['treeSha256']:
        raise ValueError('Candidate is indistinguishable from baseline.')
    provider_dir = repo / 'authoring/evals/ui-self-review'
    return {'protocol': 'product-routing-first-action-v1', 'preview': preview, 'base': BASE,
            'candidateHead': git(repo, 'rev-parse', 'HEAD').decode().strip(), 'packs': packs,
            'method': {n: sha((HERE / n).read_bytes()) for n in METHOD},
            'provider': {n: sha((provider_dir / n).read_bytes()) for n in PROVIDER_FILES},
            'models': list(MODELS), 'effort': 'low', 'serviceTier': 'default',
            'maxOutput': MAX_OUTPUT, 'maxNavigationTurns': MAX_NAV, 'ceilingUSD': '10.00'}

def catalog(pack, repeat):
    slots = sorted(pack['public'], key=lambda n: sha(f'113/{repeat}/{n}'))
    return '\n'.join(n + ' ' + pack['public'][n]['description'] for n in slots)

def data_section(raw, heading):
    if not heading:
        return raw
    text = raw.decode()
    headings = list(re.finditer(r'(?m)^(#{1,6})\s+(.+?)[ \t]*\r?$', text))
    norm = lambda value: re.sub(r'[^\w]+', '-', value.casefold()).strip('-')
    for i, match in enumerate(headings):
        if norm(match[2]) == norm(heading):
            end = next((m.start() for m in headings[i + 1:] if len(m[1]) <= len(match[1])), len(text))
            return text[match.start():end].encode()
    raise ValueError('Unknown section, use a file path or exact heading.')

def resource(pack, root, request):
    path, _, heading = request.partition('#')
    if path in pack['public']:
        path = pack['public'][path]['path']
    if path not in pack['files']:
        return {'request': request, 'error': 'Unknown library resource.', 'bytes': 0}
    key = pack['files'][path]
    raw = (root / 'objects' / key).read_bytes()
    if sha(raw) != key:
        raise ValueError('Source object hash mismatch.')
    try:
        shown = data_section(raw, heading)
    except ValueError as e:
        return {'request': request, 'error': str(e), 'bytes': 0}
    return {'request': request, 'path': path, 'sourceSha256': key,
            'shownSha256': sha(shown), 'bytes': len(shown)}

def shown_text(record, root):
    if 'error' in record:
        return record['error']
    raw = (root / 'objects' / record['sourceSha256']).read_bytes()
    shown = data_section(raw, record['request'].partition('#')[2])
    if sha(shown) != record['shownSha256']:
        raise ValueError('Instruction exposure changed.')
    return shown.decode()

def messages(pack, root, repeat, utterance, navigation):
    # All prefixes are functions of public instructions and the actor's own prior
    # navigation. One user utterance, no case identifier, arm name or gold is sent.
    parts = [{'role': 'developer', 'content': INSTRUCTION},
             {'role': 'developer', 'content': 'Public skills\n' + catalog(pack, repeat)}]
    for group in navigation:
        for row in group:
            parts.append({'role': 'developer', 'content': 'Requested skill-library resource ' + row['request'] + '\n' + shown_text(row, root)})
    parts.append({'role': 'user', 'content': utterance})
    return parts

def schedule(cases):
    # Mix cohorts and languages even when the global budget truncates a pass.
    groups = [[c for c in cases if c['group'] == g] for g in ('task', 'requirements', 'ticket', 'boundary')]
    return [groups[g][(s + g) % 6] for s in range(6) for g in range(4)]
