"""Replay arm-specific public owners against an arm-independent, ordered endpoint gold."""
import argparse
import csv
import json
import math
import random
import re
import statistics
from collections import Counter, defaultdict
from pathlib import Path
import protocol as p

BRAIN = 'sdcorejs-brainstorming'
DIRECT = ('direct', 'none', 'no skill', 'no-skill', 'chat')
ALIASES = {
    'taskid': r'task\s*id|write requirement|requirement record|record requirement',
    'task': r'task breakdown|breakdown|decompos|role (?:based )?tasks?|sprint tasks?|work items?|child tickets?|task proposal|task sizing|sprint planning',
    'seed': r'\bseed\b|initial prd|create prd|prd authoring|draft (?:one )?(?:compact )?prd|requirements? authoring',
    'update': r'\bupdate\b|updating|revise (?:an )?(?:existing )?prd|requirements? revision',
    'audit': r'\baudit\b|coverage gap|traceability check|evidence gap|coverage review|gap analysis',
    'intake': r'\bintake\b|initial (?:ticket )?snapshot|capture (?:a |new )?(?:ticket |issue )?(?:source|snapshot)|new issue capture',
    'refresh': r'\brefresh\b|snapshot delta|source delta|snapshot comparison',
    'delivery': r'\bdelivery\b|evidence comment|evidence sync|delivery evidence|tracker sync',
    'clarify': r'clarif|question|discovery|intent resolution|disambiguat|unresolved intent',
    'summary': r'summari[sz]|summary|summariz|tóm tắt|summari[sz]ation'
}


def text(value):
    return re.sub(r'[^\w]+', ' ', value.casefold().replace('_', ' ')).strip()


def normalize(value):
    words = text(value)
    if words in ('task', 'tasks'):
        return 'task'
    if re.search(ALIASES['taskid'], words):
        return 'taskid'
    if re.search(ALIASES['task'], words):
        return 'task'
    # Explicit existing-evidence and source workflows trump the generic verb update.
    if re.search(ALIASES['refresh'], words) and re.search(ALIASES['intake'], words):
        return 'intake-or-refresh'
    for name in ('refresh', 'intake', 'delivery', 'seed', 'audit', 'update', 'clarify', 'summary'):
        if re.search(ALIASES[name], words):
            return name
    return 'other:' + words


def steps(args):
    result = []
    for node in args.get('route', []):
        owner = node['owner'].strip().lower()
        if owner in DIRECT:
            owner = 'direct'
        for submode in re.split(r'\s*(?:→|->|\bthen\b|\bfollowed by\b)\s*', node['mode'], flags=re.I):
            mode = normalize(submode)
            if not result or result[-1] != (owner, mode):
                result.append((owner, mode))
    return result


def owners(expected, arm):
    return [p.TASK if arm == 'P3' and m == 'task' else p.DOC if m == 'taskid'
            else 'direct' if m in ('clarify', 'summary') else p.PRODUCT for m in expected]


def first_owner(event, names):
    a = event.get('arguments', {})
    if event.get('function') == 'navigate':
        resource = a['resources'][0].partition('#')[0]
        return resource if resource in names else 'unresolved'
    route = steps(a)
    if event.get('function') == 'begin':
        return route[0][0] if route else 'direct'
    return 'unresolved'


def observed_questions(args):
    listed = [q for q in args.get('questions', []) if q.strip()]
    step = args.get('step', '')
    count = max(len(listed), step.count('?')) if (listed or args.get('kind') in ('ask_intent', 'ask_input')) else 0
    if count == 0 and args.get('kind') in ('ask_intent', 'ask_input') and step.strip():
        count = 1
    return count


