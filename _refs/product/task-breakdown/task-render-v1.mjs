// Presentation v1 renderer for task-breakdown tasks.
// Pure: renders one stored task with its stored `presentation` (selectPresentation result).
// A block listed in presentation.fallbacks renders in its plain-Markdown form.

import { downstreamTasks, isBlockingConfirmation, isStartBlockingDependency, sourcedStates, taskMarkdownBlocks, taskStartImpact, taskTableRows } from '../../shared/output-presentation.mjs';
import { taskProseKey } from './task-quality.mjs';
import { formatTestPrerequisites } from '../test-prerequisites.mjs';
import { markdownInlineLinks } from '../../shared/documentation-layout.mjs';

export const RICH_NODE_TYPES_V1 = Object.freeze([
  'heading', 'paragraph', 'text', 'bulletList', 'orderedList', 'listItem', 'table', 'tableRow', 'tableCell', 'codeBlock',
  'panel', 'expand', 'taskList', 'taskItem', 'rule',
]);

const PANEL_TYPES = Object.freeze({ CAUTION: 'error', WARNING: 'warning', IMPORTANT: 'note', NOTE: 'info', TIP: 'success' });

export const TASK_LABELS_V1 = Object.freeze({
  vi: Object.freeze({
    points: 'điểm', ready: 'Sẵn sàng', blocked: 'Bị chặn', waiting: 'Đang chờ', suggest: 'Gợi ý',
    done_when: 'Hoàn thành khi', work_items: 'Đầu việc', scope: 'Phạm vi', context: 'Bối cảnh',
    rules: 'Quy tắc và dữ liệu', dependencies: 'Phụ thuộc', downstream: 'Task phía sau', risk: 'Rủi ro',
    decide_first: 'Cần chốt trước khi làm', open_question: 'Cần chốt (không chặn)', interim: 'Tạm',
    meanwhile: 'Trong lúc chờ', estimate: 'Ước lượng', assignee: 'Gợi ý assignee', confidence: 'Độ tin cậy',
    sources: 'Nguồn', traceability: 'Truy vết', checked_none: 'Đã kiểm tra, không có', reference: 'Tham chiếu',
    lane_overview: 'Tổng quan · PO, quản lý', lane_dev: 'Triển khai · Dev', lane_qa: 'Kiểm thử · QA',
    from: 'Từ', to: 'Đến', commits: 'commit', confirmations: 'Cần xác nhận', check: 'Kiểm gì', state: 'Trạng thái', open: 'Chưa xong', done: 'Xong',
    stale: (ref, behind) => `Code đã đọc ở \`${ref}\`, cũ hơn ${behind} commit.`,
    none: (note) => `Chưa đọc code: ${note}`,
  }),
  en: Object.freeze({
    points: 'points', ready: 'Ready', blocked: 'Blocked', waiting: 'Waiting on', suggest: 'Suggested',
    done_when: 'Done when', work_items: 'Work items', scope: 'Scope', context: 'Context',
    rules: 'Rules and data', dependencies: 'Dependencies', downstream: 'Downstream tasks', risk: 'Risk',
    decide_first: 'Decide before starting', open_question: 'Open question (not blocking)', interim: 'Interim',
    meanwhile: 'Meanwhile', estimate: 'Estimate', assignee: 'Suggested assignee', confidence: 'Confidence',
    sources: 'Sources', traceability: 'Traceability', checked_none: 'Checked, none', reference: 'Reference',
    lane_overview: 'Overview · PO, management', lane_dev: 'Implementation · Dev', lane_qa: 'Testing · QA',
    from: 'From', to: 'To', commits: 'commits', confirmations: 'Confirmations', check: 'Check', state: 'Status', open: 'Open', done: 'Done',
    stale: (ref, behind) => `Code was read at \`${ref}\`, ${behind} commits behind.`,
    none: (note) => `Code not read: ${note}`,
  }),
});

const SECTION_NAMES = Object.freeze({
  vi: { tldr: 'TL;DR', context: 'bối cảnh', scope: 'phạm vi', work_items: 'đầu việc', rules_data: 'quy tắc', done_criteria: 'tiêu chí hoàn thành', dependencies: 'phụ thuộc', confirmations: 'cần xác nhận', risks: 'rủi ro', estimate: 'ước lượng', sources: 'nguồn', traceability: 'truy vết' },
  en: { tldr: 'TL;DR', context: 'context', scope: 'scope', work_items: 'work items', rules_data: 'rules', done_criteria: 'done criteria', dependencies: 'dependencies', confirmations: 'confirmations', risks: 'risks', estimate: 'estimate', sources: 'sources', traceability: 'traceability' },
});

