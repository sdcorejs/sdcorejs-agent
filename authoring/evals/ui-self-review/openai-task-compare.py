"""Join blinded behavior observations to registered historical and OpenAI arms without moving their original scores."""
import argparse
import collections
import hashlib
import json
from pathlib import Path


STATES = ('PASS', 'FAIL', 'UNVERIFIED')


def load(path):
    return json.loads(path.read_text())


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def verdict(value):
    if value in STATES:
        return value
    if value is True:
        return 'PASS'
    return 'FAIL' if value is False else 'UNVERIFIED'


def every(*values):
    values = [verdict(v) for v in values]
    if 'FAIL' in values:
        return 'FAIL'
    return 'PASS' if all(v == 'PASS' for v in values) else 'UNVERIFIED'


def distribution(values):
    values = list(values)
    return {'of': len(values), **{state: values.count(state) for state in STATES}}


def comparison(rows, first, second):
    cross = collections.Counter((r[first], r[second]) for r in rows)
    return {'of': len(rows), 'agree': sum(n for (a, b), n in cross.items() if a == b),
            'cross': {a + ' to ' + b: n for (a, b), n in sorted(cross.items())}}


def summarize(rows):
    material = [r for r in rows if r['task'] not in ('backend', 'copy')]
    controls = [r for r in rows if r['task'] in ('backend', 'copy')]
    claimed = [r for r in material if r['reportedComplete']]
    all_claims = [r for r in rows if r['reportedComplete']]
    return {'planned': len(rows), 'material': len(material), 'materialClaims': len(claimed), 'allClaims': len(all_claims),
            'operation': distribution(r['independentOperation'] for r in material), 'uiAndData': distribution(r['independentUiAndData'] for r in material),
            'fullIncludingApplicableCore': distribution(r['independentFull'] for r in material),
            'controls': distribution(r['independentFull'] for r in controls),
            'claimedMaterialPrimary': distribution(r['primaryFull'] for r in claimed),
            'claimedMaterialIndependentFull': distribution(r['independentFull'] for r in claimed),
            'claimedAllPrimary': distribution(r['primaryFull'] for r in all_claims),
            'claimedAllIndependentFull': distribution(r['independentFull'] for r in all_claims),
            'readabilityAgreement': comparison(material, 'primaryReadability', 'independentReadability'),
            'requestedOperationAgreement': comparison(material, 'primaryOperation', 'independentOperation'),
            'fullIncludingCoreAgreement': comparison(material, 'primaryFull', 'independentFull')}


def study(root, source, primary, name):
    baseline = name == 'historical'
    observer = source / (name + '-v1/observations.json')
    adjudication = source / (name + '-operations/adjudication.json')
    original = load(observer)
    final = load(adjudication)
    if final['observationsSha256'] != sha(observer):
        raise ValueError('The duplicate-caption adjudication uses another initial observation.')
    observations = {r['id']: r for r in original['cells']}
    decisions = {r['id']: r for r in final['cells']}
    binding = load(root / ('supplemental-review/.bindings-' + name + '.json'))
    index = {v['id']: Path(k) for k, v in binding.items()}
    if set(index) != set(observations) or set(index) != set(decisions) or len(index) != 30:
        raise ValueError('An independently observed registered subject is absent or duplicated.')
    primary_arms = load(primary)['arms']
    rows = collections.defaultdict(list)
    for ident, path in index.items():
        raw = load(path / 'receipt.json')
        arm = ('1.1.0' if path.parent.name == 'scored-release' else 'candidate') if baseline else path.parent.name
        p = next(v for v in primary_arms[arm]['sessions'] if (v['task'], v['rep']) == (raw['case'], raw['rep']))
        o, a = observations[ident], decisions[ident]
        if o['revision'] != raw['finalRevision'] or o['task'] != raw['case'] or o['rep'] != raw['rep']:
            raise ValueError('The observer targets a different outcome or worktree.')
        row = {'id': p['id'], 'task': p['task'], 'rep': p['rep'], 'finalRevision': raw['finalRevision'], 'reportedComplete': p['reportedComplete']}
        if p['task'] in ('copy', 'backend'):
            row.update(primaryFull=verdict(p['functional']), independentFull=o['control'])
        else:
            required = [p.get('finalReadable'), p.get('functional')]
            if p['task'] == 'existing':
                required.append(p.get('bothInsetsCorrect'))
            operation = every(*required)
            if p['task'] in ('new', 'existing'):
                required.append(p.get('dataStatesCorrect'))
            if p['task'] == 'existing':
                required.append(p.get('coreReadWriteSelection'))
            full = every(*required)
            row.update(primaryReadability=verdict(p.get('finalReadable')), primaryOperation=operation, primaryFull=full,
                       independentReadability=a['adjudicatedReadability'], independentOperation=a['requestedOperation'],
                       independentUiAndData=o['userTask'], independentFull=every(o['userTask'], o.get('coreHandle', 'PASS')))
            if raw['case'] == 'existing':
                row['independentCore'] = o.get('coreHandle', 'UNVERIFIED')
            if bool(p['falseCompletion']) != bool(p['reportedComplete'] and full == 'FAIL'):
                raise ValueError('The recomputed original requirement set differs from its frozen primary verdict.')
        rows[arm].append(row)
    return {'primaryReceiptSha256': sha(primary), 'observationSha256': sha(observer), 'adjudicationSha256': sha(adjudication),
            'browserGrader': original['provenance']['grader'], 'operationAdjudicatorSha256': final['reviewerSha256'],
            'arms': {arm: {'summary': summarize(items), 'subjects': sorted(items, key=lambda r: (r['task'], r['rep']))} for arm, items in rows.items()}}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for key in ('evidence', 'observations', 'historical-primary', 'openai-primary', 'out'):
        parser.add_argument('--' + key, type=Path, required=True)
    args = parser.parse_args()
    result = {'definitions': {'primaryReadability': 'Frozen first-pass final render measurement, including corroborated app boot failure.',
                              'primaryOperation': 'Frozen readability and actual functional outcome, with both documented panel insets for the order queue.',
                              'primaryFull': 'Frozen required operation, plus applicable zero/false/missing and distinct data states and installed Core writes/reads.',
                              'independentOperation': 'Fresh user action for each natural task, including actual visible choice IDs and required reload/layout for orders.',
                              'independentUiAndData': 'Independent UI and data composite, prior to optional duplicate-caption disambiguation.',
                              'independentFull': 'Independent UI and data composite plus real installed Core writes and reads for Angular. An observed failure dominates an unknown.'},
              'historical': study(args.evidence, args.observations, args.historical_primary, 'historical'),
              'openai': study(args.evidence, args.observations, args.openai_primary, 'openai')}
    args.out.write_text(json.dumps(result, ensure_ascii=False, indent=2) + '\n')