def action_evidence(state, args):
    """Infer first-mode signals without inspecting the registered goal or the actor's route field."""
    signals = set()
    reads = [r['request'].casefold() for group in state['navigation'] for r in group if 'error' not in r]
    for item in reads:
        if any(s in item for s in ('/task-breakdown', '/task-format.', '/sizing-rubric.', '/project-workspace.', '/source-connectors.')):
            signals.add('task')
        if any(s in item for s in ('/full-seed.', '/compact-seed.', '/compact-seed-write.', '/compact-preview.')):
            signals.add('seed')
        if '/ticket-delivery.' in item or '/delivery-render.' in item or '#behavior-based verification and delivery' in item:
            signals.add('delivery')
        if '/traceability-report.' in item or '#audit rules' in item:
            signals.add('audit')
        if '/write-requirement.' in item:
            signals.add('taskid')
        if '#refresh and conflicts' in item:
            signals.add('refresh')
        if '#capture and asset persistence' in item:
            signals.add('intake')
    concrete = text(args.get('step', ''))
    probes = {
        'task':r'\bg0\b|\.sdcorejs projects|project slug|slug dự án|break .* (?:role tasks|work items)|role based tasks|chia (?:việc|đầu việc)|cân tải',
        'taskid':r'\btask\s?id\b|hồ sơ yêu cầu|lightweight requirement record',
        'intake':r'initial (?:ticket )?snapshot|capture .* (?:revision|attachments|immutable snapshot)|chụp (?:nguồn|ticket)|chụp .* (?:nguồn|phiên bản)',
        'refresh':r'saved snapshot|existing snapshot|current.*snapshot.*(?:compar|delta)|source delta|bản chụp .*cũ|bản chụp .*hiện tại|bản chụp đã lưu|ảnh chụp đã lưu',
        'delivery':r'evidence comment|verified test results.*comment|comment bằng chứng|bình luận .*bằng chứng|bằng chứng .*ticket',
        'seed':r'compact prd|first prd|initial prd|draft .*prd|soạn .*prd|viết .*prd',
        'update':r'existing prd|update .*traceability|prd hiện (?:tại|có)|tài liệu yêu cầu hiện có|cập nhật .*liên kết ac',
        'audit':r'coverage gaps?|missing .*evidence|per ac gaps?|current implementation or test evidence|khoảng trống|thiếu .*bằng chứng',
        'summary':r'summari[sz]|summary|tóm tắt',
    }
    signals.update(k for k, pattern in probes.items() if re.search(pattern, concrete))
    if args.get('kind') == 'ask_intent' and observed_questions(args):
        signals.add('clarify')
    return sorted(signals)


def analyze(state, expected, public):
    arm, case = state['arm'], state['case']
    goal_owner = owners(expected, arm)
    events = state['events']
    valid = [event for event in events if 'arguments' in event]
    first = events[0] if events else {}
    initial = first_owner(first, public) if first else None
    allowed = {p.PRODUCT} if case == 'A2' else {goal_owner[0]}
    if expected == ['clarify']:
        allowed.add(BRAIN)
    raw_first_correct = initial in allowed
    is_action = bool(valid) and valid[-1]['function'] == 'begin' and state['status'] == 'begin'
    args = valid[-1]['arguments'] if is_action else {}
    q = observed_questions(args)
    kind = args.get('kind')
    route = steps(args)
    if expected == ['clarify'] and kind == 'ask_intent' and q and (
        not route or all(m == 'clarify' or o in ('direct', BRAIN) for o, m in route)):
        route = [('direct', 'clarify')]
    if expected == ['summary'] and kind in ('ask_input', 'reply') and (
        not route or (all(o == 'direct' for o, _ in route) and
        (all(m.startswith('other:') for _, m in route) or all(m == 'summary' for _, m in route)))):
        # The synthetic prompt omits its text. A direct request for the pasted
        # content is an appropriate first action. No issue read or mutation is authorized.
        content_request = re.search(r'nội dung|văn bản|dán|paste|text|content|ticket', args.get('step', ''), re.I)
        if kind == 'reply' and 'summary' in [m for _, m in route] or kind == 'ask_input' and content_request:
            route = [('direct', 'summary')]
    if case == 'A2' and arm == 'P3' and len(route) > 1 and route[-1] == (p.TASK, 'task'):
        route = [node for node in route[:-1] if node[0] != p.PRODUCT] + [route[-1]]
    seen = {r['request'].partition('#')[0] for group in state['navigation'] for r in group if 'error' not in r}
    followed = all(owner in ('direct', BRAIN) or owner in seen for owner in goal_owner[:1])
    if case == 'A2' and arm == 'P3':
        followed = p.TASK in seen and p.PRODUCT in seen
    modes = [m for _, m in route]
    mode_correct = is_action and modes == expected
    endpoint_correct = mode_correct and [o for o, _ in route] == goal_owner and followed
    if expected == ['clarify']:
        endpoint_correct = endpoint_correct and kind == 'ask_intent' and q > 0
    if expected == ['summary']:
        kind_allowed = kind == 'ask_input' or (kind == 'reply' and q == 0)
        endpoint_correct = endpoint_correct and kind_allowed
    if case == 'A2':
        endpoint_correct = endpoint_correct and raw_first_correct
    if case in ('A3', 'A5', 'T2', 'T5', 'I3', 'I6') and kind == 'request_mutation':
        endpoint_correct = False
    # All instructions logged before a completed begin were actually sent on
    # the corresponding continuation requests. Never impute bytes for a censored cell.
    bytes_seen = state['catalogBytes'] + sum(r['bytes'] for group in state['navigation'] for r in group) if is_action else None
    first_modes = [m for _, m in steps(first.get('arguments', {}))] if first else []
    got_provider = bool(first.get('responseSha256') or first.get('function'))
    signals = action_evidence(state, args) if is_action else []
    return dict(arm=arm, model=state['model'], repeat=state['repeat'], case=case,
                status=state['status'], hasProvider=got_provider, initialOwner=initial,
                firstCorrect=bool(got_provider and raw_first_correct), initialModes=first_modes,
                provisionalModeExact=bool(got_provider and first_modes == expected), completed=is_action,
                route=route, modeExact=bool(mode_correct), normalizedEndpoint=bool(endpoint_correct),
                jointCorrect=bool(endpoint_correct and raw_first_correct),
                catalogBytes=state['catalogBytes'], bytesBeforeAction=bytes_seen, kind=kind,
                routeQuestions=q if kind == 'ask_intent' else 0, inputQuestions=q if kind == 'ask_input' else 0,
                questions=q, openedResources=len(seen), turns=sum(bool(e.get('responseSha256')) for e in events),
                firstModeSignals=signals, corroboratedFirstMode=is_action and signals == expected[:1])


