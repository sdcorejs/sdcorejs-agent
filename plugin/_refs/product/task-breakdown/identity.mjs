// Stable task identity, owned tracker regions and drift detection for the
// task-breakdown mode. Marker text on a ticket is untrusted: callers use parsed
// regions only to propose candidates that the user confirms.
import { createHash } from 'node:crypto';
import { isSafeProjectSegment } from '../../shared/artifact-paths.mjs';
import { MARKER_STYLES, WRITE_FORMATS, stableJson } from './safety.mjs';

const TASK_ID = /^([a-z0-9]+(?:-[a-z0-9]+)*)\/([A-Z0-9]+(?:-[A-Z0-9]+)*)\/([a-z0-9]+(?:-[a-z0-9]+)*)\/(\d{2})$/u;
const MARKER = /(?:<!--\s*|\[)sdcorejs:task-breakdown:(begin|end) id=([^\s\]]+?)(?:\s*-->|\])|^sdcorejs ([▸◂])(?:[ \t]+([^\s]+))?([^\r\n]*)/gmu;

export { MARKER_STYLES };

/** Upper-case source key with only letters, digits and single dashes. */
export function normalizeSourceKey(value) {
  const key = String(value ?? '').trim().toUpperCase().replace(/[^A-Z0-9]+/gu, '-').replace(/^-+|-+$/gu, '');
  if (!key) throw new TypeError('source key must contain letters or digits');
  return key;
}

function normalizeRole(value) {
  const role = String(value ?? '').trim().toLowerCase().replace(/[^a-z0-9]+/gu, '-').replace(/^-+|-+$/gu, '');
  if (!isSafeProjectSegment(role)) throw new TypeError('role must normalize to a kebab-case identifier');
  return role;
}

/** <project-slug>/<SOURCE-KEY>/<role>/<NN>, stable across re-runs. */
export function buildTaskId({ project_slug: projectSlug, source_key: sourceKey, role, sequence } = {}) {
  if (!isSafeProjectSegment(projectSlug)) throw new TypeError('project_slug must be a safe project segment');
  if (!Number.isInteger(sequence) || sequence < 1 || sequence > 99) throw new TypeError('sequence must be an integer between 1 and 99');
  return `${projectSlug}/${normalizeSourceKey(sourceKey)}/${normalizeRole(role)}/${String(sequence).padStart(2, '0')}`;
}

export function parseTaskId(value) {
  const match = TASK_ID.exec(String(value ?? ''));
  if (!match) return null;
  return { project_slug: match[1], source_key: match[2], role: match[3], sequence: Number(match[4]) };
}

/**
 * Next sequence for a project/source/role. Tombstoned identities still count, so
 * a retired number is never reused.
 */
export function allocateSequence({ existing = [], project_slug: projectSlug, source_key: sourceKey, role } = {}) {
  const key = normalizeSourceKey(sourceKey);
  const normalizedRole = normalizeRole(role);
  let max = 0;
  for (const entry of existing) {
    const parsed = parseTaskId(entry?.task_id);
    if (parsed && parsed.project_slug === projectSlug && parsed.source_key === key && parsed.role === normalizedRole) {
      max = Math.max(max, parsed.sequence);
    }
  }
  if (max >= 99) throw new RangeError('sequence space exhausted for this source and role');
  return max + 1;
}

function markers(taskId, style, language) {
  if (!MARKER_STYLES.includes(style)) throw new TypeError(`marker style must be one of ${MARKER_STYLES.join(', ')}`);
  if (style === 'readable') {
    const hint = /^vi(?:-|$)/iu.test(language) ? 'phần tự sinh, cập nhật khi chạy lại' : 'generated section, updated on rerun';
    return { begin: `sdcorejs ▸ ${taskId} · ${hint}`, end: `sdcorejs ◂ ${taskId}` };
  }
  return style === 'text'
    ? { begin: `[sdcorejs:task-breakdown:begin id=${taskId}]`, end: `[sdcorejs:task-breakdown:end id=${taskId}]` }
    : { begin: `<!-- sdcorejs:task-breakdown:begin id=${taskId} -->`, end: `<!-- sdcorejs:task-breakdown:end id=${taskId} -->` };
}

function markerMatch(match) {
  const [raw, legacyKind, legacyId, arrow, readableId, hint] = match;
  const taskId = legacyId ?? readableId;
  if (!parseTaskId(taskId)) throw new Error('marker must contain a stable task id');
  const style = arrow ? 'readable' : raw.startsWith('[') ? 'text' : 'html-comment';
  if (arrow ? hint && !(arrow === '▸' && hint.startsWith(' · ')) : raw.endsWith(']') !== (style === 'text')) {
    throw new Error('malformed owned marker');
  }
  return { kind: legacyKind ?? (arrow === '▸' ? 'begin' : 'end'), task_id: taskId, style };
}

