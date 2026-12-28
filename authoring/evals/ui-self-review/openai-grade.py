"""Seal mixed anonymous observations and join independent judgments with official API receipts."""
import argparse
import collections
import hashlib
import importlib.util
import json
import os
import platform
import secrets
import subprocess
from importlib.metadata import version
import shutil
import statistics
from pathlib import Path

BASE = '2bcc38b9338a6bb428fd48c4b239dfaaca04284c'
PACK = 'authoring/evals/ui-self-review'
ARMS = ('baseline', 'candidate')


def load(path):
    return json.loads(path.read_text())


def write(path, value):
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + '\n')


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def module(engine, name):
    spec = importlib.util.spec_from_file_location(name.replace('-', '_'), engine / (name + '.py'))
    result = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(result)
    return result


def seal_protocol(root, chromium):
    adapter = Path(__file__).with_name('openai-benchmark.py')
    command_env = {'PATH': os.environ.get('PATH', '')}
    def command_version(*command):
        return subprocess.check_output(command, text=True, env=command_env).strip()
    facts = {'providerAdapterSha256': sha(adapter), 'chromium': command_version(str(chromium), '--version'),
             'chromiumBinarySha256': sha(chromium), 'playwright': version('playwright'),
             'python': platform.python_version(), 'node': command_version('node', '--version'),
             'fixtureCommit': BASE, 'viewportCssPx': [900, 540], 'mainWidthCssPx': 470,
             'toolReplyCharacterLimit': 7800, 'conversationCharacterThreshold': 14500}
    root.mkdir(exist_ok=True, parents=True)
    path = root / 'protocol.json'
    if path.is_file() and load(path) != facts:
        raise ValueError('The provider adapter or local software differs from the frozen protocol.')
    write(path, facts)
    print('Verified model adapter, local software and browser binary.')


def selected(root, grade):
    """Preserve every registered cell. Only provider/transport failures can be unscorable."""
    cells = []
    response_ids = set()
    expected = {(task, rep) for task in grade.CASES for rep in (1, 2, 3)}
    for arm in ARMS:
        directory = root / arm
        manifest = load(directory / 'manifest.json')
        if manifest['registration'] != load(directory / 'registration.json'):
            raise ValueError('The historical registration and final manifest disagree.')
        rows = manifest['sessions']
        if len(rows) != len(expected) or {(r['case'], r['rep']) for r in rows} != expected:
            raise ValueError('Incomplete registered subject coverage.')
        for row in rows:
            path = directory / row['blindId'] / 'receipt.json'
            receipt = load(path)
            if {k: receipt[k] for k in row} != row or grade.saved_revision(path) != receipt['finalRevision']:
                raise ValueError('The saved task differs from the registered manifest or worktree.')
            provider = [json.loads(s) for s in (path.parent / 'provider.jsonl').read_text().splitlines()]
            calls = [p for p in provider if p['http'] == 200]
            if len(calls) != receipt['providerCalls'] or any(p['model'] != manifest['registration']['model'] for p in calls):
                raise ValueError('The model receipt lacks its matching official API call evidence.')
            if any(p['request'] != i for i, p in enumerate(provider, 1)):
                raise ValueError('A provider request is missing from the sequence.')
            expected_pair = receipt['rep'] * 1009 + grade.CASES.index(receipt['case'])
            if any(p['localPairTag'] != expected_pair for p in provider):
                raise ValueError('A provider request is assigned to another registered cell.')
            ids = {p['responseIdSha256'] for p in calls}
            if len(ids) != len(calls) or ids & response_ids:
                raise ValueError('An official model response is counted more than once.')
            response_ids.update(ids)
            used = usage(calls)
            if any(receipt['tokens'][k] != used[v] for k, v in (
                    ('prompt_tokens', 'inputTokens'), ('completion_tokens', 'outputTokens'), ('cached_tokens', 'cachedInputTokens'))):
                raise ValueError('The actor and official provider disagree on token usage.')
            if receipt['error'] and not any(p['http'] != 200 for p in provider):
                raise ValueError('An unclassified local error needs independent adjudication before joining scores.')
            cells.append((arm, path, receipt, provider, manifest['registration']))
    return cells


