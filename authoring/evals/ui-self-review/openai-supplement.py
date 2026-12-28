"""Create a task-only, mixed-arm copy of the finalized work for a second local judge."""
import argparse
import hashlib
import importlib.util
import json
import secrets
import shutil
from pathlib import Path


def read(path):
    return json.loads(path.read_text())


def save(path, value):
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + '\n')


def hashes(folder):
    result = {}
    for source in sorted(folder.rglob('*')):
        if source.is_symlink():
            raise ValueError('A task worktree contains a symlink.')
        if source.is_file():
            result[str(source.relative_to(folder))] = hashlib.sha256(source.read_bytes()).hexdigest()
    return result


def export(runs, engine, out):
    spec = importlib.util.spec_from_file_location('synthetic_fixture', engine / 'agent-browser.py')
    fixture = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(fixture)
    out.mkdir(exist_ok=True, parents=True)
    binding_path = out.parent / ('.bindings-' + out.name + '.json')
    prior = read(binding_path) if binding_path.is_file() else {}
    bindings, entries = {}, []
    for arm in runs:
        manifest = read(arm / 'manifest.json')
        identities = [(s['case'], s['rep']) for s in manifest['sessions']]
        if sorted(identities) != sorted((task, rep) for task in fixture.CASES for rep in (1, 2, 3)):
            raise ValueError('Every registered identity must appear exactly once per arm.')
        for cell in manifest['sessions']:
            folder = arm / cell['blindId']
            receipt = read(folder / 'receipt.json')
            if receipt['error']:
                continue
            recorded = hashes(folder / 'work')
            src = {name: digest for name, digest in recorded.items() if name.startswith('src/')}
            revision = hashlib.sha256(json.dumps(src, sort_keys=True).encode()).hexdigest()
            if revision != receipt['finalRevision']:
                raise ValueError('The saved project differs from the finalized model receipt.')
            key = str(folder.resolve())
            ident = prior.get(key, {}).get('id', secrets.token_hex(8))
            if key in prior and prior[key]['work'] != recorded:
                raise ValueError('The source changed after anonymous assignment.')
            target = out / ident / 'work'
            if not target.is_dir():
                shutil.copytree(folder / 'work', target)
            if hashes(target) != recorded:
                raise ValueError('An anonymized worktree differs from its finalized original.')
            task = receipt['case']
            route, _, prompt = fixture.CASES[task]
            bindings[key] = {'id': ident, 'work': recorded}
            entries.append({'id': ident, 'task': task, 'rep': receipt['rep'], 'route': route, 'prompt': prompt,
                            'work': ident + '/work', 'revision': revision, 'sha256': recorded})
    if prior and prior != bindings:
        raise ValueError('The cohort changed. Create another anonymous export.')
    save(binding_path, bindings)
    manifest = out / 'manifest.json'
    if manifest.is_file():
        indexed = lambda rows: {r['id']: r for r in rows}
        if indexed(read(manifest)) != indexed(entries):
            raise ValueError('The anonymous cohort manifest changed.')
    else:
        secrets.SystemRandom().shuffle(entries)
        save(manifest, entries)
    print(f'{len(entries)} verified worktrees in {manifest}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--runs', type=Path, nargs=2, required=True)
    parser.add_argument('--engine', type=Path, required=True)
    parser.add_argument('--out', type=Path, required=True)
    args = parser.parse_args()
    export(args.runs, args.engine, args.out)
