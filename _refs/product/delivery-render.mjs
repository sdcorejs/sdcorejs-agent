// Present the public projections produced by ticket intake. Evidence, authorization and
// snapshot identity remain the caller's responsibility; this module performs no I/O.
import { DEFAULT_THRESHOLDS, selectPresentation } from '../shared/output-presentation.mjs';
import { isIP } from 'node:net';

const LABELS = {
  en: {
    delivery: 'Delivery', automated: 'AC passed automatically', none: 'No applicable acceptance criteria',
    differences: 'Remaining differences from the design', difference: (n) => n + ' design difference' + (n === 1 ? '' : 's'),
    screens: 'Screens', screen: 'Screen', state: 'State',
    result: 'Result', evidence: 'Evidence', handoff: 'Handoff', 'self-review': 'UI self-review', fixture: 'fixture',
    criterion: 'Criterion', test: 'Test', manual: 'manual', sources: 'Sources and evidence', code: 'Code',
    run: 'Run', ticket: 'Ticket', revision: 'rev', snapshot: 'Snapshot', trace: 'Validation trace',
    sourceChecks: 'UI source checks', check: 'Check', notApplicable: 'not applicable',
  },
  vi: {
    delivery: 'Bàn giao', automated: 'AC tự động PASS', none: 'Không có tiêu chí nghiệm thu áp dụng',
    differences: 'Khác biệt còn lại so với thiết kế', difference: (n) => n + ' khác biệt so với thiết kế',
    screens: 'Màn hình', screen: 'Màn hình', state: 'Trạng thái',
    result: 'Kết quả', evidence: 'Bằng chứng', handoff: 'Đối chiếu thiết kế', 'self-review': 'Tự rà soát UI', fixture: 'bộ dữ liệu',
    criterion: 'Nội dung', test: 'Kiểm thử', manual: 'thủ công', sources: 'Nguồn và bằng chứng', code: 'Code',
    run: 'Lần chạy', ticket: 'Ticket', revision: 'rev', snapshot: 'Snapshot', trace: 'Đối chiếu kiểm thử',
    sourceChecks: 'Kiểm tra mã nguồn UI', check: 'Hạng mục', notApplicable: 'không áp dụng',
  },
};

const line = (value) => String(value ?? '').replace(/[\r\n\t]+/gu, ' ').trim();
const text = (value) => typeof value === 'string' && value.trim().length > 0 && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(value);
const oneLine = (value) => text(value) && !/[\r\n\t]/u.test(value);
const relativePath = (value) => oneLine(value) && value.split('/').every((part) =>
  /^[\p{L}\p{N}._~ -]+$/u.test(part) && part !== '.' && part !== '..');

function textList(values, field) {
  if (!Array.isArray(values) || !values.every(text)) throw new TypeError(field + ' must be an array of nonempty strings');
}

