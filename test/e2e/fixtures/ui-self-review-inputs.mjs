import { createHash } from 'node:crypto';

export function bindUiCapture({ evidence_hash, ...capture }, observations) {
  const measured = { ...capture, observations };
  return { ...measured, evidence_hash: `sha256:v1:${createHash('sha256').update(JSON.stringify(measured)).digest('hex')}` };
}

export function editorSelfReview({
  associated_HEAD_or_diff,
  config_fingerprint = `sha256:v1:${'d'.repeat(64)}`,
  environment_fingerprint = `sha256:v1:${'e'.repeat(64)}`,
}, route = '/editor', labelsReadable = true, evidenceRef = 'artifact://editor/controls') {
  const screen = { screen: 'Editor', route, device: 'desktop', state: 'draft', content_width_css_px: 470 };
  const identity = { associated_HEAD_or_diff, config_fingerprint, environment_fingerprint };
  const target = {
    id: 'editor', ...screen, task: 'Choose the publish action',
    fixtures: [{ id: 'controls', kind: 'static', basis: 'Draft content does not change either fixed action label.' }],
    checkpoints: [{ id: 'labels', expected: true }],
  };
  const capture = bindUiCapture({
    source: 'real-browser', redactions_applied: true, evidence_ref: evidenceRef, target_id: 'editor', fixture_id: 'controls',
    ...screen, ...identity,
  }, [{ id: 'labels', observed: labelsReadable }]);
  return {
    target,
    current: {
      ...identity, ui_captures: [capture],
      ui_self_review: { impact: 'substantial', reason: 'The action layout changes.', targets: [structuredClone(target)] },
    },
    review: {
      target_id: 'editor', fixture_id: 'controls', ...screen, ...identity, kind: 'running-app',
      evidence_ref: capture.evidence_ref, evidence_hash: capture.evidence_hash, redactions_applied: true,
      critique: labelsReadable ? 'Both full labels are visible and distinguish saving a draft from publishing.' : 'Both visible labels end at Save.',
      observations: structuredClone(capture.observations),
    },
  };
}
