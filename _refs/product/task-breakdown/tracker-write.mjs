// Native G7 checks. The host supplies its in-memory approval and authoritative
// connector observations, executes the conditional request and records verified mappings.
import { compareMergedTickets, exactDigest, ownedRenderProblems, parseOwnedRegions, parseOwnedRichRegions, parseTaskId, ticketContentDigest } from './identity.mjs';
import { FORBIDDEN_WRITE_FIELDS, redactValue, scanSecrets, stableJson } from './safety.mjs';

const DESTINATION_KEYS = ['provider', 'instance', 'project', 'parent_id', 'parent_key'];
const OP_KEYS = ['op', 'task_id', 'parent_key', 'ticket_key', 'title', 'assignee', 'fields', 'format', 'marker_style', 'migrate_markers', 'fingerprints'];
const RESERVED_FIELDS = new Set([...FORBIDDEN_WRITE_FIELDS, 'id', 'key', 'project', 'parent', 'parent_id', 'parent_key',
  'ticket_id', 'ticket_key', 'destination', 'title', 'summary', 'description', 'body', 'content', 'format', 'fields',
  'idempotency_key', 'if_revision', '__proto__', 'prototype', 'constructor']);
const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const exactId = (value) => typeof value === 'string' && value !== '' && value === value.trim() && !/[\u0000-\u001f\u007f]/u.test(value);
const same = (left, right) => stableJson(left) === stableJson(right);

class Refusal extends Error {
  constructor(code, message, details = []) { super(message); this.code = code; this.details = details; }
}
function requireThat(condition, code, message) {
  if (!condition) throw new Refusal(code, message);
}

export function nativeVerdict(stage, check) {
  try {
    return { valid: true, errors: [], result: { stage, ...check() } };
  } catch (error) {
    if (!(error instanceof Refusal)) throw error;
    return { valid: false, errors: [{ code: error.code, path: 'tracker', message: error.message }, ...error.details],
      result: { stage, status: stage === 'post-write' ? 'pending' : 'draft' } };
  }
}

export function nativeContext(root, file, runId, metadata) {
  return { root, project_slug: file.slug, scope: file.scope, path: file.relative, run_id: runId,
    owner_repository_id: metadata.owner_repository_id, owner_repository_role: metadata.owner_repository_role,
    owner_module_id: metadata.owner_module_id, source_revision: metadata.source_revision,
    ...(metadata.rubric_proof === undefined ? {} : { rubric_proof: metadata.rubric_proof }) };
}

function validTicket(ticket, destination) {
  return object(ticket) && same(ticket.destination, destination) && exactId(ticket.id) && exactId(ticket.key) &&
    exactId(ticket.revision) && typeof ticket.title === 'string' && object(ticket.fields) && Object.hasOwn(ticket.fields, 'assignee') &&
    (ticket.format === 'text' ? typeof ticket.content === 'string' :
      ticket.format === 'rich-json' && ticket.content?.type === 'doc' && Array.isArray(ticket.content.content));
}

function baseline(ticket, taskId, ignored) {
  try {
    const content = ticketContentDigest({ format: ticket.format, current: ticket.content, task_id: taskId, ignore_attrs: ignored });
    return exactDigest([ticket.format, ticket.title, ticket.fields, content]);
  } catch { throw new Refusal('NATIVE_BASELINE_CHANGED', 'the observed ticket contains malformed or ambiguous regions'); }
}

function checkedFields(op) {
  requireThat(Object.keys(op).every((key) => OP_KEYS.includes(key)), 'NATIVE_OP_INVALID', 'use the supported operation properties and a separate fields object');
  const fields = { ...op.fields };
  if (Object.hasOwn(op, 'assignee')) {
    requireThat(!Object.hasOwn(fields, 'assignee') || same(fields.assignee, op.assignee), 'NATIVE_OP_INVALID', 'the two assignee values disagree');
    fields.assignee = op.assignee;
  }
  requireThat(Object.keys(fields).every((key) => !RESERVED_FIELDS.has(key.toLowerCase())), 'NATIVE_FIELD_INVALID', 'a write field overlaps the ticket identity, content or workflow');
  return fields;
}

