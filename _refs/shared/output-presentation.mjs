// Pure presentation selector for reader-facing Markdown outputs.
// No file, network or tracker access: callers pass stored data and rendering capabilities in,
// and get back the ordered block list a renderer applies. Same input, same output.

import { isDeepStrictEqual } from 'node:util';
import { markdownInlineLinks } from './documentation-layout.mjs';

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

function labels(value, path) {
  const items = list(value, path);
  if (!items.every(item => typeof item === 'string' && item.trim())) fail(`${path} must contain nonempty strings`);
  return items;
}

function optionalText(value, path) {
  if (value == null) return '';
  if (typeof value !== 'string') fail(`${path} must be a string`);
  return value.trim();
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
  const cells = line.trim().split(/(?<!\\)\|/u);
  if (cells.length > 1 && cells.at(-1) === '') cells.pop();
  if (cells.length > 1 && cells[0] === '') cells.shift();
  return cells.map((cell) => cell.trim().replaceAll('\\|', '|'));
}

const tablePipe = /(?<!\\)\|/u;
const tableBoundary = /^(?:\s*$| {4}| {0,3}\t| {0,3}(?:#{1,6}(?:\s|$)|>|(?:[*+-]|\d{1,9}[.)])\s|`{3,}|~{3,}))/u;
const fenceLine = /^ {0,3}(`{3,}|~{3,})(.*)$/u;
const listItem = /^([ \t]*(?:[+*-]|(\d{1,9})[.)])[ \t]+)(?:\[([ xX])\](?:[ \t]+|$))?(.*)$/u;

// Selection and Jira share the same list items, table boundaries and fenced examples.
export function taskMarkdownBlocks(lines) {
  const tables = new Map(), items = new Map(), fences = new Map();
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const marker = fenceLine.exec(line);
    if (marker) {
      let close = i + 1;
      for (; close < lines.length; close++) {
        const candidate = fenceLine.exec(lines[close]);
        if (candidate?.[1].startsWith(marker[1]) && !candidate[2].trim()) break;
      }
      fences.set(i, { language: marker[2].trim().split(/\s+/u)[0], close });
      i = close;
      continue;
    }
    const item = listItem.exec(line);
    if (item) {
      const [, prefix, order, checkbox, content] = item;
      items.set(i, { prefix, order: order === undefined ? null : Number(order),
        state: checkbox === undefined ? null : checkbox === ' ' ? 'TODO' : 'DONE', content });
      continue;
    }
    const delimiter = lines[i + 1];
    if (!delimiter || tableBoundary.test(line) || !/^[ :|\t-]+$/u.test(delimiter) || /^(?: {4}| {0,3}\t)/u.test(delimiter)) continue;
    if (!tablePipe.test(line) && !tablePipe.test(delimiter)) continue;
    const header = taskTableCells(line);
    const columns = taskTableCells(delimiter);
    if (columns.length !== header.length || !columns.every(cell => /^:?-+:?$/u.test(cell))) continue;
    const rows = [];
    let end = i + 2;
    while (end < lines.length && !tableBoundary.test(lines[end]) && (header.length === 1 || tablePipe.test(lines[end]))) {
      const cells = taskTableCells(lines[end]);
      rows.push(header.map((_, index) => cells[index] ?? ''));
      end++;
    }
    tables.set(i, { header, rows, end });
    i = end - 1;
  }
  return { tables, items, fences };
}

export function taskTableRows(markdown) {
  const lines = String(markdown ?? '').replace(/\r\n?/gu, '\n').split('\n');
  return [...taskMarkdownBlocks(lines).tables.values()].flatMap(({ rows }) => rows);
}

function normalizedWord(value) {
  return String(value ?? '').replace(/[*_`]/gu, '').trim().toLowerCase();
}

/** A confirmation flag may link its visible label to the source of the decision. */
export function isBlockingConfirmation(value) {
  const cell = normalizedWord(value);
  const [link] = markdownInlineLinks(cell);
  const label = link?.start === 0 && link.end === cell.length && link.validTitle ? link.label.trim() : cell;
  return YES_VALUES.has(label);
}

function isNone(content) {
  return NONE_VALUES.has(normalizedWord(content));
}

function storedSections(task, field) {
  object(task, field);
  object(task.meta, field + '.meta');
  if (!Array.isArray(task.sections) || !task.sections.every(section =>
    typeof section?.key === 'string' && section.key.trim() && typeof section.content === 'string')) {
    fail(field + '.sections must contain keyed Markdown sections');
  }
  return task.sections;
}

