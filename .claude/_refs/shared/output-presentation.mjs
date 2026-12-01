// Pure presentation selector for reader-facing Markdown outputs.
// No file, network or tracker access: callers pass stored data and rendering capabilities in,
// and get back the ordered block list a renderer applies. Same input, same output.

import { isDeepStrictEqual } from 'node:util';

export const PRESENTATION_VERSION = 1;
export const OUTPUT_KINDS = Object.freeze(['task', 'delivery', 'requirement', 'user-guide', 'technical-doc', 'plan', 'spec']);
export const CAPABILITIES = Object.freeze(['callouts', 'collapsible', 'diagrams']);
export const CALLOUT_ORDER = Object.freeze(['CAUTION', 'WARNING', 'IMPORTANT', 'NOTE', 'TIP']);
export const DEFAULT_THRESHOLDS = Object.freeze({
  compact_points: 2,
  lanes_points: 8,
  lanes_work_items: 8,
  footer_collapse_items: 6,
  screens_open: 3,
  requirement_unknowns: 3,
  toc_headings: 8,
  ac_matrix_tasks: 3,
  spec_ac_table: 3,
  spec_split_lines: 120,
});

const TECHNICAL_AUDIENCES = new Set(['developer', 'maintainer', 'api-consumer']);
const NONE_VALUES = new Set(['không có', 'none']);
const YES_VALUES = new Set(['yes', 'có', 'co', 'true', 'blocking', 'chặn', 'chan']);
const WAITING_VALUES = new Set(['waiting', 'no owner']);

// Catalog order is render order. Document-level callouts are listed in CALLOUT_ORDER;
// slot- and step-scoped callouts render where their slot is, not in the alert stack.
const B = (id, opts = {}) => Object.freeze({ id, capability: null, callout: null, placement: 'slot', ...opts });
const CATALOG = Object.freeze({
  task: [
    B('compact', { placement: 'layout' }),
    B('lanes', { placement: 'layout' }),
    B('blocking-question', { capability: 'callouts', callout: 'CAUTION', placement: 'document' }),
    B('risk-alert', { capability: 'callouts', callout: 'CAUTION', placement: 'document' }),
    B('waiting-alert', { capability: 'callouts', callout: 'WARNING', placement: 'document' }),
    B('confidence-note', { capability: 'callouts', callout: 'NOTE', placement: 'document' }),
    B('state-diagram', { capability: 'diagrams' }),
    B('dependency-graph', { capability: 'diagrams' }),
    B('open-question'),
    B('collapse-reference', { capability: 'collapsible' }),
    B('empty-summary'),
  ],
  delivery: [
    B('result-callout', { capability: 'callouts', placement: 'result' }),
    B('remaining-differences', { capability: 'callouts', callout: 'WARNING', placement: 'document' }),
    B('screens-table'),
    B('manual-first'),
    B('collapse-ac', { capability: 'collapsible' }),
    B('collapse-sources', { capability: 'collapsible' }),
  ],
  requirement: [
    B('compact', { capability: 'collapsible', placement: 'layout' }),
    B('source-changed', { capability: 'callouts', callout: 'CAUTION', placement: 'document' }),
    B('read-only-view', { capability: 'callouts', callout: 'NOTE', placement: 'document' }),
    B('not-ready', { capability: 'callouts', callout: 'NOTE', placement: 'document' }),
    B('questions-first'),
    B('trace-diagram', { capability: 'diagrams' }),
    B('proposals'),
    B('empty-summary'),
  ],
  'user-guide': [
    B('harvest-incomplete', { capability: 'callouts', callout: 'WARNING', placement: 'document' }),
    B('role-table'),
    B('numbered-steps'),
    B('irreversible-step', { capability: 'callouts', callout: 'CAUTION', placement: 'step' }),
    B('inline-image'),
    B('error-table'),
    B('coverage-compact', { capability: 'collapsible' }),
    B('coverage-gap', { capability: 'callouts', callout: 'NOTE' }),
    B('missing-images'),
  ],
  'technical-doc': [
    B('decision-first'),
    B('toc'),
    B('endpoint-table'),
    B('flow-diagram', { capability: 'diagrams' }),
    B('examples'),
    B('error-table'),
    B('inference-label'),
    B('component-table'),
    B('not-verified', { capability: 'callouts', callout: 'NOTE' }),
  ],
  plan: [
    B('separate-approval', { capability: 'callouts', callout: 'IMPORTANT', placement: 'document' }),
    B('task-diagram', { capability: 'diagrams' }),
    B('parallel-mark'),
    B('ac-matrix'),
    B('ac-inline'),
    B('collapse-context', { capability: 'collapsible' }),
  ],
  spec: [
    B('summary-first'),
    B('gate-blocked', { capability: 'callouts', callout: 'CAUTION', placement: 'document' }),
    B('low-confidence-assumptions', { capability: 'callouts', callout: 'WARNING', placement: 'document' }),
    B('architecture-required', { capability: 'callouts', callout: 'IMPORTANT', placement: 'document' }),
    B('revision-note', { capability: 'callouts', callout: 'NOTE', placement: 'document' }),
    B('manual-criteria', { capability: 'callouts', callout: 'NOTE', placement: 'document' }),
    B('split-suggestion', { capability: 'callouts', callout: 'NOTE', placement: 'document' }),
    B('ac-table'),
    B('collapse-context', { capability: 'collapsible' }),
  ],
});