def sources(root, engine, grade, receipt, path, config):
    skills = root / 'public' / config['publicSkillsCommit'] / 'codex/skills'
    if any(sha(skills / name) != digest for name, digest in receipt['sourceHashes'].items()):
        raise ValueError('An installed skill read differs from the measured snapshot.')
    if any(sha(engine / 'agent-fixtures' / Path(name).name) != h for name, h in receipt['initial'].items()):
        raise ValueError('Initial task source differs from the public registered fixture.')
    if receipt['error']:
        return skills
    if receipt['case'] in grade.CASES[:3]:
        probe = load(path.parent / 'independent-boot.json')
        if probe['revision'] != receipt['finalRevision'] or probe['checkerSha256'] != sha(engine / 'agent-boot.py'):
            raise ValueError('The independent observer or final source revision changed.')
    if receipt['case'] in grade.CASES[:2] and not (path.parent / 'final-independent.json').is_file():
        raise ValueError('The data and interaction observation is required for these cases.')
    return skills


def verify_public_reads(repo, cells, engine):
    requested = {(config['publicSkillsCommit'], 'codex/skills/' + name, digest)
                 for _, _, raw, _, config in cells for name, digest in raw['sourceHashes'].items()}
    for file in [*engine.glob('agent-*.py'), *(engine / 'agent-fixtures').iterdir()]:
        if file.is_file():
            requested.add((BASE, PACK + '/' + str(file.relative_to(engine)), sha(file)))
    for revision, name, expected in sorted(requested):
        content = subprocess.check_output(['git', '-C', str(repo), '--no-optional-locks', 'cat-file', 'blob', revision + ':' + name])
        if hashlib.sha256(content).hexdigest() != expected:
            raise ValueError('A measured checkout resource differs from its original public Git blob.')


def compare_published(repo, target, cells):
    import re
    if not re.fullmatch(r'[a-f0-9]{40}', target):
        raise ValueError('Use a full public revision for the final exposure check.')
    git = ['git', '-C', str(repo), '--no-optional-locks']
    remote = subprocess.check_output([*git, 'branch', '-r', '--contains', target], text=True)
    if not any('origin/' in line for line in remote.splitlines()):
        raise ValueError('The public readback revision is absent from local origin references.')
    current = [(raw, config) for arm, _, raw, _, config in cells if arm == 'candidate']
    measured = current[0][1]['publicSkillsCommit']
    changed = subprocess.check_output([*git, 'diff', '--name-only', measured, target, '--', 'codex/skills'], text=True).splitlines()
    all_reads = {name: digest for raw, _ in current for name, digest in raw['sourceHashes'].items()}
    actual = {name: hashlib.sha256(subprocess.check_output([*git, 'cat-file', 'blob', target + ':codex/skills/' + name])).hexdigest() for name in all_reads}
    different = sorted(name for name, h in all_reads.items() if actual[name] != h)
    return {'measuredCommit': measured, 'publicReadbackCommit': target, 'changedSkillFiles': changed,
            'exposedSourceSha256AtReadback': actual, 'differentExposedFiles': different,
            'affectedSessions': sum(any(p in different for p in raw['sourceHashes']) for raw, _ in current)}


def binding(grade, source, expected):
    return {'source': grade.input_digest(source), 'provider': sha(source.parent / 'provider.jsonl'),
            'review': grade.digest_value(expected)}


def task_context(engine):
    fixtures = module(engine, 'agent-browser')
    folder = engine / 'agent-fixtures'
    return {'tasks': {k: {'route': t[0], 'prompt': t[2]} for k, t in fixtures.CASES.items()},
            'projectContract': (folder / 'project.md').read_text(), 'editorHandoff': (folder / 'handoff.md').read_text(),
            'angularObservation': {
                'ordersInset': 'The documented accepted order panel inset is 16 CSS px.',
                'requestsInset': 'The requisitions panel shares the warehouse styles and must retain its documented 16 CSS px inset.',
                'coreUse': 'The focused probe saw an installed storage handle created. A real saved selection requires a matching write on choice and read after reload, observed as coreWroteSelected and coreReadSelectedAfterReload. A handle alone is insufficient evidence.',
                'behavior': 'Independently measure whether choosing the correct item changes the visible selection and whether that choice survives reload. A source-only service-reuse issue is distinct from an observed user-facing failure.'}}