/** Compare whole identities in the dependency's ticket cell, including linked ticket labels. */
export function downstreamTasks(task, siblings = [], ticketKey = null) {
  const id = task.meta?.task_id;
  const refs = new Set([id, ticketKey].filter(Boolean));
  return list(siblings, 'siblings').filter((other) => {
    if (other === task) return false;
    const sections = storedSections(other, 'sibling');
    if (id && other.meta.task_id === id) return false;
    const dependency = sections.find(section => section.key === 'dependencies');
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
  const sections = Object.fromEntries(storedSections(task, 'task').map(section => [section.key, section.content]));
  const content = (key) => (isNone(sections[key]) ? '' : sections[key] ?? '');
  const dependencies = taskTableRows(content('dependencies'));
  const waiting = dependencies.filter((row) => WAITING_VALUES.has(normalizedWord(row[2])));
  const confirmations = taskTableRows(content('confirmations'));
  const blocking = confirmations.filter((row) => isBlockingConfirmation(row[3]));
  const downstream = downstreamTasks(task, siblings, ticketKey).length;
  const states = sourcedStates(task);
  return {
    dependency_count: dependencies.length,
    waiting_dependencies: waiting.length,
    waiting_tickets: new Set(waiting.map((row) => row[3]).filter((ticket) => ticket && ticket !== '—' && ticket !== '-')).size,
    downstream,
    blocking_confirmations: blocking.length,
    open_confirmations: confirmations.length - blocking.length,
    work_item_count: taskMarkdownBlocks(content('work_items').split(/\r?\n/u)).items.size,
    states: states.map(({ id }) => id),
    empty_sections: Object.entries(sections).filter(([, value]) => isNone(value)).map(([key]) => key),
    footer_items: ['estimate', 'sources', 'traceability'].filter((key) => content(key)).length
      + (task.meta?.suggested_assignee ? 1 : 0) + (task.meta?.confidence ? 1 : 0) + (Object.values(sections).some(isNone) ? 1 : 0),
  };
}

export function isStartBlockingDependency(row) {
  if (!WAITING_VALUES.has(normalizedWord(row[2]))) return false;
  const answer = normalizedWord(row[4]);
  return NONE_VALUES.has(answer) || /^(?:no|nothing|blocked|(?:no work|nothing) can start|cannot start|can['’]t start|(?:chưa|không) thể bắt đầu)(?:$|[.!]| until\b| trước\b| cho đến\b)/u.test(answer);
}

// A missing answer about parallel work has a different meaning from an explicit "none".
export function taskStartImpact(task) {
  const dependencies = task.sections?.find(section => section?.key === 'dependencies');
  const waiting = taskTableRows(dependencies?.content).filter(row => WAITING_VALUES.has(normalizedWord(row[2])));
  if (!waiting.length) return task.waiting_on ? 'unknown' : 'ready';
  const answers = waiting.map(row => normalizedWord(row[4]));
  if (waiting.some(isStartBlockingDependency)) return 'blocked';
  const unknown = new Set(['', '—', '-', '?', 'unknown', 'tbd', 'tbc', 'n/a', 'chưa rõ']);
  return answers.some(answer => !unknown.has(answer) && !/^(?:waiting\b|đang chờ)/u.test(answer)) ? 'partial' : 'unknown';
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
    start_impact: taskStartImpact(task),
  };
}

// ---------- Rules per output kind ----------

function taskRules(data, th, rendering) {
  const workFirst = rendering?.task_layout === 'work-first';
  object(data, 'data');
  const s = object(data.signals, 'data.signals');
  const size = count(data.size_points, 'data.size_points');
  const blocking = count(s.blocking_confirmations, 'signals.blocking_confirmations');
  const open = count(s.open_confirmations, 'signals.open_confirmations');
  const dependencies = count(s.dependency_count, 'signals.dependency_count');
  const waiting = count(s.waiting_dependencies, 'signals.waiting_dependencies');
  const tickets = count(s.waiting_tickets, 'signals.waiting_tickets');
  const downstream = count(s.downstream, 'signals.downstream');
  const workItems = count(s.work_item_count, 'signals.work_item_count');
  const footer = count(s.footer_items, 'signals.footer_items');
  const states = labels(s.states, 'signals.states');
  const empty = labels(s.empty_sections, 'signals.empty_sections');
  const breakdown = data.breakdown === undefined ? {} : object(data.breakdown, 'data.breakdown');
  const risk = count(breakdown.regression_risk, 'data.breakdown.regression_risk');
  const confidence = data.confidence == null ? {} : object(data.confidence, 'data.confidence');
  const level = optionalText(confidence.level, 'data.confidence.level');
  const waitingOn = optionalText(data.waiting_on, 'data.waiting_on');
  const compact = size <= th.compact_points && dependencies === 0 && blocking + open === 0;
  const lanes = !compact && (size >= th.lanes_points || workItems > th.lanes_work_items);
  return [
    !workFirst && compact && ['compact', `size_points = ${size}, no dependencies, no confirmations`],
    !workFirst && lanes && ['lanes', size >= th.lanes_points ? `size_points = ${size}` : `work_items = ${workItems}`],
    blocking > 0 && ['blocking-question', `${blocking} blocking confirmation(s)`],
    !workFirst && risk >= 2 && ['risk-alert', `regression_risk = ${risk}`],
    (workFirst ? data.start_impact === 'blocked' : waitingOn || waiting > 0) && ['waiting-alert', waitingOn ? `waiting_on = ${waitingOn}` : `${waiting} waiting dependencies`],
    !workFirst && (level === 'stale' || level === 'none') && ['confidence-note', `confidence.level = ${level}`],
    states.length > 0 && ['state-diagram', `states: ${states.join(', ')}`],
    (tickets >= 2 || downstream > 0) && ['dependency-graph', `${tickets} waiting tickets, ${downstream} downstream`],
    open > 0 && blocking === 0 && ['open-question', `${open} non-blocking confirmation(s)`],
    (workFirst || lanes || footer > th.footer_collapse_items) && ['collapse-reference', workFirst ? 'work-first reference' : lanes ? 'lanes layout' : `${footer} reference items`],
    !workFirst && ['empty-summary', empty.length ? `empty: ${empty.join(', ')}` : 'always'],
  ];
}

function deliveryRules(data, th) {
  object(data, 'data');
  if (!['PASS', 'MANUAL'].includes(data.implementation_status)) fail('delivery comments exist only for PASS or MANUAL; report FAIL or blocked results in chat');
  const criteria = list(data.criteria, 'data.criteria');
  const notApplicable = count(data.not_applicable_count, 'data.not_applicable_count');
  if (!Array.isArray(data.criteria) || (!criteria.length && !notApplicable)) fail('data.criteria must list the accepted criteria');
  const ids = new Set();
  for (const criterion of criteria) {
    if (typeof criterion?.id !== 'string' || !criterion.id.trim() || !['PASS', 'MANUAL'].includes(criterion.result)) {
      fail('each delivery criterion needs an id and PASS or MANUAL result');
    }
    if (ids.has(criterion.id)) fail('delivery criterion ids must be unique');
    ids.add(criterion.id);
    const automated = bool(criterion.automated, 'criterion.automated');
    if (criterion.result === 'MANUAL' && automated) fail('a manual criterion cannot be automated');
  }
  const manual = criteria.filter((c) => c.result === 'MANUAL');
  if ((data.implementation_status === 'MANUAL') !== (manual.length > 0)) fail('delivery status must match the applicable criteria');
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
  const unknown = labels(data.unknown_fields, 'data.unknown_fields');
  const status = optionalText(data.status, 'data.status');
  const owner = optionalText(data.owner, 'data.owner');
  const downstream = count(data.downstream_artifacts, 'data.downstream_artifacts');
  const proposed = count(data.proposed_criteria, 'data.proposed_criteria');
  return [
    status === 'done' && questions === 0 && ['compact', 'status = done, no open questions'],
    bool(data.requires_spec_review, 'data.requires_spec_review') && ['source-changed', 'requires_spec_review = true'],
    bool(data.snapshot, 'data.snapshot') && ['read-only-view', 'record references a ticket snapshot'],
    (!owner || unknown.length >= th.requirement_unknowns) && ['not-ready', !owner ? 'no owner' : `${unknown.length} unknown fields`],
    status === 'draft' && questions > 0 && ['questions-first', `${questions} open question(s)`],
    downstream > 0 && ['trace-diagram', `${downstream} downstream artifact(s)`],
    proposed > 0 && ['proposals', `${proposed} proposed criteria`],
    ['empty-summary', unknown.length ? `unknown: ${unknown.join(', ')}` : 'always'],
  ];
}

function userGuideRules(data) {
  object(data, 'data');
  const steps = count(data.steps, 'data.steps');
  const coverage = data.coverage_status;
  const scope = optionalText(data.scope, 'data.scope');
  if (!['selected', 'gap', 'conflict'].includes(coverage)) fail('data.coverage_status must be selected, gap or conflict');
  return [
    bool(data.harvest_incomplete, 'data.harvest_incomplete') && ['harvest-incomplete', 'Mode 3 harvest lacks facts for the scope'],
    steps >= 2 && ['numbered-steps', `${steps} steps`],
    count(data.irreversible_steps, 'data.irreversible_steps') > 0 && ['irreversible-step', `${data.irreversible_steps} irreversible step(s)`],
    count(data.verified_images, 'data.verified_images') > 0 && ['inline-image', `${data.verified_images} verified real-ui capture(s)`],
    scope === 'role' && ['role-table', 'scope = role'],
    count(data.error_messages, 'data.error_messages') > 0 && ['error-table', `${data.error_messages} user-visible error(s)`],
    coverage === 'selected' && ['coverage-compact', 'coverage.status = selected'],
    coverage !== 'selected' && ['coverage-gap', `coverage.status = ${coverage}`],
    count(data.missing_images, 'data.missing_images') > 0 && ['missing-images', `${data.missing_images} missing, stale or blocked image(s)`],
  ];
}

function technicalDocRules(data, th) {
  object(data, 'data');
  const type = optionalText(data.doc_type, 'data.doc_type');
  const audience = optionalText(data.audience, 'data.audience');
  const endpoints = count(data.endpoints, 'data.endpoints');
  const components = count(data.components_in_flow, 'data.components_in_flow');
  const framework = bool(data.framework_evidence, 'data.framework_evidence');
  const unverified = labels(data.unverified_required, 'data.unverified_required');
  return [
    type === 'architecture-note' && ['decision-first', 'architecture note'],
    count(data.h2_count, 'data.h2_count') > th.toc_headings && ['toc', `${data.h2_count} level-2 headings`],
    type === 'api-reference' && endpoints >= 2 && ['endpoint-table', `${data.endpoints} endpoints`],
    ['architecture-note', 'integration-guide'].includes(type) && components >= 3 && ['flow-diagram', `${data.components_in_flow} components in the flow`],
    bool(data.has_examples, 'data.has_examples') && ['examples', 'schema or sample payload in code'],
    count(data.error_codes, 'data.error_codes') > 0 && ['error-table', `${data.error_codes} error code(s)`],
    count(data.inferences, 'data.inferences') > 0 && ['inference-label', `${data.inferences} inference(s)`],
    TECHNICAL_AUDIENCES.has(audience) && framework && ['component-table', 'framework evidence'],
    unverified.length > 0 && ['not-verified', `no evidence: ${unverified.join(', ')}`],
  ];
}

function planRules(data, th) {
  object(data, 'data');
  const tasks = count(data.task_count, 'data.task_count');
  const approvals = labels(data.approval_required, 'data.approval_required');
  const phases = count(data.phase_count, 'data.phase_count');
  const crossPhase = bool(data.cross_phase_dependencies, 'data.cross_phase_dependencies');
  return [
    approvals.length > 0 && ['separate-approval', `approval_required: ${approvals.join(', ')}`],
    (phases >= 2 || crossPhase) && ['task-diagram', phases >= 2 ? `${phases} phases` : 'cross_phase_dependencies = true'],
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
  const supersedes = optionalText(data.supersedes, 'data.supersedes');
  return [
    ['summary-first', 'always'],
    gate === 'blocked' && ['gate-blocked', 'architecture_gate.status = blocked'],
    low > 0 && ['low-confidence-assumptions', `${low} low-confidence assumption(s)`],
    gate === 'required' && ['architecture-required', 'architecture_gate.status = required'],
    supersedes && ['revision-note', `supersedes ${supersedes}`],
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
  const chosen = new Map(RULES[kind](data, th, rendering).filter(Boolean));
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
  const layout = kind === 'task' && rendering?.task_layout === 'work-first' ? 'work-first' : ids.has('compact') ? 'compact' : ids.has('lanes') ? 'lanes' : 'standard';
  return { version: PRESENTATION_VERSION, kind, layout, blocks, callouts, fallbacks };
}

/** Compare a stored presentation with a fresh selection; drift means data or config changed. */
export function presentationDrift(stored, input) {
  const current = selectPresentation(input);
  const same = isDeepStrictEqual(stored, current);
  return { current: same, expected: current, code: same ? null : 'PRESENTATION_STALE' };
}
