"""Build or verify a disposable read-only Cleanup evaluation, outside the installed pack.

Run with isolated CPython: python -I -S -B inspection_profile.py build <new-directory>
Then use verify <directory> and scan <directory>/skills/sdcorejs-cleanup.
The audit hook checks trusted fixtures. It is not a sandbox for third-party code.
"""
import argparse
import json
import os
from pathlib import Path
import runpy
import sys
import tempfile


REPO = Path(__file__).resolve().parents[3]
SKILL = Path('skills/sdcorejs-cleanup')
HELPERS = ('inspect_npm.py', 'storage_inventory.py')
REFERENCES = ('cleanup-engine.mjs', 'cleanup-contract.mjs', 'offer-policy.mjs')


def sources():
    """The synthetic manifest describes this read-only test, never an installed grant."""
    source = REPO / 'codex' / SKILL
    card = (source / 'SKILL.md').read_bytes()
    if not card.startswith(b'---\n') or b'\npermissions:' in card or b'\nallowed-tools:' in card:
        raise ValueError('UNEXPECTED_INSTALLED_SCOPE')
    profile = card.replace(b'---\n', b'---\npermissions: [file_read]\n', 1)
    yield SKILL / 'SKILL.md', profile.replace(
        b'## Instructions\n',
        b'## Instructions\n\nIn this evaluation, the inspection driver calls '
        b'`run_script(scripts, case)` on synthetic data. Use only its verify '
        b'command. File output and network access are prohibited.\n', 1)
    for file in sorted((source / 'references').rglob('*.md')):
        yield SKILL / file.relative_to(source), file.read_bytes()
    for name in HELPERS:
        yield SKILL / 'scripts' / name, (REPO / '_refs/cleanup' / name).read_bytes()
    for name in REFERENCES + HELPERS:
        ref = Path('skills/_refs/cleanup') / name
        yield ref, (REPO / 'codex' / ref).read_bytes()


def build(destination):
    destination.mkdir(mode=0o700)
    for relative, content in sources():
        output = destination / relative
        output.parent.mkdir(parents=True, exist_ok=True)
        with output.open('xb') as stream:
            stream.write(content)


def read_only(event, args):
    if event == 'open':
        if args[2] & (os.O_WRONLY | os.O_RDWR | os.O_CREAT | os.O_TRUNC | os.O_APPEND):
            raise PermissionError('write')
    if event in ('os.rename', 'os.remove', 'os.rmdir', 'os.mkdir', 'os.link', 'os.symlink', 'os.chmod'):
        raise PermissionError('write')
    if event.startswith('socket.'):
        raise PermissionError('network')
    if event.startswith('subprocess.') or event in ('os.system', 'os.exec', 'os.posix_spawn', 'os.spawn'):
        raise PermissionError('process')


def run_script(scripts, case):
    inspector = runpy.run_path(str(scripts / HELPERS[0]))
    inventory = runpy.run_path(str(scripts / HELPERS[1]))
    recovery = inspector['inspect'](case)
    storage = inventory['inventory'](case)
    if (recovery['delete_authorized'] or not recovery['recovery_metadata_matches']
            or storage['files'] != 3 or storage['status'] != 'complete'):
        raise ValueError('UNEXPECTED_INSPECTION')


def verify(directory, case):
    expected = dict(sources())
    files = set()
    for file in directory.rglob('*'):
        if file.is_symlink() or getattr(file.lstat(), 'st_file_attributes', 0) & 0x400:
            raise ValueError('PROFILE_MISMATCH')
        if not file.is_dir():
            files.add(file.relative_to(directory))
    if files != expected.keys() or any((directory / p).read_bytes() != data for p, data in expected.items()):
        raise ValueError('PROFILE_MISMATCH')
    package = {'engines': {'node': '>=22'}}
    lock = json.dumps({'lockfileVersion': 3, 'packages': {'': package}})
    (case / 'node_modules').mkdir()
    (case / 'package.json').write_text(json.dumps(package))
    (case / 'package-lock.json').write_text(lock)
    (case / 'node_modules/.package-lock.json').write_text(lock)
    # The caller owns the temporary directory. Only guard the two helper invocations.
    active = True
    sys.addaudithook(lambda event, args: read_only(event, args) if active else None)
    try:
        blocked = []
        for event, args in [('open', ('fixture', 'x', os.O_CREAT)),
                            ('socket.connect', ()), ('subprocess.Popen', ())]:
            try:
                sys.audit(event, *args)
            except PermissionError as error:
                blocked.append(str(error))
        if blocked != ['write', 'network', 'process']:
            raise ValueError('MISSING_AUDIT_BOUNDARY')
        run_script(directory / SKILL / 'scripts', case)
        return {'inspected': HELPERS, 'blocked': blocked}
    finally:
        active = False


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('operation', choices=('build', 'verify'))
    parser.add_argument('directory', type=Path)
    args = parser.parse_args()
    if args.operation == 'build':
        build(args.directory)
    else:
        with tempfile.TemporaryDirectory() as workspace:
            print(json.dumps(verify(args.directory, Path(workspace))))