const NONE_VALUES = new Set(['không có', 'none']);
const WAITING_VALUES = new Set(['waiting', 'no owner']);
const EMPTY_CELLS = new Set(['', '—', '-']);

const word = (value) => String(value ?? '').replace(/[*_`]/gu, '').trim().toLowerCase();
const text = (value) => String(value ?? '').replace(/\r\n?/gu, '\n').trim();
const isNone = (value) => NONE_VALUES.has(word(value));
const present = (value) => text(value) !== '' && !isNone(value);

/** One-line form of a short section: list markers removed, lines joined with " · ". */
function inline(markdown) {
  const lines = text(markdown).split('\n');
  const { items } = taskMarkdownBlocks(lines);
  return lines.map((line, i) => (items.get(i)?.content ?? line).trim()).filter(Boolean).join(' · ');
}

function label(value) {
  // Mermaid numeric entities keep trusted diagram structure separate from user-facing labels.
  return text(value).replace(/\s+/gu, ' ').replace(/[[\]]/gu, '')
    .replace(/[#%<>{}"`\\;]/gu, (char) => `#${char.codePointAt(0)};`);
}

function tableCell(value) {
  return text(value).replace(/\s*\n\s*/gu, ' ').replace(/(?<!\\)\|/gu, '\\|');
}

export function taskHeadingV1(task) {
  return typeof task?.title === 'string' && task.title.trim() !== '' ? task.title.trim() : String(task?.meta?.task_id ?? '');
}

function assertPresentation(presentation) {
  const ok = presentation && typeof presentation === 'object' && presentation.version === 1 && presentation.kind === 'task'
    && Array.isArray(presentation.blocks) && Array.isArray(presentation.callouts) && Array.isArray(presentation.fallbacks)
    && ['compact', 'standard', 'lanes', 'work-first'].includes(presentation.layout);
  if (!ok) throw new TypeError('presentation must be a version 1 task selection from selectPresentation');
}

