// Locate machine-readable blocks in Markdown artifacts by content, not by position.
// Pure: no I/O. Used by task-format.mjs (machine data boundary) and by plan/spec
// consumers that need exactly one `plan_context` or `spec_context` block.

import { transformOutsideInlineCode } from './documentation-layout.mjs';

export const MACHINE_DATA_MARKER = '<!-- sdcorejs:machine-data -->';

const WRAPPER_LABELS = Object.freeze({
  vi: Object.freeze({ title: 'Dữ liệu máy', hint: 'Sinh tự động. Sửa khối dữ liệu rồi render lại, không sửa tay phần trên.' }),
  en: Object.freeze({ title: 'Machine data', hint: 'Generated. Edit the data block and render again; do not edit the text above by hand.' }),
});

function normalize(markdown) {
  if (typeof markdown !== 'string') throw new TypeError('markdown must be a string');
  return markdown.replace(/\r\n?/gu, '\n');
}

// HTML literal blocks can contain complete YAML examples. Generic HTML blocks end
// at a blank line, which also permits Markdown inside generated details/summary.
const blockTags = new Set(('address article aside base basefont blockquote body caption center col colgroup dd details dialog dir div dl dt ' +
  'fieldset figcaption figure footer form frame frameset h1 h2 h3 h4 h5 h6 head header hgroup hr html iframe legend li link main menu ' +
  'menuitem nav noframes ol optgroup option p param search section summary table tbody td tfoot th thead title tr track ul').split(' '));