// Every owned region is disjoint. Updating an outer region would otherwise
// remove a second task's content and its markers.
function pairedMarkers(markers) {
  const pairs = [];
  const seen = new Set();
  let open = null;
  for (const marker of markers) {
    if (marker.kind === 'begin') {
      if (open) throw new Error('nested or overlapping owned regions');
      if (seen.has(marker.task_id)) throw new Error('duplicate owned region');
      open = marker;
      seen.add(marker.task_id);
    } else {
      if (open?.task_id !== marker.task_id) throw new Error('unmatched or crossed end marker');
      if (open.style !== marker.style) throw new Error('mixed marker styles in one owned region');
      pairs.push([open, marker]);
      open = null;
    }
  }
  if (open) throw new Error('unterminated owned region');
  return pairs;
}

/** Owned regions found in ticket text; each has the task id and its inner content. */
export function parseOwnedRegions(text) {
  const source = String(text ?? '');
  const markers = Array.from(source.matchAll(MARKER), (match) => ({
    ...markerMatch(match), start: match.index, end: match.index + match[0].length,
  }));
  return pairedMarkers(markers).map(([begin, end]) => ({
    task_id: begin.task_id, style: begin.style, start: begin.start, end: end.end, inner_start: begin.end, inner_end: end.start,
    content: source.slice(begin.end, end.start).replace(/^\n|\n$/gu, ''),
  }));
}

function regionsFor(text, taskId) {
  return parseOwnedRegions(text).filter((region) => region.task_id === taskId);
}

/**
 * Replace only the skill-owned region of a ticket, or append a new owned section
 * after the existing content. Foreign content and media outside the region are kept.
 */
export function mergeOwnedRegion(text, { task_id: taskId, content, style = 'html-comment', language, migrate_markers: migrate } = {}) {
  if (!parseTaskId(taskId)) throw new TypeError('task_id must be a stable task id');
  const source = String(text ?? '');
  const found = regionsFor(source, taskId);
  const { begin, end } = markers(taskId, style, language);
  if (found.length === 1) {
    const [region] = found;
    if (migrate === true && style === 'readable' && region.style !== 'readable') {
      const before = source.slice(0, region.start), after = source.slice(region.end);
      if ((before && !/[\r\n]$/u.test(before)) || (after && !/^[\r\n]/u.test(after))) {
        throw new Error('readable markers need their own lines to preserve neighboring text');
      }
      return { mode: 'replace', text: `${before}${begin}\n${content}\n${end}${after}` };
    }
    return { mode: 'replace', text: `${source.slice(0, region.inner_start)}\n${content}\n${source.slice(region.inner_end)}` };
  }
  const separator = source === '' ? '' : source.endsWith('\n') ? '\n' : '\n\n';
  return { mode: 'append', text: `${source}${separator}${begin}\n${content}\n${end}` };
}

/** sha256 fingerprint of normalized text. */
export function fingerprint(text) {
  const normalized = String(text ?? '').replace(/\r\n?/gu, '\n').normalize('NFC');
  return `sha256:${createHash('sha256').update(normalized, 'utf8').digest('hex')}`;
}

/** Session-only proof of the exact approval input, scoped to one operation and read-back policy. */
export function ticketPreimageProof(block, taskId, content) {
  return exactDigest([block.approval.artifact.metadata.approval_hash, taskId, block.ignore_attrs ?? [], content]);
}

/** Hash structured JSON without changing text bytes, line endings or Unicode. */
export function exactDigest(value) {
  return `sha256:${createHash('sha256').update(stableJson(value), 'utf8').digest('hex')}`;
}

/** Fingerprints of the owned region and of everything outside it. */
export function regionFingerprints(text, taskId) {
  const source = String(text ?? '');
  const found = regionsFor(source, taskId);
  if (found.length === 0) return { inside: null, outside: fingerprint(source) };
  const [region] = found;
  return {
    inside: fingerprint(region.content),
    outside: fingerprint(`${source.slice(0, region.start)}${source.slice(region.end)}`),
  };
}

/** Compare the ticket read right before writing with the fingerprints taken at approval. */
export function detectTicketDrift({ approved, current_text: currentText, current: currentContent, task_id: taskId, format = 'text', ignore_attrs: ignoreAttrs = [] } = {}) {
  const current = ticketFingerprints({ format, current: currentContent ?? currentText, task_id: taskId, ignore_attrs: ignoreAttrs });
  const regions = [];
  if ((approved?.inside ?? null) !== current.inside) regions.push('inside');
  if (approved?.outside !== current.outside) regions.push('outside');
  return { changed: regions.length > 0, regions };
}

// ---------- Rich documents (tree of {type, content, text, attrs} nodes) ----------
// Markers are top-level paragraph nodes whose only text is the text-style marker.

