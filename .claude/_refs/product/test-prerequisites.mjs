// Optional preparation shared by task previews and ticket delivery.
import { scanSecrets } from './task-breakdown/safety.mjs';

const words = {
  en: {
    title: 'Test prerequisites', checked: 'Checked: no test prerequisites.',
    headers: ['Type', 'Preparation', 'Environment', 'Owner', 'Status', 'Blocks testing', 'AC'],
    types: {permission:'Permission', config:'Config', data:'Data', job:'Job', version:'Version', migration:'Migration', other:'Other'},
    states: {ready:'Ready', pending:'Pending', unknown:'Unconfirmed'}, yes:'Yes', no:'No',
  },
  vi: {
    title: 'Chuẩn bị trước khi test', checked: 'Đã kiểm, không cần chuẩn bị trước khi test.',
    headers: ['Loại', 'Nội dung', 'Môi trường', 'Phụ trách', 'Trạng thái', 'Chặn kiểm thử', 'AC'],
    types: {permission:'Quyền', config:'Cấu hình', data:'Dữ liệu', job:'Job', version:'Phiên bản', migration:'Migration', other:'Khác'},
    states: {ready:'Đã xong', pending:'Đang chờ', unknown:'Chưa xác nhận'}, yes:'Có', no:'Không',
  },
};
const columns = ['type', 'content', 'env', 'owner', 'status', 'blocks_test', 'ac_refs'];
const acId = /^[a-z0-9][a-z0-9._/-]*$/iu;
const line = value => typeof value === 'string' && value.trim() !== '' &&
  !/[\p{Cc}\p{Cf}\u2028\u2029]/u.test(value);
const issue = (code, path, message) => ({ code, path, message });

const unspecified = new Set(['tbd', 'tba', 'tbc', 'todo', 'none', 'unknown', 'pending', 'n/a', 'na',
  'not applicable', 'needs confirmation', 'cần xác nhận', 'chưa rõ', 'không có', 'không áp dụng']);
const unassigned = new Set(['unassigned', 'not assigned', 'not yet assigned', 'unconfirmed', 'not confirmed',
  'to be assigned', 'to be confirmed', 'to be determined', 'pending assignment', 'no owner', 'not specified',
  'chưa giao', 'chưa gán', 'chưa phân công', 'chưa được phân công', 'chưa xác nhận', 'chờ xác nhận',
  'chưa xác định', 'chưa rõ ai làm', 'chưa có người phụ trách']);

function answer(value) {
  if (!line(value)) return '';
  return value.trim().normalize('NFC').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').replace(/\s+/gu, ' ').toLowerCase();
}

function explainsPermission(value) {
  const reason = answer(value);
  return reason !== '' && !unspecified.has(reason);
}

function identifiedOwner(value) {
  const owner = answer(value);
  return owner !== '' && !unspecified.has(owner) && !unassigned.has(owner);
}

/** A blocking preparation needs an identifiable owner to support a readiness claim. */
export function prerequisiteStatus(row) {
  if (row.blocks_test && row.status === 'ready' && !identifiedOwner(row.owner)) return 'unknown';
  return row.status ?? 'unknown';
}

function containsSecret(value) {
  if (typeof value !== 'string') return false;
  return scanSecrets(value, {publicOutput: true}).findings.length > 0;
}

/** Pass independently observed, scoped criterion IDs and permission impact when available. */
export function assessTestPrerequisites(rows, {criterionIds, permissionRequired = false, permissionExemption} = {}) {
  const errors = [];
  const warnings = [];
  const blocked = new Set();
  const fail = (path, message) => errors.push(issue('PREREQ_INVALID', path, message));
  const accepted = criterionIds === undefined ? undefined : new Set(criterionIds);
  if (rows !== undefined && !Array.isArray(rows)) fail('test_prerequisites', 'Expected a list of preparation rows.');
  let permissionPresent = false;

  for (const [i, row] of (Array.isArray(rows) ? rows : []).entries()) {
    const path = 'test_prerequisites[' + i + ']';
    if (!row || typeof row !== 'object' || Array.isArray(row)) {
      fail(path, 'Expected a preparation row.');
      continue;
    }
    // Inspect the complete row, including unsupported fields; diagnostics never carry the matched value.
    if (containsSecret(JSON.stringify(row)) || Object.values(row).some(containsSecret)) {
      errors.push(issue('PREREQ_SECRET', path, 'Remove credentials before preview or delivery.'));
      continue;
    }
    if (Object.keys(row).some(key => !columns.includes(key))) fail(path, 'Unrecognized preparation field.');
    if (!Object.hasOwn(words.en.types, row.type)) fail(path + '.type', 'Expected a supported preparation type.');
    if (row.type === 'permission') permissionPresent = true;
    if (!line(row.content)) fail(path + '.content', 'Provide the preparation on one line.');
    for (const key of ['env', 'owner', 'status']) {
      if (row[key] !== undefined && !line(row[key])) fail(path + '.' + key, 'Use one line or omit the unconfirmed value.');
    }
    if (row.status !== undefined && !Object.hasOwn(words.en.states, row.status)) {
      fail(path + '.status', 'Use ready, pending or unknown.');
    }
    if (!identifiedOwner(row.owner) || !line(row.status) || row.status === 'unknown') {
      warnings.push(issue('PREREQ_UNOWNED', path, 'Confirm the owner and current status.'));
    }
    if (typeof row.blocks_test !== 'boolean') fail(path + '.blocks_test', 'State whether this preparation blocks testing.');
    const refs = row.ac_refs;
    if (!Array.isArray(refs) || (row.blocks_test && refs.length === 0) ||
        (Array.isArray(refs) && (new Set(refs).size !== refs.length || refs.some(id =>
          !line(id) || !acId.test(id) || (accepted && !accepted.has(id)))))) {
      fail(path + '.ac_refs', 'Reference distinct scoped criteria. A blocking preparation needs an affected criterion.');
    } else if (row.blocks_test && prerequisiteStatus(row) !== 'ready') {
      for (const id of refs) blocked.add(id);
    }
  }
  if (permissionRequired && !permissionPresent && !explainsPermission(permissionExemption)) {
    warnings.push(issue('PREREQ_MISSING', 'test_prerequisites', 'Record the permission or the verified reason an existing grant covers this change.'));
  }
  return {errors, warnings, blocked_criteria: [...blocked]};
}

// Values in a preparation table are inert text. Links belong in verified delivery evidence.
function tableText(value) {
  return value.replace(/[&<>|@#\\`*_[\]:~]/gu, char => '&#' + char.codePointAt(0) + ';');
}

export function formatTestPrerequisites(rows, language = 'en') {
  const {errors} = assessTestPrerequisites(rows);
  if (errors.length) throw new TypeError(errors.find(item => item.code === 'PREREQ_SECRET')?.code ?? errors[0].code);
  if (rows === undefined) return null;
  const L = Object.hasOwn(words, language) ? words[language] : words.en;
  if (rows.length === 0) return {title:L.title, markdown:'', checked_none:L.checked, cells:[]};
  const lineOfCells = cells => '| ' + cells.map(tableText).join(' | ') + ' |';
  const cells = [L.headers, ...rows.map(row => [
    L.types[row.type], row.content, row.env ?? '—', row.owner ?? '—',
    L.states[prerequisiteStatus(row)], row.blocks_test ? L.yes : L.no, row.ac_refs.join(', ') || '—',
  ])];
  const table = cells.map(lineOfCells);
  table.splice(1, 0, lineOfCells(L.headers.map(() => '---')));
  return {title:L.title, markdown:table.join('\n'), checked_none:'', cells};
}