function statusLine(task, has, L, progress) {
  const meta = task.meta ?? {};
  const status = progress ?? (has.has('blocking-question') ? `**${L.blocked}**`
    : has.has('waiting-alert') ? `**${L.waiting}${task.waiting_on ? ` ${task.waiting_on}` : ''}**`
      : L.ready);
  const assignee = typeof meta.suggested_assignee === 'string' ? meta.suggested_assignee.split(/\s[(—-]\s?/u)[0].trim() : '';
  return [`\`${meta.task_id ?? ''}\``, `**${meta.size_points ?? '?'} ${L.points}**`, status, assignee && `${L.suggest}: ${assignee}`].filter(Boolean).join(' · ');
}

function confidenceLine(confidence, L) {
  if (!confidence || typeof confidence !== 'object') return null;
  if (confidence.level === 'verified') return `verified · \`${confidence.ref}\` · ${confidence.date}`;
  if (confidence.level === 'stale') return `stale · \`${confidence.ref}\` · ${confidence.behind_by} ${L.commits}`;
  return `none · ${confidence.note ?? ''}`;
}

function alertLines(id, task, S, L) {
  if (id === 'blocking-question') {
    return taskTableRows(S.confirmations).filter((row) => isBlockingConfirmation(row[3])).map(([question, owner, assumption]) =>
      [`**${L.decide_first}:** ${question} — ${owner}`, !EMPTY_CELLS.has(assumption ?? '') && `${L.interim}: ${assumption}`].filter(Boolean).join('. '));
  }
  if (id === 'risk-alert') return [`**${L.risk}:** ${inline(S.risks)}`];
  if (id === 'waiting-alert') {
    const waiting = taskTableRows(S.dependencies).filter((row) => WAITING_VALUES.has(word(row[2])));
    const items = waiting.map((row) => (EMPTY_CELLS.has(row[3] ?? '') ? row[0] : `${row[0]} (${row[3]})`));
    const meanwhile = [...new Set(waiting.map((row) => row[4]).filter((cell) => !EMPTY_CELLS.has(cell ?? '')))];
    const head = `**${L.waiting}${task.waiting_on ? ` ${task.waiting_on}` : ''}:**`;
    return [[head, items.join('; '), meanwhile.length ? `${L.meanwhile}: ${meanwhile.join('; ')}.` : ''].filter(Boolean).join(' ')];
  }
  if (id === 'confidence-note') {
    const c = task.meta?.confidence ?? {};
    return [c.level === 'stale' ? L.stale(c.ref, c.behind_by) : L.none(c.note ?? '')];
  }
  return [];
}

function stateDiagram(state) {
  const values = [...new Set(state.transitions.flatMap(({ from, to }) => [from, to]))];
  const simple = values.every(value => value === '[*]' || /^[A-Z][A-Z0-9_]*$/u.test(value));
  const ids = new Map(values.filter(value => value !== '[*]').map((value, index) => [value, simple ? value : `S${index + 1}`]));
  const lines = ['stateDiagram-v2', '  direction LR'];
  if (!simple) for (const [value, id] of ids) lines.push(`  state "${label(value)}" as ${id}`);
  for (const { from, to } of state.transitions) lines.push(`  ${ids.get(from) ?? '[*]'} --> ${ids.get(to) ?? '[*]'}`);
  return lines.join('\n');
}

function transitionTable(state, L) {
  return [`| ${L.from} | ${L.to} |`, '|---|---|', ...state.transitions.map((t) => `| ${tableCell(t.from)} | ${tableCell(t.to)} |`)].join('\n');
}

function laneCriteria(markdown, L, covered) {
  const source = text(markdown);
  const lines = source.split('\n').filter(line => line.trim());
  const { items } = taskMarkdownBlocks(lines);
  const entryPattern = /^(?:\*\*|`)?(AC-\d+)(?:\*\*|`)?\s*[:·—-]?\s+(.+)$/u;
  const ids = Array.isArray(covered) ? covered.filter(id => typeof id === 'string' && id).sort((a, b) => b.length - a.length) : [];
  const coveredId = (line) => {
    const mark = /^(?:\*\*|`)/u.exec(line)?.[0] ?? '';
    const delimiter = /^(?:\s*[:·—]\s*|\s+-\s+|\s+)(?=\S)/u;
    for (const id of ids) {
      const label = mark + id + mark;
      if (!line.startsWith(label)) continue;
      const detail = line.slice(label.length);
      const separator = delimiter.exec(detail);
      if (separator) return [line, id, detail.slice(separator[0].length)];
    }
    return null;
  };
  const entries = lines.map((line, i) => covered ? coveredId(items.get(i)?.content ?? line) : entryPattern.exec(items.get(i)?.content ?? ''));
  if (!entries.length || entries.some(entry => !entry)) return source; // Preserve tables (including their verified test layers) and free-form criteria.
  const hasState = [...items.values()].some(item => item.state !== null);
  const columns = hasState ? ['AC', L.check, L.state] : ['AC', L.check];
  const row = cells => `| ${cells.map(tableCell).join(' | ')} |`;
  return [row(columns), row(columns.map(() => '---')), ...entries.map(([, ac, check], i) => {
    const state = items.get(i)?.state ?? null;
    const cells = [ac, check];
    if (hasState) cells.push(state === null ? '' : state === 'TODO' ? L.open : L.done);
    return row(cells);
  })].join('\n');
}

// Freeze the checked AC labels in the existing Markdown section for a newly staged work-first draft.
export function sourcedCriteriaTable(markdown, language, criterionIds) {
  if (typeof markdown !== 'string' || !criterionIds?.length) return markdown;
  const rendered = laneCriteria(markdown, TASK_LABELS_V1[language] ?? TASK_LABELS_V1.en, criterionIds);
  return rendered === text(markdown) ? markdown : rendered;
}

function dependencyGraph(task, S, downstream, L) {
  const lines = ['flowchart LR', `  SELF["${label(taskHeadingV1(task))}"]`];
  taskTableRows(S.dependencies).forEach((row, index) => {
    const name = EMPTY_CELLS.has(row[3] ?? '') ? row[0] : `${row[3]} · ${row[0]}`;
    lines.push(WAITING_VALUES.has(word(row[2]))
      ? `  D${index + 1}["${label(name)}"] -. ${label(L.waiting.toLowerCase())} .-> SELF`
      : `  D${index + 1}["${label(name)}"] --> SELF`);
  });
  downstream.forEach((other, index) => lines.push(`  SELF --> N${index + 1}["${label(taskHeadingV1(other))}"]`));
  return lines.join('\n');
}

function checklist(markdown, checkbox) {
  const source = text(markdown);
  if (checkbox) return source;
  const lines = source.split('\n');
  for (const [i, item] of taskMarkdownBlocks(lines).items) if (item.state) lines[i] = item.prefix + item.content;
  return lines.join('\n');
}

function referenceFooter(task, S, L, names, has, prerequisites) {
  const sources = new Set(Array.isArray(task.meta?.source_refs) ? task.meta.source_refs : []);
  if (present(S.sources)) sources.add(inline(S.sources));
  const empty = Object.entries(S).filter(([key, value]) => isNone(value) && !(key === 'sources' && sources.size)).map(([key]) => names[key] ?? key);
  return [
    prerequisites?.checked_none,
    present(S.estimate) && `**${L.estimate}:** ${inline(S.estimate)}`,
    task.meta?.suggested_assignee && `**${L.assignee}:** ${task.meta.suggested_assignee}${task.meta.suggested_assignee === 'Unassigned' && present(task.meta.unassigned_reason) ? ` — ${task.meta.unassigned_reason}` : ''}`,
    confidenceLine(task.meta?.confidence, L) && `**${L.confidence}:** ${confidenceLine(task.meta.confidence, L)}`,
    sources.size > 0 && `**${L.sources}:** ${[...sources].join(' · ')}`,
    present(S.traceability) && `**${L.traceability}:** ${inline(S.traceability)}`,
    has.has('empty-summary') && empty.length > 0 && `**${L.checked_none}:** ${empty.join(', ')}`,
  ].filter(Boolean).map((line) => `- ${line}`).join('\n');
}

const WORK_FIRST = Object.freeze({
  en: { goal: 'Goal', outside: 'Out of scope', partial: 'Work can start while waiting', unknown: 'Waiting · start impact unconfirmed' },
  vi: { goal: 'Mục tiêu', work: 'Làm gì', awaiting: 'Đợi gì', confirm: 'Cần chốt', outside: 'Không làm ở đây', partial: 'Có thể bắt đầu một phần trong lúc chờ', unknown: 'Đang chờ · chưa rõ phần có thể bắt đầu' },
});

// Inside a code span these characters cannot activate a Markdown link, mention or mark when unwrapped.
function readableProse(markdown) {
  const lines = text(markdown).split('\n');
  const { fences } = taskMarkdownBlocks(lines);
  for (let i = 0; i < lines.length; i++) {
    if (fences.has(i)) { i = fences.get(i).close; continue; }
    lines[i] = lines[i].replace(/(`+)([^`\n]+)\1/gu, (span, _, content) => {
      if (!/^[\p{L}\p{M}\p{N}\s,.'’!?–—-]+$/u.test(content) || content.trim().split(/\s+/u).length < 4) return span;
      if (/^(?:git|npm|pnpm|yarn|node|npx|python3?|docker|kubectl)\s/iu.test(content)
        || /^(?:select\b.+\bfrom\b|insert into\b|update\b.+\bset\b|delete from\b|(?:alter|create) (?:table|view|index)\b)/iu.test(content) || /(?:^|\s)--?[\w]/u.test(content)) return span;
      const sentence = /[.!?]$/u.test(content) || /(?:^|\s)(?:is|was|were|are|will|should|could|đã|đang|chưa|được|phải)(?:\s|$)/iu.test(content);
      return sentence ? content : span;
    });
  }
  return lines.join('\n');
}

function splitScope(markdown) {
  // Preserve multi-line bullets under an explicit boundary, including a later In scope heading.
  const inside = [], outside = [];
  let target = inside;
  const header = /^\s*(?:#{1,6}\s+|[-*+]\s+)?(?:\*\*)?(out of scope|không làm ở đây|ngoài phạm vi|in scope|trong phạm vi)\s*(?:\*\*)?\s*(?::\s*(?:\*\*)?\s*(.*)|$)/iu;
  const lines = text(markdown).split('\n');
  const { fences } = taskMarkdownBlocks(lines);
  for (let i = 0; i < lines.length; i++) {
    const fence = fences.get(i);
    if (fence) {
      target.push(...lines.slice(i, fence.close + 1));
      i = fence.close;
      continue;
    }
    const line = lines[i];
    const match = header.exec(line);
    if (!match) { target.push(line); continue; }
    target = /^(?:in scope|trong phạm vi)$/iu.test(match[1]) ? inside : outside;
    if (target === inside) inside.push(line);
    else if (match[2]) outside.push(match[2]);
  }
  return { inside: inside.join('\n').trim(), outside: outside.join('\n').trim() };
}

function workFirstIR(task, options, S, L, names, has, fallback) {
  const { language, siblings, ticketKey, checkbox, presentation, prerequisites } = options;
  const layout = WORK_FIRST[language] ?? WORK_FIRST.en;
  const ir = [];
  const heading = title => ({ t: 'h', level: 3, text: title });
  const body = md => ({ t: 'md', md: readableProse(checklist(md, checkbox)) });
  const seen = new Set([taskProseKey(taskHeadingV1(task))]);
  const section = (label, content) => {
    if (!present(content)) return;
    ir.push(heading(label), body(content));
    seen.add(taskProseKey(content));
  };
  const distinct = value => present(value) && !seen.has(taskProseKey(value));
  const status = taskStartImpact(task);
  const progress = has.has('blocking-question') || status === 'blocked' ? L.blocked : (layout[status] ?? L.ready);
  ir.push({ t: 'h', level: 2, text: taskHeadingV1(task) }, body(statusLine(task, has, L, progress)));
  const goal = [S.tldr, S.context].filter(value => {
    if (!distinct(value)) return false;
    seen.add(taskProseKey(value));
    return true;
  });
  if (goal.length) ir.push(heading(layout.goal), ...goal.map(body));
  section(layout.work ?? L.work_items, S.work_items);
  section(L.done_when, laneCriteria(S.done_criteria, L, task.covers ?? []));
  if (distinct(S.dependencies) || task.waiting_on) {
    const dependencies = present(S.dependencies) ? [S.dependencies] : [];
    if (task.waiting_on && !taskTableRows(S.dependencies).some(row => row.includes(task.waiting_on))) {
      dependencies.push(L.waiting + ': ' + task.waiting_on);
    }
    section(status === 'ready' ? L.dependencies : layout.awaiting ?? L.dependencies, dependencies.join('\n\n'));
  }
  if (distinct(S.confirmations)) section(layout.confirm ?? L.confirmations, S.confirmations);
  // A warning belongs with the decision or dependency it actually blocks.
  for (const group of presentation.callouts) {
    if (!group.blocks.some(id => id === 'blocking-question' || id === 'waiting-alert')) continue;
    const lines = group.blocks.flatMap(id => {
      if (id !== 'waiting-alert') return alertLines(id, task, S, L);
      const blockers = taskTableRows(S.dependencies).filter(isStartBlockingDependency).map(row => row[0]);
      return ['**' + L.blocked + ':** ' + blockers.join(' · ')];
    }).map(readableProse);
    if (lines.length) ir.push({ t: 'callout', severity: group.severity, lines, plain: group.blocks.some(id => fallback.has(id)) });
  }
  if (prerequisites?.markdown) ir.push(heading(prerequisites.title), { t: 'prerequisites', ...prerequisites });
  const scope = splitScope(S.scope);
  if (distinct(scope.outside)) section(layout.outside, scope.outside);
  const refs = [];
  const reference = (label, value) => {
    if (distinct(value)) { refs.push({ t: 'h', level: 4, text: label }, body(value)); seen.add(taskProseKey(value)); }
  };
  reference(L.scope, scope.inside);
  reference(L.rules, S.rules_data);
  reference(L.risk, S.risks);
  if (has.has('state-diagram')) for (const state of sourcedStates(task)) {
    refs.push(fallback.has('state-diagram') ? body(transitionTable(state, L)) : { t: 'code', lang: 'mermaid', body: stateDiagram(state) });
  }
  if (has.has('dependency-graph')) {
    const downstream = downstreamTasks(task, siblings, ticketKey);
    if (!fallback.has('dependency-graph')) refs.push({ t: 'code', lang: 'mermaid', body: dependencyGraph(task, S, downstream, L) });
    else if (downstream.length) reference(L.downstream, downstream.map(taskHeadingV1).join(' · '));
  }
  const footer = referenceFooter(task, S, L, names, has, prerequisites);
  if (footer) refs.push(body(footer));
  if (refs.length) {
    if (fallback.has('collapse-reference')) ir.push(heading(L.reference), ...refs);
    else ir.push({ t: 'details', title: L.reference, children: refs });
  }
  return ir;
}

function buildIR(task, { language, presentation, siblings, ticketKey, checkbox }) {
  const L = TASK_LABELS_V1[language] ?? TASK_LABELS_V1.en;
  const names = SECTION_NAMES[language] ?? SECTION_NAMES.en;
  const S = Object.fromEntries((task.sections ?? []).map((s) => [s?.key, s?.content ?? '']));
  const has = new Set(presentation.blocks.map(({ id }) => id));
  const fallback = new Set(presentation.fallbacks.map(({ id }) => id));
  const prerequisites = formatTestPrerequisites(task.test_prerequisites, language);
  if (presentation.layout === 'work-first') {
    return workFirstIR(task, { language, presentation, siblings, ticketKey, checkbox, prerequisites }, S, L, names, has, fallback);
  }
  const lanes = presentation.layout === 'lanes';
  const compact = presentation.layout === 'compact';
  const sub = lanes ? 4 : 3;
  const ir = [];
  const h = (level, value) => ir.push({ t: 'h', level, text: value });
  const md = (value) => { if (present(value)) ir.push({ t: 'md', md: checklist(value, checkbox) }); };

  h(2, taskHeadingV1(task));
  ir.push({ t: 'md', md: statusLine(task, has, L) });
  ir.push({ t: 'md', md: `**TL;DR** — ${text(S.tldr)}` });
  if (compact) {
    if (present(S.scope)) ir.push({ t: 'md', md: `**${L.scope}:** ${inline(S.scope)}` });
    if (present(S.context)) ir.push({ t: 'md', md: `**${L.context}:** ${inline(S.context)}` });
  }
  for (const group of presentation.callouts) {
    const lines = group.blocks.flatMap((id) => alertLines(id, task, S, L));
    if (lines.length) ir.push({ t: 'callout', severity: group.severity, lines, plain: group.blocks.some((id) => fallback.has(id)) });
  }
  const openQuestion = () => {
    if (!present(S.confirmations)) return;
    const lines = text(S.confirmations).split('\n');
    const table = taskMarkdownBlocks(lines).tables.get(0);
    // Only summarize a standalone four-column table. Notes, links and additional fields belong in the preview.
    if (!table?.rows.length || table.end !== lines.length || table.header.length !== 4 || table.rows.some(row => row[3].includes('[')) ||
      (!has.has('open-question') && table.rows.some(row => !isBlockingConfirmation(row[3])))) {
      h(sub, L.confirmations);
      md(S.confirmations);
    } else if (has.has('open-question')) {
      for (const [question, owner, assumption] of table.rows) {
        const interim = EMPTY_CELLS.has(assumption ?? '') ? '' : ` ${L.interim}: ${assumption}.`;
        md(`**${L.open_question}:** ${question} — ${owner}.${interim}`);
      }
    }
  };

  if (lanes) {
    h(3, L.lane_overview);
    md(S.context);
    md(S.scope);
    openQuestion();
    h(3, L.lane_dev);
  } else {
    h(3, L.done_when);
    md(S.done_criteria);
  }
  const downstream = has.has('dependency-graph') ? downstreamTasks(task, siblings, ticketKey) : [];
  if (has.has('dependency-graph')) {
    if (!lanes) h(3, L.dependencies);
    if (fallback.has('dependency-graph')) {
      md(S.dependencies);
      if (downstream.length) ir.push({ t: 'md', md: `**${L.downstream}:** ${downstream.map(taskHeadingV1).join(' · ')}` });
    } else {
      ir.push({ t: 'code', lang: 'mermaid', body: dependencyGraph(task, S, downstream, L) });
      md(S.dependencies);
    }
  }
  if (!has.has('dependency-graph') && present(S.dependencies)) {
    h(sub, L.dependencies);
    md(S.dependencies);
  }
  const states = has.has('state-diagram') ? sourcedStates(task) : [];
  if (states.length || present(S.rules_data)) {
    h(sub, L.rules);
    for (const state of states) {
      if (fallback.has('state-diagram')) ir.push({ t: 'md', md: transitionTable(state, L) });
      else ir.push({ t: 'code', lang: 'mermaid', body: stateDiagram(state) });
    }
    md(S.rules_data);
  }
  h(sub, L.work_items);
  ir.push({ t: 'md', md: checklist(S.work_items, checkbox) });
  if (lanes) {
    h(3, L.lane_qa);
    md(laneCriteria(S.done_criteria, L));
  }
  if (!lanes && !compact) {
    if (present(S.scope)) { h(3, L.scope); md(S.scope); }
    if (present(S.context)) { h(3, L.context); md(S.context); }
  }
  if (present(S.risks) && !has.has('risk-alert')) { h(sub, L.risk); md(S.risks); }
  if (!lanes) openQuestion();
  if (prerequisites?.markdown) {
    h(sub, prerequisites.title);
    ir.push({ t: 'prerequisites', ...prerequisites });
  }

  const footer = referenceFooter(task, S, L, names, has, prerequisites);
  if (footer) {
    if (has.has('collapse-reference') && !fallback.has('collapse-reference')) ir.push({ t: 'details', title: L.reference, children: [{ t: 'md', md: footer }] });
    else if (has.has('collapse-reference')) { h(4, L.reference); ir.push({ t: 'md', md: footer }); }
    else { ir.push({ t: 'hr' }); ir.push({ t: 'md', md: footer }); }
  }
  return ir;
}

function toText(ir) {
  return ir.map((node) => {
    if (node.t === 'h') return `${'#'.repeat(node.level)} ${node.text}`;
    if (node.t === 'md') return node.md;
    if (node.t === 'prerequisites') return node.markdown;
    if (node.t === 'code') return `\`\`\`${node.lang}\n${node.body}\n\`\`\``;
    if (node.t === 'hr') return '---';
    if (node.t === 'callout') return node.plain ? node.lines.join('\n\n') : `> [!${node.severity}]\n${node.lines.map((line) => `> ${line}`).join('\n>\n')}`;
    if (node.t === 'details') return `<details>\n<summary><b>${node.title}</b></summary>\n\n${toText(node.children)}\n\n</details>`;
    throw new TypeError(`unknown node ${node.t}`);
  }).join('\n\n');
}

const textNode = (value) => ({ type: 'text', text: value });
// Parse only the inline forms emitted by this renderer and the documented task sections.
// Unrecognized Markdown remains readable text, and unknown URI schemes never become active links.
const INLINE_MARKS = /(`+)([^`\n]+?)\1|\*\*([^\n]+?)\*\*|\[/gu;

function inlineNodes(value, marks = []) {
  const nodes = [];
  const plain = (content, active) => {
    if (content) nodes.push(active.length ? { ...textNode(content), marks: active } : textNode(content));
  };
  const links = new Map();
  for (const link of markdownInlineLinks(value)) if (!link.isImage && link.validTitle) links.set(link.start, link);
  let cursor = 0;
  for (const match of value.matchAll(INLINE_MARKS)) {
    if (match.index < cursor) continue;
    const [token, ticks, code, strong] = match;
    const link = links.get(match.index);
    if (token === '[' && !link) continue;
    plain(value.slice(cursor, match.index), marks);
    if (ticks) plain(code, [...marks.filter(mark => mark.type === 'link'), { type: 'code' }]);
    else if (strong !== undefined) nodes.push(...inlineNodes(strong, [...marks, { type: 'strong' }]));
    else if (link.target && !/[\s\p{Cc}\\]/u.test(link.target) && (!/^[\w+.-]+:/u.test(link.target) || /^(?:https?:\/\/|mailto:)/iu.test(link.target))) {
      const attrs = { href: link.target };
      if (link.title) attrs.title = link.title;
      nodes.push(...inlineNodes(link.label, [...marks, { type: 'link', attrs }]));
    } else plain(value.slice(link.start, link.end), marks);
    cursor = link?.end ?? match.index + token.length;
  }
  plain(value.slice(cursor), marks);
  return nodes;
}

const paragraph = (value) => ({ type: 'paragraph', content: inlineNodes(value) });

// ADF requires localId on taskList and taskItem; ids are derived from the task id so output stays deterministic.
function localIds(taskId) {
  const prefix = String(taskId ?? 'task').toLowerCase().replace(/[^a-z0-9]+/gu, '-').replace(/^-|-$/gu, '');
  let count = 0;
  return (kind) => { count += 1; return `${prefix}-${kind}-${count}`; };
}

function markdownNodes(markdown, checkbox, nextId) {
  const lines = text(markdown).split('\n');
  const { tables, items, fences } = taskMarkdownBlocks(lines);
  const heading = /^ {0,3}(#{1,6})(?:[ \t]+(.*)|$)/u;
  const listType = item => checkbox && item.state ? 'taskList' : item.order !== null ? 'orderedList' : 'bulletList';
  const nodes = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === '') { i += 1; continue; }
    const fence = fences.get(i);
    if (fence) {
      const body = lines.slice(i + 1, fence.close).join('\n');
      nodes.push({ type: 'codeBlock', attrs: fence.language ? { language: fence.language } : {}, content: body ? [textNode(body)] : [] });
      i = fence.close + 1;
      continue;
    }
    const table = tables.get(i);
    if (table) {
      nodes.push({ type: 'table', content: [table.header, ...table.rows].map((row) => ({ type: 'tableRow', content: row.map((cell) => ({ type: 'tableCell', content: [paragraph(cell)] })) })) });
      i = table.end;
      continue;
    }
    const title = heading.exec(line);
    if (title) {
      nodes.push({ type: 'heading', attrs: { level: title[1].length }, content: inlineNodes((title[2] ?? '').replace(/\s+#+\s*$/u, '')) });
      i++;
      continue;
    }
    const first = items.get(i);
    if (first) {
      const type = listType(first);
      const group = [];
      while (items.has(i) && listType(items.get(i)) === type) group.push(items.get(i++));
      if (type === 'taskList') {
        nodes.push({ type, attrs: { localId: nextId('list') }, content: group.map(item => ({
          type: 'taskItem', attrs: { localId: nextId('item'), state: item.state }, content: inlineNodes(item.content),
        })) });
      } else {
        nodes.push({ type, ...(type === 'orderedList' ? { attrs: { order: first.order } } : {}),
          content: group.map(item => ({ type: 'listItem', content: [paragraph(item.content)] })) });
      }
      continue;
    }
    const para = [];
    while (i < lines.length && lines[i].trim() !== '' && !tables.has(i) && !items.has(i) && !fences.has(i) && !heading.test(lines[i])) {
      para.push(lines[i++].trim());
    }
    nodes.push(paragraph(para.join(' ')));
  }
  return nodes;
}

// Every prerequisite cell is inert even when its literal text looks like Markdown.
export function prerequisiteTable(cells) {
  return { type: 'table', content: cells.map(row => ({ type: 'tableRow', content: row.map(value => ({
    type: 'tableCell', content: [{ type: 'paragraph', content: [textNode(value)] }],
  })) })) };
}

function toRich(ir, checkbox, nextId) {
  return ir.flatMap((node) => {
    if (node.t === 'h') return [{ type: 'heading', attrs: { level: node.level }, content: inlineNodes(node.text) }];
    if (node.t === 'md') return markdownNodes(node.md, checkbox, nextId);
    if (node.t === 'prerequisites') return [prerequisiteTable(node.cells)];
    if (node.t === 'code') return [{ type: 'codeBlock', attrs: { language: node.lang }, content: [textNode(node.body)] }];
    if (node.t === 'hr') return [{ type: 'rule' }];
    if (node.t === 'callout') {
      const content = node.lines.flatMap((line) => markdownNodes(line, checkbox, nextId));
      return node.plain ? content : [{ type: 'panel', attrs: { panelType: PANEL_TYPES[node.severity] }, content }];
    }
    if (node.t === 'details') return [{ type: 'expand', attrs: { title: node.title }, content: toRich(node.children, checkbox, nextId) }];
    throw new TypeError(`unknown node ${node.t}`);
  });
}

/**
 * Render a task with presentation v1. format "text" returns Markdown; format
 * "rich-json" returns nodes from RICH_NODE_TYPES_V1. `siblings` are the other tasks
 * of the document (for downstream edges); `checkbox_supported` follows rendering config.
 */
export function renderTaskV1(task, { language = 'en', format = 'text', siblings = [], ticket_key: ticketKey = null, checkbox_supported: checkbox = true } = {}) {
  if (!task || typeof task !== 'object') throw new TypeError('task must be an object');
  assertPresentation(task.presentation);
  if (!Array.isArray(siblings)) throw new TypeError('siblings must be an array');
  const ir = buildIR(task, { language, presentation: task.presentation, siblings, ticketKey, checkbox: checkbox !== false });
  if (format === 'rich-json') return toRich(ir, checkbox !== false, localIds(task.meta?.task_id));
  if (format !== 'text') throw new TypeError('format must be text or rich-json');
  return toText(ir);
}
