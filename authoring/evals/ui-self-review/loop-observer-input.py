"""Turn independent, synthetic browser measurements into the installed UI review command's inputs."""
import hashlib
import json
import re
from pathlib import Path


def digest(data):
    if not isinstance(data, bytes):
        data = json.dumps(data, sort_keys=True, ensure_ascii=False, separators=(',', ':')).encode()
    return hashlib.sha256(data).hexdigest()


def typed(value):
    raw = value.removeprefix('sha256:v1:')
    if not re.fullmatch('[a-f0-9]{64}', raw):
        raise ValueError('Expected a SHA-256 digest')
    return 'sha256:v1:' + raw


def target(id, task, screen, route, state, width, fixtures, checks):
    return dict(id=id, task=task, screen=screen, route=route, state=state, device='desktop',
                content_width_css_px=width, fixtures=fixtures,
                checkpoints=[dict(id=name, expected=value) for name, value in checks.items()])


def sample(target, fixture_id, measured_width, observed, image_path, locator, notes, *, supporting_images=()):
    """Caller measured the route, fixture, state and available width. Never fill in unmeasured values."""
    image = Path(image_path)
    if fixture_id not in {f['id'] for f in target['fixtures']}:
        raise ValueError('Unknown fixture')
    return dict(target_id=target['id'], fixture_id=fixture_id, content_width_css_px=measured_width,
                observed=observed, screenshot_sha256=digest(image.read_bytes()), locator=locator,
                supporting_sha256=[digest(Path(p).read_bytes()) for p in supporting_images],
                summary=' '.join(notes if isinstance(notes, (list, tuple)) else [notes])[:240])


def build_input(revision, config_digest, env_digest, changed_paths, targets, samples, *, impact='substantial',
                stack_profile=None, source_checks=(), handoff=None):
    """source_checks contain check_id, source_ref, outcome, critique. handoff has source_ref and source_hash."""
    fresh = dict(associated_HEAD_or_diff=typed(revision), config_fingerprint=typed(config_digest),
                 environment_fingerprint=typed(env_digest))
    reviews, captures, details = [], [], []
    scope = dict(impact=impact, reason='Agreed task and independent consumer scope.', targets=targets)
    if stack_profile == 'core-ui-angular':
        scope['source_checks'] = ['core-reuse', 'css-scope']
    for s in samples:
        t = next(t for t in targets if t['id'] == s['target_id'])
        surface = {k: t[k] for k in ('screen', 'route', 'state', 'device')}
        observed = [dict(id=k, observed=v) for k, v in s['observed'].items()]
        bound = {**fresh, **surface, **{k: s[k] for k in ('target_id', 'fixture_id', 'content_width_css_px')},
                 'observations': observed}
        sha = digest([bound, s['screenshot_sha256'], s.get('supporting_sha256', [])])
        ref = 'capture://' + t['id'] + '/' + s['fixture_id'] + '/' + sha
        record = dict(**bound, redactions_applied=True, evidence_ref=ref, evidence_hash=typed(sha))
        reviews.append(dict(**record, kind='running-app', critique=s['summary'] or 'Measured the declared checks in Chromium.'))
        captures.append(dict(**record, source='real-browser'))
        details.append(dict(evidence_ref=ref, locator=s['locator'], summary=s['summary'], redactions_applied=True))
    for check in source_checks:
        record = {k: check[k] for k in ('check_id', 'source_ref', 'outcome', 'critique')}
        ref = 'source://' + record['check_id'] + '/' + digest([fresh, record])
        reviews.append(dict(**record, **fresh, kind='source-review', evidence_ref=ref, redactions_applied=True))
        details.append(dict(evidence_ref=ref, locator=record['source_ref'], summary=record['critique'][:240],
                            redactions_applied=True))
    paths = [dict(path=p, status='M') if isinstance(p, str) else p for p in changed_paths]
    current = dict(**fresh, dirty=True, fingerprint=typed(revision), changed_paths=paths, stack_profile=stack_profile or 'generic',
                   ui_self_review=scope, ui_captures=captures, validation_map=[dict(ui_self_review=targets)] if targets else [])
    test = dict(schema_version=2, redactions_applied=True, associated_HEAD_or_diff=typed(revision), ui_self_review=reviews)
    if handoff:
        declaration = dict(source_ref=handoff['source_ref'], source_hash=typed(handoff['source_hash']), targets=targets)
        current['ui_handoff_sources'] = {declaration['source_ref']: declaration['source_hash']}
        current['validation_map'].append(dict(ui_handoff=declaration))
        test['ui_handoff'] = [dict(**r, source_hash=declaration['source_hash']) for r in reviews if r['kind'] == 'running-app']
    return dict(current=current, test_evidence=test, details=details)