/** Construct the exact preview twice, on display and after the user's separate approval. */
export function nativeCapture({ context, plan, targets, current, ignored, render }) {
  requireThat(Array.isArray(ignored) && ignored.every((name) => name === 'localId'), 'NATIVE_ATTR_INVALID', 'only generated localId attributes may be ignored');
  const tasks = new Set();
  const updates = new Set();
  const operations = plan.ops.map((op) => {
    const taskId = op.task_id;
    const format = op.format ?? 'text';
    const fields = checkedFields(op);
    const destination = targets?.[taskId];
    requireThat(parseTaskId(taskId)?.project_slug === context.project_slug, 'NATIVE_TARGET_INVALID', 'the stable task must belong to the selected local project');
    requireThat(object(destination) && Object.keys(destination).length === DESTINATION_KEYS.length &&
      DESTINATION_KEYS.every((key) => exactId(destination[key])), 'NATIVE_TARGET_INVALID', 'supply the provider, instance, project and parent identity');
    requireThat(!tasks.has(taskId), 'NATIVE_OP_DUPLICATE', 'each task must have one native operation');
    tasks.add(taskId);
    const update = op.op === 'update';
    requireThat(op.parent_key === undefined ? update : op.parent_key === destination.parent_key, 'NATIVE_TARGET_INVALID', 'the parent key must match the approved destination');
    requireThat(op.title === undefined || typeof op.title === 'string' && op.title.trim(), 'NATIVE_OP_INVALID', 'the approved title must be nonempty');
    const before = current?.[taskId];
    let condition;
    if (update) {
      requireThat(validTicket(before, destination) && before.key === op.ticket_key && before.format === format, 'NATIVE_TARGET_INVALID', 'the update needs the exact ticket, revision and projected fields from the tracker');
      const targetKey = stableJson([destination.provider, destination.instance, destination.project, before.id]);
      requireThat(!updates.has(targetKey), 'NATIVE_OP_DUPLICATE', 'the same native item occurs twice in the plan');
      updates.add(targetKey);
      condition = { id: before.id, key: before.key, if_revision: before.revision };
    } else {
      requireThat(op.ticket_key === undefined && before === undefined, 'NATIVE_TARGET_INVALID', 'a create targets the parent and starts with an empty description');
      condition = { idempotency_key: exactDigest([destination.provider, destination.instance, destination.project, destination.parent_id, taskId]) };
    }
    const empty = format === 'text' ? '' : { type: 'doc', version: 1, content: [] };
    const { region, content } = render(op, format, update ? before.content : empty);
    // Parsing also refuses duplicate or unterminated markers in the rendered payload.
    const parseRegions = format === 'text' ? parseOwnedRegions : parseOwnedRichRegions;
    let owned;
    let migration;
    try {
      owned = parseRegions(content);
      if (op.migrate_markers) {
        const prior = parseRegions(before.content).find(item => item.task_id === taskId);
        if (prior && prior.style !== 'readable') migration = { from: prior.style, to: 'readable' };
      }
    }
    catch { throw new Refusal('NATIVE_REGION_INVALID', 'the rendered payload contains malformed or ambiguous regions'); }
    requireThat(owned.filter((entry) => entry.task_id === taskId).length === 1, 'NATIVE_REGION_INVALID', 'the approved payload must contain one owned region');
    return {
      request: { op: op.op, task_id: taskId, destination, ...condition,
        payload: { ...(op.title === undefined ? {} : { title: op.title }), fields, format, content } },
      expected_title: op.title ?? before.title,
      expected_fields: { ...(update ? before.fields : { assignee: null }), ...fields },
      region_digest: exactDigest(region),
      ...(migration ? { marker_migration: migration } : {}),
      ...(update ? { baseline_digest: baseline(before, taskId, ignored) } : {}),
    };
  });
  const capture = { context, ops_digest: exactDigest(plan.ops), ignore_attrs: ignored, operations };
  requireThat(redactValue(capture, { source: 'tracker-preview' }).findings.length === 0 && scanSecrets(stableJson(capture)).findings.length === 0,
    'SECRET_VALUE_FORBIDDEN', 'a native preview contains a secret-shaped value');
  return { capture, digest: exactDigest(capture) };
}

