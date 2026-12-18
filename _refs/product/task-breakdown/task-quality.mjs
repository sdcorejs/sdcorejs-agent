// Draft/proposal diagnostics use the independent G2 inventory, never inferred API or field contracts.
import { acceptedTaskCriteria } from './task-source-scope.mjs';
import { taskMarkdownBlocks } from '../../shared/output-presentation.mjs';

const list = value => Array.isArray(value) ? value.filter(item => typeof item === 'string' && item.trim()) : [];
const normalize = value => String(value ?? '').normalize('NFC').toLowerCase()
  .replace(/^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ x]\]\s*)?/u, '').replace(/[*`]/gu, '').replace(/[.!?]+$/u, '').replace(/\s+/gu, ' ').trim();
const meaningful = value => value && !['none', 'không có', '—', '-'].includes(value);
const escapePattern = value => value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');

function containsExact(text, expected, boundary = '\\p{L}\\p{N}_-') {
  return new RegExp('(?<![' + boundary + '])' + escapePattern(expected) + '(?![' + boundary + '])', 'u').test(text);
}

function proseLines(content) {
  const lines = String(content ?? '').split(/\r?\n/u);
  const { tables, items, fences } = taskMarkdownBlocks(lines);
  const result = [];
  for (let i = 0; i < lines.length; i++) {
    if (fences.has(i)) { i = fences.get(i).close; continue; }
    const table = tables.get(i);
    if (table) {
      result.push(...table.rows.flat());
      i = table.end - 1;
    } else result.push(items.get(i)?.content ?? lines[i]);
  }
  return result.map(normalize).filter(meaningful);
}

// A one-column table or bullet that repeats another section still reads as the same prose.
export function taskProseKey(content) {
  const text = String(content ?? '').replace(/^\[[^\]]+\]\s+/u, '');
  return proseLines(text).join(' ') || text.normalize('NFC').trim();
}

const genericWork = /^(?:(?:implement|update) (?:the )?(?:screen|feature)(?: as (?:specified|designed))?|check (?:the )?(?:display|screen) and interactions? on desktop\s*[/&]\s*mobile(?: on the changed screen)?|kiểm tra hiển thị và thao tác trên desktop\s*\/\s*mobile(?: ở màn(?: hình)? (?:được )?thay đổi)?|triển khai (?:màn hình|tính năng) theo (?:thiết kế|đặc tả))$/iu;

// Draft diagnostics and test preparation draw on the same independent, current G2 source.
export function taskPrerequisiteScope(task, inventory) {
  if (!inventory) return {};
  const { source, criterionIds } = acceptedTaskCriteria(task, inventory);
  return { criterionIds, permissionRequired: source?.permission_required === true,
    permissionExemption: source?.permission_exemption };
}

// Only explicit row labels make a contradictory ownership claim. A reference inside an explanation does not.
function claimedIds(markdown, knownIds) {
  const lines = String(markdown ?? '').split(/\r?\n/u);
  const { tables, items, fences } = taskMarkdownBlocks(lines);
  const labels = [];
  const prefix = /^\s*(?:`|\*\*)?([\p{L}][\p{L}\p{N}_./-]*)(?:`|\*\*)?(?:\s*[:·—]|\s+-\s+|\s*$)/u;
  const numberedFamilies = new Set(knownIds.filter(id => /\d$/u.test(id)).map(id => id.replace(/\d+$/u, '')));
  for (let i = 0; i < lines.length; i++) {
    if (fences.has(i)) { i = fences.get(i).close; continue; }
    const table = tables.get(i);
    if (table) {
      const column = table.header.findIndex(header => /^(?:ac(?: id)?|criterion|acceptance criterion|tiêu chí|mã ac)$/iu.test(header.trim()));
      if (column >= 0) {
        for (const row of table.rows) { const id = prefix.exec(row[column] ?? '')?.[1]; if (id) labels.push(id); }
      }
      i = table.end - 1;
    } else {
      const id = prefix.exec(items.get(i)?.content ?? lines[i])?.[1];
      if (id && (knownIds.includes(id) || /^AC-\d+$/iu.test(id) ||
          (/\d$/u.test(id) && numberedFamilies.has(id.replace(/\d+$/u, ''))))) labels.push(id);
    }
  }
  return labels;
}

function indexLine(index, key, entry) {
  const group = index.get(key) ?? new Map();
  if (!group.has(entry.index)) group.set(entry.index, entry);
  index.set(key, group);
}

export function assessTaskContent(tasks, inventory) {
  const warnings = [], errors = [];
  const repeated = new Map(), deliverables = new Map(), emitted = new Set();
  const shared = new Set(list(inventory?.shared_checks).map(normalize));
  const unread = new Set(list(inventory?.unread_sources).map(normalize));
  function report(code, index, key, message, severity = warnings) {
    const path = 'tasks[' + index + '].sections.' + key;
    const fingerprint = code + ' ' + path + ' ' + (severity === errors ? 'error' : 'warning');
    if (!emitted.has(fingerprint)) severity.push({ code, path, message });
    emitted.add(fingerprint);
  }

  tasks.forEach((task, index) => {
    if (!Array.isArray(task?.sections)) return;
    const sections = Object.fromEntries(task.sections.filter(s => typeof s?.content === 'string').map(s => [s.key, s.content]));
    const lines = Object.fromEntries(Object.entries(sections).map(([key, value]) => [key, proseLines(value)]));
    const title = normalize(String(task.title ?? '').replace(/^\[[^\]]+\]\s*/u, ''));
    const seen = new Set(meaningful(title) ? [title] : []);
    for (const key of ['tldr', 'context', 'scope', 'work_items', 'done_criteria', 'rules_data', 'risks']) {
      const values = lines[key] ?? [];
      if (!values.length) continue;
      const complete = values.join(' ');
      if (seen.has(complete) || (key === 'rules_data' && values.includes(title))) {
        report('SECTION_ECHO', index, key, 'Replace the repeated title or section with a distinct outcome, constraint or rule.');
      }
      seen.add(complete);
    }
    const work = lines.work_items ?? [];
    if (work.some(line => genericWork.test(line) || line === title)) {
      report('GENERIC_WORK_ITEM', index, 'work_items', 'Name the affected screen, control or operation and the observable change the assignee owns.');
    }
    for (const key of ['scope', 'work_items', 'sources']) {
      for (const line of (lines[key] ?? [])) {
        if (unread.has(line)) {
          report('RUN_FACT_IN_TASK', index, key, 'Move the run-wide source failure to G8. Keep only its concrete effect on this task.');
        } else if (!shared.has(line) && line.split(' ').length >= 8) {
          indexLine(repeated, key + '\n' + line, { index, key, line });
        }
      }
    }
    if (typeof task.meta?.task_id === 'string' && task.meta.role && work.length) {
      const owner = task.meta.task_id.split('/').slice(0, 2).join('/');
      indexLine(deliverables, JSON.stringify([owner, task.meta.role, work, lines.scope ?? []]), { index, key: 'work_items' });
    }

    const { source, criterionIds: ids = [] } = acceptedTaskCriteria(task, inventory);
    const criteria = sections.done_criteria ?? '';
    if (ids.some(id => !containsExact(criteria, id))) {
      report('AC_SOURCE_ID', index, 'done_criteria', 'Attach each assigned source AC ID to the outcome it verifies.');
    }
    if (Array.isArray(source?.criteria)) {
      const coveredIds = acceptedTaskCriteria(task, { requirements: inventory.requirements }).criterionIds;
      const claims = claimedIds(criteria, [...ids, ...coveredIds]);
      if (claims.some(id => !ids.includes(id))) {
        report('AC_SOURCE_ID', index, 'done_criteria', 'An outcome claims an AC outside the confirmed source assignment. Reconcile its ID with the source.', errors);
      }
    }
    const implementation = [sections.work_items, sections.rules_data, sections.dependencies, criteria].join('\n').replace(/`/gu, '');
    if (list(source?.api_operations).some(operation => !containsExact(implementation, operation, '\\p{L}\\p{N}_./{}:-'))) {
      report('API_UNSPECIFIED', index, 'dependencies', 'Copy the confirmed method and full path for each assigned operation, including what can start while waiting.');
    }
    if (list(source?.fields).some(field => !containsExact(implementation, field))) {
      report('FIELDS_UNLISTED', index, 'rules_data', 'List each assigned source field or display column with its rule and source.');
    }
  });

  for (const group of repeated.values()) {
    if (group.size < 3) continue;
    for (const { index, key, line } of group.values()) {
      if (key === 'sources') {
        if (/\b(?:timeout|timed out|unreadable|could not read|unavailable)\b|không (?:đọc|truy cập) được/iu.test(line)) {
          report('RUN_FACT_IN_TASK', index, key, 'Report the shared read failure once at G8 and name any task-specific consequence here.');
        }
      } else report('SCOPE_BOILERPLATE', index, key, 'Localize the repeated sentence to this deliverable or cite it as a confirmed shared check.');
    }
  }
  for (const group of deliverables.values()) {
    if (group.size < 2) continue;
    for (const { index, key } of group.values()) {
      report('SIBLING_SCOPE', index, key, 'Sibling tasks in the same story and role claim the same work and boundary. Name each owner’s distinct deliverable.');
    }
  }
  return { warnings, errors };
}