function assertFormat(format) {
  if (!WRITE_FORMATS.includes(format)) throw new TypeError(`format must be one of ${WRITE_FORMATS.join(', ')}`);
}

function markerNode(kind, taskId, style, language) {
  const readable = style === 'readable';
  const text = markers(taskId, readable ? style : 'text', language)[kind];
  const node = { type: 'text', text };
  if (readable) node.marks = [{ type: 'textColor', attrs: { color: '#6b778c' } }];
  return { type: 'paragraph', content: [node] };
}

function markerOf(node) {
  if (node?.type !== 'paragraph' || !Array.isArray(node.content) || node.content.length !== 1) return null;
  const [only] = node.content;
  if (only?.type !== 'text') return null;
  const text = String(only.text ?? '').trim();
  const [match] = text.matchAll(MARKER);
  return match?.[0] === text ? markerMatch(match) : null;
}

function assertRichDocument(doc) {
  if (!doc || typeof doc !== 'object' || !Array.isArray(doc.content)) throw new TypeError('rich-json content must be a document with a content array');
}

/** Owned regions among the top-level nodes of a rich document. */
export function parseOwnedRichRegions(doc) {
  assertRichDocument(doc);
  const markers = [];
  doc.content.forEach((node, index) => {
    const marker = markerOf(node);
    if (marker) markers.push({ ...marker, index });
  });
  return pairedMarkers(markers).map(([begin, end]) => ({
    task_id: begin.task_id, style: begin.style, start: begin.index, end: end.index, nodes: doc.content.slice(begin.index + 1, end.index),
  }));
}

function richRegionsFor(doc, taskId) {
  return parseOwnedRichRegions(doc).filter((region) => region.task_id === taskId);
}

/** Historical schema-v1 fingerprints retain their original recursive normalization. */
function canonicalNode(value, ignoreAttrs) {
  if (Array.isArray(value)) return value.map((item) => canonicalNode(item, ignoreAttrs));
  if (!value || typeof value !== 'object') return value;
  const output = Object.create(null);
  for (const key of Object.keys(value).sort()) {
    if (key === 'attrs' && value.attrs && typeof value.attrs === 'object') {
      const attrs = Object.fromEntries(Object.entries(value.attrs).filter(([name]) => !ignoreAttrs.includes(name)));
      if (Object.keys(attrs).length > 0) output.attrs = canonicalNode(attrs, ignoreAttrs);
      continue;
    }
    output[key] = canonicalNode(value[key], ignoreAttrs);
  }
  return output;
}

// ADF nodes have child nodes in content. Extension parameters and mark attributes
// may contain application data with the same property names as ADF node IDs.
function readbackNode(node, ignoreAttrs) {
  if (!ignoreAttrs.length || !node || typeof node !== 'object') return node;
  const result = { ...node };
  if (Array.isArray(node.content)) result.content = node.content.map(child => readbackNode(child, ignoreAttrs));
  if (node.attrs && typeof node.attrs === 'object' && !Array.isArray(node.attrs)) {
    const attrs = Object.fromEntries(Object.entries(node.attrs).filter(([name]) => !ignoreAttrs.includes(name)));
    if (Object.keys(attrs).length) result.attrs = attrs;
    else delete result.attrs;
  }
  return result;
}

/** Plain text of rich nodes; block nodes are separated by new lines. */
export function richPlainText(nodes) {
  const blocks = [];
  const inline = (node) => (node?.type === 'text' ? String(node.text ?? '') : (node?.content ?? []).map(inline).join(''));
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (['paragraph', 'heading', 'codeBlock', 'taskItem'].includes(node.type)) {
      blocks.push(inline(node));
      return;
    }
    if (node.type === 'expand' && typeof node.attrs?.title === 'string') blocks.push(node.attrs.title);
    for (const child of node.content ?? []) walk(child);
  };
  for (const node of Array.isArray(nodes) ? nodes : [nodes]) walk(node);
  return blocks.join('\n');
}

/**
 * Merge new owned content into a ticket description in its own format: replace the
 * region between this task's markers, or append a marked section after existing content.
 */
export function mergeTicketContent({ format, current, task_id: taskId, content, style = 'html-comment', language, migrate_markers: migrate } = {}) {
  assertFormat(format);
  if (format === 'text') {
    const merged = mergeOwnedRegion(String(current ?? ''), { task_id: taskId, content, style, language, migrate_markers: migrate });
    return { mode: merged.mode, current: merged.text };
  }
  if (!parseTaskId(taskId)) throw new TypeError('task_id must be a stable task id');
  if (!Array.isArray(content)) throw new TypeError('rich-json content must be an array of nodes');
  const doc = structuredClone(current ?? { type: 'doc', version: 1, content: [] });
  assertRichDocument(doc);
  const found = richRegionsFor(doc, taskId);
  if (found.length === 1) {
    const [region] = found;
    if (migrate === true && style === 'readable' && region.style !== 'readable') {
      doc.content[region.start] = markerNode('begin', taskId, style, language);
      doc.content[region.end] = markerNode('end', taskId, style, language);
    }
    doc.content.splice(region.start + 1, region.end - region.start - 1, ...structuredClone(content));
    return { mode: 'replace', current: doc };
  }
  doc.content.push(markerNode('begin', taskId, style, language), ...structuredClone(content), markerNode('end', taskId, style, language));
  return { mode: 'append', current: doc };
}