export function checkIntentPin(capture, pinned) {
  requireThat(object(capture) && typeof pinned === 'string' && exactDigest(capture) === pinned,
    'NATIVE_INTENT_MISMATCH', 'supply the exact preview and the digest retained independently in the user approval session');
}

function matchesPayload(row, ticket, ignored) {
  const { request } = row;
  if (!validTicket(ticket, request.destination) || ticket.title !== row.expected_title ||
      !same(ticket.fields, row.expected_fields) || ticket.format !== request.payload.format) return false;
  try {
    return !compareMergedTickets({ format: ticket.format, expected: request.payload.content, current: ticket.content,
      task_id: request.task_id, ignore_attrs: ignored }).changed;
  } catch { return false; }
}

function verifyReadback(row, ticket, ignored) {
  if (matchesPayload(row, ticket, ignored)) return;
  const { request } = row;
  let problems = [];
  if (validTicket(ticket, request.destination) && ticket.format === request.payload.format) {
    try { problems = ownedRenderProblems({ format: ticket.format, expected: request.payload.content, current: ticket.content,
      task_id: request.task_id, ignore_attrs: ignored }); }
    catch { problems = ['RENDER_DRIFT']; }
  }
  const message = {
    MARKER_FORMAT_DRIFT: 'the observed readable marker formatting differs from the approved formatting',
    RENDER_DRIFT: 'the observed task region differs from the preview generated by renderTask',
  };
  throw new Refusal('NATIVE_READBACK_MISMATCH', 'the read-back must match the destination, actual fields and complete approved content',
    problems.map(code => ({ code, path: 'content', message: message[code] })));
}

function matchingChild(row, inventory, mapping, ignored) {
  const { request } = row;
  requireThat(inventory?.complete === true && same(inventory.destination, request.destination) && Array.isArray(inventory.children),
    'NATIVE_INVENTORY_UNKNOWN', 'read all children in the approved destination and parent');
  const matches = inventory.children.filter((child) => {
    requireThat(validTicket(child, request.destination) && (child.idempotency_key === null || exactId(child.idempotency_key)),
      'NATIVE_INVENTORY_UNKNOWN', 'a child identity, create key or ticket observation is incomplete');
    let regions;
    try { regions = child.format === 'text' ? parseOwnedRegions(child.content) : parseOwnedRichRegions(child.content); }
    catch { throw new Refusal('NATIVE_INVENTORY_UNKNOWN', 'a child has ambiguous markers'); }
    return child.idempotency_key === request.idempotency_key || child.key === mapping?.key || child.title === row.expected_title ||
      regions.some((region) => region.task_id === request.task_id);
  });
  if (matches.length === 0 && !mapping) return null;
  requireThat(matches.length === 1 && matches[0].idempotency_key === request.idempotency_key &&
    (!mapping || matches[0].key === mapping.key) && matchesPayload(row, matches[0], ignored),
    'NATIVE_CHILD_CONFLICT', 'the existing child must be unique and match the approved identity, fields and full description');
  return matches[0];
}

