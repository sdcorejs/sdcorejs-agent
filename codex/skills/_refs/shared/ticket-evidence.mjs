// Only the host can identify a ticket, obtain a capture, or look up bytes by digest.
// Nothing in a report or tracker description can grant those capabilities.
import { projectUiCaptureManifest, isUiFingerprint } from './ui-self-review.mjs';
import { runCountsSupportPass } from './validation-map.mjs';
import { scanSecrets } from './secret-screening.mjs';
import { screenConventionEvidence } from './convention-contract.mjs';

export function safeEvidenceText(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 400 && value === value.trim() &&
    !/[\r\n\t<>@\x00-\x1f\x7f/\\]|\]\(|(?:token|password|authorization|cookie)\s*[:=]/iu.test(value) &&
    !scanSecrets(value).findings.length && !screenConventionEvidence({ observed: value }).length;
}

// Compact runs can omit fingerprints when the observer has no pins either.
export function ticketRunMatches(run, current) {
  return ['config_fingerprint', 'environment_fingerprint'].every(key =>
    run?.[key] === current[key] && (current[key] === undefined || isUiFingerprint(current[key])));
}

function surfaceMatches(capture, target, current) {
  return capture?.source === 'real-browser' && capture.associated_HEAD_or_diff === current.associated_HEAD_or_diff &&
    capture.screen === target.screen && capture.state === target.state && isUiFingerprint(capture.evidence_hash) &&
    ['device', 'route', 'persona', 'target_id'].every(k => target[k] === undefined || capture[k] === target[k]) &&
    ['config_fingerprint', 'environment_fingerprint'].every(k => current[k] === undefined || capture[k] === current[k]);
}

function eligibleCapture(current, target) {
  if (!Array.isArray(current.ui_captures)) return null;
  for (const candidate of current.ui_captures) {
    const entry = projectUiCaptureManifest([candidate])?.[0];
    if (surfaceMatches(entry, target, current)) return entry;
  }
  return null;
}

export function ticketEvidence(current, evidence, status) {
  const ticket = current?.ticket;
  if (!ticket) return undefined;
  const items = [], gaps = [];
  const revision = current.associated_HEAD_or_diff;
  const identity = typeof ticket.identity_hash === 'string' && /^[a-f0-9]{64}$/u.test(ticket.identity_hash)
    ? ticket.identity_hash : undefined;
  if (!identity) gaps.push('Ticket identity unresolved');
  if (!safeEvidenceText(ticket.environment)) return { verification: 'unverified', items, gaps: ['Environment unresolved'] };
  const surfaces = Array.isArray(ticket.surfaces) ? ticket.surfaces : [];
  if (ticket.surfaces !== undefined && !Array.isArray(ticket.surfaces)) gaps.push('Screen scope unresolved');
  for (const target of surfaces) {
    if (!safeEvidenceText(target?.screen) || !safeEvidenceText(target?.state)) {
      gaps.push('Screen or state withheld');
      continue;
    }
    const capture = eligibleCapture(current, target);
    const fields = (capture?.observations ?? []).map(row => row.id + ' = ' + String(row.observed));
    const summary = [target.screen, target.state, ...fields].join(' · ');
    if (capture && safeEvidenceText(summary)) {
      items.push({ kind: 'image', digest: capture.evidence_hash.slice(10), summary });
    } else {
      gaps.push([target.screen, target.state, safeEvidenceText(target.limitation) ? target.limitation : 'No current safe capture'].join(' · '));
    }
  }
  if (evidence?.associated_HEAD_or_diff === revision && evidence.redactions_applied !== false && Array.isArray(evidence.runs)) {
    const aggregate = evidence.status;
    if (evidence.runs.length && (aggregate?.execution !== 'executed' || aggregate.result !== 'pass' ||
        aggregate.evidence !== 'current')) gaps.push('Aggregate test result unverified');
    for (const run of evidence.runs) {
      if (!ticketRunMatches(run, current)) {
        gaps.push('Test configuration or environment unverified');
        continue;
      }
      if (run?.redactions_applied !== true || run.stale !== false || !Number.isInteger(run.exit_code) ||
          (run.associated_HEAD_or_diff !== undefined && run.associated_HEAD_or_diff !== revision) ||
          !safeEvidenceText(run.run_id) || !/^(?:sha256:(?:v1:)?)?[a-f0-9]{64}$/u.test(run.output_digest)) continue;
      const note = run.interrupted === true ? ' · interrupted' : '';
      items.push({ kind: 'test', digest: run.output_digest.slice(-64), summary: run.run_id + ' · exit ' + run.exit_code + note });
      if (run.interrupted !== false || !runCountsSupportPass(run) || run.skipped !== 0) {
        gaps.push('Test completion or coverage unverified');
      }
      if (run.exit_code !== 0) gaps.push('A test failed');
    }
  }
  if (!items.length) gaps.push('No safe current evidence');
  if (status !== 'complete') gaps.push('Implementation verification is incomplete');
  return { identity_hash: identity, environment: ticket.environment, revision,
    verification: !items.length ? 'unverified' : gaps.length ? 'partial' : 'verified', items, gaps };
}

export async function observeTicketSurfaces(current, { can_capture, capture } = {}) {
  if (can_capture !== true || typeof capture !== 'function' || !Array.isArray(current?.ticket?.surfaces) ||
      !/^[a-f0-9]{64}$/u.test(current.ticket.identity_hash)) return current;
  const observed = { ...current, ui_captures: Array.isArray(current.ui_captures) ? [...current.ui_captures] : [] };
  for (const target of current.ticket.surfaces) {
    if (!safeEvidenceText(target?.screen) || !safeEvidenceText(target.state) || eligibleCapture(observed, target)) continue;
    try {
      const entry = projectUiCaptureManifest([await capture(structuredClone(target))])?.[0];
      if (surfaceMatches(entry, target, current)) observed.ui_captures.push(entry);
    } catch {
      // One unavailable screen leaves a gap without discarding other observations.
    }
  }
  return observed;
}