export const BLOCK_IDS = Object.freeze(Object.fromEntries(Object.entries(CATALOG).map(([kind, blocks]) => [kind, Object.freeze(blocks.map(({ id }) => id))])));

function fail(message) {
  throw new TypeError(message);
}

function object(value, path) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(`${path} must be an object`);
  return value;
}

function count(value, path) {
  if (value === undefined) return 0;
  if (!Number.isInteger(value) || value < 0) fail(`${path} must be a non-negative integer`);
  return value;
}

function list(value, path) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) fail(`${path} must be an array`);
  return value;
}

function bool(value, path) {
  if (value === undefined) return false;
  if (typeof value !== 'boolean') fail(`${path} must be a boolean`);
  return value;
}

function normalizeRendering(rendering = {}) {
  object(rendering, 'rendering');
  return Object.fromEntries(CAPABILITIES.map((key) => [key, bool(rendering[key], `rendering.${key}`)]));
}

function normalizeThresholds(thresholds = {}) {
  object(thresholds, 'thresholds');
  for (const key of Object.keys(thresholds)) if (!Object.hasOwn(DEFAULT_THRESHOLDS, key)) fail(`thresholds.${key} is not a known threshold`);
  const merged = { ...DEFAULT_THRESHOLDS, ...thresholds };
  for (const [key, value] of Object.entries(merged)) if (!Number.isInteger(value) || value < 1) fail(`thresholds.${key} must be a positive integer`);
  return merged;
}

// ---------- Task signals from stored markdown sections ----------

export function taskTableCells(line) {
  return line.trim().replace(/^\|/u, '').replace(/\|$/u, '').split(/(?<!\\)\|/u).map((cell) => cell.trim().replaceAll('\\|', '|'));
}

export function taskTableRows(markdown) {
  const lines = String(markdown ?? '').replace(/\r\n?/gu, '\n').split('\n').filter((line) => line.trimStart().startsWith('|'));
  return lines.filter((line) => !/^\s*\|?\s*:?-{3,}/u.test(line)).slice(1).map(taskTableCells);
}