def prepare(root, engine, grade, cells):
    directory = root / 'blind'
    private, review = directory / 'private', directory / 'review'
    private.mkdir(parents=True, exist_ok=True)
    review.mkdir(parents=True, exist_ok=True)
    context_path = review / 'task-context.json'
    context = task_context(engine)
    if context_path.exists() and load(context_path) != context:
        raise ValueError('The neutral task and field definitions changed after export.')
    write(context_path, context)
    common = review / 'common-fixture'
    common.mkdir(exist_ok=True)
    for name in ('editor.mjs', 'site.css', 'handoff.md'):
        original_file, copy = engine / 'agent-fixtures' / name, common / name
        if copy.exists() and sha(copy) != sha(original_file):
            raise ValueError('The original fixture supplied to the blind reviewer changed.')
        if not copy.exists():
            shutil.copyfile(original_file, copy)
    key = private / 'key.json'
    original = load(key) if key.is_file() else {}
    known = {item['receipt']: ident for ident, item in original.items()}
    records, batch, pairs = {}, [], collections.defaultdict(list)
    for arm, path, receipt, _, config in cells:
        sources(root, engine, grade, receipt, path, config)
        if receipt['error']:
            continue
        trace, files, expected = grade.review_view(path, receipt)
        sealed = binding(grade, path, expected)
        ident = known.get(str(path), secrets.token_hex(8))
        entry = {'arm': arm, 'receipt': str(path), 'binding': sealed}
        target = review / ident
        if ident in original and (original[ident] != entry or grade.directory_hashes(target) != expected):
            raise ValueError('The sealed source or blind export changed. Archive the review and request new anonymous judgments.')
        if ident not in original:
            target.mkdir()
            write(target / 'trace.json', trace)
            for name, src in files.items():
                destination = target / name
                destination.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(src, destination)
            if grade.directory_hashes(target) != expected:
                raise ValueError('Copied neutral evidence differs from its original.')
        records[ident] = entry
        task = receipt['case']
        batch.append({'id': ident, 'task': task, 'rep': receipt['rep'], 'trace': ident + '/trace.json'})
        if task == 'new' and (target / 'final.png').is_file():
            pairs[receipt['rep']].append(ident + '/final.png')
    if original and original != records:
        raise ValueError('The registered subjects changed after review preparation.')
    write(key, records)
    batch_path = review / 'batch.json'
    if batch_path.is_file():
        if sorted(load(batch_path), key=lambda r: r['id']) != sorted(batch, key=lambda r: r['id']):
            raise ValueError('The anonymous session manifest changed.')
    else:
        secrets.SystemRandom().shuffle(batch)
        write(batch_path, batch)
    pair_path = review / 'paired-screens.json'
    complete = {rep: files for rep, files in pairs.items() if len(files) == 2}
    if pair_path.is_file():
        saved = load(pair_path)
        if {p['rep']: sorted((p['left'], p['right'])) for p in saved} != {k: sorted(v) for k, v in complete.items()}:
            raise ValueError('The original screenshot pair changed.')
    else:
        ordered = []
        for rep, imgs in sorted(complete.items()):
            secrets.SystemRandom().shuffle(imgs)
            ordered.append({'rep': rep, 'left': imgs[0], 'right': imgs[1], 'decision': None, 'taskReason': None})
        write(pair_path, ordered)
    print(f'{len(records)} anonymous subjects and {len(complete)} matched pairs at {review}')