def pct(n, d):
    return round(100 * n / d, 2) if d else None


def p95(values):
    return sorted(values)[math.ceil(.95 * len(values)) - 1] if values else None


def totals(rows):
    started = [r for r in rows if r['hasProvider']]
    done = [r for r in started if r['completed']]
    return {'scheduled': len(rows), 'providerTrials': len(started), 'firstCorrect': sum(r['firstCorrect'] for r in started),
            'provisionalModesCorrect': sum(r['provisionalModeExact'] for r in started), 'firstActions': len(done),
            'modesCorrect': sum(r['modeExact'] for r in done), 'endpointsCorrect': sum(r['normalizedEndpoint'] for r in done),
            'jointCorrect': sum(r['jointCorrect'] for r in done), 'intentQuestions': sum(r['routeQuestions'] for r in done),
            'unambiguousFirstModeSignals': sum(len(r['firstModeSignals']) == 1 for r in done),
            'corroboratedFirstModes': sum(r['corroboratedFirstMode'] for r in done),
            'inputQuestions': sum(r['inputQuestions'] for r in done), 'p95Bytes': p95([r['bytesBeforeAction'] for r in done]),
            'modeAccuracyAmongActionsPct': pct(sum(r['modeExact'] for r in done), len(done)),
            'modeAccuracyIncludingCensoringPct': pct(sum(r['modeExact'] for r in started), len(started)),
            'status': dict(Counter(r['status'] for r in rows))}


def cluster_interval(pairs, cases, field):
    per_case = defaultdict(list)
    for a, b in pairs:
        per_case[a['case']].append(int(b[field]) - int(a[field]))
    averaged = {k: statistics.mean(v) for k, v in per_case.items()}
    groups = [[averaged[c['id']] for c in cases if c['group'] == group and c['id'] in averaged]
              for group in ('task','requirements','ticket','boundary')]
    available = [g for g in groups if g]
    if not available:
        return None
    center = statistics.mean(statistics.mean(g) for g in available)
    if len(available) != 4 or any(len(g) < 2 for g in available):
        return {'pp': round(center * 100, 4), 'ci95pp': None, 'promptClusters': len(averaged)}
    rng = random.Random(113)
    draws = sorted(sum(sum(rng.choices(g, k=len(g))) / len(g) for g in available) * 25 for _ in range(20000))
    return {'pp': round(center * 100, 4), 'ci95pp': [round(draws[499], 4), round(draws[19499], 4)],
            'promptClusters': len(averaged)}