// Each field occupies one line. Only the separately verified evidence reference may form a link.
function prose(value) {
  return line(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replace(/[\\|*_#`[\]~]/gu, '\\$&').replaceAll('\\[REDACTED\\]', '[REDACTED]')
    .replace(/!(?=\[REDACTED\])|(?<=\[REDACTED\])(?:\(|:(?!\/\/))/gu, '\\$&')
    .replace(/^[-+](?=\s)|^(?:-{3,}|={3,})$/u, '\\$&')
    .replace(/^(\d+)([.)])(?=\s)/u, '$1\\$2')
    .replace(/:(?=\/\/)/gu, '&#58;').replace(/\bwww\./giu, (prefix) => prefix.slice(0, -1) + '&#46;')
    .replaceAll('@', '&#64;');
}

function literal(value) {
  const text = line(value);
  // Unusual values stay readable as escaped prose; they cannot close a code span or a table cell.
  return /[`<>|\\]/u.test(text) || text.includes('[REDACTED]') ? prose(text) : '`' + text + '`';
}

function evidenceRef(reference) {
  // Intake canonicalizes raw references. Only the public, credential-free projection
  // can become a link; repository paths, digests and artifact ids remain literal.
  if (!oneLine(reference)) throw new TypeError('delivery evidence requires a reference');
  if (/^https:\/\/[^\s<>`|\\?#]+$/u.test(reference)) {
    const url = new URL(reference);
    if (url.username || url.password || !url.hostname.includes('.') || isIP(url.hostname) || /%(?:2e|2f|5c|00)|\/\.\.(?:\/|$)/iu.test(reference) ||
        /(?:^|\.)(?:local|localhost|internal|invalid|test)$/iu.test(url.hostname) || reference.indexOf('://', 8) !== -1) {
      throw new TypeError('delivery evidence link must be a public HTTPS URL');
    }
    return '<' + reference + '>';
  }
  if (/^sha256:(?:v1:)?[a-f0-9]{64}$/u.test(reference) || relativePath(reference.replace(/^artifact:\/\//u, ''))) return literal(reference);
  throw new TypeError('delivery evidence requires a public link, digest, artifact id or relative path');
}

function table(headers, rows) {
  const cells = (values) => '| ' + values.join(' | ') + ' |';
  return [cells(headers), '|' + headers.map(() => '---').join('|') + '|', ...rows.map(cells)].join('\n');
}

const heading = (title) => '#### ' + title;
const details = (title) => '<details>\n<summary><b>' + title + '</b></summary>';
function section(title, content, collapse) {
  return collapse ? [details(title), content, '</details>'].join('\n\n') : [heading(title), content].join('\n\n');
}

function differenceBlock(items, labels, callouts) {
  if (!items.length) return '';
  const lines = ['**' + labels.differences + ' (' + items.length + ')**', ...items.map((item, i) => (i + 1) + '. ' + prose(item))];
  return callouts ? ['> [!WARNING]', ...lines.map((text) => '> ' + text)].join('\n') : lines.join('\n');
}

function screensBlock(rows, differences, labels, asList, collapsed) {
  if (!rows.length) return '';
  const indices = new Map(differences.map((sentence, i) => [sentence, i + 1]));
  const field = (value) => prose(value).replaceAll('·', '&#183;');
  const values = rows.map((row) => {
    if (!['handoff', 'self-review'].includes(row.section) || ![row.screen, row.state, row.device, row.route].every(oneLine) ||
        !row.route.startsWith('/') || /[\\?#]/u.test(row.route) || !Number.isFinite(row.width) || row.width <= 0 ||
        (row.fixture != null && !oneLine(row.fixture)) || row.result !== 'PASS') throw new TypeError('invalid governed delivery screen');
    if (row.remaining_differences !== undefined) textList(row.remaining_differences, 'screen differences');
    const state = [field(row.state), field(row.device), field(row.width) + ' CSS px'];
    if (row.fixture != null) state.push(labels.fixture + ' ' + literal(row.fixture));
    const refs = (row.remaining_differences ?? []).map((sentence) => {
      if (!indices.has(sentence)) throw new TypeError('screen difference is absent from the public differences');
      return '#' + indices.get(sentence);
    });
    const outcome = literal(row.result) + (refs.length ? ' · ' + labels.difference(refs.length) + ' (' + refs.join(', ') + ')' : '');
    return [
      [literal(row.route), field(row.screen), labels[row.section]].join(' · '), state.join(' · '),
      outcome, evidenceRef(row.reference),
    ];
  });
  const title = labels.screens + ' (' + rows.length + ')';
  if (asList) return section(title, values.map((cells) => '- ' + cells.join(' — ')).join('\n'), false);
  const body = table([labels.screen, labels.state, labels.result, labels.evidence], values);
  return collapsed ? section(title, body, true) : body;
}

function sourceChecksBlock(rows, labels, asList) {
  if (!rows.length) return '';
  const values = rows.map((row) => {
    if (!oneLine(row.screen) || row.result !== 'PASS' || ['route', 'device', 'state', 'width', 'fixture'].some((key) => row[key] != null) ||
        (row.remaining_differences !== undefined && !(Array.isArray(row.remaining_differences) && !row.remaining_differences.length))) {
      throw new TypeError('invalid governed delivery source check');
    }
    return [literal(row.screen), literal(row.result), evidenceRef(row.reference)];
  });
  const body = asList ? values.map((cells) => '- ' + cells.join(' — ')).join('\n')
    : table([labels.check, labels.result, labels.evidence], values);
  return '**' + labels.sourceChecks + '**\n\n' + body;
}

function criteriaBlock(criteria, labels, blocks, collapsible) {
  if (!criteria.length) return '';
  const ordered = blocks.has('manual-first')
    ? [...criteria.filter((row) => row.result === 'MANUAL'), ...criteria.filter((row) => row.result !== 'MANUAL')] : criteria;
  const rows = ordered.map((row) => [
    prose(row.id), prose(row.statement), row.result === 'MANUAL' ? labels.manual : (row.levels ?? []).map(prose).join(', '),
    row.result === 'MANUAL' ? '**`MANUAL`**' : '`PASS`',
  ]);
  const body = table(['AC', labels.criterion, labels.test, labels.result], rows);
  if (!blocks.has('collapse-ac')) return body;
  const levels = [...new Set(criteria.flatMap((row) => row.levels ?? []))].map(prose).join(', ');
  return section([criteria.length + ' AC', levels, 'PASS'].filter(Boolean).join(' · '), body, collapsible);
}

function sourcesBlock(snapshot, code, sources, labels, asList, collapsible) {
  const runs = (code.runs ?? []).map(literal).join(', ');
  const list = [
    '- **' + labels.code + ':** ' + literal(code.ref) + (runs ? ' · **' + labels.run + ':** ' + runs : ''),
    '- **' + labels.ticket + ':** ' + labels.revision + ' ' + literal(snapshot.revision),
    '- **' + labels.snapshot + ':** ' + literal(snapshot.path),
  ];
  if (code.trace?.length) list.push('- **' + labels.trace + ':**', ...code.trace.map((entry) => '  - ' + literal(entry)));
  return section(labels.sources, [list.join('\n'), sourceChecksBlock(sources, labels, asList)].filter(Boolean).join('\n\n'), collapsible);
}

/** Generate exactly the Markdown which will be previewed, hashed and read back. */
export function renderDeliveryComment({ marker, summary, result, criteria, visual_rows = [], differences = [], snapshot, code, language = 'en', rendering = {} }) {
  if (!Object.hasOwn(LABELS, language)) throw new TypeError('language must be en or vi');
  if (!/^<!-- sdcorejs-delivery:[a-f0-9]{64} -->$/u.test(marker)) throw new TypeError('invalid delivery marker');
  if (!text(summary) || !relativePath(snapshot?.path) || !oneLine(snapshot.revision) || !oneLine(code?.ref) ||
      (snapshot.identity != null && !oneLine(snapshot.identity.id))) throw new TypeError('invalid delivery summary, snapshot or code reference');
  if (result?.ready === false || result?.blockers?.length) throw new TypeError('blocked results cannot produce a delivery comment');
  textList(code.runs, 'code.runs');
  textList(code.trace, 'code.trace');
  textList(differences, 'differences');
  for (const row of criteria) {
    if (typeof row?.automated !== 'boolean' || (row.statement != null && !text(row.statement)) || (row.reason != null && !text(row.reason)) ||
        (row.result === 'MANUAL' && (row.automated || result?.result === 'PASS' || !text(row.reason)))) throw new TypeError('invalid delivery criterion');
    if (row.levels !== undefined) textList(row.levels, 'criterion levels');
  }
  if (result?.result === 'MANUAL' && criteria.length && !criteria.some((row) => row.result === 'MANUAL')) {
    throw new TypeError('manual delivery requires an acknowledged manual criterion');
  }
  const labels = LABELS[language];
  const screens = visual_rows.filter((row) => row.section !== 'source');
  const sources = visual_rows.filter((row) => row.section === 'source');
  const presentation = selectPresentation({ kind: 'delivery', data: {
    implementation_status: result.result, criteria, not_applicable_count: code.not_applicable_count,
    visual_evidence: screens.length, remaining_differences: differences.length,
  }, rendering, thresholds: rendering.thresholds });
  const blocks = new Set(presentation.blocks.map(({ id }) => id));
  const fallbacks = new Set(presentation.fallbacks.map(({ id }) => id));
  const callouts = !fallbacks.has('result-callout');
  const collapsible = !fallbacks.has('collapse-sources');
  const asList = !callouts && !collapsible;
  const manual = criteria.filter((row) => row.result === 'MANUAL' && row.reason);
  const passed = criteria.filter((row) => row.automated && row.result === 'PASS').length;
  let counts = criteria.length ? passed + '/' + criteria.length + ' ' + labels.automated + '.' : labels.none + '.';
  if (code.not_applicable_count) counts += ' ' + code.not_applicable_count + ' AC ' + labels.notApplicable + '.';
  const resultText = '**' + [labels.delivery, prose(snapshot.identity?.id)].filter(Boolean).join(' ') + ' · ' + result.result + '** — ' + counts
    + manual.map((row) => ' ' + prose(row.id) + ': ' + prose(row.reason)).join('');
  const body = [
    callouts ? '> [!' + presentation.blocks[0].callout + ']\n> ' + resultText : resultText,
    blocks.has('remaining-differences') && differenceBlock(differences, labels, callouts), prose(summary),
    blocks.has('screens-table') && screensBlock(screens, differences, labels, asList,
      collapsible && screens.length > (rendering.thresholds?.screens_open ?? DEFAULT_THRESHOLDS.screens_open)),
    criteriaBlock(criteria, labels, blocks, collapsible),
    sourcesBlock(snapshot, code, sources, labels, asList, collapsible),
  ].filter(Boolean).join('\n\n');
  if (/sdcorejs-delivery:/iu.test(body)) throw new TypeError('delivery content cannot contain a marker');
  return body + '\n\n' + marker;
}

// A v1 plan stores the approved payload but no language, capabilities, threshold or
// original summary. Recover the one prose paragraph, then regenerate the *whole* body
// from current canonical evidence. The round trip also verifies the summary is inert.
const ENTITIES = { amp: '&', lt: '<', gt: '>', '#58': ':', '#46': '.', '#64': '@' };
export function matchesDeliveryVisualEvidence(body, rows, differences, expected) {
  if (typeof body !== 'string' || !Array.isArray(rows) || !Array.isArray(differences) || !['PASS', 'MANUAL'].includes(expected?.result?.result)) return false;
  const chunks = body.split('\n\n');
  const encodedSummary = chunks[differences.length ? 2 : 1];
  if (!encodedSummary || encodedSummary.includes('\n')) return false;
  const summary = encodedSummary.replace(/\\([\\|*_#`[\]~.+()=:\-!])/gu, '$1')
    .replace(/&(amp|lt|gt|#58|#46|#64);/gu, (_, key) => ENTITIES[key]);
  if (prose(summary) !== encodedSummary || /sdcorejs-delivery:/iu.test(summary)) return false;

  const callouts = body.startsWith('> [!');
  const firstLine = chunks[0].split('\n').at(-1);
  const language = Object.keys(LABELS).find((key) => firstLine.startsWith((callouts ? '> **' : '**') + LABELS[key].delivery + ' '));
  if (!language) return false;
  const labels = LABELS[language];
  const collapsible = chunks.includes(details(labels.sources));
  const count = rows.filter((row) => row?.section !== 'source').length;
  const folded = chunks.includes(details(labels.screens + ' (' + count + ')'));
  const rendering = { callouts, collapsible, thresholds: { screens_open: folded ? 1 : Math.max(1, count) } };
  try {
    return renderDeliveryComment({ ...expected, summary, visual_rows: rows, differences, language, rendering }) === body;
  } catch (error) {
    if (error instanceof TypeError) return false;
    throw error;
  }
}