export function htmlBlockEnd(line) {
  const raw = /^ {0,3}<(pre|code|script|style|textarea)(?=[\s>]|$)/iu.exec(line);
  if (raw) return '</' + raw[1].toLowerCase() + '>';
  if (/^ {0,3}<\?/u.test(line)) return '?>';
  if (/^ {0,3}<!\[CDATA\[/u.test(line)) return ']]>';
  if (/^ {0,3}<![A-Z]/u.test(line)) return '>';
  const tag = /^ {0,3}<\/?([a-z][\w-]*)(?=[\s/>]|$)/iu.exec(line);
  if (tag && (blockTags.has(tag[1].toLowerCase()) || /^ {0,3}<\/?[a-z][\w-]*(?:\s+[^<>]*)?\/?>[ \t]*$/iu.test(line))) return '';
  return null;
}

function opensComment(line) {
  let rest = line;
  while (rest.includes('<!--')) {
    const visible = transformOutsideInlineCode(rest, value => value, value => ' '.repeat(value.length));
    const start = visible.indexOf('<!--');
    if (start === -1) break;
    const end = rest.indexOf('-->', start + 4);
    if (end === -1) return true;
    rest = rest.slice(end + 3);
  }
  return false;
}

function nextHtmlEnd(line, current) {
  if (current === null) {
    current = htmlBlockEnd(line);
    if (current === null) return opensComment(line) ? '-->' : null;
  }
  if (current === '') return line.trim() ? '' : null;
  const end = line.toLowerCase().indexOf(current);
  if (end < 0) return current;
  return opensComment(line.slice(end + current.length)) ? '-->' : null;
}

const fenceLine = /^( {0,3})(`{3,}|~{3,})(.*)$/u;
const thematicBreak = /^ {0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/u;
const quotePrefix = /^(?: {0,3}>[ \t]?)+/u;
const opensFence = match => match && !(match[2][0] === '`' && match[3].includes('`'));
const closesFence = (match, fence) => match && match[2].startsWith(fence) && !match[3].trim();

function endColumn(whitespace, column = 0) {
  for (const character of whitespace) column += character === '\t' ? 4 - column % 4 : 1;
  return column;
}

/** Content starts after the list marker and its one to four columns of padding. */
export function markdownListItem(line) {
  const marker = /^( {0,3})([-+*]|(\d{1,9})[.)])(?=[ \t]|$)([ \t]*)(.*)$/u.exec(line);
  if (!marker || thematicBreak.test(line)) return null;
  const [, leading, label, order, whitespace, body] = marker;
  const markerEnd = leading.length + label.length;
  const padding = endColumn(whitespace, markerEnd) - markerEnd;
  const used = body && padding <= 4 ? padding : 1;
  return { indent: leading.length, contentIndent: markerEnd + used, orderedStart: order === undefined ? null : Number(order),
    content: body && padding > used ? ' '.repeat(padding - used) + body : body };
}

function paragraphText(line, continuing) {
  return Boolean(line.trim()) && !/^ {0,3}(?:>|#{1,6}(?:[ \t]|$)|<!--)/u.test(line) &&
    !thematicBreak.test(line) && !opensFence(fenceLine.exec(line)) && htmlBlockEnd(line) === null &&
    (continuing || !/^(?: {4}| {0,3}\t)/u.test(line));
}

// A blank line can separate blocks in the same item. An underindented line
// ends the item unless it continues the text of an open paragraph.
function insideList(line, state) {
  if (!line.trim()) {
    if (state.empty) state.indent = 0;
    if (state.htmlEnd === '') state.htmlEnd = null;
    state.quotedParagraph = false;
    state.paragraph = false;
    return state.indent !== 0;
  }
  const leading = /^[ \t]*/u.exec(line)[0];
  const indent = endColumn(leading);
  let content;
  if (state.indent && indent >= state.indent) {
    content = ' '.repeat(indent - state.indent) + line.slice(leading.length);
  } else {
    const item = markdownListItem(line);
    if (item && (state.indent || !state.paragraph || (item.content && (item.orderedStart === null || item.orderedStart === 1)))) {
      state.indent = item.contentIndent;
      state.paragraph = false;
      state.quotedParagraph = false;
      content = item.content;
    } else {
      const paragraph = paragraphText(line, state.paragraph);
      if (state.indent && state.paragraph && paragraph) return true;
      state.indent = 0;
      const quote = quotePrefix.exec(line);
      state.quotedParagraph = quote ? paragraphText(line.slice(quote[0].length), false) : state.quotedParagraph && paragraph && !item;
      state.paragraph = !state.quotedParagraph && paragraph && !/^ {0,3}(?:=+|-+)[ \t]*$/u.test(line);
      return false;
    }
    state.fence = null;
    state.htmlEnd = null;
  }
  state.empty = content === '';
  if (!state.fence && state.htmlEnd === null) {
    content = (markdownListItem(content)?.content ?? content).replace(quotePrefix, '');
  }
  const delimiter = fenceLine.exec(content);
  if (state.fence) {
    if (closesFence(delimiter, state.fence)) state.fence = null;
    state.paragraph = false;
  } else if (state.htmlEnd === null && opensFence(delimiter)) {
    state.fence = delimiter[2];
    state.paragraph = false;
  } else {
    const wasHtml = state.htmlEnd !== null;
    state.htmlEnd = nextHtmlEnd(content, state.htmlEnd);
    state.paragraph = !wasHtml && state.htmlEnd === null && paragraphText(content, state.paragraph);
  }
  return true;
}

/**
 * Read top-level fenced blocks. Offsets normally index LF-normalized Markdown.
 * A writer can request original string offsets and notice an unfinished fence.
 * Quoted and listed examples, indented code and raw HTML are excluded.
 */
export function findFencedBlocks(markdown, { sourceOffsets = false, includeUnclosed = false } = {}) {
  if (typeof markdown !== 'string') throw new TypeError('markdown must be a string');
  const text = sourceOffsets ? markdown : normalize(markdown);
  const blocks = [];
  let open = null;
  let htmlEnd = null;
  const list = { indent: 0, paragraph: false, quotedParagraph: false, empty: false, fence: null, htmlEnd: null };

  function finish(bodyEnd, end, closed) {
    let raw = normalize(text.slice(open.bodyStart, bodyEnd));
    if (closed && raw.endsWith('\n')) raw = raw.slice(0, -1);
    if (open.indent) raw = raw.replace(new RegExp(`^ {1,${open.indent}}`, 'gmu'), '');
    const block = { info: open.info, index: open.index, end, raw };
    if (includeUnclosed) block.closed = closed;
    blocks.push(block);
    open = null;
  }

  for (const match of text.matchAll(/([^\r\n]*)(?:\r\n|[\r\n]|$)/gu)) {
    const line = match[1];
    const start = match.index;
    const delimiter = fenceLine.exec(line);
    if (open) {
      if (closesFence(delimiter, open.fence)) {
        finish(start, start + line.length, true);
      }
      continue;
    }
    if (htmlEnd === '' && !line.trim()) htmlEnd = null;
    if (htmlEnd === null && insideList(line, list)) continue;
    if (htmlEnd === null && opensFence(delimiter)) {
      open = { indent: delimiter[1].length, fence: delimiter[2], info: delimiter[3].trim(), index: start, bodyStart: start + match[0].length };
      continue;
    }
    htmlEnd = nextHtmlEnd(line, htmlEnd);
  }
  if (open && includeUnclosed) finish(text.length, text.length, false);
  return blocks;
}

/**
 * Find the single YAML block whose first key is `name` (for example `plan_context`).
 * Accepts the block anywhere: top of the document, the end, or inside <details>.
 * Returns { ok: true, block } or { ok: false, code } with CONTEXT_BLOCK_MISSING or
 * CONTEXT_BLOCK_DUPLICATE. The caller parses `block.raw` with its YAML parser.
 */
export function extractContextBlock(markdown, name) {
  if (typeof name !== 'string' || !/^[a-z][a-z0-9_]*$/u.test(name)) throw new TypeError('name must be a snake_case key');
  const matches = findFencedBlocks(markdown).filter(({ info, raw }) => {
    const language = info.split(/\s+/u)[0];
    if (language !== 'yaml' && language !== 'yml') return false;
    const lines = raw.split('\n').filter(line => line.trim() !== '' && !line.trimStart().startsWith('#'));
    const first = /^---(?:[ \t]*(?:#.*)?)?$/u.test(lines[0] ?? '') ? lines[1] : lines[0];
    return typeof first === 'string' && new RegExp(`^${name}:(?=\\s|$)`, 'u').test(first);
  });
  if (matches.length === 0) return { ok: false, code: 'CONTEXT_BLOCK_MISSING' };
  if (matches.length > 1) return { ok: false, code: 'CONTEXT_BLOCK_DUPLICATE', count: matches.length };
  return { ok: true, block: matches[0] };
}

/** Opening and closing text placed around machine data blocks; the marker is always the first line. */
export function machineDataWrapper({ language = 'en', collapsible = false } = {}) {
  const labels = WRAPPER_LABELS[language] ?? WRAPPER_LABELS.en;
  if (collapsible) {
    return { open: `${MACHINE_DATA_MARKER}\n\n<details>\n<summary>${labels.title}</summary>`, close: '</details>' };
  }
  return { open: `${MACHINE_DATA_MARKER}\n\n## ${labels.title}\n\n${labels.hint}`, close: '' };
}

/**
 * End offset of human-readable text: the machine data marker when it precedes
 * `dataIndex`, otherwise `dataIndex` itself.
 */
export function humanTextEnd(markdown, dataIndex) {
  const text = normalize(markdown);
  if (!Number.isInteger(dataIndex) || dataIndex < 0) throw new TypeError('dataIndex must be a non-negative integer');
  const marker = text.lastIndexOf(MACHINE_DATA_MARKER, dataIndex);
  return marker >= 0 && (marker === 0 || text[marker - 1] === '\n') && text[marker + MACHINE_DATA_MARKER.length] === '\n'
    ? marker : dataIndex;
}