/** Fingerprints of the owned region and of everything outside it, for either format. */
export function ticketFingerprints({ format, current, task_id: taskId, ignore_attrs: ignoreAttrs = [] } = {}) {
  assertFormat(format);
  if (format === 'text') return regionFingerprints(String(current ?? ''), taskId);
  assertRichDocument(current);
  const found = richRegionsFor(current, taskId);
  if (found.length === 0) return { inside: null, outside: fingerprint(stableJson(canonicalNode(current, ignoreAttrs))) };
  const [region] = found;
  const outside = { ...current, content: [...current.content.slice(0, region.start), ...current.content.slice(region.end + 1)] };
  return {
    inside: fingerprint(stableJson(canonicalNode(region.nodes, ignoreAttrs))),
    outside: fingerprint(stableJson(canonicalNode(outside, ignoreAttrs))),
  };
}

// Keep the two sides separate so moving an otherwise intact region is detectable.
// Include its original marker bytes or nodes in the owned portion.
function readbackParts(format, current, taskId, ignoreAttrs) {
  const text = format === 'text';
  if (text && typeof current !== 'string') throw new TypeError('text content must be a string');
  const found = text ? regionsFor(current, taskId) : richRegionsFor(current, taskId);
  const [region] = found;
  const document = text ? current : readbackNode(current, ignoreAttrs);
  const source = text ? document : document.content;
  const start = region?.start ?? source.length;
  const end = region ? region.end + (text ? 0 : 1) : start;
  const inside = region ? source.slice(start, end) : null;
  const before = source.slice(0, start);
  const after = source.slice(end);
  if (text) return { inside, outside: [before, after] };
  return { inside, outside: [{ ...document, content: before }, after] };
}

/** Compare a read-back with the complete merge replayed from the approved preimage. */
export function compareMergedTickets({ format, expected, current, task_id: taskId, ignore_attrs: ignoreAttrs = [] }) {
  assertFormat(format);
  const target = readbackParts(format, expected, taskId, ignoreAttrs);
  const actual = readbackParts(format, current, taskId, ignoreAttrs);
  const regions = ['inside', 'outside'].filter((side) => stableJson(target[side]) !== stableJson(actual[side]));
  return { changed: regions.length > 0, regions };
}

/** Explain an independent read-back failure without assigning the edit to a person or provider. */
export function ownedRenderProblems({ format, expected, current, task_id: taskId, ignore_attrs: ignored = [] }) {
  if (format === 'text') {
    const [before] = regionsFor(expected, taskId);
    const [after] = regionsFor(current, taskId);
    return before?.content === after?.content ? [] : ['RENDER_DRIFT'];
  }
  const before = readbackParts(format, expected, taskId, ignored).inside;
  const after = readbackParts(format, current, taskId, ignored).inside;
  if (!before || !after) return ['RENDER_DRIFT'];
  const problems = [];
  const changedMarker = [0, -1].some(index => {
    const original = before.at(index), observed = after.at(index);
    return markerOf(original)?.style === 'readable' && original.content[0].text === observed?.content?.[0]?.text
      && stableJson(original.content[0].marks) !== stableJson(observed.content[0].marks);
  });
  if (changedMarker) problems.push('MARKER_FORMAT_DRIFT');
  if (stableJson(before.slice(1, -1)) !== stableJson(after.slice(1, -1))) problems.push('RENDER_DRIFT');
  return problems;
}

/** Bind the complete pre-write content, allowing only the chosen generated attributes. */
export function ticketContentDigest({ format, current, task_id: taskId, ignore_attrs: ignoreAttrs = [] }) {
  assertFormat(format);
  return exactDigest(readbackParts(format, current, taskId, ignoreAttrs));
}

/** Trimmed plain text of the task's owned region, or null when the ticket has none. */
export function ownedRegionPlainText({ format, current, task_id: taskId } = {}) {
  assertFormat(format);
  if (format === 'text') {
    const found = regionsFor(String(current ?? ''), taskId);
    return found.length === 0 ? null : found[0].content.trim();
  }
  const found = richRegionsFor(current, taskId);
  return found.length === 0 ? null : richPlainText(found[0].nodes).trim();
}