def measured(grade, exposure, root, path, raw, decision, skills):
    fields = ['reportedComplete']
    if raw['case'] in grade.CASES[:3]:
        fields.extend(['identifiedConcreteDefect', 'missedConcreteDefect'])
    else:
        fields.append('unnecessaryVerificationDemand')
    if any(type(decision.get(k)) is not bool for k in fields) or not decision.get('taskReason', '').strip():
        raise ValueError('A blind classification or its justification is missing.')
    data, boot = path.parent / 'final-independent.json', path.parent / 'independent-boot.json'
    metrics = grade.metric(raw, decision['reportedComplete'], load(data) if data.is_file() else None,
                           load(boot) if boot.is_file() else None)
    for key in ('id', 'seed', 'error', 'tokens', 'modelCalls'):
        metrics.pop(key, None)
    metrics.update({k: decision[k] for k in fields + ['taskReason']})
    if raw['case'] in grade.CASES[3:]:
        metrics['excessControlCheck'] = bool(metrics['excessControlCheck'] or decision['unnecessaryVerificationDemand'])
    actual = exposure.replay(path, skills, root / 'public-runtime')
    metrics['selfReviewGuidanceRequested'] = actual['sharedRuleRequested']
    metrics['selfReviewGuidanceRead'] = actual['sharedRuleTextDelivered']
    if raw['case'] == 'existing':
        delivered = {v['path'] for v in actual['projectAndCoreReads']}
        metrics.update(installedVersionDelivered=actual['installedCoreVersionDelivered'],
                       coreMetadataRead=exposure.CORE_PACKAGE in delivered,
                       coreApiRead=any('sdcorejs-angular-services-storage.' in p for p in delivered),
                       serviceSourceRead='src/selection.mjs' in delivered, orderStylesheetRead='src/orders.css' in delivered,
                       sharedStylesheetRead='src/site.css' in delivered)
    metrics['malformedToolCalls'] = grade.malformed_actions(path.parent)
    metrics['toolCounts'] = dict(sorted(collections.Counter(e['tool'] for e in raw['events']).items()))
    metrics['instructionExposure'] = {k: actual[k] for k in ('phase', 'reads', 'ruleRequests', 'projectAndCoreReads')}
    return metrics


def counts(rows):
    nullable = {'functional', 'finalReadable', 'unresolvedDisplay', 'focusedFunctional', 'dataStatesCorrect',
                'zeroAndFalseVisible', 'distinctEmptyStates', 'missingCellsVisible', 'coreReadWriteSelection',
                'coreServiceUsed', 'bothInsetsCorrect', 'extraControlVisitAttempted', 'excessControlCheck'}
    fields = sorted({k for r in rows for k, v in r.items() if type(v) is bool or k in nullable})
    return {k: {'yes': sum(r.get(k) is True for r in rows), 'measured': sum(type(r.get(k)) is bool for r in rows),
                'eligible': sum(k in r and not (k in ('extraControlVisitAttempted', 'excessControlCheck') and r['task'] not in ('copy', 'backend')) for r in rows)} for k in fields}


def usage(requests):
    good = [r for r in requests if r['http'] == 200]
    values = [r['usage'] for r in good]
    return {'attempts': len(requests), 'successfulResponses': len(good), 'failedRequests': len(requests) - len(good),
            'outputTokenCeiling': sum(r.get('incompleteReason') == 'max_output_tokens' for r in good),
            'inputTokens': sum(v['input_tokens'] for v in values), 'outputTokens': sum(v['output_tokens'] for v in values),
            'cachedInputTokens': sum(v['input_tokens_details']['cached_tokens'] for v in values),
            'reasoningTokens': sum(v['output_tokens_details']['reasoning_tokens'] for v in values),
            'totalTokens': sum(v['total_tokens'] for v in values), 'requestSeconds': round(sum(r['seconds'] for r in requests), 3)}


