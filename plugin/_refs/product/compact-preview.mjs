import { isRelativeArtifactPath, normalizeArtifactPath, resolveProductArtifactPaths } from '../shared/artifact-paths.mjs';
import { resolveProductDocumentSources, resolveProductLedgerTarget } from '../shared/product-ledger.mjs';
import { readCompactPrd } from './compact-seed.mjs';

const contextFields = ['change_ref', 'source_spec', 'source_plan'];
const failure = (code, path, message) => ({ valid: false, errors: [{ code, path, message }], result: null });

// New drafts declare a story at the start of a row. A link target or a reference in its text cannot supply the ID.
function oneDeclaredStory(lines, selected) {
  const declaration = /^\s*(?:\|\s*|(?:#{3,6}|[-*+]|\d+[.)])\s+)?([*\x60_]*)([\p{L}\p{N}][\p{L}\p{N}._-]*?)\1(\s*\||[.:](?:\s|$)|\s+[-–—]\s)/u;
  const ids = [];
  for (const [i, line] of lines.entries()) {
    if (line.trimStart().startsWith('|') && /^\s*\|\s*:?-{3,}:?\s*\|/u.test(lines[i + 1] ?? '')) continue;
    const match = declaration.exec(line);
    if (!match) continue;
    const [, , id, separator] = match;
    // A plain "Note:" or "Goal —" starts narrative, while "ORD-43:" names another ticket.
    if (id === selected || ['.', '|'].includes(separator.trim()) || /[\d._-]/u.test(id)) ids.push(id);
  }
  return ids.length === 1 && ids[0] === selected;
}

/** Verify a proposed draft against the observed owner inventory and independently agreed context. */
export function checkCompactPreview(input) {
  if (typeof input?.feature !== 'string') return failure('TARGET_INVALID', 'feature', 'Supply one feature identifier as a string.');
  if (!Array.isArray(input.files)) {
    return failure('FILES_INVALID', 'files', 'Supply the observed files as an array of {path, content} records.');
  }
  const files = new Map();
  for (const [index, entry] of input.files.entries()) {
    const path = typeof entry?.path === 'string' ? normalizeArtifactPath(entry.path) : '';
    if (!isRelativeArtifactPath(path) || path.includes('\0') || /^[A-Za-z]:/u.test(path) || path.split('/').some(part => !part || part === '.') ||
        typeof entry?.content !== 'string' || files.has(path)) {
      return failure('FILES_INVALID', 'files[' + index + ']', 'Each file needs a unique repository-relative path and string content.');
    }
    files.set(path, entry.content);
  }
  let target;
  try {
    target = resolveProductLedgerTarget({ ...input, files });
  } catch (error) {
    return failure('TARGET_INVALID', 'owner', error.message);
  }
  if (target.status !== 'resolved' || target.layout !== 'compact') {
    return failure('LAYOUT_UNAVAILABLE', 'files', target.blockers[0] ?? 'The observed owner and scope require the full layout.');
  }
  if (target.owner_repository_role === 'portal' && (input.portal?.available !== true || input.portal?.writable !== true)) {
    return failure('TARGET_INVALID', 'portal', 'Confirm that the selected portal repository is available and writable.');
  }
  for (const field of contextFields) {
    if (typeof input.expected?.[field] !== 'string' || !input.expected[field].trim()) {
      return failure('CONTEXT_REQUIRED', 'expected.' + field, 'Supply the independently agreed ' + field + '.');
    }
  }
  if (typeof input.draft !== 'string' || !input.draft.trim()) {
    return failure('DRAFT_REQUIRED', 'draft', 'Supply the exact proposed PRD as Markdown text.');
  }
  const prdPath = target.metadata_paths.prd_path;
  files.set(prdPath, input.draft);
  const read = resolveProductDocumentSources({ feature: input.feature, files });
  const sections = read.sources.filter(source => source.state === 'compact-section' && source.readPath === prdPath && source.anchor);
  if (read.status !== 'resolved' || read.layout !== 'compact' || sections.length !== 4) {
    return failure('DRAFT_INVALID', 'draft', read.blockers[0] ?? 'The PRD must resolve four compact sections at the selected path.');
  }
  const prd = readCompactPrd(resolveProductArtifactPaths(input.feature), files);
  for (const field of contextFields) {
    if (prd.metadata[field] !== input.expected[field]) {
      return failure('CONTEXT_MISMATCH', 'expected.' + field, 'The draft differs from the agreed ' + field + '.');
    }
  }
  if (!oneDeclaredStory(prd.sections.get('user_stories').visible, input.compact?.story_ids?.[0])) {
    return failure('STORY_MISMATCH', 'draft', 'The visible story must match the selected story.');
  }
  return { valid: true, errors: [], result: {
    layout: read.layout, prd_path: prdPath, ledger_path: target.ledger_relative_path,
    anchors: sections.map(source => source.anchor),
  } };
}
