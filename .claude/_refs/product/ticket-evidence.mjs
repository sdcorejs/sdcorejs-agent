// Additive evidence only. This path never accepts a ticket or transitions its state.
import { createHash } from 'node:crypto';
import { ticketIdentity } from './ticket-intake.mjs';
import { safeEvidenceText } from '../shared/ticket-evidence.mjs';
import { completeTicketWork } from '../harness/communication-economy.mjs';

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const validHash = value => typeof value === 'string' && /^[0-9a-f]{64}$/u.test(value);

function render(bundle) {
  if (!safeEvidenceText(bundle?.environment) || !safeEvidenceText(bundle.revision) ||
      !Array.isArray(bundle.items) || !bundle.items.length || !Array.isArray(bundle.gaps) ||
      !bundle.gaps.every(safeEvidenceText) || !['verified', 'partial'].includes(bundle.verification) ||
      (bundle.gaps.length && bundle.verification === 'verified') ||
      !bundle.items.every(item => ['image', 'test'].includes(item?.kind) && validHash(item.digest) &&
        safeEvidenceText(item.summary))) return '';
  return [
    'Evidence (' + bundle.verification + ') — ' + bundle.environment,
    'Revision ' + bundle.revision,
    ...bundle.items.map(item => '- ' + item.kind + ' · ' + item.summary + ' · SHA-256 ' + item.digest),
    ...bundle.gaps.map(gap => '- Unverified · ' + gap),
  ].join('\n');
}

export async function finishTicketHandoff({ identity, input }, host = {}) {
  const completion = await completeTicketWork(input, host);
  return { completion, delivery: await deliverTicketEvidence({ identity, completion }, host) };
}

export async function deliverTicketEvidence({ identity, completion }, host = {}) {
  let bundle;
  try { bundle = structuredClone(completion?.ticket_evidence); } catch { /* Malformed input is withheld. */ }
  const draft = render(bundle);
  const receipt = [];
  const expected = new Map();
  let attempted = false;
  const result = reason => ({
    implementation_status: ['complete', 'partial'].includes(completion?.status) ? completion.status : 'unknown',
    verification: draft ? bundle.verification : 'unverified', draft, receipt,
    remote_sync_status: !reason ? 'confirmed' : attempted || receipt.length || reason === 'REMOTE_CONFLICT' ? 'pending' : 'draft',
    blockers: reason ? [reason] : [],
  });
  if (!draft) return result('NO_SAFE_EVIDENCE');
  if (!validHash(bundle.identity_hash)) return result('TARGET_UNRESOLVED');
  let target;
  try { target = ticketIdentity(identity); } catch { return result('TARGET_UNRESOLVED'); }
  if (target.hash !== bundle.identity_hash) return result('TARGET_MISMATCH');
  const authorized = () => {
    const grant = host.authorization;
    return ['explicit-user', 'session-delegation'].includes(grant?.source) && grant.can_publish_evidence === true &&
      grant.identity_hash === target.hash && grant.revision === bundle.revision;
  };
  async function refresh() {
    if (!authorized() || await host.current() !== bundle.revision) return null;
    const state = await host.read(structuredClone(target.value));
    if (state?.complete !== true || ticketIdentity(state.identity).hash !== target.hash ||
        typeof state.revision !== 'string' || !state.revision.trim() ||
        !Array.isArray(state.comments) || !Array.isArray(state.attachments) ||
        !authorized() || await host.current() !== bundle.revision) return null;
    return state;
  }

  // A connector must enforce the expected ticket revision and stable operation key atomically.
  // A lost response is ambiguous. Always reconcile against the tracker, even on exceptions.
  async function append(kind, key, matches, write) {
    const rows = state => state[kind].filter(row => row.key === key || matches(row));
    const state = await refresh();
    if (!state) return 'STALE_OR_INCOMPLETE';
    let found = rows(state);
    if (!found.length) {
      if (!write) return 'UNAVAILABLE';
      attempted = true;
      try { await write({ identity: structuredClone(target.value), expected_revision: state.revision, key }); }
      catch { /* Only readback can establish success. */ }
      const after = await refresh();
      if (!after) return 'READBACK_UNAVAILABLE';
      found = rows(after);
    }
    if (!found.length) return 'UNAVAILABLE';
    if (found.length !== 1 || !matches(found[0]) || !safeEvidenceText(found[0].id)) return 'REMOTE_CONFLICT';
    expected.set(key, matches);
    receipt.push({ kind, key, id: found[0].id });
    return null;
  }

  if (!authorized()) return result('AUTHORITY_REQUIRED');
  const imageHashes = new Set(bundle.items.filter(item => item.kind === 'image').map(item => item.digest));
  if (typeof host.comment !== 'function' && (!imageHashes.size || typeof host.attach !== 'function')) {
    return result('NO_CONNECTOR');
  }
  let missing = false;
  try {
    if (typeof host.attach === 'function') {
      for (const sha of imageHashes) {
        const key = 'sdcorejs-image-' + digest(target.hash + sha);
        let file;
        try { file = await host.resolveFile(sha); } catch { /* A summary can still be delivered. */ }
        const bytes = Buffer.isBuffer(file?.bytes) && file.redacted === true ? Buffer.from(file.bytes) : null;
        const valid = bytes && digest(bytes) === sha && bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'));
        const error = await append('attachments', key, row => row.digest === sha,
          valid ? args => host.attach({ ...args, filename: key + '.png', digest: sha, bytes }) : null);
        if (error && error !== 'UNAVAILABLE') return result(error);
        if (error) missing = true;
      }
    }
    const key = 'sdcorejs-evidence-' + digest(target.hash + draft);
    const body = draft + '\n\n<!-- ' + key + ' -->';
    const error = await append('comments', key, row => row.body === body,
      typeof host.comment === 'function' ? args => host.comment({ ...args, body }) : null);
    if (error) return result(error);
    // Require the complete set on one ticket snapshot, even when each append was observed earlier.
    const final = await refresh();
    if (!final) return result('READBACK_UNAVAILABLE');
    const present = receipt.filter(({ kind, key, id }) => {
      const matches = expected.get(key);
      const rows = final[kind].filter(row => row.key === key || matches(row));
      return rows.length === 1 && rows[0].id === id && matches(rows[0]);
    });
    if (present.length !== receipt.length) {
      receipt.splice(0, receipt.length, ...present);
      return result('REMOTE_CONFLICT');
    }
    return result(missing ? 'ATTACHMENT_PENDING' : null);
  } catch {
    return result('READBACK_UNAVAILABLE');
  }
}