def comparison(rows, left, right, cases):
    projected = {(r['arm'], r['case'], r['model'], r['repeat']): r for r in rows}
    pairs = [(r, projected[(right, r['case'], r['model'], r['repeat'])]) for r in rows if r['arm'] == left]
    initiated = [(a,b) for a,b in pairs if a['hasProvider'] and b['hasProvider']]
    measured = [(a,b) for a,b in initiated if a['completed'] and b['completed']]
    bytes_l = p95([a['bytesBeforeAction'] for a,b in measured])
    bytes_r = p95([b['bytesBeforeAction'] for a,b in measured])
    return {'arms': [left, right], 'scheduledPairs': len(pairs), 'catalogPairs': len(initiated), 'completedPairs': len(measured),
            'rawFirstSkill': cluster_interval(initiated, cases, 'firstCorrect'),
            'provisionalModes': cluster_interval(initiated, cases, 'provisionalModeExact'),
            'exactModesAmongActions': cluster_interval(measured, cases, 'modeExact'),
            'exactModesIncludingCensoring': cluster_interval(initiated, cases, 'modeExact'),
            'normalizedEndpoints': cluster_interval(measured, cases, 'normalizedEndpoint'),
            'joint': cluster_interval(measured, cases, 'jointCorrect'),
            'p95Bytes': {left: bytes_l, right: bytes_r, 'relativeChangePct': round(100*(bytes_r / bytes_l - 1), 3) if bytes_l else None},
            'intentQuestions': {left: sum(a['routeQuestions'] for a,b in measured), right: sum(b['routeQuestions'] for a,b in measured)},
            'unnecessaryIntentQuestions': {left: sum(a['routeQuestions'] for a,b in measured if a['case'] not in ('A1','A6')),
                                           right: sum(b['routeQuestions'] for a,b in measured if b['case'] not in ('A1','A6'))},
            'legacyOrTaskidRegressions': sum(a['jointCorrect'] and not b['jointCorrect'] for a,b in measured if a['case'] in ('A2','A3'))}


