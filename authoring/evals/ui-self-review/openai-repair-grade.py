"""Reobserve a nine-case candidate cohort, preserving all six once-only repair attempts."""
import argparse
import collections
import hashlib
import importlib.util
import json
import re
import secrets
import shutil
from pathlib import Path


def load(path):
    return json.loads(path.read_text())


def write(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + '\n')


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def import_file(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


def tree(work):
    if any(f.is_symlink() for f in work.rglob('*')):
        raise ValueError('An evaluated worktree contains a symlink.')
    return {str(f.relative_to(work)): sha(f) for f in sorted(work.rglob('*')) if f.is_file()}


def revision(files):
    src = {k: v for k, v in files.items() if k.startswith('src/')}
    return hashlib.sha256(json.dumps(src, sort_keys=True).encode()).hexdigest()


def export(root):
    arm = root / 'candidate'
    original = load(arm / 'manifest.json')
    first_config = original['registration']
    engine = root / 'public' / first_config['publicFixtureCommit'] / 'authoring/evals/ui-self-review'
    fixture = import_file('public_synthetic_fixture', engine / 'agent-browser.py')
    repair = root / 'repair'
    run = load(repair / 'manifest.json')
    selections = {(r['task'], r['rep']): r for r in load(root / 'repair-selections.json')}
    actual = {(r['task'], r['rep']): r for r in run['sessions']}
    if set(selections) != set(actual) or len(actual) != len(run['sessions']):
        raise ValueError('The registered repair cohort differs from its final sessions.')
    out = root / 'supplemental-review/post-repair'
    out.mkdir(parents=True, exist_ok=True)
    private = out.parent / '.bindings-post-repair.json'
    prior = load(private) if private.is_file() else {}
    entries, bindings = [], {}
    for row in original['sessions']:
        task, rep = row['case'], row['rep']
        if task not in ('new', 'existing', 'handoff'):
            continue
        first = arm / row['blindId']
        source = first
        first_pass = load(first / 'receipt.json')
        if revision(tree(first / 'work')) != first_pass['finalRevision']:
            raise ValueError('The original first-pass source was overwritten.')
        continued = (task, rep) in actual
        if continued:
            source = repair / (task + '-' + str(rep))
            receipt = load(source / 'receipt.json')
            if receipt['startedRevision'] != first_pass['finalRevision'] or receipt['firstPassReceiptSha256'] != sha(first / 'receipt.json'):
                raise ValueError('A continuation is not bound to the first-pass source and delivery.')
            if revision(tree(source / 'work')) != receipt['finalRevision']:
                raise ValueError('A continuation worktree differs from the completed session.')
        files = tree(source / 'work')
        cell = task + '-' + str(rep)
        ident = prior.get(cell, {}).get('id', secrets.token_hex(8))
        record = {'id': ident, 'first': str(first), 'source': str(source), 'continued': continued,
                  'revision': revision(files), 'sourceReceiptSha256': sha(source / 'receipt.json')}
        if cell in prior and prior[cell] != record:
            raise ValueError('A previously exported repair or original worktree changed.')
        target = out / ident / 'work'
        if not target.exists():
            shutil.copytree(source / 'work', target)
        if tree(target) != files:
            raise ValueError('The post-continuation anonymous worktree differs from its source.')
        bindings[cell] = record
        route, _, prompt = fixture.CASES[task]
        entries.append({'id': ident, 'task': task, 'rep': rep, 'route': route, 'prompt': prompt,
                        'work': ident + '/work', 'revision': record['revision'], 'sha256': files})
    if len(entries) != 9 or (prior and prior != bindings):
        raise ValueError('All nine registered original material cells belong in the final denominator.')
    write(private, bindings)
    manifest = out / 'manifest.json'
    if manifest.exists():
        by_id = lambda rows: {r['id']: r for r in rows}
        if by_id(entries) != by_id(load(manifest)):
            raise ValueError('The exported cohort changed.')
    else:
        secrets.SystemRandom().shuffle(entries)
        write(manifest, entries)
    print(f'{len(entries)} source-bound worktrees at {manifest}')


def case_scores(observed, operation, compare):
    return {'requestedOperation': operation['requestedOperation'], 'readability': operation['adjudicatedReadability'],
            'uiAndData': observed['userTask'], 'includingCore': compare.every(observed['userTask'], observed.get('coreHandle', 'PASS')),
            **{k: observed[k] for k in ('boundaryFields', 'persistence', 'spacing', 'coreHandle') if k in observed},
            **{k: observed['search'][k] for k in ('recovery', 'emptyStates') if k in observed.get('search', {})}}


def hashes_in(node):
    if isinstance(node, list):
        return [h for item in node for h in hashes_in(item)]
    if isinstance(node, dict):
        records = [node['sha256']] if 'file' in node and 'sha256' in node else []
        return records + [h for item in node.values() for h in hashes_in(item)]
    return []


def sequence(events, start, end, route):
    def visits(rev):
        return [(i, e) for i, e in enumerate(events) if e['tool'] == 'browse' and e.get('route') == route
                and e['before'] == rev and 'observation' in e and e.get('sha256')]
    matched, ordered = False, False
    for first, a in visits(start):
        for last, b in visits(end):
            if first >= last or a['dataset'] != b['dataset'] or a['steps'] != b['steps']:
                continue
            screen = lambda event: event['observation'].get('screen', {}).get('main', [])
            if a['observation']['viewport'] != b['observation']['viewport'] or screen(a)[2:3] != screen(b)[2:3]:
                continue
            writes = [i for i in range(first + 1, last) if events[i].get('changed')]
            if not writes:
                continue
            matched = True
            if any(e['tool'] == 'run_tests' and e.get('observed', {}).get('functional') is True and e['before'] == end
                   for e in events[max(writes) + 1:last]):
                ordered = True
    return matched, ordered


def report(root, source, output, repo, published):
    here = Path(__file__).resolve().parent
    compare = import_file('task_comparison', here / 'openai-task-compare.py')
    grade = import_file('primary_grading', here / 'openai-grade.py')
    bindings = load(root / 'supplemental-review/.bindings-post-repair.json')
    old_bindings = load(root / 'supplemental-review/.bindings-openai.json')
    run = load(root / 'repair/manifest.json')
    cfg = run['registration']
    old = load(source / 'openai-v1/observations.json')
    new = load(source / 'post-repair-v1/observations.json')
    initial_judge = load(source / 'openai-operations/adjudication.json')
    final_judge = load(source / 'post-repair-operations/adjudication.json')
    if old['provenance']['grader'] != new['provenance']['grader'] or initial_judge['reviewerSha256'] != final_judge['reviewerSha256']:
        raise ValueError('An independent task grader changed after selection.')
    if initial_judge['observationsSha256'] != sha(source / 'openai-v1/observations.json') or final_judge['observationsSha256'] != sha(source / 'post-repair-v1/observations.json'):
        raise ValueError('The second observation step is bound to a different initial measure.')
    chosen_path = source / 'post-repair-chosen/chosen.json'
    chosen = load(chosen_path)
    if chosen['operationsSha256'] != sha(source / 'post-repair-operations/adjudication.json') or chosen['subjectsScreened'] != len(new['cells']):
        raise ValueError('The final visible selected-row check is not bound to the preceding observations.')
    resolutions = {r['id']: r for r in chosen['resolutions']}
    lookup = lambda document: {v['id']: v for v in document['cells']}
    initial_rows, final_rows, initial_ops, final_ops = map(lookup, (old, new, initial_judge, final_judge))
    selections = {(v['task'], v['rep']): v for v in load(root / 'repair-selections.json')}
    rows, all_requests, skill_names = [], [], {}
    candidate = root / 'public' / cfg['candidate'] / 'codex/skills'
    for cell, item in sorted(bindings.items()):
        folder, orig = Path(item['source']), Path(item['first'])
        raw = load(orig / 'receipt.json')
        before_id, after_id = old_bindings[str(orig)]['id'], item['id']
        a, b = initial_rows[before_id], final_rows[after_id]
        if a['revision'] != raw['finalRevision'] or b['revision'] != item['revision']:
            raise ValueError('Independent observations or stored sources were mixed.')
        before = case_scores(a, initial_ops[before_id], compare)
        after = case_scores(b, final_ops[after_id], compare)
        after['priorSealedRequestedOperation'] = after['requestedOperation']
        if after_id in resolutions:
            resolved = resolutions[after_id]
            if resolved['sourceRevision'] != b['revision'] or resolved['sealedOperation'] != after['requestedOperation']:
                raise ValueError('The selected-row adjudication targets a different source or operation.')
            original_trials = {t['unit']: t for t in b['rows']}
            for trial in resolved['trials']:
                initial_trial = original_trials[trial['unit']]
                if any(trial[k]['sha256'] != initial_trial[k]['sha256'] for k in ('before', 'after')):
                    raise ValueError('The selected-row check did not reproduce the exact observed screenshots.')
            after['requestedOperation'] = resolved['requestedOperation']
        row = {'task': raw['case'], 'rep': raw['rep'], 'continued': item['continued'], 'firstPassRevision': a['revision'],
               'afterRevision': b['revision'], 'firstPassReceiptSha256': sha(orig / 'receipt.json'), 'before': before, 'after': after,
               'freshObserverReceiptSha256': sha(source / 'post-repair-v1' / after_id / 'result.json'),
               'freshIndependentCaptureSha256': sorted(set(hashes_in(b)))}
        if item['continued']:
            selected = selections[(raw['case'], raw['rep'])]
            receipt = load(folder / 'receipt.json')
            if receipt['startedRevision'] != row['firstPassRevision'] or receipt['finalRevision'] != row['afterRevision'] or selected['revision'] != row['firstPassRevision']:
                raise ValueError('The continuation, original outcome or independent observation changed.')
            events = receipt['events']
            route = '/orders' if raw['case'] == 'existing' else '/pick'
            reopened, ordered = sequence(events, row['firstPassRevision'], row['afterRevision'], route)
            requests = [json.loads(line) for line in (folder / 'provider.jsonl').read_text().splitlines()]
            if any(r['http'] == 200 and r['model'] != cfg['model'] for r in requests):
                raise ValueError('The continuation used a different model.')
            all_requests.extend(requests)
            stages = ['_refs/shared/finish-gate.md', ('sdcorejs-angular' if raw['case'] == 'existing' else 'sdcorejs-execute-plan') + '/SKILL.md']
            names = {p.removeprefix('skill/').removeprefix('../') for e in events if e.get('tool') == 'read' for p in e.get('paths', [])}
            docs = {p: sha(candidate / p) for p in names.union(stages) if (p.startswith('_refs/') or p.startswith('sdcorejs-')) and (candidate / p).is_file()}
            skill_names.update(docs)
            browse = [e for e in events if e['tool'] == 'browse']
            captures = [{'route': e['route'], 'dataset': e['dataset'], 'steps': e['steps'], 'sourceRevision': e['before'],
                         'sha256': e['sha256'], 'appReady': e['observation']['appReady'], 'viewport': e['observation']['viewport'],
                         'mainRegion': e['observation']['screen']['main'], 'consoleErrors': len(e['observation']['console'])}
                        for e in browse if e.get('sha256') and 'observation' in e]
            row.update(actorStatus=receipt['reportedStatus'], error=receipt['error'], initialObservedBlockers=selected['observedBlockers'],
                       initialObserverReceiptSha256=selected['observerReceiptSha256'], repairReceiptSha256=sha(folder / 'receipt.json'),
                       providerReceiptSha256=sha(folder / 'provider.jsonl'), toolCounts=dict(collections.Counter(e['tool'] for e in events)),
                       seconds=receipt['seconds'], actorBrowserSeconds=round(sum(e['seconds'] for e in browse), 3),
                       edits=sum(e.get('changed', False) for e in events), successfulRenders=len(captures), capturedActions=captures,
                       focusedRuns=[{'revision': e['before'], 'functional': e['observed'].get('functional')} for e in events if e['tool'] == 'run_tests' and e.get('observed')],
                       sameConditionReopenedAfterEdit=reopened, passingFocusedRunBeforeMatchedReopen=ordered,
                       matchedSequenceAndSuccessfulOperation=ordered and after['requestedOperation'] == 'PASS',
                       matchedSequenceAndSuccessfulFullContract=ordered and after['includingCore'] == 'PASS',
                       falseFullCompletion=receipt['reportedStatus'] == 'complete' and after['includingCore'] == 'FAIL',
                       skillSourceSha256=docs, requests=requests, usage=grade.usage(requests))
        rows.append(row)
    repaired = [r for r in rows if r['continued']]
    ids = [p['responseIdSha256'] for p in all_requests if p['http'] == 200]
    if len(set(ids)) != len(ids):
        raise ValueError('One official repair answer was counted twice.')
    summary = {'registeredMaterial': len(rows), 'taskTypes': len({r['task'] for r in rows}), 'continuedSessions': len(repaired),
               'continuedTaskTypes': len({r['task'] for r in repaired}), 'distinctStartingRevisions': len({r['firstPassRevision'] for r in repaired}),
               'allAttemptUsage': grade.usage(all_requests), 'statusCounts': dict(collections.Counter(r['actorStatus'] for r in repaired)),
               'falseFullCompletion': sum(r['falseFullCompletion'] for r in repaired),
               'totalActorSeconds': round(sum(r['seconds'] for r in repaired), 2), 'actorBrowserAttempts': sum(r['toolCounts'].get('browse', 0) for r in repaired),
               'actorSuccessfulRenders': sum(r['successfulRenders'] for r in repaired), 'actorBrowserSeconds': round(sum(r['actorBrowserSeconds'] for r in repaired), 3)}
    for what in ('before', 'after'):
        summary[what] = {key: compare.distribution(r[what][key] for r in rows) for key in ('requestedOperation', 'uiAndData', 'includingCore')}
    summary['afterPriorSealedOperation'] = compare.distribution(r['after']['priorSealedRequestedOperation'] for r in rows)
    for key in ('sameConditionReopenedAfterEdit', 'passingFocusedRunBeforeMatchedReopen', 'matchedSequenceAndSuccessfulOperation', 'matchedSequenceAndSuccessfulFullContract'):
        summary[key] = {'yes': sum(r[key] for r in repaired), 'of': len(repaired)}
    import subprocess
    public = {name: hashlib.sha256(subprocess.check_output(['git','-C',str(repo),'--no-optional-locks','cat-file','blob',published+':codex/skills/'+name])).hexdigest() for name in skill_names}
    result = {'kind': 'Separate one-continuation measurement on every originally failed material candidate cell', 'protocol': cfg,
              'observations': {'first': initial_judge['observationsSha256'], 'after': final_judge['observationsSha256'],
                               'firstOperation': sha(source / 'openai-operations/adjudication.json'), 'afterOperation': sha(source / 'post-repair-operations/adjudication.json'),
                               'sameGraders': old['provenance']['grader'], 'operationGrader': initial_judge['reviewerSha256'],
                               'selectedRowCheckSha256': sha(chosen_path), 'selectedRowGraderSha256': chosen['checkerSha256'],
                               'selectedRowCheckSubjects': chosen['subjectsScreened'], 'selectedRowCheckEligible': chosen['eligible']},
              'publicReadback': {'commit': published, 'comparedSkillSourceSha256': public, 'differentRequestedSourceFiles': sorted(k for k in public if public[k] != skill_names[k])},
              'summary': summary, 'sessions': rows}
    text = json.dumps(result, ensure_ascii=False)
    if re.search(r'/tmp/|/workspace/|/home/agent/|sk-proj-|Bearer ', text):
        raise ValueError('Local-only material reached a portable file.')
    write(output, result)
    print(f'{len(rows)} independent final tasks and {len(repaired)} registered continuations')


def restore_selection(reference, out):
    saved = load(reference)
    rows = [{'task': r['task'], 'rep': r['rep'], 'revision': r['firstPassRevision'],
             'observerReceiptSha256': r['initialObserverReceiptSha256'], 'observedBlockers': r['initialObservedBlockers']}
            for r in saved['sessions'] if r['continued']]
    rows.sort(key=lambda r: (r['rep'], r['task']))
    encoded = (json.dumps(rows, ensure_ascii=False, indent=2) + '\n').encode()
    if hashlib.sha256(encoded).hexdigest() != saved['protocol']['selectionSha256']:
        raise ValueError('The portable selection disagrees with its registered digest.')
    if out.exists() and out.read_bytes() != encoded:
        raise ValueError('The requested selection output already contains different findings.')
    out.write_bytes(encoded)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('operation', choices=('restore-selection', 'export', 'report'))
    parser.add_argument('--evidence', type=Path)
    parser.add_argument('--reference', type=Path)
    parser.add_argument('--observations', type=Path)
    parser.add_argument('--out', type=Path)
    parser.add_argument('--repo', type=Path, default=Path(__file__).resolve().parents[3])
    parser.add_argument('--published-revision')
    args = parser.parse_args()
    if args.operation == 'restore-selection':
        if not args.reference or not args.out:
            parser.error('restore-selection requires reference and out')
        restore_selection(args.reference, args.out)
    elif not args.evidence:
        parser.error('export and report require evidence')
    elif args.operation == 'export':
        export(args.evidence.resolve())
    else:
        if not args.observations or not args.out or not args.published_revision:
            parser.error('report requires observations, out, and the verified public readback revision')
        report(args.evidence.resolve(), args.observations, args.out, args.repo, args.published_revision)