function normalizedWord(value) {
  return String(value ?? '').replace(/[*_`]/gu, '').trim().toLowerCase();
}

function isNone(content) {
  return NONE_VALUES.has(normalizedWord(content));
}

/** Compare whole identities in the dependency's ticket cell, including linked ticket labels. */
export function downstreamTasks(task, siblings = [], ticketKey = null) {
  const id = task.meta?.task_id;
  const refs = new Set([id, ticketKey].filter(Boolean));
  return list(siblings, 'siblings').filter((other) => {
    if (other === task || (id && other?.meta?.task_id === id)) return false;
    const dependency = list(other?.sections, 'sibling.sections').find((section) => section?.key === 'dependencies');
    return taskTableRows(dependency?.content).some(([item, , , ticket = '']) => {
      const visible = ticket.replace(/\[([^\]\n]+)\]\([^)\n]*\)/gu, '$1');
      const tokens = visible.match(/[\p{L}\p{N}_./-]+/gu) ?? [];
      return refs.has(item?.replace(/^`|`$/gu, '')) || tokens.some((token) => refs.has(token));
    });
  });
}

export function sourcedStates(task) {
  return list(task.states, 'task.states').filter((state) =>
    typeof state?.id === 'string' && state.id.trim()
    && Array.isArray(state.source_refs) && state.source_refs.some((ref) => typeof ref === 'string' && ref.trim())
    && Array.isArray(state.transitions) && state.transitions.length
    && state.transitions.every((row) => typeof row?.from === 'string' && row.from.trim() && typeof row.to === 'string' && row.to.trim()));
}

/**
 * Derive selector signals from one task of the task-breakdown data block.
 * Column positions follow _refs/product/task-format.md: dependencies (item, type,
 * status, ticket, can start), confirmations (question, who, interim assumption, blocking).
 * `siblings` are the other tasks of the same document; `ticket_key` is this task's ticket.
 */
export function deriveTaskSignals(task, { siblings = [], ticket_key: ticketKey = null } = {}) {
  object(task, 'task');
  const sections = Object.fromEntries(list(task.sections, 'task.sections').map((section) => [section?.key, section?.content ?? '']));
  const content = (key) => (isNone(sections[key]) ? '' : sections[key] ?? '');
  const dependencies = taskTableRows(content('dependencies'));
  const waiting = dependencies.filter((row) => WAITING_VALUES.has(normalizedWord(row[2])));
  const confirmations = taskTableRows(content('confirmations'));
  const blocking = confirmations.filter((row) => YES_VALUES.has(normalizedWord(row[3])));
  const downstream = downstreamTasks(task, siblings, ticketKey).length;
  const states = sourcedStates(task);
  return {
    dependency_count: dependencies.length,
    waiting_dependencies: waiting.length,
    waiting_tickets: new Set(waiting.map((row) => row[3]).filter((ticket) => ticket && ticket !== '—' && ticket !== '-')).size,
    downstream,
    blocking_confirmations: blocking.length,
    open_confirmations: confirmations.length - blocking.length,
    work_item_count: content('work_items').split('\n').filter((line) => /^\s*[-*] /u.test(line)).length,
    states: states.map(({ id }) => id),
    empty_sections: Object.entries(sections).filter(([, value]) => isNone(value)).map(([key]) => key),
    footer_items: ['estimate', 'sources', 'traceability'].filter((key) => content(key)).length
      + (task.meta?.suggested_assignee ? 1 : 0) + (task.meta?.confidence ? 1 : 0) + (Object.values(sections).some(isNone) ? 1 : 0),
  };
}

/** Selector input for a stored task: structured meta plus signals derived from its sections. */
export function taskPresentationData(task, options) {
  object(task, 'task');
  return {
    size_points: task.meta?.size_points,
    confidence: task.meta?.confidence ?? null,
    waiting_on: task.waiting_on ?? null,
    breakdown: task.breakdown ?? {},
    signals: deriveTaskSignals(task, options),
  };
}

// ---------- Rules per output kind ----------

function taskRules(data, th) {
  object(data, 'data');
  const s = object(data.signals, 'data.signals');
  const size = count(data.size_points, 'data.size_points');
  const confirmations = count(s.blocking_confirmations, 'signals.blocking_confirmations') + count(s.open_confirmations, 'signals.open_confirmations');
  const compact = size <= th.compact_points && count(s.dependency_count, 'signals.dependency_count') === 0 && confirmations === 0;
  const lanes = !compact && (size >= th.lanes_points || count(s.work_item_count, 'signals.work_item_count') > th.lanes_work_items);
  const risk = count(data.breakdown?.regression_risk, 'data.breakdown.regression_risk');
  const level = data.confidence?.level;
  const empty = list(s.empty_sections, 'signals.empty_sections');
  return [
    compact && ['compact', `size_points = ${size}, no dependencies, no confirmations`],
    lanes && ['lanes', size >= th.lanes_points ? `size_points = ${size}` : `work_items = ${s.work_item_count}`],
    s.blocking_confirmations > 0 && ['blocking-question', `${s.blocking_confirmations} blocking confirmation(s)`],
    risk >= 2 && ['risk-alert', `regression_risk = ${risk}`],
    (data.waiting_on || s.waiting_dependencies > 0) && ['waiting-alert', data.waiting_on ? `waiting_on = ${data.waiting_on}` : `${s.waiting_dependencies} waiting dependencies`],
    (level === 'stale' || level === 'none') && ['confidence-note', `confidence.level = ${level}`],
    list(s.states, 'signals.states').length > 0 && ['state-diagram', `states: ${s.states.join(', ')}`],
    (count(s.waiting_tickets, 'signals.waiting_tickets') >= 2 || count(s.downstream, 'signals.downstream') > 0) && ['dependency-graph', `${s.waiting_tickets} waiting tickets, ${s.downstream} downstream`],
    s.open_confirmations > 0 && s.blocking_confirmations === 0 && ['open-question', `${s.open_confirmations} non-blocking confirmation(s)`],
    (lanes || count(s.footer_items, 'signals.footer_items') > th.footer_collapse_items) && ['collapse-reference', lanes ? 'lanes layout' : `${s.footer_items} reference items`],
    ['empty-summary', empty.length ? `empty: ${empty.join(', ')}` : 'always'],
  ];
}

function deliveryRules(data, th) {
  object(data, 'data');
  if (!['PASS', 'MANUAL'].includes(data.implementation_status)) fail('delivery comments exist only for PASS or MANUAL; report FAIL or blocked results in chat');
  const criteria = list(data.criteria, 'data.criteria');
  const notApplicable = count(data.not_applicable_count, 'data.not_applicable_count');
  if (!Array.isArray(data.criteria) || (!criteria.length && !notApplicable)) fail('data.criteria must list the accepted criteria');
  for (const criterion of criteria) {
    if (typeof criterion?.id !== 'string' || !criterion.id.trim() || !['PASS', 'MANUAL'].includes(criterion.result)) {
      fail('each delivery criterion needs an id and PASS or MANUAL result');
    }
    bool(criterion.automated, 'criterion.automated');
  }
  const manual = criteria.filter((c) => c?.result === 'MANUAL');
  const visual = count(data.visual_evidence, 'data.visual_evidence');
  const differences = count(data.remaining_differences, 'data.remaining_differences');
  return [
    ['result-callout', `implementation_status = ${data.implementation_status} → ${data.implementation_status === 'PASS' ? 'TIP' : 'IMPORTANT'}`],
    differences > 0 && ['remaining-differences', `${differences} remaining difference(s)`],
    visual > 0 && ['screens-table', `${visual} screen(s)${visual > th.screens_open ? ', collapsed' : ''}`],
    manual.length > 0 && ['manual-first', `MANUAL: ${manual.map((c) => c.id).join(', ')}`],
    criteria.length > 0 && criteria.every((c) => c?.result === 'PASS' && c?.automated === true) && ['collapse-ac', `${criteria.length} automated PASS`],
    ['collapse-sources', 'always'],
  ];
}

function requirementRules(data, th) {
  object(data, 'data');
  const questions = count(data.open_questions, 'data.open_questions');
  const unknown = list(data.unknown_fields, 'data.unknown_fields');
  const downstream = count(data.downstream_artifacts, 'data.downstream_artifacts');
  const proposed = count(data.proposed_criteria, 'data.proposed_criteria');
  return [
    data.status === 'done' && questions === 0 && ['compact', 'status = done, no open questions'],
    bool(data.requires_spec_review, 'data.requires_spec_review') && ['source-changed', 'requires_spec_review = true'],
    bool(data.snapshot, 'data.snapshot') && ['read-only-view', 'record references a ticket snapshot'],
    (!data.owner || unknown.length >= th.requirement_unknowns) && ['not-ready', !data.owner ? 'no owner' : `${unknown.length} unknown fields`],
    data.status === 'draft' && questions > 0 && ['questions-first', `${questions} open question(s)`],
    downstream > 0 && ['trace-diagram', `${downstream} downstream artifact(s)`],
    proposed > 0 && ['proposals', `${proposed} proposed criteria`],
    ['empty-summary', unknown.length ? `unknown: ${unknown.join(', ')}` : 'always'],
  ];
}

function userGuideRules(data) {
  object(data, 'data');
  const steps = count(data.steps, 'data.steps');
  const coverage = data.coverage_status;
  if (!['selected', 'gap', 'conflict'].includes(coverage)) fail('data.coverage_status must be selected, gap or conflict');
  return [
    bool(data.harvest_incomplete, 'data.harvest_incomplete') && ['harvest-incomplete', 'Mode 3 harvest lacks facts for the scope'],
    steps >= 2 && ['numbered-steps', `${steps} steps`],
    count(data.irreversible_steps, 'data.irreversible_steps') > 0 && ['irreversible-step', `${data.irreversible_steps} irreversible step(s)`],
    count(data.verified_images, 'data.verified_images') > 0 && ['inline-image', `${data.verified_images} verified real-ui capture(s)`],
    data.scope === 'role' && ['role-table', 'scope = role'],
    count(data.error_messages, 'data.error_messages') > 0 && ['error-table', `${data.error_messages} user-visible error(s)`],
    coverage === 'selected' && ['coverage-compact', 'coverage.status = selected'],
    coverage !== 'selected' && ['coverage-gap', `coverage.status = ${coverage}`],
    count(data.missing_images, 'data.missing_images') > 0 && ['missing-images', `${data.missing_images} missing, stale or blocked image(s)`],
  ];
}

function technicalDocRules(data, th) {
  object(data, 'data');
  const type = data.doc_type;
  const unverified = list(data.unverified_required, 'data.unverified_required');
  return [
    type === 'architecture-note' && ['decision-first', 'architecture note'],
    count(data.h2_count, 'data.h2_count') > th.toc_headings && ['toc', `${data.h2_count} level-2 headings`],
    type === 'api-reference' && count(data.endpoints, 'data.endpoints') >= 2 && ['endpoint-table', `${data.endpoints} endpoints`],
    ['architecture-note', 'integration-guide'].includes(type) && count(data.components_in_flow, 'data.components_in_flow') >= 3 && ['flow-diagram', `${data.components_in_flow} components in the flow`],
    bool(data.has_examples, 'data.has_examples') && ['examples', 'schema or sample payload in code'],
    count(data.error_codes, 'data.error_codes') > 0 && ['error-table', `${data.error_codes} error code(s)`],
    count(data.inferences, 'data.inferences') > 0 && ['inference-label', `${data.inferences} inference(s)`],
    TECHNICAL_AUDIENCES.has(data.audience) && bool(data.framework_evidence, 'data.framework_evidence') && ['component-table', 'framework evidence'],
    unverified.length > 0 && ['not-verified', `no evidence: ${unverified.join(', ')}`],
  ];
}

function planRules(data, th) {
  object(data, 'data');
  const tasks = count(data.task_count, 'data.task_count');
  const approvals = list(data.approval_required, 'data.approval_required');
  return [
    approvals.length > 0 && ['separate-approval', `approval_required: ${approvals.join(', ')}`],
    (count(data.phase_count, 'data.phase_count') >= 2 || bool(data.cross_phase_dependencies, 'data.cross_phase_dependencies')) && ['task-diagram', `${data.phase_count} phases`],
    bool(data.parallel_allowed, 'data.parallel_allowed') && ['parallel-mark', 'parallel_candidates.allowed = true'],
    tasks > th.ac_matrix_tasks && ['ac-matrix', `task_count = ${tasks}`],
    tasks <= th.ac_matrix_tasks && ['ac-inline', `task_count = ${tasks}`],
    ['collapse-context', 'always'],
  ];
}

// Spec drafts keep every template section (02-spec self-review); blocks only add a summary,
// alerts from spec_context, an AC table and the collapsed spec_context at the end.
function specRules(data, th) {
  object(data, 'data');
  const gate = data.architecture_gate_status;
  if (!['required', 'not-applicable', 'blocked'].includes(gate)) fail('data.architecture_gate_status must be required, not-applicable or blocked');
  const criteria = count(data.acceptance_criteria_count, 'data.acceptance_criteria_count');
  const manual = count(data.manual_criteria_count, 'data.manual_criteria_count');
  const low = count(data.low_confidence_assumptions, 'data.low_confidence_assumptions');
  const lines = count(data.body_lines, 'data.body_lines');
  return [
    ['summary-first', 'always'],
    gate === 'blocked' && ['gate-blocked', 'architecture_gate.status = blocked'],
    low > 0 && ['low-confidence-assumptions', `${low} low-confidence assumption(s)`],
    gate === 'required' && ['architecture-required', 'architecture_gate.status = required'],
    data.supersedes && ['revision-note', `supersedes ${data.supersedes}`],
    manual > 0 && ['manual-criteria', `${manual} manual criteria`],
    lines > th.spec_split_lines && ['split-suggestion', `${lines} body lines`],
    criteria > th.spec_ac_table && ['ac-table', `${criteria} acceptance criteria`],
    ['collapse-context', 'always'],
  ];
}

const RULES = Object.freeze({
  task: taskRules,
  delivery: deliveryRules,
  requirement: requirementRules,
  'user-guide': userGuideRules,
  'technical-doc': technicalDocRules,
  plan: planRules,
  spec: specRules,
});

/**
 * Select presentation blocks for one output.
 * Returns { version, kind, layout, blocks, callouts, fallbacks }:
 * - blocks: [{ id, reason, placement, callout }] in render order;
 * - callouts: document-level callout groups in CALLOUT_ORDER (merge blocks of one severity);
 * - fallbacks: blocks whose capability is off and must use their plain-Markdown form.
 */
export function selectPresentation({ kind, data, rendering, thresholds } = {}) {
  if (!OUTPUT_KINDS.includes(kind)) fail(`kind must be one of ${OUTPUT_KINDS.join(', ')}`);
  const caps = normalizeRendering(rendering);
  const th = normalizeThresholds(thresholds);
  const chosen = new Map(RULES[kind](data, th).filter(Boolean));
  const blocks = CATALOG[kind].filter(({ id }) => chosen.has(id)).map(({ id, callout, placement }) => {
    const resolved = id === 'result-callout' ? (data.implementation_status === 'PASS' ? 'TIP' : 'IMPORTANT') : callout;
    return { id, reason: chosen.get(id), placement, callout: resolved };
  });
  const callouts = CALLOUT_ORDER.map((severity) => ({
    severity,
    blocks: blocks.filter((block) => block.placement === 'document' && block.callout === severity).map(({ id }) => id),
  })).filter((group) => group.blocks.length > 0);
  const fallbacks = CATALOG[kind]
    .filter(({ id, capability }) => chosen.has(id) && capability && !caps[capability])
    .map(({ id, capability }) => ({ id, capability }));
  const ids = new Set(blocks.map(({ id }) => id));
  const layout = ids.has('compact') ? 'compact' : ids.has('lanes') ? 'lanes' : 'standard';
  return { version: PRESENTATION_VERSION, kind, layout, blocks, callouts, fallbacks };
}

/** Compare a stored presentation with a fresh selection; drift means data or config changed. */
export function presentationDrift(stored, input) {
  const current = selectPresentation(input);
  const same = isDeepStrictEqual(stored, current);
  return { current: same, expected: current, code: same ? null : 'PRESENTATION_STALE' };
}