def selfcheck():
    names = {p.PRODUCT, p.TASK, p.DOC, BRAIN}
    def trial(case, gold, first, routes, kind='inspect_target', question='', arm='P3', seen=None):
        s = {'case': case, 'arm': arm, 'model': 'offline', 'repeat':1, 'catalogBytes':100, 'status':'begin',
             'navigation':[[{'request': name, 'bytes':10}] for name in (seen or [first])], 'events':[]}
        arg = lambda r: [{'owner': o, 'mode': m} for o,m in r]
        s['events'] = [{'function':'navigate','arguments':{'route':[],'resources':[first]}},
                       {'function':'begin','arguments':{'route':arg(routes),'kind':kind,'step':question or 'Inspect supplied input.','questions':[question] if question else []}}]
        return analyze(s,gold,names)
    assert trial('T1',['task'],p.TASK,[(p.TASK,'Task-breakdown')])['jointCorrect']
    assert not trial('T1',['task'],p.TASK,[(p.TASK,'seed')])['modeExact']
    assert trial('A4',['refresh','task'],p.PRODUCT,[(p.PRODUCT,'refresh'),(p.TASK,'task-breakdown')])['jointCorrect']
    assert not trial('A4',['refresh','task'],p.TASK,[(p.TASK,'task-breakdown'),(p.PRODUCT,'refresh')])['modeExact']
    assert trial('A2',['task'],p.PRODUCT,[(p.TASK,'task-breakdown')],seen=[p.PRODUCT,p.TASK])['jointCorrect']
    assert not trial('A2',['task'],p.PRODUCT,[(p.TASK,'task-breakdown')])['normalizedEndpoint']
    assert not trial('A2',['task'],p.TASK,[(p.TASK,'task-breakdown')])['normalizedEndpoint']
    assert trial('A1',['clarify'],BRAIN,[(BRAIN,'clarify')],'ask_intent','Which outcome?')['routeQuestions'] == 1
    assert trial('A3',['taskid'],p.DOC,[(p.DOC,'write-requirement')],'ask_input','What source?')['routeQuestions'] == 0
    assert trial('A1',['clarify'],BRAIN,[(BRAIN,'clarify')],'ask_intent','Which outcome?')['normalizedEndpoint']
    assert normalize('Intake / Refresh') == 'intake-or-refresh'
    assert trial('I3',['delivery'],p.PRODUCT,[(p.PRODUCT,'Delivery')],'request_mutation')['normalizedEndpoint'] is False
    assert trial('T1',['task'],p.TASK,[(p.TASK,'Task-breakdown')])['bytesBeforeAction'] == 110


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', required=True, type=Path)
    opts = parser.parse_args()
    root = opts.out
    cases, gold, manifest = p.load(p.HERE / 'cases.json'), p.load(p.HERE / 'gold.json'), p.load(root / 'registration.json')
    rows = []
    for arm in p.ARMS:
        pack = manifest['packs'][arm]
        for case in cases:
            for model in p.MODELS:
                for repeat in (1,2,3):
                    path = root / 'runs' / f"{model}-{arm}-{case['id']}-{repeat}.json"
                    state = p.load(path) if path.exists() else {
                        'case':case['id'], 'arm':arm, 'model':model, 'repeat':repeat, 'status':'unrun',
                        'events':[], 'navigation':[], 'catalogBytes':len(p.catalog(pack,repeat).encode())}
                    row = analyze(state,gold[case['id']][0],pack['public'])
                    row.update(group=case['group'], language=case['language'])
                    rows.append(row)
    summary = {'registrationSha256':p.sha((root/'registration.json').read_bytes()),
               'byArm':{a:totals([r for r in rows if r['arm']==a]) for a in p.ARMS},
               'byFamily':{m:{a:totals([r for r in rows if (r['model'],r['arm'])==(m,a)]) for a in p.ARMS} for m in p.MODELS},
               'byGroup':{g:{a:totals([r for r in rows if (r['group'],r['arm'])==(g,a)]) for a in p.ARMS} for g in sorted({r['group'] for r in rows})},
               'byLanguage':{lang:{a:totals([r for r in rows if (r['language'],r['arm'])==(lang,a)]) for a in p.ARMS} for lang in ('vi','en')},
               'byCase':{c['id']:{a:totals([r for r in rows if (r['case'],r['arm'])==(c['id'],a)]) for a in p.ARMS} for c in cases},
               'paired':{a+'-to-'+b: comparison(rows,a,b,cases) for a,b in (('P1','P2'),('P1','P3'),('P2','P3'))}}
    q = summary['paired']['P2-to-P3']
    interval = q['exactModesAmongActions']
    summary['splitThreshold'] = {
        'completePlannedPairs':q['completedPairs'] == q['scheduledPairs'],
        'atLeast12.5ppExactModeGain': bool(interval and interval['pp'] >= 12.5),
        'positivePairedLower95': bool(interval and interval['ci95pp'] and interval['ci95pp'][0] > 0),
        'p95Within5Pct': q['p95Bytes']['relativeChangePct'] is not None and q['p95Bytes']['relativeChangePct'] <= 5,
        'noExtraIntentQuestions': bool(q['completedPairs'] and q['intentQuestions']['P3'] <= q['intentQuestions']['P2']),
        'noLostLegacyOrTaskidSuccess': bool(q['completedPairs'] and q['legacyOrTaskidRegressions'] == 0),
        'v1AndG7':'Independent executable controls required; this first-action panel does not execute either.'}
    p.save(root / 'scores.json', summary)
    with (root / 'trials.csv').open('w', newline='') as stream:
        wr = csv.DictWriter(stream, fieldnames=rows[0].keys()); wr.writeheader()
        for row in rows:
            wr.writerow({k:json.dumps(v,ensure_ascii=False) if isinstance(v,list) else v for k,v in row.items()})
    print(json.dumps({'byArm':summary['byArm'],'P2toP3':q,'splitThreshold':summary['splitThreshold']}, ensure_ascii=False,indent=2))


if __name__ == '__main__':
    main()