/** Only a ready pre-write result carries a request. Only post-write can return a mapping. */
export function nativeOperation({ stage, pin, input, context, block, taskId, mappings, siblingTicketKeys = [], renderRegion }) {
  requireThat(object(input), 'NATIVE_EVIDENCE_REQUIRED', 'supply the retained capture and connector evidence');
  const { capture, capabilities, ticket, ack } = input;
  checkIntentPin(capture, pin);
  requireThat(same(context, capture.context) && context.path === block.approval.artifact.metadata.repository_relative_path &&
    context.project_slug === block.plan.project_slug && context.scope === block.plan.scope &&
    capture.ops_digest === exactDigest(block.plan.ops) && same(block.ignore_attrs ?? [], capture.ignore_attrs),
    'NATIVE_INTENT_MISMATCH', 'the owner, scope, run, operation list or rendering policy changed');
  const row = capture.operations.find((item) => item.request.task_id === taskId);
  requireThat(row && exactDigest(renderRegion(taskId, row.request.payload.format)) === row.region_digest,
    'NATIVE_INTENT_MISMATCH', 'the current task differs from the approved preview');
  const { request } = row;
  const create = request.op === 'create';
  if (stage === 'pre-write') {
    const guard = create ? 'idempotent_create' : 'conditional_update';
    const missing = ['issue_tracker_write', guard]
      .filter(key => capabilities?.[key] !== 'supported')
      .map(key => key + '=' + (capabilities?.[key] === 'unsupported' ? 'unsupported' : 'unknown'));
    requireThat(!missing.length, 'NATIVE_GUARD_UNKNOWN', 'Missing connector guarantees: ' + missing.join(', '));
  }
  requireThat(object(mappings) && (!Object.hasOwn(mappings, taskId) || exactId(mappings[taskId]?.key)),
    'NATIVE_TARGET_INVALID', 'check the existing local ticket mapping');
  const mapping = mappings[taskId];
  if (stage === 'post-write') verifyReadback(row, ticket, capture.ignore_attrs);
  const child = create ? matchingChild(row, input.inventory, mapping, capture.ignore_attrs) : null;
  if (!create) requireThat(!mapping || mapping.key === request.key, 'NATIVE_TARGET_INVALID', 'the local mapping points to a different ticket');
  const targetKey = create ? child?.key : request.key;
  requireThat(!targetKey || (!siblingTicketKeys.includes(targetKey) &&
    !Object.entries(mappings).some(([id, item]) => id !== taskId && item?.key === targetKey)),
    'NATIVE_TARGET_INVALID', 'another local task maps to this ticket');
  if (stage === 'pre-write') {
    if (child) return { status: 'readback-required', id: child.id, key: child.key };
    if (!create) {
      requireThat(validTicket(ticket, request.destination) && ticket.id === request.id && ticket.key === request.key &&
        ticket.revision === request.if_revision && row.baseline_digest === baseline(ticket, taskId, capture.ignore_attrs),
        'NATIVE_BASELINE_CHANGED', 'the latest ticket identity, revision, fields or content differs from the approved baseline');
    }
    return { status: 'ready', request };
  }
  requireThat(ack?.op === request.op && (ack.status === 'applied' || create && ack.status === 'existing') &&
    same(ack.destination, request.destination) && ack.id === ticket.id && ack.key === ticket.key && ack.revision === ticket.revision,
    'NATIVE_ACK_MISMATCH', 'confirm the provider acknowledgement against the independently read item and revision');
  if (create) {
    requireThat(ack.idempotency_key === request.idempotency_key && ticket.idempotency_key === request.idempotency_key &&
      child?.id === ticket.id && child.key === ticket.key && child.revision === ticket.revision,
      'NATIVE_ACK_MISMATCH', 'the acknowledged create key must identify exactly this child in the complete inventory');
  } else {
    requireThat(ticket.id === request.id && ticket.key === request.key && ack.previous_revision === request.if_revision &&
      ticket.revision !== request.if_revision, 'NATIVE_ACK_MISMATCH', 'the conditional update must advance the approved revision of this item');
  }
  return { status: 'verified', mapping: { key: ticket.key } };
}