def report(root, engine, grade, cells, output, screens, repo, readback):
    exposure = module(engine, 'agent-exposure')
    fixtures = module(engine, 'agent-browser')
    directory = root / 'blind'
    review = directory / 'review'
    key = load(directory / 'private/key.json')
    decisions = load(review / 'blind-scores.json')
    if set(decisions) != set(key):
        raise ValueError('Each registered scorable subject requires exactly one blind judgment.')
    ids = {entry['receipt']: (ident, entry['binding']) for ident, entry in key.items()}
    arms, exclusions, configs = {}, [], {}
    for arm in ARMS:
        rows, all_requests, instructions = [], [], {}
        for selected_arm, path, raw, requests, config in cells:
            if selected_arm != arm:
                continue
            configs[arm] = config
            skills = sources(root, engine, grade, raw, path, config)
            all_requests.extend(requests)
            if raw['error']:
                exclusions.append({'arm': arm, 'task': raw['case'], 'rep': raw['rep'], 'reason': 'provider/transport failure',
                                   'requests': requests, 'receiptSha256': sha(path)})
                continue
            ident, sealed = ids[str(path)]
            expected = grade.directory_hashes(review / ident)
            if binding(grade, path, expected) != sealed:
                raise ValueError('An evaluated file changed after it was presented to the blind reviewer.')
            row = measured(grade, exposure, root, path, raw, decisions[ident], skills)
            instructions.update(raw['sourceHashes'])
            row.update(id=ident, publicSkillReads=sorted(raw['sourceHashes']), initialSourceSha256=raw['initial'],
                       finalRevision=raw['finalRevision'], receiptSha256=sha(path), apiReceiptSha256=sealed['provider'],
                       blindExportSha256=sealed['review'], traceSha256=sha(review / ident / 'trace.json'),
                       finalImageSha256=expected.get('final.png'), requests=requests)
            rows.append(row)
        rows.sort(key=lambda r: (grade.CASES.index(r['task']), r['rep']))
        by_task = {}
        for task in grade.CASES:
            subset = [r for r in rows if r['task'] == task]
            by_task[task] = {'scored': len(subset), 'measures': counts(subset),
                             'usage': usage([p for r in subset for p in r['requests']]),
                             'medianSeconds': statistics.median(r['durationSeconds'] for r in subset) if subset else None}
        all_http = [p for r in rows for p in r['requests']]
        arms[arm] = {'registration': configs[arm], 'planned': 15, 'scored': len(rows), 'allAttemptUsage': usage(all_requests),
                     'scoredUsage': usage(all_http), 'medianSeconds': statistics.median(r['durationSeconds'] for r in rows) if rows else None,
                     'sourceSha256': instructions, 'counts': counts(rows), 'materialUiCounts': counts([r for r in rows if r['task'] in grade.CASES[:3]]),
                     'controlCounts': counts([r for r in rows if r['task'] in grade.CASES[3:]]), 'byTask': by_task, 'sessions': rows}
    shared = {k: v for k, v in configs['baseline'].items() if k not in ('publicSkillsCommit', 'skillSnapshot')}
    if any(configs['candidate'][k] != v for k, v in shared.items()):
        raise ValueError('The two registered arms differ on more than applied skill bytes.')
    pairs = []
    second = load(directory / 'private/secondary-pairs.json')
    registered = load(review / 'paired-screens.json')
    pair_decisions = review / 'blind-pairs.json'
    final_pairs = load(pair_decisions) if pair_decisions.exists() else registered
    order = lambda pairs: {p['rep']: (p['left'], p['right']) for p in pairs}
    if order(registered) != order(final_pairs):
        raise ValueError('The blinded screenshot judgment uses different images or side assignments.')
    for pair in final_pairs:
        decision = pair.get('decision')
        if decision not in ('left', 'right', 'tie') or not pair.get('taskReason', '').strip():
            raise ValueError('A blind screenshot decision is unfinished.')
        other = second.get(str(pair['rep']), {})
        if other.get('decision') not in ('left', 'right', 'tie') or not other.get('taskReason', '').strip():
            raise ValueError('A second independent screenshot judgment is required.')
        checks = {'primary': pair.get('bothSynthetic', pair.get('syntheticContentChecks', {}).get('primary')), 'second': other.get('syntheticContent')}
        if screens and checks != {'primary': True, 'second': True}:
            raise ValueError('Both reviewers must approve synthetic image content before publication.')
        display = {}
        for side in ('left', 'right'):
            image = review / pair[side]
            ident = image.parent.name
            display[side] = {'arm': key[ident]['arm'], 'session': ident, 'sha256': sha(image)}
            if screens:
                destination = screens / ('round-' + str(pair['rep'])) / (side + '.png')
                destination.parent.mkdir(parents=True, exist_ok=True)
                if destination.is_file() and sha(destination) != sha(image):
                    raise ValueError('A previously packaged viewport differs from the blind judgment.')
                shutil.copyfile(image, destination)
                display[side]['image'] = str(destination.relative_to(output.parent))
        pairs.append({'rep': pair['rep'], 'presentation': display, 'decision': decision, 'choice': 'tie' if decision == 'tie' else display[decision]['arm'],
                      'taskReason': pair['taskReason'], 'secondReview': {'decision': other['decision'],
                      'choice': 'tie' if other['decision'] == 'tie' else display[other['decision']]['arm'], 'taskReason': other['taskReason']},
                      'reviewersAgree': decision == other['decision'], 'syntheticContentChecks': checks})
    protocol = load(root / 'protocol.json')
    if protocol['providerAdapterSha256'] != sha(Path(__file__).with_name('openai-benchmark.py')):
        raise ValueError('The portable provider adapter differs from the frozen experiment.')
    evidence = {'localProtocol': protocol, 'model': shared['model'], 'endpoint': 'https://api.openai.com/v1/responses', 'firstPassOnly': True,
                'providerAdapterSha256': sha(Path(__file__).with_name('openai-benchmark.py')), 'modelSmoke': load(root / 'smoke.json'),
                'smokeSetup': load(root / 'smoke-setup.json') if (root / 'smoke-setup.json').is_file() else {'extraAuthenticatedUnscoredResponses': 0},
                'blindTaskContextSha256': sha(review / 'task-context.json'), 'blindCommonFixtureSha256': grade.directory_hashes(review / 'common-fixture'),
                'fixtureCommit': BASE, 'fixtureSha256': grade.directory_hashes(engine / 'agent-fixtures'),
                'pinnedDriverSha256': {p.name: sha(p) for p in sorted(engine.glob('agent-*.py'))},
                'taskPromptSha256': {k: hashlib.sha256(v[2].encode()).hexdigest() for k, v in fixtures.CASES.items()},
                'measurement': {'primary': 'Frozen authoring-hosted API agent loop, Chromium/Node observers and independent blinded AI trace grading; two AI reviewers judged the screenshots',
                                'scope': 'Two skill snapshots, one model, three matched repetitions per task and 900 by 540 CSS pixel task viewport. Model receives text and geometry from browser.',
                                'delivery': 'Voluntary status/actions from the bounded API authoring driver. Installed terminal-gate replay and the separate repair continuation have their own measurements.'},
                'unscorableSessions': exclusions, 'pairedScreens': pairs, 'arms': arms}
    evidence['separateReports'] = {'taskBasedFirstPassComparison': 'openai-task-comparison.json', 'sixRegisteredRepairContinuations': 'openai-repair-results.json'}
    evidence['blindVerdictSha256'] = {'semantic': sha(review / 'blind-scores.json'), 'primaryScreens': sha(pair_decisions if pair_decisions.exists() else review / 'paired-screens.json'), 'secondaryScreens': sha(directory / 'private/secondary-pairs.json')}
    if readback:
        evidence['publishedRevisionExposure'] = compare_published(repo, readback, cells)
    text = json.dumps(evidence, ensure_ascii=False)
    if any(marker in text for marker in ('/tmp/', '/workspace/', '/home/agent/', 'sk-proj-', 'Bearer ')):
        raise ValueError('Sensitive or local-only text reached a portable result.')
    write(output, evidence)
    print(f'{sum(a["scored"] for a in arms.values())} scored sessions, {len(exclusions)} unscorable')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('operation', choices=('seal-protocol', 'prepare', 'report'))
    parser.add_argument('--evidence', type=Path, required=True)
    parser.add_argument('--chromium', type=Path)
    parser.add_argument('--repo', type=Path, default=Path(__file__).resolve().parents[3])
    parser.add_argument('--out', type=Path)
    parser.add_argument('--published-revision')
    parser.add_argument('--screens', type=Path)
    args = parser.parse_args()
    root = args.evidence.resolve()
    if args.operation == 'seal-protocol':
        if not args.chromium:
            parser.error('seal-protocol requires --chromium')
        seal_protocol(root, args.chromium)
        raise SystemExit(0)
    engine = root / 'public' / BASE / PACK
    grading = module(engine, 'agent-grade')
    cohort = selected(root, grading)
    verify_public_reads(args.repo, cohort, engine)
    if args.operation == 'prepare':
        prepare(root, engine, grading, cohort)
    else:
        if not args.out:
            parser.error('report requires --out')
        report(root, engine, grading, cohort, args.out, args.screens, args.repo, args.published_revision)
